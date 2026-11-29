import { useSyncExternalStore } from 'react';
import type {
  EstimationMethod,
  FillerBreakdown,
  PacingPoint,
  PacingZone,
  SpeechLang,
} from '../types/domain';
import type { TranscriptWord, WasmMode } from '../types/asr';

export const COMMITTED_BLOCK_WORD_SIZE = 60;

export interface CommittedBlock {
  id: string;
  index: number;
  words: readonly Partial<TranscriptWord>[];
  text: string;
}

export interface FillerSegment {
  text: string;
  isFiller: boolean;
}

export interface StoreModelProgress {
  percent: number;
  cached: boolean;
  ready?: boolean;
}

export interface SpeechRawState {
  wpm: number;
  rollingWpm: number;
  wordCount: number;
  pacingZone: PacingZone;
  longPausesCount: number;
  activePauseMs: number;
  isPausedLive: boolean;
  isSpeaking: boolean;
  totalPauseSec: number;
  currentSilenceSec: number;
  isPro: boolean;
  userFillerWords: readonly string[];
  fillerCount: number;
  fillerBreakdown: FillerBreakdown;
  committedWords: readonly TranscriptWord[];
  committedBlocks: readonly CommittedBlock[];
  committedText: string;
  partialText: string;
  fullText: string;
  pacingTimeline: readonly PacingPoint[];
  isRecording: boolean;
  isWarmingUp: boolean;
  wasmMode: WasmMode;
  activeLang: SpeechLang;
  engineError: string | null;
  micError: string | null;
  estimationMethod: EstimationMethod;
  modelProgress: StoreModelProgress;
}

export interface WpmMetricsSlice {
  wpm: number;
  rollingWpm: number;
  wordCount: number;
  pacingZone: PacingZone;
}

export interface PauseMetricsSlice {
  longPausesCount: number;
  activePauseMs: number;
  isPausedLive: boolean;
  totalPauseSec: number;
  currentSilenceSec: number;
}

export interface FillerMetricsSlice {
  isPro: boolean;
  userFillerWords: readonly string[];
  fillerCount: number;
  fillerWords: FillerBreakdown;
  fillerBreakdown: FillerBreakdown;
}

export interface TranscriptCommittedSlice {
  committedBlocks: readonly CommittedBlock[];
  committedText: string;
}

export interface TranscriptTailSlice {
  partialText: string;
  fullText: string;
}

export interface TranscriptStateSlice {
  committedBlocks: readonly CommittedBlock[];
  committedText: string;
  partialText: string;
  fullText: string;
}

export interface SessionStatusSlice {
  isRecording: boolean;
  isWarmingUp: boolean;
  wasmMode: WasmMode;
  activeLang: SpeechLang;
  error: string | null;
  engineError: string | null;
  micError: string | null;
  estimationMethod: EstimationMethod;
  modelProgress: StoreModelProgress;
}

export interface SpeechStoreSnapshot extends SpeechRawState {
  wpmMetrics: WpmMetricsSlice;
  pauseMetrics: PauseMetricsSlice;
  fillerMetrics: FillerMetricsSlice;
  transcriptCommitted: TranscriptCommittedSlice;
  transcriptTail: TranscriptTailSlice;
  transcriptState: TranscriptStateSlice;
  sessionStatus: SessionStatusSlice;
}

export interface SpeechStore {
  subscribe: (listener: () => void) => () => void;
  getState: () => SpeechStoreSnapshot;
  patch: (partial: Partial<SpeechRawState>) => void;
  reset: () => void;
}

const EMPTY_ARRAY: readonly never[] = Object.freeze([]);
const EMPTY_OBJECT: FillerBreakdown = Object.freeze({});
const DEFAULT_MODEL_PROGRESS: StoreModelProgress = Object.freeze({
  percent: 100,
  cached: true,
  ready: true,
});

export function detectWasmMode(): WasmMode {
  const mtSupported =
    Boolean(globalThis.crossOriginIsolated) &&
    typeof SharedArrayBuffer !== 'undefined' &&
    (globalThis.navigator?.hardwareConcurrency || 1) > 1;
  return mtSupported ? 'MT-WASM' : 'ST-WASM';
}

export function joinWordsText(words: readonly Partial<TranscriptWord>[] = []): string {
  let out = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (!w || !w.text) continue;
    if (!out || w.join) {
      out += w.text;
    } else {
      out += ` ${w.text}`;
    }
  }
  return out.trim();
}

export function buildCommittedBlocks(
  words: readonly Partial<TranscriptWord>[] = [],
  prevBlocks: readonly CommittedBlock[] = EMPTY_ARRAY,
  blockSize = COMMITTED_BLOCK_WORD_SIZE
): readonly CommittedBlock[] {
  if (!Array.isArray(words) || words.length === 0) {
    return EMPTY_ARRAY;
  }

  const blockCount = Math.ceil(words.length / blockSize);
  const nextBlocks = new Array<CommittedBlock>(blockCount);
  let allSame = prevBlocks.length === blockCount;

  for (let b = 0; b < blockCount; b += 1) {
    const start = b * blockSize;
    const end = Math.min(words.length, start + blockSize);
    const count = end - start;
    const prev = prevBlocks[b];

    if (
      prev &&
      prev.words.length === count &&
      prev.words[0] === words[start] &&
      prev.words[count - 1] === words[end - 1]
    ) {
      nextBlocks[b] = prev;
    } else {
      allSame = false;
      const slice = words.slice(start, end);
      nextBlocks[b] = {
        id: `block-${b}`,
        index: b,
        words: slice,
        text: joinWordsText(slice),
      };
    }
  }

  return allSame ? prevBlocks : nextBlocks;
}

export function computePartialText(
  words: readonly Partial<TranscriptWord>[] = [],
  fullText = ''
): { committedText: string; partialText: string } {
  const committedText = joinWordsText(words);
  if (!fullText) {
    return { committedText, partialText: '' };
  }
  if (committedText && fullText.startsWith(committedText)) {
    return {
      committedText,
      partialText: fullText.slice(committedText.length).trim(),
    };
  }
  if (words.length === 0) {
    return { committedText: '', partialText: fullText };
  }
  return { committedText, partialText: '' };
}

export function normalizeFillerWords(words: unknown): readonly string[] {
  if (!Array.isArray(words)) return EMPTY_ARRAY;
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const raw = words[i];
    const item = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').toLowerCase() : '';
    if (item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out.length === 0 ? EMPTY_ARRAY : out;
}

export function buildFillerRegex(
  userFillerWords: readonly string[] = []
): { regex: RegExp | null; dictSet: Set<string> } {
  const normalized = normalizeFillerWords(userFillerWords);
  if (normalized.length === 0) {
    return { regex: null, dictSet: new Set() };
  }
  const sorted = [...normalized].sort((a, b) => b.length - a.length);
  const escaped = sorted.map((phrase) =>
    phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  );
  return {
    regex: new RegExp(`(^|[^\\p{L}\\p{N}_-])(${escaped.join('|')})(?=$|[^\\p{L}\\p{N}_-])`, 'giu'),
    dictSet: new Set(normalized),
  };
}

export function segmentTextByFillers(
  text: string,
  userFillerWords: readonly string[] = [],
  isPro = false
): FillerSegment[] {
  if (!text) return [];
  if (!isPro) return [{ text, isFiller: false }];
  const { regex } = buildFillerRegex(userFillerWords);
  if (!regex) return [{ text, isFiller: false }];

  const out: FillerSegment[] = [];
  let lastIndex = 0;
  let match = regex.exec(text);
  while (match !== null) {
    const prefix = match[1] ?? '';
    const filler = match[2] ?? '';
    const matchStart = match.index + prefix.length;
    if (matchStart > lastIndex) {
      out.push({ text: text.slice(lastIndex, matchStart), isFiller: false });
    }
    out.push({ text: filler, isFiller: true });
    lastIndex = matchStart + filler.length;
    match = regex.exec(text);
  }
  if (lastIndex < text.length) {
    out.push({ text: text.slice(lastIndex), isFiller: false });
  }
  return out;
}

function shallowEqual<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as Array<keyof T>;
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (k !== undefined && !Object.is(a[k], b[k])) return false;
  }
  return true;
}

function createInitialRawState(): SpeechRawState {
  return {
    wpm: 0,
    rollingWpm: 0,
    wordCount: 0,
    pacingZone: 'warming_up',
    longPausesCount: 0,
    activePauseMs: 0,
    isPausedLive: false,
    isSpeaking: false,
    totalPauseSec: 0,
    currentSilenceSec: 0,
    isPro: false,
    userFillerWords: EMPTY_ARRAY,
    fillerCount: 0,
    fillerBreakdown: EMPTY_OBJECT,
    committedWords: EMPTY_ARRAY,
    committedBlocks: EMPTY_ARRAY,
    committedText: '',
    partialText: '',
    fullText: '',
    pacingTimeline: EMPTY_ARRAY,
    isRecording: false,
    isWarmingUp: false,
    wasmMode: detectWasmMode(),
    activeLang: 'uk-UA',
    engineError: null,
    micError: null,
    estimationMethod: 'speech_api',
    modelProgress: DEFAULT_MODEL_PROGRESS,
  };
}

function buildSnapshot(
  raw: SpeechRawState,
  prevSnap: SpeechStoreSnapshot | null
): SpeechStoreSnapshot {
  const wpmCandidate: WpmMetricsSlice = {
    wpm: raw.wpm,
    rollingWpm: raw.rollingWpm,
    wordCount: raw.wordCount,
    pacingZone: raw.pacingZone,
  };
  const pauseCandidate: PauseMetricsSlice = {
    longPausesCount: raw.longPausesCount,
    activePauseMs: raw.activePauseMs,
    isPausedLive: raw.isPausedLive,
    totalPauseSec: raw.totalPauseSec,
    currentSilenceSec: raw.currentSilenceSec,
  };
  const fillerCandidate: FillerMetricsSlice = {
    isPro: Boolean(raw.isPro),
    userFillerWords: raw.userFillerWords,
    fillerCount: raw.fillerCount,
    fillerWords: raw.fillerBreakdown,
    fillerBreakdown: raw.fillerBreakdown,
  };
  const committedCandidate: TranscriptCommittedSlice = {
    committedBlocks: raw.committedBlocks,
    committedText: raw.committedText,
  };
  const tailCandidate: TranscriptTailSlice = {
    partialText: raw.partialText,
    fullText: raw.fullText,
  };
  const transcriptCandidate: TranscriptStateSlice = {
    committedBlocks: raw.committedBlocks,
    committedText: raw.committedText,
    partialText: raw.partialText,
    fullText: raw.fullText,
  };
  const statusCandidate: SessionStatusSlice = {
    isRecording: raw.isRecording,
    isWarmingUp: raw.isWarmingUp,
    wasmMode: raw.wasmMode,
    activeLang: raw.activeLang,
    error: raw.engineError || raw.micError || null,
    engineError: raw.engineError,
    micError: raw.micError,
    estimationMethod: raw.estimationMethod,
    modelProgress: raw.modelProgress,
  };

  return {
    ...raw,
    wpmMetrics:
      prevSnap && shallowEqual(prevSnap.wpmMetrics, wpmCandidate)
        ? prevSnap.wpmMetrics
        : wpmCandidate,
    pauseMetrics:
      prevSnap && shallowEqual(prevSnap.pauseMetrics, pauseCandidate)
        ? prevSnap.pauseMetrics
        : pauseCandidate,
    fillerMetrics:
      prevSnap && shallowEqual(prevSnap.fillerMetrics, fillerCandidate)
        ? prevSnap.fillerMetrics
        : fillerCandidate,
    transcriptCommitted:
      prevSnap && shallowEqual(prevSnap.transcriptCommitted, committedCandidate)
        ? prevSnap.transcriptCommitted
        : committedCandidate,
    transcriptTail:
      prevSnap && shallowEqual(prevSnap.transcriptTail, tailCandidate)
        ? prevSnap.transcriptTail
        : tailCandidate,
    transcriptState:
      prevSnap && shallowEqual(prevSnap.transcriptState, transcriptCandidate)
        ? prevSnap.transcriptState
        : transcriptCandidate,
    sessionStatus:
      prevSnap && shallowEqual(prevSnap.sessionStatus, statusCandidate)
        ? prevSnap.sessionStatus
        : statusCandidate,
  };
}

export function createSpeechStore(): SpeechStore {
  let rawState = createInitialRawState();
  let snapshot = buildSnapshot(rawState, null);
  const listeners = new Set<() => void>();

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const getState = () => snapshot;

  const patch = (partial: Partial<SpeechRawState>) => {
    if (!partial || typeof partial !== 'object') return;
    const nextRaw: SpeechRawState = { ...rawState, ...partial };
    if (!nextRaw.isPro) {
      nextRaw.fillerCount = 0;
      nextRaw.fillerBreakdown = EMPTY_OBJECT;
    } else if (
      nextRaw.fillerCount === 0 &&
      Object.keys(nextRaw.fillerBreakdown).length === 0
    ) {
      nextRaw.fillerBreakdown = EMPTY_OBJECT;
    }
    if (shallowEqual(rawState, nextRaw)) return;
    rawState = nextRaw;
    snapshot = buildSnapshot(rawState, snapshot);
    listeners.forEach((listener) => listener());
  };

  const reset = () => {
    rawState = createInitialRawState();
    snapshot = buildSnapshot(rawState, snapshot);
    listeners.forEach((listener) => listener());
  };

  return { subscribe, getState, patch, reset };
}

export const speechStore = createSpeechStore();

export function useWpmMetrics(store: SpeechStore = speechStore): WpmMetricsSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().wpmMetrics);
}

export function usePauseMetrics(store: SpeechStore = speechStore): PauseMetricsSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().pauseMetrics);
}

export function useFillerMetrics(store: SpeechStore = speechStore): FillerMetricsSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().fillerMetrics);
}

export function useTranscriptCommitted(store: SpeechStore = speechStore): TranscriptCommittedSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().transcriptCommitted);
}

export function useTranscriptTail(store: SpeechStore = speechStore): TranscriptTailSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().transcriptTail);
}

export function useTranscriptState(store: SpeechStore = speechStore): TranscriptStateSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().transcriptState);
}

export function useSessionStatus(store: SpeechStore = speechStore): SessionStatusSlice {
  return useSyncExternalStore(store.subscribe, () => store.getState().sessionStatus);
}

export function useSpeechSnapshot(store: SpeechStore = speechStore): SpeechStoreSnapshot {
  return useSyncExternalStore(store.subscribe, store.getState);
}
