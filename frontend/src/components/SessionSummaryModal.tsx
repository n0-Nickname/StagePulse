import React, { useState, useEffect, useMemo, useRef, type FormEvent } from 'react';
import { Sparkles, AlertCircle, Copy, Check } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { segmentTextByFillers } from '../stores/speechStore';
import type { EstimationMethod, FillerBreakdown, PacingPoint } from '../types/domain';

export interface SessionSummaryData {
  targetDurationSec: number;
  actualDurationSec: number;
  wordCount: number;
  wpm: number;
  pauseCount: number;
  totalPauseSec: number;
  estimationMethod: EstimationMethod;
  fillerCount: number;
  fillerBreakdown: FillerBreakdown;
  userFillerWords: readonly string[];
  pacingTimeline: readonly PacingPoint[];
  transcript: string;
  score: number | null;
  verdict: string;
  defaultTitle: string;
  notes?: string | null | undefined;
}

export interface SessionSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave?: ((payload: { title: string; notes: string | null }) => void | Promise<void>) | undefined;
  summary: SessionSummaryData | null;
  viewOnly?: boolean | undefined;
  isSaving?: boolean | undefined;
  saveError?: string | null | undefined;
}

function formatDuration(seconds: number | undefined): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function PacingCurveChart({
  timeline = [],
  emptyLabel,
}: {
  timeline?: readonly PacingPoint[];
  emptyLabel: string;
}) {
  if (!Array.isArray(timeline) || timeline.length < 2) {
    return (
      <div className="h-28 flex items-center justify-center text-xs text-[#5C574F] dark:text-[#9CA3AF] obsidian-inset rounded-xl">
        {emptyLabel}
      </div>
    );
  }

  const width = 420;
  const height = 100;
  const pad = 12;
  const maxWpm = Math.max(180, ...timeline.map((p) => p.wpm || 0));
  const minWpm = 0;

  const points = timeline.map((pt, idx) => {
    const x =
      pad + (idx / Math.max(1, timeline.length - 1)) * (width - pad * 2);
    const y =
      height -
      pad -
      (((pt.wpm || 0) - minWpm) / Math.max(1, maxWpm - minWpm)) *
        (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-28 obsidian-inset rounded-xl"
    >
      <polyline
        fill="none"
        stroke="#FF6363"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
      {timeline.map((pt, idx) => {
        const x =
          pad + (idx / Math.max(1, timeline.length - 1)) * (width - pad * 2);
        const y =
          height -
          pad -
          (((pt.wpm || 0) - minWpm) / Math.max(1, maxWpm - minWpm)) *
            (height - pad * 2);
        return (
          <circle
            key={idx}
            cx={x}
            cy={y}
            r="3"
            fill="#F4F5F7"
            stroke="#FF6363"
            strokeWidth="1.5"
          />
        );
      })}
    </svg>
  );
}

function AnnotatedTranscript({
  transcript,
  userFillerWords = [],
  isPro = false,
}: {
  transcript: string;
  userFillerWords?: readonly string[];
  isPro?: boolean;
}) {
  const segments = useMemo(
    () => segmentTextByFillers(transcript, userFillerWords, isPro),
    [transcript, userFillerWords, isPro]
  );

  return (
    <p className="max-h-28 overflow-y-auto bg-[#FAF8F4] dark:bg-white/[0.02] border border-[#CFC9BC] dark:border-white/[0.07] rounded-xl p-3 text-sm text-[#1F1E1C] dark:text-zinc-300 leading-relaxed">
      {segments.map((seg, idx) =>
        seg.isFiller ? (
          <mark
            key={idx}
            className="bg-[#F46B52]/15 text-[#F46B52] px-1.5 py-0.5 rounded font-medium"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </p>
  );
}

export default function SessionSummaryModal({
  isOpen,
  onClose,
  onSave,
  summary,
  viewOnly = false,
  isSaving = false,
  saveError = null,
}: SessionSummaryModalProps) {
  const { t } = useTranslation();
  const { user, openSlotModal } = useAuth();
  const isPro = Boolean(user?.is_pro);

  const [title, setTitle] = useState(summary?.defaultTitle || t('summary.defaultTitle'));
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (summary?.defaultTitle) {
      setTitle(summary.defaultTitle);
    }
  }, [summary?.defaultTitle]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen || !summary) return null;

  const isTooShort =
    summary.actualDurationSec < 10 || summary.wordCount === 0 || summary.score === null;
  const displayScore = isTooShort ? '—' : (summary.score ?? 0);
  const displayVerdict =
    summary.actualDurationSec < 10 || summary.wordCount === 0
      ? t('summary.tooShortVerdict')
      : summary.verdict;

  const topFillers = Object.entries(summary.fillerBreakdown || {}).sort(
    (a, b) => b[1] - a[1]
  );

  const handleCopyReport = async () => {
    const resolvedTitle = title.trim() || t('summary.defaultTitle');
    const fillersLine =
      topFillers.length > 0
        ? topFillers.map(([w, c]) => `${w} (×${c})`).join(', ')
        : t('summary.noFillers');
    const lines = [
      `${resolvedTitle}`,
      `${t('summary.scoreLabel')}: ${displayScore}/100`,
      `${t('summary.duration')}: ${formatDuration(summary.actualDurationSec)} (${t('summary.target')} ${formatDuration(summary.targetDurationSec)})`,
      `${t('summary.avgPace')}: ${summary.wpm} ${t('common.wpm')}`,
      `${t('summary.pauses')}: ${summary.pauseCount} (${Math.round(summary.totalPauseSec)}${t('common.sec')})`,
      `${t('summary.fillersTitle')}: ${fillersLine}`,
    ];
    if (summary.transcript.trim()) {
      lines.push('', `${t('summary.annotatedTranscriptTitle')}:`, summary.transcript.trim());
    }
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (viewOnly || !onSave) return;
    void onSave({
      title: title.trim() || t('summary.defaultTitle'),
      notes: notes.trim() || null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      className="modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="modal-spring-in w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl obsidian-glass shadow-2xl">
        <div className="px-6 py-4 border-b border-[#CFC9BC] dark:border-white/[0.08] flex items-center justify-between bg-[#EFECE6]/95 dark:bg-[#0B0C10]/90 sticky top-0 z-10 backdrop-blur-md">
          <h2 id="summary-modal-title" className="text-lg font-semibold text-[#1F1E1C] dark:text-[#F4F5F7]">
            {t('summary.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] text-xs font-medium px-2.5 py-1 rounded-lg hover:bg-[#E5E1D8] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
          >
            {t('common.close')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Score & Strict Professor Verdict */}
          <div className="rounded-xl obsidian-inset p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="shrink-0 flex flex-col items-center justify-center px-4 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#121317] border border-[#CFC9BC] dark:border-white/[0.08]">
              <span className="text-[11px] uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF]">
                {t('summary.scoreLabel')}
              </span>
              <span
                data-testid="summary-score-value"
                className={`text-3xl font-bold font-mono tabular-nums ${
                  isTooShort ? 'text-zinc-400' : 'text-[#F46B52]'
                }`}
              >
                {displayScore}
                <span className="text-sm text-[#5C574F] dark:text-[#9CA3AF]">/100</span>
              </span>
            </div>
            <div className="flex-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#F46B52] mb-1">
                {t('summary.verdictLabel')}
              </div>
              <p data-testid="summary-verdict-text" className="text-sm text-[#1F1E1C] dark:text-[#F4F5F7] leading-relaxed">
                {displayVerdict}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 obsidian-inset rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#CFC9BC] dark:divide-white/[0.08]">
            <div className="p-3.5">
              <div className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('summary.duration')}</div>
              <div className="mt-1 text-xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums">
                {formatDuration(summary.actualDurationSec)}
              </div>
              <div className="text-[11px] font-mono text-[#5C574F] dark:text-[#9CA3AF]">
                {t('summary.target')} {formatDuration(summary.targetDurationSec)}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('summary.avgPace')}</div>
              <div className="mt-1 text-xl font-bold font-mono text-[#C96A4B] dark:text-[#FF6363] tabular-nums">
                {summary.wpm} <span className="text-xs font-normal text-[#5C574F] dark:text-[#9CA3AF]">{t('common.wpm')}</span>
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('summary.words')}</div>
              <div className="mt-1 text-xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums">
                {summary.wordCount}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">{t('summary.pauses')}</div>
              <div className="mt-1 text-xl font-bold font-mono text-[#1F1E1C] dark:text-[#F4F5F7] tabular-nums">
                {summary.pauseCount}
              </div>
              <div className="text-[11px] font-mono text-[#5C574F] dark:text-[#9CA3AF]">
                {Math.round(summary.totalPauseSec)}{t('common.sec')} {t('metrics.total')}
              </div>
            </div>
          </div>

          {/* PRO-gated Pacing Curve & Filler Words */}
          <div className="relative rounded-xl obsidian-inset p-4 space-y-4">
            <div className={!isPro ? 'blur-sm select-none pointer-events-none space-y-4' : 'space-y-4'}>
              <div>
                <div className="text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] mb-2">
                  {t('summary.pacingCurveTitle')}
                </div>
                <PacingCurveChart
                  timeline={summary.pacingTimeline}
                  emptyLabel={t('summary.pacingCurveEmpty')}
                />
              </div>

              <div>
                <div className="text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] mb-2">
                  {t('summary.fillersTitle')} ({summary.fillerCount || 0})
                </div>
                {topFillers.length === 0 ? (
                  <p className="text-xs text-[#5C574F] dark:text-zinc-300">{t('summary.noFillers')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {topFillers.map(([word, count]) => (
                      <span
                        key={word}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-[#F46B52]/15 border border-[#F46B52]/30 text-[#F46B52]"
                      >
                        <span>{word}</span>
                        <span className="font-mono font-semibold">×{count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {!isPro && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#EFECE6]/75 dark:bg-[#07080A]/65 rounded-xl p-4 text-center backdrop-blur-[2px]">
                <p className="text-sm font-semibold text-[#1F1E1C] dark:text-[#F4F5F7] mb-2.5">
                  {t('summary.proLockedTitle')}
                </p>
                <button
                  type="button"
                  onClick={openSlotModal}
                  className="crimson-glow-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('summary.proUnlockBtn')}
                </button>
              </div>
            )}
          </div>

          {summary.transcript.trim().length > 0 && (
            <div data-testid="summary-transcript-preview">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1.5">
                {t('summary.annotatedTranscriptTitle')}
              </div>
              <AnnotatedTranscript
                transcript={summary.transcript}
                userFillerWords={summary.userFillerWords || []}
                isPro={isPro}
              />
            </div>
          )}

          {viewOnly ? (
            <div className="space-y-3" data-testid="summary-readonly-meta">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1">
                  {t('summary.presentationTitle')}
                </div>
                <p className="rounded-xl obsidian-inset px-3.5 py-2.5 text-sm font-medium text-[#1F1E1C] dark:text-[#F4F5F7]">
                  {summary.defaultTitle || t('summary.defaultTitle')}
                </p>
              </div>
              {summary.notes && summary.notes.trim().length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1">
                    {t('summary.notes')}
                  </div>
                  <p className="rounded-xl obsidian-inset px-3.5 py-2.5 text-sm text-[#1F1E1C] dark:text-zinc-300 whitespace-pre-wrap">
                    {summary.notes}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="summary-title-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1.5"
                >
                  {t('summary.presentationTitle')}
                </label>
                <input
                  id="summary-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('summary.presentationPlaceholder')}
                  className="w-full rounded-xl obsidian-inset px-3.5 py-2.5 text-sm text-[#1F1E1C] dark:text-[#F4F5F7] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#FF6363]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="summary-notes-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1.5"
                >
                  {t('summary.notes')}
                </label>
                <textarea
                  id="summary-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('summary.notesPlaceholder')}
                  className="w-full rounded-xl obsidian-inset px-3.5 py-2.5 text-sm text-[#1F1E1C] dark:text-[#F4F5F7] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#FF6363] resize-none"
                />
              </div>
            </>
          )}

          {saveError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] dark:bg-[#FF6363]/12 border border-[#FCA5A5] dark:border-[#FF6363]/60 px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FF6363]" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#CFC9BC] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={handleCopyReport}
              data-testid="copy-report-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium bg-[#FAF8F4] dark:bg-white/[0.04] hover:bg-[#ECE7DD] dark:hover:bg-white/[0.08] border border-[#C8C1B4] dark:border-white/[0.1] text-[#1F1E1C] dark:text-zinc-200 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#F46B52]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? t('summary.copiedReport') : t('summary.copyReport')}</span>
            </button>
            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl text-sm font-medium text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] hover:bg-[#E5E1D8] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                {viewOnly ? t('common.close') : t('common.discard')}
              </button>
              {!viewOnly && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="crimson-glow-btn px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? t('common.saving') : t('summary.saveSession')}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
