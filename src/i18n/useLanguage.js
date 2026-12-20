import { useContext } from 'react';
import { LanguageContext } from './languageContext';

/**
 * Access the current language, copy lookup and localized content.
 * @returns {{ language: 'en' | 'ar', isArabic: boolean, toggleLanguage: () => void,
 *   t: (key: string, vars?: Record<string, string | number>) => string,
 *   data: typeof import('../data/portfolioData').portfolioData }}
 */
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return context;
}
