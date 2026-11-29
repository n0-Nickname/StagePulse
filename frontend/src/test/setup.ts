import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});

const createStorage = (): Storage => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => (Object.prototype.hasOwnProperty.call(store, key) ? (store[key] ?? null) : null),
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    key: (idx: number) => Object.keys(store)[idx] ?? null,
    get length() {
      return Object.keys(store).length;
    },
  };
};

if (typeof window !== 'undefined') {
  if (!window.localStorage || typeof window.localStorage.clear !== 'function') {
    const mockStorage = createStorage();
    Object.defineProperty(window, 'localStorage', {
      value: mockStorage,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockStorage,
      configurable: true,
    });
  }

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    destination = {} as AudioDestinationNode;

    resume(): Promise<void> {
      this.state = 'running';
      return Promise.resolve();
    }
    close(): Promise<void> {
      this.state = 'closed';
      return Promise.resolve();
    }
    createOscillator() {
      return {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }
    createMediaStreamSource() {
      return { connect: vi.fn() };
    }
    createAnalyser() {
      return {
        fftSize: 512,
        frequencyBinCount: 256,
        smoothingTimeConstant: 0.75,
        getFloatTimeDomainData: vi.fn((arr: Float32Array) => arr.fill(0.05)),
        getByteFrequencyData: vi.fn((arr: Uint8Array) => arr.fill(100)),
      };
    }
  }

  if (!window.AudioContext) {
    Object.defineProperty(window, 'AudioContext', {
      value: MockAudioContext,
      configurable: true,
    });
  }
  const winWithWebkit = window as Window & { webkitAudioContext?: typeof AudioContext };
  if (!winWithWebkit.webkitAudioContext) {
    Object.defineProperty(window, 'webkitAudioContext', {
      value: MockAudioContext,
      configurable: true,
    });
  }

  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      configurable: true,
    });
  } else if (!navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    });
  }

  if (typeof globalThis.caches === 'undefined') {
    const cacheMap = new Map<string, Cache>();
    const mockCacheStorage: CacheStorage = {
      open: vi.fn(async (name: string) => {
        const existing = cacheMap.get(name);
        if (existing) return existing;
        const entries = new Map<RequestInfo | URL, Response>();
        const cache = {
          match: vi.fn(async (k: RequestInfo | URL) => entries.get(k)),
          put: vi.fn(async (k: RequestInfo | URL, v: Response) => {
            entries.set(k, v);
          }),
          delete: vi.fn(async (k: RequestInfo | URL) => entries.delete(k)),
        } as unknown as Cache;
        cacheMap.set(name, cache);
        return cache;
      }),
      has: vi.fn(async (name: string) => cacheMap.has(name)),
      delete: vi.fn(async (name: string) => cacheMap.delete(name)),
      keys: vi.fn(async () => Array.from(cacheMap.keys())),
      match: vi.fn(async () => undefined),
    };
    Object.defineProperty(globalThis, 'caches', {
      value: mockCacheStorage,
      configurable: true,
    });
  }

  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  if (!globalThis.requestAnimationFrame) {
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now()), 16) as unknown as number;
    globalThis.cancelAnimationFrame = (id: number) => clearTimeout(id);
  }
}
