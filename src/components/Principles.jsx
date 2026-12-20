import { useState } from 'react';
import { Target, ShieldAlert, Eye, CodeSquare, Flame, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import ScrollScrubText from './ScrollScrubText';

export default function Principles() {
  const { t, data: portfolioData } = useLanguage();
  const [expandedIndex, setExpandedIndex] = useState(0);

  const icons = [
    <Target className="w-5 h-5 text-[#CEFF00]" aria-hidden="true" />,
    <ShieldAlert className="w-5 h-5 text-[#CEFF00]" aria-hidden="true" />,
    <Eye className="w-5 h-5 text-[#CEFF00]" aria-hidden="true" />,
    <CodeSquare className="w-5 h-5 text-[#CEFF00]" aria-hidden="true" />,
    <Flame className="w-5 h-5 text-[#CEFF00]" aria-hidden="true" />
  ];

  return (
    <section id="principles" className="py-16 sm:py-28 relative bg-[#0A0C10] border-t border-white/[0.08]" aria-label={t('prinAria')}>
      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
        
        {/* Header */}
        <div className="reveal flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-4 sm:gap-6 text-start">
          <div className="max-w-2xl xl:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] sm:text-xs text-[#CEFF00] mb-2 uppercase tracking-widest">
              <span>{t('prinKicker')}</span>
              <span className="text-[#8E96A7]">—</span>
              <span className="text-[#9BA3B4]">{t('prinSub')}</span>
            </div>
            <h2 className="font-display-title text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight mb-3">
              {t('prinTitle')}
            </h2>
            <ScrollScrubText text={t('prinIntro')} className="text-xs sm:text-sm md:text-base text-[#9BA3B4] font-normal leading-relaxed" />
          </div>

          <div className="flex items-center gap-2 lg:self-end shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#161A23] border border-white/10 text-xs font-mono-code text-[#10B981]">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
              <span>{t('fivePillars')}</span>
            </div>
          </div>
        </div>

        {/* Accordion list */}
        <div className="space-y-3.5 sm:space-y-4 text-start">
          {portfolioData.principles.map((p, idx) => {
            const isExpanded = expandedIndex === idx;

            return (
              /* The scroll entrance lives on this static wrapper, never on
                 the card itself: opening a card re-renders it with a new
                 className, which would wipe the engine's is-in class and
                 fade the open card out. Open/close stays the card's own. */
              <div key={p.number} data-reveal-once className="reveal">
              <div
                className={`p-3.5 sm:p-8 rounded-2xl border ${
                  isExpanded
                    ? 'bg-[#121620] border-[#CEFF00]/40 shadow-[0_0_30px_rgba(206,255,0,0.08)]'
                    : 'bg-[#10131A] border-white/10 hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={`principle-panel-${p.number}`}
                  onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                  className="flex w-full cursor-pointer items-start justify-between gap-3 text-start sm:gap-4"
                >
                  
                  <div className="flex items-start gap-3 sm:gap-6 min-w-0">
                    <div className="p-2 sm:p-2.5 rounded-xl bg-[#0A0C10] border border-white/10 shrink-0">
                      {icons[idx]}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono-code text-[11px] sm:text-xs font-bold text-[#CEFF00]">
                          {p.number} //
                        </span>
                      </div>
                      <h3 className="font-display-title text-base sm:text-2xl font-bold text-white mb-1 flex items-center gap-2 break-words">
                        <span>{p.title}</span>
                        {isExpanded && (
                          <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full bg-[#CEFF00] animate-ping shrink-0" />
                        )}
                      </h3>
                      <p className="text-xs sm:text-sm font-mono-code text-[#9BA3B4] break-words">
                        {p.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-[#0A0C10] border border-white/10 text-[#9BA3B4] shrink-0 mt-1">
                    <ChevronRight className={`w-4 h-4 transition-transform duration-300 rtl:-scale-x-100 ${isExpanded ? 'rotate-90 rtl:-rotate-90 text-[#CEFF00]' : ''}`} aria-hidden="true" />
                  </div>

                </button>

                {/* Expanded details */}
                <div
                  id={`principle-panel-${p.number}`}
                  className="accordion-wrapper"
                  data-open={isExpanded ? 'true' : 'false'}
                  aria-hidden={!isExpanded}
                  inert={!isExpanded}
                >
                  <div className="accordion-inner">
                    <div className="mt-6 pt-6 border-t border-white/[0.08] sm:ps-14 text-sm text-[#9BA3B4] leading-relaxed">
                      <p className="max-w-3xl xl:max-w-4xl">
                        {p.description}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
