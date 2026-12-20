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
 * it falls from the top. The split at the curtain front is a real
 * visual clip (View Transition): the new theme is revealed only in
 * the region the front has passed, while everything ahead of it —
 * background, text, cards, robot — stays fully in the old theme.
 * Per-element transition delays could never guarantee that (anything
 * outside the synced set flipped instantly), so they are only the
 * fallback for browsers without View Transitions. The robot is set
 * to its destination appearance inside the transition callback, so
 * the clipped snapshot already wears the new theme and it stays
 * locked to it wherever it roams afterwards.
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

  // Real clip split: the browser snapshots the old theme, we flip to
  // the new one inside the callback, and CSS animates a clip-path on
  // the new snapshot so it is visible only behind the curtain front.
  // Mid-animation the screen is genuinely divided at the front —
  // passed region new theme, unpassed region old theme, robot
  // included (it is part of both snapshots).
  if (typeof document.startViewTransition === 'function') {
    root.classList.add(rising ? 'theme-vt-rising' : 'theme-vt-falling');
    const vt = document.startViewTransition(() => {
      applyTheme(to);
      // Robot + poster to their destination appearance before the new
      // snapshot is captured — the clipped reveal then recolours the
      // robot exactly at the front, and it stays locked to the theme
      // afterwards. Synchronous on purpose: a slow async callback
      // makes the browser skip the transition entirely.
      window.dispatchEvent(
        new CustomEvent('portfolio-theme-wave', {
          detail: { from, to, progress: 1, front: rising ? 0 : 1, rising },
        }),
      );
    });
    vt.finished.finally(() => {
      root.classList.remove('theme-vt-rising', 'theme-vt-falling');
      waving = false;
    });
    return to;
  }

  const vh = window.innerHeight || 1;

  // Strict sync: every visible element's transition delay is the exact
  // time the curtain front reaches its centre — nothing recolours
  // before the front arrives, and the short transition finishes just
  // after it passes. Text included, not just whole sections.
  // Only elements carrying their own theme-dependent colour/background/
  // border need syncing; everything else inherits the animated colour
  // from its parent. Far fewer transitions = a steady frame rate.
  // Fallback only (no View Transitions): sync EVERY visible element,
  // not a hand-picked subset — anything left out flips instantly and
  // recolours ahead of the front, which is exactly the bug this
  // replaces. Delay from the element's leading edge, not its centre.
  const blocks = document.querySelectorAll('body *:not(canvas)');
  const synced = [];
  blocks.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh || r.width === 0 || r.height === 0) return;
    const edge = Math.max(0, Math.min(1, (rising ? r.bottom : r.top) / vh));
    const eTarget = rising ? 1 - edge : edge;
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
