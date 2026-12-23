import { Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { STANDARD_OPEN_MIDI } from './musicTheory';

// ── Positions ────────────────────────────────────────────────────────────────
// The five boxes a guitarist knows, for any scale: the hand stays in one place
// and every note of the scale is there, from the lowest string to the highest,
// with none skipped. They move with the root.

const mod = (n: number) => ((n % 12) + 12) % 12;

/** Semitones above the root at which the boxes start, for scales whose own notes don't settle it. */
const STARTS = { minor: [0, 2, 5, 7, 10], major: [2, 4, 7, 9, 11], pentatonic: [0, 3, 5, 7, 10], phrygian: [0, 3, 5, 7, 10] };

/** Where the boxes of a scale start. Two notes a semitone apart share one box. */
function starts(steps: number[]): number[] {
  const own = steps.filter(s => !steps.includes(mod(s - 1)));
  if (own.length === 5) return own;
  const has = (s: number) => steps.includes(s);
  return has(6) && has(7) && has(3) && !has(2) ? STARTS.pentatonic      // blues: the minor pentatonic's boxes
    : has(1) ? STARTS.phrygian : has(3) ? STARTS.minor : STARTS.major;
}

/** One box: the scale's notes in order, each on the string where the hand already is. */
function box(at: number, inScale: (midi: number) => boolean, open: readonly number[]): FretPosition[] {
  const out: FretPosition[] = [];
  let s = 0;
  for (let midi = open[0] + at; ; midi++) {
    if (!inScale(midi)) continue;
    while (s < open.length - 1 && midi - open[s] > at + 3 && midi - open[s + 1] >= Math.max(0, at - 1)) s++;
    const fret = midi - open[s];
    if (s === open.length - 1 && fret > at + 3) return out;
    out.push({ string: s, fret });
  }
}

/** The scale's five positions, lowest on the neck first. */
export function scaleBoxes(root: number, type: string, open: readonly number[] = STANDARD_OPEN_MIDI): FretPosition[][] {
  const steps = Scale.get(`C ${type}`).chroma.split('').flatMap((on, i) => (on === '1' ? [i] : []));
  if (!steps.length) return [];
  return starts(steps)
    .map(s => mod(root + s - open[0])).sort((a, b) => a - b)
    .map(at => box(at, midi => steps.includes(mod(midi - root)), open));
}
