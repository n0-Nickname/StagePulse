import { createLogger } from '../utils/logger';
import type {
  AsrWorkerInMessage,
  AsrWorkerOutMessage,
  ModelProgressState,
  TranscriptUpdatePayload,
} from '../types/asr';

const logger = createLogger('ASR:Adapter');
const CHUNK_LOG_INTERVAL_MS = 2000;

export interface AsrEngineAdapterOptions {
  workerFactory?: (() => Worker) | undefined;
  modelUrl?: string | undefined;
  vadUrl?: string | undefined;
  wasmUrl?: string | undefined;
}

export interface AsrEngineInitOptions {
  lang?: string | undefined;
  onProgress?: ((progress: ModelProgressState) => void) | undefined;
  onTranscript?: ((update: TranscriptUpdatePayload) => void) | undefined;
  onError?: ((error: Error) => void) | undefined;
  onReady?: (() => void) | undefined;
}

export class AsrEngineAdapter {
  private readonly workerFactory: (() => Worker) | undefined;
  private readonly modelUrl: string | undefined;
  private readonly vadUrl: string | undefined;
  private readonly wasmUrl: string | undefined;
  private worker: Worker | null = null;
  private chunksSent = 0;
  private lastChunkLogMs = 0;

  constructor({ workerFactory, modelUrl, vadUrl, wasmUrl }: AsrEngineAdapterOptions = {}) {
    this.workerFactory = workerFactory;
    this.modelUrl = modelUrl;
    this.vadUrl = vadUrl;
    this.wasmUrl = wasmUrl;
  }

  init({
    lang = 'uk',
    onProgress,
    onTranscript,
    onError,
    onReady,
  }: AsrEngineInitOptions = {}): Promise<void> {
    if (!this.workerFactory && typeof globalThis.Worker === 'undefined') {
      logger.error('Web Worker API unavailable');
      return Promise.reject(new Error('Web Worker API unavailable'));
    }

    const worker = this.workerFactory
      ? this.workerFactory()
      : new Worker(new URL('../workers/asr.worker.ts', import.meta.url), {
          type: 'module',
        });

    this.worker = worker;
    this.chunksSent = 0;
    this.lastChunkLogMs = 0;

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      worker.onmessage = (event: MessageEvent<AsrWorkerOutMessage>) => {
        const msg = event.data;
        if (!msg) return;

        if (msg.type === 'MODEL_PROGRESS') {
          const progress: ModelProgressState = {
            percent: Number(msg.percent ?? 0),
            cached: Boolean(msg.cached),
          };
          logger.debug('Model progress', { ...progress });
          onProgress?.(progress);
          return;
        }
        if (msg.type === 'TRANSCRIPT_UPDATE') {
          onTranscript?.({
            words: Array.isArray(msg.words) ? msg.words : [],
            fullText: msg.fullText || '',
            isFinal: Boolean(msg.isFinal),
          });
          return;
        }
        if (msg.type === 'MODEL_READY') {
          logger.info('Worker MODEL_READY', { lang });
          if (!settled) {
            settled = true;
            resolve();
          }
          onReady?.();
          return;
        }
        if (msg.type === 'ENGINE_ERROR') {
          const message = msg.message || 'ASR engine error';
          logger.error('Worker ENGINE_ERROR', { message });
          const err = new Error(message);
          if (!settled) {
            settled = true;
            reject(err);
          }
          onError?.(err);
        }
      };

      worker.onerror = (event: ErrorEvent) => {
        const message = event?.message || 'ASR worker crashed';
        logger.error('Worker crashed', { message });
        const err = new Error(message);
        if (!settled) {
          settled = true;
          reject(err);
        }
        onError?.(err);
      };

      logger.info('Sending INIT to ASR worker', {
        lang,
        modelUrl: this.modelUrl,
        vadUrl: this.vadUrl,
        wasmUrl: this.wasmUrl,
      });
      const initMsg: AsrWorkerInMessage = {
        type: 'INIT',
        lang,
        modelUrl: this.modelUrl,
        vadUrl: this.vadUrl,
        wasmUrl: this.wasmUrl,
      };
      worker.postMessage(initMsg);
    });
  }

  pushAudio(float32Chunk: Float32Array | ArrayLike<number> | null | undefined): void {
    if (!this.worker || !float32Chunk) return;
    const isStandaloneFloat32 =
      float32Chunk instanceof Float32Array &&
      float32Chunk.byteOffset === 0 &&
      float32Chunk.byteLength === float32Chunk.buffer.byteLength;
    const chunk = isStandaloneFloat32 ? float32Chunk : new Float32Array(float32Chunk);
    const sampleCount = chunk.length;
    const byteLength = chunk.byteLength;
    this.chunksSent += 1;
    const now = performance.now();
    if (this.lastChunkLogMs === 0 || now - this.lastChunkLogMs >= CHUNK_LOG_INTERVAL_MS) {
      this.lastChunkLogMs = now;
      logger.debug('Transferred AUDIO_CHUNK', {
        chunksSent: this.chunksSent,
        sampleCount,
        byteLength,
      });
    }
    const audioMsg: AsrWorkerInMessage = { type: 'AUDIO_CHUNK', samples: chunk };
    this.worker.postMessage(audioMsg, [chunk.buffer]);
  }

  finish(): void {
    const msg: AsrWorkerInMessage = { type: 'FINISH' };
    this.worker?.postMessage(msg);
  }

  reset(): void {
    const msg: AsrWorkerInMessage = { type: 'RESET' };
    this.worker?.postMessage(msg);
  }

  destroy(): void {
    if (this.worker) {
      const msg: AsrWorkerInMessage = { type: 'FINISH' };
      this.worker.postMessage(msg);
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export function createDefaultAsrEngine(options?: AsrEngineAdapterOptions): AsrEngineAdapter {
  return new AsrEngineAdapter(options);
}
