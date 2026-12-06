import { lazy, Suspense, useState } from 'react';
import { can3D, isLite, prefersReducedMotion, useIdle, useStage } from '../showcase/shared';

const DeviceCanvas = lazy(() => import('../showcase/DeviceCanvas'));

/**
 * A real screenshot of a live project. On capable devices it is presented on a 3D laptop that opens
 * as the card scrolls in and tilts toward the pointer; the 2D browser-window version stays underneath
 * (first paint, no WebGL, data saver) and keeps the image + alt text for SEO and screen readers.
 */
export default function ProjectShot({ src, alt, href, domain, className = '', ratio = 'aspect-[16/10]', side = 1 }) {
  const [hostRef, near, visible] = useStage();
  const idle = useIdle();
  const [ready, setReady] = useState(false);
  const use3D = idle && near && can3D();
  const show3D = use3D && ready;

  return (
    <a
      ref={hostRef}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={alt}
      className={`group relative block rounded-2xl overflow-hidden border bg-[#0A0C10] transition-colors duration-500 ${show3D ? 'border-transparent hover:border-[#CEFF00]/25' : 'border-white/10 hover:border-[#CEFF00]/40'} ${className}`}
    >
      <div className={`transition-opacity duration-700 ${show3D ? 'opacity-0' : 'opacity-100'}`}>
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
            loading="lazy"
            decoding="async"
            width={1280}
            height={800}
            className="w-full h-full object-cover object-top block transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        </div>
      </div>

      {use3D && (
        <div className={`absolute inset-0 transition-opacity duration-700 ${show3D ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
          <Suspense fallback={null}>
            <DeviceCanvas
              src={src}
              hostRef={hostRef}
              visible={visible}
              lite={isLite()}
              reduced={prefersReducedMotion()}
              side={side}
              onReady={() => setReady(true)}
              onGone={() => setReady(false)}
            />
          </Suspense>
          <span className="absolute left-3 bottom-2.5 inline-flex items-center gap-1.5 font-mono-code text-[10px] text-[#8E96A7] group-hover:text-[#CEFF00] transition-colors">
            <span className="w-1.5 h-1.5 rounded-full bg-[#CEFF00]/70" />
            {domain}
          </span>
        </div>
      )}
    </a>
  );
}
