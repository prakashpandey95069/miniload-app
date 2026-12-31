import React from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { useAppUpdate } from '../context/AppUpdateContext';
import { useLanguage } from '../context/LanguageContext';

export default function PWAUpdatePrompt() {
  const { showBanner, updating, applyUpdate, dismissBanner } = useAppUpdate();
  const { t } = useLanguage();

  if (!showBanner) return null;

  return (
    <div
      role="alertdialog"
      aria-live="polite"
      aria-label={t('update_title')}
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md z-[1350] bg-brand-black text-white rounded-2xl shadow-2xl border border-white/15 p-4 flex items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-brand-yellow/20 text-brand-yellow flex items-center justify-center shrink-0">
          {updating ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="font-display font-bold text-sm text-white leading-snug">
            {t('update_title')}
          </p>
          <p className="text-xs text-white/75 mt-0.5 leading-snug">
            {t('update_desc')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={applyUpdate}
          disabled={updating}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-yellow hover:brightness-95 active:scale-[0.98] disabled:opacity-70 text-[#15140F] font-display font-bold text-xs whitespace-nowrap transition-all"
        >
          {updating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>{t('update_updating')}</span>
            </>
          ) : (
            <span>{t('update_now')}</span>
          )}
        </button>

        {!updating && (
          <button
            type="button"
            onClick={dismissBanner}
            aria-label={t('update_later')}
            title={t('update_later')}
            className="w-9 h-9 rounded-xl text-white/60 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
