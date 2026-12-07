import { lazy, Suspense, useEffect, useState } from 'react';
import Hero from '../components/Hero';
import Projects from '../components/Projects';
import Capabilities from '../components/Capabilities';
import Principles from '../components/Principles';
import About from '../components/About';
import Contact from '../components/Contact';
import { can3D, prefersReducedMotion } from '../showcase/shared';

const StudioCanvas = lazy(() => import('../showcase/StudioCanvas'));
// the robot is a separate chunk: lazy so it never blocks first paint — the
// hero text renders first, the robot arrives with its chunk right after
const RobotStage = lazy(() => import('../components/RobotStage'));

/** Main portfolio view */
export default function Home() {
  const [studio, setStudio] = useState(false);
  useEffect(() => {
    // the studio is one fixed canvas behind the page: only on capable
    // devices, never for reduced motion (the flat page is the fallback) —
    // and only once the Work section is near. The hero runs on the robot +
    // DOM alone, so the studio chunk (and its WebGL context) never crowds
    // first paint or the hero. Deep links / refreshes mid-page mount it
    // immediately; the ?robot3d=force QA flag does too.
    if (!can3D() || prefersReducedMotion()) return;
    if (window.location.search.includes('robot3d=force')) { setStudio(true); return; }
    if (window.scrollY > window.innerHeight * 0.5) { setStudio(true); return; }
    const work = document.getElementById('work');
    if (!work) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStudio(true);
          io.disconnect();
        }
      },
      // 1.2 viewports of lead so the studio is ready (and faded in) by the
      // time the camera reaches the desk
      { rootMargin: '120% 0px 120% 0px', threshold: 0 },
    );
    io.observe(work);
    return () => io.disconnect();
  }, []);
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
      // studio mode: the camera arrives at a section's station when the
      // section is centred in view — reveal only then, so text fades/slides
      // in WITH the camera, in its correct place, never before its section
      // and never popping in early. Flat mode keeps the earlier trigger.
      studio
        ? { rootMargin: '-35% 0px -35% 0px', threshold: 0 }
        : { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [studio]);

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
      <Suspense fallback={null}>
        <RobotStage />
      </Suspense>
    </main>
  );
}
