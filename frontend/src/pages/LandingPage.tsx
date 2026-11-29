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
      <span className="text-[#C96A4B] dark:text-[#FF6363]">{accent}</span>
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
        ? 'text-[#C96A4B] dark:text-[#FF6363] font-medium'
        : match.tone === 'black'
          ? 'text-[#1F1E1C] dark:text-black font-semibold'
          : 'text-[#1F1E1C] dark:text-zinc-100 font-medium';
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
    <div className="min-h-screen flex flex-col bg-[#EFECE6] dark:bg-[#07080A] text-[#1F1E1C] dark:text-[#F4F5F7]">
      <header className="sticky top-0 z-40 border-b border-[#CFC9BC] dark:border-white/[0.08] bg-[#EFECE6]/95 dark:bg-[#07080A]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#1F1E1C] dark:text-[#F4F5F7] transition-opacity hover:opacity-90"
          >
            <BrandLogo className="h-9 w-9" />
            <span className="text-lg font-semibold tracking-tight">
              Stage<span className="text-[#C96A4B] dark:text-[#FF6363]">Pulse</span>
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
                  className="crimson-glow-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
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
                  className="crimson-glow-btn inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-semibold"
                >
                  {t('nav.signup')}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pt-8 pb-4 sm:px-6 sm:pt-12 sm:pb-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#CFC9BC] dark:border-white/[0.1] bg-[#FAF8F4] dark:bg-white/[0.04] px-3.5 py-1 text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF]">
                <Cpu className="h-3.5 w-3.5 text-[#5C574F] dark:text-[#9CA3AF] shrink-0" />
                <span>{t('landing.heroBadge')}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.25rem] font-semibold tracking-tight text-[#1F1E1C] dark:text-[#F4F5F7] leading-[1.15] max-w-2xl">
                {renderHighlightedTitle(t('landing.heroTitle'), t('landing.heroTitleAccent'))}
              </h1>

              <p className="text-base sm:text-[1.0625rem] text-[#5C574F] dark:text-[#9CA3AF] leading-relaxed max-w-2xl">
                {t('landing.heroSubtitle')}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to={primaryCtaTo}
                  className="crimson-glow-btn inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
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
              <div className="obsidian-glass dark:bg-[#0D0E12] dark:border-[#FF6363]/20 rounded-2xl p-5 shadow-sm dark:shadow-2xl space-y-4 relative overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#CFC9BC] dark:border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#78716C] dark:bg-[#9CA3AF]/60" />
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
                    <div className="mt-1 text-3xl font-bold text-[#1F1E1C] dark:text-[#F4F5F7]">
                      <span className="font-mono text-[#C96A4B] dark:bg-gradient-to-r dark:from-[#FF6363] dark:to-[#F4F5F7] dark:bg-clip-text dark:text-transparent">
                        136
                      </span>{' '}
                      {t('common.wpm')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] dark:bg-emerald-500/10 border border-[#86EFAC] dark:border-emerald-500/25 px-3 py-1 text-xs font-medium text-[#15803D] dark:text-emerald-400 whitespace-nowrap">
                    <Activity className="h-3.5 w-3.5 shrink-0" />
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
                        className="flex-1 rounded-full bg-gradient-to-t from-[#C96A4B] to-[#EA580C] dark:from-[#FF6363] dark:to-[#8B5CF6]/80"
                        style={{ height: `${height}%`, opacity: 0.72 + (idx % 3) * 0.1 }}
                      />
                    )
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="obsidian-inset rounded-xl px-3.5 py-2.5 font-semibold dark:font-normal text-[#B45309] dark:text-zinc-300">
                    {renderMonoNumbers(t('landing.telemetryPauses'))}
                  </div>
                  <div className="obsidian-inset rounded-xl px-3.5 py-2.5 font-semibold dark:font-normal text-[#15803D] dark:text-emerald-400">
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
          className="mx-auto max-w-7xl px-4 mt-12 pb-14 sm:px-6"
        >
          <div className="mb-6 max-w-2xl">
            <h2
              id="bento-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F1E1C] dark:text-[#F4F5F7]"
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
            <BentoCard index={0} className="dark:bg-[#FF6B6B] dark:bg-gradient-to-br dark:from-[#FF6B6B] dark:to-[#E8505B] dark:border-[#FF8A8A]/60 dark:hover:border-[#FF8A8A] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#0B0C10] border border-[#CE7355]/35 dark:border-transparent text-[#B5583A] dark:text-[#FF6B6B]">
                  <Cpu className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-transparent bg-[#CE7355]/10 dark:bg-[#0B0C10]/85 px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-white">
                  {t('landing.bento1Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#090A0D]">
                  {t('landing.bento1Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-[#18181B] leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento1Desc'), [
                    { phrase: '32МБ клієнтський пайплайн', tone: 'black' },
                    { phrase: '32MB client-side', tone: 'black' },
                    { phrase: 'ніколи не залишає пристрій', tone: 'black' },
                    { phrase: 'never leaves your device', tone: 'black' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={1} className="dark:bg-[#FF6B6B] dark:bg-gradient-to-br dark:from-[#FF6B6B] dark:to-[#E8505B] dark:border-[#FF8A8A]/60 dark:hover:border-[#FF8A8A] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#0B0C10] border border-[#CE7355]/35 dark:border-transparent text-[#B5583A] dark:text-[#FF6B6B]">
                  <Timer className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-transparent bg-[#CE7355]/10 dark:bg-[#0B0C10]/85 px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-white">
                  {t('landing.bento2Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#090A0D]">
                  {t('landing.bento2Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-[#18181B] leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento2Desc'), [
                    { phrase: 'шумовий поріг кімнати', tone: 'black' },
                    { phrase: 'room noise floor', tone: 'black' },
                    { phrase: 'понад 1,5 секунди', tone: 'black' },
                    { phrase: 'exceeding 1.5 seconds', tone: 'black' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={2} className="dark:bg-[#FF6B6B] dark:bg-gradient-to-br dark:from-[#FF6B6B] dark:to-[#E8505B] dark:border-[#FF8A8A]/60 dark:hover:border-[#FF8A8A] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#0B0C10] border border-[#CE7355]/35 dark:border-transparent text-[#B5583A] dark:text-[#FF6B6B]">
                  <Activity className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-transparent bg-[#CE7355]/10 dark:bg-[#0B0C10]/85 px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-white">
                  {t('landing.bento3Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#090A0D]">
                  {t('landing.bento3Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-[#18181B] leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento3Desc'), [
                    { phrase: 'криву темпу по 10 секунд', tone: 'black' },
                    { phrase: '10-second WPM curves', tone: 'black' },
                    { phrase: 'вердикт Суворого професора', tone: 'black' },
                    { phrase: 'Strict Professor verdict', tone: 'black' },
                  ])}
                </p>
              </div>
            </BentoCard>

            <BentoCard index={3} className="dark:bg-[#FF6B6B] dark:bg-gradient-to-br dark:from-[#FF6B6B] dark:to-[#E8505B] dark:border-[#FF8A8A]/60 dark:hover:border-[#FF8A8A] transition-colors flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CE7355]/12 dark:bg-[#0B0C10] border border-[#CE7355]/35 dark:border-transparent text-[#B5583A] dark:text-[#FF6B6B]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[#CE7355]/35 dark:border-transparent bg-[#CE7355]/10 dark:bg-[#0B0C10]/85 px-2.5 py-1 text-[11px] font-medium text-[#9A3412] dark:text-white">
                  {t('landing.bento4Tag')}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-semibold text-[#1F1E1C] dark:text-[#090A0D]">
                  {t('landing.bento4Title')}
                </h3>
                <p className="mt-2 text-sm text-[#5C574F] dark:text-[#18181B] leading-relaxed">
                  {renderHighlightedPhrases(t('landing.bento4Desc'), [
                    { phrase: 'українською та англійською', tone: 'black' },
                    { phrase: 'Ukrainian and English', tone: 'black' },
                    { phrase: 'PRO-режимі', tone: 'black' },
                    { phrase: 'PRO mode', tone: 'black' },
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
