import { lazy, Suspense, useEffect, useState } from 'react';
import Hero from '../components/Hero';
import Projects from '../components/Projects';
import Capabilities from '../components/Capabilities';
import Principles from '../components/Principles';
import About from '../components/About';
import Contact from '../components/Contact';
import RobotStage from '../components/RobotStage';
import { can3D, prefersReducedMotion, useIdle } from '../showcase/shared';

const StudioCanvas = lazy(() => import('../showcase/StudioCanvas'));

/** Main portfolio view */
export default function Home() {
  const idle = useIdle();
  const [studio, setStudio] = useState(false);
  useEffect(() => {
    // the studio is one fixed canvas behind the page: only on capable devices,
    // only after first paint, never for reduced motion (the flat page is the fallback)
    setStudio(idle && can3D() && !prefersReducedMotion());
  }, [idle]);
  useEffect(() => {
    document.documentElement.dataset.studio3d = studio ? '1' : '';
    if (studio) window.dispatchEvent(new CustomEvent('studio:ready'));
  }, [studio]);

  useEffect(() => {
    const els = document.querySelectorAll('.reveal, section h2');
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('is-in'));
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
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  return (
    <main id="main-content">
      {studio && (
        <Suspense fallback={null}>
          <StudioCanvas />
        </Suspense>
      )}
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
