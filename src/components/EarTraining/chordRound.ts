import { Note } from '@tonaljs/tonal';
import type { FretPosition } from '../../types/music';
import { familiarShape, findChordVoicings } from '../../utils/chordVoicings';
import { pickOne } from '../../utils/random';

// ── Chords by ear: the path ──────────────────────────────────────────────────
// Five stages from staying a while on each root to finding the Minor inside a
// progression. A round is ten questions; eight right at the first try open the
// next stage. Only Major and Minor, and never "which root was it", which would
// take perfect pitch.

export const ROUND = 10;
export const PASS = 8;

export type StageId = 'same' | 'roots' | 'neck' | 'two' | 'song';
export const STAGES: { id: StageId; name: { en: string; he: string }; line: { en: string; he: string } }[] = [
  { id: 'same',  name: { en: 'Root by root', he: 'שורש אחרי שורש' },  line: { en: 'A few times on each root', he: 'כמה פעמים על כל שורש' } },
  { id: 'roots', name: { en: 'Changing roots', he: 'שורש מתחלף' },     line: { en: 'Another root every time', he: 'שורש אחר בכל פעם' } },
  { id: 'neck',  name: { en: 'Along the neck', he: 'לאורך הצוואר' },   line: { en: 'Low, high and in other shapes', he: 'נמוך, גבוה ובצורות שונות' } },
  { id: 'two',   name: { en: 'Two in a row', he: 'שניים ברצף' },       line: { en: 'What was each one?', he: 'מה היה כל אחד?' } },
  { id: 'song',  name: { en: 'In a progression', he: 'בתוך מהלך' },    line: { en: 'Four chords, one of them Minor', he: 'ארבעה אקורדים, אחד מהם Minor' } },
];

export interface Sound { name: string; minor: boolean; shape: FretPosition[] }
export interface Question {
  sounds: Sound[];
  /** The same chord with the other third, note for note: what a wrong answer would sound like. */
  others: Sound[];
  /** Asked which of the sounds is the Minor one, rather than what each is. */
  which: boolean;
}

// A fourth apart, so any two neighbours follow each other well.
const ROOTS = ['B', 'E', 'A', 'D', 'G', 'C', 'F', 'Bb', 'Eb'];
const FIRST_ROOTS = ['E', 'A', 'D', 'G', 'C'];
/** The first stage: how many questions in a row stay on a root. */
const STAYS = [3, 3, 4];
let lastRoots: string[] = [];
const KEYS = ['C', 'G', 'D', 'A', 'F'];
/** Familiar progressions in Major with one Minor chord, by where it stands. */
const SONGS: string[][] = [
  ['vi IV I V', 'ii V I IV'],
  ['I vi IV V', 'I ii IV V', 'I iii IV V'],
  ['I V vi IV', 'I IV ii V', 'IV I vi V'],
  ['I V IV vi', 'IV V I vi', 'I IV V vi'],
];
const DEGREES: Record<string, string> = { I: '1P', ii: '2M', iii: '3M', IV: '4P', V: '5P', vi: '6M' };

const midis = (shape: FretPosition[], tuning: string[]) =>
  shape.map(p => (Note.midi(tuning[p.string]) ?? 0) + p.fret).sort((a, b) => a - b);

type Pair = { major: Sound; minor: Sound };

/** Shapes of a chord as Major and as Minor that differ in the third alone, so the
 *  ear has nothing else to go by. Lowest on the neck first. */
function pairs(root: string, tuning: string[]): Pair[] {
  const third = ((Note.chroma(root) ?? 0) + 4) % 12;
  const minors = findChordVoicings(`${root}m`, 8, tuning).map(shape => ({ shape, key: midis(shape, tuning).join() }));
  const found = findChordVoicings(root, 8, tuning).flatMap(shape => {
    const lowered = midis(shape, tuning).map(m => (m % 12 === third ? m - 1 : m)).sort((a, b) => a - b).join();
    // The one played in the same place: the finger on the 3 moves, the rest stay.
    const twin = minors.filter(m => m.key === lowered).sort((a, b) => stays(b.shape, shape) - stays(a.shape, shape))[0];
    return twin ? [pairOf(root, shape, twin.shape)] : [];
  });
  return found.length ? found : [pairOf(root, familiarShape(root, tuning), familiarShape(`${root}m`, tuning))];
}
const stays = (a: FretPosition[], b: FretPosition[]) => a.filter(p => b.some(q => q.string === p.string && q.fret === p.fret)).length;
const pairOf = (root: string, major: FretPosition[], minor: FretPosition[]): Pair => ({
  major: { name: root, minor: false, shape: major },
  minor: { name: `${root}m`, minor: true, shape: minor },
});

function shuffled<X>(xs: readonly X[]): X[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Ten items that go round a list evenly in a mixed order, no item twice in a row. */
function dealt<X>(xs: readonly X[]): X[] {
  const out: X[] = [];
  while (out.length < ROUND) {
    const next = shuffled(xs);
    if (xs.length > 1 && next[0] === out[out.length - 1]) next.push(next.shift()!);
    out.push(...next);
  }
  return out.slice(0, ROUND);
}

/** Major or Minor, ten times: four to six of each, never four alike in a row. */
function qualities(): boolean[] {
  const minors = 4 + Math.floor(Math.random() * 3);
  for (;;) {
    const out = shuffled(Array.from({ length: ROUND }, (_, i) => i < minors));
    if (!/(.)\1\1\1/.test(out.map(Number).join(''))) return out;
  }
}

const ask = (picked: { pair: Pair; minor: boolean }[]): Question => ({
  sounds: picked.map(p => (p.minor ? p.pair.minor : p.pair.major)),
  others: picked.map(p => (p.minor ? p.pair.major : p.pair.minor)),
  which: false,
});

export function makeRound(stage: StageId, tuning: string[]): Question[] {
  if (stage === 'same') {
    // The two roots the last round left out come first, so no round repeats another.
    const fresh = shuffled(FIRST_ROOTS.filter(r => !lastRoots.includes(r)));
    lastRoots = [...fresh, ...shuffled(FIRST_ROOTS.filter(r => lastRoots.includes(r)))].slice(0, STAYS.length);
    const on = STAYS.flatMap((n, i) => Array.from({ length: n }, () => i));
    const sound = lastRoots.map(root => pairs(root, tuning)[0]);
    // Every root is heard both ways: that is what there is to compare.
    for (;;) {
      const minors = qualities();
      if (STAYS.every((_, i) => new Set(minors.filter((_m, k) => on[k] === i)).size === 2)) return minors.map((minor, k) => ask([{ pair: sound[on[k]], minor }]));
    }
  }
  if (stage === 'roots' || stage === 'neck') {
    const roots = dealt(ROOTS);
    return qualities().map((minor, i) => {
      const all = pairs(roots[i], tuning);
      return ask([{ pair: stage === 'neck' ? pickOne(all) : all[0], minor }]);
    });
  }
  if (stage === 'two') {
    const kinds = dealt([[false, true], [true, false], [true, true], [false, false]]);
    const starts = dealt(ROOTS.map((_, i) => i).slice(1));
    return kinds.map((kind, i) => {
      // Up a fourth or down to the neighbour before it: both are moves songs make.
      const two = [ROOTS[starts[i] - 1], ROOTS[starts[i]]];
      if (Math.random() < 0.5) two.reverse();
      return ask(two.map((root, k) => ({ pair: pairs(root, tuning)[0], minor: kind[k] })));
    });
  }
  const places = dealt([0, 1, 2, 3]), keys = dealt(KEYS);
  return places.map((place, i) => ({
    sounds: pickOne(SONGS[place]).split(' ').map(degree => {
      const minor = degree === degree.toLowerCase();
      const name = Note.pitchClass(Note.transpose(`${keys[i]}4`, DEGREES[degree])) + (minor ? 'm' : '');
      return { name, minor, shape: familiarShape(name, tuning) };
    }),
    others: [], which: true,
  }));
}

/** `picks`: for each sound whether Minor was chosen; or the place chosen, when asked which. */
export const isRight = (q: Question, picks: (boolean | number)[]) =>
  q.which ? q.sounds[picks[0] as number].minor : q.sounds.every((s, i) => s.minor === picks[i]);

// ── What was reached ─────────────────────────────────────────────────────────

const STORE = 'scaleup_ear_chords';

/** The best round of every stage. */
export function loadBest(): number[] {
  let saved: unknown;
  try { saved = JSON.parse(localStorage.getItem(STORE) ?? '[]'); } catch { /* private mode */ }
  return STAGES.map((_, i) => (Array.isArray(saved) && typeof saved[i] === 'number' ? saved[i] : 0));
}
export function saveBest(best: number[]): void {
  try { localStorage.setItem(STORE, JSON.stringify(best)); } catch { /* private mode */ }
}
export const isOpen = (best: number[], i: number) => i === 0 || best[i - 1] >= PASS;
