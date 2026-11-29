import type { EstimationMethod, FillerBreakdown, PacingPoint, PacingZone, SpeechLang } from './domain';

export type AsrLangCode = 'en' | 'ru' | 'uk';
export type WasmMode = 'ST-WASM' | 'MT-WASM';

export interface ModelProgressState {
  percent: number;
  cached: boolean;
}

export interface TranscriptWord {
  text: string;
  startMs: number;
  endMs: number;
  join: boolean;
}

export interface TranscriptUpdatePayload {
  words: TranscriptWord[];
  fullText: string;
  isFinal: boolean;
}

export interface TinyAsrWasmExports extends WebAssembly.Exports {
  memory?: WebAssembly.Memory;
  tinyasr_alloc(size: number): number;
  tinyasr_dealloc(ptr: number, size: number): void;
  tinyasr_load(
    modelPtr: number,
    modelLen: number,
    vadPtr: number,
    vadLen: number,
    errPtr: number,
    errLen: number
  ): number;
  tinyasr_session_new(
    modelHandle: number,
    langsPtr: number,
    startLangPtr: number,
    clock: number,
    flag: number
  ): number;
  tinyasr_session_push(sessionHandle: number, pcmPtr: number, sampleCount: number): number;
  tinyasr_session_finish(sessionHandle: number): number;
  tinyasr_session_free(sessionHandle: number): void;
  tinyasr_clock(): number;
  tinyasr_web_task?(task: number, ctx: number, index: number): void;
  tinyasr_set_parallel_for?(
    modelHandle: number,
    fnPtr: number,
    ctx: number,
    numThreads: number
  ): void;
  tinyasr_web_parallel_for?(): number;
}

export interface RawTinyAsrWord {
  text?: string;
  start?: number;
  end?: number;
  join?: boolean;
}

export interface RawTinyAsrEvent {
  type?: string;
  words?: RawTinyAsrWord[];
  open?: string | Array<string | RawTinyAsrWord>;
  tail?: string | Array<string | RawTinyAsrWord>;
}

export type AsrWorkerInMessage =
  | {
      type: 'INIT';
      lang?: string;
      modelUrl?: string | undefined;
      vadUrl?: string | undefined;
      wasmUrl?: string | undefined;
      endpointSilenceMs?: number | undefined;
    }
  | {
      type: 'AUDIO_CHUNK';
      samples: Float32Array;
    }
  | {
      type: 'FINISH';
    }
  | {
      type: 'RESET';
    };

export type AsrWorkerOutMessage =
  | {
      type: 'MODEL_PROGRESS';
      percent: number;
      cached: boolean;
    }
  | {
      type: 'MODEL_READY';
    }
  | {
      type: 'TRANSCRIPT_UPDATE';
      words: TranscriptWord[];
      fullText: string;
      isFinal: boolean;
    }
  | {
      type: 'ENGINE_ERROR';
      message: string;
    };

export interface MicCaptureHandle {
  audioContext: AudioContext;
  stream: MediaStream;
  stop: () => void;
}

export interface CommittedTranscriptBlock {
  id: number;
  text: string;
}

export interface SpeechStoreState {
  wpm: number;
  rollingWpm: number;
  pacingZone: PacingZone;
  wordCount: number;
  longPausesCount: number;
  totalPauseSec: number;
  isPausedLive: boolean;
  currentSilenceSec: number;
  fillerCount: number;
  fillerBreakdown: FillerBreakdown;
  userFillerWords: string[];
  isPro: boolean;
  committedBlocks: CommittedTranscriptBlock[];
  committedText: string;
  partialText: string;
  fullText: string;
  pacingTimeline: PacingPoint[];
  estimationMethod: EstimationMethod;
  wasmMode: WasmMode;
  activeLang: SpeechLang;
  modelProgress: ModelProgressState;
  engineError: string | null;
  micError: string | null;
  rmsLevel: number;
  frequencyBars: number[];
}
