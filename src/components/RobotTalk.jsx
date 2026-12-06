import { useEffect, useState } from 'react';

const LINES = [
  'Open to roles & internships',
  'React 19 · TypeScript · TanStack Query',
  'Alexandria · EG · UTC+2',
];

const LINES_SM = ['Open to roles & internships', 'React 19 · TypeScript', 'Alexandria · UTC+2'];

/** The robot's speech: a mono line that types itself out while the robot nods on each new line. */
export default function RobotTalk({ className = '' }) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [phase, setPhase] = useState('type');
  const [still, setStill] = useState(false);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setStill(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setSmall(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (still) return;
    window.dispatchEvent(new Event('robot:speak'));
    const line = (small ? LINES_SM : LINES)[i % (small ? LINES_SM : LINES).length];
    let t;
    if (phase === 'type') {
      if (n < line.length) t = setTimeout(() => setN(n + 1), 42);
      else t = setTimeout(() => setPhase('hold'), 2400);
    } else if (phase === 'hold') {
      t = setTimeout(() => setPhase('erase'), 1400);
    } else if (n > 0) {
      t = setTimeout(() => setN(n - 1), 16);
    } else {
      setPhase('type');
      setI((i + 1) % LINES.length);
    }
    return () => clearTimeout(t);
  }, [i, n, phase, still]);

  const lines = small ? LINES_SM : LINES;
  return (
    <p className={'font-mono-code text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-[#9BA3B4] ' + className} aria-hidden="true">
      <span className="text-[#8E96A7]">$ </span>
      <span className="text-[#CEFF00]">{still ? lines[0] : lines[i % lines.length].slice(0, n)}</span>
      <i className="inline-block w-[6px] h-[11px] ml-1 align-[-1px] bg-[#CEFF00] animate-pulse" />
    </p>
  );
}
