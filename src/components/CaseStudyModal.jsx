import { useState, useEffect, useCallback, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, Cpu, ShieldCheck } from 'lucide-react';
import { GithubIcon } from './Icons';
import { useEscapeKey, useDialogFocus } from '../hooks';
import { useLanguage } from '../i18n/useLanguage';

export default function CaseStudyModal({ project, isOpen, onClose }) {
  const { t } = useLanguage();
  const [tabState, setTabState] = useState({ key: null, tab: 'overview' });
  const tabKey = isOpen ? project?.id : null;
  const activeTab = tabState.key === tabKey ? tabState.tab : 'overview';
  const setActiveTab = (tab) => setTabState({ key: tabKey, tab });
  const [isClosing, setIsClosing] = useState(false);
  const closeTimer = useRef(null);

  // Animate out before closing
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimer.current = setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 220);
  }, [isClosing, onClose]);

  // Close on Escape
  useEscapeKey(handleClose, isOpen && !isClosing);

  // Focus trap + inert background + focus return to the trigger
  const dialogRef = useDialogFocus(isOpen);

  // Scroll locking is owned solely by useDialogFocus.
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // Closed state check
  if (!isOpen && !isClosing) return null;
  if (!project) return null;

  const { caseStudy } = project;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-hidden transition-all duration-200 ease-out ${
        isClosing
          ? 'opacity-0 backdrop-blur-none bg-surface-0/0 pointer-events-none'
          : 'opacity-100 backdrop-blur-sm bg-surface-0/90'
      }`}
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-study-title"
    >
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={handleClose} aria-hidden="true" />

      {/* Dialog card */}
      <div
        className={`case-modal-card relative w-full min-w-0 max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl bg-surface-1 border border-line-bright shadow-card-lg z-10 overflow-hidden text-start transition-all duration-200 ${
          isClosing
            ? 'opacity-0 scale-95 translate-y-3 ease-in'
            : 'opacity-100 scale-100 translate-y-0 ease-out animate-scale-in'
        }`}
      >
        
        {/* Header */}
        <div className="case-modal-head p-3 sm:p-6 border-b border-line-strong flex items-start justify-between gap-3 sm:gap-4 bg-surface-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 font-mono-code text-[11px] sm:text-xs text-accent">
              <span>{t('modalProject')} {project.index} //</span>
              <span className="uppercase text-secondary">{project.category}</span>
            </div>
            <h2 id="case-study-title" className="font-display-title text-base xs:text-xl sm:text-3xl font-bold text-primary break-words">
              {project.name} — {t('technicalCase')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary mt-1 break-words">
              {project.tagline}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 sm:p-2 rounded-lg bg-surface-0 border border-line-strong text-secondary hover:text-primary hover:border-accent-line-50 transition-colors shrink-0"
            aria-label={t('closeCase')}
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label={t('technicalCase')}
          className="case-modal-tabs px-2 sm:px-6 py-2 border-b border-line bg-surface-0 flex items-center gap-1 sm:gap-2 overflow-hidden"
          onKeyDown={(e) => {
            const ids = ['overview', 'architecture', 'challenges', 'status'];
            const current = ids.indexOf(activeTab);
            const rtl = document.documentElement.dir === 'rtl';
            let next = null;
            if (e.key === 'ArrowRight') next = (current + (rtl ? -1 : 1) + ids.length) % ids.length;
            else if (e.key === 'ArrowLeft') next = (current + (rtl ? 1 : -1) + ids.length) % ids.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = ids.length - 1;
            if (next !== null) {
              e.preventDefault();
              setActiveTab(ids[next]);
              document.getElementById(`case-tab-${ids[next]}`)?.focus();
            }
          }}
        >
          {[
            { id: 'overview', label: t('tabOverview') },
            { id: 'architecture', label: t('tabArchitecture') },
            { id: 'challenges', label: t('tabChallenges') },
            { id: 'status', label: t('tabStatus') }
          ].map((tab) => (
            <button
              key={tab.id}
              id={`case-tab-${tab.id}`}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`case-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-1.5 sm:px-3 py-1.5 rounded-md text-[10px] sm:text-xs font-mono-code transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-surface-3 text-accent font-semibold border border-line-strong'
                  : 'text-secondary hover:text-primary hover:bg-overlay-soft'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="case-modal-body p-3 sm:p-6 overflow-hidden min-h-0 space-y-4 sm:space-y-6 flex-1 text-xs sm:text-sm text-primary">
          
          {/* Tab: Overview */}
          {activeTab === 'overview' && (
            <div key="overview" role="tabpanel" id="case-panel-overview" aria-labelledby="case-tab-overview" tabIndex={0} className="space-y-3.5 sm:space-y-6 animate-smooth-in">
              <div>
                <h3 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-2">
                  {t('executiveSummary')}
                </h3>
                <p className="text-secondary leading-relaxed">
                  {caseStudy.summary}
                </p>
              </div>

              <div className="p-3 sm:p-4 rounded-xl bg-surface-0 border border-line-strong space-y-1.5 sm:space-y-2">
                <h3 className="font-mono-code text-xs uppercase tracking-wider text-primary flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-accent" aria-hidden="true" />
                  {t('problemMotivation')}
                </h3>
                <p className="text-sm text-secondary leading-relaxed">
                  {caseStudy.problem}
                </p>
              </div>

              <div>
                <h3 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-2">
                  {t('roleResponsibility')}
                </h3>
                <p className="text-secondary leading-relaxed">
                  {caseStudy.role}
                </p>
              </div>

              {/* Metrics */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-1 sm:pt-2">
                {caseStudy.metrics?.map((m, idx) => (
                  <div key={idx} className="p-2 sm:p-3 rounded-lg bg-surface-2 border border-line min-w-0">
                    <span className="text-[11px] font-mono-code text-muted block">{m.label}</span>
                    <span className="text-primary font-bold text-sm block mt-0.5">{m.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab: Architecture */}
          {activeTab === 'architecture' && (
            <div key="architecture" role="tabpanel" id="case-panel-architecture" aria-labelledby="case-tab-architecture" tabIndex={0} className="space-y-3.5 sm:space-y-6 animate-smooth-in">
              <div>
                <h3 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-3">
                  {t('techChoices')}
                </h3>
                <div className="case-modal-tech space-y-3">
                  {caseStudy.techDecisions?.map((item, idx) => (
                    <div key={idx} className="p-3 sm:p-4 rounded-xl bg-surface-0 border border-line-strong space-y-1">
                      <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                        <Cpu className="w-4 h-4 text-accent" aria-hidden="true" />
                        <span>{item.tech}</span>
                      </div>
                      <p className="text-xs text-secondary leading-relaxed">
                        {item.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-2">
                  {t('featureHighlights')}
                </h3>
                <ul className="case-modal-highlights space-y-2">
                  {project.highlights?.map((h, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs text-secondary">
                      <CheckCircle2 className="w-4 h-4 text-status-ok shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Tab: Challenges */}
          {activeTab === 'challenges' && (
            <div key="challenges" role="tabpanel" id="case-panel-challenges" aria-labelledby="case-tab-challenges" tabIndex={0} className="space-y-4 animate-smooth-in">
              <h3 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-2">
                {t('roadblocks')}
              </h3>
              {caseStudy.challenges?.map((item, idx) => (
                <div key={idx} className="p-3 sm:p-4 rounded-xl bg-surface-0 border border-line-strong space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <span className="w-5 h-5 rounded-full bg-danger-soft border border-danger-line text-danger font-mono-code text-xs flex items-center justify-center">!</span>
                    <span>{t('challenge')} {item.challenge}</span>
                  </div>
                  <div className="ps-7">
                    <p className="text-xs text-secondary leading-relaxed">
                      <strong className="text-accent font-medium">{t('engineeredSolution')}</strong>
                      {item.solution}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tab: Status */}
          {activeTab === 'status' && (
            <div key="status" role="tabpanel" id="case-panel-status" aria-labelledby="case-tab-status" tabIndex={0} className="space-y-3.5 sm:space-y-6 animate-smooth-in">
              <div className="p-3 sm:p-4 rounded-xl bg-surface-2 border border-line-strong flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-status-ok shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h4 className="text-sm font-bold text-primary mb-1">
                    {t('verification')}
                  </h4>
                  <p className="text-xs text-secondary leading-relaxed">
                    {t('verificationText')}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-mono-code text-xs uppercase tracking-wider text-accent mb-2">
                  {t('codeAccess')}
                </h4>
                <div className="flex flex-wrap gap-3">
                  {caseStudy.links.demo && (
                    <a
                      href={caseStudy.links.demo}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-fill text-on-accent text-xs font-mono-code font-bold hover:bg-accent-fill-hover transition-colors"
                    >
                      <span>{t('openDemo')}</span>
                    </a>
                  )}

                  {caseStudy.links.code && (
                  <a
                    href={caseStudy.links.code}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-0 border border-line-strong text-xs font-mono-code text-primary hover:border-accent-line hover:text-accent transition-colors"
                  >
                    <GithubIcon className="w-4 h-4 text-accent" aria-hidden="true" />
                    <span>{t('viewRepo')}</span>
                  </a>
                  )}
                </div>
                <span className="block mt-2 text-[11px] font-mono-code text-status-ok">
                  {t('sourceGithub')}
                </span>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="case-modal-foot p-2.5 sm:p-4 border-t border-line-strong bg-surface-2 flex flex-row items-center justify-between gap-3 text-xs font-mono-code text-secondary">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-status-dot shrink-0"></span>
            <span className="truncate">{project.status}</span>
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 rounded-md bg-surface-0 border border-line-strong text-primary hover:text-accent hover:border-accent-line-40 transition-colors text-center cursor-pointer"
          >
            {t('closeWindow')}
          </button>
        </div>

      </div>
    </div>
  );
}
