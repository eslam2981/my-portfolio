import { useEffect } from 'react';
import Hero from '../components/Hero';
import Projects from '../components/Projects';
import Capabilities from '../components/Capabilities';
import Principles from '../components/Principles';
import About from '../components/About';
import Contact from '../components/Contact';
import RobotStage from '../components/RobotStage';

/**
 * Scroll reveal engine.
 *
 * Every `.reveal` element (and section headings) gets an entrance
 * variant chosen by its section and position — from the start side,
 * the end side, rising, or scaling — so the page does not move in
 * one repeated gesture. Entrances replay in both scroll directions:
 * scrolling up, elements enter from the opposite vertical offset
 * (html[data-scroll-dir] flips it in CSS) and side entries mirror
 * logically in RTL. Stagger comes from the element's index inside
 * its section. Content is only ever hidden once this engine runs
 * (html.reveal-ready), so no-JS / failed-JS / reduced-motion
 * visitors always see everything.
 */
const VARIANTS = {
  work: ['start', 'rise', 'end', 'rise', 'start', 'scale'],
  capabilities: ['start', 'scale', 'end', 'scale', 'start'],
  principles: ['start', 'start', 'start', 'start', 'start', 'start'],
  about: ['start', 'rise', 'end', 'start', 'end'],
  contact: ['start', 'start', 'end'],
};

function useScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    const selector = '.reveal, section h2';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      document.querySelectorAll(selector).forEach((e) => e.classList.add('is-in'));
      return undefined;
    }
    root.classList.add('reveal-ready');
    root.dataset.scrollDir = 'down';
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (Math.abs(y - lastY) > 4) root.dataset.scrollDir = y > lastY ? 'down' : 'up';
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const counters = new Map();
    const decorate = (el) => {
      if (el.dataset.revealVariant) return;
      const section = el.closest('section');
      const key = section?.id || 'page';
      const idx = counters.get(key) ?? 0;
      counters.set(key, idx + 1);
      const list = VARIANTS[key] ?? ['rise', 'start', 'end', 'scale'];
      el.dataset.revealVariant = el.tagName === 'H2' ? 'start' : list[idx % list.length];
      el.style.setProperty('--rd', `${Math.min(idx % 6, 5) * 70}ms`);
    };
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.target.hasAttribute('data-reveal-once')) {
            // Interactive cards (the Principles accordion) reveal once
            // on scroll, then the entrance engine lets go for good:
            // opening one grows it past the threshold, and re-arming
            // would fade the open card out from under the reader.
            if (e.isIntersecting) {
              e.target.classList.add('is-in');
              io.unobserve(e.target);
            }
            return;
          }
          // toggle, not once: leaving the viewport re-arms the entrance
          // so scrolling back up animates too
          e.target.classList.toggle('is-in', e.isIntersecting);
        });
      },
      { rootMargin: '-4% 0px -8% 0px', threshold: 0.06 },
    );
    const register = (node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const found = node.matches(selector) ? [node] : [];
      node.querySelectorAll(selector).forEach((e) => found.push(e));
      found.forEach((e) => { decorate(e); io.observe(e); });
    };
    register(document.body);
    // Elements mounted later (e.g. the case-study dialog title) reveal too.
    const mo = new MutationObserver((mutations) => {
      mutations.forEach((m) => m.addedNodes.forEach(register));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', onScroll);
      root.classList.remove('reveal-ready');
    };
  }, []);
}

/** Main portfolio view */
export default function Home() {
  useScrollReveal();
  return (
    <main id="main-content">
      <Hero />
      <Projects />
      <Capabilities />
      <Principles />
      <About />
      <Contact />
      <RobotStage />
    </main>
  );
}
