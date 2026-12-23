import type { FretPosition } from '../../types/music';
import { INTERVALS } from '../../utils/intervals';
import { spelledScale } from '../../utils/scaleNames';
import { prettyNote } from '../../utils/dotLabels';
import { ROUND, ltr, shuffled, type Stage } from '../Practice/stages';

// ── Scales by ear: the path ──────────────────────────────────────────────────
// First the whole scale: Major or Minor. Then the scale and one note out of it,
// to be placed: which degree was it? A few to choose from, and more each stage.

export type Kind = 'major' | 'minor';
export const KIND: Record<Kind, string> = { major: 'Major', minor: 'Minor' };
const STEPS: Record<Kind, number[]> = { major: [0, 2, 4, 5, 7, 9, 11, 12], minor: [0, 2, 3, 5, 7, 8, 10, 12] };

export type StageId = 'kind' | 'triad' | 'five' | 'seven' | 'minor';
export const degree = (semis: number) => INTERVALS[semis].degree;

/** What is asked in the stages of one note: the scale, the degrees to choose
 *  from in semitones, and which of them are new. */
const ASKED: Record<Exclude<StageId, 'kind'>, { kind: Kind; options: number[]; fresh: number[] }> = {
  triad: { kind: 'major', options: [0, 4, 7], fresh: [] },
  five: { kind: 'major', options: [0, 2, 4, 7, 9], fresh: [2, 9] },
  seven: { kind: 'major', options: [0, 2, 4, 5, 7, 9, 11], fresh: [5, 11] },
  minor: { kind: 'minor', options: [0, 2, 3, 5, 7, 8, 10], fresh: [3, 8, 10] },
};
const row = (id: Exclude<StageId, 'kind'>) => { const s = ltr(ASKED[id].options.map(degree).join(' · ')); return { en: s, he: s }; };

export const STAGES: Stage<StageId>[] = [
  { id: 'kind', name: { en: 'Major or Minor', he: 'Major או Minor' }, line: { en: 'The whole scale, going up', he: 'הסולם כולו, מלמטה למעלה' } },
  { id: 'triad', name: { en: 'Which note?', he: 'איזה תו זה?' }, line: { en: 'One note of the scale: 1, 3 or 5', he: 'תו אחד מהסולם: 1, 3 או 5' } },
  { id: 'five', name: { en: 'Add the 2 and 6', he: 'מוסיפים את 2 ו-6' }, line: row('five') },
  { id: 'seven', name: { en: 'Add the 4 and 7', he: 'מוסיפים את 4 ו-7' }, line: row('seven') },
  { id: 'minor', name: { en: 'Now in Minor', he: 'עכשיו ב-Minor' }, line: row('minor') },
];
export const optionsOf = (stage: number) => { const { id } = STAGES[stage]; return id === 'kind' ? null : ASKED[id].options; };

/** One octave of a scale under one hand, from the root up. */
export interface Run { kind: Kind; line: FretPosition[]; labels: { degree: string; note: string }[] }
export interface Question {
  root: string;
  kind: Kind;
  /** The note to place, in semitones over the root; null when the scale itself is asked. */
  semis: number | null;
  runs: Record<Kind, Run>;
  /** The part of the neck both scales fit in, so it does not give the answer away. */
  from: number; to: number;
}

const NATURAL: Record<number, string> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };

export function runFrom(kind: Kind, root: string, home: FretPosition, open: readonly number[]): Run {
  // The hand's place: Major reaches a fret behind the root, Minor one further ahead.
  const last = home.fret + (kind === 'major' ? 2 : 3), at = open[home.string] + home.fret;
  let s = home.string;
  const line = STEPS[kind].map(up => {
    while (at + up - open[s] > last) s++;
    return { string: s, fret: at + up - open[s] };
  });
  const { notes } = spelledScale(root, kind);
  return { kind, line, labels: STEPS[kind].map((up, i) => ({ degree: up === 12 ? '1' : degree(up), note: prettyNote(notes[i % 7]) })) };
}

type Home = Omit<Question, 'kind' | 'semis'> & { chroma: number };

/** Every root on the two lowest strings, where the octave over it is one shape. */
export function homes(open: readonly number[]): Home[] {
  return [0, 1].flatMap(string => Array.from({ length: 8 }, (_, i) => i + 2).flatMap(fret => {
    const chroma = (open[string] + fret) % 12, root = NATURAL[chroma];
    if (!root) return [];
    const home = { string, fret };
    return [{ root, chroma, from: fret - 2, to: fret + 3, runs: { major: runFrom('major', root, home, open), minor: runFrom('minor', root, home, open) } }];
  }));
}

/** How many questions in a row stay on a root, so there is something to compare. */
const STAYS = [3, 3, 4];
let lastRoots: number[] = [];

export function makeRound(stage: number, open: readonly number[]): Question[] {
  const { id } = STAGES[stage];
  // Three roots, those the last round left out first.
  const picked: Home[] = [];
  for (const h of shuffled(homes(open)).sort((a, b) => Number(lastRoots.includes(a.chroma)) - Number(lastRoots.includes(b.chroma)))) {
    if (picked.length < STAYS.length && !picked.some(p => p.chroma === h.chroma)) picked.push(h);
  }
  lastRoots = picked.map(h => h.chroma);
  const on = STAYS.flatMap((n, i) => Array.from({ length: n }, () => i));
  const ask = <X,>(xs: X[], of: (x: X) => Pick<Question, 'kind' | 'semis'>) => xs.map((x, k): Question => {
    const { root, runs, from, to } = picked[on[k]];
    return { root, runs, from, to, ...of(x) };
  });
  const block = <X,>(xs: X[], i: number) => xs.filter((_x, k) => on[k] === i);

  if (id === 'kind') for (;;) {
    const minors = 4 + Math.floor(Math.random() * 3);
    const kinds = shuffled(Array.from({ length: ROUND }, (_, i): Kind => (i < minors ? 'minor' : 'major')));
    // Every root is heard both ways.
    if (STAYS.every((_, i) => new Set(block(kinds, i)).size === 2)) return ask(kinds, kind => ({ kind, semis: null }));
  }

  const { kind, options, fresh } = ASKED[id];
  const others = options.filter(o => !fresh.includes(o));
  for (;;) {
    // Six of the ten are the new notes; the rest are spread over those already known.
    const asked = fresh.flatMap(o => Array(6 / fresh.length).fill(o) as number[]);
    while (asked.length < ROUND) asked.push(...shuffled(others).slice(0, ROUND - asked.length));
    const order = shuffled(asked);
    // Never the same note twice running on one root.
    if (order.every((o, k) => k === 0 || on[k] !== on[k - 1] || o !== order[k - 1])) return ask(order, semis => ({ kind, semis }));
  }
}

/** Where a degree sits in the run. */
export const placeOf = (run: Run, semis: number) => STEPS[run.kind].indexOf(semis);
