/**
 * Light / dark theme with a bottom-up colour wave.
 *
 * Dark is the site's identity and the default. A first visit follows the
 * system preference (light system → light, anything else → dark); after
 * that the visitor's own choice is stored and wins. The inline script in
 * index.html applies the same rule before first paint, so there is never
 * a flash of the wrong theme.
 *
 * Switching runs one shared curtain (~620ms): a solid destination-
 * coloured curtain with a bright lime leading edge rises from the bottom
 * of the screen to the top while every block's colours cross-fade
 * with a delay based on its viewport position (bottom blocks first), and
 * the robot's materials repaint bottom-up in screen space on the same
 * clock via `portfolio-theme-wave` events. Reduced motion switches
 * instantly with no wave at all.
 */

export const THEME_KEY = 'portfolio-theme';
export const WAVE_MS = 620;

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

export function toggleTheme() {
  const from = currentTheme();
  const to = from === 'dark' ? 'light' : 'dark';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced || waving) {
    applyTheme(to);
    window.dispatchEvent(
      new CustomEvent('portfolio-theme-wave', { detail: { from, to, progress: 1 } }),
    );
    return to;
  }
  waving = true;
  const root = document.documentElement;
  const vh = window.innerHeight || 1;

  // One clock for curtain, robot and text: every visible element gets a
  // delay from its own viewport position, so colours repaint bottom-up
  // exactly as the curtain front passes them — text included, not just
  // whole sections flipping at once.
  const blocks = document.querySelectorAll(
    'header, main section, footer, header *, main section *, footer *',
  );
  blocks.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return; // off-screen: flip unseen
    const centre = (r.top + r.height / 2) / vh;
    const delay = Math.max(0, Math.min(1, 1 - centre)) * 0.26;
    el.style.setProperty('--theme-delay', `${delay.toFixed(3)}s`);
  });

  const band = document.createElement('div');
  band.className = `theme-wave-band to-${to}`;
  band.setAttribute('aria-hidden', 'true');
  document.body.appendChild(band);

  root.classList.add('theme-anim');
  applyTheme(to);

  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / WAVE_MS);
    // Curtain easing: decisive launch, clean settle at the top.
    const eased = p * p * (3 - 2 * p);
    band.style.transform = `translate3d(0, ${((1 - eased) * 146 - 46).toFixed(2)}vh, 0)`;
    window.dispatchEvent(
      new CustomEvent('portfolio-theme-wave', { detail: { from, to, progress: eased } }),
    );
    if (p < 1) {
      requestAnimationFrame(tick);
    } else {
      band.remove();
      root.classList.remove('theme-anim');
      blocks.forEach((el) => el.style.removeProperty('--theme-delay'));
      waving = false;
    }
  };
  requestAnimationFrame(tick);
  return to;
}
