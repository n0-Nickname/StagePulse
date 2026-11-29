import React, { useState, useEffect, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { formatApiError } from '../api/client';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import BrandLogo from '../components/BrandLogo';

type AuthMode = 'login' | 'register';

export default function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode: AuthMode = searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'register' || paramMode === 'login') {
      setMode(paramMode);
      setErrorObj(null);
    }
  }, [searchParams]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorObj(null);
    setSearchParams({ mode: nextMode }, { replace: true });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorObj(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({ email, password });
      }
      navigate('/practice');
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  };

  const inlineError = errorObj ? formatApiError(errorObj, t) : null;

  return (
    <div className="min-h-screen bg-[#EFECE6] dark:bg-[#09090B] text-[#1F1E1C] dark:text-[#F3EFEA] flex flex-col">
      <header className="border-b border-[#CFC9BC] dark:border-white/[0.08] bg-[#EFECE6]/95 dark:bg-[#09090B]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('auth.backHome')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.08] rounded-2xl p-7 sm:p-8 shadow-lg dark:shadow-none">
          <div className="flex items-center justify-center gap-2.5 mb-6">
            <BrandLogo className="h-8 w-8" />
            <span className="text-lg font-semibold tracking-tight text-[#1F1E1C] dark:text-[#F3EFEA]">
              Stage<span className="text-[#C96A4B] dark:text-[#F46B52]">Pulse</span>
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="flex items-center gap-6 border-b border-[#CFC9BC] dark:border-white/[0.08] mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'border-[#C96A4B] dark:border-[#F46B52] text-[#1F1E1C] dark:text-[#F3EFEA]'
                  : 'border-transparent text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA]'
              }`}
            >
              {t('auth.signInTab')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'border-[#C96A4B] dark:border-[#F46B52] text-[#1F1E1C] dark:text-[#F3EFEA]'
                  : 'border-transparent text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#1F1E1C] dark:hover:text-[#F3EFEA]'
              }`}
            >
              {t('auth.registerTab')}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1.5"
              >
                {t('auth.emailLabel')}
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.emailPlaceholder')}
                required
                className="w-full rounded-xl obsidian-inset dark:bg-white/[0.03] dark:border-white/[0.1] px-3.5 py-2.5 text-sm text-[#1F1E1C] dark:text-[#F3EFEA] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#F46B52] focus:ring-1 focus:ring-[#C96A4B]/40 dark:focus:ring-[#F46B52]/40 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold uppercase tracking-wider text-[#5C574F] dark:text-[#9CA3AF] mb-1.5"
              >
                {t('auth.passwordLabel')}
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                required
                minLength={mode === 'register' ? 6 : 1}
                className="w-full rounded-xl obsidian-inset dark:bg-white/[0.03] dark:border-white/[0.1] px-3.5 py-2.5 text-sm text-[#1F1E1C] dark:text-[#F3EFEA] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#F46B52] focus:ring-1 focus:ring-[#C96A4B]/40 dark:focus:ring-[#F46B52]/40 transition-colors"
              />
            </div>

            {inlineError && (
              <div
                role="alert"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl bg-[#FEE2E2] dark:bg-[#F46B52]/12 border border-[#FCA5A5] dark:border-[#F46B52]/50 px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:text-[#FFB399]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#F46B52] mt-0.5" />
                <span>{inlineError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="crimson-glow-btn dark:bg-[#F46B52] dark:hover:bg-[#FF7B63] dark:border-transparent w-full mt-2 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? t('common.pleaseWait')
                : mode === 'login'
                ? t('auth.signInBtn')
                : t('auth.registerBtn')}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
