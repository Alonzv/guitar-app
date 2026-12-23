import { useCallback, useEffect, useRef, useState } from 'react';
import { chime } from '../../practice/feedback';
import { recordSolved } from '../../practice/daily';
import { shake } from '../../motion';
import { PASS, ROUND } from './stages';

// ── A round ──────────────────────────────────────────────────────────────────
// The rules every ear path shares: ten questions with an end to them, and a
// missed one comes back once, three questions on. Only first tries count.

export type Mark = 'right' | 'wrong' | 'fixed' | null;
interface Turn<Q> { q: Q; of: number; again?: boolean }

/** `Miss` is whatever the end screen needs to say what was confused. */
export function useRound<Q, Miss>(make: () => Q[], onFinish: (score: number) => void) {
  const [turns, setTurns] = useState<Turn<Q>[]>(() => make().map((q, of) => ({ q, of })));
  const [at, setAt] = useState(0);
  const [marks, setMarks] = useState<Mark[]>(() => Array(ROUND).fill(null));
  const [missed, setMissed] = useState<Miss[]>([]);
  const [over, setOver] = useState(false);
  const { q, of, again } = turns[at];
  const score = marks.filter(m => m === 'right').length;

  const answer = (ok: boolean, area: Element | null, miss: Miss[]) => {
    setMarks(m => m.map((x, k) => (k === of ? (again ? (ok ? 'fixed' : x) : ok ? 'right' : 'wrong') : x)));
    if (ok) { recordSolved(); return; }
    navigator.vibrate?.(30);
    shake(area);
    if (again) return;
    setMissed(m => [...m, ...miss]);
    setTurns(ts => [...ts.slice(0, at + 4), { q, of, again: true }, ...ts.slice(at + 4)]);
  };
  /** The question that comes now, or null when the round is over. */
  const next = (): Q | null => {
    if (at + 1 < turns.length) { setAt(at + 1); return turns[at + 1].q; }
    setOver(true);
    onFinish(score);
    if (score >= PASS) chime();
    return null;
  };
  return { q, of, again: !!again, last: at + 1 >= turns.length, marks, missed, over, score, answer, next };
}

/** Sounds one after another, and says which of them is heard now. Everything
 *  stops when the screen goes. */
export function useSequence() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [sounding, setSounding] = useState<number | null>(null);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);
  const hush = useCallback(() => { clear(); setSounding(null); }, []);
  const run = useCallback((sounds: (() => void)[], gap: number, wait = 0) => {
    clear();
    setSounding(null);
    sounds.forEach((sound, i) => {
      timers.current.push(setTimeout(sound, wait + i * gap));
      timers.current.push(setTimeout(() => setSounding(i), wait + 300 + i * gap));
    });
    timers.current.push(setTimeout(() => setSounding(null), wait + 300 + sounds.length * gap));
  }, []);
  return { sounding, run, hush };
}
