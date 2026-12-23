import type { FretPosition } from '../../types/music';
import { INTERVALS, intervalPlaces, type Place } from '../../utils/intervals';
import { ROUND, shuffled, type Stage } from '../Practice/stages';

// ── Intervals by ear: the path ───────────────────────────────────────────────
// A home note, and one note over it. The first stage has only the 3 and the 5;
// every stage after it adds one more, which is then asked a little more often.

/** The distances in the order they are learned, in semitones. */
const LEARNED = [4, 7, 5, 3, 9, 10];
const adds = (semis: number) => INTERVALS[semis];
/** Keeps a flat on the left of its number inside a Hebrew line. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

export type StageId = 'first' | 'fourth' | 'minor' | 'sixth' | 'seventh';
const more = (id: StageId, semis: number): Stage<StageId> => ({
  id, name: { en: `Add the ${adds(semis).degree}`, he: `מוסיפים את ${ltr(adds(semis).degree)}` }, line: { en: adds(semis).en, he: adds(semis).en },
});
export const STAGES: Stage<StageId>[] = [
  { id: 'first', name: { en: '3 or 5', he: '3 או 5' }, line: { en: 'Major 3rd · Perfect 5th', he: 'Major 3rd · Perfect 5th' } },
  more('fourth', 5), more('minor', 3), more('sixth', 9), more('seventh', 10),
];

/** What can be answered in a stage, from the closest to the widest. */
export const optionsOf = (stage: number) => LEARNED.slice(0, stage + 2).sort((a, b) => a - b);

export interface Question {
  semis: number;
  /** The home note's letter. */
  root: string;
  /** Home and the note over it, for every answer there is: only the second note moves. */
  shapes: Record<number, FretPosition[]>;
  /** The part of the neck all of them fit in, so it does not give the answer away. */
  from: number; to: number;
}

const NATURAL: Record<number, string> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
/** Where a home note is comfortable to hear, with room over it. */
const RANGE = { guitar: [43, 57], bass: [31, 45] } as const;

type Home = Omit<Question, 'semis'> & { chroma: number };

/** The home notes from which every answer of the stage is under one hand. */
export function homes(options: number[], open: readonly number[]): Home[] {
  const [low, high] = open.length === 4 ? RANGE.bass : RANGE.guitar;
  const over = options.map(semis => new Map(intervalPlaces(semis, 12, open).map(([a, b]) => [`${a.string}:${a.fret}`, [a, b] as [Place, Place]])));
  return [...over[0]].flatMap(([key, [home]]) => {
    const midi = open[home.string] + home.fret, root = NATURAL[midi % 12];
    const all = over.map(m => m.get(key));
    if (!root || midi < low || midi > high || all.some(p => !p)) return [];
    const frets = all.flatMap(p => p!.map(x => x.fret)), from = Math.max(0, Math.min(...frets) - 1), to = Math.max(...frets, from + 4);
    if (to - from > 5) return [];
    return [{ root, chroma: midi % 12, from, to, shapes: Object.fromEntries(options.map((semis, i) => [semis, all[i]!])) }];
  });
}

/** How many questions in a row stay on a home note: longer at first, till it settles. */
const staysOf = (stage: number) => (stage === 0 ? [3, 3, 4] : [2, 2, 2, 2, 2]);

let lastHomes: number[] = [];

export function makeRound(stage: number, open: readonly number[]): Question[] {
  const options = optionsOf(stage), stays = staysOf(stage);
  // One place for each home note, those the last round left out first.
  const picked: Home[] = [];
  for (const h of shuffled(homes(options, open)).sort((a, b) => Number(lastHomes.includes(a.chroma)) - Number(lastHomes.includes(b.chroma)))) {
    if (picked.length < stays.length && !picked.some(p => p.chroma === h.chroma)) picked.push(h);
  }
  lastHomes = picked.map(h => h.chroma);
  const on = stays.flatMap((n, i) => Array.from({ length: n }, () => i));

  // Everything is asked about as often, and the new one at least three times.
  const newest = LEARNED[stage + 1], others = options.filter(o => o !== newest);
  for (;;) {
    const fresh = stage === 0 ? 4 + Math.floor(Math.random() * 3) : 3;
    const rest: number[] = [];
    while (rest.length < ROUND - fresh) rest.push(...shuffled(others));
    const asked = shuffled([...Array.from({ length: fresh }, () => newest), ...rest.slice(0, ROUND - fresh)]);
    // Every home note is heard with two different ones over it: that is what there is to compare.
    if (stays.every((_, i) => new Set(asked.filter((_a, k) => on[k] === i)).size > 1)) {
      return asked.map((semis, k) => { const { root, shapes, from, to } = picked[on[k]]; return { semis, root, shapes, from, to }; });
    }
  }
}

/** A chord made of the two notes, so the dots carry the labels and colours they
 *  have everywhere in the app: C with an E over it is the 1 and the 3 of C. */
const AS_CHORD: Record<number, string> = { 3: 'm', 4: '', 5: 'sus4', 7: '5', 9: '6', 10: '7' };
export const chordOf = (root: string, semis: number) => root + AS_CHORD[semis];
