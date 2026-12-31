import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from '../i18n/translations';

const STORAGE_KEY = 'miniload_lang';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const setLanguage = useCallback((code) => {
    if (!TRANSLATIONS[code]) return;
    setLanguageState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language === 'bho' ? 'hi' : language;
    }
  }, [language]);

  const t = useCallback(
    (key, fallback = '') => {
      const activeDict = TRANSLATIONS[language] || TRANSLATIONS.en;
      return activeDict[key] ?? TRANSLATIONS.en[key] ?? fallback ?? key;
    },
    [language]
  );

  const activeLanguage = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0],
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      activeLanguage,
      languages: SUPPORTED_LANGUAGES,
      setLanguage,
      t,
    }),
    [language, activeLanguage, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      activeLanguage: SUPPORTED_LANGUAGES[0],
      languages: SUPPORTED_LANGUAGES,
      setLanguage: () => {},
      t: (key, fallback = '') => TRANSLATIONS.en[key] ?? fallback ?? key,
    };
  }
  return ctx;
}
