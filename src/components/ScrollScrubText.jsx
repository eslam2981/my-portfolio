import { useLayoutEffect, useRef } from 'react';

/**
 * Scroll-scrubbed statement text.
 *
 * Each word lights up in reading order as the block travels up the
 * viewport, and dims again in reverse when scrolling back — the
 * boundary is a pure function of scroll position, so stopping
 * mid-sentence freezes it mid-sentence. Only opacity changes: no
 * movement, scaling, blur or letter-spacing. Unlit words stay
 * visible as a faint ghost of the full sentence.
 *
 * Progress runs from the block's top entering near the bottom of
 * the viewport to it reaching the upper fifth — about 0.78 of a
 * viewport height of scrolling for the whole sentence. A light
 * lerp trails the scroll position so the boundary glides instead
 * of stepping, then settles and stops (no idle rAF loop).
 * Reduced-motion visitors get the full text lit.
 */
const DIM = 0.16;
const START_AT = 0.98; // block top, as a fraction of viewport height
const END_AT = 0.2;

export default function ScrollScrubText({ text, className }) {
  const rootRef = useRef(null);
  const wordRefs = useRef([]);

  // Split on whitespace runs, keeping the spaces themselves so the
  // rendered line breaks and punctuation stay exactly as authored.
  const parts = text.split(/(\s+)/).reduce((acc, token) => {
    if (!token || /^\s+$/.test(token)) {
      acc.push({ token, index: -1 });
    } else {
      acc.push({ token, index: acc.filter((p) => p.index >= 0).length });
    }
    return acc;
  }, []);
  const wordCount = parts.filter((p) => p.index >= 0).length;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const words = wordRefs.current.slice(0, wordCount);

    const paint = (progress) => {
      for (let i = 0; i < words.length; i += 1) {
        const el = words[i];
        if (!el) continue;
        const local = Math.min(1, Math.max(0, progress * wordCount - i));
        const opacity = DIM + (1 - DIM) * local;
        if (Math.abs((el._scrubOpacity ?? -1) - opacity) > 0.001) {
          el._scrubOpacity = opacity;
          el.style.opacity = opacity.toFixed(3);
        }
      }
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(1);
      return undefined;
    }

    let target = 0;
    let current = null; // null until first measure: snap, don't animate in
    let raf = 0;
    let lastFrame = 0;
    let lastKick = 0;

    const measure = () => {
      const vh = window.innerHeight || 1;
      // Layout position, not getBoundingClientRect: the reveal
      // entrance transforms an ancestor, and that transform must not
      // move the scrub boundary while the scroll itself is still.
      let docTop = 0;
      let node = root;
      while (node) {
        docTop += node.offsetTop || 0;
        node = node.offsetParent;
      }
      const top = docTop - window.scrollY;
      target = Math.min(1, Math.max(0, (START_AT * vh - top) / ((START_AT - END_AT) * vh)));
    };

    const step = (now) => {
      raf = 0;
      measure();
      const delta = target - current;
      if (Math.abs(delta) < 0.0015) {
        current = target;
        paint(current);
        // Keep watching briefly in case the scroll is still moving;
        // after that the boundary is frozen until the next scroll.
        if (now - lastKick < 150) raf = requestAnimationFrame(step);
        return;
      }
      // Time-based trailing (~90ms time constant) so the settle
      // speed is the same on fast and slow frame rates.
      const dt = Math.min(200, now - (lastFrame || now));
      lastFrame = now;
      current += delta * (1 - Math.exp(-dt / 90));
      paint(current);
      raf = requestAnimationFrame(step);
    };

    const kick = () => {
      lastKick = performance.now();
      if (current === null) {
        measure();
        current = target;
        paint(current);
        return;
      }
      if (!raf) {
        lastFrame = 0;
        raf = requestAnimationFrame(step);
      }
    };

    kick();
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    return () => {
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', kick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [text, wordCount]);

  return (
    <p ref={rootRef} className={className} data-scroll-scrub>
      <span className="sr-only">{text}</span>
      {parts.map((part) =>
        part.index === -1 ? (
          <span key={`p-${part.token}`} aria-hidden="true">{part.token}</span>
        ) : (
          <span
            key={`${part.index}-${part.token}`}
            ref={(el) => { wordRefs.current[part.index] = el; }}
            aria-hidden="true"
            style={{ opacity: DIM }}
          >
            {part.token}
          </span>
        ),
      )}
    </p>
  );
}
