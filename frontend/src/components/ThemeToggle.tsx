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
      className={`inline-flex items-center justify-center rounded-lg border border-[#CFC9BC] dark:border-white/[0.08] bg-[#F7F5F0] dark:bg-[#121317]/80 p-1.5 text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F4F5F7] hover:bg-[#E5E1D8] dark:hover:bg-white/[0.06] transition-colors cursor-pointer ${className}`}
    >
      {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
    </button>
  );
}
