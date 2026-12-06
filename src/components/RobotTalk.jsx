import { useEffect, useState } from 'react';

const LINES = [
  'Open to roles & internships',
  'React 19 · TypeScript · TanStack Query',
  'Alexandria · EG · UTC+2',
];

const LINES_SM = ['Open to roles & internships', 'React 19 · TypeScript', 'Alexandria · UTC+2'];

function useMedia(query) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

/** A mono line that types itself out, holds, erases, then moves to the next line. */
export default function RobotTalk({ className = '' }) {
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const small = useMedia('(max-width: 640px)');
  const lines = small ? LINES_SM : LINES;
  const [state, setState] = useState({ i: 0, n: 0, phase: 'type' });

  useEffect(() => {
    if (still) return;
    const { i, n, phase } = state;
    const line = lines[i % lines.length];
    let delay;
    let next;
    if (phase === 'type') {
      if (n < line.length) [delay, next] = [42, { i, n: n + 1, phase }];
      else [delay, next] = [2400, { i, n, phase: 'hold' }];
    } else if (phase === 'hold') {
      [delay, next] = [1400, { i, n, phase: 'erase' }];
    } else if (n > 0) {
      [delay, next] = [16, { i, n: n - 1, phase }];
    } else {
      [delay, next] = [120, { i: (i + 1) % lines.length, n: 0, phase: 'type' }];
    }
    const t = setTimeout(() => setState(next), delay);
    return () => clearTimeout(t);
  }, [state, still, lines]);

  return (
    <p className={'font-mono-code text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-[#9BA3B4] ' + className} aria-hidden="true">
      <span className="text-[#8E96A7]">$ </span>
      <span className="text-[#CEFF00]">{still ? lines[0] : lines[state.i % lines.length].slice(0, state.n)}</span>
      <i className="inline-block w-[6px] h-[11px] ml-1 align-[-1px] bg-[#CEFF00] animate-pulse" />
    </p>
  );
}
