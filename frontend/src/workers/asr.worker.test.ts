import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AsrWorkerInMessage, AsrWorkerOutMessage } from '../types/asr';

interface MockWorkerSelf {
  crossOriginIsolated: boolean;
  onmessage: ((event: { data: AsrWorkerInMessage }) => Promise<void> | void) | null;
  postMessage: ReturnType<typeof vi.fn>;
}

interface MockResponseLike {
  ok: boolean;
  status: number;
  headers: {
    get: (name: string) => string | null;
  };
  arrayBuffer: () => Promise<ArrayBuffer>;
  clone: () => MockResponseLike;
}

describe('workers/asr.worker.js', () => {
  let postedMessages: AsrWorkerOutMessage[];
  let origSelf: typeof globalThis.self;
  let origFetch: typeof globalThis.fetch;
  let origCaches: typeof globalThis.caches;
  let origWebAssembly: typeof globalThis.WebAssembly;
  let origDecompressionStream: typeof globalThis.DecompressionStream;

  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    postedMessages = [];
    origSelf = globalThis.self;
    origFetch = globalThis.fetch;
    origCaches = globalThis.caches;
    origWebAssembly = globalThis.WebAssembly;
    origDecompressionStream = globalThis.DecompressionStream;

    const mockSelf: MockWorkerSelf = {
      crossOriginIsolated: false,
      onmessage: null,
      postMessage: vi.fn((msg: AsrWorkerOutMessage) => postedMessages.push(msg)),
    };
    Object.defineProperty(globalThis, 'self', {
      value: mockSelf,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'self', {
      value: origSelf,
      configurable: true,
      writable: true,
    });
    globalThis.fetch = origFetch;
    Object.defineProperty(globalThis, 'caches', { value: origCaches, configurable: true });
    globalThis.WebAssembly = origWebAssembly;
    globalThis.DecompressionStream = origDecompressionStream;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  function makeResponse(
    bytes: Uint8Array | string,
    {
      ok = true,
      status = 200,
      headers = {},
    }: { ok?: boolean; status?: number; headers?: Record<string, string> } = {}
  ): MockResponseLike {
    const u8 = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
    const hdrMap = new Map(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])
    );
    const resp: MockResponseLike = {
      ok,
      status,
      headers: {
        get: (name: string) => hdrMap.get(name.toLowerCase()) ?? null,
      },
      arrayBuffer: async () => u8.slice().buffer,
      clone: () => makeResponse(u8, { ok, status, headers }),
    };
    return resp;
  }

  function getWorkerOnMessage(): (ev: { data: AsrWorkerInMessage }) => Promise<void> | void {
    const s = globalThis.self as unknown as MockWorkerSelf;
    return s.onmessage!;
  }

  it('rejects HTML 404 SPA fallbacks, empty buffers, and truncated caches, auto-evicting and re-fetching', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const store = new Map<string, MockResponseLike>();
    const deleteSpy = vi.fn(async (k: string) => store.delete(k));
    const putSpy = vi.fn(async (k: string, v: MockResponseLike) => {
      store.set(k, v);
    });
    Object.defineProperty(globalThis, 'caches', {
      value: {
        open: vi.fn(async () => ({
          match: async (k: string) => store.get(k),
          put: putSpy,
          delete: deleteSpy,
        })),
      },
      configurable: true,
    });

    const worker = await import('./asr.worker');

    store.set(
      '/models/test.bin',
      makeResponse('<!DOCTYPE html><html><body>SPA</body></html>', {
        headers: { 'content-type': 'text/html' },
      })
    );
    const validModelBytes = new Uint8Array([1, 2, 3, 4, 5]);
    globalThis.fetch = vi.fn(async () =>
      makeResponse(validModelBytes, {
        headers: { 'content-type': 'application/octet-stream', 'content-length': '5' },
      })
    ) as unknown as typeof fetch;

    const res1 = await worker.fetchCachedBytes('/models/test.bin', vi.fn());
    expect(deleteSpy).toHaveBeenCalledWith('/models/test.bin');
    expect(putSpy).toHaveBeenCalledTimes(1);
    expect(res1.cached).toBe(false);
    expect(Array.from(res1.bytes)).toEqual([1, 2, 3, 4, 5]);
    expect(warnSpy).toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalled();

    store.set(
      '/models/trunc.bin',
      makeResponse(new Uint8Array([1, 2]), { headers: { 'content-length': '100' } })
    );
    globalThis.fetch = vi.fn(async () =>
      makeResponse(new Uint8Array([9, 8, 7]), { headers: { 'content-length': '3' } })
    ) as unknown as typeof fetch;
    const res2 = await worker.fetchCachedBytes('/models/trunc.bin', vi.fn());
    expect(deleteSpy).toHaveBeenCalledWith('/models/trunc.bin');
    expect(res2.cached).toBe(false);

    store.set('/models/empty.bin', makeResponse(new Uint8Array([])));
    const res3 = await worker.fetchCachedBytes('/models/empty.bin', vi.fn());
    expect(deleteSpy).toHaveBeenCalledWith('/models/empty.bin');
    expect(res3.cached).toBe(false);

    const putBefore = putSpy.mock.calls.length;
    globalThis.fetch = vi.fn(async () =>
      makeResponse('<html><body>Not Found</body></html>', { status: 200 })
    ) as unknown as typeof fetch;
    await expect(worker.fetchCachedBytes('/models/bad.bin', vi.fn())).rejects.toThrow(
      /HTML fallback/i
    );
    expect(putSpy.mock.calls.length).toBe(putBefore);

    expect(() =>
      worker.validateAssetResponse(
        '/wasm/tinyasr.wasm',
        makeResponse('not wasm') as unknown as Response,
        new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08])
      )
    ).toThrow(/Invalid WASM/i);
  });

  it('normalizes PCM chunks strictly to [-1.0, 1.0] Float32Array and handles partial array/string events', async () => {
    const worker = await import('./asr.worker');

    const normalized = worker.normalizePcmChunk([1.75, -2.5, 0.25, Number.NaN, Infinity]);
    expect(normalized).toBeInstanceOf(Float32Array);
    expect(Array.from(normalized)).toEqual([1, -1, 0.25, 0, 0]);
    expect(() => worker.normalizePcmChunk(new Float32Array(0))).toThrow(/empty/i);

    worker.emitEventsFromJson(JSON.stringify([{ type: 'partial', open: [], tail: [] }]));
    expect(postedMessages.at(-1)).toEqual({
      type: 'TRANSCRIPT_UPDATE',
      words: [],
      fullText: '',
      isFinal: false,
    });

    worker.emitEventsFromJson(
      JSON.stringify([
        {
          type: 'partial',
          open: [{ text: 'hel' }, { text: 'lo', join: true }],
          tail: ['world'],
        },
      ])
    );
    expect(postedMessages.at(-1)).toEqual({
      type: 'TRANSCRIPT_UPDATE',
      words: [],
      fullText: 'hello world',
      isFinal: false,
    });
  });

  it('logs INIT, WASM mt/st selection + fallback, handles, throttled chunk stats, raw push JSON, and ENGINE_ERROR', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    (globalThis.self as unknown as MockWorkerSelf).crossOriginIsolated = true;
    (globalThis as { SharedArrayBuffer: unknown }).SharedArrayBuffer = ArrayBuffer;
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });

    const store = new Map<string, MockResponseLike>();
    Object.defineProperty(globalThis, 'caches', {
      value: {
        open: vi.fn(async () => ({
          match: async (k: string) => store.get(k),
          put: async (k: string, v: MockResponseLike) => store.set(k, v),
          delete: async (k: string) => store.delete(k),
        })),
      },
      configurable: true,
    });

    const wasmMagic = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    const enc = new TextEncoder();
    const fakeMem = new ArrayBuffer(4 * 1024 * 1024);
    const memView = new Uint8Array(fakeMem);
    const pushJson = JSON.stringify([
      { type: 'commit', words: [{ text: 'hello', start: 0.1, end: 0.5 }] },
    ]);
    const pushJsonPtr = 512;
    memView.set(enc.encode(`${pushJson}\0`), pushJsonPtr);

    let allocOffset = 64;
    const mockExports = {
      memory: { buffer: fakeMem },
      tinyasr_alloc: vi.fn((len: number) => {
        const ptr = allocOffset;
        allocOffset += (len + 11) & ~3;
        return ptr;
      }),
      tinyasr_dealloc: vi.fn(),
      tinyasr_load: vi.fn(() => 101),
      tinyasr_clock: vi.fn(() => 123.4),
      tinyasr_session_new: vi.fn(() => 202),
      tinyasr_session_push: vi.fn(() => pushJsonPtr),
      tinyasr_session_finish: vi.fn(() => 0),
      tinyasr_session_free: vi.fn(),
    };

    let wasmCalls = 0;
    globalThis.WebAssembly = {
      Memory: class {
        buffer = fakeMem;
      },
      instantiate: vi.fn(async () => {
        wasmCalls += 1;
        if (wasmCalls === 1) {
          throw new Error('MT shared memory unsupported');
        }
        return { instance: { exports: mockExports } };
      }),
    } as unknown as typeof WebAssembly;

    globalThis.fetch = vi.fn(async (url: string) => {
      if (url.endsWith('.wasm')) {
        return makeResponse(wasmMagic, {
          headers: { 'content-type': 'application/wasm', 'content-length': '8' },
        });
      }
      return makeResponse(new Uint8Array([10, 20, 30]), {
        headers: { 'content-length': '3' },
      });
    }) as unknown as typeof fetch;

    await import('./asr.worker');

    await getWorkerOnMessage()({
      data: { type: 'INIT', lang: 'en' },
    });

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('falling back to ST'));
    expect(postedMessages.some((m) => m.type === 'MODEL_READY')).toBe(true);
    const logs = logSpy.mock.calls.map((c) => String(c[0]));
    expect(logs.some((l) => l.includes('tinyasr_load') && l.includes('101'))).toBe(true);
    expect(logs.some((l) => l.includes('tinyasr_session_new') && l.includes('202'))).toBe(true);
    expect(logs.some((l) => l.includes('"wasmBinary":"tinyasr.wasm"'))).toBe(true);

    const firstSessionCall = mockExports.tinyasr_session_new.mock.calls[0] as unknown as number[];
    const langsPtr = firstSessionCall[1] ?? 0;
    const startLangPtr = firstSessionCall[2] ?? 0;
    const readStr = (p: number) => {
      let end = p;
      while (memView[end] !== 0) end += 1;
      return new TextDecoder().decode(memView.subarray(p, end));
    };
    expect(readStr(langsPtr)).toBe('en');
    expect(readStr(startLangPtr)).toBe('en');

    const allocCallsAfterInit = mockExports.tinyasr_alloc.mock.calls.length;
    await getWorkerOnMessage()({
      data: { type: 'AUDIO_CHUNK', samples: new Float32Array([1.5, -1.5, 0.2]) },
    });
    await getWorkerOnMessage()({
      data: { type: 'AUDIO_CHUNK', samples: new Float32Array([0.1, 0.2, 0.3]) },
    });
    expect(mockExports.tinyasr_alloc.mock.calls.length).toBe(allocCallsAfterInit);

    const lastPushCall = mockExports.tinyasr_session_push.mock.calls.at(-1) as unknown as number[];
    const lastPushPtr = lastPushCall[1] ?? 0;
    const pushedSlice = new Float32Array(fakeMem, lastPushPtr, 3);
    expect(Array.from(pushedSlice)).toEqual([
      expect.closeTo(0.1, 5),
      expect.closeTo(0.2, 5),
      expect.closeTo(0.3, 5),
    ]);
    expect(
      postedMessages.some((m) => m.type === 'TRANSCRIPT_UPDATE' && m.fullText === 'hello')
    ).toBe(true);
    expect(logSpy.mock.calls.some((c) => String(c[0]).includes('tinyasr_session_push raw events'))).toBe(
      true
    );
    expect(logSpy.mock.calls.some((c) => String(c[0]).includes('"rtf":'))).toBe(true);

    await getWorkerOnMessage()({
      data: { type: 'AUDIO_CHUNK', samples: new Float32Array(1200).fill(0.05) },
    });
    expect(mockExports.tinyasr_alloc.mock.calls.length).toBe(allocCallsAfterInit + 1);

    await getWorkerOnMessage()({ data: { type: 'FINISH' } });
    expect(mockExports.tinyasr_session_free).toHaveBeenCalledWith(202);

    mockExports.tinyasr_load.mockReturnValueOnce(0);
    await getWorkerOnMessage()({
      data: { type: 'INIT', lang: 'uk-UA', wasmUrl: '/wasm/tinyasr.wasm' },
    });
    expect(errorSpy).toHaveBeenCalled();
    expect(postedMessages.some((m) => m.type === 'ENGINE_ERROR')).toBe(true);
  });

  it('spawns MT helper workers and calls tinyasr_set_parallel_for when crossOriginIsolated + Worker + compile exist', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    (globalThis.self as unknown as MockWorkerSelf).crossOriginIsolated = true;
    (globalThis as { SharedArrayBuffer: unknown }).SharedArrayBuffer = ArrayBuffer;
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });

    const store = new Map<string, MockResponseLike>();
    Object.defineProperty(globalThis, 'caches', {
      value: {
        open: vi.fn(async () => ({
          match: async (k: string) => store.get(k),
          put: async (k: string, v: MockResponseLike) => store.set(k, v),
          delete: async (k: string) => store.delete(k),
        })),
      },
      configurable: true,
    });

    const wasmMagic = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    globalThis.fetch = vi.fn(async (url: string) => {
      if (url.endsWith('.wasm')) {
        return makeResponse(wasmMagic, { headers: { 'content-length': '8' } });
      }
      return makeResponse(new Uint8Array([1, 2, 3]), { headers: { 'content-length': '3' } });
    }) as unknown as typeof fetch;

    const fakeMem = new ArrayBuffer(4 * 1024 * 1024);
    let offset = 64;
    const setParallelForSpy = vi.fn();
    const mockMtExports = {
      __tls_size: { value: 16 },
      __wasm_init_tls: vi.fn(),
      tinyasr_alloc: vi.fn((len: number) => {
        const ptr = offset;
        offset += (len + 11) & ~3;
        return ptr;
      }),
      tinyasr_dealloc: vi.fn(),
      tinyasr_load: vi.fn(() => 555),
      tinyasr_set_parallel_for: setParallelForSpy,
      tinyasr_web_parallel_for: vi.fn(() => 99),
      tinyasr_web_task: vi.fn(),
      tinyasr_clock: vi.fn(() => 1.0),
      tinyasr_session_new: vi.fn(() => 777),
      tinyasr_session_push: vi.fn(() => 0),
      tinyasr_session_finish: vi.fn(() => 0),
      tinyasr_session_free: vi.fn(),
    };

    const helpers: unknown[] = [];
    const origWorker = globalThis.Worker;
    class HelperWorkerStub {
      onmessage: ((e: { data: string }) => void) | null = null;
      terminate = vi.fn();
      postMessage = vi.fn(() => {
        queueMicrotask(() => this.onmessage?.({ data: 'up' }));
      });
      constructor() {
        helpers.push(this);
      }
    }
    (globalThis as { Worker?: typeof Worker }).Worker = HelperWorkerStub as unknown as typeof Worker;
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:helper');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    globalThis.WebAssembly = {
      Memory: class {
        buffer = fakeMem;
      },
      compile: vi.fn(async () => ({ compiled: true })),
      instantiate: vi.fn(async () => ({ exports: mockMtExports })),
    } as unknown as typeof WebAssembly;

    await import('./asr.worker');
    await getWorkerOnMessage()({ data: { type: 'INIT', lang: 'uk' } });

    expect(helpers).toHaveLength(3);
    expect(setParallelForSpy).toHaveBeenCalledWith(555, 99, 0, 4);
    expect(
      logSpy.mock.calls.some(
        (c) =>
          String(c[0]).includes('"wasmBinary":"tinyasr-mt.wasm"') &&
          String(c[0]).includes('"threads":4')
      )
    ).toBe(true);

    await getWorkerOnMessage()({ data: { type: 'FINISH' } });
    (globalThis as { Worker?: typeof Worker }).Worker = origWorker;
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
  });

  it('tightens endpointing by flushing pending partials after post-speech silence (~550ms) and preserving monotonic timestamps', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const store = new Map<string, MockResponseLike>();
    Object.defineProperty(globalThis, 'caches', {
      value: {
        open: vi.fn(async () => ({
          match: async (k: string) => store.get(k),
          put: async (k: string, v: MockResponseLike) => store.set(k, v),
          delete: async (k: string) => store.delete(k),
        })),
      },
      configurable: true,
    });

    const wasmMagic = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    globalThis.fetch = vi.fn(async (url: string) => {
      if (url.endsWith('.wasm')) {
        return makeResponse(wasmMagic, { headers: { 'content-length': '8' } });
      }
      return makeResponse(new Uint8Array([1, 2, 3]), { headers: { 'content-length': '3' } });
    }) as unknown as typeof fetch;

    const fakeMem = new ArrayBuffer(65536);
    const memView = new Uint8Array(fakeMem);
    const enc = new TextEncoder();
    const partialPtr = 4096;
    const commitPtr = 8192;
    const emptyPtr = 12288;
    memView.set(
      enc.encode(`${JSON.stringify([{ type: 'partial', open: ['привіт'], tail: [] }])}\0`),
      partialPtr
    );
    memView.set(
      enc.encode(
        `${JSON.stringify([{ type: 'commit', words: [{ text: 'привіт', start: 0.1, end: 0.4 }] }])}\0`
      ),
      commitPtr
    );
    memView.set(enc.encode('[]\0'), emptyPtr);

    let offset = 16384;
    let pushCall = 0;
    const mockExports = {
      memory: { buffer: fakeMem },
      tinyasr_alloc: vi.fn((len: number) => {
        const ptr = offset;
        offset += (len + 11) & ~3;
        return ptr;
      }),
      tinyasr_dealloc: vi.fn(),
      tinyasr_load: vi.fn(() => 101),
      tinyasr_clock: vi.fn(() => 10),
      tinyasr_session_new: vi.fn(() => 202),
      tinyasr_session_push: vi.fn(() => {
        pushCall += 1;
        return pushCall === 1 ? partialPtr : emptyPtr;
      }),
      tinyasr_session_finish: vi.fn(() => commitPtr),
      tinyasr_session_free: vi.fn(),
    };
    globalThis.WebAssembly = {
      instantiate: vi.fn(async () => ({ instance: { exports: mockExports } })),
    } as unknown as typeof WebAssembly;

    await import('./asr.worker');
    await getWorkerOnMessage()({
      data: { type: 'INIT', lang: 'uk', wasmUrl: '/wasm/tinyasr.wasm', endpointSilenceMs: 550 },
    });

    await getWorkerOnMessage()({
      data: { type: 'AUDIO_CHUNK', samples: new Float32Array(640).fill(0.2) },
    });
    expect(postedMessages.at(-1)).toMatchObject({
      type: 'TRANSCRIPT_UPDATE',
      fullText: 'привіт',
      isFinal: false,
    });

    for (let i = 0; i < 15; i += 1) {
      await getWorkerOnMessage()({
        data: { type: 'AUDIO_CHUNK', samples: new Float32Array(640).fill(0.0001) },
      });
    }

    expect(mockExports.tinyasr_session_finish).toHaveBeenCalledTimes(1);
    expect(mockExports.tinyasr_session_new).toHaveBeenCalledTimes(2);
    expect(
      postedMessages.some(
        (m) => m.type === 'TRANSCRIPT_UPDATE' && m.isFinal === true && m.fullText === 'привіт'
      )
    ).toBe(true);
    expect(logSpy.mock.calls.some((c) => String(c[0]).includes('Endpointing flush'))).toBe(true);
  });
});
