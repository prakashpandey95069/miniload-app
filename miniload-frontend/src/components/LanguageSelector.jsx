import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Globe, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ variant = 'compact' }) {
  const { language, activeLanguage, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (wrapperRef.current && wrapperRef.current.contains(event.target)) return;
      if (sheetRef.current && sheetRef.current.contains(event.target)) return;
      setOpen(false);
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
                className={`text-left px-3 py-2.5 rounded-xl border transition-colors min-h-[48px] ${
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

  const mobileSheet =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div className="sm:hidden">
            {/* Backdrop above Navbar & MobileBottomNav */}
            <div
              className="fixed inset-0 z-[1590] bg-black/50 backdrop-blur-[1px]"
              aria-hidden="true"
              onClick={() => setOpen(false)}
            />

            {/* Full-width native bottom sheet — escapes Navbar stacking context */}
            <div
              ref={sheetRef}
              role="listbox"
              aria-label={t('lang_title')}
              className="fixed bottom-0 inset-x-0 z-[1600] rounded-t-3xl bg-white dark:bg-[#1A1D26] border-t border-black/10 dark:border-white/15 shadow-2xl px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto"
            >
              <div
                className="w-10 h-1.5 rounded-full bg-black/15 dark:bg-white/20 mx-auto mb-3"
                aria-hidden="true"
              />

              <div className="flex items-center justify-between gap-2 px-1 pt-0.5 pb-3 border-b border-black/8 dark:border-white/10 mb-3">
                <p className="text-base font-display font-bold text-brand-black">
                  {t('lang_title')}
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('rl_close_btn')}
                  className="w-9 h-9 -mr-1 rounded-xl flex items-center justify-center text-muted hover:text-brand-black hover:bg-surface-alt transition-colors"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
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
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl text-left transition-colors min-h-[54px] border ${
                        active
                          ? 'bg-brand-yellow/25 text-brand-black font-bold border-brand-yellow'
                          : 'bg-surface-alt/70 text-brand-black hover:bg-surface-alt border-black/8 dark:border-white/10'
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
                      {active && (
                        <Check
                          className="w-4 h-4 shrink-0 text-brand-black"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('nav_language')}
        title={t('lang_title')}
        className="inline-flex items-center justify-center gap-1.5 h-9 min-w-[36px] sm:min-w-[40px] px-2 sm:px-3 rounded-xl border border-black/10 bg-surface-alt hover:bg-black/8 dark:border-white/15 dark:hover:bg-white/12 text-brand-black text-xs font-semibold transition-colors whitespace-nowrap"
      >
        <Globe className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{activeLanguage.nativeName}</span>
      </button>

      {/* Desktop anchored dropdown */}
      {open && (
        <div
          role="listbox"
          aria-label={t('lang_title')}
          className="hidden sm:block absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-[#1A1D26] border border-black/10 dark:border-white/15 shadow-xl p-2 z-[1400] max-h-80 overflow-y-auto"
        >
          <p className="px-2.5 pt-1 pb-2 text-[11px] font-display font-bold text-muted uppercase tracking-wider border-b border-black/6 dark:border-white/10 mb-1">
            {t('lang_title')}
          </p>
          <div className="space-y-0.5">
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
                  {active && (
                    <Check
                      className="w-4 h-4 shrink-0 text-brand-black"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mobileSheet}
    </div>
  );
}
