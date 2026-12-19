import { useEffect } from 'react';
import Hero from '../components/Hero';
import Projects from '../components/Projects';
import Capabilities from '../components/Capabilities';
import Principles from '../components/Principles';
import About from '../components/About';
import Contact from '../components/Contact';
import RobotStage from '../components/RobotStage';

/** Main portfolio view */
export default function Home() {
  useEffect(() => {
    const selector = '.reveal, section h2';
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll(selector).forEach((e) => e.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
    );
    const register = (root) => {
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      if (root.matches(selector)) io.observe(root);
      root.querySelectorAll(selector).forEach((e) => io.observe(e));
    };
    register(document.body);
    // Elements mounted later (e.g. the case-study dialog title) must reveal too.
    const mo = new MutationObserver((mutations) => {
      mutations.forEach((m) => m.addedNodes.forEach(register));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);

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
