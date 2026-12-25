import { Suspense, lazy, useState } from 'react';
import { ExternalLink, BookOpen, Check } from 'lucide-react';
import { GithubIcon } from './Icons';
import { useLanguage } from '../i18n/useLanguage';
// The case-study modal only matters after a click; keep it out of the entry chunk.
const CaseStudyModal = lazy(() => import('./CaseStudyModal'));
const WorkScene = lazy(() => import('./WorkScene'));
import ProjectShot from './ProjectShot';
import freshCartShot from '../assets/1-freshcart-new.png?format=webp&quality=82';
import spheraShot from '../assets/2-sphera.png?format=webp&quality=82';
import babyZoneShot from '../assets/3-babyzone.png?format=webp&quality=82';
import nutriPlanShot from '../assets/4-nutriplan.png?format=webp&quality=82';
import lensStudioShot from '../assets/5-lensstudio.png?format=webp&quality=82';
import { 
  SpheraSimulator, 
  BabyZoneChecklist, 
  CompactProjectCard,
  LensStudioCard
} from './projects/index';

export default function Projects() {
  const { t, data: portfolioData } = useLanguage();
  const [selectedCaseStudyId, setSelectedCaseStudyId] = useState(null);
  const [activeProject, setActiveProject] = useState(0);

  const byId = (id) => portfolioData.projects.find(p => p.id === id);
  const spheraProject = byId("sphera-social");
  const freshCartProject = byId("freshcart");
  const babyZoneProject = byId("baby-zone-store");
  const nutriPlanProject = byId("nutriplan");
  const lensStudioProject = byId("lens-studio");
  const selectedCaseStudy = selectedCaseStudyId ? byId(selectedCaseStudyId) : null;
  const domainOf = (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

  return (
    <section id="work" className="py-16 sm:py-28 relative bg-surface-0 border-t border-line" aria-label={t('workAria')}>
      
      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
        
        {/* Section Header */}
        <div className="reveal flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-4 sm:gap-6 text-start">
          <div className="max-w-2xl xl:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] sm:text-xs text-accent mb-2 uppercase tracking-widest">
              <span>{t('selectedWork')}</span>
              <span className="text-muted">—</span>
              <span className="text-secondary">{t('selectedProjects')}</span>
            </div>
            <h2 className="font-display-title text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary tracking-tight mb-3">
              {t('realCode')}
            </h2>
            <p className="text-xs sm:text-sm md:text-base text-secondary font-normal leading-relaxed">
              {t('workIntro')}
            </p>
          </div>

          <div className="flex items-center gap-2 lg:self-end shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-line-strong text-xs font-mono-code text-status-ok">
              <span className="w-2 h-2 rounded-full bg-status-dot animate-pulse"></span>
              <span>{t('fiveProjects')}</span>
            </div>
          </div>
        </div>

      </div>

      {/* Work 3D scene — full-bleed pinned scroll sequence, no box/frame:
          camera enters, laptops present one by one, camera settles out.
          It lives OUTSIDE the content container so nothing confines it. */}
      <Suspense fallback={<div className="w-full bg-[#0A0C10]" style={{ height: '340svh' }} />}>
        <WorkScene
          projects={[spheraProject, freshCartProject, babyZoneProject, nutriPlanProject, lensStudioProject]}
          active={activeProject}
          onSelect={setActiveProject}
          onOpenCaseStudy={setSelectedCaseStudyId}
          caseStudyLabel={t('caseStudy')}
        />
      </Suspense>

      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 pt-14 sm:pt-20">

        {/* Project 01: Sphera Social */}
        <div className="reveal mb-14 sm:mb-20 rounded-3xl bg-surface-1 border border-line-strong p-3.5 sm:p-8 lg:p-10 shadow-card-lg relative overflow-hidden text-start">
          
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            
            {/* Project info */}
            <div className="lg:col-span-6 flex flex-col gap-4 sm:gap-5">
              
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-accent-soft border border-accent-line-30 text-accent font-mono-code text-[10px] sm:text-[11px] font-bold uppercase whitespace-nowrap">
                  <span className="sm:hidden">{t('flagshipShort')}</span>
                  <span className="hidden sm:inline">{t('flagship')}</span>
                </span>
                <span className="px-2.5 py-1 rounded bg-success-soft border border-success-line text-success font-mono-code text-[10px] sm:text-[11px] flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-success-dot animate-pulse"></span>
                  {t('liveVercel')}
                </span>
                <span className="px-2.5 py-1 rounded bg-overlay-soft border border-line-strong text-secondary font-mono-code text-[10px] sm:text-[11px] shrink-0 whitespace-nowrap">
                  {t('project01')}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <h3 className="font-display-title text-xl xs:text-2xl sm:text-4xl font-extrabold text-primary tracking-tight">
                  {spheraProject.displayName}
                </h3>
              </div>

              <p className="text-xs sm:text-base text-secondary leading-relaxed">
                {t('spheraDesc')}
              </p>

              {/* Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono-code text-secondary">
                <div className="p-2.5 rounded-lg bg-surface-0 border border-line-soft flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span className="break-words">{t('spheraH1')}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-0 border border-line-soft flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span className="break-words">{t('spheraH2')}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-0 border border-line-soft flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span className="break-words">{t('spheraH3')}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-surface-0 border border-line-soft flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span className="break-words">{t('spheraH4')}</span>
                </div>
              </div>

              {/* Tech stack */}
              <div className="flex flex-wrap gap-2 pt-1">
                {spheraProject.displayTechnologies.map(tech => (
                  <span key={tech} className="px-2.5 py-1 rounded bg-surface-0 text-xs font-mono-code text-primary border border-line-strong">
                    {tech}
                  </span>
                ))}
              </div>

              {/* Action buttons */}
              <div className="flex flex-col gap-3 pt-4 border-t border-line mt-2">
                <a
                  href={spheraProject.caseStudy.links.demo}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-accent-fill text-on-accent font-bold text-xs tracking-wider uppercase transition-all hover:bg-accent-fill-hover hover:shadow-glow whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('launchApp')}</span>
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCaseStudyId(spheraProject.id)}
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-2 border border-line-strong text-xs font-mono-code text-primary hover:border-accent-line hover:text-accent transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    <span>{t('caseStudy')}</span>
                  </button>

                  <a
                    href={spheraProject.caseStudy.links.code}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-0 border border-line-strong text-xs font-mono-code text-secondary hover:text-primary hover:border-line-bright transition-colors whitespace-nowrap"
                  >
                    <GithubIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t('githubRepo')}</span>
                  </a>
                </div>
              </div>

            </div>

            {/* Live simulator */}
            <div className="lg:col-span-6 w-full min-w-0 space-y-4">
              <ProjectShot src={spheraShot} alt={t('spheraAlt')} href={spheraProject.caseStudy.links.demo} domain={domainOf(spheraProject.caseStudy.links.demo)} />
              <SpheraSimulator project={spheraProject} />
            </div>

          </div>

        </div>

        {/* FreshCart */}
        <div className="reveal mb-14 sm:mb-20 rounded-3xl bg-surface-1 border border-line-strong p-3.5 sm:p-8 lg:p-10 shadow-card-lg relative overflow-hidden text-start">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col gap-4 sm:gap-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-accent-soft border border-accent-line-30 text-accent font-mono-code text-[10px] sm:text-[11px] font-bold uppercase whitespace-nowrap">{t('project02')}</span>
                <span className="px-2.5 py-1 rounded bg-success-soft border border-success-line text-success font-mono-code text-[10px] sm:text-[11px] flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-success-dot animate-pulse"></span>
                  {t('liveVercel')}
                </span>
              </div>
              <h3 className="font-display-title text-xl xs:text-2xl sm:text-4xl font-extrabold text-primary tracking-tight">{freshCartProject.displayName}</h3>
              <p className="text-xs sm:text-base text-secondary leading-relaxed">{freshCartProject.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono-code text-secondary">
                {freshCartProject.highlights.map(h => (
                  <div key={h} className="p-2.5 rounded-lg bg-surface-0 border border-line-soft flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                    <span className="break-words">{h}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {freshCartProject.technologies.map(tech => (
                  <span key={tech} className="px-2.5 py-1 rounded bg-surface-0 text-xs font-mono-code text-primary border border-line-strong">{tech}</span>
                ))}
              </div>
              <div className="flex flex-col gap-3 pt-4 border-t border-line mt-2">
                <a href={freshCartProject.caseStudy.links.demo} target="_blank" rel="noreferrer" className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-accent-fill text-on-accent font-bold text-xs tracking-wider uppercase transition-all hover:bg-accent-fill-hover whitespace-nowrap">
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('launchApp')}</span>
                </a>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" onClick={() => setSelectedCaseStudyId(freshCartProject.id)} className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-2 border border-line-strong text-xs font-mono-code text-primary hover:border-accent-line hover:text-accent transition-colors cursor-pointer whitespace-nowrap">
                    <BookOpen className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    <span>{t('caseStudy')}</span>
                  </button>
                  <a href={freshCartProject.caseStudy.links.code} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-0 border border-line-strong text-xs font-mono-code text-secondary hover:text-primary hover:border-line-bright transition-colors whitespace-nowrap">
                    <GithubIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t('githubRepo')}</span>
                  </a>
                </div>
              </div>
            </div>
            <div className="lg:col-span-6 w-full min-w-0">
              <ProjectShot src={freshCartShot} alt={t('freshAlt')} href={freshCartProject.caseStudy.links.demo} domain={domainOf(freshCartProject.caseStudy.links.demo)} />
            </div>
          </div>
        </div>

        {/* Project 03: Baby Zone Store */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch mb-20 text-start">
          
          {/* Interactive checklist */}
          <BabyZoneChecklist image={babyZoneShot} project={babyZoneProject} />

          {/* Project details */}
          <div className="lg:col-span-6 rounded-3xl bg-surface-1 border border-line-strong p-3.5 sm:p-8 flex flex-col justify-between shadow-card">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-accent-soft border border-accent-line-30 text-accent font-mono-code text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                  <span className="sm:hidden">{t('babyBadgeShort')}</span>
                  <span className="hidden sm:inline">{t('babyBadge')}</span>
                </span>
                <span className="px-2.5 py-1 rounded bg-success-soft border border-success-line text-success font-mono-code text-[10px] sm:text-[11px] flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-success-dot animate-pulse"></span>
                  {t('liveVercel')}
                </span>
              </div>

              <h3 className="font-display-title text-xl sm:text-3xl font-extrabold text-primary">
                {babyZoneProject.displayName}
              </h3>

              <p className="text-xs sm:text-sm text-secondary leading-relaxed">
                {t('babyDesc')}
              </p>

              <div className="space-y-2 pt-2">
                <div className="p-3 rounded-xl bg-surface-0 border border-line-soft text-xs font-mono-code text-secondary">
                  <strong className="text-primary block mb-0.5">{t('checklistTitle')}</strong>
                  {t('checklistDesc')}
                </div>
                <div className="p-3 rounded-xl bg-surface-0 border border-line-soft text-xs font-mono-code text-secondary">
                  <strong className="text-primary block mb-0.5">{t('trackingTitle')}</strong>
                  {t('trackingDesc')}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {babyZoneProject.displayTechnologies.map(tech => (
                  <span key={tech} className="px-2.5 py-1 rounded bg-surface-2 text-xs font-mono-code text-primary border border-line-strong">
                    {tech}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-6 border-t border-line mt-6">
              <a
                href={babyZoneProject.caseStudy.links.demo}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent-fill text-on-accent font-bold text-xs font-mono-code hover:bg-accent-fill-hover transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('visitStore')}</span>
              </a>

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedCaseStudyId(babyZoneProject.id)}
                  className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-surface-2 border border-line-strong text-primary font-semibold text-xs font-mono-code hover:border-accent-line hover:text-accent transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <span>{t('caseStudy')}</span>
                </button>

                
              </div>
            </div>
          </div>

        </div>

        {/* Project 04: NutriPlan */}
        <div className="grid grid-cols-1 gap-8 text-start">
          <CompactProjectCard
            badgeShort={t('nutriBadgeShort')}
            badgeFull={t('nutriBadge')}
            title={t('nutriTitle')}
            description={t('nutriDesc')}
            highlights={[t('nutriH1'), t('nutriH2')]}
            technologies={nutriPlanProject.technologies}
            image={nutriPlanShot}
            demoDomain={domainOf(nutriPlanProject.caseStudy.links.demo)}
            onOpenCaseStudy={() => setSelectedCaseStudyId(nutriPlanProject.id)}
            githubUrl={nutriPlanProject.caseStudy.links.code}
            demoUrl={nutriPlanProject.caseStudy.links.demo}
          />
        </div>

        {/* Project 05: Lens Studio */}
        <div className="mt-8">
          <LensStudioCard project={lensStudioProject} image={lensStudioShot} onOpenCaseStudy={() => setSelectedCaseStudyId(lensStudioProject.id)} />
        </div>

      </div>

      {/* Case study modal */}
      <Suspense fallback={null}>
        <CaseStudyModal
          isOpen={!!selectedCaseStudy}
          project={selectedCaseStudy}
          onClose={() => setSelectedCaseStudyId(null)}
        />
      </Suspense>

    </section>
  );
}
