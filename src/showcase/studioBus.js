/**
 * studioBus — tiny pub/sub between the DOM and the single studio canvas.
 * The canvas sits behind the page with pointer-events: none, so all 3D hover/focus
 * is driven by the DOM: list rows / focus card set the active skill here, the
 * canvas highlights the matching bubble + strand. Beats (work laptop index,
 * principles plate index) flow the other way: the canvas emits them as scroll
 * crosses them, and the DOM (e.g. the Principles accordion) follows.
 * No allocations on the hot path: listeners are plain arrays, events are objects.
 */
const listeners = { skill: [], beat: [] };

export function onSkill(fn) {
  listeners.skill.push(fn);
  return () => {
    const i = listeners.skill.indexOf(fn);
    if (i >= 0) listeners.skill.splice(i, 1);
  };
}

export function emitSkill(id) {
  for (let i = 0; i < listeners.skill.length; i++) listeners.skill[i](id);
}

export function onBeat(fn) {
  listeners.beat.push(fn);
  return () => {
    const i = listeners.beat.indexOf(fn);
    if (i >= 0) listeners.beat.splice(i, 1);
  };
}

/** section: 'work' | 'capabilities' | 'principles' | 'about' | 'contact', index: beat index */
export function emitBeat(section, index) {
  for (let i = 0; i < listeners.beat.length; i++) listeners.beat[i](section, index);
}
