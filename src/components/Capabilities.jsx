import { useState } from 'react';
import { Code, Layout, Wrench, Compass, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import ScrollScrubText from './ScrollScrubText';

export default function Capabilities() {
  const { t, data: portfolioData } = useLanguage();
  // Filter by index so the selection survives a language switch.
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const categories = portfolioData.capabilities;
  const categoryIcons = [Compass, Code, Layout, Wrench];
  const filteredCategories = selectedIndex === -1 ? categories : [categories[selectedIndex]];
  const levelLabel = (level) => ({
    Strong: t('levelStrong'),
    'Diploma Verified': t('levelDiploma'),
    'Certified Tracks': t('levelCertified'),
  })[level] ?? level;

  return (
    <section id="capabilities" className="py-16 sm:py-28 relative bg-surface-0 border-t border-line" aria-label={t('capAria')}>
      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
        
        {/* Header */}
        <div className="reveal flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-4 sm:gap-6 text-start">
          <div className="max-w-2xl xl:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] sm:text-xs text-accent mb-2 uppercase tracking-widest">
              <span>{t('capKicker')}</span>
              <span className="text-muted">—</span>
              <span className="text-secondary">{t('capSub')}</span>
            </div>
            <h2 className="font-display-title text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-extrabold text-primary tracking-tight mb-3">
              {t('capTitle')}
            </h2>
            <ScrollScrubText text={t('capIntro')} className="text-xs sm:text-sm md:text-base text-secondary font-normal leading-relaxed" />
          </div>

          <div className="flex items-center gap-2 lg:self-end shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-line-strong text-xs font-mono-code text-accent">
              <span>{t('skills')}</span>
            </div>
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 sm:mb-10 text-start">
          <button
            type="button"
            onClick={() => setSelectedIndex(-1)}
            aria-pressed={selectedIndex === -1}
            className={`px-3 py-1.5 rounded-full text-xs font-mono-code transition-all whitespace-nowrap ${
              selectedIndex === -1
                ? 'bg-accent-fill text-on-accent font-bold shadow-glow-md'
                : 'bg-surface-2 text-secondary hover:text-primary border border-line'
            }`}
          >
            {t('allCapabilities')} ({categories.reduce((acc, c) => acc + c.skills.length, 0)})
          </button>

          {categories.map((cat, catIndex) => (
            <button
              key={cat.category}
              type="button"
              onClick={() => setSelectedIndex(catIndex)}
              aria-pressed={selectedIndex === catIndex}
              className={`px-3 py-1.5 rounded-full text-xs font-mono-code transition-all whitespace-nowrap ${
                selectedIndex === catIndex
                  ? 'bg-accent-fill text-on-accent font-bold shadow-glow-md'
                  : 'bg-surface-2 text-secondary hover:text-primary border border-line'
              }`}
            >
              {cat.category}
            </button>
          ))}
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 text-start">
          {filteredCategories.map((group) => {
            const CategoryIcon = categoryIcons[categories.indexOf(group)] ?? Code;
            return (
            <div
              key={group.category}
              className="reveal p-3.5 sm:p-8 rounded-2xl bg-surface-1 border border-line-strong hover:border-line-bright shadow-card flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 rounded-lg bg-surface-2 border border-line-strong shrink-0">
                    <CategoryIcon className="w-4 h-4 text-accent" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display-title text-base sm:text-xl font-bold text-primary">
                      {group.category}
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-secondary mb-5 sm:mb-6 leading-relaxed">
                  {group.summary}
                </p>

                {/* Skills list */}
                <div className="space-y-2.5">
                  {group.skills.map((skill) => {
                    const isCore = skill.level === 'Strong';
                    const isDiploma = skill.level === 'Diploma Verified';

                    return (
                      <div
                        key={skill.name}
                        className="p-2.5 sm:p-3 rounded-xl bg-surface-0 border border-line-soft hover:border-line-bright transition-colors flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <CheckCircle2 className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                              isCore ? 'text-accent' : isDiploma ? 'text-info' : 'text-violet'
                            }`} aria-hidden="true" />
                            <span className="text-[11px] sm:text-xs font-bold text-primary font-mono-code break-words">
                              {skill.name}
                            </span>
                          </div>

                          <span className={`text-[9px] sm:text-[10px] font-mono-code px-1.5 sm:px-2 py-0.5 rounded uppercase font-semibold shrink-0 whitespace-nowrap tracking-wider ${
                            isCore
                              ? 'bg-accent-soft text-accent border border-accent-line-30'
                              : isDiploma
                              ? 'bg-info-soft text-info border border-info-line-strong'
                              : 'bg-violet-soft text-violet border border-violet-line'
                          }`}>
                            <span className="sm:hidden">{isCore ? t('core') : isDiploma ? t('diploma') : t('track')}</span>
                            <span className="hidden sm:inline">{levelLabel(skill.level)}</span>
                          </span>
                        </div>

                        <div className="flex flex-col xs:flex-row xs:items-center gap-1 xs:gap-2 ps-5 sm:ps-6 text-[10px] sm:text-[11px] font-mono-code">
                          <span className="text-muted shrink-0 text-[10px]">
                            {t('evidence')}
                          </span>
                          <span className="text-secondary bg-overlay-soft px-2 py-0.5 rounded break-words leading-relaxed text-[10px] sm:text-[11px]">
                            {skill.evidence}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Category footer */}
              <div className="mt-5 pt-3.5 border-t border-line-soft flex flex-col xs:flex-row items-start xs:items-center justify-between gap-1 text-[10px] sm:text-[11px] font-mono-code text-muted">
                <span className="break-words">{t('trainingTracks')}</span>
                <span className="text-accent shrink-0 font-semibold">{group.skills.length} {t('demonstrated')}</span>
              </div>

            </div>
          );
          })}
        </div>

      </div>
    </section>
  );
}
