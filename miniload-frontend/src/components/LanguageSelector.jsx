import React, { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ variant = 'compact' }) {
  const { language, activeLanguage, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (variant === 'grid') {
    return (
      <div className="space-y-3">
        <div>
          <h3 className="font-display font-bold text-sm text-brand-black flex items-center gap-2">
            <Globe className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" />
            <span>{t('lang_title')}</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">{t('lang_subtitle')}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {languages.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                  active
                    ? 'bg-brand-black text-white border-brand-black dark:bg-brand-yellow dark:text-[#15140F] dark:border-brand-yellow'
                    : 'bg-surface-alt/70 text-brand-black border-black/8 hover:border-brand-yellow dark:border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display font-bold text-sm truncate">
                    {lang.nativeName}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                </div>
                <p
                  className={`text-[11px] truncate mt-0.5 ${
                    active ? 'opacity-80' : 'text-muted'
                  }`}
                >
                  {lang.name} · {lang.region}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('nav_language')}
        title={t('lang_title')}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-black/10 bg-surface-alt hover:bg-black/8 dark:border-white/15 dark:hover:bg-white/12 text-brand-black text-xs font-semibold transition-colors whitespace-nowrap"
      >
        <Globe className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{activeLanguage.nativeName}</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang_title')}
          className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#1A1D26] border border-black/10 dark:border-white/15 shadow-xl p-2 z-[1400] max-h-80 overflow-y-auto"
        >
          <p className="px-2.5 pt-1 pb-2 text-[11px] font-display font-bold text-muted uppercase tracking-wider border-b border-black/6 dark:border-white/10 mb-1">
            {t('lang_title')}
          </p>
          {languages.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLanguage(lang.code);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors ${
                  active
                    ? 'bg-brand-yellow/25 text-brand-black font-bold'
                    : 'text-brand-black hover:bg-surface-alt'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold leading-snug truncate">
                    {lang.nativeName}
                  </p>
                  <p className="text-[11px] text-muted truncate">
                    {lang.name} · {lang.region}
                  </p>
                </div>
                {active && <Check className="w-4 h-4 shrink-0 text-brand-black" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
