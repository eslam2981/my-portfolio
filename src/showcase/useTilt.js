import { useEffect, useRef } from 'react';

/**
 * Pointer tilt for DOM cards (CSS 3D, no WebGL): sets --rx/--ry (deg), --lx/--ly (light position)
 * and --lo (edge-light opacity) on the element. Fine pointers only; off on reduced motion.
 */
export function useTilt(max = 5) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    let ev = null;
    const apply = () => {
      raf = 0;
      if (!ev) return;
      const r = el.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width;
      const y = (ev.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - y) * 2 * max * (r.height > 260 ? 0.6 : 1)).toFixed(2)}deg`);
      el.style.setProperty('--lx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--ly', `${(y * 100).toFixed(1)}%`);
      el.style.setProperty('--lo', '1');
    };
    const move = (e) => {
      ev = e;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const leave = () => {
      ev = null;
      ['--rx', '--ry'].forEach((k) => el.style.setProperty(k, '0deg'));
      el.style.setProperty('--lo', '0');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [max]);
  return ref;
}
