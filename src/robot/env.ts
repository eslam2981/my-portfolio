import { useEffect, useRef, useState } from 'react';

/** true when the user asked the OS for less motion. */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Decide once whether to render real-time 3D or the static fallback image. */
export function canRender3D(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return false;
    if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return false;
    if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency < 3) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    // software rasterisers are too slow for a smooth hero (keep the image instead)
    if (/swiftshader|llvmpipe|software/i.test(renderer) && !/[?&]robot3d=force/.test(location.search)) return false;
    return true;
  } catch {
    return false;
  }
}

export function useCan3D() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => setOk(canRender3D()), []);
  return ok;
}

/** Visibility of an element (used to pause the render loop off-screen). */
export function useInView<T extends Element>(threshold = 0, rootMargin = '120px') {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold, rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, rootMargin]);
  return [ref, inView] as const;
}

/** Pointer position in window pixels (ref, no re-renders). */
export function useWindowPointer() {
  const ref = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      ref.current = { x: e.clientX, y: e.clientY };
    };
    const leave = () => (ref.current = null);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);
  return ref;
}
