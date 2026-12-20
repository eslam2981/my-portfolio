import { copy } from './copy.js';

export const SITE_URL = 'https://eslam-gamil-portfolio.vercel.app';

/** Single source of truth for per-locale document metadata. */
export const localeMeta = {
  en: {
    title: copy.en.metaTitle,
    description: copy.en.metaDescription,
    canonical: `${SITE_URL}/en`,
    ogLocale: 'en_US',
    ogLocaleAlternate: 'ar_EG',
    htmlAttrs: 'lang="en" dir="ltr"',
    fileName: 'en.html',
  },
  ar: {
    title: copy.ar.metaTitle,
    description: copy.ar.metaDescription,
    canonical: `${SITE_URL}/ar`,
    ogLocale: 'ar_EG',
    ogLocaleAlternate: 'en_US',
    htmlAttrs: 'lang="ar" dir="rtl"',
    fileName: 'ar.html',
  },
};
