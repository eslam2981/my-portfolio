/** A real screenshot of a live project, framed like a browser window. */
export default function ProjectShot({ src, alt, href, domain, className = '', ratio = 'aspect-[16/10]' }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={alt}
      className={`group block rounded-2xl overflow-hidden border border-white/10 bg-[#0A0C10] transition-colors hover:border-[#CEFF00]/40 ${className}`}
    >
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/[0.06] bg-[#0D1017]">
        <span className="w-2 h-2 rounded-full bg-[#FF5F57]/70" />
        <span className="w-2 h-2 rounded-full bg-[#FEBC2E]/70" />
        <span className="w-2 h-2 rounded-full bg-[#28C840]/70" />
        <span dir="ltr" className="ms-2 font-mono-code text-[10px] text-[#8E96A7] truncate">{domain}</span>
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
    </a>
  );
}
