import { createLogger } from '../utils/logger';
import type {
  AsrLangCode,
  AsrWorkerInMessage,
  AsrWorkerOutMessage,
  RawTinyAsrEvent,
  RawTinyAsrWord,
  TinyAsrWasmExports,
  TranscriptWord,
} from '../types/asr';

const CACHE_NAME = 'tinyasr-models-v1';
const DEFAULT_MODEL_URL = '/models/en-ru-uk.tzf.gz';
const DEFAULT_VAD_URL = '/models/silero_vad.onnx.gz';
const DEFAULT_ST_WASM_URL = '/wasm/tinyasr.wasm';
const DEFAULT_MT_WASM_URL = '/wasm/tinyasr-mt.wasm';
const ESTIMATED_TOTAL_BYTES = 33_800_000;
const CHUNK_LOG_INTERVAL_MS = 2000;
const DEFAULT_PCM_BUFFER_BYTES = 4096;
const DEFAULT_ENDPOINT_SILENCE_MS = 550;
const ENDPOINT_SILENCE_RMS = 0.008;
const HELPER_SPIN = 2000;
const HELPER_STACK_BYTES = 1 << 20;

const HELPER_WORKER_CODE = `
onmessage = (ev) => {
  const w = ev.data;
  const e = new WebAssembly.Instance(w.mod, {
    env: {
      memory: w.memory,
      now: () => performance.now() / 1000,
      parallel_for: () => { throw new Error('nested parallel step'); },
    },
  }).exports;
  e.__stack_pointer.value = w.top;
  e.__wasm_init_tls(w.tls);
  postMessage('up');
  const ctl = w.ctl;
  let seen = 0;
  for (;;) {
    for (let k = 0; Atomics.load(ctl, 0) === seen; k++) {
      if (k > w.spin) Atomics.wait(ctl, 0, seen);
    }
    seen = Atomics.load(ctl, 0);
    const n = ctl[1], task = ctl[4], ctx = ctl[5];
    for (;;) {
      const i = Atomics.add(ctl, 2, 1);
      if (i >= n) break;
      e.tinyasr_web_task(task, ctx, i);
    }
    Atomics.add(ctl, 3, 1);
    Atomics.notify(ctl, 3);
  }
};
`;

const logger = createLogger('ASR:Worker');

let exportsApi: TinyAsrWasmExports | null = null;
let wasmMemory: WebAssembly.Memory | null = null;
let activeWasmBinary = 'tinyasr.wasm';
let helperCount = 0;
let helperWorkers: Worker[] = [];
let helperBlobUrl: string | null = null;
let modelHandle = 0;
let sessionHandle = 0;
let currentActiveLang: AsrLangCode = 'uk';
let endpointSilenceMs = DEFAULT_ENDPOINT_SILENCE_MS;
let pcmBufPtr = 0;
let pcmBufCapacity = 0;
let committedWords: TranscriptWord[] = [];
let committedText = '';
let hasPendingPartial = false;
let silenceAccumMs = 0;
let sessionAudioMs = 0;
let sessionAudioOffsetMs = 0;
let chunkCounter = 0;
let lastChunkLogMs = 0;
let totalAudioMs = 0;
let totalInferMs = 0;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function postWorkerMessage(msg: AsrWorkerOutMessage): void {
  self.postMessage(msg);
}

function resolveWasmConfig(overrideUrl?: string): {
  url: string;
  variant: 'mt' | 'st';
  explicit: boolean;
} {
  if (overrideUrl) {
    return {
      url: overrideUrl,
      variant: overrideUrl.includes('tinyasr-mt') ? 'mt' : 'st',
      explicit: true,
    };
  }
  const mtSupported =
    Boolean(self.crossOriginIsolated) &&
    typeof SharedArrayBuffer !== 'undefined' &&
    (navigator?.hardwareConcurrency || 1) > 1;
  return {
    url: mtSupported ? DEFAULT_MT_WASM_URL : DEFAULT_ST_WASM_URL,
    variant: mtSupported ? 'mt' : 'st',
    explicit: false,
  };
}

function getMemoryBuffer(): ArrayBuffer {
  const mem = exportsApi?.memory ?? wasmMemory;
  if (!mem) {
    throw new Error('WASM memory not initialized');
  }
  return mem.buffer;
}

function requireExportsApi(): TinyAsrWasmExports {
  if (!exportsApi) {
    throw new Error('WASM exports not initialized');
  }
  return exportsApi;
}

function allocBytes(bytes: Uint8Array): { ptr: number; len: number } {
  const api = requireExportsApi();
  const ptr = api.tinyasr_alloc(bytes.length);
  new Uint8Array(getMemoryBuffer(), ptr, bytes.length).set(bytes);
  return { ptr, len: bytes.length };
}

function allocCString(str: string): { ptr: number; len: number } {
  const encoded = textEncoder.encode(`${str}\0`);
  return allocBytes(encoded);
}

function readCString(ptr: number): string {
  if (!ptr) return '';
  const mem = new Uint8Array(getMemoryBuffer());
  let end = ptr;
  while (end < mem.length && mem[end] !== 0) {
    end += 1;
  }
  return textDecoder.decode(mem.slice(ptr, end));
}

function computeChunkRms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

export function normalizePcmChunk(input: Float32Array | ArrayLike<number> | null | undefined): Float32Array {
  if (!input || input.length === 0) {
    throw new Error('Cannot push empty PCM chunk to tinyasr_session_push');
  }
  const src = input instanceof Float32Array ? input : new Float32Array(input);
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 1) {
    const v = src[i] ?? 0;
    if (!Number.isFinite(v)) {
      out[i] = 0;
    } else if (v > 1) {
      out[i] = 1;
    } else if (v < -1) {
      out[i] = -1;
    } else {
      out[i] = v;
    }
  }
  return out;
}

export function validateAssetResponse(
  url: string,
  response: Pick<Response, 'headers'> | null | undefined,
  bytes: Uint8Array
): void {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error(`Empty response buffer for ${url}`);
  }
  const contentType = response?.headers?.get?.('content-type') || '';
  if (/text\/html/i.test(contentType)) {
    throw new Error(`HTML fallback response (content-type: ${contentType}) for ${url}`);
  }
  const prefix = textDecoder.decode(bytes.subarray(0, Math.min(bytes.byteLength, 64)));
  if (/^\s*(<!doctype|<html)/i.test(prefix)) {
    throw new Error(`HTML fallback payload detected for ${url}`);
  }
  const rawContentLen = response?.headers?.get?.('content-length');
  const expectedLen = rawContentLen ? Number(rawContentLen) : 0;
  if (Number.isFinite(expectedLen) && expectedLen > 0 && bytes.byteLength < expectedLen) {
    throw new Error(
      `Truncated response for ${url}: received ${bytes.byteLength} of ${expectedLen} bytes`
    );
  }
  if (url.endsWith('.wasm')) {
    const isWasmMagic =
      bytes.byteLength >= 8 &&
      bytes[0] === 0x00 &&
      bytes[1] === 0x61 &&
      bytes[2] === 0x73 &&
      bytes[3] === 0x6d;
    if (!isWasmMagic) {
      throw new Error(`Invalid WASM magic bytes for ${url}`);
    }
  }
}

async function maybeDecompressGzip(uint8: Uint8Array): Promise<Uint8Array> {
  if (uint8.length >= 2 && uint8[0] === 0x1f && uint8[1] === 0x8b) {
    const ds = new DecompressionStream('gzip');
    const copy = new Uint8Array(uint8);
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    const out = new Uint8Array(buf);
    if (out.byteLength === 0) {
      throw new Error('Decompressed gzip payload is empty');
    }
    return out;
  }
  return uint8;
}

export async function fetchCachedBytes(
  url: string,
  onProgressChunk: (deltaBytes: number, totalBytes: number) => void
): Promise<{ bytes: Uint8Array; cached: boolean }> {
  const cache = await caches.open(CACHE_NAME);
  const cachedResp = await cache.match(url);
  if (cachedResp) {
    try {
      const buf = await cachedResp.arrayBuffer();
      const rawBytes = new Uint8Array(buf);
      validateAssetResponse(url, cachedResp, rawBytes);
      const bytes = await maybeDecompressGzip(rawBytes);
      logger.info('Cache hit', {
        url,
        compressedBytes: rawBytes.byteLength,
        decompressedBytes: bytes.byteLength,
      });
      return { bytes, cached: true };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn('Evicting invalid cached entry', { url, reason });
      await cache.delete(url);
    }
  }

  logger.info('Cache miss, fetching asset', { url });
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url} (${response.status})`);
  }

  const totalBytes = Number(response.headers?.get?.('content-length')) || 0;
  const responseClone = response.clone();
  let compressed: Uint8Array;

  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgressChunk(value.byteLength, totalBytes);
      }
    }
    compressed = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      compressed.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const buf = await response.arrayBuffer();
    compressed = new Uint8Array(buf);
    onProgressChunk(compressed.byteLength, compressed.byteLength);
  }

  validateAssetResponse(url, response, compressed);
  const bytes = await maybeDecompressGzip(compressed);
  await cache.put(url, responseClone);
  logger.debug('Asset fetched and cached', {
    url,
    compressedBytes: compressed.byteLength,
    decompressedBytes: bytes.byteLength,
  });
  return { bytes, cached: false };
}

function joinCommittedWords(words: Array<{ text: string; join: boolean }>): string {
  let out = '';
  for (const w of words) {
    if (!out || w.join) {
      out += w.text;
    } else {
      out += ` ${w.text}`;
    }
  }
  return out.trim();
}

function extractSegmentText(part: string | Array<string | RawTinyAsrWord> | undefined): string {
  if (!part) return '';
  if (typeof part === 'string') return part;
  if (Array.isArray(part)) {
    const mapped = part.map((w) =>
      typeof w === 'string'
        ? { text: w, join: false }
        : { text: w?.text || '', join: Boolean(w?.join) }
    );
    return joinCommittedWords(mapped);
  }
  return String(part);
}

export function emitEventsFromJson(jsonText: string): void {
  if (!jsonText) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return;
  }
  if (!Array.isArray(parsed)) return;

  for (const rawEv of parsed) {
    const ev = rawEv as RawTinyAsrEvent;
    if (ev.type === 'commit' || Array.isArray(ev.words)) {
      const mapped: TranscriptWord[] = (ev.words || []).map((w) => ({
        text: w.text || '',
        startMs: sessionAudioOffsetMs + Math.round((w.start ?? 0) * 1000),
        endMs: sessionAudioOffsetMs + Math.round((w.end ?? 0) * 1000),
        join: Boolean(w.join),
      }));
      committedWords = committedWords.concat(mapped);
      committedText = joinCommittedWords(committedWords);
      hasPendingPartial = false;
      postWorkerMessage({
        type: 'TRANSCRIPT_UPDATE',
        words: [...committedWords],
        fullText: committedText,
        isFinal: true,
      });
    } else if (ev.type === 'partial' || 'open' in ev || 'tail' in ev) {
      const openText = extractSegmentText(ev.open);
      const tailText = extractSegmentText(ev.tail);
      hasPendingPartial = Boolean(openText || tailText);
      const partialText = [committedText, openText, tailText].filter(Boolean).join(' ').trim();
      postWorkerMessage({
        type: 'TRANSCRIPT_UPDATE',
        words: [...committedWords],
        fullText: partialText,
        isFinal: false,
      });
    }
  }
}

function ensurePcmBuffer(byteLength: number): number {
  const api = requireExportsApi();
  if (pcmBufPtr && pcmBufCapacity >= byteLength) {
    return pcmBufPtr;
  }
  if (pcmBufPtr) {
    api.tinyasr_dealloc(pcmBufPtr, pcmBufCapacity);
    pcmBufPtr = 0;
    pcmBufCapacity = 0;
  }
  const allocBytesLen = Math.max(byteLength, DEFAULT_PCM_BUFFER_BYTES);
  pcmBufPtr = api.tinyasr_alloc(allocBytesLen);
  pcmBufCapacity = allocBytesLen;
  return pcmBufPtr;
}

function freePcmBuffer(): void {
  if (exportsApi && pcmBufPtr) {
    exportsApi.tinyasr_dealloc(pcmBufPtr, pcmBufCapacity);
  }
  pcmBufPtr = 0;
  pcmBufCapacity = 0;
}

function finishActiveSession({ keepPcmBuffer = false }: { keepPcmBuffer?: boolean } = {}): void {
  if (!exportsApi || !sessionHandle) {
    if (!keepPcmBuffer) freePcmBuffer();
    return;
  }
  try {
    const finalPtr = exportsApi.tinyasr_session_finish(sessionHandle);
    if (finalPtr) {
      emitEventsFromJson(readCString(finalPtr));
    }
  } finally {
    exportsApi.tinyasr_session_free(sessionHandle);
    sessionHandle = 0;
    if (!keepPcmBuffer) {
      freePcmBuffer();
    }
  }
}

function openAsrSession(activeLang: AsrLangCode): void {
  const api = requireExportsApi();
  const langsCstr = allocCString(activeLang);
  const startLangCstr = allocCString(activeLang);

  try {
    sessionHandle = api.tinyasr_session_new(
      modelHandle,
      langsCstr.ptr,
      startLangCstr.ptr,
      api.tinyasr_clock(),
      1
    );
    if (!sessionHandle) {
      throw new Error('tinyasr_session_new failed');
    }
    ensurePcmBuffer(DEFAULT_PCM_BUFFER_BYTES);
    logger.info('tinyasr_session_new succeeded', {
      sessionHandle,
      lang: activeLang,
      wasmBinary: activeWasmBinary,
      threads: helperCount + 1,
    });
  } finally {
    api.tinyasr_dealloc(langsCstr.ptr, langsCstr.len);
    api.tinyasr_dealloc(startLangCstr.ptr, startLangCstr.len);
  }
}

function terminateHelpers(): void {
  for (const w of helperWorkers) {
    try {
      w.terminate();
    } catch {
      // Ignore terminate errors
    }
  }
  helperWorkers = [];
  helperCount = 0;
  if (helperBlobUrl && typeof URL?.revokeObjectURL === 'function') {
    URL.revokeObjectURL(helperBlobUrl);
  }
  helperBlobUrl = null;
}

async function loadWasmInstance(url: string, variant: 'mt' | 'st'): Promise<void> {
  terminateHelpers();
  const wasmResp = await fetch(url);
  if (!wasmResp.ok) {
    throw new Error(`Failed to fetch ${url} (${wasmResp.status})`);
  }
  const wasmBytes = await wasmResp.arrayBuffer();
  validateAssetResponse(url, wasmResp, new Uint8Array(wasmBytes));

  let sharedMem: WebAssembly.Memory | null = null;
  let ctl: Int32Array | null = null;
  let imports: WebAssembly.Imports;
  if (variant === 'mt') {
    sharedMem = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
    ctl = new Int32Array(new SharedArrayBuffer(64));
    imports = {
      env: {
        memory: sharedMem,
        now: () => performance.now() / 1000,
        parallel_for: (n: number, task: number, ctx: number) => {
          if (!ctl) return;
          ctl[1] = n;
          ctl[4] = task;
          ctl[5] = ctx;
          Atomics.store(ctl, 2, 0);
          Atomics.store(ctl, 3, 0);
          Atomics.add(ctl, 0, 1);
          Atomics.notify(ctl, 0);
          for (;;) {
            const i = Atomics.add(ctl, 2, 1);
            if (i >= n) break;
            exportsApi?.tinyasr_web_task?.(task, ctx, i);
          }
          for (let k = 0; Atomics.load(ctl, 3) < helperCount; k += 1) {
            if (k > HELPER_SPIN) Atomics.wait(ctl, 3, Atomics.load(ctl, 3), 1);
          }
        },
      },
    };
  } else {
    imports = {
      env: { now: () => performance.now() / 1000 },
    };
  }

  const desiredThreads =
    variant === 'mt' && self.crossOriginIsolated
      ? Math.min(4, navigator?.hardwareConcurrency || 1)
      : 1;
  const canSpawnHelpers =
    desiredThreads > 1 &&
    typeof Worker === 'function' &&
    typeof WebAssembly.compile === 'function' &&
    typeof URL?.createObjectURL === 'function';

  let compiledMod: WebAssembly.Module | null = null;
  let instance: WebAssembly.Instance;
  if (canSpawnHelpers) {
    compiledMod = await WebAssembly.compile(wasmBytes);
    instance = await WebAssembly.instantiate(compiledMod, imports);
  } else {
    const res = await WebAssembly.instantiate(wasmBytes, imports);
    instance = res.instance;
  }

  exportsApi = instance.exports as TinyAsrWasmExports;
  wasmMemory = exportsApi.memory || sharedMem;
  activeWasmBinary = url.split('/').pop() || url;

  if (canSpawnHelpers && compiledMod && sharedMem && ctl) {
    const api = exportsApi;
    helperCount = desiredThreads - 1;
    helperBlobUrl = URL.createObjectURL(
      new Blob([HELPER_WORKER_CODE], { type: 'application/javascript' })
    );
    await Promise.all(
      Array.from({ length: helperCount }, () => {
        const w = new Worker(helperBlobUrl as string);
        helperWorkers.push(w);
        return new Promise<void>((resolve, reject) => {
          w.onmessage = () => resolve();
          w.onerror = (err) => reject(err);
          const stackTop = api.tinyasr_alloc(HELPER_STACK_BYTES) + HELPER_STACK_BYTES;
          w.postMessage({
            mod: compiledMod,
            memory: sharedMem,
            top: stackTop,
            tls: 0,
            ctl,
            spin: HELPER_SPIN,
          });
        });
      })
    );
  }
}

async function initEngine(
  payload: Extract<AsrWorkerInMessage, { type: 'INIT' }>
): Promise<void> {
  const {
    lang = 'uk',
    modelUrl = DEFAULT_MODEL_URL,
    vadUrl = DEFAULT_VAD_URL,
    wasmUrl,
    endpointSilenceMs: nextEndpointSilenceMs,
  } = payload;

  if (typeof nextEndpointSilenceMs === 'number' && nextEndpointSilenceMs >= 0) {
    endpointSilenceMs = nextEndpointSilenceMs;
  }

  finishActiveSession();
  committedWords = [];
  committedText = '';
  hasPendingPartial = false;
  silenceAccumMs = 0;
  sessionAudioMs = 0;
  sessionAudioOffsetMs = 0;

  let loadedBytes = 0;
  const onProgressChunk = (delta: number, knownTotal: number) => {
    loadedBytes += delta;
    const denom = Math.max(knownTotal || 0, ESTIMATED_TOTAL_BYTES);
    const percent = Math.min(99, Math.round((loadedBytes / denom) * 100));
    postWorkerMessage({ type: 'MODEL_PROGRESS', percent, cached: false });
  };

  const [modelRes, vadRes] = await Promise.all([
    fetchCachedBytes(modelUrl, onProgressChunk),
    fetchCachedBytes(vadUrl, onProgressChunk),
  ]);

  postWorkerMessage({
    type: 'MODEL_PROGRESS',
    percent: 100,
    cached: modelRes.cached && vadRes.cached,
  });

  const wasmConfig = resolveWasmConfig(wasmUrl);
  try {
    await loadWasmInstance(wasmConfig.url, wasmConfig.variant);
  } catch (err) {
    if (wasmConfig.variant === 'mt' && !wasmConfig.explicit) {
      logger.warn('MT WASM instantiation failed, falling back to ST', { err });
      await loadWasmInstance(DEFAULT_ST_WASM_URL, 'st');
    } else {
      throw err;
    }
  }

  const api = requireExportsApi();
  const modelAlloc = allocBytes(modelRes.bytes);
  const vadAlloc = allocBytes(vadRes.bytes);
  const errPtr = api.tinyasr_alloc(256);
  new Uint8Array(getMemoryBuffer(), errPtr, 256).fill(0);

  try {
    modelHandle = api.tinyasr_load(
      modelAlloc.ptr,
      modelAlloc.len,
      vadAlloc.ptr,
      vadAlloc.len,
      errPtr,
      256
    );
    if (!modelHandle) {
      throw new Error(readCString(errPtr) || 'tinyasr_load failed');
    }
    if (
      helperCount > 0 &&
      api.tinyasr_set_parallel_for &&
      api.tinyasr_web_parallel_for
    ) {
      api.tinyasr_set_parallel_for(
        modelHandle,
        api.tinyasr_web_parallel_for(),
        0,
        helperCount + 1
      );
    }
    logger.info('tinyasr_load succeeded', {
      modelHandle,
      threads: helperCount + 1,
      modelBytes: modelRes.bytes.byteLength,
      vadBytes: vadRes.bytes.byteLength,
    });
  } finally {
    api.tinyasr_dealloc(modelAlloc.ptr, modelAlloc.len);
    api.tinyasr_dealloc(vadAlloc.ptr, vadAlloc.len);
    api.tinyasr_dealloc(errPtr, 256);
  }

  currentActiveLang = String(lang).startsWith('uk') ? 'uk' : 'en';
  openAsrSession(currentActiveLang);

  postWorkerMessage({ type: 'MODEL_READY' });
}

self.onmessage = async (event: MessageEvent<AsrWorkerInMessage>) => {
  const payload = event.data;
  if (!payload) return;

  if (payload.type === 'INIT') {
    try {
      await initEngine(payload);
    } catch (err) {
      logger.error('ENGINE_ERROR', { phase: 'INIT', err });
      postWorkerMessage({
        type: 'ENGINE_ERROR',
        message: err instanceof Error ? err.message : 'Failed to initialize tinyasr worker',
      });
    }
    return;
  }

  if (payload.type === 'AUDIO_CHUNK') {
    if (!exportsApi || !sessionHandle) return;
    try {
      const samples = normalizePcmChunk(payload.samples);
      chunkCounter += 1;
      const audioMs = (samples.length / 16000) * 1000;
      sessionAudioMs += audioMs;
      const rms = computeChunkRms(samples);
      const pcmPtr = ensurePcmBuffer(samples.byteLength);
      new Float32Array(getMemoryBuffer(), pcmPtr, samples.length).set(samples);

      const t0 = performance.now();
      const jsonPtr = exportsApi.tinyasr_session_push(sessionHandle, pcmPtr, samples.length);
      const inferMs = performance.now() - t0;

      totalAudioMs += audioMs;
      totalInferMs += inferMs;
      const now = performance.now();
      if (lastChunkLogMs === 0 || now - lastChunkLogMs >= CHUNK_LOG_INTERVAL_MS) {
        lastChunkLogMs = now;
        const rtf = audioMs > 0 ? inferMs / audioMs : 0;
        const avgRtf = totalAudioMs > 0 ? totalInferMs / totalAudioMs : 0;
        logger.debug('Audio chunk stats', {
          chunkCount: chunkCounter,
          sampleCount: samples.length,
          sampleRate: 16000,
          rms: Number(rms.toFixed(5)),
          wasmBinary: activeWasmBinary,
          crossOriginIsolated: Boolean(self.crossOriginIsolated),
          inferMs: Number(inferMs.toFixed(2)),
          rtf: Number(rtf.toFixed(4)),
          avgRtf: Number(avgRtf.toFixed(4)),
        });
      }

      if (jsonPtr) {
        const rawJson = readCString(jsonPtr);
        if (rawJson && rawJson !== '[]') {
          logger.debug('tinyasr_session_push raw events', { json: rawJson });
          emitEventsFromJson(rawJson);
        }
      }

      if (rms >= ENDPOINT_SILENCE_RMS) {
        silenceAccumMs = 0;
      } else if (hasPendingPartial) {
        silenceAccumMs += audioMs;
        if (silenceAccumMs >= endpointSilenceMs) {
          logger.debug('Endpointing flush after post-speech silence', {
            silenceMs: Math.round(silenceAccumMs),
            endpointSilenceMs,
          });
          finishActiveSession({ keepPcmBuffer: true });
          sessionAudioOffsetMs += Math.round(sessionAudioMs);
          sessionAudioMs = 0;
          silenceAccumMs = 0;
          hasPendingPartial = false;
          openAsrSession(currentActiveLang);
        }
      }
    } catch (err) {
      logger.error('ENGINE_ERROR', { phase: 'AUDIO_CHUNK', err });
      postWorkerMessage({
        type: 'ENGINE_ERROR',
        message: err instanceof Error ? err.message : 'Failed to process audio chunk',
      });
    }
    return;
  }

  if (payload.type === 'FINISH' || payload.type === 'RESET') {
    finishActiveSession();
    committedWords = [];
    committedText = '';
    hasPendingPartial = false;
    silenceAccumMs = 0;
    sessionAudioMs = 0;
    sessionAudioOffsetMs = 0;
  }
};
