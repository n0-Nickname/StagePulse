import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../context/LanguageContext';

export interface ThemeToggleProps {
  className?: string | undefined;
}

export default function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const { lang } = useTranslation();
  const isLight = theme === 'light';
  const label =
    lang === 'uk'
      ? isLight
        ? 'Увімкнути темну тему'
        : 'Увімкнути світлу тему'
      : isLight
      ? 'Switch to dark theme'
      : 'Switch to light theme';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isLight}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#C8C1B4] dark:border-white/[0.08] bg-[#FAF8F4] dark:bg-[#121317]/80 text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] hover:bg-[#ECE7DD] dark:hover:bg-white/[0.06] transition-colors cursor-pointer ${className}`}
    >
      {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
    </button>
  );
}
