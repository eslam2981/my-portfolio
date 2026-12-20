/**
 * Light / dark theme with a bottom-up colour wave.
 *
 * Dark is the site's identity and the default. A first visit follows the
 * system preference (light system → light, anything else → dark); after
 * that the visitor's own choice is stored and wins. The inline script in
 * index.html applies the same rule before first paint, so there is never
 * a flash of the wrong theme.
 *
 * Switching runs one shared wave: a soft lime-edged band sweeps from the
 * bottom of the screen to the top while every block's colours cross-fade
 * with a delay based on its viewport position (bottom blocks first), and
 * the robot's materials repaint bottom-up in screen space on the same
 * clock via `portfolio-theme-wave` events. Reduced motion switches
 * instantly with no wave at all.
 */

export const THEME_KEY = 'portfolio-theme';
export const WAVE_MS = 950;

let waving = false;

export function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#F3F5F7' : '#0A0C10');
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

  // Bottom blocks change first, top blocks last: the colour wave climbs
  // the screen instead of flipping everything at once.
  const blocks = document.querySelectorAll('header, main section, footer');
  blocks.forEach((el) => {
    const top = el.getBoundingClientRect().top;
    const delay = Math.max(0, Math.min(1, 1 - top / vh)) * 0.42;
    el.style.setProperty('--theme-delay', `${delay.toFixed(3)}s`);
  });

  const band = document.createElement('div');
  band.className = 'theme-wave-band';
  band.setAttribute('aria-hidden', 'true');
  document.body.appendChild(band);

  root.classList.add('theme-anim');
  applyTheme(to);

  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / WAVE_MS);
    // Ease the front so it leaves the bottom gently and settles at the top.
    const eased = 1 - Math.pow(1 - p, 3);
    band.style.transform = `translate3d(0, ${((1 - eased) * 118 - 24).toFixed(2)}vh, 0)`;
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
