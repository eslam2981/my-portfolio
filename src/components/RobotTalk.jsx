import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';

const LINE_KEYS = ['robotTalk1', 'robotTalk2', 'robotTalk3'];
const LINE_KEYS_SM = ['robotTalk1', 'robotTalk2s', 'robotTalk3s'];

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
  const { t, isArabic, language } = useLanguage();
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const small = useMedia('(max-width: 640px)');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- t is keyed by language
  const lines = useMemo(() => (small ? LINE_KEYS_SM : LINE_KEYS).map((key) => t(key)), [small, language]);
  const [state, setState] = useState({ i: 0, n: 0, phase: 'type' });

  useEffect(() => {
    if (still) return;
    const { i, n, phase } = state;
    const line = lines[i % lines.length];
    // Arabic letters join within a word, so type whole words, not characters.
    const units = isArabic ? line.split(' ').length : line.length;
    let delay;
    let next;
    if (phase === 'type') {
      if (n < units) [delay, next] = [isArabic ? 260 : 42, { i, n: n + 1, phase }];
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
  }, [state, still, lines, isArabic]);

  return (
    <p className={'font-mono-code text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-[#9BA3B4] ' + className} aria-hidden="true">
      <span className="text-[#8E96A7]">$ </span>
      <span className="text-[#CEFF00]">{still ? lines[0] : isArabic
        ? lines[state.i % lines.length].split(' ').slice(0, state.n).join(' ')
        : lines[state.i % lines.length].slice(0, state.n)}</span>
      <i className="inline-block w-[6px] h-[11px] ms-1 align-[-1px] bg-[#CEFF00] animate-pulse" />
    </p>
  );
}
