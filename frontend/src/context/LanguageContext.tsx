import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useEffect,
  type ReactNode,
} from 'react';
import { translations, type TranslationDictionary } from '../i18n/translations';
import type { AppLang, TranslateFn } from '../types/domain';

export interface LanguageContextValue {
  lang: AppLang;
  setLang: (nextLang: string) => void;
  t: TranslateFn;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = 'pt_lang';

function resolvePath(obj: TranslationDictionary, path: string): string | undefined {
  let current: unknown = obj;
  for (const part of path.split('.')) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'en' || saved === 'uk' ? saved : 'uk';
    } catch {
      return 'uk';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((nextLang: string) => {
    const normalized: AppLang = nextLang === 'uk' ? 'uk' : 'en';
    setLangState(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const t = useCallback<TranslateFn>(
    (key, fallback) => {
      const value = resolvePath(translations[lang], key);
      if (value !== undefined) return value;
      return fallback !== undefined ? fallback : key;
    },
    [lang]
  );

  const value = useMemo<LanguageContextValue>(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useTranslation(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return ctx;
}
