import { useStudioActive } from '../showcase/shared';

/** A real screenshot of a live project, framed like a browser window.
 *
 * Studio mode (when the 3D studio is mounted): the project is shown on the
 * 3D laptop screen, so the flat screenshot is REMOVED from the DOM entirely —
 * not just hidden. (An opacity-0 image still exists in the DOM and was seen
 * painting on the live preview.) The anchor keeps the layout: a transparent
 * stage window the laptop shows through, plus a small live-demo chip. The
 * link — and the shot's scroll-beat anchor — stay. Without the studio, the
 * flat browser-window card is the whole presentation (no WebGL, reduced
 * motion, weak devices).
 */
export default function ProjectShot({ src, alt, href, domain, className = '', ratio = 'aspect-[16/10]' }) {
  const studio = useStudioActive();
  if (studio) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${alt} — open live demo (${domain})`}
        data-studio-shot={domain}
        className={`group relative block overflow-hidden rounded-2xl border border-white/10 bg-transparent hover:border-[#CEFF00]/40 ${ratio} ${className}`}
      >
        <span className="absolute left-3 bottom-2.5 inline-flex items-center gap-1.5 font-mono-code text-[10px] text-[#8E96A7] group-hover:text-[#CEFF00] transition-colors">
          <span className="w-1.5 h-1.5 rounded-full bg-[#CEFF00]/70" />
          {domain}
          <span className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300">↗ live demo</span>
        </span>
      </a>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`${alt} — open live demo (${domain})`}
      data-studio-shot={domain}
      className={`group relative block rounded-2xl overflow-hidden border transition-colors border-white/10 bg-[#0A0C10] hover:border-[#CEFF00]/40 ${className}`}
    >
      <div>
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
    </a>
  );
}
