import { useState } from 'react';
import { ExternalLink, Check, Baby, Package } from 'lucide-react';
import ProjectShot from '../ProjectShot';
import { useLanguage } from '../../i18n/useLanguage';

/** Interactive checklist widget for Baby Zone */
export default function BabyZoneChecklist({ image, project }) {
  const demoUrl = project.caseStudy.links.demo;
  const demoDomain = demoUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const { t } = useLanguage();
  const [checklistItems, setChecklistItems] = useState([
    { id: 'b1', nameKey: 'babyItem1', categoryKey: 'catNewborn', checked: true },
    { id: 'b2', nameKey: 'babyItem2', categoryKey: 'catNewborn', checked: true },
    { id: 'b3', nameKey: 'babyItem3', categoryKey: 'catMother', checked: false },
    { id: 'b4', nameKey: 'babyItem4', categoryKey: 'catHospital', checked: true },
    { id: 'b5', nameKey: 'babyItem5', categoryKey: 'catNewborn', checked: false },
  ]);

  const toggleChecklistItem = (id) => {
    setChecklistItems(prev => prev.map(item => 
      item.id === id ? { ...item, checked: !item.checked } : item
    ));
  };

  const completedCount = checklistItems.filter(item => item.checked).length;
  const progressPercent = Math.round((completedCount / checklistItems.length) * 100);

  return (
    <div className="reveal lg:col-span-6 rounded-3xl bg-[#10131A] border border-white/10 p-4 sm:p-8 flex flex-col justify-between gap-4 shadow-xl">
      {image && <ProjectShot src={image} alt={t('babyAlt')} href={demoUrl} domain={demoDomain} />}
      <div>
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08] mb-5 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Baby className="w-4 h-4 text-[#CEFF00] shrink-0" aria-hidden="true" />
            <span className="font-mono-code text-xs text-white font-semibold truncate">
              <span className="hidden sm:inline">{t('interactive')}</span>{t('hospitalBag')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-code text-xs text-[#CEFF00] font-bold">
              {progressPercent}% {t('complete')}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {/* Progress bar */}
          <div
            className="w-full h-2 rounded-full bg-[#0A0C10] border border-white/[0.08] overflow-hidden"
            role="progressbar"
            aria-label={t('parentChecklist')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div
              className="h-full bg-gradient-to-r from-blue-400 to-[#CEFF00] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono-code text-[#9BA3B4]">
            <span>{t('parentChecklist')}</span>
            <span>{t('packed', { done: completedCount, total: checklistItems.length })}</span>
          </div>

          {/* Checklist items */}
          <div className="space-y-2">
            {checklistItems.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleChecklistItem(item.id)}
                aria-pressed={item.checked}
                className={`w-full p-2.5 sm:p-3 rounded-xl border text-start text-xs font-mono-code flex items-center justify-between gap-2 transition-all ${
                  item.checked
                    ? 'bg-green-500/10 border-green-500/30 text-white'
                    : 'bg-[#161A23] border-white/10 text-[#9BA3B4] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                    item.checked ? 'bg-[#CEFF00] border-[#CEFF00] text-[#0A0C10]' : 'border-white/20 bg-[#0A0C10]'
                  }`}>
                    {item.checked && <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />}
                  </div>
                  <span className={item.checked ? 'line-through text-[#9BA3B4] break-words text-[11px] sm:text-xs' : 'text-white break-words text-[11px] sm:text-xs'}>
                    {t(item.nameKey)}
                  </span>
                </div>
                <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded bg-[#0A0C10] text-[#8E96A7] shrink-0">
                  {t(item.categoryKey)}
                </span>
              </button>
            ))}
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-[#0A0C10] border border-white/[0.06] flex items-center justify-between text-[11px] sm:text-xs font-mono-code text-[#9BA3B4]">
            <span>{t('orderTracker')}</span>
            <span className="text-white flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#CEFF00]" aria-hidden="true" />
              <span>{t('outDelivery')}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-white/[0.08] mt-6 flex items-center justify-between text-xs font-mono-code text-[#8E96A7] gap-2">
        <span className="truncate">{t('demonstrating')}</span>
        <a
          href={demoUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[#CEFF00] hover:underline flex items-center gap-1 shrink-0 max-w-[140px] sm:max-w-none"
        >
          <span className="truncate">{demoDomain}</span>
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
