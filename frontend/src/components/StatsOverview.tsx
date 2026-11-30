import React, { type CSSProperties } from 'react';
import { Clock, Gauge, PauseCircle, Lock } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';
import type { DashboardStats, TranslateFn } from '../types/domain';

function formatTotalTime(totalSec: number, t: TranslateFn): string {
  const minLabel = t('common.min');
  const secLabel = t('common.sec');
  if (!totalSec || totalSec <= 0) return `0${minLabel}`;
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins}${minLabel}`;
  if (mins > 0) return `${mins}${minLabel} ${secs}${secLabel}`;
  return `${secs}${secLabel}`;
}

export interface StatsOverviewProps {
  stats?: DashboardStats | null | undefined;
  isPro: boolean;
  onUnlockClick: () => void;
}

export default function StatsOverview({ stats, isPro, onUnlockClick }: StatsOverviewProps) {
  const { t } = useTranslation();
  const totalSessions = stats?.total_sessions ?? 0;
  const totalPracticeSec = stats?.total_practice_sec ?? 0;
  const avgWpm = stats?.avg_wpm;
  const avgPauses = stats?.avg_pauses;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {/* Card 1: Total Practice Time */}
      <div
        style={{ '--stagger-index': 0 } as CSSProperties}
        className="stagger-item obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] dark:shadow-none rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
            {t('dashboard.totalTime')}
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8D6CE] dark:bg-white/[0.03] border border-[#C96A4B]/40 dark:border-white/[0.08] text-[#C96A4B] dark:text-[#F46B52]/85">
            <Clock className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="font-mono text-3xl font-bold text-[#1F1E1C] dark:text-[#F3EFEA] tabular-nums">
            {formatTotalTime(totalPracticeSec, t)}
          </span>
          <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF]">
            {t('dashboard.totalSessions')}: {totalSessions}
          </span>
        </div>
      </div>

      {/* Card 2: Average WPM */}
      <div
        style={{ '--stagger-index': 1 } as CSSProperties}
        className="stagger-item relative overflow-hidden obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] dark:shadow-none rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
            {t('dashboard.avgWpm')}
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DCFCE7] dark:bg-white/[0.03] border border-[#86EFAC] dark:border-white/[0.08] text-[#15803D] dark:text-[#F46B52]/85">
            <Gauge className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3">
          {isPro ? (
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[#1F1E1C] dark:text-[#F3EFEA] tabular-nums">
                {avgWpm !== null && avgWpm !== undefined ? Math.round(avgWpm) : '—'}
              </span>
              <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF]">{t('common.wpm')}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onUnlockClick}
              className="group flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="font-mono text-3xl font-bold text-[#1F1E1C]/20 dark:text-[#F3EFEA]/20 blur-[5px] select-none">
                138
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#C96A4B]/40 dark:border-[#F46B52]/30 bg-[#E8D6CE] dark:bg-[#F46B52]/10 px-2.5 py-0.5 text-xs font-medium text-[#9A3412] dark:text-[#F46B52] group-hover:bg-[#DFC6BC] dark:group-hover:bg-[#F46B52]/20 transition-colors">
                <Lock className="h-3 w-3 text-[#C96A4B] dark:text-[#F46B52]" />
                {t('nav.unlockPro')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Card 3: Average Pauses */}
      <div
        style={{ '--stagger-index': 2 } as CSSProperties}
        className="stagger-item relative overflow-hidden obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] dark:shadow-none rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
            {t('dashboard.avgPauses')}
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] dark:bg-white/[0.03] border border-[#C4B5FD] dark:border-white/[0.08] text-[#6D28D9] dark:text-[#F46B52]/85">
            <PauseCircle className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3">
          {isPro ? (
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[#1F1E1C] dark:text-[#F3EFEA] tabular-nums">
                {avgPauses !== null && avgPauses !== undefined
                  ? Number(avgPauses).toFixed(1)
                  : '—'}
              </span>
              <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF]">&gt;1.5{t('common.sec')}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onUnlockClick}
              className="group flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="font-mono text-3xl font-bold text-[#1F1E1C]/20 dark:text-[#F3EFEA]/20 blur-[5px] select-none">
                2.4
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#C96A4B]/40 dark:border-[#F46B52]/30 bg-[#E8D6CE] dark:bg-[#F46B52]/10 px-2.5 py-0.5 text-xs font-medium text-[#9A3412] dark:text-[#F46B52] group-hover:bg-[#DFC6BC] dark:group-hover:bg-[#F46B52]/20 transition-colors">
                <Lock className="h-3 w-3 text-[#C96A4B] dark:text-[#F46B52]" />
                {t('nav.unlockPro')}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
