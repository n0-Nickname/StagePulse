import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AsrEngineAdapter, createDefaultAsrEngine } from './asrAdapter';

interface MockWorker {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
}

describe('services/asrAdapter.js', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    delete (globalThis as { Worker?: typeof Worker }).Worker;
  });

  it('rejects when Worker API is unavailable and no workerFactory is supplied', async () => {
    const adapter = createDefaultAsrEngine();
    await expect(adapter.init({ lang: 'en' })).rejects.toThrow(/Worker API unavailable/i);
  });

  it('handles MODEL_PROGRESS, MODEL_READY, TRANSCRIPT_UPDATE, pushAudio transferable, reset, and destroy', async () => {
    let workerInstance: MockWorker | null = null;
    const workerFactory = (): Worker => {
      workerInstance = {
        onmessage: null,
        onerror: null,
        postMessage: vi.fn(),
        terminate: vi.fn(),
      };
      return workerInstance as unknown as Worker;
    };

    const adapter = new AsrEngineAdapter({
      workerFactory,
      modelUrl: '/models/en-ru-uk.tzf.gz',
      vadUrl: '/models/silero_vad.onnx.gz',
      wasmUrl: '/wasm/tinyasr.wasm',
    });

    const onProgress = vi.fn();
    const onTranscript = vi.fn();
    const onReady = vi.fn();

    const initPromise = adapter.init({
      lang: 'uk',
      onProgress,
      onTranscript,
      onReady,
    });

    expect(workerInstance).not.toBeNull();
    const wi = workerInstance!;

    expect(wi.postMessage).toHaveBeenCalledWith({
      type: 'INIT',
      lang: 'uk',
      modelUrl: '/models/en-ru-uk.tzf.gz',
      vadUrl: '/models/silero_vad.onnx.gz',
      wasmUrl: '/wasm/tinyasr.wasm',
    });

    wi.onmessage?.({ data: { type: 'MODEL_PROGRESS', percent: 50, cached: false } });
    expect(onProgress).toHaveBeenCalledWith({ percent: 50, cached: false });

    wi.onmessage?.({ data: null });
    wi.onmessage?.({ data: { type: 'MODEL_PROGRESS' } });

    wi.onmessage?.({ data: { type: 'MODEL_READY' } });
    await initPromise;
    expect(onReady).toHaveBeenCalledTimes(1);

    wi.onmessage?.({ data: { type: 'MODEL_READY' } });
    expect(onReady).toHaveBeenCalledTimes(2);

    wi.onmessage?.({
      data: {
        type: 'TRANSCRIPT_UPDATE',
        words: [{ text: 'hello', startMs: 0, endMs: 400 }],
        fullText: 'hello',
        isFinal: true,
      },
    });
    expect(onTranscript).toHaveBeenCalledWith({
      words: [{ text: 'hello', startMs: 0, endMs: 400 }],
      fullText: 'hello',
      isFinal: true,
    });

    wi.onmessage?.({ data: { type: 'TRANSCRIPT_UPDATE' } });
    expect(onTranscript).toHaveBeenLastCalledWith({
      words: [],
      fullText: '',
      isFinal: false,
    });

    const chunk = new Float32Array([0.1, 0.2]);
    adapter.pushAudio(chunk);
    expect(wi.postMessage).toHaveBeenLastCalledWith(
      { type: 'AUDIO_CHUNK', samples: chunk },
      [chunk.buffer]
    );

    adapter.pushAudio([0.3, 0.4]);
    adapter.pushAudio(null);

    adapter.reset();
    expect(wi.postMessage).toHaveBeenLastCalledWith({ type: 'RESET' });

    adapter.finish();
    expect(wi.postMessage).toHaveBeenLastCalledWith({ type: 'FINISH' });

    adapter.destroy();
    expect(wi.postMessage).toHaveBeenLastCalledWith({ type: 'FINISH' });
    expect(wi.terminate).toHaveBeenCalledTimes(1);
    adapter.destroy();
  });

  it('rejects init and notifies onError on ENGINE_ERROR and worker.onerror, and supports default global Worker', async () => {
    let created: MockWorker | null = null;
    class StubWorker implements MockWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: ((event: { message?: string }) => void) | null = null;
      postMessage = vi.fn();
      terminate = vi.fn();
      constructor() {
        created = this;
      }
    }
    (globalThis as { Worker?: typeof Worker }).Worker = StubWorker as unknown as typeof Worker;

    const onError = vi.fn();
    const adapter = new AsrEngineAdapter();
    const p1 = adapter.init({ onError });

    created!.onmessage?.({ data: { type: 'ENGINE_ERROR', message: 'Model fetch failed' } });
    await expect(p1).rejects.toThrow('Model fetch failed');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Model fetch failed' }));

    created!.onmessage?.({ data: { type: 'ENGINE_ERROR' } });
    created!.onerror?.({});
    expect(onError).toHaveBeenCalledTimes(3);

    const adapter2 = new AsrEngineAdapter();
    const p2 = adapter2.init({ onError });
    created!.onerror?.({ message: 'Worker crashed' });
    await expect(p2).rejects.toThrow('Worker crashed');
  });

  it('logs INIT, MODEL_READY, ENGINE_ERROR, and handles zero-copy subarray views safely', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let workerInstance: MockWorker | null = null;
    const adapter = new AsrEngineAdapter({
      workerFactory: () => {
        workerInstance = {
          onmessage: null,
          onerror: null,
          postMessage: vi.fn(),
          terminate: vi.fn(),
        };
        return workerInstance as unknown as Worker;
      },
    });

    const onError = vi.fn();
    const p = adapter.init({ lang: 'uk', onError });
    workerInstance!.onmessage?.({ data: { type: 'MODEL_READY' } });
    await p;

    const backing = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const subview = backing.subarray(1, 3);
    adapter.pushAudio(subview);
    const lastCall = workerInstance!.postMessage.mock.calls.at(-1) as [
      { type: string; samples: Float32Array },
      ArrayBuffer[],
    ];
    const [payload, transfers] = lastCall;
    expect(payload.type).toBe('AUDIO_CHUNK');
    expect(Array.from(payload.samples)).toEqual([0.20000000298023224, 0.30000001192092896]);
    expect(transfers[0]).not.toBe(backing.buffer);

    workerInstance!.onmessage?.({ data: { type: 'ENGINE_ERROR', message: 'Corrupt WASM' } });
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.parse(String(errorSpy.mock.calls[0]?.[0] ?? '{}'))).toMatchObject({
      level: 'error',
      logger: 'ASR:Adapter',
      message: 'Corrupt WASM',
    });

    expect(
      logSpy.mock.calls.some(
        (c) => String(c[0]).includes('"logger":"ASR:Adapter"') && String(c[0]).includes('INIT')
      )
    ).toBe(true);
  });
});
