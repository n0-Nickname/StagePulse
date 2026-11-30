import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Mic, RefreshCw } from 'lucide-react';
import { presentationsApi, formatApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import StatsOverview from '../components/StatsOverview';
import HistoryTable from '../components/HistoryTable';
import SessionSummaryModal, { type SessionSummaryData } from '../components/SessionSummaryModal';
import type { DashboardResponse, FillerBreakdown, PacingPoint, PresentationItem } from '../types/domain';

function safeJsonParse<T>(raw: string | T | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return (JSON.parse(raw) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export default function DashboardPage() {
  const { user, openSlotModal } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSession, setSelectedSession] = useState<PresentationItem | null>(null);

  const fetchPresentations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await presentationsApi.list();
      setData(res);
    } catch (err) {
      setError(formatApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void fetchPresentations();
  }, [fetchPresentations, user?.is_pro]);

  const isPro = Boolean(data?.is_pro ?? user?.is_pro);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 text-[#1F1E1C] dark:text-[#F4F5F7]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1F1E1C] dark:text-[#F4F5F7]">
            {t('dashboard.title')}
          </h1>
          <p className="mt-1 text-sm text-[#5C574F] dark:text-[#9CA3AF]">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isPro && (
            <button
              type="button"
              onClick={openSlotModal}
              className="crimson-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {t('nav.unlockPro')}
            </button>
          )}
          <Link
            to="/practice"
            className="inline-flex items-center gap-1.5 rounded-xl obsidian-glass hover:bg-[#E5E1D8] dark:hover:bg-white/[0.06] px-4 py-2.5 text-xs font-medium text-[#1F1E1C] dark:text-[#F3EFEA] transition-colors cursor-pointer"
          >
            <Mic className="h-4 w-4 text-[#C96A4B] dark:text-[#F46B52]" />
            {t('dashboard.newSession')}
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between rounded-xl border border-[#FCA5A5] dark:border-[#F46B52]/40 bg-[#FEE2E2] dark:bg-[#F46B52]/12 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FFB399]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchPresentations}
            className="inline-flex items-center gap-1.5 font-semibold text-[#1F1E1C] dark:text-[#F4F5F7] hover:underline cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('common.retry')}
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl obsidian-glass animate-pulse"
              />
            ))}
          </div>
          <div className="h-64 rounded-2xl obsidian-glass animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          <StatsOverview
            stats={data?.stats}
            isPro={isPro}
            onUnlockClick={openSlotModal}
          />
          <HistoryTable
            items={data?.items || []}
            isPro={isPro}
            lockedHistoryCount={data?.locked_history_count || 0}
            onUnlockClick={openSlotModal}
            onSelectSession={setSelectedSession}
          />
        </div>
      )}

      {selectedSession && (
        <SessionSummaryModal
          isOpen={true}
          viewOnly={true}
          onClose={() => setSelectedSession(null)}
          summary={(() => {
            const fillersObj = safeJsonParse<FillerBreakdown>(selectedSession.top_fillers_json, {});
            const timeline = safeJsonParse<PacingPoint[]>(selectedSession.pacing_timeline_json, []);
            const summaryData: SessionSummaryData = {
              targetDurationSec: selectedSession.target_duration_sec,
              actualDurationSec: selectedSession.actual_duration_sec,
              wordCount: selectedSession.word_count,
              wpm: selectedSession.wpm ?? 0,
              pauseCount: selectedSession.pause_count ?? 0,
              totalPauseSec: selectedSession.total_pause_sec ?? 0,
              estimationMethod: selectedSession.estimation_method,
              fillerCount: selectedSession.filler_count ?? 0,
              fillerBreakdown: fillersObj,
              userFillerWords: Object.keys(fillersObj),
              pacingTimeline: timeline,
              transcript: '',
              score: selectedSession.score,
              verdict: selectedSession.verdict || t('dashboard.noVerdict'),
              defaultTitle: selectedSession.title,
            };
            return summaryData;
          })()}
        />
      )}
    </div>
  );
}
