import { Terminal, Cpu, GraduationCap, Code2, ArrowRight } from 'lucide-react';
import { useIntroTimer, useEscapeKey } from '../hooks';
import { useLanguage } from '../i18n/useLanguage';

export default function IntroScreen({ isOpen, onComplete }) {
  const { t, data: portfolioData } = useLanguage();
  const { progress, stepIndex, isExiting, handleFinish } = useIntroTimer(isOpen, onComplete);

  // Close on Escape
  useEscapeKey(handleFinish, isOpen && !isExiting);

  const steps = [
    {
      title: t('step1Title'),
      detail: t('step1Detail'),
      icon: GraduationCap,
      code: "ACADEMIC_FOUNDATION"
    },
    {
      title: t('step2Title'),
      detail: t('step2Detail'),
      icon: Code2,
      code: "ALGORITHMIC_RIGOR"
    },
    {
      title: t('step3Title'),
      detail: t('step3Detail'),
      icon: Cpu,
      code: "MODERN_FRONTEND"
    }
  ];


  if (!isOpen) return null;

  const currentStep = steps[stepIndex] || steps[0];
  const StepIcon = currentStep.icon;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between p-4 sm:p-6 md:p-10 bg-surface-deep text-primary select-none overflow-y-auto transition-all duration-350 ease-[cubic-bezier(0.77,0,0.175,1)] ${
        isExiting
          ? '-translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={t('introAria')}
    >
      {/* Background glow */}
      <div className="absolute inset-0 bg-tech-grid opacity-25 pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-accent-faint blur-[160px] pointer-events-none rounded-full" />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between w-full max-w-6xl mx-auto gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface-2 border border-accent-line-40 flex items-center justify-center font-mono-code font-bold text-xs text-accent shadow-glow-md shrink-0">
            EG
          </div>
          <div className="flex flex-col">
            <span className="font-mono-code text-xs text-primary font-bold tracking-wider">
              EG // DEV
            </span>
            <span className="font-mono-code text-[9px] sm:text-[10px] text-muted">
              {t('creativeDeveloper')}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleFinish}
          className="group inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-full bg-surface-2/80 border border-line-strong hover:border-accent-line-50 text-[11px] sm:text-xs font-mono-code text-secondary hover:text-accent transition-all backdrop-blur-sm cursor-pointer shrink-0"
        >
          <span>{t('skipIntro')}</span>
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-black/40 text-[10px] text-muted group-hover:text-accent">
            ESC
          </span>
          <ArrowRight className="w-3.5 h-3.5 rtl:-scale-x-100 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform" aria-hidden="true" />
        </button>
      </div>

      {/* Hero content */}
      <div className="relative z-10 w-full max-w-2xl mx-auto text-center flex flex-col items-center gap-4 sm:gap-6 my-auto py-4 sm:py-8">
        
        {/* Terminal tag */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-1 border border-accent-line-30 text-[10px] sm:text-xs font-mono-code text-accent shadow-glow-soft max-w-full">
          <Terminal className="w-3.5 h-3.5 animate-pulse shrink-0" aria-hidden="true" />
          <span className="truncate"><span className="hidden xs:inline">{t('systemInit')}</span>{portfolioData.developer.name}</span>
        </div>

        {/* Name */}
        <div className="space-y-1 sm:space-y-2">
          <h1 className="font-display-title text-2xl xs:text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-primary">
            {portfolioData.developer.shortName}
          </h1>
          <p className="font-mono-code text-[11px] sm:text-sm text-secondary tracking-wide">
            {t('introRole')}
          </p>
        </div>

        {/* Credentials card */}
        <div className="w-full rounded-2xl bg-surface-1/90 border border-line-strong p-3 sm:p-6 backdrop-blur-md shadow-card-lg relative overflow-hidden transition-all duration-300">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-line text-xs font-mono-code gap-2">
            <span className="text-accent flex items-center gap-2 truncate">
              <span className="w-2 h-2 rounded-full bg-accent-fill animate-ping shrink-0" />
              <span className="truncate">LOG: {currentStep.code}</span>
            </span>
            <span className="text-muted hidden xs:inline shrink-0">{t('verified')}</span>
          </div>

          <div className="flex items-start gap-3 sm:gap-4 text-start">
            <div className="p-2.5 sm:p-3 rounded-xl bg-surface-2 border border-line-strong text-accent shrink-0">
              <StepIcon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-primary mb-1 truncate">
                {currentStep.title}
              </h2>
              <p className="text-xs sm:text-sm text-secondary font-mono-code leading-relaxed">
                {currentStep.detail}
              </p>
            </div>
          </div>
        </div>

        {/* Badges */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[9.5px] sm:text-[11px] font-mono-code">
          <span className="px-2 sm:px-2.5 py-1 rounded-md bg-surface-2 border border-line-strong text-primary">
            {t('introAlex')}
          </span>
          <span className="px-2 sm:px-2.5 py-1 rounded-md bg-surface-2 border border-line-strong text-primary">
            {t('introFaculty')}
          </span>
          <span className="px-2 sm:px-2.5 py-1 rounded-md bg-surface-2 border border-accent-line-20 text-accent">
            React 19 • TypeScript • Tailwind CSS
          </span>
        </div>

      </div>

      {/* Progress bar */}
      <div className="relative z-10 w-full max-w-4xl mx-auto space-y-3">
        <div className="flex items-center justify-between text-xs font-mono-code">
          <span className="text-muted flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-fill animate-pulse" />
            <span className="truncate">{t('initializing')}</span>
          </span>
          <span className="text-accent font-bold text-sm tracking-wider shrink-0">
            {progress.toString().padStart(2, '0')}%
          </span>
        </div>

        {/* Track */}
        <div className="w-full h-1.5 rounded-full bg-surface-2 overflow-hidden p-0.5 border border-line">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent-fill via-accent-fill-hover to-accent-fill transition-all duration-75 ease-out shadow-glow-sm"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono-code text-muted">
          <span>{portfolioData.developer.shortName} // 2026</span>
          <span className="hidden sm:inline">{t('pressEsc')}</span>
          <span className="sm:hidden">{t('tapSkip')}</span>
        </div>
      </div>
    </div>
  );
}
