import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';
import {
  speechStore,
  useWpmMetrics,
  usePauseMetrics,
  useFillerMetrics,
  useSessionStatus,
  type SpeechStore,
} from '../stores/speechStore';
import type { EstimationMethod, PacingZone } from '../types/domain';

export interface LiveMetricsBarProps {
  wpm?: number | undefined;
  rollingWpm?: number | undefined;
  pacingZone?: PacingZone | undefined;
  wordCount?: number | undefined;
  pauseCount?: number | undefined;
  totalPauseSec?: number | undefined;
  fillerCount?: number | undefined;
  isPro?: boolean | undefined;
  onUnlockClick?: (() => void) | undefined;
  isRunning?: boolean | undefined;
  isSilentPause?: boolean | undefined;
  currentSilenceSec?: number | undefined;
  estimationMethod?: EstimationMethod | undefined;
  store?: SpeechStore | undefined;
}

function LiveMetricsBar({
  wpm: wpmProp,
  rollingWpm: rollingWpmProp,
  pacingZone: pacingZoneProp,
  wordCount: wordCountProp,
  pauseCount: pauseCountProp,
  totalPauseSec: totalPauseSecProp,
  fillerCount: fillerCountProp,
  isPro: isProProp,
  onUnlockClick,
  isRunning: isRunningProp,
  isSilentPause: isSilentPauseProp,
  currentSilenceSec: currentSilenceSecProp,
  estimationMethod: estimationMethodProp,
  store = speechStore,
}: LiveMetricsBarProps) {
  const { t } = useTranslation();
  const wpmSlice = useWpmMetrics(store);
  const pauseSlice = usePauseMetrics(store);
  const fillerSlice = useFillerMetrics(store);
  const statusSlice = useSessionStatus(store);

  const wpm = wpmProp !== undefined ? wpmProp : wpmSlice.wpm;
  const rollingWpm = rollingWpmProp !== undefined ? rollingWpmProp : wpmSlice.rollingWpm;
  const pacingZone = pacingZoneProp !== undefined ? pacingZoneProp : wpmSlice.pacingZone;
  const wordCount = wordCountProp !== undefined ? wordCountProp : wpmSlice.wordCount;
  const pauseCount = pauseCountProp !== undefined ? pauseCountProp : pauseSlice.longPausesCount;
  const totalPauseSec =
    totalPauseSecProp !== undefined ? totalPauseSecProp : pauseSlice.totalPauseSec;
  const isRunning = isRunningProp !== undefined ? isRunningProp : true;
  const isSilentPause =
    isSilentPauseProp !== undefined ? isSilentPauseProp : pauseSlice.isPausedLive;
  const currentSilenceSec =
    currentSilenceSecProp !== undefined ? currentSilenceSecProp : pauseSlice.currentSilenceSec;
  const fillerCount =
    fillerCountProp !== undefined ? fillerCountProp : fillerSlice.fillerCount;
  const isPro =
    isProProp !== undefined ? isProProp : fillerCountProp !== undefined ? true : fillerSlice.isPro;
  const estimationMethod =
    estimationMethodProp !== undefined ? estimationMethodProp : statusSlice.estimationMethod;

  const PACING_STATES: Record<PacingZone, { label: string; dot: string; text: string }> = {
    warming_up: {
      label: t('metrics.warmingUp'),
      dot: 'bg-[#78716C] dark:bg-[#9CA3AF]',
      text: 'text-[#5C574F] dark:text-[#9CA3AF]',
    },
    too_slow: {
      label: t('metrics.tooSlow'),
      dot: 'bg-[#D97706] dark:bg-[#F59E0B]',
      text: 'text-[#B45309] dark:text-[#F59E0B]',
    },
    optimal: {
      label: t('metrics.optimal'),
      dot: 'bg-[#15803D] dark:bg-[#10B981]',
      text: 'text-[#15803D] dark:text-[#10B981]',
    },
    too_fast: {
      label: t('metrics.tooFast'),
      dot: 'bg-[#DC2626] dark:bg-[#FF6363]',
      text: 'text-[#DC2626] dark:text-[#FF6363]',
    },
  };

  const pace = PACING_STATES[pacingZone] || PACING_STATES.warming_up;

  return (
    <div className="w-full obsidian-glass rounded-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#CFC9BC] dark:divide-white/[0.08]">
      <div className="p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('metrics.speakingPace')}</span>
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap ${pace.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${pace.dot}`} />
            {pace.label}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span
            data-testid="live-wpm-value"
            className="text-xl sm:text-2xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums tracking-tight"
          >
            {wpm}
          </span>
          <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF]">{t('common.wpm')}</span>
          {rollingWpm > 0 && (
            <span
              data-testid="rolling-wpm-value"
              className="ml-auto text-[11px] font-mono font-semibold dark:font-normal text-[#6D28D9] dark:text-zinc-400 tabular-nums"
            >
              15s: {rollingWpm}
            </span>
          )}
        </div>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('metrics.words')}</span>
          <span className="text-[11px] font-mono font-semibold dark:font-normal text-[#6D28D9] dark:text-zinc-400">
            {estimationMethod === 'speech_api' ? t('metrics.speechApi') : t('metrics.audioBurst')}
          </span>
        </div>
        <div className="text-xl sm:text-2xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums tracking-tight">
          {wordCount}
        </div>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
        <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('metrics.longPauses')}</span>
        <div className="flex items-baseline gap-2">
          <span
            data-testid="live-pause-count"
            className="text-xl sm:text-2xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums tracking-tight"
          >
            {pauseCount}
          </span>
          <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF] tabular-nums">
            {Math.round(totalPauseSec)}
            {t('common.sec')} {t('metrics.total')}
          </span>
        </div>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('metrics.fillers')}</span>
          {!isPro && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#FEF3C7] dark:bg-[#F46B52]/10 border border-[#FCD34D] dark:border-[#F46B52]/30 text-[#B45309] dark:text-[#F46B52]">
              {t('nav.proBadge')}
            </span>
          )}
        </div>
        {isPro ? (
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="live-filler-count"
              className={`text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight ${
                fillerCount > 0 ? 'text-[#DC2626] dark:text-[#F46B52]' : 'text-[#15803D] dark:text-[#F3EFEA]'
              }`}
            >
              {fillerCount}
            </span>
            <Link
              to="/dictionary"
              data-testid="live-filler-dict-link"
              className="text-[11px] font-medium text-[#5C574F] dark:text-zinc-400 hover:text-[#F46B52] transition-colors"
            >
              {t('nav.dictionary')} →
            </Link>
          </div>
        ) : (
          <div data-testid="live-filler-locked" className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#B45309] dark:text-[#F46B52] shrink-0" />
            <button
              type="button"
              onClick={onUnlockClick}
              className="text-xs font-semibold text-[#B45309] dark:text-[#F46B52] hover:text-[#92400E] dark:hover:text-[#FF7B63] underline underline-offset-2 cursor-pointer text-left"
            >
              {t('practice.upgradePro')}
            </button>
          </div>
        )}
      </div>

      <div
        data-testid="live-mic-status-card"
        className={`col-span-2 sm:col-span-3 lg:col-span-1 p-2.5 sm:p-3 flex flex-col justify-between gap-1.5 transition-colors rounded-b-2xl lg:rounded-b-none lg:rounded-r-2xl ${
          isRunning && isSilentPause ? 'bg-[#FEF3C7]/70 dark:bg-[#F59E0B]/10' : ''
        }`}
      >
        <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('metrics.microphone')}</span>
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              !isRunning
                ? 'bg-[#78716C] dark:bg-[#4B5563]'
                : isSilentPause
                ? 'bg-[#D97706] dark:bg-[#F59E0B] animate-pulse'
                : 'bg-[#15803D] dark:bg-[#10B981]'
            }`}
          />
          <span className="text-xs sm:text-sm font-mono font-medium text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums whitespace-nowrap">
            {!isRunning
              ? t('metrics.micIdleCompact')
              : isSilentPause
              ? `${t('metrics.silent')} (${currentSilenceSec.toFixed(1)}${t('common.sec')})`
              : t('metrics.listening')}
          </span>
        </div>
      </div>
    </div>
  );
}

export default memo(LiveMetricsBar);
