import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const Overlay = lazy(() => import('../robot/RobotOverlay'));

/**
 * The robot lives on the page itself: a full-viewport transparent overlay that roams the open
 * space right of the hero copy. The invisible [data-robot-home] slot only tells the package where
 * the robot rests; nothing is drawn around it.
 */
export default function RobotStage() {
  const slot = useRef(null);
  const api = useRef(null);
  const [bounds, setBounds] = useState(null);
  const [size, setSize] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      setSize(Math.round(r.width));
      const small = window.matchMedia('(max-width: 767px)').matches;
      setBounds(
        small
          ? { x0: 0.48, x1: 0.95, y0: 0.66, y1: 0.95 }
          : { x0: 0.56, x1: 0.97, y0: 0.1, y1: 0.92 },
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // stay on stage while the hero is on screen; fade out (never fly off mid-pose) once it scrolls away
  useEffect(() => {
    const hero = slot.current?.closest('[data-robot-zone]') ?? document.querySelector('#hero');
    if (!hero) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = hero.getBoundingClientRect();
        setActive(r.bottom > window.innerHeight * 0.55);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const speak = () => api.current?.controller?.play?.('notice');
    window.addEventListener('robot:speak', speak);
    return () => window.removeEventListener('robot:speak', speak);
  }, []);

  return (
    <>
      <div
        ref={slot}
        data-robot-home
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-[71%] h-[112px] w-[112px] sm:right-[7%] sm:top-[30%] sm:h-[290px] sm:w-[290px]"
      />
      {bounds && size > 0 && createPortal(
        <Suspense fallback={null}>
          <Overlay
            key={size}
            active={active}
            lite={false}
            size={size}
            accent="#CEFF00"
            zIndex={20}
            fallbackUrl="/images/eslam-robot-fallback.webp"
            apiRef={api}
            bounds={bounds}
          />
        </Suspense>,
        document.body,
      )}
    </>
  );
}
