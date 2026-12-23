import { Note } from '@tonaljs/tonal';
import type { FretPosition } from '../../types/music';
import { prettyNote } from '../../utils/dotLabels';
import { pickOne } from '../../utils/random';
import { ROUND, shuffled, type Stage } from '../Practice/stages';
import { step, type BuildQuestion, type Mistaken, type Option } from '../Practice/building';
import { KIND, degree, runFrom, type Kind } from '../EarTraining/scaleRound';

// ── Building scales: the path ────────────────────────────────────────────────
// One octave of a scale on the neck with notes missing: one, then two, then all
// but the 1, 3 and 5, and in the end the whole scale from its name. What is offered
// beside the missing notes is never in the scale, so there is one right answer.

export type StageId = 'major' | 'minor' | 'two' | 'triad' | 'whole';
export const STAGES: Stage<StageId>[] = [
  { id: 'major', name: { en: 'One note in Major', he: 'תו אחד ב-Major' }, line: { en: 'The whole scale but for one note', he: 'כל הסולם חוץ מתו אחד' } },
  { id: 'minor', name: { en: 'One note in Minor', he: 'תו אחד ב-Minor' }, line: { en: 'The whole scale but for one note', he: 'כל הסולם חוץ מתו אחד' } },
  { id: 'two', name: { en: 'Two missing', he: 'חסרים שניים' }, line: { en: 'Major or Minor', he: 'Major או Minor' } },
  { id: 'triad', name: { en: 'Only the 1, 3 and 5', he: 'רק 1, 3 ו-5' }, line: { en: 'Fill in the rest', he: 'משלימים את השאר' } },
  { id: 'whole', name: { en: 'The whole scale', he: 'סולם שלם' }, line: { en: 'Only its name is given', he: 'מקבלים רק את השם' } },
];

export interface Question extends BuildQuestion { home: FretPosition; open: readonly number[] }

/** Keys written without double accidentals, or an E# or Cb. */
const ROOTS: Record<Kind, string[]> = { major: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb'], minor: ['A', 'E', 'B', 'D', 'G', 'C', 'F', 'F#'] };
/** The seven notes, in semitones over the root. */
const SCALE: Record<Kind, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
/** Which single notes are asked: every one, and twice those that make the scale what it is. */
const SINGLES: Record<Kind, number[]> = { major: [1, 2, 2, 3, 3, 4, 5, 5, 6, 6], minor: [1, 2, 2, 3, 4, 5, 5, 5, 6, 6] };
const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

function build(root: string, kind: Kind, missing: number[], offered: number, open: readonly number[]): Question {
  const chroma = Note.chroma(root)!, semis = SCALE[kind];
  const homes = [0, 1].flatMap(string => Array.from({ length: 8 }, (_, i) => i + 2).filter(fret => (open[string] + fret) % 12 === chroma).map(fret => ({ string, fret })));
  const home = pickOne(homes), run = runFrom(kind, root, home, open);
  const tones = run.line.map((pos, i) => ({ ...run.labels[i], pos, semis: semis[i % 7] }));

  // Wrong notes are written the way the key is, so the sign says nothing.
  const written = tones.map(t => t.note).join('');
  const names = written.includes('♯') || (kind === 'minor' && !written.includes('♭')) ? SHARPS : FLATS;
  const far = (o: number) => Math.min(...missing.map(i => Math.abs(step(semis[i], o))));
  const wrong = shuffled(Array.from({ length: 12 }, (_, i) => i).filter(o => !semis.includes(o))).sort((a, b) => far(a) - far(b)).slice(0, offered - missing.length);
  const options: Option[] = [...missing.map(i => ({ semis: semis[i], note: tones[i].note })), ...wrong.map(o => ({ semis: o, note: names[(chroma + o) % 12] }))];

  const name = `${prettyNote(root)} ${KIND[kind]}`;
  return {
    name, asked: name, tones, home, open,
    missing: missing.includes(0) ? [...missing, 7] : missing,   // the root is there twice
    options: missing.length === 1 ? shuffled(options) : options.sort((a, b) => (a.semis + chroma) % 12 - (b.semis + chroma) % 12),
    from: home.fret - 2, to: home.fret + 3,
  };
}

/** The scale with a wrong note in it, where the same hand would play it. */
export function mistaken(q: Question, picked: Option): Mistaken {
  const slot = q.missing.filter(i => q.tones[i].semis !== 0)
    .sort((a, b) => Math.abs(step(q.tones[a].semis, picked.semis)) - Math.abs(step(q.tones[b].semis, picked.semis)))[0];
  const midi = q.open[q.home.string] + q.home.fret + picked.semis;
  const string = q.open.findIndex((o, s) => s >= q.home.string && midi - o > q.from && midi - o <= q.to);
  const height = (p: FretPosition) => q.open[p.string] + p.fret;
  const all = [...q.tones.filter((_, i) => i !== slot), { degree: degree(picked.semis), note: picked.note, pos: { string, fret: midi - q.open[string] }, semis: picked.semis }]
    .sort((a, b) => height(a.pos) - height(b.pos));
  return { slot, shape: all.map(t => t.pos), texts: all, wrongAt: all.findIndex(t => t.semis === picked.semis) };
}

/** Two notes not side by side, so each has its neighbours to go by. */
function twoApart(): number[] {
  for (;;) {
    const [a, b] = shuffled([1, 2, 3, 4, 5, 6]).slice(0, 2).sort((x, y) => x - y);
    if (b - a > 1) return [a, b];
  }
}

export function makeRound(stage: StageId, open: readonly number[]): Question[] {
  const single = stage === 'major' || stage === 'minor';
  const kinds: Kind[] = single ? Array(ROUND).fill(stage) : shuffled(Array.from({ length: ROUND }, (_, i): Kind => (i % 2 ? 'minor' : 'major')));
  const singles = single ? shuffled(SINGLES[stage]) : [];
  // Every root of a kind once before any comes again, and never twice running.
  for (;;) {
    const bag = { major: [...shuffled(ROOTS.major), ...shuffled(ROOTS.major)], minor: [...shuffled(ROOTS.minor), ...shuffled(ROOTS.minor)] };
    const roots = kinds.map(k => bag[k].shift()!);
    if (roots.some((r, i) => i > 0 && r === roots[i - 1])) continue;
    return roots.map((root, i) => {
      if (single) return build(root, kinds[i], [singles[i]], 4, open);
      if (stage === 'two') return build(root, kinds[i], twoApart(), 6, open);
      return stage === 'triad' ? build(root, kinds[i], [1, 3, 5, 6], 8, open) : build(root, kinds[i], [0, 1, 2, 3, 4, 5, 6], 12, open);
    });
  }
}
