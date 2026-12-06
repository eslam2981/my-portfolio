import { lazy, Suspense, useEffect, useState } from 'react';
import { can3D, prefersReducedMotion } from './shared';

const PaperPlaneCanvas = lazy(() => import('./PaperPlaneCanvas'));

export const MESSAGE_SENT_EVENT = 'portfolio:message-sent';

/**
 * Listens for a successful contact-form send and plays the paper-plane moment once per send:
 * the message lifts off the form, the robot folds it into a plane and throws it off-screen.
 * Nothing is loaded until the first send; skipped for reduced motion or without WebGL.
 */
export default function PaperPlane() {
  const [shot, setShot] = useState(null);

  useEffect(() => {
    const onSent = (e) => {
      if (prefersReducedMotion() || !can3D()) return;
      setShot({ id: Date.now(), ...(e.detail || {}) });
    };
    window.addEventListener(MESSAGE_SENT_EVENT, onSent);
    return () => window.removeEventListener(MESSAGE_SENT_EVENT, onSent);
  }, []);

  if (!shot) return null;
  return (
    <Suspense fallback={null}>
      <PaperPlaneCanvas key={shot.id} shot={shot} onDone={() => setShot((s) => (s && s.id === shot.id ? null : s))} />
    </Suspense>
  );
}

/** Call from the form's success branch (before the fields are cleared). */
export function announceMessageSent({ name = '', message = '', el } = {}) {
  const r = el?.getBoundingClientRect?.();
  window.dispatchEvent(
    new CustomEvent(MESSAGE_SENT_EVENT, {
      detail: { name, message, rect: r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null },
    }),
  );
}
