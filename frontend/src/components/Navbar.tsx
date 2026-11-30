import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mic, BarChart3, Crown, Sparkles, LogOut, Tag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeToggle from './ThemeToggle';
import BrandLogo from './BrandLogo';

export default function Navbar() {
  const { user, logout, openSlotModal } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();

  if (!user || location.pathname === '/' || location.pathname === '/auth') {
    return null;
  }

  const isPractice = location.pathname === '/practice';
  const isDashboard = location.pathname === '/dashboard';
  const isDictionary = location.pathname === '/dictionary';

  return (
    <header className="sticky top-0 z-40 overflow-x-hidden border-b border-[#CFC9BC] dark:border-white/[0.08] bg-[#EFECE6]/95 dark:bg-[#07080A]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-2.5">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 text-[#1F1E1C] dark:text-[#F4F5F7] transition-opacity hover:opacity-85 cursor-pointer"
          >
            <BrandLogo className="h-8 w-8 sm:h-9 sm:w-9" />
            <span className="text-base sm:text-lg font-semibold tracking-tight text-[#1F1E1C] dark:text-[#F4F5F7]">
              Stage<span className="text-[#C96A4B] dark:text-[#F46B52]">Pulse</span>
            </span>
          </Link>

          <nav
            aria-label="App navigation"
            className="hidden sm:flex items-center gap-1 rounded-xl obsidian-inset p-1"
          >
            <Link
              to="/practice"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isPractice
                  ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
                  : 'text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <Mic className="h-3.5 w-3.5 text-[#C96A4B] dark:text-[#F46B52]" />
              {t('nav.practice')}
            </Link>
            <Link
              to="/dashboard"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isDashboard
                  ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
                  : 'text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#6D28D9] dark:text-zinc-400" />
              {t('nav.dashboard')}
            </Link>
            <Link
              to="/dictionary"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isDictionary
                  ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
                  : 'text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <Tag className="h-3.5 w-3.5 text-[#C96A4B] dark:text-[#F46B52]" />
              {t('nav.dictionary')}
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <ThemeToggle />
          <LanguageSwitcher />

          {user.is_pro ? (
            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#DCFCE7] dark:bg-[#F46B52]/10 border border-[#86EFAC] dark:border-[#F46B52]/30 px-2.5 sm:px-3 py-1 text-xs font-semibold text-[#15803D] dark:text-[#F46B52]">
              <Crown className="h-3.5 w-3.5" />
              {t('nav.proBadge')}
            </span>
          ) : (
            <button
              type="button"
              onClick={openSlotModal}
              className="crimson-glow-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              {t('nav.unlockPro')}
            </button>
          )}

          <div className="hidden md:flex items-center gap-2 border-l border-[#CFC9BC] dark:border-white/[0.08] pl-3">
            <span className="text-xs font-mono text-[#5C574F] dark:text-[#9CA3AF] truncate max-w-[180px]">
              {user.email}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            title={t('nav.signOut')}
            aria-label={t('nav.signOut')}
            className="inline-flex min-h-[44px] sm:min-h-0 sm:h-9 min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#C8C1B4] dark:border-white/[0.08] bg-[#FAF8F4] dark:bg-[#121317]/80 px-2.5 text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] transition-colors hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('nav.signOut')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <div className="flex sm:hidden border-t border-[#CFC9BC] dark:border-white/[0.08] bg-[#EFECE6] dark:bg-[#09090B] px-3 py-2 gap-2">
        <Link
          to="/practice"
          className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium cursor-pointer ${
            isPractice
              ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
              : 'text-[#5C574F] dark:text-[#9CA3AF]'
          }`}
        >
          <Mic className="h-3.5 w-3.5 text-[#C96A4B] dark:text-[#F46B52]" />
          {t('nav.practice')}
        </Link>
        <Link
          to="/dashboard"
          className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium cursor-pointer ${
            isDashboard
              ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
              : 'text-[#5C574F] dark:text-[#9CA3AF]'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 text-[#6D28D9] dark:text-zinc-400" />
          {t('nav.dashboard')}
        </Link>
        <Link
          to="/dictionary"
          className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium cursor-pointer ${
            isDictionary
              ? 'bg-[#F7F5F0] dark:bg-white/[0.08] text-[#1F1E1C] dark:text-[#F4F5F7] border border-[#CFC9BC] dark:border-white/[0.1]'
              : 'text-[#5C574F] dark:text-[#9CA3AF]'
          }`}
        >
          <Tag className="h-3.5 w-3.5 text-[#C96A4B] dark:text-[#F46B52]" />
          {t('nav.dictionary')}
        </Link>
      </div>
    </header>
  );
}
