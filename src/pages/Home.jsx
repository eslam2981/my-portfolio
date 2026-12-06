import { useEffect } from 'react';
import Hero from '../components/Hero';
import Projects from '../components/Projects';
import Capabilities from '../components/Capabilities';
import Principles from '../components/Principles';
import About from '../components/About';
import Contact from '../components/Contact';
import RobotStage from '../components/RobotStage';
import World3D from '../showcase/World3D';

/** Main portfolio view */
export default function Home() {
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
      <World3D />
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
