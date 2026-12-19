import { useCallback, useEffect, useMemo, useState } from 'react';
import { copy } from './copy';
import { localizePortfolioData } from './localizePortfolioData';

const STORAGE_KEY = 'portfolio-language';
import { LanguageContext } from './languageContext';

/** @typedef {'en' | 'ar'} Language */

/** @returns {Language} the visitor's saved choice, defaulting to English */
function initialLanguage() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

/**
 * Owns the site language: persists the visitor's choice, keeps
 * <html lang/dir>, the document title and meta description in sync,
 * and exposes copy + localized content to the tree. Switching is a
 * state change only — nothing remounts, so the robot and animations
 * keep running across the toggle.
 */
export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(initialLanguage);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.title = copy[language].metaTitle;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', copy[language].metaDescription);
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage unavailable (private mode): language still applies for the visit.
    }
  }, [language]);

  const toggleLanguage = useCallback(() => {
    setLanguage((current) => (current === 'ar' ? 'en' : 'ar'));
  }, []);

  const value = useMemo(() => {
    const dictionary = copy[language];
    /**
     * Look up UI copy by key, interpolating {placeholders}.
     * Falls back to English, then to the key itself, so a missing
     * translation degrades visibly instead of crashing.
     * @param {string} key
     * @param {Record<string, string | number>} [vars]
     * @returns {string}
     */
    const t = (key, vars) => {
      const template = dictionary[key] ?? copy.en[key] ?? key;
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (match, name) =>
        vars[name] === undefined ? match : String(vars[name]));
    };
    return {
      language,
      isArabic: language === 'ar',
      toggleLanguage,
      t,
      data: localizePortfolioData(language),
    };
  }, [language, toggleLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
