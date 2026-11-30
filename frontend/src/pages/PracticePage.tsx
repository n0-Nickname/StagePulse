import React, { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, AlertCircle, FileText, ChevronDown, ChevronUp } from 'lucide-react';
import { useTimer } from '../hooks/useTimer';
import { useSpeechAnalytics } from '../hooks/useSpeechAnalytics';
import { useTranslation } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  presentationsApi,
  getFillerDictionary,
  formatApiError,
} from '../api/client';
import { calculatePresentationScore, generateProfessorVerdict } from '../utils/roastGenerator';
import {
  speechStore,
  useSessionStatus,
  normalizeFillerWords,
} from '../stores/speechStore';
import TimerControls from '../components/TimerControls';
import AudioVisualizer from '../components/AudioVisualizer';
import LiveMetricsBar from '../components/LiveMetricsBar';
import LiveTranscriptPanel from '../components/LiveTranscriptPanel';
import type { SessionSummaryData } from '../components/SessionSummaryModal';
import type { SpeechLang, TimingStatus } from '../types/domain';

const SessionSummaryModal = lazy(() => import('../components/SessionSummaryModal'));

const SPEAKER_NOTES_KEY = 'stagepulse_speaker_notes';

function loadSpeakerNotes(): string {
  try {
    return localStorage.getItem(SPEAKER_NOTES_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function PracticePage() {
  const navigate = useNavigate();
  const { lang, t } = useTranslation();
  const { user, openSlotModal } = useAuth();
  const isPro = Boolean(user?.is_pro);
  const [notesOpen, setNotesOpen] = useState(false);
  const [speakerNotes, setSpeakerNotes] = useState<string>(loadSpeakerNotes);
  const [speechLang, setSpeechLang] = useState<SpeechLang>(() =>
    lang === 'uk' ? 'uk-UA' : 'en-US'
  );
  const [userFillerWords, setUserFillerWords] = useState<readonly string[]>([]);

  useEffect(() => {
    setSpeechLang(lang === 'uk' ? 'uk-UA' : 'en-US');
  }, [lang]);

  useEffect(() => {
    if (!isPro) {
      setUserFillerWords([]);
      return undefined;
    }
    let cancelled = false;
    getFillerDictionary()
      .then((res) => {
        if (cancelled) return;
        const rawWords = Array.isArray(res) ? res : res?.words;
        setUserFillerWords(normalizeFillerWords(rawWords));
      })
      .catch(() => {
        // Non-fatal in studio; dictionary management lives on /dictionary
      });
    return () => {
      cancelled = true;
    };
  }, [isPro]);

  useEffect(() => {
    return () => {
      speechStore.reset();
    };
  }, []);

  const timer = useTimer(180);
  const analytics = useSpeechAnalytics(timer.isRunning, timer.elapsedSec, speechLang, {
    store: speechStore,
    reactive: false,
    isPro,
    userFillerWords,
  });
  const sessionStatus = useSessionStatus(speechStore);

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<SessionSummaryData | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleFinishSession = useCallback(() => {
    if (timer.isRunning) {
      timer.pause();
    }
    const actualDurationSec = timer.getElapsedSec();
    const snap = speechStore.getState();
    const timingStatus: TimingStatus =
      actualDurationSec > timer.targetDurationSec ? 'overtime' : 'on_time';
    const score = calculatePresentationScore({
      targetDurationSec: timer.targetDurationSec,
      actualDurationSec,
      wpm: snap.wpm,
      pauseCount: snap.longPausesCount,
      totalPauseSec: snap.totalPauseSec,
      wordCount: snap.wordCount,
      fillerCount: snap.fillerCount,
    });
    const verdict = generateProfessorVerdict({
      score,
      wpm: snap.wpm,
      pauseCount: snap.longPausesCount,
      fillerBreakdown: snap.fillerBreakdown,
      timingStatus,
      lang,
    });

    setSummaryData({
      targetDurationSec: timer.targetDurationSec,
      actualDurationSec,
      wordCount: snap.wordCount,
      wpm: snap.wpm,
      pauseCount: snap.longPausesCount,
      totalPauseSec: snap.totalPauseSec,
      estimationMethod: snap.estimationMethod,
      fillerCount: snap.fillerCount,
      fillerBreakdown: snap.fillerBreakdown,
      userFillerWords: snap.userFillerWords,
      pacingTimeline: snap.pacingTimeline,
      transcript: snap.fullText,
      score,
      verdict,
      defaultTitle: t('summary.defaultTitle'),
    });
    setSaveError(null);
    setSummaryOpen(true);
  }, [lang, t, timer]);

  const handleResetAll = useCallback(() => {
    timer.reset();
    analytics.resetAnalytics();
  }, [analytics.resetAnalytics, timer.reset]);

  const handleCloseSummary = useCallback(() => {
    setSummaryOpen(false);
  }, []);

  const handleSaveSession = useCallback(
    async ({ title }: { title: string; notes: string | null }) => {
      if (!summaryData) return;
      setIsSaving(true);
      setSaveError(null);
      const isUnscored =
        summaryData.actualDurationSec < 10 || summaryData.wordCount === 0;
      try {
        await presentationsApi.create({
          title,
          target_duration_sec: summaryData.targetDurationSec,
          actual_duration_sec: summaryData.actualDurationSec,
          word_count: summaryData.wordCount,
          wpm: summaryData.wpm,
          pause_count: summaryData.pauseCount,
          total_pause_sec: Number(summaryData.totalPauseSec.toFixed(1)),
          estimation_method: summaryData.estimationMethod,
          score: isUnscored ? 0 : (summaryData.score ?? 0),
          filler_count: summaryData.fillerCount,
          top_fillers_json: JSON.stringify(summaryData.fillerBreakdown),
          pacing_timeline_json: JSON.stringify(summaryData.pacingTimeline),
          verdict: summaryData.verdict,
        });
        setSummaryOpen(false);
        handleResetAll();
        navigate('/dashboard');
      } catch (err) {
        setSaveError(formatApiError(err, t));
      } finally {
        setIsSaving(false);
      }
    },
    [handleResetAll, navigate, summaryData, t]
  );

  return (
    <div className="w-full max-w-5xl mx-auto overflow-x-hidden px-3 sm:px-4 py-3 sm:py-3.5 pb-24 sm:pb-4 space-y-2.5 sm:space-y-3 text-[#1F1E1C] dark:text-[#F4F5F7]">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-2.5 border-b border-[#CFC9BC] dark:border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1F1E1C] dark:text-[#F4F5F7]">
            {t('practice.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#5C574F] dark:text-[#9CA3AF] mt-0.5">
            {t('practice.subtitle')}
          </p>
        </div>
      </div>

      {/* Rust/WASM Local Speech Engine Status & Progress Bar (only while loading) */}
      {!sessionStatus.modelProgress.ready && sessionStatus.modelProgress.percent < 100 && (
        <div className="obsidian-glass rounded-xl px-3.5 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#1F1E1C] dark:text-[#F3EFEA] font-medium">
              <Cpu className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#F46B52]/85" />
              <span>{t('practice.wasmEngineLabel')}</span>
              <span
                data-testid="wasm-mode-pill"
                className="px-2 py-0.5 rounded-md bg-[#EDE9FE] dark:bg-white/[0.03] border border-[#C4B5FD] dark:border-white/[0.08] text-[10px] font-mono font-semibold text-[#5B21B6] dark:text-zinc-400 tabular-nums"
              >
                {sessionStatus.wasmMode} · {sessionStatus.activeLang}
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold dark:font-normal text-[#15803D] dark:text-zinc-400 tabular-nums">
              {timer.isRunning ? t('practice.wasmActive') : t('practice.wasmReady')}
            </span>
          </div>
          <div
            data-testid="wasm-progress-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={sessionStatus.modelProgress.percent}
            className="h-1.5 w-full rounded-full obsidian-inset overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] via-[#C96A4B] to-[#15803D] dark:from-[#F46B52] dark:to-[#F46B52] transition-all duration-500"
              style={{ width: `${sessionStatus.modelProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {sessionStatus.engineError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] dark:bg-[#FF6363]/12 border border-[#FCA5A5] dark:border-[#FF6363]/50 px-4 py-2.5 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FF6363]" />
          <span>{sessionStatus.engineError}</span>
        </div>
      )}

      {sessionStatus.micError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] dark:bg-[#FF6363]/12 border border-[#FCA5A5] dark:border-[#FF6363]/50 px-4 py-2.5 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FF6363]" />
          <span>{sessionStatus.micError}</span>
        </div>
      )}

      <TimerControls
        targetDurationSec={timer.targetDurationSec}
        elapsedSec={timer.elapsedSec}
        remainingSec={timer.remainingSec}
        progressPct={timer.progressPct}
        timerStatus={timer.timerStatus}
        isRunning={timer.isRunning}
        isPaused={timer.isPaused}
        isPro={isPro}
        store={speechStore}
        onUnlockClick={openSlotModal}
        remainingDisplayRef={timer.remainingDisplayRef}
        elapsedDisplayRef={timer.elapsedDisplayRef}
        progressBarRef={timer.progressBarRef}
        onStart={timer.start}
        onPause={timer.pause}
        onResume={timer.resume}
        onReset={handleResetAll}
        onFinish={handleFinishSession}
        onSetTargetDuration={timer.setTargetDurationSec}
      />

      <section
        data-testid="speaker-notes-card"
        className="bg-[#FAF8F4] dark:bg-[#0E0E10] border border-[#CFC9BC] dark:border-white/[0.07] rounded-2xl px-5 py-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setNotesOpen((prev) => !prev)}
            aria-expanded={notesOpen}
            data-testid="speaker-notes-toggle"
            className="flex flex-1 items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="h-4 w-4 shrink-0 text-[#F46B52]/85" />
              <span className="text-sm font-semibold text-[#1F1E1C] dark:text-[#F3EFEA] truncate">
                {t('practice.speakerNotesTitle')}
              </span>
              {speakerNotes.trim().length > 0 && (
                <span
                  data-testid="speaker-notes-badge"
                  className="inline-flex items-center rounded-full bg-[#F46B52]/10 border border-[#F46B52]/30 px-2 py-0.5 text-[11px] font-mono text-[#F46B52] shrink-0"
                >
                  {speakerNotes.trim().split(/\s+/).length} {t('practice.speakerNotesWords')}
                </span>
              )}
            </div>
            {notesOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#5C574F] dark:text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#5C574F] dark:text-zinc-400" />
            )}
          </button>
        </div>

        {notesOpen && (
          <div className="space-y-2">
            <textarea
              rows={4}
              value={speakerNotes}
              onChange={(e) => {
                const next = e.target.value;
                setSpeakerNotes(next);
                try {
                  localStorage.setItem(SPEAKER_NOTES_KEY, next);
                } catch {
                  // Ignore storage quota / private mode errors
                }
              }}
              placeholder={t('practice.speakerNotesPlaceholder')}
              aria-label={t('practice.speakerNotesTitle')}
              data-testid="speaker-notes-textarea"
              className="w-full bg-[#F7F5F0] dark:bg-white/[0.02] border border-[#CFC9BC] dark:border-white/[0.08] focus:border-[#F46B52]/60 focus:outline-none rounded-xl p-3.5 text-sm text-[#1F1E1C] dark:text-[#F3EFEA] placeholder:text-[#5C574F] dark:placeholder:text-zinc-500 resize-y"
            />
            {speakerNotes.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSpeakerNotes('');
                    try {
                      localStorage.removeItem(SPEAKER_NOTES_KEY);
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  data-testid="speaker-notes-clear"
                  className="text-xs text-[#5C574F] dark:text-zinc-400 hover:text-[#F46B52] transition-colors cursor-pointer"
                >
                  {t('practice.speakerNotesClear')}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <AudioVisualizer
        frequencyBars={analytics.frequencyBars}
        rmsRef={analytics.liveRmsRef}
        barsRef={analytics.liveBarsRef}
        isRunning={timer.isRunning}
        noiseThreshold={analytics.noiseThreshold}
        onChangeThreshold={analytics.setNoiseThreshold}
        speechLang={speechLang}
        onChangeSpeechLang={setSpeechLang}
        store={speechStore}
      />

      <LiveMetricsBar
        store={speechStore}
        isRunning={timer.isRunning}
        onUnlockClick={openSlotModal}
      />

      <LiveTranscriptPanel
        title={t('practice.liveTranscript')}
        store={speechStore}
      />

      {summaryOpen && (
        <Suspense fallback={null}>
          <SessionSummaryModal
            isOpen={summaryOpen}
            onClose={handleCloseSummary}
            onSave={handleSaveSession}
            summary={summaryData}
            isSaving={isSaving}
            saveError={saveError}
          />
        </Suspense>
      )}
    </div>
  );
}
