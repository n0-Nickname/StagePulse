import React, { useState, type CSSProperties } from 'react';
import { Lock, Sparkles, Calendar, ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';
import type { AppLang, FillerBreakdown, PacingPoint, PresentationItem } from '../types/domain';

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(iso: string | null | undefined, lang: AppLang): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function safeJsonParse<T>(raw: string | T | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function PacingCurveSvg({ timeline }: { timeline: PacingPoint[] }) {
  const points: PacingPoint[] =
    Array.isArray(timeline) && timeline.length > 0
      ? timeline
      : [
          { sec: 10, wpm: 122 },
          { sec: 20, wpm: 138 },
          { sec: 30, wpm: 145 },
          { sec: 40, wpm: 132 },
        ];

  const width = 320;
  const height = 88;
  const padX = 12;
  const padY = 10;
  const maxWpm = Math.max(180, ...points.map((p) => p.wpm || 0));
  const minWpm = 0;

  const toX = (i: number) =>
    points.length === 1
      ? width / 2
      : padX + (i / (points.length - 1)) * (width - padX * 2);
  const toY = (wpm: number) =>
    height - padY - ((wpm - minWpm) / (maxWpm - minWpm || 1)) * (height - padY * 2);

  const polyPoints = points
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.wpm || 0).toFixed(1)}`)
    .join(' ');

  const optTop = toY(160);
  const optBottom = toY(110);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-24 w-full overflow-visible rounded-xl obsidian-inset"
      role="img"
      aria-label="Pacing curve"
    >
      <rect
        x={padX}
        y={optTop}
        width={width - padX * 2}
        height={Math.max(0, optBottom - optTop)}
        fill="#F46B52"
        fillOpacity="0.08"
      />
      <polyline
        fill="none"
        stroke="#F46B52"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyPoints}
      />
      {points.map((p, i) => (
        <circle
          key={`${p.sec ?? p.t ?? i}-${i}`}
          cx={toX(i)}
          cy={toY(p.wpm || 0)}
          r="2.8"
          fill="#F3EFEA"
          stroke="#F46B52"
          strokeWidth="1.5"
        />
      ))}
    </svg>
  );
}

export interface HistoryTableProps {
  items?: PresentationItem[] | undefined;
  isPro: boolean;
  lockedHistoryCount?: number | undefined;
  onUnlockClick?: (() => void) | undefined;
  onSelectSession?: ((item: PresentationItem) => void) | undefined;
}

export default function HistoryTable({
  items = [],
  isPro,
  lockedHistoryCount = 0,
  onUnlockClick,
  onSelectSession,
}: HistoryTableProps) {
  const { lang, t } = useTranslation();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const TIMING_BADGES: Record<string, { label: string; cls: string }> = {
    on_time: {
      label: t('dashboard.onTime'),
      cls: 'bg-[#DCFCE7] dark:bg-white/[0.04] text-[#15803D] dark:text-zinc-300 border-[#86EFAC] dark:border-white/[0.1]',
    },
    under_time: {
      label: t('dashboard.onTime'),
      cls: 'bg-[#FEF3C7] dark:bg-white/[0.04] text-[#B45309] dark:text-zinc-400 border-[#FCD34D] dark:border-white/[0.1]',
    },
    overtime: {
      label: t('dashboard.overtime'),
      cls: 'bg-[#FEE2E2] dark:bg-[#F46B52]/12 text-[#DC2626] dark:text-[#F46B52] border-[#FCA5A5] dark:border-[#F46B52]/30',
    },
  };

  const PACING_BADGES: Record<string, { label: string; cls: string }> = {
    optimal: {
      label: t('dashboard.paceOptimal'),
      cls: 'bg-[#DCFCE7] dark:bg-white/[0.04] text-[#15803D] dark:text-zinc-300 border-[#86EFAC] dark:border-white/[0.1]',
    },
    too_slow: {
      label: t('dashboard.paceSlow'),
      cls: 'bg-[#FEF3C7] dark:bg-white/[0.04] text-[#B45309] dark:text-zinc-400 border-[#FCD34D] dark:border-white/[0.1]',
    },
    too_fast: {
      label: t('dashboard.paceFast'),
      cls: 'bg-[#FEE2E2] dark:bg-[#F46B52]/12 text-[#DC2626] dark:text-[#F46B52] border-[#FCA5A5] dark:border-[#F46B52]/30',
    },
  };

  if (items.length === 0) {
    return (
      <div className="obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] dark:shadow-none rounded-2xl p-10 text-center shadow-sm">
        <Calendar className="mx-auto h-8 w-8 text-[#5C574F]/60 dark:text-[#9CA3AF]/60" />
        <h3 className="mt-3 text-xl font-semibold text-[#1F1E1C] dark:text-[#F3EFEA]">
          {t('dashboard.historyTitle')}
        </h3>
        <p className="mt-1 text-sm text-[#5C574F] dark:text-[#9CA3AF]">
          {t('dashboard.emptyHistory')}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] dark:shadow-none shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#CFC9BC] dark:border-white/[0.07] bg-[#E5E1D8] dark:bg-white/[0.02] text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
              <th className="px-5 py-3.5">{t('dashboard.colTitle')}</th>
              <th className="px-4 py-3.5">{t('dashboard.colDuration')}</th>
              <th className="px-4 py-3.5">{t('dashboard.colStatus')}</th>
              <th className="px-4 py-3.5">{t('dashboard.colWpm')}</th>
              <th className="px-4 py-3.5">{t('dashboard.colPauses')}</th>
              <th className="px-5 py-3.5 text-right">{t('dashboard.colDate')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#CFC9BC] dark:divide-white/[0.08]">
            {items.map((item, idx) => {
              const timing =
                (item.timing_status ? TIMING_BADGES[item.timing_status] : undefined) ??
                TIMING_BADGES['on_time']!;
              const pacing = item.pacing_status ? PACING_BADGES[item.pacing_status] : undefined;
              const locked = !isPro || Boolean(item.is_analytics_locked);
              const isExpanded = expandedId === item.id;
              const timeline = safeJsonParse<PacingPoint[]>(item.pacing_timeline_json, []);
              const fillersObj = safeJsonParse<FillerBreakdown>(item.top_fillers_json, {});
              const fillerEntries = Object.entries(fillersObj || {}).sort(
                (a, b) => b[1] - a[1]
              );
              const isUnscored =
                (item.word_count ?? 0) === 0 ||
                (item.actual_duration_sec ?? 0) < 10 ||
                !item.score ||
                item.score <= 0;
              const scoreVal = isUnscored ? null : item.score;

              return (
                <React.Fragment key={item.id}>
                  <tr
                    style={{ '--stagger-index': idx + 3 } as CSSProperties}
                    onClick={() => {
                      if (onSelectSession) {
                        onSelectSession(item);
                      } else {
                        setExpandedId(isExpanded ? null : item.id);
                      }
                    }}
                    className="stagger-item group cursor-pointer transition-colors hover:bg-[#E5E1D8]/60 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-4 font-medium text-[#1F1E1C] dark:text-[#F4F5F7]">
                      <div className="flex items-center gap-2">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#5C574F] dark:text-[#9CA3AF]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#5C574F] dark:text-[#9CA3AF]" />
                        )}
                        <span>{item.title}</span>
                        <span
                          className={`ml-1 inline-flex items-center rounded-md border border-[#CFC9BC] dark:border-white/[0.08] bg-[#E5E1D8] dark:bg-[#0B0C10] px-1.5 py-0.5 text-[11px] font-mono font-semibold ${
                            scoreVal !== null ? 'text-[#1F1E1C] dark:text-[#F4F5F7]' : 'text-zinc-400'
                          }`}
                        >
                          {scoreVal !== null ? `${scoreVal}/100` : '—/100'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-[#5C574F] dark:text-[#9CA3AF]">
                      {formatDuration(item.actual_duration_sec)}{' '}
                      <span className="text-[#5C574F]/75 dark:text-[#6B7280]">
                        / {formatDuration(item.target_duration_sec)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${timing.cls}`}
                      >
                        {timing.label}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {locked ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnlockClick?.();
                          }}
                          className="inline-flex items-center gap-1.5 text-xs text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#C96A4B] dark:hover:text-[#FF6363] cursor-pointer"
                        >
                          <span className="font-mono blur-[4px] select-none">142</span>
                          <Lock className="h-3 w-3 text-[#C96A4B] dark:text-[#FF6363]" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#1F1E1C] dark:text-[#F4F5F7]">
                            {item.wpm !== null && item.wpm !== undefined
                              ? Math.round(item.wpm)
                              : '—'}
                          </span>
                          {pacing && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${pacing.cls}`}
                            >
                              {pacing.label}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {locked ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnlockClick?.();
                          }}
                          className="inline-flex items-center gap-1.5 text-xs text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#C96A4B] dark:hover:text-[#FF6363] cursor-pointer"
                        >
                          <span className="font-mono blur-[4px] select-none">2 (4.1s)</span>
                          <Lock className="h-3 w-3 text-[#C96A4B] dark:text-[#FF6363]" />
                        </button>
                      ) : (
                        <span className="font-mono text-[#1F1E1C] dark:text-[#F4F5F7]">
                          {item.pause_count ?? 0}{' '}
                          <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">
                            ({Number(item.total_pause_sec ?? 0).toFixed(1)}{t('common.sec')})
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs text-[#5C574F] dark:text-[#9CA3AF]">
                      <div className="flex items-center justify-end gap-3">
                        <span>{formatDate(item.created_at, lang)}</span>
                        {onSelectSession && (
                          <span className="hidden sm:inline-block text-[11px] font-sans font-medium text-[#F46B52]/80 opacity-0 group-hover:opacity-100 transition-opacity">
                            {t('dashboard.viewReport')}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-[#E5E1D8]/70 dark:bg-white/[0.02]">
                      <td colSpan={6} className="px-5 py-4">
                        <div className="space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#CFC9BC] dark:border-white/[0.07] bg-[#F7F5F0] dark:bg-[#0E0E10] p-3.5">
                            <div className="space-y-1">
                              <div className="text-xs font-semibold uppercase tracking-wider text-[#B45309] dark:text-[#F46B52]">
                                {t('dashboard.verdictTitle')}
                              </div>
                              <p className="text-sm text-[#1F1E1C] dark:text-[#F3EFEA]">
                                {item.verdict || t('dashboard.noVerdict')}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-xs uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
                                {t('dashboard.scoreTitle')}
                              </div>
                              <div
                                className={`font-mono text-2xl font-bold ${
                                  scoreVal !== null ? 'text-[#C96A4B] dark:text-[#F46B52]' : 'text-zinc-400'
                                }`}
                              >
                                {scoreVal !== null ? scoreVal : '—'}
                                <span className="text-xs font-normal text-[#5C574F] dark:text-[#9CA3AF]">/100</span>
                              </div>
                            </div>
                          </div>

                          <div className="relative rounded-xl border border-[#CFC9BC] dark:border-white/[0.07] bg-[#F7F5F0] dark:bg-[#0E0E10] p-3.5">
                            <div
                              className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
                                locked ? 'blur-[5px] select-none pointer-events-none' : ''
                              }`}
                            >
                              <div>
                                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
                                  {t('dashboard.pacingCurveTitle')}
                                </div>
                                <PacingCurveSvg timeline={locked ? [] : timeline} />
                              </div>

                              <div>
                                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
                                  {t('dashboard.fillersTitle')}
                                  {!locked && item.filler_count !== null && item.filler_count !== undefined && (
                                    <span className="ml-2 font-mono text-[#1F1E1C] dark:text-[#F4F5F7]">({item.filler_count})</span>
                                  )}
                                </div>
                                {fillerEntries.length > 0 ? (
                                  <div className="flex flex-wrap gap-2">
                                    {fillerEntries.map(([word, count]) => (
                                      <span
                                        key={word}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[#C96A4B]/40 dark:border-[#F46B52]/30 bg-[#E8D6CE] dark:bg-[#F46B52]/10 px-2.5 py-1 text-xs font-medium text-[#1F1E1C] dark:text-[#F3EFEA]"
                                      >
                                        <span>{word}</span>
                                        <span className="font-mono text-[#C96A4B] dark:text-[#F46B52]">×{count}</span>
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#15803D] dark:text-zinc-300">
                                    {t('dashboard.noFillers')}
                                  </p>
                                )}
                              </div>
                            </div>

                            {locked && (
                              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[#EFECE6]/65 dark:bg-[#07080A]/55 backdrop-blur-[2px]">
                                <button
                                  type="button"
                                  onClick={onUnlockClick}
                                  className="crimson-glow-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                                >
                                  <Sparkles className="h-3.5 w-3.5" />
                                  {t('nav.unlockPro')}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {!isPro && lockedHistoryCount > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#CFC9BC] dark:border-white/[0.07] bg-[#E5E1D8] dark:bg-white/[0.02] px-5 py-4">
          <div className="flex items-center gap-2.5 text-sm text-[#5C574F] dark:text-[#9CA3AF]">
            <Lock className="h-4 w-4 text-[#C96A4B] dark:text-[#F46B52] shrink-0" />
            <span>
              <strong className="font-mono font-semibold text-[#1F1E1C] dark:text-[#F4F5F7]">
                +{lockedHistoryCount}
              </strong>{' '}
              {t('slots.subtitle')}
            </span>
          </div>
          <button
            type="button"
            onClick={onUnlockClick}
            className="crimson-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t('nav.unlockPro')}
          </button>
        </div>
      )}
    </div>
  );
}
