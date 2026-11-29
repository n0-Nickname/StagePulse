import React, { useCallback, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Cpu,
  Timer,
  Sparkles,
  Activity,
  ArrowRight,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import BrandLogo from '../components/BrandLogo';

interface BentoCardProps {
  children: ReactNode;
  className?: string | undefined;
  index?: number | undefined;
}

function BentoCard({ children, className = '', index = 0 }: BentoCardProps) {
  const handleMouseMove = useCallback((e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
    e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
  }, []);

  return (
    <article
      onMouseMove={handleMouseMove}
      style={{ '--stagger-index': index } as CSSProperties}
      className={`bento-card stagger-item rounded-2xl p-6 sm:p-7 ${className}`}
    >
      {children}
    </article>
  );
}

function renderHighlightedTitle(title: string, accent: string) {
  const idx = title.indexOf(accent);
  if (idx === -1) return title;
  return (
    <>
      {title.slice(0, idx)}
      <span className="text-[#C96A4B] dark:bg-gradient-to-r dark:from-[#FF6363] dark:via-[#F25FA0] dark:to-[#D966B8] dark:bg-clip-text dark:text-transparent">
        {accent}
      </span>
      {title.slice(idx + accent.length)}
    </>
  );
}

function renderMonoNumbers(text: string) {
  return text.split(/(\d+(?:[.,]\d+)?(?:\s*(?:с|s)(?=\b|$))?)/g).map((part, idx) =>
    /^\d/.test(part) ? (
      <span key={idx} className="font-mono">
        {part}
      </span>
    ) : (
      part
    )
  );
}

function renderTranscriptFiller(text: string, filler: string) {
  const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${escaped})(?![\\p{L}\\p{N}_])`, 'iu');
  return text.split(pattern).map((part, idx) =>
    part.toLowerCase() === filler.toLowerCase() ? (
      <span
        key={idx}
        className="rounded bg-[#CE7355]/15 dark:bg-gradient-to-r dark:from-[#FF5C5C]/25 dark:to-[#D966B8]/25 border border-[#CE7355]/35 dark:border-[#E879B9]/40 px-1.5 py-0.5 font-medium text-[#9A3412] dark:text-[#FF9AC8]"
      >
        {part}
      </span>
    ) : (
      part
    )
  );
}

type HighlightSpec = { phrase: string; tone?: 'white' | 'coral' | 'black' };

function renderHighlightedPhrases(text: string, highlights: HighlightSpec[]) {
  const active = highlights.filter((h) => text.includes(h.phrase));
  if (active.length === 0) return text;
  const escaped = active.map((h) => h.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'g');
  return text.split(pattern).map((part, idx) => {
    const match = active.find((h) => h.phrase === part);
    if (!match) return part;
    const cls =
      match.tone === 'coral'
        ? 'text-[#C96A4B] dark:text-[#FF6B8B] font-medium'
        : match.tone === 'black'
          ? 'text-[#1F1E1C] dark:text-black font-semibold'
          : 'text-[#1F1E1C] dark:text-[#E6E2DC] font-medium';
    return (
      <span key={idx} className={cls}>
        {part}
      </span>
    );
  });
}

export default function LandingPage() {
  const { user } = useAuth();
  const { t } = useTranslation();

  const primaryCtaTo = user ? '/practice' : '/auth?mode=register';

  return (
    <div className="min-h-screen flex flex-col bg-[#EFECE6] dark:bg-[#060709] text-[#1F1E1C] dark:text-[#F4F5F7]">
      <header className="sticky top-0 z-40 border-b border-[#CFC9BC] dark:border-white/[0.08] bg-[#EFECE6]/95 dark:bg-[#060709]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#1F1E1C] dark:text-[#F4F5F7] transition-opacity hover:opacity-90"
          >
            <BrandLogo className="h-9 w-9" />
            <span className="text-lg font-semibold tracking-tight">
              Stage<span className="text-[#C96A4B] dark:bg-gradient-to-r dark:from-[#FF5C5C] dark:to-[#D966B8] dark:bg-clip-text dark:text-transparent">Pulse</span>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-2.5">
            <ThemeToggle />
            <LanguageSwitcher />
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="hidden sm:inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#C8C1B4] dark:border-white/[0.08] bg-[#FAF8F4] dark:bg-[#121317]/80 px-3.5 text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] hover:bg-[#ECE7DD] dark:hover:border-white/[0.16] transition-colors"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  {t('nav.dashboard')}
                </Link>
                <Link
                  to="/practice"
                  className="crimson-glow-btn dark:bg-gradient-to-r dark:from-[#FF5C5C] dark:to-[#D966B8] dark:border-transparent dark:shadow-[0_0_24px_-4px_rgba(217,102,184,0.45)] inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                >
                  {t('nav.openStudio')}
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/auth?mode=login"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-[#C8C1B4] dark:border-white/[0.08] bg-[#FAF8F4] dark:bg-[#121317]/80 px-3.5 text-xs font-medium text-[#1F1E1C] dark:text-[#F4F5F7] hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] transition-colors"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="crimson-glow-btn dark:bg-gradient-to-r dark:from-[#FF5C5C] dark:to-[#D966B8] dark:border-transparent dark:shadow-[0_0_24px_-4px_rgba(217,102,184,0.45)] inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-semibold"
                >
                  {t('nav.signup')}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] hidden dark:block bg-[radial-gradient(100%_60%_at_35%_0%,rgba(217,102,184,0.045),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] hidden dark:block opacity-[0.03] bg-[radial-gradient(rgba(255,255,255,0.85)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_70%_65%_at_32%_40%,black,transparent_75%)]"
        />
        {/* Hero Section */}
        <section className="relative mx-auto max-w-7xl px-4 pt-6 pb-2 sm:px-6 sm:pt-9 sm:pb-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#CFC9BC] dark:border-[#E879B9]/35 bg-[#FAF8F4] dark:bg-[#150E16] px-3.5 py-1 text-xs font-medium text-[#5C574F] dark:text-[#F5A8D0]">
                <Cpu className="h-3.5 w-3.5 text-[#5C574F] dark:text-[#FF6B8B] shrink-0" />
                <span>{t('landing.heroBadge')}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.25rem] font-semibold tracking-[-0.03em] text-[#1F1E1C] dark:text-[#F2EFEA] leading-[1.15] max-w-2xl">
                {renderHighlightedTitle(t('landing.heroTitle'), t('landing.heroTitleAccent'))}
              </h1>

              <p className="text-base sm:text-[1.0625rem] text-[#5C574F] dark:text-zinc-300 leading-relaxed max-w-2xl">
                {t('landing.heroSubtitle')}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to={primaryCtaTo}
                  className="crimson-glow-btn dark:bg-gradient-to-r dark:from-[#FF5C5C] dark:to-[#D966B8] dark:border-transparent dark:shadow-[0_0_24px_-4px_rgba(217,102,184,0.45)] inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
                >
                  <span>{t('landing.ctaPrimary')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                {user && (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#C8C1B4] dark:border-white/[0.06] bg-transparent px-5 py-3 text-sm font-medium text-[#1F1E1C] dark:text-zinc-400 hover:bg-[#ECE7DD] dark:hover:bg-white/[0.05] dark:hover:text-white transition-colors"
                  >
                    {t('landing.ctaDashboard')}
                  </Link>
                )}
              </div>
            </div>

            {/* Telemetry Preview Panel */}
            <div className="lg:col-span-5">
              <div className="obsidian-glass dark:bg-[#0D0F14] dark:backdrop-blur-md dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(217,102,184,0.05),transparent_55%)] rounded-2xl p-5 shadow-sm space-y-4 relative overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#CFC9BC] dark:border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#C96A4B] dark:bg-[#FF6B8B]" />
                    <span className="text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF]">
                      {t('landing.telemetryLabel')}
                    </span>
                  </div>
                  <span className="rounded-md bg-[#E5E1D8] dark:bg-white/[0.03] border border-[#CFC9BC] dark:border-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[#5C574F] dark:text-zinc-400">
                    {t('landing.telemetryStatus')}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[#5C574F] dark:text-[#9CA3AF]">02:48 / 05:00</div>
                    <div className="mt-1 text-3xl font-bold text-[#1F1E1C] dark:text-[#F2EFEA]">
                      <span className="font-mono text-[#C96A4B] dark:bg-gradient-to-r dark:from-[#FF5C5C] dark:to-[#D966B8] dark:bg-clip-text dark:text-transparent">
                        136
                      </span>{' '}
                      {t('common.wpm')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] dark:bg-[#150E16] border border-[#86EFAC] dark:border-[#E879B9]/40 px-3 py-1 text-xs font-medium text-[#15803D] dark:text-[#F5A8D0] whitespace-nowrap">
                    <Activity className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#FF6B8B]" />
                    {renderMonoNumbers(t('landing.telemetryWpm'))}
                  </span>
                </div>

                {/* Simulated Waveform Bars */}
                <div
                  aria-hidden="true"
                  className="obsidian-inset rounded-xl h-20 px-3 py-2.5 flex items-end justify-between gap-1.5"
                >
                  {[22, 46, 68, 52, 85, 92, 64, 40, 74, 88, 60, 35, 58, 82, 48, 28].map(
                    (height, idx) => (
                      <div
                        key={idx}
                        className={`flex-1 rounded-full bg-gradient-to-t from-[#C96A4B] to-[#EA580C] ${
                          idx % 2 === 0
                            ? 'dark:from-[#FF5C5C] dark:to-[#F25FA0]'
                            : 'dark:from-[#F25FA0] dark:to-[#D966B8]'
                        }`}
                        style={{ height: `${height}%`, opacity: 0.72 + (idx % 3) * 0.1 }}
                      />
                    )
                  )}
                </div>

                {/* Live Transcript Snippet */}
                <div className="obsidian-inset rounded-xl px-3.5 py-2.5 text-xs text-[#5C574F] dark:text-zinc-300 leading-relaxed">
                  {renderTranscriptFiller(
                    t('landing.telemetryTranscript'),
                    t('landing.telemetryTranscriptFiller')
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="obsidian-inset rounded-xl px-3.5 py-2.5 font-semibold dark:font-normal text-[#B45309] dark:text-[#E6E2DC]">
                    {renderMonoNumbers(t('landing.telemetryPauses'))}
                  </div>
                  <div className="obsidian-inset rounded-xl px-3.5 py-2.5 font-semibold dark:font-normal text-[#15803D] dark:text-[#E6E2DC]">
                    {renderMonoNumbers(t('landing.telemetryFillers'))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Card Bento Grid */}
        <section
          aria-labelledby="bento-heading"
          className="mx-auto max-w-7xl px-4 mt-6 pb-10 sm:px-6"
        >
          <div className="mb-4 max-w-2xl">
            <h2
              id="bento-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F1E1C] dark:text-[#F2EFEA]"
            >
              {t('landing.bentoHeading')}
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#5C574F] dark:text-[#9CA3AF]">
              {renderHighlightedPhrases(t('landing.bentoSubheading'), [
                { phrase: 'локально в реальному часі' },
                { phrase: 'locally in real time' },
              ])}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <BentoCard index={0} className="dark:bg-[#0D0F14] dark:backdrop-blur-md dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(232,121,185,0.05),transparent_55%)] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#FF6B8B]/14 border border-[#CE7355]/35 dark:border-[#E879B9]/25 text-[#B5583A] dark:text-[#FF6B8B] dark:shadow-[0_0_24px_-4px_rgba(232,121,185,0.3)]">
                  <Cpu className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-[#E879B9]/35 bg-[#CE7355]/10 dark:bg-[#150E16] px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-[#F5A8D0]">
                  {t('landing.bento1Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#F2EFEA]">
                  {t('landing.bento1Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-zinc-400 leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento1Desc'), [
                    { phrase: '32МБ клієнтський пайплайн' },
                    { phrase: '32MB client-side' },
                    { phrase: 'ніколи не залишає пристрій' },
                    { phrase: 'never leaves your device' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={1} className="dark:bg-[#0D0F14] dark:backdrop-blur-md dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(232,121,185,0.05),transparent_55%)] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#FF6B8B]/14 border border-[#CE7355]/35 dark:border-[#E879B9]/25 text-[#B5583A] dark:text-[#FF6B8B] dark:shadow-[0_0_24px_-4px_rgba(232,121,185,0.3)]">
                  <Timer className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-[#E879B9]/35 bg-[#CE7355]/10 dark:bg-[#150E16] px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-[#F5A8D0]">
                  {t('landing.bento2Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#F2EFEA]">
                  {t('landing.bento2Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-zinc-400 leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento2Desc'), [
                    { phrase: 'шумовий поріг кімнати' },
                    { phrase: 'room noise floor' },
                    { phrase: 'понад 1,5 секунди' },
                    { phrase: 'exceeding 1.5 seconds' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={2} className="dark:bg-[#0D0F14] dark:backdrop-blur-md dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(232,121,185,0.05),transparent_55%)] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#FF6B8B]/14 border border-[#CE7355]/35 dark:border-[#E879B9]/25 text-[#B5583A] dark:text-[#FF6B8B] dark:shadow-[0_0_24px_-4px_rgba(232,121,185,0.3)]">
                  <Activity className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-[#E879B9]/35 bg-[#CE7355]/10 dark:bg-[#150E16] px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-[#F5A8D0]">
                  {t('landing.bento3Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#F2EFEA]">
                  {t('landing.bento3Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-zinc-400 leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento3Desc'), [
                    { phrase: 'криву темпу по 10 секунд' },
                    { phrase: '10-second WPM curves' },
                    { phrase: 'вердикт Суворого професора' },
                    { phrase: 'Strict Professor verdict' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={3} className="dark:bg-[#0D0F14] dark:backdrop-blur-md dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:bg-[radial-gradient(circle_at_0%_0%,rgba(232,121,185,0.05),transparent_55%)] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#FF6B8B]/14 border border-[#CE7355]/35 dark:border-[#E879B9]/25 text-[#B5583A] dark:text-[#FF6B8B] dark:shadow-[0_0_24px_-4px_rgba(232,121,185,0.3)]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-[#E879B9]/55 bg-[#CE7355]/10 dark:bg-[#1D101B] px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-[#F9B4DA]">
                  {t('landing.bento4Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#F2EFEA]">
                  {t('landing.bento4Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-zinc-400 leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento4Desc'), [
                    { phrase: 'українською та англійською' },
                    { phrase: 'Ukrainian and English' },
                    { phrase: 'PRO-режимі', tone: 'coral' },
                    { phrase: 'PRO mode', tone: 'coral' },
                  ])}
                </p>
              </div>
            </BentoCard>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#CFC9BC] dark:border-white/[0.08] bg-[#E5E1D8] dark:bg-[#07080A]/90">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4 py-5 sm:px-6 text-xs text-[#5C574F] dark:text-[#9CA3AF]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#15803D] dark:text-[#10B981]" />
            <span>{t('landing.footerNote')}</span>
          </div>
          <div className="font-mono text-[11px] text-[#5C574F] dark:text-[#6B7280]">
            UA / EN · Rust/WASM Telemetry
          </div>
        </div>
      </footer>
    </div>
  );
}
