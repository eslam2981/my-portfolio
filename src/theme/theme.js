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
 * fallback for browsers without View Transitions. The robot canvas
 * itself is lifted into a live top-layer host
 * above the snapshots, so it keeps roaming through the switch and
 * its shader recolours it as the front passes; afterwards it stays
 * locked to the new theme wherever it roams.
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
  const applied = document.documentElement.dataset.theme;
  if (applied === 'light' || applied === 'dark') return applied;
  // Same rule as the pre-paint script in index.html, so the entrance
  // poster can never disagree with the theme about to be applied.
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* storage unavailable */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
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

// cubic-bezier(0.42, 0, 0.58, 1) — the exact easing of the clip
// keyframes in index.css, so the robot shader and the luminous edge
// track the curtain front precisely rather than approximately.
function curtainEase(x) {
  const t = Math.max(0, Math.min(1, x));
  let u = t;
  for (let i = 0; i < 5; i += 1) {
    const xu = 3 * (1 - u) * (1 - u) * u * 0.42 + 3 * (1 - u) * u * u * 0.58 + u * u * u;
    const dx = 3 * (1 - u) * (1 - u) * 0.42 + 6 * (1 - u) * u * 0.16 + 3 * u * u * 0.42;
    if (dx === 0) break;
    u -= (xu - t) / dx;
  }
  return 3 * (1 - u) * u * u + u * u * u;
}

// --- Destination-theme clone curtain -------------------------------------
// A View Transition snapshot would freeze the live robot for the whole
// switch (its overlay paints above every top-layer element), so the
// curtain is a live shadow-DOM clone of the page wearing the
// destination theme, clipped to the region the front has passed. The
// real page stays in the old theme underneath, the robot canvas and
// the luminous edge ride above the clone, and everything is removed
// the moment the front completes.
let cloneStyles = null;
// Serialising every stylesheet is the one expensive step of building
// the destination clone; pay it in idle time after load, never on
// the toggle click, so the curtain starts with no hitch.
if (typeof window !== 'undefined') {
  const warm = () => { try { destinationStyles(); } catch { /* retry on toggle */ } };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 2500 });
  else window.setTimeout(warm, 1200);
}
function destinationStyles() {
  if (cloneStyles) return cloneStyles;
  let css = '';
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) css += `${rule.cssText}\n`;
    } catch { /* cross-origin sheet (fonts): families already loaded */ }
  }
  css = css
    .replace(/::view-transition[^{]*\{[^}]*\}/g, '')
    .replace(/:root(?=[\s.[:>,+~{])/g, ':host')
    .replace(/\bhtml((?:\[[^\]]+\]|\.[\w-]+)+)/g, ':host($1)')
    .replace(/\bhtml\b/g, ':host')
    .replace(/(^|[\s,>+~])body((?:\[[^\]]+\]|\.[\w-]+)+)/g, '$1.theme-clone-root$2')
    .replace(/(^|[\s,>+~])body(?=[\s.[:>,+~{])/g, '$1.theme-clone-root');
  try {
    cloneStyles = new CSSStyleSheet();
    cloneStyles.replaceSync(css);
  } catch {
    cloneStyles = css;
  }
  return cloneStyles;
}

function buildDestinationClone(to) {
  const source = document.getElementById('root');
  if (!source) throw new Error('no root');
  const rootEl = document.documentElement;
  const host = document.createElement('div');
  host.className = `theme-clone-host ${rootEl.className}`;
  host.classList.toggle('dark', to === 'dark');
  host.setAttribute('aria-hidden', 'true');
  host.lang = rootEl.lang;
  host.dir = rootEl.dir;
  host.dataset.theme = to;
  if (rootEl.dataset.scrollDir) host.dataset.scrollDir = rootEl.dataset.scrollDir;
  const shadow = host.attachShadow({ mode: 'open' });
  const styles = destinationStyles();
  if (typeof styles === 'string') {
    const style = document.createElement('style');
    style.textContent = styles;
    shadow.appendChild(style);
  } else {
    shadow.adoptedStyleSheets = [styles];
  }
  const cloneRoot = document.createElement('div');
  cloneRoot.className = `theme-clone-root ${document.body.className}`;
  cloneRoot.style.width = `${rootEl.clientWidth}px`;
  cloneRoot.style.minHeight = `${rootEl.scrollHeight}px`;
  // The clone is a still of the destination theme: freeze its CSS
  // animations and drop backdrop blur, the two things that made the
  // clipped layer repaint expensively every frame of the switch.
  const freeze = document.createElement('style');
  freeze.textContent = '.theme-clone-root *, .theme-clone-root *::before, .theme-clone-root *::after {'
    + ' animation-play-state: paused !important; transition: none !important;'
    + ' backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }';
  shadow.appendChild(freeze);
  const cloneScroll = document.createElement('div');
  const clone = /** @type {HTMLElement} */ (source.cloneNode(true));
  clone.removeAttribute('id');
  clone.querySelectorAll('script, canvas, iframe, video, dialog, [data-robot-overlay], .theme-curtain-edge, [role="dialog"]')
    .forEach((el) => el.remove());
  clone.querySelectorAll('.fixed').forEach((el) => { if (el.tagName !== 'HEADER') el.remove(); });
  // Prune far-offscreen sections to spacers: the clone only ever
  // shows the viewport, and laying out five full sections in a
  // shadow tree was the remaining hitch on the toggle click.
  const vh = window.innerHeight || 1;
  const origSections = source.querySelectorAll('main > section, footer');
  const cloneSections = clone.querySelectorAll('main > section, footer');
  cloneSections.forEach((section, i) => {
    const rect = origSections[i]?.getBoundingClientRect();
    if (!rect || (rect.bottom > -vh * 0.3 && rect.top < vh * 1.3)) return;
    const spacer = document.createElement('div');
    spacer.style.height = `${rect.height}px`;
    spacer.setAttribute('aria-hidden', 'true');
    section.replaceWith(spacer);
  });
  const poster = clone.querySelector('img.robot-poster');
  if (poster) /** @type {HTMLImageElement} */ (poster).src = posterForTheme(to);
  const originals = source.querySelectorAll('input, textarea, select');
  const copies = clone.querySelectorAll('input, textarea, select');
  copies.forEach((copy, i) => {
    const original = originals[i];
    if (!original) return;
    const copyEl = /** @type {HTMLInputElement} */ (copy);
    const originalEl = /** @type {HTMLInputElement} */ (original);
    copyEl.value = originalEl.value;
    if ('checked' in copyEl) copyEl.checked = originalEl.checked;
  });
  cloneScroll.appendChild(clone);
  cloneRoot.appendChild(cloneScroll);
  shadow.appendChild(cloneRoot);
  return { host, cloneRoot, cloneScroll, header: clone.querySelector('header') };
}

// Transform-only reveal: the clone host slides one way while its
// content counter-slides, so the destination theme is uncovered
// exactly behind the front with both layers GPU-composited — no
// clip-path repaint of a full-page layer every frame, which was
// the light lag during the switch.
function curtainRevealKeyframes(rising) {
  const hostFrames = [];
  const cloneFrames = [];
  for (let i = 0; i <= 20; i += 1) {
    const p = i / 20;
    const eased = curtainEase(p);
    const front = rising ? 1 - eased : eased;
    const hostY = rising ? front * 100 : (front - 1) * 100;
    hostFrames.push({ transform: `translate3d(0, ${hostY.toFixed(2)}vh, 0)`, offset: p });
    cloneFrames.push({ transform: `translate3d(0, ${(-hostY).toFixed(2)}vh, 0)`, offset: p });
  }
  return { hostFrames, cloneFrames };
}

// The travelling front itself: layered luminous waves, not a ruler.
// Three offset wave strokes (wide blurred glow, mid ribbon, bright
// core) drift sideways at different speeds while a soft haze breathes
// around them, so the edge reads as living light with an organic,
// uneven crest — the split stays exact underneath it.
function buildCurtainEdge(rising) {
  const edge = document.createElement('div');
  edge.className = `theme-curtain-edge ${rising ? 'rising' : 'falling'}`;
  edge.setAttribute('aria-hidden', 'true');
  edge.innerHTML = `
  <svg viewBox="0 0 1440 140" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="tce-haze" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#CEFF00" stop-opacity="0"/>
        <stop offset="0.38" stop-color="#CEFF00" stop-opacity="0.10"/>
        <stop offset="0.5" stop-color="#F4FFC4" stop-opacity="0.22"/>
        <stop offset="0.62" stop-color="#CEFF00" stop-opacity="0.10"/>
        <stop offset="1" stop-color="#CEFF00" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="tce-core" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#CEFF00" stop-opacity="0"/>
        <stop offset="0.16" stop-color="#CEFF00" stop-opacity="0.55"/>
        <stop offset="0.38" stop-color="#FFFFFF" stop-opacity="0.95"/>
        <stop offset="0.55" stop-color="#CEFF00" stop-opacity="0.7"/>
        <stop offset="0.76" stop-color="#FFFFFF" stop-opacity="0.85"/>
        <stop offset="0.92" stop-color="#CEFF00" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#CEFF00" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect class="tce-haze" x="-240" y="0" width="1920" height="140" fill="url(#tce-haze)"/>
    <path class="tce-wave tce-glow" fill="none" stroke="#CEFF00" stroke-width="16" stroke-linecap="round"
      d="M-240 74 C -60 52, 120 92, 300 70 S 660 48, 840 74 S 1200 96, 1380 68 S 1620 54, 1680 66"/>
    <path class="tce-wave tce-ribbon" fill="none" stroke="#DFFF6A" stroke-width="5" stroke-linecap="round"
      d="M-240 66 C -40 88, 160 50, 360 72 S 700 94, 900 64 S 1240 46, 1440 76 S 1640 88, 1680 78"/>
    <path class="tce-wave tce-core" fill="none" stroke="url(#tce-core)" stroke-width="2.4" stroke-linecap="round"
      d="M-240 70 C -80 58, 100 84, 280 66 S 620 52, 820 78 S 1180 92, 1360 62 S 1600 58, 1680 72"/>
  </svg>`;
  return edge;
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

  // Real clip split with a live robot: the destination-theme clone
  // is clipped to the region the front has passed, the old theme
  // stays underneath ahead of it, and the robot canvas (z-45) plus
  // the luminous edge ride above the clone (z-44) so the robot keeps
  // roaming and recolours in its shader as the front passes.
  try {
    const { host, cloneRoot, cloneScroll, header } = buildDestinationClone(to);
    const edge = buildCurtainEdge(rising);
    edge.style.transform = `translate3d(0, ${rising ? 100 : 0}vh, 0)`;
    host.style.transform = `translate3d(0, ${rising ? 100 : -100}vh, 0)`;
    cloneRoot.style.transform = `translate3d(0, ${rising ? -100 : 100}vh, 0)`;
    document.body.append(host, edge);
    const syncScroll = () => {
      const y = window.scrollY || 0;
      cloneScroll.style.transform = `translate3d(0, ${-y}px, 0)`;
      if (header) header.style.transform = `translate3d(0, ${y}px, 0)`;
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    void host.offsetHeight;
    window.dispatchEvent(
      new CustomEvent('portfolio-theme-wave', {
        detail: { from, to, progress: 0, front: rising ? 1 : 0, rising, clone: true },
      }),
    );
    const startedAt = performance.now();
    const { hostFrames, cloneFrames } = curtainRevealKeyframes(rising);
    const clipAnim = host.animate(hostFrames, {
      duration: WAVE_MS, easing: 'linear', fill: 'both',
    });
    cloneRoot.animate(cloneFrames, {
      duration: WAVE_MS, easing: 'linear', fill: 'both',
    });
    edge.animate(
      Array.from({ length: 21 }, (_, i) => {
        const p = i / 20;
        const eased = curtainEase(p);
        const front = rising ? 1 - eased : eased;
        return {
          transform: `translate3d(0, ${(front * 100).toFixed(2)}vh, 0)`,
          opacity: p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1,
          offset: p,
        };
      }),
      { duration: WAVE_MS, easing: 'linear', fill: 'both' },
    );
    let raf = 0;
    const clock = (now) => {
      const p = Math.min(1, (now - startedAt) / WAVE_MS);
      const eased = curtainEase(p);
      window.dispatchEvent(
        new CustomEvent('portfolio-theme-wave', {
          detail: { from, to, progress: eased, front: rising ? 1 - eased : eased, rising, clone: true },
        }),
      );
      if (p < 1) raf = requestAnimationFrame(clock);
    };
    raf = requestAnimationFrame(clock);
    clipAnim.finished.finally(() => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', syncScroll);
      // Settle with transitions suppressed: dozens of elements carry
      // transition-colors, and flipping the theme under the clone
      // would otherwise animate their text from the old colour for
      // a visible moment after the clone lifts — the flash Soly saw.
      root.classList.add('theme-settle');
      applyTheme(to);
      // `snapshot` flushes the destination poster synchronously, so
      // removing the clone cannot flash the old poster for a frame.
      window.dispatchEvent(
        new CustomEvent('portfolio-theme-wave', {
          detail: { from, to, progress: 1, front: rising ? 0 : 1, rising, snapshot: true },
        }),
      );
      host.remove();
      edge.remove();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        root.classList.remove('theme-settle');
      }));
      waving = false;
    });
    return to;
  } catch {
    document.querySelector('.theme-clone-host')?.remove();
    document.querySelector('.theme-curtain-edge')?.remove();
    // Clone unavailable: fall through to the per-element curtain.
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
    /** @type {HTMLElement} */ (el).style.setProperty('--theme-delay', `${delay.toFixed(3)}s`);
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
    const eased = curtainEase(p);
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
