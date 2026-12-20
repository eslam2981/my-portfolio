import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/useLanguage';
import { ArrowLeft, Terminal } from 'lucide-react';

/** 404 fallback page */
export default function NotFound() {
  const { t, language } = useLanguage();

  useEffect(() => {
    const previousTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const previousDescription = description?.getAttribute('content');
    const canonical = document.querySelector('link[rel="canonical"]');
    const previousCanonical = canonical?.getAttribute('href');
    let robots = document.querySelector('meta[name="robots"]');
    const createdRobots = !robots;
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
    }
    const previousRobots = robots.getAttribute('content');
    document.title = `404 — ${t('notFoundTitle')} | Eslam Gamil`;
    description?.setAttribute('content', t('notFoundText'));
    canonical?.removeAttribute('href');
    robots.setAttribute('content', 'noindex, nofollow');
    return () => {
      document.title = previousTitle;
      if (description && previousDescription !== null) description.setAttribute('content', previousDescription);
      if (canonical && previousCanonical !== null) canonical.setAttribute('href', previousCanonical);
      if (createdRobots) robots.remove();
      else if (previousRobots !== null) robots.setAttribute('content', previousRobots);
    };
  }, [t]);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-[75vh] flex items-center justify-center px-4 py-24 text-center">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-surface-1 border border-line-strong shadow-card-lg">
        <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-accent-soft border border-accent-line-30 flex items-center justify-center text-accent">
          <Terminal className="w-6 h-6" aria-hidden="true" />
        </div>
        <span className="font-mono-code text-xs text-accent font-bold uppercase tracking-widest block mb-2">
          {t('notFoundKicker')}
        </span>
        <h1 className="font-display-title text-2xl sm:text-3xl font-extrabold text-primary mb-3">
          {t('notFoundTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-secondary mb-6 leading-relaxed">
          {t('notFoundText')}
        </p>
        <Link
          to={language === 'ar' ? '/ar' : '/en'}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent-fill text-on-accent font-bold text-xs font-mono-code hover:bg-accent-fill-hover transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true" />
          <span>{t('returnPortfolio')}</span>
        </Link>
      </div>
    </main>
  );
}
