import React, { memo, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Play, Pause, RotateCcw, CheckCircle2, Lock, Radio } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';
import { formatTime } from '../hooks/useTimer';
import {
  speechStore,
  useFillerMetrics,
  usePauseMetrics,
  useWpmMetrics,
  type SpeechStore,
} from '../stores/speechStore';
import type { TimerStatus } from '../types/domain';

const PRESET_MINUTES = [1, 3, 5, 10] as const;
const FAST_PACE_WPM_THRESHOLD = 165;
const FAST_PACE_SUSTAIN_SEC = 5;
const FILLER_BURST_COUNT = 2;
const FILLER_BURST_WINDOW_SEC = 12;
const LONG_SILENCE_SEC = 3.5;
const GAUGE_MIN_WPM = 80;
const GAUGE_MAX_WPM = 200;

export interface TimerControlsProps {
  targetDurationSec: number;
  elapsedSec: number;
  remainingSec: number;
  progressPct: number;
  timerStatus: Exclude<TimerStatus, 'idle'>;
  isRunning: boolean;
  isPaused: boolean;
  isPro?: boolean;
  store?: SpeechStore;
  onUnlockClick?: () => void;
  remainingDisplayRef: RefObject<HTMLDivElement>;
  elapsedDisplayRef: RefObject<HTMLSpanElement>;
  progressBarRef: RefObject<HTMLDivElement>;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onFinish: () => void;
  onSetTargetDuration: (sec: number) => void;
}

function TimerControls({
  targetDurationSec,
  elapsedSec,
  remainingSec,
  progressPct,
  timerStatus,
  isRunning,
  isPaused,
  isPro = false,
  store = speechStore,
  onUnlockClick,
  remainingDisplayRef,
  elapsedDisplayRef,
  progressBarRef,
  onStart,
  onPause,
  onResume,
  onReset,
  onFinish,
  onSetTargetDuration,
}: TimerControlsProps) {
  const { t } = useTranslation();
  const [customMin, setCustomMin] = useState('');
  const { rollingWpm, wordCount } = useWpmMetrics(store);
  const { currentSilenceSec } = usePauseMetrics(store);
  const { fillerCount } = useFillerMetrics(store);

  const fastStartSecRef = useRef<number | null>(null);
  const [isFastPace, setIsFastPace] = useState(false);

  const fillerTimesRef = useRef<number[]>([]);
  const prevFillerCountRef = useRef(0);
  const [isFillerBurst, setIsFillerBurst] = useState(false);

  const isCueMonitoring = isPro && isRunning && !isPaused;
  const isOvertime = isCueMonitoring && targetDurationSec > 0 && remainingSec <= 0;
  const isLongSilence = isCueMonitoring && wordCount > 0 && currentSilenceSec >= LONG_SILENCE_SEC;
  const isFinal30 =
    isCueMonitoring && targetDurationSec > 30 && remainingSec > 0 && remainingSec <= 30;

  useEffect(() => {
    if (!isCueMonitoring || rollingWpm <= FAST_PACE_WPM_THRESHOLD) {
      fastStartSecRef.current = null;
      setIsFastPace(false);
      return;
    }
    if (fastStartSecRef.current === null) {
      fastStartSecRef.current = elapsedSec;
      return;
    }
    if (elapsedSec - fastStartSecRef.current >= FAST_PACE_SUSTAIN_SEC) {
      setIsFastPace(true);
    }
  }, [isCueMonitoring, rollingWpm, elapsedSec]);

  useEffect(() => {
    if (!isCueMonitoring) {
      fillerTimesRef.current = [];
      prevFillerCountRef.current = fillerCount;
      setIsFillerBurst(false);
      return;
    }
    if (fillerCount < prevFillerCountRef.current) {
      fillerTimesRef.current = [];
      prevFillerCountRef.current = fillerCount;
      setIsFillerBurst(false);
      return;
    }
    if (fillerCount > prevFillerCountRef.current) {
      const delta = fillerCount - prevFillerCountRef.current;
      for (let i = 0; i < delta; i += 1) {
        fillerTimesRef.current.push(elapsedSec);
      }
      prevFillerCountRef.current = fillerCount;
    }
    const cutoff = elapsedSec - FILLER_BURST_WINDOW_SEC;
    fillerTimesRef.current = fillerTimesRef.current.filter((sec) => sec >= cutoff);
    setIsFillerBurst(fillerTimesRef.current.length >= FILLER_BURST_COUNT);
  }, [isCueMonitoring, fillerCount, elapsedSec]);

  const activeCue = isOvertime
    ? 'overtime'
    : isFastPace
    ? 'fast_pace'
    : isFillerBurst
    ? 'filler_burst'
    : isLongSilence
    ? 'long_silence'
    : isFinal30
    ? 'final_30'
    : null;
  const isStageCueTriggered = isCueMonitoring && activeCue !== null;

  const overtimeText = `+${formatTime(Math.abs(remainingSec))}`;
  const activeCommandText =
    activeCue === 'overtime'
      ? t('timer.stageCueCmdOvertime').replace('{overtime}', overtimeText)
      : activeCue === 'fast_pace'
      ? t('timer.stageCueCmdFastPace').replace('{wpm}', String(Math.round(rollingWpm)))
      : activeCue === 'filler_burst'
      ? t('timer.stageCueCmdFillerBurst')
      : activeCue === 'long_silence'
      ? t('timer.stageCueCmdLongSilence')
      : activeCue === 'final_30'
      ? t('timer.stageCueCmdFinal30').replace('{sec}', String(Math.max(1, Math.floor(remainingSec))))
      : null;

  const gaugePct = Math.min(
    100,
    Math.max(0, ((rollingWpm - GAUGE_MIN_WPM) / (GAUGE_MAX_WPM - GAUGE_MIN_WPM)) * 100)
  );
  const targetLeftPct = ((110 - GAUGE_MIN_WPM) / (GAUGE_MAX_WPM - GAUGE_MIN_WPM)) * 100;
  const targetWidthPct = ((160 - 110) / (GAUGE_MAX_WPM - GAUGE_MIN_WPM)) * 100;

  const handleCustomSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const mins = parseFloat(customMin);
    if (!Number.isNaN(mins) && mins > 0) {
      onSetTargetDuration(Math.round(mins * 60));
      setCustomMin('');
    }
  };

  const statusColor =
    timerStatus === 'overtime'
      ? 'text-[#DC2626] dark:text-[#FF6363]'
      : timerStatus === 'warning'
      ? 'text-[#B45309] dark:text-[#F59E0B]'
      : 'text-[#1F1E1C] dark:text-[#F4F5F7]';

  const barColor =
    timerStatus === 'overtime'
      ? 'bg-[#DC2626] dark:bg-[#FF6363] dark:shadow-[0_0_16px_rgba(255,99,99,0.5)]'
      : timerStatus === 'warning'
      ? 'bg-[#D97706] dark:bg-[#F59E0B] dark:shadow-[0_0_14px_rgba(245,158,11,0.4)]'
      : 'bg-[#F46B52] dark:bg-[#F46B52] dark:shadow-[0_0_12px_rgba(244,107,82,0.35)]';

  const progressScale = Math.min(1, Math.max(0, (progressPct || 0) / 100));

  return (
    <>
      {isStageCueTriggered && (
        <div
          aria-hidden="true"
          data-testid="stage-cue-vignette"
          className="fixed inset-0 pointer-events-none z-30 shadow-[inset_0_0_70px_rgba(244,107,82,0.22)] transition-opacity duration-300"
        />
      )}
      <div
        data-testid="timer-card"
        className={`obsidian-glass rounded-2xl p-3 sm:p-4 space-y-3 sm:space-y-3.5 transition-colors duration-300 ${
          isStageCueTriggered
            ? 'border-[#F46B52]/65 shadow-[0_0_28px_-6px_rgba(244,107,82,0.4)] stage-cue-breathe'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
            {t('timer.timeRemaining')}
          </div>

          {!isPro ? (
            <button
              type="button"
              onClick={onUnlockClick}
              data-testid="stage-cue-locked-pill"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F46B52]/10 border border-[#F46B52]/30 text-[#F46B52] hover:bg-[#F46B52]/15 transition-colors cursor-pointer"
            >
              <Lock className="h-3 w-3 shrink-0" />
              <span>{t('timer.stageCueLocked')}</span>
            </button>
          ) : isStageCueTriggered ? (
            <div
              data-testid="stage-cue-active-pill"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F46B52]/15 border border-[#F46B52]/45 text-[#F46B52]"
            >
              <Radio className="h-3 w-3 shrink-0" />
              <span>
                {activeCue === 'overtime'
                  ? t('timer.stageCueOvertime')
                  : activeCue === 'fast_pace'
                  ? t('timer.stageCueFastPace')
                  : activeCue === 'final_30'
                  ? t('timer.stageCueFinal30')
                  : t('timer.stageCueArmed')}
              </span>
            </div>
          ) : (
            <div
              data-testid="stage-cue-armed-chip"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#FAF8F4] dark:bg-white/[0.03] border border-[#C8C1B4] dark:border-white/[0.08] text-[#5C574F] dark:text-zinc-400"
            >
              <Radio className="h-3 w-3 shrink-0 text-[#F46B52]/80" />
              <span>{t('timer.stageCueArmed')}</span>
            </div>
          )}
        </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div
            ref={remainingDisplayRef}
            data-testid="timer-display"
            className={`text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight ${statusColor}`}
          >
            {formatTime(remainingSec)}
          </div>
          <div className="mt-1 text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF] tabular-nums">
            {t('timer.elapsed')}{' '}
            <span ref={elapsedDisplayRef} data-testid="timer-elapsed-display">
              {formatTime(elapsedSec)}
            </span>{' '}
            {t('timer.of')} {formatTime(targetDurationSec)}
          </div>
        </div>

        {/* Sticky bottom thumb-friendly controls on mobile (360px-430px), inline on sm+ */}
        <div
          data-testid="timer-action-bar"
          className="fixed bottom-0 inset-x-0 z-30 flex flex-wrap items-center justify-center sm:justify-end gap-2 sm:gap-2.5 px-3 py-3 bg-[#EFECE6]/95 dark:bg-[#07080A]/92 backdrop-blur-md border-t border-[#CFC9BC] dark:border-white/[0.08] sm:static sm:p-0 sm:bg-transparent sm:backdrop-blur-none sm:border-t-0"
        >
          {!isRunning && !isPaused && (
            <button
              type="button"
              onClick={onStart}
              className="crimson-glow-btn flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {t('timer.start')}
            </button>
          )}
          {isRunning && (
            <button
              type="button"
              onClick={onPause}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-xl text-sm font-medium border border-[#C8C1B4] dark:border-white/[0.14] bg-[#FAF8F4] dark:bg-white/[0.06] hover:bg-[#ECE7DD] dark:hover:bg-white/[0.1] text-[#1F1E1C] dark:text-[#F3EFEA] transition-colors cursor-pointer"
            >
              <Pause className="h-4 w-4" />
              {t('timer.pause')}
            </button>
          )}
          {isPaused && (
            <button
              type="button"
              onClick={onResume}
              className="crimson-glow-btn flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {t('timer.resume')}
            </button>
          )}
          {(isRunning || isPaused || elapsedSec > 0) && (
            <>
              <button
                type="button"
                onClick={onFinish}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#F46B52] hover:bg-[#FF7B63] text-white dark:shadow-[0_0_20px_-6px_rgba(244,107,82,0.4)] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {t('timer.finishAndSave')}
              </button>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 py-2 rounded-xl text-sm font-medium text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('common.reset')}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="w-full h-2 rounded-full obsidian-inset overflow-hidden">
        <div
          ref={progressBarRef}
          className={`h-full w-full origin-left transition-colors duration-300 ${barColor}`}
          style={{ transform: `scaleX(${progressScale})` }}
        />
      </div>

      {activeCommandText && (
        <div
          role="status"
          data-testid="stage-cue-command-banner"
          className="flex items-center gap-2.5 rounded-xl bg-[#F46B52]/12 border border-[#F46B52]/40 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#1F1E1C] dark:text-[#F4F5F7]"
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F46B52] animate-pulse shadow-[0_0_10px_rgba(244,107,82,0.75)]"
          />
          <span>{activeCommandText}</span>
        </div>
      )}

      {isPro && (
        <div data-testid="pro-pace-gauge" className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#5C574F] dark:text-zinc-400">
            <span>{t('timer.stageCueGaugeLabel')}</span>
            <span className="tabular-nums">
              {rollingWpm > 0 ? `${Math.round(rollingWpm)} ${t('common.wpm')}` : '—'} ·{' '}
              <span className="text-[#F46B52]/90">{t('timer.stageCueGaugeTarget')}</span>
            </span>
          </div>
          <div className="relative h-2 w-full rounded-full bg-[#E5E1D8] dark:bg-white/[0.06] border border-[#CFC9BC] dark:border-white/[0.08] overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-y-0 bg-[#F46B52]/20 border-x border-[#F46B52]/35"
              style={{ left: `${targetLeftPct}%`, width: `${targetWidthPct}%` }}
            />
            {rollingWpm > 0 && (
              <div
                data-testid="pro-pace-gauge-marker"
                className="absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-full bg-[#F46B52] shadow-[0_0_8px_rgba(244,107,82,0.85)] transition-[left] duration-300 ease-out"
                style={{ left: `${gaugePct}%` }}
              />
            )}
          </div>
        </div>
      )}

      {!isRunning && !isPaused && (
        <div
          data-testid="timer-presets-row"
          className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#CFC9BC] dark:border-white/[0.08]"
        >
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {PRESET_MINUTES.map((mins) => {
              const sec = mins * 60;
              const active = targetDurationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onSetTargetDuration(sec)}
                  className={`flex-1 sm:flex-none min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#CE7355] hover:bg-[#BC6144] dark:bg-[#F46B52]/15 dark:hover:bg-[#F46B52]/20 border-[#B85D40]/40 dark:border-[#F46B52]/50 text-white dark:text-[#F46B52] font-semibold shadow-sm dark:shadow-none'
                      : 'bg-[#FAF8F4] dark:bg-white/[0.04] border-[#C8C1B4] dark:border-white/[0.1] text-[#5C574F] dark:text-zinc-300 hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] dark:hover:border-[#F46B52]/40 hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA]'
                  }`}
                >
                  {t(`timer.presets.${mins}`)}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCustomSubmit} className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <input
              type="number"
              min="0.5"
              max="120"
              step="0.5"
              value={customMin}
              onChange={(e) => setCustomMin(e.target.value)}
              placeholder={t('timer.customMinPlaceholder')}
              aria-label={t('timer.customMinPlaceholder')}
              className="flex-1 min-w-[9.5rem] sm:flex-none sm:w-44 min-h-[44px] rounded-lg obsidian-inset px-3 py-1.5 text-xs font-mono text-[#1F1E1C] dark:text-[#F3EFEA] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#F46B52]"
            />
            <button
              type="submit"
              disabled={!customMin}
              className="min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#C8C1B4] dark:border-white/[0.12] bg-[#FAF8F4] dark:bg-white/[0.06] text-[#1F1E1C] dark:text-zinc-200 hover:bg-[#ECE7DD] dark:hover:bg-white/[0.09] dark:hover:border-[#F46B52]/40 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
            >
              {t('timer.set')}
            </button>
          </form>
        </div>
      )}
      </div>
    </>
  );
}

export default memo(TimerControls);
