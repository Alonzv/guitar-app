import { Note, Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { findChordVoicings, fingersFor, isPlayable } from './chordVoicings';

// ── What fits a melody note ──────────────────────────────────────────────────
// A note belongs to a handful of chords in its key, and to a few notes beside
// it. Everything here is worked out from the key and the hand, on the spot.
//
// Tab rows run high e first (row 0); FretPosition strings run low E first.

export interface Key { root: string; minor: boolean }

/** What the player added to one note of the melody. */
export interface Extra {
  /** A chord under the note, by name. */
  chord?: string;
  /** A second note played together with it. */
  pair?: 'third' | 'sixth';
  /** A quick note that leads into it. */
  lead?: 'below' | 'above';
}

export interface TabCellLike { fret: string; tech?: string }
export type Extras = Record<number, Extra>;

const pc = (n: number) => ((n % 12) + 12) % 12;
const chroma = (n: string) => Note.chroma(n) ?? 0;

// ── The key ──────────────────────────────────────────────────────────────────

export const KEY_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const keyRoot = (i: number, minor: boolean) => (minor ? MINOR_ROOTS : KEY_ROOTS)[pc(i)];

const scaleOf = (key: Key): string[] => Scale.get(`${key.root} ${key.minor ? 'minor' : 'major'}`).notes;
const scaleSet = (key: Key) => new Set(scaleOf(key).map(chroma));

/** A pitch's name as the key writes it. */
export function spell(midi: number, key: Key): string {
  const inKey = scaleOf(key).find(n => chroma(n) === pc(midi));
  return inKey ? Note.simplify(inKey) || inKey : KEY_ROOTS[pc(midi)];
}

// How strongly each step of a key is felt in real melodies (Krumhansl–Kessler).
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function likeness(a: number[], b: number[]): number {
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  a.forEach((v, i) => { ab += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2; });
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** The major or minor key the melody sits in, or null when nothing is written. */
export function findKey(grid: TabCellLike[][], openMidi: number[]): Key | null {
  const notes = melodyColumns(grid).map(c => ({ col: c, midi: Math.max(...notesAt(grid, c).map(p => openMidi[p.string] + p.fret)) }));
  if (!notes.length) return null;
  const weight = Array(12).fill(0) as number[];
  notes.forEach((n, i) => { weight[pc(n.midi)] += Math.min(4, (notes[i + 1]?.col ?? n.col + 2) - n.col); });
  const first = notes[0].midi, last = pc(notes[notes.length - 1].midi);

  let best: Key | null = null, bestScore = -Infinity;
  for (const minor of [false, true]) {
    const profile = minor ? MINOR : MAJOR;
    const steps = minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11];
    for (let r = 0; r < 12; r++) {
      const turned = weight.map((_, i) => weight[pc(i + r)]);
      const outside = turned.reduce((s, w, i) => s + (steps.includes(i) ? 0 : w), 0) / weight.reduce((s, w) => s + w, 0);
      const score = likeness(turned, profile) - outside * 1.5 + (last === r ? 0.14 : 0)
        + ([0, minor ? 3 : 4, 7].includes(pc(first - r)) ? 0.1 : 0);
      if (score > bestScore + 1e-9) { bestScore = score; best = { root: keyRoot(r, minor), minor }; }
    }
  }
  return best;
}

// ── Reading the tab ──────────────────────────────────────────────────────────

export function notesAt(grid: TabCellLike[][], col: number): FretPosition[] {
  return grid.flatMap((row, r) => {
    const fret = parseInt(row[col]?.fret ?? '', 10);
    return Number.isNaN(fret) ? [] : [{ string: 5 - r, fret }];
  });
}

/** The columns that have something written in them. */
export function melodyColumns(grid: TabCellLike[][]): number[] {
  return (grid[0] ?? []).flatMap((_, c) => (grid.some(row => (row[c]?.fret ?? '') !== '') ? [c] : []));
}

// ── Chords ───────────────────────────────────────────────────────────────────

const KINDS: { suffix: string; tones: number[] }[] = [
  { suffix: '', tones: [0, 4, 7] },
  { suffix: 'm', tones: [0, 3, 7] },
  { suffix: '7', tones: [0, 4, 7, 10] },
  { suffix: 'm7', tones: [0, 3, 7, 10] },
  { suffix: 'maj7', tones: [0, 4, 7, 11] },
];
const parse = (name: string) => {
  const m = name.match(/^([A-G][b#]?)(.*)$/);
  const kind = KINDS.find(k => k.suffix === m?.[2]);
  return m && kind ? { root: chroma(m[1]), tones: kind.tones } : null;
};

// Where each chord likes to go next, best first, as semitones above the major
// key's root (a minor key is read from its relative major: Am is C's 9).
const NEXT_MAJOR: Record<number, number[]> = {
  [-1]: [0, 9, 5, 7, 2, 4],
  0: [7, 5, 9, 2, 4], 2: [7, 9, 5, 0, 4], 4: [9, 5, 2, 0, 7],
  5: [7, 0, 2, 9, 4], 7: [0, 9, 5, 2, 4], 9: [5, 2, 7, 0, 4],
};
const NEXT_MINOR: Record<number, number[]> = {
  [-1]: [9, 5, 0, 2, 7, 4],
  0: [7, 5, 2, 9, 4], 2: [4, 7, 9, 5, 0], 4: [9, 5, 2, 0, 7],
  5: [7, 0, 4, 2, 9], 7: [9, 0, 5, 2, 4], 9: [5, 7, 2, 0, 4],
};

export interface ChordOption { name: string; shape: FretPosition[] }

/** Three or four chords of the key that hold the note, the one that follows
 *  `before` most naturally first. */
export function chordsFor(notes: FretPosition[], key: Key, openMidi: number[], before: string | null, isLast: boolean): ChordOption[] {
  if (!notes.length) return [];
  const pitches = notes.map(n => openMidi[n.string] + n.fret);
  const mine = new Set(pitches.map(pc));
  const top = pc(Math.max(...pitches));
  const scale = scaleSet(key);
  const home = pc(chroma(key.root) + (key.minor ? 3 : 0));   // the (relative) major root
  const table = key.minor ? NEXT_MINOR : NEXT_MAJOR;
  const prev = before ? parse(before) : null;
  const wishes = table[prev ? pc(prev.root - home) : -1] ?? table[-1];

  const found: { name: string; rank: number }[] = [];
  for (let r = 0; r < 12; r++) {
    for (const { suffix, tones } of KINDS) {
      const pcs = tones.map(t => pc(r + t));
      if (![...mine].every(p => pcs.includes(p))) continue;
      const step = pc(r - home);
      const five = key.minor && step === 4 && (suffix === '' || suffix === '7');   // E or E7 in A minor
      if (!pcs.every(p => mine.has(p) || scale.has(p) || five)) continue;
      // A 7th chord earns its place when the melody itself is the 7th.
      if (tones.length === 4 && pc(top - r) !== tones[3]) continue;
      // The same chord twice in a row is fine, just not the first idea.
      const wish = prev && prev.root === r ? 2.5 : wishes.indexOf(step);
      let rank = wish < 0 ? 6 : wish;
      if (tones.length === 4) rank += suffix === '7' ? 1.2 : 2.6;
      if (isLast && r === chroma(key.root) && tones.length === 3) rank -= 4;
      found.push({ name: spell(r, key) + suffix, rank });
    }
  }
  return found.sort((a, b) => a.rank - b.rank)
    .flatMap(({ name }) => { const shape = chordShape(name, notes, openMidi); return shape ? [{ name, shape }] : []; })
    .slice(0, 4);
}

const shapes = new Map<string, FretPosition[] | null>();

/** The chord around the written notes: they stay where they are, the melody on
 *  top, and the rest within reach of one hand. A melody on the lowest strings
 *  has no room under it, so there it becomes the bass. */
export function chordShape(name: string, notes: FretPosition[], openMidi: number[]): FretPosition[] | null {
  const id = `${name}|${notes.map(n => `${n.string}.${n.fret}`).join()}|${openMidi.join()}`;
  const known = shapes.get(id);
  if (known !== undefined) return known;
  const shape = build(name, notes, openMidi, true) ?? build(name, notes, openMidi, false);
  shapes.set(id, shape);
  return shape;
}

function build(name: string, notes: FretPosition[], openMidi: number[], onTop: boolean): FretPosition[] | null {
  const chord = parse(name);
  if (!chord) return null;
  const at = (p: FretPosition) => openMidi[p.string] + p.fret;
  const toneOf = (midi: number) => chord.tones.indexOf(pc(midi - chord.root));
  if (notes.some(n => toneOf(at(n)) < 0)) return null;
  const pitches = notes.map(at);
  const limit = onTop ? Math.max(...pitches) : Math.min(...pitches);
  const frets = notes.map(n => n.fret).filter(f => f > 0);
  const lo = Math.max(1, (frets.length ? Math.max(...frets) : 1) - 3), hi = (frets.length ? Math.min(...frets) : 1) + 3;
  const ringing = !frets.length || Math.max(...frets) <= 5;   // open strings only suit the low positions
  const taken = new Set(notes.map(n => n.string));

  const options = openMidi.map((_, string) => {
    if (taken.has(string)) return [];
    const out: number[] = ringing ? [0] : [];
    for (let f = lo; f <= hi; f++) out.push(f);
    return out.filter(f => {
      const midi = openMidi[string] + f;
      return toneOf(midi) >= 0 && (onTop ? midi < limit : midi > limit);
    });
  });

  // Every note of a triad; a 7th chord may do without its 5th.
  const must = chord.tones.length === 4 ? [0, 1, 3] : [0, 1, 2];
  let best: FretPosition[] | null = null, bestCost = Infinity;
  const consider = (shape: FretPosition[], known: boolean) => {
    const tones = shape.map(p => toneOf(at(p)));
    if (!must.every(t => tones.includes(t)) || !isPlayable(shape, { minNotes: 3 })) return;
    const low = tones[shape.reduce((l, p, i) => (at(p) < at(shape[l]) ? i : l), 0)];
    const held = shape.map(p => p.fret).filter(f => f > 0);
    const inner = shape[shape.length - 1].string - shape[0].string + 1 - shape.length;
    // A gap over a bass that is not the root sounds accidental; so does a 7th chord on its 3rd or 7th.
    if ((low > 0 && inner > 0) || (chord.tones.length === 4 && low % 2 === 1)) return;
    const cost = [0, 4, 2.5, 5][low] + fingersFor(shape) * 0.8 + inner * 1.6
      + (held.length ? Math.max(...held) - Math.min(...held) : 0) * 0.7
      + Math.abs(shape.length - 4) * 0.9 + (tones.filter(t => t === 1).length - 1) * 1.2
      + (held.length && Math.max(...held) > 4 ? shape.filter(p => p.fret === 0).length * 1.5 : 0)
      - (known ? 4 : 0);
    if (cost < bestCost) { bestCost = cost; best = shape; }
  };

  // The shapes guitarists know come first, without the strings past the melody.
  for (const v of findChordVoicings(name, 12, openMidi.map(m => Note.fromMidi(m)))) {
    const shape = v.filter(p => notes.some(n => n.string === p.string) || (onTop ? at(p) < limit : at(p) > limit));
    if (notes.every(n => shape.some(p => p.string === n.string && p.fret === n.fret))) consider(shape, true);
  }
  const visit = (string: number, picked: FretPosition[]) => {
    if (string === 6) {
      if (notes.length + picked.length <= 5) consider([...notes, ...picked].sort((a, b) => a.string - b.string), false);
      return;
    }
    visit(string + 1, picked);
    for (const fret of options[string]) visit(string + 1, [...picked, { string, fret }]);
  };
  visit(0, []);
  return best;
}

// ── Decorations ──────────────────────────────────────────────────────────────

const PAIR = { third: [3, 4], sixth: [8, 9] };

/** A second note of the key to play with this one: under it, or over it when
 *  the melody is already on the lowest strings. */
export function pairNote(kind: 'third' | 'sixth', notes: FretPosition[], key: Key, openMidi: number[]): FretPosition | null {
  if (notes.length !== 1) return null;
  const [n] = notes;
  const midi = openMidi[n.string] + n.fret;
  const scale = scaleSet(key);
  for (const dir of n.string >= 2 ? [-1, 1] : [1, -1]) {
    const step = PAIR[kind].find(s => scale.has(pc(midi + dir * s)));
    if (step == null) continue;
    let best: FretPosition | null = null;
    for (let string = 0; string < 6; string++) {
      const fret = midi + dir * step - openMidi[string];
      if (string === n.string || Math.abs(string - n.string) > 2 || fret < 0 || fret > 24) continue;
      const reach = fret && n.fret ? Math.abs(fret - n.fret) : 0;
      if (reach > 3 || (!fret && n.fret > 5)) continue;
      if (!best || reach < Math.abs(best.fret - n.fret)) best = { string, fret };
    }
    if (best) return best;
  }
  return null;
}

/** The next note of the key below or above, on the melody's own string. */
export function leadNote(kind: 'below' | 'above', notes: FretPosition[], key: Key, openMidi: number[]): FretPosition | null {
  if (notes.length !== 1) return null;
  const [n] = notes;
  const scale = scaleSet(key);
  const dir = kind === 'below' ? -1 : 1;
  const step = [1, 2, 3].find(s => scale.has(pc(openMidi[n.string] + n.fret + dir * s)));
  const fret = step == null ? -1 : n.fret + dir * step;
  return fret < 0 || fret > 24 ? null : { string: n.string, fret };
}

// ── The whole thing ──────────────────────────────────────────────────────────

export interface Beat {
  col: number;
  /** The melody and what was added to it, low string first. */
  notes: (FretPosition & { added: boolean })[];
  lead: FretPosition | null;
  chord: string | null;
}

export function arrange(grid: TabCellLike[][], extras: Extras, key: Key | null, openMidi: number[]): Beat[] {
  return melodyColumns(grid).map(col => {
    const mine = notesAt(grid, col);
    const x = key ? extras[col] : undefined;
    const shape = x?.chord ? chordShape(x.chord, mine, openMidi) : null;
    const pair = !shape && x?.pair && key ? pairNote(x.pair, mine, key, openMidi) : null;
    const added = shape ? shape.filter(p => !mine.some(m => m.string === p.string)) : pair ? [pair] : [];
    return {
      col,
      notes: [...mine.map(p => ({ ...p, added: false })), ...added.map(p => ({ ...p, added: true }))].sort((a, b) => a.string - b.string),
      lead: x?.lead && key ? leadNote(x.lead, mine, key, openMidi) : null,
      chord: shape ? x!.chord! : null,
    };
  });
}

/** The same, written out as tab rows for paper: leads sit in their note's cell. */
export function toTab(grid: TabCellLike[][], beats: Beat[]) {
  const rows: (TabCellLike & { lead?: string })[][] = grid.map(row => row.map(c => ({ fret: c.fret, tech: c.tech })));
  const names: Record<number, string> = {};
  for (const b of beats) {
    for (const n of b.notes) if (n.added) rows[5 - n.string][b.col] = { fret: String(n.fret) };
    if (b.lead) {
      const cell = rows[5 - b.lead.string][b.col];
      cell.lead = `${b.lead.fret}${b.lead.fret < Number(cell.fret) ? 'h' : 'p'}`;
    }
    if (b.chord) names[b.col] = b.chord;
  }
  return { rows, names };
}
