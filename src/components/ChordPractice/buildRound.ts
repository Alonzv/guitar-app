import { Note } from '@tonaljs/tonal';
import type { FretPosition } from '../../types/music';
import { prettyNote } from '../../utils/dotLabels';
import { INTERVALS } from '../../utils/intervals';
import { pickOne } from '../../utils/random';
import { ROUND, ltr, shuffled, type Stage } from '../Practice/stages';

// ── Building chords: the path ────────────────────────────────────────────────
// A chord on the neck with a note missing, to be put in by name. First the 3 of
// Major chords, in the end every note from the chord's name alone.

export type StageId = 'third' | 'thirds' | 'any' | 'sevenths' | 'whole';
export const STAGES: Stage<StageId>[] = [
  { id: 'third', name: { en: 'The 3 in Major', he: 'ה-3 ב-Major' }, line: { en: 'One note is missing: the 3', he: 'חסר תו אחד: ה-3' } },
  { id: 'thirds', name: { en: '3 or ♭3', he: `3 או ${ltr('♭3')}` }, line: { en: 'Major or Minor', he: 'Major או Minor' } },
  { id: 'any', name: { en: 'Any note missing', he: 'כל תו יכול להיות החסר' }, line: { en: '1, 3 or 5', he: '1, 3 או 5' } },
  { id: 'sevenths', name: { en: 'Chords with a 7', he: 'אקורדים עם 7' }, line: { en: '7 · maj7 · m7', he: ltr('7 · maj7 · m7') } },
  { id: 'whole', name: { en: 'The whole chord', he: 'אקורד שלם' }, line: { en: 'Only its name is given', he: 'מקבלים רק את השם' } },
];

type Quality = 'Major' | 'Minor' | '7' | 'maj7' | 'm7';
/** Semitones over the root, lowest degree first. */
const TONES: Record<Quality, number[]> = { Major: [0, 4, 7], Minor: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10] };
const SEVENTHS: Quality[] = ['7', 'maj7', 'm7'];
const ROOTS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'B'];

/** What is offered in place of a missing note: the note and its likely mix-ups. */
const OFFERED: Record<number, number[]> = { 0: [0, 2, 10, 11], 3: [2, 3, 4, 5], 4: [2, 3, 4, 5], 7: [5, 6, 7, 9], 10: [8, 9, 10, 11], 11: [8, 9, 10, 11] };
/** For a whole chord the same eight notes whatever it is, both 3s and both 7s among them. */
const OFFERED_WHOLE = [0, 2, 3, 4, 5, 7, 10, 11];

export interface Tone { semis: number; degree: string; note: string; pos: FretPosition }
export interface Option { semis: number; note: string }
export interface Question {
  root: string; quality: Quality;
  /** "C Major", "Cmaj7"; its root is a question mark while the root is what is missing. */
  name: string; asked: string;
  tones: Tone[];
  /** Which of the tones are missing, as indexes. */
  missing: number[];
  options: Option[];
  /** The part of the neck every answer fits in. */
  from: number; to: number;
}

/** Shapes with each tone once: the strings, and on each of them which tone and how
 *  many octaves up. Triads stand 1-3-5; sevenths are the shapes everybody plays. */
type Layout = [string: number, tone: number, octave: number][];
const triad = (s: number): Layout => [[s, 0, 0], [s + 1, 1, 0], [s + 2, 2, 0]];
const LAYOUTS = {
  guitar: { 3: [0, 1, 2, 3].map(triad), 4: [[[1, 0, 0], [2, 2, 0], [3, 3, 0], [4, 1, 1]], [[2, 0, 0], [3, 2, 0], [4, 3, 0], [5, 1, 1]], [[0, 0, 0], [2, 3, 0], [3, 1, 1], [4, 2, 1]]] as Layout[] },
  bass: { 3: [0, 1].map(triad), 4: [[[0, 0, 0], [1, 2, 0], [2, 3, 0], [3, 1, 1]]] as Layout[] },
};

/** A note over the root, by the name a guitarist would use for it. */
function spell(root: string, semis: number): string {
  const strict = Note.transpose(root, INTERVALS[semis].tonal);
  return prettyNote(/^([A-G](##|bb)|[EB]#|[FC]b)$/.test(strict) ? Note.simplify(strict) : strict);
}

/** From a tone to an offered note, the short way round. */
export const step = (from: number, to: number) => ((to - from + 18) % 12) - 6;

/** The tone a wrong note was put in place of: the one missing, or the nearest. */
export const slotOf = (tones: number[], missing: number[], picked: number) =>
  [...missing].sort((a, b) => Math.abs(step(tones[a], picked)) - Math.abs(step(tones[b], picked)))[0];

function build(root: string, quality: Quality, missing: number[], whole: boolean, open: readonly number[]): Question {
  const semis = TONES[quality], chroma = Note.chroma(root)!;
  const offered = whole ? OFFERED_WHOLE : OFFERED[semis[missing[0]]];
  const layouts = LAYOUTS[open.length === 4 ? 'bass' : 'guitar'][semis.length as 3 | 4];
  const wrong = offered.filter(o => !semis.includes(o)).map(o => ({ slot: slotOf(semis, missing, o), o }));
  const upTo = (last: number) => layouts.flatMap(layout => [0, 12].flatMap(up => {
    const low = open[layout[0][0]], home = low + ((chroma - low % 12 + 12) % 12) + up;
    const at = layout.map(([string, tone, octave]) => ({ tone, pos: { string, fret: home + semis[tone] + 12 * octave - open[string] } }));
    // Room on the string for every wrong answer too, so a mistake can be shown.
    const frets = at.flatMap(({ tone, pos }) => [pos.fret, ...wrong.filter(w => w.slot === tone).map(w => pos.fret + step(semis[tone], w.o))]);
    const lo = Math.min(...frets), hi = Math.max(...frets);
    return lo < 1 || hi > last || home < low + 2 ? [] : [{ at, from: lo - 1, to: Math.max(hi, lo + 3) }];
  }));
  const near = upTo(14), found = near.length ? near : upTo(17);
  const { at, from, to } = pickOne(found);
  const tones = at.sort((a, b) => a.tone - b.tone).map(({ tone, pos }): Tone => ({ semis: semis[tone], degree: INTERVALS[semis[tone]].degree, note: spell(root, semis[tone]), pos }));
  const suffix = quality === 'Major' || quality === 'Minor' ? ` ${quality}` : quality;
  const options = offered.map(o => ({ semis: o, note: spell(root, o) }));
  return {
    root, quality, tones, missing, from, to,
    name: prettyNote(root) + suffix, asked: (missing[0] === 0 && !whole ? '?' : prettyNote(root)) + suffix,
    // Four are mixed, so the place says nothing; eight stand in the order of the notes.
    options: whole ? options.sort((a, b) => (a.semis + chroma) % 12 - (b.semis + chroma) % 12) : shuffled(options),
  };
}

/** Ten in a mixed order that go round the list evenly. */
const spread = <X,>(xs: readonly X[]): X[] => {
  const out: X[] = [];
  while (out.length < ROUND) out.push(...shuffled(xs));
  return out.slice(0, ROUND);
};

export function makeRound(stage: StageId, open: readonly number[]): Question[] {
  const whole = stage === 'whole';
  for (;;) {
    const roots = spread(ROOTS);
    const kinds = spread<Quality>(stage === 'third' ? ['Major'] : stage === 'sevenths' ? SEVENTHS : whole ? ['Major', 'Minor', ...SEVENTHS] : ['Major', 'Minor']);
    // Of the sevenths, the 7 itself is asked most.
    const gaps = spread(stage === 'any' ? [0, 1, 2] : stage === 'sevenths' ? [3, 1, 3, 2] : [1]);
    if (roots.some((r, i) => i > 0 && r === roots[i - 1])) continue;
    return roots.map((root, i) => build(root, kinds[i], whole ? TONES[kinds[i]].map((_, k) => k) : [gaps[i]], whole, open));
  }
}
