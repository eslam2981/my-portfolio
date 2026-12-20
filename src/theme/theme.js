/**
 * Light / dark theme with a bottom-up colour wave.
 *
 * Dark is the site's identity and the default. A first visit follows the
 * system preference (light system → light, anything else → dark); after
 * that the visitor's own choice is stored and wins. The inline script in
 * index.html applies the same rule before first paint, so there is never
 * a flash of the wrong theme.
 *
 * Switching runs one shared curtain (~580ms) whose direction depends
 * on the destination: into dark it rises from the bottom, into light
 * it falls from the top. Every element's colour transition is delayed
 * until the exact moment the curtain front reaches it, and the robot's
 * materials repaint in screen space on the same front via
 * `portfolio-theme-wave` events — nothing recolours ahead of the front.
 * Reduced motion switches instantly with no wave at all.
 */

export const THEME_KEY = 'portfolio-theme';
export const WAVE_MS = 580;

let waving = false;

export const POSTER_DARK = '/images/eslam-robot-fallback.svg';
export const POSTER_LIGHT = '/images/eslam-robot-fallback-light.svg';
export function posterForTheme(theme) {
  return theme === 'light' ? POSTER_LIGHT : POSTER_DARK;
}

export function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#F6F7F5' : '#0A0C10');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable: theme still applies for this visit */
  }
  window.dispatchEvent(new CustomEvent('portfolio-theme', { detail: { theme } }));
}

// Inverse of the smoothstep easing, so an element's colour transition
// can start at the exact moment the curtain front reaches it.
function inverseSmoothstep(e) {
  const x = Math.max(0, Math.min(1, e));
  return 0.5 - Math.sin(Math.asin(1 - 2 * x) / 3);
}

export function toggleTheme() {
  const from = currentTheme();
  const to = from === 'dark' ? 'light' : 'dark';
  // Opposite directions per destination: into dark the curtain rises
  // from the bottom, into light it falls from the top.
  const rising = to === 'dark';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced || waving) {
    applyTheme(to);
    window.dispatchEvent(
      new CustomEvent('portfolio-theme-wave', {
        detail: { from, to, progress: 1, front: rising ? 0 : 1, rising },
      }),
    );
    return to;
  }
  waving = true;
  const root = document.documentElement;
  const vh = window.innerHeight || 1;

  // Strict sync: every visible element's transition delay is the exact
  // time the curtain front reaches its centre — nothing recolours
  // before the front arrives, and the short transition finishes just
  // after it passes. Text included, not just whole sections.
  // Only elements carrying their own theme-dependent colour/background/
  // border need syncing; everything else inherits the animated colour
  // from its parent. Far fewer transitions = a steady frame rate.
  const blocks = document.querySelectorAll(
    'header, main section, footer, [class*="text-"], [class*="bg-"], [class*="border"], ' +
      '[class*="shadow"], .hero-studio-wall, .hero-floor-plane, .hero-floor-reflection, .hero-floor-shadow, svg *',
  );
  const synced = [];
  blocks.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return; // off-screen: flip unseen, no transition cost
    const centre = Math.max(0, Math.min(1, (r.top + r.height / 2) / vh));
    const eTarget = rising ? 1 - centre : centre;
    const delay = inverseSmoothstep(eTarget) * (WAVE_MS / 1000);
    el.style.setProperty('--theme-delay', `${delay.toFixed(3)}s`);
    // Only visible elements carry a transition at all — the rest of the
    // page flips unseen with zero paint cost. This is what keeps the
    // curtain at a steady frame rate on phones.
    el.classList.add('theme-sync');
    synced.push(el);
  });
  // The page background itself flips only at the very end; until then
  // the clipped backdrop layer below paints the destination colour
  // exactly behind the front, so unpassed areas keep the old theme.
  document.body.style.setProperty('--theme-delay', `${(WAVE_MS / 1000).toFixed(3)}s`);

  const backdrop = document.createElement('div');
  backdrop.className = `theme-wave-bg to-${to}`;
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.appendChild(backdrop);

  const band = document.createElement('div');
  band.className = `theme-wave-band to-${to} ${rising ? 'rising' : 'falling'}`;
  band.setAttribute('aria-hidden', 'true');
  document.body.appendChild(band);

  root.classList.add('theme-anim');
  void root.offsetHeight; // register transitions before colours flip
  applyTheme(to);

  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / WAVE_MS);
    const eased = p * p * (3 - 2 * p);
    // Front position as a fraction of viewport height from the top.
    const front = rising ? 1 - eased : eased;
    band.style.transform = rising
      ? `translate3d(0, ${(front * 100).toFixed(2)}vh, 0)`
      : `translate3d(0, ${(front * 100 - 46).toFixed(2)}vh, 0)`;
    band.style.opacity = p > 0.85 ? String(1 - (p - 0.85) / 0.15) : '1';
    // Transform only (GPU-composited): the backdrop's edge tracks the
    // front exactly, no clip-path repaint of a full-screen layer.
    backdrop.style.transform = rising
      ? `translate3d(0, ${(front * 100).toFixed(2)}vh, 0)`
      : `translate3d(0, ${(front * 100 - 100).toFixed(2)}vh, 0)`;
    window.dispatchEvent(
      new CustomEvent('portfolio-theme-wave', {
        detail: { from, to, progress: eased, front, rising },
      }),
    );
    if (p < 1) {
      requestAnimationFrame(tick);
    } else {
      band.remove();
      // Let the last elements (and the body background) finish their
      // short transitions before dropping the backdrop and delays.
      window.setTimeout(() => {
        backdrop.remove();
        root.classList.remove('theme-anim');
        synced.forEach((el) => {
          el.style.removeProperty('--theme-delay');
          el.classList.remove('theme-sync');
        });
        document.body.style.removeProperty('--theme-delay');
        waving = false;
      }, 180);
    }
  };
  requestAnimationFrame(tick);
  return to;
}
