import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { can3D, isLite, prefersReducedMotion, useStage } from '../showcase/shared';
import { projectClosedLaptop } from '../showcase/laptopPose';
import { portfolioData } from '../data/portfolioData';

const DeviceCanvas = lazy(() => import('../showcase/DeviceCanvas'));

const hostOf = (u) => {
  try {
    return new URL(u).host;
  } catch {
    return '';
  }
};
function techFor(domain) {
  const p = portfolioData.projects.find((x) => hostOf(x.caseStudy?.links?.demo || x.links?.demo || '') === domain);
  return (p?.technologies || []).map((t) => (typeof t === 'string' ? t : t.name)).filter(Boolean).slice(0, 5);
}

const pts = (poly, w, h) => poly.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(' ');

/** Closed-laptop silhouette, projected with the exact camera / pose of the 3D model. */
function LaptopPlaceholder({ side, show }) {
  const ref = useRef(null);
  const [box, setBox] = useState({ w: 16, h: 10 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width || 16, h: e.contentRect.height || 10 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => projectClosedLaptop(box.w / box.h, side), [box, side]);
  const { w, h } = box;
  return (
    <div ref={ref} className={`absolute inset-0 transition-opacity duration-500 ${show ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} className="block">
        <defs>
          <radialGradient id="lp-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#000" stopOpacity="0.75" />
            <stop offset="0.5" stopColor="#000" stopOpacity="0.35" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lp-top" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9aa0a8" />
            <stop offset="0.55" stopColor="#7c828b" />
            <stop offset="1" stopColor="#5d626a" />
          </linearGradient>
        </defs>
        <polygon points={pts(g.shadow, w, h)} fill="url(#lp-shadow)" />
        <polygon points={pts(g.side, w, h)} fill="#4a4f57" />
        <polygon points={pts(g.front, w, h)} fill="#3a3e45" />
        <polygon points={pts(g.top, w, h)} fill="url(#lp-top)" stroke="#c7ccd3" strokeOpacity="0.35" strokeWidth="0.8" />
      </svg>
    </div>
  );
}

/**
 * A live project presented on a 3D laptop. On capable devices the visitor only ever sees the laptop:
 * a closed-laptop silhouette (same projection) holds the spot until WebGL is ready, then crossfades
 * into the model, whose lid opens as the card scrolls in. The flat browser-window screenshot is the
 * fallback for no-WebGL / reduced motion, and always stays in the DOM (alt text, SEO, layout size).
 */
export default function ProjectShot({ src, alt, href, domain, className = '', ratio = 'aspect-[16/10]', side = 1 }) {
  const [hostRef, near, visible] = useStage('260% 0px', '340% 0px');
  const [ready, setReady] = useState(false);
  const [active] = useState(() => can3D() && !prefersReducedMotion());
  // mount ~2.6 screens ahead and then KEEP it mounted: a laptop that was
  // unmounted would come back closed and spring open when scrolling back up
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (active && near) setMounted(true);
  }, [active, near]);
  const mount3D = mounted;
  const tech = useMemo(() => (active ? techFor(domain) : []), [active, domain]);

  const blockDragClick = (e) => {
    if (e.currentTarget.dataset.dragged === '1') {
      e.preventDefault();
      e.currentTarget.dataset.dragged = '';
    }
  };

  return (
    <a
      ref={hostRef}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`${alt} — open live demo (${domain})`}
      onClick={blockDragClick}
      style={active ? { touchAction: 'pan-y' } : undefined}
      className={`group relative block rounded-2xl overflow-hidden border bg-[#0A0C10] transition-colors duration-500 ${active ? 'border-transparent hover:border-[#CEFF00]/20 cursor-grab active:cursor-grabbing' : 'border-white/10 hover:border-[#CEFF00]/40'} ${className}`}
    >
      {/* flat version: visible only without 3D; otherwise kept (invisible) for layout, alt text and SEO */}
      <div className={active ? 'opacity-0 pointer-events-none select-none' : ''}>
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/[0.06] bg-[#0D1017]">
          <span className="w-2 h-2 rounded-full bg-[#FF5F57]/70" />
          <span className="w-2 h-2 rounded-full bg-[#FEBC2E]/70" />
          <span className="w-2 h-2 rounded-full bg-[#28C840]/70" />
          <span className="ml-2 font-mono-code text-[10px] text-[#8E96A7] truncate">{domain}</span>
        </div>
        <div className={`overflow-hidden ${ratio}`}>
          <img
            src={src}
            alt={alt}
            loading={active ? 'eager' : 'lazy'}
            decoding="async"
            width={1280}
            height={800}
            className="w-full h-full object-cover object-top block transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        </div>
      </div>

      {active && (
        <div className="absolute inset-0" aria-hidden="true">
          <LaptopPlaceholder side={side} show={!ready} />
          {mount3D && (
            <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}>
              <Suspense fallback={null}>
                <DeviceCanvas
                  src={src}
                  domain={domain}
                  hostRef={hostRef}
                  visible={visible}
                  lite={isLite()}
                  reduced={false}
                  side={side}
                  onReady={() => setReady(true)}
                  onGone={() => setReady(false)}
                />
              </Suspense>
            </div>
          )}
          {tech.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-wrap justify-center gap-1.5 px-4">
              {tech.map((t, i) => (
                <span
                  key={t}
                  style={{ transitionDelay: `${i * 45}ms` }}
                  className="font-mono-code text-[10px] px-2 py-0.5 rounded-full border border-[#CEFF00]/30 bg-[#0A0C10]/80 text-[#CEFF00] backdrop-blur-sm opacity-0 translate-y-2 transition-all duration-500 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-y-0"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
          <span className="absolute left-3 bottom-2.5 inline-flex items-center gap-1.5 font-mono-code text-[10px] text-[#8E96A7] group-hover:text-[#CEFF00] transition-colors">
            <span className="w-1.5 h-1.5 rounded-full bg-[#CEFF00]/70" />
            {domain}
            <span className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300">↗ live demo</span>
          </span>
        </div>
      )}
    </a>
  );
}
