import { BookOpen } from 'lucide-react';
import { GithubIcon } from '../Icons';
import ProjectShot from '../ProjectShot';
import { useLanguage } from '../../i18n/useLanguage';

/** Reusable project card for 2-column grid */
export default function CompactProjectCard({
  badgeShort,
  badgeFull,
  title,
  description,
  highlights = [],
  technologies = [],
  onOpenCaseStudy,
  githubUrl,
  demoUrl,
  image,
  demoDomain
}) {
  const { t } = useLanguage();
  return (
    <div className="reveal rounded-3xl bg-surface-1 border border-line-strong p-3.5 sm:p-8 shadow-card hover:border-line-bright transition-all">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {image && (
          <div className="lg:col-span-6 order-first lg:order-last">
            <ProjectShot src={image} alt={`${title} ${t('screenshot')}`} href={demoUrl} domain={demoDomain} />
          </div>
        )}
        <div className="lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded bg-accent-soft border border-accent-line-30 text-accent font-mono-code text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
            <span className="sm:hidden">{badgeShort}</span>
            <span className="hidden sm:inline">{badgeFull}</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-info-soft text-info text-[10px] font-mono-code border border-info-line shrink-0 whitespace-nowrap">
            {t('openSource')}
          </span>
        </div>

        <div>
          <h3 className="font-display-title text-lg sm:text-2xl font-bold text-primary mb-2">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-secondary leading-relaxed">
            {description}
          </p>
        </div>

        {highlights.length > 0 && (
          <div className="p-3 rounded-xl bg-surface-0 border border-line-soft text-xs font-mono-code text-secondary space-y-1">
            <div className="text-primary font-semibold">{t('highlights')}</div>
            {highlights.map((highlight, index) => (
              <div key={index} className="text-success">
                ✓ {highlight}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {technologies.map((tech) => (
            <span key={tech} className="px-2.5 py-1 rounded bg-surface-0 text-[11px] font-mono-code text-secondary border border-line">
              {tech}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-4 border-t border-line">
        <button
          type="button"
          onClick={onOpenCaseStudy}
          className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-2 border border-line-strong text-primary font-semibold text-xs font-mono-code hover:border-accent-line hover:text-accent transition-colors whitespace-nowrap cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <span>{t('caseStudy')}</span>
        </button>

        {demoUrl && (
          <a href={demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-accent-fill text-on-accent font-bold text-xs font-mono-code whitespace-nowrap col-span-2 sm:col-span-1">{t('liveDemo')}</a>
        )}
        <a
          href={githubUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-0 border border-line-strong text-xs font-mono-code text-secondary hover:text-primary transition-colors whitespace-nowrap"
        >
          <GithubIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('githubRepo')}</span>
        </a>
        </div>
      </div>
      </div>
    </div>
  );
}
