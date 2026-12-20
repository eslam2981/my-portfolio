import { ExternalLink, BookOpen } from 'lucide-react';
import { GithubIcon } from '../Icons';
import ProjectShot from '../ProjectShot';
import { useLanguage } from '../../i18n/useLanguage';

/** Project 03 showcase card */
export default function LensStudioCard({ project, onOpenCaseStudy, image }) {
  const demoUrl = project.caseStudy.links.demo;
  const demoDomain = demoUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const { t } = useLanguage();
  return (
    <div className="reveal mb-12 rounded-3xl bg-[#10131A] border border-white/10 p-3.5 sm:p-8 flex flex-col xl:flex-row xl:items-center justify-between gap-6 text-start shadow-xl hover:border-white/20 transition-all">
      <div className="space-y-3 max-w-2xl min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-[#CEFF00] font-mono-code text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
            <span className="sm:hidden">{t('lensBadgeShort')}</span>
            <span className="hidden sm:inline">{t('lensBadge')}</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-green-500/10 text-green-400 text-[10px] font-mono-code flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse"></span>
            {t('liveVercel')}
          </span>
        </div>

        <h3 className="font-display-title text-xl sm:text-2xl font-bold text-white">
          {project.displayName}
        </h3>

        <p className="text-xs sm:text-sm text-[#9BA3B4] leading-relaxed">
          {t('lensDesc')}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          {project.displayTechnologies.map((tech) => (
            <span key={tech} className="px-2.5 py-1 rounded bg-[#0A0C10] text-[11px] font-mono-code text-[#9BA3B4] border border-white/[0.08]">
              {tech}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
        <a
          href={demoUrl}
          target="_blank"
          rel="noreferrer"
          className="px-5 py-3 rounded-xl bg-[#CEFF00] text-[#0A0C10] font-bold text-xs font-mono-code tracking-wider uppercase hover:bg-[#d8ff33] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('launchApp')}</span>
        </a>

        <button
          type="button"
          onClick={onOpenCaseStudy}
          className="px-4 py-3 rounded-xl bg-[#161A23] border border-white/10 text-xs font-mono-code text-white hover:border-[#CEFF00] hover:text-[#CEFF00] transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-[#CEFF00] shrink-0" aria-hidden="true" />
          <span>{t('caseStudy')}</span>
        </button>

        <a
          href={project.caseStudy.links.code}
          target="_blank"
          rel="noreferrer"
          className="px-4 py-3 rounded-xl bg-[#0A0C10] border border-white/10 text-xs font-mono-code text-[#9BA3B4] hover:text-white transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <GithubIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('github')}</span>
        </a>
      </div>
          {image && (
        <div className="xl:w-[380px] w-full shrink-0">
          <ProjectShot src={image} alt={t('lensAlt')} href={demoUrl} domain={demoDomain} />
        </div>
      )}
    </div>
  );
}
