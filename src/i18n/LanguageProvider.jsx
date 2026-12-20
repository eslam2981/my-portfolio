import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copy } from './copy';
import { localizePortfolioData } from './localizePortfolioData';
import { localeMeta } from './localeMeta';

const STORAGE_KEY = 'portfolio-language';
import { LanguageContext } from './languageContext';

/** @typedef {'en' | 'ar'} Language */

/** Shareable language paths: /ar opens Arabic, /en opens English. */
function pathLanguage() {
  const seg = window.location.pathname.split('/').filter(Boolean)[0];
  return seg === 'ar' || seg === 'en' ? seg : null;
}

/**
 * @returns {Language} the language in the URL when shared as /ar or /en,
 * otherwise the visitor's saved choice, defaulting to English
 */
function initialLanguage() {
  const fromPath = pathLanguage();
  if (fromPath) return fromPath;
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
    const isKnownRoute = ['/', '/ar', '/en'].includes(window.location.pathname);
    if (isKnownRoute) {
      const meta = localeMeta[language];
      const setMeta = (selector, value) => document.querySelector(selector)?.setAttribute('content', value);
      document.title = meta.title;
      setMeta('meta[name="description"]', meta.description);
      document.querySelector('link[rel="canonical"]')?.setAttribute('href', meta.canonical);
      setMeta('meta[property="og:url"]', meta.canonical);
      setMeta('meta[property="og:locale"]', meta.ogLocale);
      setMeta('meta[property="og:locale:alternate"]', meta.ogLocaleAlternate);
      setMeta('meta[property="og:title"]', meta.title);
      setMeta('meta[property="og:description"]', meta.description);
      setMeta('meta[name="twitter:title"]', meta.title);
      setMeta('meta[name="twitter:description"]', meta.description);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage unavailable (private mode): language still applies for the visit.
    }
    // Keep the URL shareable (/ar, /en) without a reload or history spam.
    const seg = window.location.pathname.split('/').filter(Boolean)[0];
    if (seg === 'ar' || seg === 'en' || language === 'ar') {
      const rest = window.location.pathname.replace(/^\/(ar|en)(?=\/|$)/, '');
      const next = `/${language}${rest === '/' ? '' : rest}${window.location.search}${window.location.hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(null, '', next);
      }
    }
  }, [language]);

  const switching = useRef(false);
  /**
   * Designed language switch: the page content (header, main, footer)
   * glides out toward the old reading direction, the language and
   * dir flip while it is faded, then it glides back in from the new
   * direction — so RTL/LTR reads as a turn, not a jump. Transform and
   * opacity only (no layout shift, no reload); the robot overlay is
   * outside the animated subtrees and never restarts. Reduced motion
   * switches instantly. Total ~0.5 s.
   */
  const toggleLanguage = useCallback(() => {
    if (switching.current) return;
    const next = language === 'ar' ? 'en' : 'ar';
    const root = document.documentElement;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLanguage(next);
      window.dispatchEvent(new CustomEvent('portfolio:language-switch', { detail: { phase: 'in', rtl: next === 'ar' } }));
      return;
    }
    switching.current = true;
    root.dataset.langAnim = next === 'ar' ? 'to-ar' : 'to-en';
    root.classList.add('lang-switch-out');
    // the robot overlay joins the transition: fade out with the content,
    // relocate to its side in the new direction, fade back in there
    window.dispatchEvent(new CustomEvent('portfolio:language-switch', { detail: { phase: 'out', rtl: next === 'ar' } }));
    window.setTimeout(() => {
      setLanguage(next);
      // let the flipped layout paint once while still faded, then enter
      requestAnimationFrame(() => requestAnimationFrame(() => {
        root.classList.remove('lang-switch-out');
        root.classList.add('lang-switch-in');
        window.dispatchEvent(new CustomEvent('portfolio:language-switch', { detail: { phase: 'in', rtl: next === 'ar' } }));
        window.setTimeout(() => {
          root.classList.remove('lang-switch-in');
          delete root.dataset.langAnim;
          switching.current = false;
        }, 360);
      }));
    }, 190);
  }, [language]);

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
