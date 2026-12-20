import { portfolioData } from '../data/portfolioData';
import { arabicData } from './arabicData';

/**
 * Deep-merge a translation override onto canonical data.
 * Plain objects merge recursively; arrays merge item-by-item so links,
 * technologies and other untranslated entries are preserved in place.
 * @template T
 * @param {T} base
 * @param {unknown} override
 * @returns {T}
 */
function mergeOverride(base, override) {
  if (override === undefined) return base;
  if (Array.isArray(base) && Array.isArray(override)) {
    return /** @type {T} */ (base.map((item, index) => mergeOverride(item, override[index])));
  }
  if (
    base !== null && override !== null &&
    typeof base === 'object' && typeof override === 'object' &&
    !Array.isArray(base) && !Array.isArray(override)
  ) {
    const merged = { ...base };
    for (const [key, value] of Object.entries(override)) {
      merged[key] = mergeOverride(base[key], value);
    }
    return merged;
  }
  return /** @type {T} */ (override);
}

/**
 * Return portfolio content in the requested locale. English is the
 * canonical source object itself; Arabic is derived from it by override,
 * so structure, links and numbers can never drift between locales.
 * @param {'en' | 'ar'} language
 * @returns {typeof portfolioData}
 */
export function localizePortfolioData(language) {
  if (language !== 'ar') return portfolioData;
  const { projects: projectOverrides, ...rest } = arabicData;
  const localized = mergeOverride(portfolioData, rest);
  return {
    ...localized,
    projects: portfolioData.projects.map((project) =>
      mergeOverride(project, projectOverrides[project.id])),
  };
}
