import React, { memo, useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from '../context/LanguageContext';
import { usePauseMetrics, speechStore, type SpeechStore } from '../stores/speechStore';
import type { SpeechLang } from '../types/domain';

export interface AudioVisualizerProps {
  frequencyBars?: readonly number[] | undefined;
  rmsLevel?: number | undefined;
  rmsRef?: RefObject<number> | null | undefined;
  barsRef?: RefObject<number[]> | null | undefined;
  isSilentPause?: boolean | undefined;
  isRunning?: boolean | undefined;
  noiseThreshold?: number | undefined;
  onChangeThreshold?: ((nextThreshold: number) => void) | undefined;
  speechLang?: SpeechLang | undefined;
  onChangeSpeechLang?: ((nextLang: SpeechLang) => void) | undefined;
  isSimulatedMic?: boolean | undefined;
  onToggleSimulatedMic?: (() => void) | undefined;
  isSimulatingSilence?: boolean | undefined;
  onToggleSimulatingSilence?: (() => void) | undefined;
  store?: SpeechStore | undefined;
}

function AudioVisualizer({
  frequencyBars = [],
  rmsLevel = 0,
  rmsRef = null,
  barsRef = null,
  isSilentPause: isSilentPauseProp,
  isRunning = false,
  noiseThreshold = 0.045,
  onChangeThreshold,
  speechLang = 'uk-UA',
  onChangeSpeechLang,
  isSimulatedMic = false,
  onToggleSimulatedMic,
  isSimulatingSilence = false,
  onToggleSimulatingSilence,
  store = speechStore,
}: AudioVisualizerProps) {
  const { t } = useTranslation();
  const pauseMetrics = usePauseMetrics(store);
  const isSilentPause =
    isSilentPauseProp !== undefined ? isSilentPauseProp : pauseMetrics.isPausedLive;

  const barElsRef = useRef<Array<HTMLDivElement | null>>([]);
  const rmsTextRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!isRunning || (!barsRef && !rmsRef)) {
      if (rmsTextRef.current) {
        rmsTextRef.current.textContent = `RMS ${rmsLevel.toFixed(3)}`;
      }
      if (!isRunning) {
        for (let i = 0; i < barElsRef.current.length; i += 1) {
          const el = barElsRef.current[i];
          if (el) {
            const scale = Math.max(0.08, Math.min(1, Number(frequencyBars[i] ?? 0.05)));
            el.style.transform = `scaleY(${scale})`;
          }
        }
      }
      return undefined;
    }

    let rafId = 0;
    const renderFrame = () => {
      const bars = barsRef?.current;
      if (bars) {
        for (let i = 0; i < bars.length; i += 1) {
          const el = barElsRef.current[i];
          if (el) {
            const scale = Math.max(0.08, Math.min(1, Number(bars[i] ?? 0.05)));
            el.style.transform = `scaleY(${scale})`;
          }
        }
      }
      if (rmsRef && rmsTextRef.current) {
        rmsTextRef.current.textContent = `RMS ${Number(rmsRef.current || 0).toFixed(3)}`;
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, barsRef, rmsRef, rmsLevel]);

  return (
    <div className="obsidian-glass rounded-2xl p-3 sm:p-4 space-y-2.5 sm:space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full shrink-0 ${
              !isRunning
                ? 'bg-[#78716C] dark:bg-[#4B5563]'
                : isSilentPause
                ? 'bg-[#D97706] dark:bg-[#F59E0B] animate-pulse dark:shadow-[0_0_10px_rgba(245,158,11,0.6)]'
                : 'bg-[#15803D] dark:bg-[#10B981] dark:shadow-[0_0_10px_rgba(16,185,129,0.6)]'
            }`}
          />
          <span className="text-sm font-medium text-[#1F1E1C] dark:text-[#F4F5F7]">
            {!isRunning
              ? t('audio.micIdle')
              : isSilentPause
              ? t('audio.silenceDetected')
              : t('audio.voiceActive')}
          </span>
          <span
            ref={rmsTextRef}
            data-testid="audio-rms-value"
            className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF] tabular-nums"
          >
            RMS {rmsLevel.toFixed(3)}
          </span>

          {onToggleSimulatedMic && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleSimulatedMic}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  isSimulatedMic
                    ? 'bg-[#CE7355] hover:bg-[#BC6144] dark:bg-[#F46B52]/15 dark:hover:bg-[#F46B52]/20 border-[#B85D40]/40 dark:border-[#F46B52]/50 text-white dark:text-[#F46B52] font-semibold shadow-sm dark:shadow-none'
                    : 'bg-[#FAF8F4] dark:bg-white/[0.04] border-[#C8C1B4] dark:border-white/[0.1] text-[#5C574F] dark:text-zinc-300 hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] dark:hover:border-[#F46B52]/40 hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA]'
                }`}
              >
                {isSimulatedMic ? t('practice.simMicOn') : t('practice.simMicOff')}
              </button>

              {isSimulatedMic && onToggleSimulatingSilence && (
                <button
                  type="button"
                  onClick={onToggleSimulatingSilence}
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    isSimulatingSilence
                      ? 'bg-[#FEF3C7] dark:bg-[#F46B52]/15 border-[#D97706] dark:border-[#F46B52]/50 text-[#B45309] dark:text-[#F46B52] font-semibold'
                      : 'bg-[#FAF8F4] dark:bg-white/[0.04] border-[#C8C1B4] dark:border-white/[0.1] text-[#5C574F] dark:text-zinc-300 hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] dark:hover:border-[#F46B52]/40 hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA]'
                  }`}
                >
                  {isSimulatingSilence ? t('practice.simSilenceOn') : t('practice.simSilenceOff')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-4 w-full lg:w-auto ml-auto">
          {onChangeSpeechLang && (
            <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <label
                htmlFor="speech-lang-select"
                className="text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] whitespace-nowrap"
              >
                {t('audio.speechLangLabel')}
              </label>
              <select
                id="speech-lang-select"
                value={speechLang}
                onChange={(e) => onChangeSpeechLang(e.target.value as SpeechLang)}
                className="min-h-[44px] rounded-lg obsidian-inset pl-2.5 pr-8 py-1.5 text-xs text-[#1F1E1C] dark:text-[#F4F5F7] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#FF6363] cursor-pointer"
              >
                <option value="uk-UA">{t('audio.speechLangUk')}</option>
                <option value="en-US">{t('audio.speechLangEn')}</option>
              </select>
            </div>
          )}

          <div className="flex flex-col gap-0.5 w-full sm:min-w-[200px] sm:flex-1 lg:w-56">
            <div
              data-testid="noise-gate-header"
              className="flex items-center justify-between gap-2"
            >
              <label
                htmlFor="noise-gate-slider"
                className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF] tabular-nums"
              >
                {t('audio.noiseGate')}
              </label>
              <span
                data-testid="noise-gate-value"
                className="text-xs font-mono font-semibold text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums shrink-0"
              >
                {noiseThreshold.toFixed(3)}
              </span>
            </div>
            <input
              id="noise-gate-slider"
              type="range"
              min="0.010"
              max="0.150"
              step="0.005"
              value={noiseThreshold}
              onChange={(e) => onChangeThreshold?.(parseFloat(e.target.value))}
              className="w-full min-h-[44px] touch-none accent-[#C96A4B] dark:accent-[#F46B52] cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="h-14 sm:h-16 flex items-end justify-between gap-1 sm:gap-1.5 px-3 py-2 rounded-xl obsidian-inset">
        {frequencyBars.map((val, idx) => {
          const scale = Math.max(0.08, Math.min(1, Number(val ?? 0.05)));
          const barColor = !isRunning
            ? 'bg-[#CFC9BC] dark:bg-white/[0.12]'
            : isSilentPause
            ? 'bg-[#D97706] dark:bg-[#F59E0B]/75'
            : 'bg-gradient-to-t from-[#C96A4B] to-[#EA580C] dark:from-[#F46B52] dark:to-[#F3A683]';
          return (
            <div
              key={idx}
              ref={(el) => {
                barElsRef.current[idx] = el;
              }}
              data-testid="audio-meter-bar"
              className={`flex-1 h-full origin-bottom rounded-full ${
                isRunning ? 'will-change-transform ' : ''
              }${barColor}`}
              style={{ transform: `scaleY(${scale})` }}
            />
          );
        })}
      </div>
    </div>
  );
}

export default memo(AudioVisualizer);
