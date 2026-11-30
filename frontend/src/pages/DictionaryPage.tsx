import React, { useState, useEffect, useCallback, type FormEvent } from 'react';
import { Tag, Lock, Sparkles, Plus, AlertCircle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { getFillerDictionary, updateFillerDictionary, formatApiError } from '../api/client';
import { normalizeFillerWords } from '../stores/speechStore';

export default function DictionaryPage() {
  const { user, openSlotModal } = useAuth();
  const { t } = useTranslation();
  const isPro = Boolean(user?.is_pro);

  const [userFillerWords, setUserFillerWords] = useState<readonly string[]>([]);
  const [fillerInput, setFillerInput] = useState('');
  const [dictError, setDictError] = useState<string | null>(null);
  const [isSyncingDict, setIsSyncingDict] = useState(false);

  useEffect(() => {
    if (!isPro) {
      setUserFillerWords([]);
      setDictError(null);
      return undefined;
    }
    let cancelled = false;
    getFillerDictionary()
      .then((res) => {
        if (cancelled) return;
        const rawWords = Array.isArray(res) ? res : res?.words;
        setUserFillerWords(normalizeFillerWords(rawWords));
        setDictError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDictError(formatApiError(err, t));
      });
    return () => {
      cancelled = true;
    };
  }, [isPro, t]);

  const syncFillerWords = useCallback(
    async (nextWords: readonly string[], prevWords: readonly string[]) => {
      setUserFillerWords(nextWords);
      setDictError(null);
      setIsSyncingDict(true);
      try {
        await updateFillerDictionary([...nextWords]);
      } catch (err) {
        setUserFillerWords(prevWords);
        setDictError(formatApiError(err, t));
      } finally {
        setIsSyncingDict(false);
      }
    },
    [t]
  );

  const handleAddFillerWord = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const [normalized] = normalizeFillerWords([fillerInput]);
      setFillerInput('');
      if (!normalized || userFillerWords.includes(normalized)) {
        return;
      }
      await syncFillerWords([...userFillerWords, normalized], userFillerWords);
    },
    [fillerInput, syncFillerWords, userFillerWords]
  );

  const handleRemoveFillerWord = useCallback(
    async (wordToRemove: string) => {
      const nextWords = userFillerWords.filter((w) => w !== wordToRemove);
      await syncFillerWords(nextWords, userFillerWords);
    },
    [syncFillerWords, userFillerWords]
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 text-[#1F1E1C] dark:text-[#F4F5F7]">
      <section className="obsidian-glass dark:bg-[#0E0E10] dark:border-white/[0.07] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Tag className="h-4 w-4 text-[#C96A4B] dark:text-[#F46B52]/85" />
            <h1 className="text-base sm:text-lg font-semibold text-[#1F1E1C] dark:text-[#F3EFEA]">
              {t('practice.fillerDictTitle')}
            </h1>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#FEF3C7] dark:bg-[#F46B52]/10 border border-[#FCD34D] dark:border-[#F46B52]/30 text-[#B45309] dark:text-[#F46B52]">
              {t('nav.proBadge')}
            </span>
          </div>
          {isPro && (
            <span className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">
              {t('practice.fillerDictDesc')}
            </span>
          )}
        </div>

        {!isPro ? (
          <div
            data-testid="filler-dict-locked"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl obsidian-inset p-4"
          >
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#5C574F] dark:text-[#9CA3AF]">
              <Lock className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#F46B52]" />
              <span>{t('practice.fillerDictLockedDesc')}</span>
            </div>
            <button
              type="button"
              onClick={openSlotModal}
              className="crimson-glow-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t('practice.upgradePro')}
            </button>
          </div>
        ) : (
          <div data-testid="filler-dict-manager" className="space-y-3">
            <form onSubmit={handleAddFillerWord} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label={t('practice.fillerDictInputLabel')}
                value={fillerInput}
                onChange={(e) => setFillerInput(e.target.value)}
                placeholder={t('practice.fillerDictPlaceholder')}
                className="flex-1 min-h-[44px] rounded-xl obsidian-inset px-3.5 py-2 text-sm text-[#1F1E1C] dark:text-[#F3EFEA] placeholder-[#5C574F] dark:placeholder-[#6B7280] focus:outline-none focus:border-[#C96A4B] dark:focus:border-[#F46B52]"
              />
              <button
                type="submit"
                disabled={isSyncingDict}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#E8D6CE] dark:bg-[#F46B52]/15 border border-[#C96A4B]/45 dark:border-[#F46B52]/40 text-[#9A3412] dark:text-[#F46B52] hover:bg-[#DFC6BC] dark:hover:bg-[#F46B52]/25 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('practice.fillerDictAdd')}
              </button>
            </form>

            {dictError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] dark:bg-[#FF6363]/12 border border-[#FCA5A5] dark:border-[#FF6363]/50 px-3.5 py-2 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FF6363]" />
                <span>{dictError}</span>
              </div>
            )}

            {userFillerWords.length === 0 ? (
              <p className="text-xs text-[#5C574F] dark:text-[#9CA3AF]">
                {t('practice.fillerDictEmpty')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {userFillerWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 pl-3 pr-1 rounded-full text-xs font-medium bg-[#E5E1D8] dark:bg-[#121317] border border-[#CFC9BC] dark:border-white/[0.1] text-[#1F1E1C] dark:text-[#F4F5F7]"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveFillerWord(word)}
                      disabled={isSyncingDict}
                      aria-label={`${t('practice.fillerDictRemove')} ${word}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[#5C574F] dark:text-[#9CA3AF] hover:text-[#DC2626] dark:hover:text-[#FF6363] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
