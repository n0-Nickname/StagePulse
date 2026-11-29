import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TARGET_SAMPLE_RATE,
  CHUNK_SAMPLES,
  computeRms,
  computePeak,
  createAgcProcessor,
  createResampler,
  startMicCapture,
} from './micCapture';

interface MockWorkletInstance {
  port: { onmessage: ((ev: { data: Float32Array | ArrayBuffer }) => void) | null };
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockScriptProcessor {
  onaudioprocess: ((ev: { inputBuffer: { getChannelData: (ch: number) => Float32Array } }) => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

type GlobalWithAudio = typeof globalThis & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
  AudioWorkletNode?: typeof AudioWorkletNode;
};

function makeMediaStream(stopFn: () => void): MediaStream {
  return { getTracks: () => [{ stop: stopFn }] } as unknown as MediaStream;
}

describe('audio/micCapture.js', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (globalThis as GlobalWithAudio).AudioWorkletNode;
  });

  it('computes RMS, peak, and 3-tap anti-aliased resampler to 16kHz 640-sample chunks', () => {
    expect(computeRms(null)).toBe(0);
    expect(computeRms([])).toBe(0);
    expect(computeRms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 5);

    expect(computePeak(null)).toBe(0);
    expect(computePeak([])).toBe(0);
    expect(computePeak(new Float32Array([0.1, -0.75, 0.3]))).toBeCloseTo(0.75, 5);

    const chunks: Float32Array[] = [];
    const rmsVals: number[] = [];
    const push48k = createResampler(
      48000,
      4,
      (c) => chunks.push(c),
      (r) => rmsVals.push(r)
    );
    push48k(new Float32Array(0));
    push48k(new Float32Array(15).fill(0.4));
    expect(chunks.length).toBe(1);
    expect(chunks[0]?.length).toBe(4);
    expect(rmsVals[0]).toBeGreaterThan(0);

    const chunks16k: Float32Array[] = [];
    const push16k = createResampler(16000, 4, (c) => chunks16k.push(c));
    push16k(new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5]));
    expect(chunks16k.length).toBe(1);
  });

  it('throws cleanly when mediaDevices or AudioContext is missing', async () => {
    const origMedia = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    await expect(startMicCapture()).rejects.toThrow(/mediaDevices API unavailable/i);
    Object.defineProperty(navigator, 'mediaDevices', { value: origMedia, configurable: true });

    const g = globalThis as GlobalWithAudio;
    const origAC = g.AudioContext;
    const origWac = g.webkitAudioContext;
    delete g.AudioContext;
    delete g.webkitAudioContext;
    await expect(startMicCapture()).rejects.toThrow(/Web Audio API unavailable/i);
    if (origAC) g.AudioContext = origAC;
    if (origWac) g.webkitAudioContext = origWac;
  });

  it('uses native AudioContext + AudioWorkletNode with raw constraints and cleans up on stop()', async () => {
    expect(TARGET_SAMPLE_RATE).toBe(16000);
    expect(CHUNK_SAMPLES).toBe(640);

    const stopTrack = vi.fn();
    const gumSpy = vi
      .spyOn(navigator.mediaDevices, 'getUserMedia')
      .mockResolvedValueOnce(makeMediaStream(stopTrack));

    const addModule = vi.fn().mockResolvedValue(undefined);
    const closeCtx = vi.fn();
    let capturedOpts: AudioContextOptions | undefined | 'unset' = 'unset';
    const g = globalThis as GlobalWithAudio;
    const origAC = g.AudioContext;

    class StubAudioContext {
      state = 'running';
      sampleRate = 48000;
      audioWorklet = { addModule };
      constructor(opts?: AudioContextOptions) {
        capturedOpts = opts;
      }
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      close() {
        closeCtx();
      }
    }
    g.AudioContext = StubAudioContext as unknown as typeof AudioContext;

    let workletInstance: MockWorkletInstance | null = null;
    class StubWorkletNode implements MockWorkletInstance {
      port: { onmessage: ((ev: { data: Float32Array | ArrayBuffer }) => void) | null } = {
        onmessage: null,
      };
      disconnect = vi.fn();
      constructor() {
        workletInstance = this;
      }
    }
    g.AudioWorkletNode = StubWorkletNode as unknown as typeof AudioWorkletNode;

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:worklet');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const onChunk = vi.fn();
    const onRms = vi.fn();
    const capture = await startMicCapture({ onChunk, onRms, silentCheckMs: 5000 });

    expect(capturedOpts).toBeUndefined();
    expect(gumSpy).toHaveBeenCalledWith({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    expect(addModule).toHaveBeenCalledWith('blob:worklet');
    expect(capture.audioContext.sampleRate).toBe(48000);
    expect(capture.stream).toBeTruthy();

    workletInstance!.port.onmessage?.({ data: new Float32Array([0.2, -0.2]) });
    workletInstance!.port.onmessage?.({ data: new Float32Array([0.4, -0.4]).buffer });
    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(onRms).toHaveBeenCalledTimes(2);

    capture.stop();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:worklet');
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(closeCtx).toHaveBeenCalledTimes(1);

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    g.AudioContext = origAC;
  });

  it('falls back to ScriptProcessorNode and retries with { audio: true } after 2s of <0.001 peak', async () => {
    vi.useFakeTimers();
    const stopTrack1 = vi.fn();
    const stopTrack2 = vi.fn();
    const gumSpy = vi
      .spyOn(navigator.mediaDevices, 'getUserMedia')
      .mockResolvedValueOnce(makeMediaStream(stopTrack1))
      .mockResolvedValueOnce(makeMediaStream(stopTrack2));

    let scriptNode: MockScriptProcessor | null = null;
    const g = globalThis as GlobalWithAudio;
    const origAC = g.AudioContext;

    class FallbackAudioContext {
      state = 'closed';
      sampleRate = 0;
      destination = {};
      audioWorklet = {
        addModule: vi.fn().mockRejectedValue(new Error('CSP blocked')),
      };
      createMediaStreamSource() {
        return {
          connect: vi.fn(),
          disconnect: () => {
            throw new Error('already disconnected');
          },
        };
      }
      createScriptProcessor() {
        scriptNode = {
          onaudioprocess: null,
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        return scriptNode;
      }
      createGain() {
        return {
          gain: { value: 1 },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
      }
      close() {}
    }
    g.AudioContext = FallbackAudioContext as unknown as typeof AudioContext;
    g.AudioWorkletNode = class {} as unknown as typeof AudioWorkletNode;

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:bad');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const onChunk = vi.fn();
    const capture = await startMicCapture({ onChunk, chunkSize: 4, silentCheckMs: 2000 });

    scriptNode!.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.0001, 0.0002, 0.0001, 0.0001, 0.0001]) },
    });
    expect(onChunk).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    expect(gumSpy).toHaveBeenNthCalledWith(2, { audio: true });
    expect(stopTrack1).toHaveBeenCalledTimes(1);

    scriptNode!.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.2, 0.2, 0.2, 0.2, 0.2]) },
    });

    capture.stop();
    expect(stopTrack2).toHaveBeenCalledTimes(1);

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    g.AudioContext = origAC;
  });

  it('handles silent-fallback rejection and stop() racing during fallback getUserMedia', async () => {
    vi.useFakeTimers();
    const stopTrack1 = vi.fn();
    const stopTrack2 = vi.fn();
    let resolveFallback!: (stream: MediaStream) => void;
    vi.spyOn(navigator.mediaDevices, 'getUserMedia')
      .mockResolvedValueOnce(makeMediaStream(stopTrack1))
      .mockRejectedValueOnce(new Error('fallback failed'))
      .mockResolvedValueOnce(makeMediaStream(stopTrack1))
      .mockImplementationOnce(
        () =>
          new Promise<MediaStream>((res) => {
            resolveFallback = res;
          })
      );

    const g = globalThis as GlobalWithAudio;
    const origAC = g.AudioContext;
    class RaceAudioContext {
      state = 'running';
      sampleRate = 16000;
      destination = {};
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      createScriptProcessor() {
        return { onaudioprocess: null, connect: vi.fn(), disconnect: vi.fn() };
      }
      createGain() {
        return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
      }
      close() {}
    }
    g.AudioContext = RaceAudioContext as unknown as typeof AudioContext;

    const capA = await startMicCapture({ chunkSize: 4, silentCheckMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    capA.stop();

    const capB = await startMicCapture({ chunkSize: 4, silentCheckMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    capB.stop();
    resolveFallback(makeMediaStream(stopTrack2));
    await vi.waitFor(() => expect(stopTrack2).toHaveBeenCalledTimes(1));

    let healthyNode: MockScriptProcessor | null = null;
    (g.AudioContext.prototype as unknown as { createScriptProcessor: () => MockScriptProcessor }).createScriptProcessor =
      function () {
        healthyNode = { onaudioprocess: null, connect: vi.fn(), disconnect: vi.fn() };
        return healthyNode;
      };
    const gumHealthy = vi.spyOn(navigator.mediaDevices, 'getUserMedia');
    gumHealthy.mockClear();
    gumHealthy.mockResolvedValueOnce(makeMediaStream(stopTrack1));
    const capC = await startMicCapture({ chunkSize: 4, silentCheckMs: 500 });
    healthyNode!.onaudioprocess?.({
      inputBuffer: { getChannelData: () => new Float32Array([0.5, 0.2, 0.1, 0.1]) },
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(gumHealthy).toHaveBeenCalledTimes(1);
    capC.stop();

    g.AudioContext = origAC;
  });

  it('logs AudioContext.sampleRate, resampler rates, chunk length, RMS, and clamps samples to [-1, 1]', async () => {
    vi.stubEnv('VITE_APP_ENV', 'prod');
    vi.stubEnv('VITE_LOG_LEVEL', 'debug');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const chunks: Float32Array[] = [];
    const push = createResampler(48000, 4, (c) => chunks.push(c));
    push(new Float32Array(20).fill(2.5));
    push(new Float32Array(20).fill(-2.5));
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const s of chunks[0] ?? []) {
      expect(s).toBeLessThanOrEqual(1);
      expect(s).toBeGreaterThanOrEqual(-1);
    }
    expect(chunks.at(-1)?.[0]).toBeGreaterThanOrEqual(-1);

    const stopTrack = vi.fn();
    vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockResolvedValueOnce(
      makeMediaStream(stopTrack)
    );
    let workletNode: MockWorkletInstance | null = null;
    const g = globalThis as GlobalWithAudio;
    const origAC = g.AudioContext;
    class ClampAudioContext {
      state = 'suspended';
      sampleRate = 48000;
      resume = vi.fn().mockImplementation(async () => {
        this.state = 'running';
      });
      audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      close() {}
    }
    g.AudioContext = ClampAudioContext as unknown as typeof AudioContext;
    class ClampWorkletNode implements MockWorkletInstance {
      port: { onmessage: ((ev: { data: Float32Array | ArrayBuffer }) => void) | null } = {
        onmessage: null,
      };
      disconnect = vi.fn();
      constructor() {
        workletNode = this;
      }
    }
    g.AudioWorkletNode = ClampWorkletNode as unknown as typeof AudioWorkletNode;
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:clamp');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const received: Float32Array[] = [];
    const capture = await startMicCapture({ onChunk: (c) => received.push(c), silentCheckMs: 5000 });
    workletNode!.port.onmessage?.({ data: new Float32Array([1.9, -1.7, Number.NaN, 0.25]) });
    const firstChunk = received[0]!;
    expect(firstChunk.length).toBe(4);
    expect(firstChunk[0]).toBeLessThanOrEqual(1);
    expect(firstChunk[0]).toBeGreaterThan(0.9);
    expect(firstChunk[1]).toBeGreaterThanOrEqual(-1);
    expect(firstChunk[1]).toBeLessThan(-0.9);
    expect(firstChunk[2]).toBe(0);
    expect(firstChunk[3]).toBeCloseTo(Math.tanh(0.25), 5);

    const parsedLogs = logSpy.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(
      parsedLogs.some(
        (l: { logger?: string; sampleRate?: number; outputRate?: number }) =>
          l.logger === 'Audio:Mic' && l.sampleRate === 48000 && l.outputRate === 16000
      )
    ).toBe(true);
    expect(
      parsedLogs.some(
        (l: { logger?: string; chunkLength?: number; rms?: unknown }) =>
          l.logger === 'Audio:Mic' && l.chunkLength === 4 && typeof l.rms === 'number'
      )
    ).toBe(true);

    capture.stop();
    g.AudioContext = origAC;
    vi.unstubAllEnvs();
  });

  it('applies lightweight AGC boost for quiet speech and soft-limiter without boosting silent noise floor', () => {
    const processAgc = createAgcProcessor();
    const quietSpeech = new Float32Array(640).fill(0.008);
    processAgc(quietSpeech);
    expect(computeRms(quietSpeech)).toBeGreaterThan(0.02);

    const deadMic = new Float32Array(640).fill(0.0001);
    processAgc(deadMic);
    expect(computePeak(deadMic)).toBeLessThan(0.001);
  });
});
