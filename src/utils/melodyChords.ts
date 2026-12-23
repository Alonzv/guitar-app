import { Note, Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { findChordVoicings, fingersFor, isPlayable } from './chordVoicings';

// ── What fits a melody note ──────────────────────────────────────────────────
// A note belongs to a handful of chords in its key, and to a few notes beside
// it. Everything here is worked out from the key and the hand, on the spot.
//
// Tab rows run from the highest string (row 0); FretPosition strings run low E
// first. Six rows are a guitar, four a bass.

export interface Key { root: string; minor: boolean }

/** What the player added to one note of the melody. */
export interface Extra {
  /** A chord under the note, by name. */
  chord?: string;
  /** A second note played together with it. */
  pair?: 'third' | 'sixth';
  /** A quick note that leads into it: the key's next note, or a half step below. */
  lead?: 'below' | 'above' | 'half';
  /** A note after it, on the way to the next one. */
  fill?: boolean;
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
  const names = scaleOf(key);
  // The half step under a minor key's home is its 7th, raised: G♯ in A minor.
  if (key.minor && pc(midi + 1) === chroma(key.root)) return Note.simplify(`${names[6]}#`) || KEY_ROOTS[pc(midi)];
  const inKey = names.find(n => chroma(n) === pc(midi));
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

const WEIGHT = { strong: 2, mid: 1.4, weak: 1, off: 0.7 };

/** The major or minor key the melody sits in, or null when nothing is written.
 *  Long notes, notes on the beat and notes that end a phrase say the most. */
export function findKey(grid: TabCellLike[][], openMidi: number[], pulse: Map<number, Pulse>): Key | null {
  const notes = [...pulse].map(([col, p]) => ({ ...p, pc: pc(topAt(grid, col, openMidi)) }));
  if (!notes.length) return null;
  const weight = Array(12).fill(0) as number[];
  for (const n of notes) weight[n.pc] += Math.min(4, n.length) * WEIGHT[n.beat];
  const total = weight.reduce((x, w) => x + w, 0);
  const first = notes.find(n => n.beat === 'strong') ?? notes[0], last = notes[notes.length - 1];

  let best: Key | null = null, bestScore = -Infinity;
  for (const minor of [false, true]) {
    const profile = minor ? MINOR : MAJOR;
    const steps = minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11];
    const home = [0, minor ? 3 : 4, 7];
    for (let r = 0; r < 12; r++) {
      const turned = weight.map((_, i) => weight[pc(i + r)]);
      const outside = turned.reduce((x, w, i) => x + (steps.includes(i) ? 0 : w), 0) / total;
      const score = likeness(turned, profile) - outside * 1.5
        + (last.pc === r ? 0.14 : 0) + (home.includes(pc(first.pc - r)) ? 0.1 : 0);
      if (score > bestScore + 1e-9) { bestScore = score; best = { root: keyRoot(r, minor), minor }; }
    }
  }
  return best;
}

// ── Reading the tab ──────────────────────────────────────────────────────────

export function notesAt(grid: TabCellLike[][], col: number): FretPosition[] {
  return grid.flatMap((row, r) => {
    const fret = parseInt(row[col]?.fret ?? '', 10);
    return Number.isNaN(fret) ? [] : [{ string: grid.length - 1 - r, fret }];
  });
}

/** The columns that have something written in them. */
export function melodyColumns(grid: TabCellLike[][]): number[] {
  return (grid[0] ?? []).flatMap((_, c) => (grid.some(row => (row[c]?.fret ?? '') !== '') ? [c] : []));
}

const topAt = (grid: TabCellLike[][], col: number, openMidi: number[]) =>
  Math.max(...notesAt(grid, col).map(p => openMidi[p.string] + p.fret));

// ── Where the melody is ──────────────────────────────────────────────────────
// A chord wants to land on a beat, build up before an ending and come home on
// it. This reads the bar and the phrase around every note. One column is an
// eighth note.

export interface Pulse {
  /** `strong` opens the bar, `mid` is its other main beat, `off` falls between beats. */
  beat: 'strong' | 'mid' | 'weak' | 'off';
  /** Columns until the next note. */
  length: number;
  opens: boolean;    // the first note of a phrase
  closes: boolean;   // the note a phrase ends on
  /** The last main beat before an ending: the column it leads to. */
  leadsTo: number | null;
}

const BARS = {
  '4/4': { size: 8, beats: { 0: 'strong', 2: 'weak', 4: 'mid', 6: 'weak' } },
  '3/4': { size: 6, beats: { 0: 'strong', 2: 'weak', 4: 'weak' } },
  '6/8': { size: 6, beats: { 0: 'strong', 3: 'mid' } },
} as const;

/** `accents`: columns the player marked as stressed; each counts as a strong beat. */
export function readPulse(grid: TabCellLike[][], bars: number[], meter: keyof typeof BARS, accents: number[] = []): Map<number, Pulse> {
  const cols = melodyColumns(grid);
  const out = new Map<number, Pulse>();
  if (!cols.length) return out;
  const { size, beats } = BARS[meter];

  // The player's own bar lines rule; with none, bars are counted from the first
  // note. A short bar at the start is a pickup.
  const starts = [...new Set([...bars].map(b => b + 1))].sort((x, y) => x - y);
  if (!starts.length) starts.push(cols[0]);
  const pickup = bars.length > 0 && starts[0] - cols[0] < size;
  if (bars.length && !pickup) { const back = Math.ceil((starts[0] - cols[0]) / size); for (let i = 1; i <= back; i++) starts.unshift(starts[0] - size); }
  const place = (col: number) => {
    let i = starts.length - 1;
    while (i >= 0 && starts[i] > col) i--;
    if (i < 0) return { bar: -1, at: wrapTo(col - starts[0], size) };
    // Past the last line, or in a bar left open, keep counting.
    const extra = Math.floor((col - starts[i]) / size);
    return { bar: i + (i === starts.length - 1 ? extra : 0), at: (col - starts[i]) % size };
  };

  const notes = cols.map((col, i) => ({ col, ...place(col), length: (cols[i + 1] ?? col + size) - col }));
  const usual = [...notes].map(n => n.length).sort((x, y) => x - y)[Math.floor(notes.length / 2)];
  // A phrase ends on the last note, on a note held longer than all before it
  // after a bar or more of movement, and on the long note of every fourth bar.
  const ends = new Set<number>([notes.length - 1]);
  let from = 0;
  notes.forEach((n, i) => {
    if (i === notes.length - 1) return;
    const held = n.length >= Math.max(4, usual * 1.5) && n.col - notes[from].col >= size * 1.25
      && notes.slice(from, i).every(m => m.length < n.length);
    const fourth = n.bar >= 0 && n.bar % 4 === 3 && notes.every((m, k) => k === i || m.bar !== n.bar || m.length < n.length);
    if (held || fourth) { ends.add(i); from = i + 1; }
  });

  notes.forEach((n, i) => out.set(n.col, {
    beat: accents.includes(n.col) ? 'strong' : (beats as Record<number, Pulse['beat']>)[n.at] ?? 'off', length: n.length,
    opens: i === 0 || ends.has(i - 1), closes: ends.has(i), leadsTo: null,
  }));
  for (const e of ends) {
    // The build-up sits on the last real beat before the ending, on another pitch or not.
    for (let i = e - 1; i >= 0 && !ends.has(i) && notes[e].col - notes[i].col <= size; i--) {
      const p = out.get(notes[i].col)!;
      if (p.beat === 'strong' || p.beat === 'mid' || (notes[e].at === 0 && p.beat === 'weak' && notes[e].col - notes[i].col >= 4)) { p.leadsTo = notes[e].col; break; }
    }
  }
  return out;
}
const wrapTo = (n: number, size: number) => ((n % size) + size) % size;

/** What the moment asks for: come home, stay open, build up to home, get ready
 *  for an open ending, set off, or just a beat. */
export type Moment = 'home' | 'open' | 'tension' | 'ready' | 'start' | 'strong' | 'beat' | 'between';

export function momentOf(col: number, pulse: Map<number, Pulse>, grid: TabCellLike[][], key: Key, openMidi: number[]): Moment {
  const p = pulse.get(col);
  if (!p) return 'between';
  const rests = (c: number) => [0, key.minor ? 3 : 4, 7].includes(pc(topAt(grid, c, openMidi) - chroma(key.root)));
  if (p.closes) return rests(col) ? 'home' : 'open';
  if (p.leadsTo != null) return rests(p.leadsTo) ? 'tension' : 'ready';   // before an open ending the pull comes later
  if (p.opens && p.beat !== 'off') return 'start';
  return p.beat === 'strong' || p.beat === 'mid' ? 'strong' : p.beat === 'weak' ? 'beat' : 'between';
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

/** Three or four chords of the key that hold the note, best first: what the
 *  moment asks for, then what follows `before` and leads to `after`. */
export function chordsFor(notes: FretPosition[], key: Key, openMidi: number[], moment: Moment, before: string | null = null, after: string | null = null): ChordOption[] {
  if (!notes.length) return [];
  const pitches = notes.map(n => openMidi[n.string] + n.fret);
  const mine = new Set(pitches.map(pc));
  const top = pc(Math.max(...pitches));
  const scale = scaleSet(key);
  const home = pc(chroma(key.root) + (key.minor ? 3 : 0));   // the (relative) major root
  const table = key.minor ? NEXT_MINOR : NEXT_MAJOR;
  const prev = before ? parse(before) : null;
  const next = after ? parse(after) : null;
  const wishes = table[prev ? pc(prev.root - home) : -1] ?? table[-1];
  const tonic = chroma(key.root), fifth = pc(tonic + 7);

  const found: { name: string; rank: number }[] = [];
  for (let r = 0; r < 12; r++) {
    for (const { suffix, tones } of KINDS) {
      const pcs = tones.map(t => pc(r + t));
      if (![...mine].every(p => pcs.includes(p))) continue;
      const step = pc(r - home);
      const five = key.minor && step === 4 && (suffix === '' || suffix === '7');   // E or E7 in A minor
      if (!pcs.every(p => mine.has(p) || scale.has(p) || five)) continue;
      // A 7th chord earns its place when the melody itself is the 7th, or as the
      // chord that builds up to an ending.
      const pulls = r === fifth && suffix === '7' && moment === 'tension';
      if (tones.length === 4 && pc(top - r) !== tones[3] && !pulls) continue;
      const wish = wishes.indexOf(step);
      let rank = wish < 0 ? 6 : wish;
      if (tones.length === 4) rank += suffix === '7' ? 1.2 : 4;
      if (prev && prev.root === r) rank = moment === 'between' || moment === 'beat' ? -1 : 2.5;   // between beats the harmony rests
      if (next) rank += Math.max(0, (table[step] ?? []).indexOf(pc(next.root - home))) * 0.4;
      const pull = r === fifth && (suffix === '' || suffix === '7');   // G or G7 in C, E or E7 in A minor
      const early = step === 2 || step === 5;                          // Dm or F: the step before the pull
      if (moment === 'home') rank += r === tonic && tones.length === 3 ? -8 : 0;
      if (moment === 'open') rank += pull ? -8 : early ? -3 : 0;
      if (moment === 'tension') rank += pull ? (suffix === '7' ? -9 : -7) : early ? -4 : r === tonic ? 2 : 0;
      if (moment === 'ready') rank += tones.length === 4 ? 0 : r === tonic ? -4 : early ? -3 : pull ? 4 : 0;
      if (moment === 'start') rank += r === tonic && tones.length === 3 ? -4 : 0;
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
  const make = openMidi.length === 4 ? buildBass : build;
  const shape = make(name, notes, openMidi, true) ?? make(name, notes, openMidi, false);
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
    if (string === openMidi.length) {
      if (notes.length + picked.length <= 5) consider([...notes, ...picked].sort((a, b) => a.string - b.string), false);
      return;
    }
    visit(string + 1, picked);
    for (const fret of options[string]) visit(string + 1, [...picked, { string, fret }]);
  };
  visit(0, []);
  return best;
}

/** On a bass: the melody, the chord's 1, and one more note when the hand gets
 *  there. Low notes close together are mud, so they are spread apart. */
function buildBass(name: string, notes: FretPosition[], openMidi: number[], onTop: boolean): FretPosition[] | null {
  const chord = parse(name);
  if (!chord) return null;
  const at = (p: FretPosition) => openMidi[p.string] + p.fret;
  const toneOf = (p: FretPosition) => chord.tones.indexOf(pc(at(p) - chord.root));
  if (notes.some(n => toneOf(n) < 0)) return null;
  const pitches = notes.map(at);
  const limit = onTop ? Math.max(...pitches) : Math.min(...pitches);
  const held = notes.map(n => n.fret).filter(f => f > 0);
  const ringing = !held.length || Math.max(...held) <= 5;

  let best: FretPosition[] | null = null, bestCost = Infinity;
  const consider = (shape: FretPosition[]) => {
    const tones = shape.map(toneOf), frets = shape.map(p => p.fret).filter(f => f > 0);
    const low = frets.length ? Math.min(...frets) : 0, reach = frets.length ? Math.max(...frets) - low : 0;
    // The frets are narrower up the neck.
    if (reach > (low >= 7 ? 4 : 3) || !tones.includes(0) || (chord.tones.length === 4 && !tones.includes(3))) return;
    const byPitch = shape.map(p => ({ midi: at(p), tone: toneOf(p) })).sort((a, b) => a.midi - b.midi);
    let cost = reach * 0.5 + (tones.includes(1) ? 0 : 5) + (byPitch[0].tone === 0 ? 0 : 4) + (shape.length < 3 ? 1.5 : 0)
      + (new Set(tones).size < shape.length ? 1.5 : 0);
    for (let i = 1; i < byPitch.length; i++) {
      const gap = byPitch[i].midi - byPitch[i - 1].midi;
      if (gap < 3) return;
      if (gap < 7) cost += Math.max(0, 45 - byPitch[i - 1].midi) * (gap < 5 ? 0.6 : 0.3);
    }
    if (cost < bestCost) { bestCost = cost; best = [...shape].sort((a, b) => a.string - b.string); }
  };
  const visit = (string: number, shape: FretPosition[]) => {
    if (string === openMidi.length) { if (shape.length > notes.length || shape.length > 1) consider(shape); return; }
    visit(string + 1, shape);
    if (shape.length >= 3 || notes.some(n => n.string === string)) return;
    const from = Math.max(1, (held.length ? Math.max(...held) : 1) - 4), to = (held.length ? Math.min(...held) : 1) + 4;
    for (let fret = ringing ? 0 : from; fret <= to; fret = fret ? fret + 1 : from) {
      const p = { string, fret }, midi = at(p);
      if (toneOf(p) >= 0 && (onTop ? midi < limit : midi > limit)) visit(string + 1, [...shape, p]);
    }
  };
  visit(0, notes);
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
    for (let string = 0; string < openMidi.length; string++) {
      const fret = midi + dir * step - openMidi[string];
      if (string === n.string || Math.abs(string - n.string) > 2 || fret < 0 || fret > 24) continue;
      if (openMidi.length === 4 && Math.min(midi, midi + dir * step) < (kind === 'third' ? 40 : 33)) continue;   // too low to hear apart
      const reach = fret && n.fret ? Math.abs(fret - n.fret) : 0;
      if (reach > 3 || (!fret && n.fret > 5)) continue;
      if (!best || reach < Math.abs(best.fret - n.fret)) best = { string, fret };
    }
    if (best) return best;
  }
  return null;
}

/** The next note of the key below or above (or the half step below), on the
 *  melody's own string. */
export function leadNote(kind: 'below' | 'above' | 'half', notes: FretPosition[], key: Key, openMidi: number[]): FretPosition | null {
  if (notes.length !== 1) return null;
  const [n] = notes;
  const scale = scaleSet(key);
  const dir = kind === 'above' ? 1 : -1;
  const step = kind === 'half' ? 1 : [1, 2, 3].find(s => scale.has(pc(openMidi[n.string] + n.fret + dir * s)));
  const fret = step == null ? -1 : n.fret + dir * step;
  return fret < 0 || fret > 24 ? null : { string: n.string, fret };
}

/** A note of the key on the way to the next melody note, in the empty space
 *  between them; around a repeated note, the one just above it. */
export function fillNote(notes: FretPosition[], next: FretPosition[], gap: number, key: Key, openMidi: number[]): FretPosition | null {
  if (notes.length !== 1 || next.length !== 1 || gap < 2) return null;
  const [n] = notes, [m] = next;
  const from = openMidi[n.string] + n.fret, to = openMidi[m.string] + m.fret;
  const scale = scaleSet(key);
  const way = Math.abs(to - from);
  const midis = way === 0 ? [from + 1, from + 2] : Array.from({ length: Math.max(0, way - 1) }, (_, i) => Math.min(from, to) + 1 + i);
  if (way !== 0 && (way < 3 || way > 9)) return null;
  // The note nearest the target, as a hand walking there would play it last.
  const midi = midis.filter(x => scale.has(pc(x))).sort((x, y) => Math.abs(x - to) - Math.abs(y - to))[0];
  if (midi == null) return null;
  const spots = [m.string, n.string].map(string => ({ string, fret: midi - openMidi[string] }))
    .filter(p => p.fret >= 0 && p.fret <= 24 && (p.fret === 0 || [n, m].some(x => Math.abs(x.fret - p.fret) <= 4)));
  return spots[0] ?? null;
}

export type Decoration = { patch: Extra; at: FretPosition; how: 'before' | 'together' | 'after' };

/** Whether a hammer-on, pull-off or slide already joins a column to the next
 *  note; nothing may be squeezed in between. */
const joined = (grid: TabCellLike[][], col: number | undefined) =>
  col != null && grid.some(row => row[col]?.fret && ['h', 'p', '/', '\\'].includes(row[col].tech ?? ''));

/** Up to four single notes that suit the moment, best first. */
export function decorationsFor(grid: TabCellLike[][], col: number, key: Key, openMidi: number[], moment: Moment): Decoration[] {
  const cols = melodyColumns(grid), i = cols.indexOf(col);
  const notes = notesAt(grid, col), next = cols[i + 1] == null ? [] : notesAt(grid, cols[i + 1]);
  if (notes.length !== 1) return [];
  const midi = openMidi[notes[0].string] + notes[0].fret;
  const tonic = chroma(key.root);
  // An ending sounds like home, and a build-up like the chord that pulls there.
  const color = (moment === 'home' ? [0, key.minor ? 3 : 4, 7] : moment === 'tension' || moment === 'open' ? [7, 11, 2, 5] : []).map(t => pc(tonic + t));
  const fits = (p: FretPosition) => !color.includes(pc(midi)) || color.includes(pc(openMidi[p.string] + p.fret));

  const before = joined(grid, cols[i - 1]) ? [] : (['below', 'above'] as const).flatMap(k => {
    // Into the home note of a minor key the pull is a half step.
    const lead = k === 'below' && key.minor && pc(midi) === tonic && (moment === 'home' || moment === 'tension') ? 'half' as const : k;
    const at = leadNote(lead, notes, key, openMidi);
    return at ? [{ patch: { lead }, at, how: 'before' as const }] : [];
  });
  const together = (['third', 'sixth'] as const).flatMap(pair => {
    const at = pairNote(pair, notes, key, openMidi);
    return at && fits(at) ? [{ patch: { pair }, at, how: 'together' as const }] : [];
  });
  const on = joined(grid, col) ? null : fillNote(notes, next, cols[i + 1] - col, key, openMidi);
  const after = on ? [{ patch: { fill: true }, at: on, how: 'after' as const }] : [];

  // Lean into a landing; move on from a passing note; hold up a build-up.
  const order: Decoration[] = ['home', 'open', 'strong', 'start', 'ready'].includes(moment) ? [...before, ...together, ...after]
    : moment === 'tension' ? [...together, ...after, ...before.reverse()]
    : [...after, ...together, ...before];
  return order.slice(0, 4);
}

// ── The whole thing ──────────────────────────────────────────────────────────

export interface Beat {
  col: number;
  /** The melody and what was added to it, low string first. */
  notes: (FretPosition & { added: boolean })[];
  lead: FretPosition | null;
  /** A note between this one and the next, and its column. */
  fill: (FretPosition & { col: number }) | null;
  chord: string | null;
}

export function arrange(grid: TabCellLike[][], extras: Extras, key: Key | null, openMidi: number[]): Beat[] {
  return melodyColumns(grid).map((col, i, cols) => {
    const mine = notesAt(grid, col);
    const x = key ? extras[col] : undefined;
    const shape = x?.chord ? chordShape(x.chord, mine, openMidi) : null;
    const pair = !shape && x?.pair && key ? pairNote(x.pair, mine, key, openMidi) : null;
    const added = shape ? shape.filter(p => !mine.some(m => m.string === p.string)) : pair ? [pair] : [];
    return {
      col,
      notes: [...mine.map(p => ({ ...p, added: false })), ...added.map(p => ({ ...p, added: true }))].sort((a, b) => a.string - b.string),
      lead: x?.lead && key && !joined(grid, cols[i - 1]) ? leadNote(x.lead, mine, key, openMidi) : null,
      fill: x?.fill && key && cols[i + 1] != null && !joined(grid, col) ? between(mine, notesAt(grid, cols[i + 1]), col, cols[i + 1], key, openMidi) : null,
      chord: shape ? x!.chord! : null,
    };
  });
}

function between(a: FretPosition[], b: FretPosition[], from: number, to: number, key: Key, openMidi: number[]) {
  const p = fillNote(a, b, to - from, key, openMidi);
  return p && { ...p, col: from + Math.ceil((to - from) / 2) };
}

/** The same, written out as tab rows for paper: leads sit in their note's cell. */
export function toTab(grid: TabCellLike[][], beats: Beat[]) {
  const rows: (TabCellLike & { lead?: string })[][] = grid.map(row => row.map(c => ({ fret: c.fret, tech: c.tech })));
  const names: Record<number, string> = {};
  const last = grid.length - 1;
  for (const b of beats) {
    for (const n of b.notes) if (n.added) rows[last - n.string][b.col] = { fret: String(n.fret) };
    if (b.lead) {
      const cell = rows[last - b.lead.string][b.col];
      cell.lead = `${b.lead.fret}${b.lead.fret < Number(cell.fret) ? 'h' : 'p'}`;
    }
    if (b.fill) rows[last - b.fill.string][b.fill.col] = { fret: String(b.fill.fret) };
    if (b.chord) names[b.col] = b.chord;
  }
  return { rows, names };
}
