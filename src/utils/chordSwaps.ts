import { Chord, Note, Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { findChordVoicings, isPlayable, withoutBass } from './chordVoicings';
import type { Key } from './melodyChords';

// ── Other colours for the chord you have ─────────────────────────────────────
// The chord stays itself (same root, still major or minor); what changes is the
// note or two on top, or the bass. Each colour is measured against the song as it
// stands now: its new notes held over from the chord before, already there for
// the one after or a step away from it, and in the spirit of the other colours
// chosen. Everything is worked out here, and only shapes a hand can hold get
// through.

/** How a colour sits with the rest of the song. */
export type Fit = 'good' | 'part' | 'bad';
export interface Swap { name: string; shape: FretPosition[]; fit: Fit | null }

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

/** The key of a song some of whose chords were taken from "By key": the one they
 *  came from, for as long as most of the song belongs there. */
export function keyOfSong(song: { name: string; from?: Key }[]): Key {
  const names = song.map(c => c.name);
  let best: Key | null = null, most = song.length / 2;
  for (const { from } of song) {
    if (!from) continue;
    const scale = new Set(scaleOf(from).map(chroma)), five = pc(chroma(from.root) + 7);
    const held = names.map(parse).filter(c => c && (c.tones.slice(0, 3).every(t => scale.has(t)) || (c.root === five && !c.minor && !c.dim))).length;
    if (held > most) { best = from; most = held; }
  }
  return best ?? keyOfChords(names);
}

const height = (v: FretPosition[]) => { const f = v.map(p => p.fret).filter(x => x > 0); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : 1; };

/** A familiar shape for the chord that keeps the hand near `near`. */
export function closestShape(name: string, near: FretPosition[] | null, tuning: string[]): FretPosition[] {
  const shapes = findChordVoicings(name, 6, tuning).filter(v => tuning.length === 4 || isPlayable(v, { minNotes: 3 }));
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
const RICH = /(?<!add)9|11|13|7sus/;
const MOST = 6;
const GOOD = 0.65, PART = 0.2;
const step = (a: number, b: number) => [1, 2, 10, 11].includes(pc(a - b));

/** The spirit of a chord: open (sus, add9), jazzier (7ths, 6ths, 9ths) or plain. */
const spirit = (c: Parsed) => (/^m?$|dim/.test(c.suffix) ? null : /^(sus|add|madd)/.test(c.suffix) ? 'open' : 'seventh');

/** What chord `i` of a song is measured against: the song as it now stands,
 *  going round, so the last chord leads to the first. `name` is the chord
 *  itself when another colour stands in its place. */
function measure(song: string[], i: number, key: Key, name: string) {
  const target = parse(name);
  if (!target) return null;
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
  const scale = new Set(scaleOf(key).map(chroma));
  const others = song.filter((_, j) => j !== i).map(parse).filter((c): c is Parsed => !!c && c.root !== target.root);
  const spirits = others.map(spirit).filter(Boolean);
  // A song already in 7ths takes richer colours than one in plain chords.
  const richSong = target.tones.length > 3 || others.filter(c => c.tones.length > 3).length * 2 >= Math.max(1, others.length);

  /** How well a new note ties the chord to the ones beside it, 0 to 1. */
  const link = (n: number) => {
    let v = before?.tones.includes(n) ? before.weight : 0;
    if (after) {
      const to = (d: number) => after.tones.includes(pc(n + d));
      v += after.weight * (to(0) ? 1 : to(-1) || to(1) ? 0.9 : to(-2) ? 0.6 : 0);
    }
    return v / ((before?.weight ?? 0) + (after?.weight ?? 0) || 1);
  };

  /** 0 to about 1.2; null when it is no colour for this chord here. */
  const score = (option: string): number | null => {
    const c = parse(option);
    if (!c || c.root !== target.root) return null;
    if (c.bass !== c.root) {
      if (!before?.beside && !after?.beside) return null;
      // Another bass is there to make the bass walk: C → G/B → Am.
      const into = after?.beside ? step(c.bass, after.bass) : false, from = before?.beside ? step(c.bass, before.bass) : false;
      return into && from ? 1.1 : into ? 0.5 : from ? 0.3 : 0.1;
    }
    const added = c.tones.filter(t => !target.tones.includes(t));
    if (alone) return added.some(t => !scale.has(t)) ? null : 0.5;
    // A 7th pulls to the chord a fourth up: G7 → C, and C7 → F though its 7th is not in the key.
    const pull = /^(7|9|13)$/.test(c.suffix) && after?.root === pc(target.root + 5) ? after.weight : 0;
    // A note from outside the key clashes, unless it pulls onward or a chord beside it has it too.
    const strange = added.filter(t => !scale.has(t));
    if (strange.length) {
      if (pull === 1 && strange.every(t => t === pc(target.root + 10))) return c.suffix === '7' ? 0.6 : 0.4;
      return strange.every(t => before?.tones.includes(t) || after?.tones.includes(t)) ? 0.3 : 0;
    }
    const links = added.map(t => (pull && c.suffix === '7' ? Math.max(link(t), 0.5 + pull / 2) : link(t)));
    let v = links.length ? (links.reduce((a, b) => a + b, 0) / links.length + Math.min(...links)) / 2 : 0.45;
    // Colours chosen elsewhere in the song set its spirit, and its notes.
    if (spirits.length) v += 0.25 * spirits.filter(x => x === spirit(c)).length / spirits.length;
    if (added.length) v += 0.05 * others.filter(o => added.every(t => o.tones.includes(t))).length / others.length;
    if (RICH.test(c.suffix) && !richSong) v -= 0.25;
    if (c.suffix === 'm6') v -= 0.2;
    // Without its third a chord drifts further from what it was.
    if (/sus/.test(c.suffix) && !/sus/.test(target.suffix)) v -= 0.15;
    // Notes of the key never clash; at worst they add little.
    return Math.max(v, PART);
  };
  return { target, after, alone, richSong, score };
}

const fitFor = (score: number): Fit => (score >= GOOD ? 'good' : score >= PART ? 'part' : 'bad');

/** How the colour standing at `i` sits with the song around it. */
export function fitAt(song: string[], i: number, key: Key, name: string): Fit | null {
  const m = measure(song, i, key, name);
  const v = m && !m.alone ? m.score(song[i]) : null;
  return v == null ? null : fitFor(v);
}

/** Chord `i` of a song in other colours, from the best fit to the worst. Most
 *  are worth playing; one or two that clash close the list. */
export function colorsFor(song: string[], i: number, at: { key: Key; tuning: string[]; name?: string; near?: FretPosition[] | null }): Swap[] {
  const name = at.name ?? song[i];
  const m = measure(song, i, at.key, name);
  if (!m) return [];
  const { target, after, alone, richSong } = m;
  const names = (COLORS[target.suffix] ?? []).map(x => target.tonic + x);
  if (/^m?$/.test(target.suffix)) {
    for (const raw of Chord.get(target.tonic + target.suffix).notes.slice(1)) {
      const n = Note.simplify(raw) || raw;
      if (after?.beside && step(chroma(n), after.bass)) names.push(`${target.tonic}${target.suffix}/${n}`);
    }
  }
  // What stands there now is always in the window, whatever has changed around it.
  const now = song[i];
  if (now !== name && !names.includes(now) && parse(now)?.root === target.root) names.push(now);

  const all = names.flatMap((n, order) => {
    const score = m.score(n);
    if (score == null) return [];
    const shape = closestShape(n, at.near ?? null, at.tuning);
    if (!shape.length || Math.min(...shape.map(p => p.fret)) > 9) return [];
    const c = parse(n)!;
    const notes = c.tones.filter(t => !target.tones.includes(t)).join() + (c.bass === c.root ? '' : `/${c.bass}`);
    return [{ name: n, shape, order, fit: fitFor(score), score: score - order * 0.01, rich: RICH.test(c.suffix), notes }];
  });
  // The chosen one first in line for a place, then by fit.
  const line = [...all].sort((a, b) => Number(b.name === now) - Number(a.name === now) || b.score - a.score);
  const bad = line.filter(x => x.fit === 'bad').sort((a, b) => Number(b.name === now) - Number(a.name === now) || a.order - b.order);
  const fine = line.filter(x => x.fit !== 'bad');
  let rich = 0;
  const plain = fine.filter(x => !x.rich || x.name === now || ++rich <= (richSong ? 3 : 1));
  // Two chords with the same new note (sus2, add9) only when there is room for both.
  const first = plain.filter((x, k) => !x.notes || !plain.slice(0, k).some(y => y.notes === x.notes));
  const room = MOST - Math.min(bad.length, 1);
  const kept = [...first, ...plain.filter(x => !first.includes(x))].slice(0, room);
  const worst = bad.slice(0, Math.min(2, MOST - kept.length));
  return [...kept.sort((a, b) => b.score - a.score), ...worst].map(x => ({ name: x.name, shape: x.shape, fit: alone ? null : x.fit }));
}
