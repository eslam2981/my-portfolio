import { useEffect, useRef } from 'react';

/**
 * Hero studio scene: back wall + floor + a dimensional set piece behind
 * the robot, designed as ONE studio — same dark palette, same light, a
 * clean horizon where wall meets floor — so the hero reads as a real
 * space with depth behind the words, not a flat page.
 *
 * The set piece (concentric arch rings, vertical light strips, a
 * perspective grid panel) lives on the robot's side only, mirrored in
 * RTL via logical positioning, so it never crowds the text. It parallaxes
 * a few pixels with the pointer: transform-only layers, rAF-throttled,
 * no blur filters, no per-frame paint. The floor reflection + contact
 * shadow follow the robot by transform (moved by the overlay).
 */
export default function HeroFloor() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const section = el?.closest('section');
    if (!el || !section) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    const onMove = (e) => {
      const r = section.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          el.style.setProperty('--px', tx.toFixed(3));
          el.style.setProperty('--py', ty.toFixed(3));
        });
      }
    };
    section.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      section.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden className="hero-studio pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* back wall: vertical falloff + light wash behind the robot's side */}
      <div className="hero-studio-wall absolute inset-0" />

      {/* dimensional set piece on the robot's side (mirrors in RTL) */}
      <div className="hero-set absolute top-[6%] h-[74%] w-[min(46vw,640px)]">
        <div className="hero-set-layer hero-set-panel" />
        <div className="hero-set-layer hero-set-ring hero-set-ring-outer" />
        <div className="hero-set-layer hero-set-ring hero-set-ring-mid" />
        <div className="hero-set-layer hero-set-ring hero-set-ring-inner" />
        <div className="hero-set-layer hero-set-strip hero-set-strip-a" />
        <div className="hero-set-layer hero-set-strip hero-set-strip-b" />
        <div className="hero-set-layer hero-set-glow" />
      </div>

      {/* floor: one continuous surface under the whole hero */}
      <div className="hero-floor absolute inset-x-0 bottom-0 h-[36%] min-h-[230px] overflow-hidden">
        {/* floor body: darkens toward the viewer, melts into the wall at the horizon */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0D1016]/85 to-[#171D29]" />
        {/* perspective plane: fine studio seams converging to the horizon */}
        <div className="hero-floor-plane absolute inset-x-[-30%] bottom-[-58%] h-[130%]" />
        {/* horizon: hairline + the soft band of light where floor meets wall */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.22] to-transparent" />
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.06] to-transparent" />
        {/* broad studio sheen across the surface */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_72%_95%_at_50%_108%,rgba(148,163,184,0.20),transparent_68%)]" />
        {/* reflection streak under the robot, following it (transform only) */}
        <div className="hero-floor-reflection absolute bottom-0 left-0 h-[88%] w-[190px] md:w-[260px]" />
        {/* contact shadow under the robot, following it (transform only) */}
        <div className="hero-floor-shadow absolute bottom-[4%] left-0 h-[34px] w-[210px] md:w-[320px] rounded-[100%]" />
        {/* side vignette so the floor edges fall off into the wall's dark */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(10,12,16,0.85),transparent_18%,transparent_82%,rgba(10,12,16,0.85))]" />
      </div>
    </div>
  );
}
