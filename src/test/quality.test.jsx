import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { validateContactForm } from '../components/contactValidation';
import { localizePortfolioData } from '../i18n/localizePortfolioData';
import { copy } from '../i18n/copy';
import { localeMeta } from '../i18n/localeMeta';
import { portfolioData } from '../data/portfolioData';
import ErrorBoundary from '../components/ErrorBoundary';

describe('contact validation', () => {
  it('flags empty and invalid fields', () => {
    expect(validateContactForm({ name: '', email: 'bad', message: 'short' }))
      .toEqual({ name: 'nameError', email: 'emailInvalid', message: 'messageError' });
  });
  it('accepts a valid message', () => {
    expect(validateContactForm({ name: 'A', email: 'a@b.co', message: 'hello there world' })).toEqual({});
  });
});

describe('localization integrity', () => {
  it('keeps copy keys in parity', () => {
    expect(Object.keys(copy.ar).sort()).toEqual(Object.keys(copy.en).sort());
  });
  it('preserves links and technologies in Arabic', () => {
    const ar = localizePortfolioData('ar');
    ar.projects.forEach((project, i) => {
      expect(project.caseStudy.links).toEqual(portfolioData.projects[i].caseStudy.links);
      expect(project.technologies).toEqual(portfolioData.projects[i].technologies);
    });
  });
  it('has self-canonical locale metadata', () => {
    expect(localeMeta.en.canonical).toMatch(/\/en$/);
    expect(localeMeta.ar.canonical).toMatch(/\/ar$/);
    expect(localeMeta.ar.title).toBe(copy.ar.metaTitle);
  });
});

describe('data shape', () => {
  it('every project has links and display data', () => {
    for (const project of portfolioData.projects) {
      expect(project.id).toBeTruthy();
      expect(project.caseStudy.links.demo).toMatch(/^https:\/\//);
      expect(project.technologies.length).toBeGreaterThan(0);
    }
  });
});

describe('ErrorBoundary', () => {
  it('shows a recovery screen instead of crashing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    /** @returns {null} */
    function Boom() { throw new Error('boom'); }
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole('heading')).toBeTruthy();
    expect(screen.getByRole('button')).toBeTruthy();
  });
});
