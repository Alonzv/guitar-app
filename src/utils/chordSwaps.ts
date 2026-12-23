import { Chord, Note, Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { findChordVoicings, isPlayable, withoutBass } from './chordVoicings';
import type { Key } from './melodyChords';

// ── Other colours for the chord you have ─────────────────────────────────────
// The chord stays itself (same root, still major or minor); what changes is the
// note or two on top, or the bass. A colour is offered only when its new notes
// belong to the key and connect to the chords beside it: held over from the one
// before, already there for the one after, or a step away from it. Everything is
// worked out here, and only shapes a hand can hold get through.

export interface Swap { name: string; shape: FretPosition[] }

const pc = (n: number) => ((n % 12) + 12) % 12;
const chroma = (n: string) => Note.chroma(n) ?? 0;

interface Parsed { root: number; tonic: string; suffix: string; tones: number[]; bass: number; minor: boolean; dim: boolean }

function parse(name: string): Parsed | null {
  const m = withoutBass(name).match(/^([A-G][b#]?)(.*)$/);
  const info = Chord.get(withoutBass(name));
  if (!m || info.empty) return null;
  const has = (iv: string) => info.intervals.includes(iv);
  return {
    root: chroma(m[1]), tonic: m[1], suffix: m[2], tones: info.notes.map(chroma),
    bass: chroma(name.match(/\/([A-G][b#]?)$/)?.[1] ?? m[1]), minor: has('3m') && !has('5d'), dim: has('3m') && has('5d'),
  };
}

const scaleOf = (key: Key) => Scale.get(`${key.root} ${key.minor ? 'minor' : 'major'}`).notes;

/** The seven chords of a key. */
export function chordsOfKey(key: Key): string[] {
  const kinds = ['', 'm', 'm', '', '', 'm', 'dim'];
  return scaleOf(key).map((n, i) => (Note.simplify(n) || n) + kinds[(i + (key.minor ? 5 : 0)) % 7]);
}

const KEYS: Key[] = [
  ...['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'].map(root => ({ root, minor: false })),
  ...['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'].map(root => ({ root, minor: true })),
];

/** The key a list of chords sits in: the one that holds most of them, with the
 *  first and last chord as the likeliest home. */
export function keyOfChords(names: string[]): Key {
  const chords = names.map(parse).filter((c): c is Parsed => !!c);
  let best = KEYS[0], bestScore = -Infinity;
  for (const key of KEYS) {
    const scale = new Set(scaleOf(key).map(chroma));
    const home = chroma(key.root);
    const isHome = (c: Parsed) => c.root === home && c.minor === key.minor && !c.dim;
    let score = 0;
    chords.forEach((c, i) => {
      const triad = c.tones.slice(0, 3);
      const five = c.root === pc(home + 7) && !c.minor && !c.dim;   // E or E7 in A minor
      score += five || triad.every(t => scale.has(t)) ? 1 : 0;
      score -= five ? 0 : c.tones.slice(3).filter(t => !scale.has(t)).length * 0.2;
      if (isHome(c)) score += (i === 0 ? 0.5 : 0) + (i === chords.length - 1 ? 0.45 : 0) + 0.1;
      const next = chords[i + 1];
      if (next && isHome(next) && c.root === pc(home + 7) && !c.minor) score += 0.4;
    });
    if (score > bestScore + 1e-9) { bestScore = score; best = key; }
  }
  return best;
}

const height = (v: FretPosition[]) => { const f = v.map(p => p.fret).filter(x => x > 0); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : 1; };

/** A familiar shape for the chord that keeps the hand near `near`. */
export function closestShape(name: string, near: FretPosition[] | null, tuning: string[]): FretPosition[] {
  const shapes = findChordVoicings(name, 6, tuning).filter(v => isPlayable(v, { minNotes: 3 }));
  if (!near?.length) return shapes[0] ?? [];
  const at = height(near);
  const cost = (v: FretPosition[], i: number) => i * 1.2 + Math.abs(height(v) - at) + (v.length < 4 ? 1 : 0);
  return shapes.map((v, i) => ({ v, c: cost(v, i) })).sort((a, b) => a.c - b.c)[0]?.v ?? [];
}

/** Shapes for a whole progression, each near the one before it. */
export function shapesThrough(names: string[], tuning: string[]): FretPosition[][] {
  let near: FretPosition[] | null = null;
  return names.reduce<FretPosition[][]>((out, name) => {
    const shape = closestShape(name, near, tuning);
    if (shape.length) near = shape;
    return [...out, shape];
  }, []);
}

/** What each kind of chord can become, plainest first. */
const COLORS: Record<string, string[]> = {
  '': ['7', 'maj7', 'sus4', 'add9', '6', 'sus2', '9', 'maj9', '7sus4', '13'],
  m: ['m7', 'sus4', 'sus2', 'madd9', 'm9', 'm6', '7sus4', 'm11'],
  '7': ['7sus4', '9', '13', '7b9', ''], m7: ['m9', '7sus4', 'm11', 'm'], maj7: ['6', 'maj9', 'add9', ''],
  dim: ['m7b5', 'dim7'], m7b5: ['dim', 'dim7'], dim7: ['dim', 'm7b5'],
  sus4: ['', '7sus4', 'sus2'], sus2: ['', 'add9', 'sus4'], '7sus4': ['7', '9', 'sus4'], add9: ['', 'maj9', '6', 'sus2'], '6': ['', 'maj7', 'add9'],
  '9': ['7', '13', '7sus4'], '13': ['9', '7', '7sus4'], m9: ['m7', 'm11', 'madd9'], m11: ['m7', 'm9'], m6: ['m', 'm7'], maj9: ['maj7', 'add9', '6'],
};
const RICH = /9|11|13|7sus/;
const MOST = 6;

/** Chord `i` of a song in other colours, the best connected to its neighbours
 *  first. `song` is what now stands in it; it is taken to go round, so the last
 *  chord leads to the first. `name` is the chord itself when something else
 *  stands in its place. */
export function colorsFor(song: string[], i: number, at: { key: Key; tuning: string[]; name?: string; near?: FretPosition[] | null }): Swap[] {
  const name = at.name ?? song[i];
  const target = parse(name);
  if (!target) return [];
  /** The nearest chord on one side that is not this one again. Coming round
   *  again is a looser connection than standing right beside it. */
  const side = (dir: 1 | -1) => {
    for (let d = 1; d < song.length; d++) {
      const j = i + d * dir, c = parse(song[(j + song.length) % song.length]);
      if (c && c.root !== target.root) return { ...c, weight: j >= 0 && j < song.length ? 1 : 0.5, beside: d === 1 && j >= 0 && j < song.length };
    }
    return null;
  };
  const before = side(-1), after = side(1);
  const alone = !before && !after;
  const scale = new Set(scaleOf(at.key).map(chroma));
  // A song already in 7ths takes richer colours than one in plain chords.
  const richSong = song.filter(n => (parse(n)?.tones.length ?? 0) > 3).length * 2 > song.length;

  /** How well a new note ties the chord to the ones beside it; 0 = not at all. */
  const link = (n: number) => {
    let v = 0;
    if (before?.tones.includes(n)) v += before.weight;
    if (after) {
      const to = (d: number) => after.tones.includes(pc(n + d));
      if (to(0)) v += after.weight;
      else if (to(-1) || to(1)) v += 0.9 * after.weight;
      else if (to(-2)) v += 0.6 * after.weight;
    }
    return v;
  };

  const ideas: { name: string; score: number; rich: boolean }[] = [];
  const spare: typeof ideas = [];
  (COLORS[target.suffix] ?? []).forEach((suffix, i) => {
    const c = parse(target.tonic + suffix);
    if (!c) return;
    const added = c.tones.filter(t => !target.tones.includes(t));
    if (added.some(t => !scale.has(t))) return;
    // A 7th pulls to the chord a fourth up: G7 → C.
    const pull = suffix === '7' && after?.root === pc(target.root + 5) ? after.weight : 0;
    const links = added.map(t => Math.max(link(t), pull));
    const rich = RICH.test(suffix);
    let score = links.length ? links.reduce((a, b) => a + b, 0) / links.length : 0.5;
    score += pull - i * 0.06 - (rich && !richSong ? 0.5 : 0) - (suffix === 'm6' ? 0.6 : 0);
    // Without its third a chord drifts further from what it was.
    if (/sus/.test(suffix) && !/sus/.test(target.suffix)) score -= 0.3;
    (alone || links.every(v => v >= 0.45) ? ideas : spare).push({ name: target.tonic + suffix, score, rich });
  });

  // Another bass, when it makes the bass walk: C → G/B → Am.
  if (/^m?$/.test(target.suffix)) {
    const step = (a: number, b: number) => [1, 2, 10, 11].includes(pc(a - b));
    for (const raw of Chord.get(target.tonic + target.suffix).notes.slice(1)) {
      const n = Note.simplify(raw) || raw, b = chroma(n);
      const into = !!after?.beside && step(b, after.bass), from = !!before?.beside && step(b, before.bass);
      if (into) ideas.push({ name: `${target.tonic}${target.suffix}/${n}`, score: from ? 2.2 : 0.9, rich: false });
    }
  }

  const best = (list: typeof ideas) => list.sort((a, b) => b.score - a.score);
  const out: Swap[] = [];
  let rich = 0;
  // Colours of the key with no tie to the neighbours only fill a short list.
  const ranked = [...best(ideas).map(x => ({ ...x, upTo: MOST })), ...best(spare).map(x => ({ ...x, upTo: 3 }))];
  for (const x of ranked) {
    if (out.length >= x.upTo || (x.rich && rich === (richSong ? 3 : 1))) continue;
    const shape = closestShape(x.name, at.near ?? null, at.tuning);
    if (!shape.length || Math.min(...shape.map(p => p.fret)) > 9) continue;
    if (x.rich) rich++;
    out.push({ name: x.name, shape });
  }
  return out;
}
