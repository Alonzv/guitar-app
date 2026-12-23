import type { Tone } from './chordTones';

// ── Bass lines ───────────────────────────────────────────────────────────────
// Writes one bar per chord, inside one five-fret area of the neck, the way a
// player thinks: a short idea that repeats on every chord, the 1 (or a chord
// note close by) on the first beat, chord notes in the middle, and a last note
// that leads into the next chord. The last bar turns the idea around so the
// line comes back to the start. Many tries are written and the one that lies
// best under the hand is kept; another seed gives another line.
//
// Hammer-ons, pull-offs and slides are never sprinkled on: they are only
// marked where two notes that follow each other sit on the same string within
// reach, and at most once a bar.

export type Feel = 'bounce' | 'sing' | 'walk';
export type Joint = 'h' | 'p' | '/' | '\\';
export type AreaId = 'low' | 'mid' | 'high';

export const AREAS: Record<AreaId, { from: number; to: number }> = {
  low: { from: 0, to: 4 }, mid: { from: 4, to: 8 }, high: { from: 8, to: 12 },
};

/** Sixteenths in a bar. */
export const BAR = 16;

export interface Spot { string: number; fret: number }
export interface BassNote extends Spot {
  /** When it starts and how long it rings, in sixteenths. */
  at: number;
  len: number;
  /** How the hand gets to it from the note before. */
  joint?: Joint;
}

// What a note does in the bar: Root, its Octave, the Five, a Chord note, the
// chord's Top note (7 or 6), a Step between two notes, or the Lead to the next.
type Role = 'R' | 'O' | 'F' | 'C' | 'T' | 'S' | 'L';
type Slot = [at: number, len: number, role: Role];

const IDEAS: Record<Feel, Slot[][]> = {
  bounce: [
    [[0, 3, 'R'], [3, 1, 'R'], [6, 2, 'O'], [10, 1, 'C'], [11, 1, 'S'], [12, 2, 'O'], [14, 2, 'L']],
    [[0, 2, 'R'], [4, 1, 'O'], [6, 2, 'R'], [8, 2, 'F'], [11, 1, 'T'], [12, 2, 'O'], [14, 2, 'L']],
    [[0, 3, 'R'], [6, 1, 'O'], [7, 1, 'T'], [8, 2, 'F'], [10, 2, 'O'], [14, 2, 'L']],
    [[0, 2, 'R'], [3, 1, 'F'], [4, 2, 'O'], [7, 1, 'O'], [10, 2, 'T'], [12, 2, 'F'], [14, 1, 'L']],
    [[0, 1, 'R'], [2, 2, 'R'], [6, 2, 'O'], [8, 1, 'R'], [10, 2, 'F'], [12, 1, 'S'], [13, 3, 'L']],
  ],
  sing: [
    [[0, 4, 'R'], [4, 2, 'C'], [6, 2, 'S'], [8, 4, 'C'], [12, 2, 'S'], [14, 2, 'L']],
    [[0, 6, 'R'], [6, 2, 'C'], [8, 4, 'C'], [12, 2, 'S'], [14, 2, 'L']],
    [[0, 3, 'R'], [3, 3, 'C'], [6, 2, 'S'], [8, 6, 'C'], [14, 2, 'L']],
    [[0, 4, 'R'], [4, 4, 'C'], [8, 2, 'S'], [10, 2, 'C'], [12, 4, 'L']],
    [[0, 2, 'R'], [2, 2, 'S'], [4, 4, 'C'], [8, 2, 'S'], [10, 4, 'C'], [14, 2, 'L']],
  ],
  walk: [
    [[0, 4, 'R'], [4, 4, 'C'], [8, 4, 'C'], [12, 4, 'L']],
    [[0, 4, 'R'], [4, 4, 'S'], [8, 4, 'C'], [12, 4, 'L']],
    [[0, 4, 'R'], [4, 4, 'C'], [8, 4, 'C'], [12, 2, 'S'], [14, 2, 'L']],
    [[0, 4, 'R'], [4, 2, 'C'], [6, 2, 'S'], [8, 4, 'C'], [12, 4, 'L']],
    [[0, 4, 'R'], [4, 4, 'C'], [8, 2, 'C'], [10, 2, 'S'], [12, 4, 'L']],
  ],
};

function random(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mod = (n: number) => ((n % 12) + 12) % 12;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** The notes each chord can step through: the key most of the chords share,
 *  bent to the chord's own notes (G♯ over an E7 in A minor, not G). */
export function scalesFor(chords: Tone[][]): Set<number>[] {
  let best = -1, key = 0;
  for (let k = 0; k < 12; k++) {
    const inKey = new Set(MAJOR.map(s => (s + k) % 12));
    const fit = chords.reduce((n, c) => n + c.filter(t => inKey.has(t.pc)).length, 0);
    if (fit > best) { best = fit; key = k; }
  }
  const home = MAJOR.map(s => (s + key) % 12);
  return chords.map(c => {
    const own = new Set(c.map(t => t.pc));
    const foreign = c.map(t => t.pc).filter(p => !home.includes(p));
    return new Set([...home.filter(p => own.has(p) || !foreign.some(f => mod(f - p) === 1 || mod(p - f) === 1)), ...own]);
  });
}

interface Place { open: readonly number[]; area: AreaId }

const spotsOf = (midi: number, { open, area }: Place): Spot[] =>
  open.flatMap((o, string) => { const fret = midi - o; return fret >= AREAS[area].from && fret <= AREAS[area].to ? [{ string, fret }] : []; });
export const midiAt = (s: Spot, open: readonly number[]) => open[s.string] + s.fret;

function pitchesIn(place: Place): number[] {
  const all = new Set<number>();
  for (const o of place.open) for (let f = AREAS[place.area].from; f <= AREAS[place.area].to; f++) all.add(o + f);
  return [...all].sort((a, b) => a - b);
}

/** One try: a pitch for every slot of every bar, and how well it sits. */
function attempt(chords: Tone[][], scales: Set<number>[], feel: Feel, pitches: number[], rnd: () => number) {
  const pick = <V,>(xs: V[]) => xs[Math.floor(rnd() * xs.length)];
  const has = new Set(pitches);
  const ideas = IDEAS[feel];
  const idea = pick(ideas);
  const turn = chords.length > 2 ? pick(ideas.filter(i => i !== idea)) : idea;
  let cost = 0;

  // Where every bar begins, first: each lead note needs to know its target.
  const starts: number[] = [];
  chords.forEach((c, i) => {
    const root = c.find(t => t.num === 1)?.pc ?? c[0].pc;
    const near = starts[i - 1] ?? pitches[Math.floor(pitches.length * 0.3)];
    const roots = pitches.filter(p => mod(p) === root);
    let start = roots.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
    if (feel === 'bounce') start = roots.find(p => has.has(p + 12)) ?? start;
    // A line that sings may begin on the 3 or the 5 when that lies closer.
    if (feel === 'sing' && i > 0 && rnd() < 0.4) {
      const close = pitches.filter(p => p !== near && Math.abs(p - near) <= 2 && c.some(t => t.pc === mod(p) && (t.num === 3 || t.num === 5)));
      if (close.length) start = pick(close);
    }
    starts.push(start);
  });

  const bars = chords.map((c, i) => {
    const root = c.find(t => t.num === 1)?.pc ?? c[0].pc;
    const five = c.find(t => t.num === 5)?.pc ?? root;
    const top = c.find(t => t.num === 7 || t.num === 6)?.pc ?? five;
    const own = new Set(c.map(t => t.pc));
    const next = starts[(i + 1) % chords.length];
    const low = pitches.find(p => mod(p) === root && has.has(p + 12)) ?? pitches.find(p => mod(p) === root)!;
    const base = feel === 'bounce' ? low : starts[i];
    let last = starts[i];
    const closest = (pc: number, to: number) => pitches.filter(p => mod(p) === pc).reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a));
    const slots = i === chords.length - 1 ? turn : idea;
    return slots.map(([at, len, role], k) => {
      let p = last;
      if (k === 0) p = starts[i];
      else if (role === 'R') p = closest(root, base);
      else if (role === 'O') p = has.has(low + 12) ? low + 12 : closest(five, low - 5);
      else if (role === 'F') p = closest(five, low + 7);
      else if (role === 'T') p = closest(top, low + 10);
      else if (role === 'C') {
        const options = pitches.filter(x => x !== last && own.has(mod(x)) && Math.abs(x - last) <= 8);
        if (options.length) p = pick(options);
      } else if (role === 'S') {
        const options = pitches.filter(x => x !== last && scales[i].has(mod(x)) && Math.abs(x - last) <= 2);
        if (options.length) p = pick(options);
      } else {
        const options = pitches.filter(x => x !== last && x !== next && (
          Math.abs(x - next) === 1 || (Math.abs(x - next) === 2 && scales[i].has(mod(x))) || (Math.abs(x - next) === 5 && own.has(mod(x)))));
        if (options.length) p = pick(options);
        if (Math.abs(p - last) > 5) cost += 3;
        if (!own.has(mod(p)) && !scales[i].has(mod(p))) cost += 0.6;   // outside notes are a spice
      }
      const leap = Math.abs(p - last);
      if (k > 0) {
        if (leap === 0) cost += role === 'R' ? 0.2 : 2.5;
        else if (leap === 12) cost += feel === 'bounce' ? 0 : 1.5;
        else if (leap > 7) cost += 2.5;
        else if (leap === 6) cost += 1;
      }
      last = p;
      return { at, len, midi: p };
    });
  });

  const flat = bars.flat();
  flat.forEach((n, i) => {   // back and forth between two notes is no tune
    const a = flat[i - 2], b = flat[i - 1], z = flat[i - 3];
    if (a && z && feel !== 'bounce' && a.midi === n.midi && z.midi === b.midi) cost += 2;
    if (b && Math.abs(n.midi - b.midi) > 9 && Math.abs(n.midi - b.midi) !== 12) cost += 2;
  });
  if (feel !== 'bounce') cost += Math.max(0, 5 - new Set(flat.map(n => n.midi)).size) * 1.5;
  return { bars, cost };
}

/** Marks the joints a hand would really make, one a bar at the most. */
export function withJoints(bars: BassNote[][]): BassNote[][] {
  const reach = (a: BassNote, b: BassNote) => (a.string === b.string ? b.fret - a.fret : 0);
  const touching = (a: BassNote, b: BassNote) => a.at + a.len >= b.at;
  return bars.map((bar, i) => {
    const out = bar.map(n => ({ ...n, joint: undefined as Joint | undefined }));
    const before = i > 0 ? bars[i - 1][bars[i - 1].length - 1] : null;
    const into = before && before.at + before.len >= BAR && before.fret > 0 && bar[0].fret > 0 ? reach(before, bar[0]) : 0;
    const slide = into && Math.abs(into) <= 4 ? () => { out[0].joint = into > 0 ? '/' : '\\'; } : null;
    const inner = bar.flatMap((n, k) => {
      const d = k > 0 && touching(bar[k - 1], n) ? reach(bar[k - 1], n) : 0;
      return d && Math.abs(d) <= 2 ? [() => { out[k].joint = d > 0 ? 'h' : 'p'; }] : [];
    });
    // Every other bar would rather arrive with a slide, so they don't all sound alike.
    const mark = i % 2 && slide ? slide : inner[i % Math.max(1, inner.length)] ?? slide;
    mark?.();
    return out;
  });
}

const TRIES = 80;

/** One bar for each chord. */
export function writeLine(chords: Tone[][], feel: Feel, area: AreaId, open: readonly number[], seed: number): BassNote[][] {
  if (!chords.length || chords.some(c => !c.length)) return [];
  const place = { open, area };
  const pitches = pitchesIn(place);
  const scales = scalesFor(chords);
  const rnd = random(seed * 7919 + chords.length * 31 + feel.length);
  let best: { bars: BassNote[][]; cost: number } | null = null;
  for (let i = 0; i < TRIES; i++) {
    const { bars, cost } = attempt(chords, scales, feel, pitches, rnd);
    const placed = withJoints(bars.map(bar => bar.map(n => ({ at: n.at, len: n.len, ...spotsOf(n.midi, place)[0] }))));
    // A bar without a single joint is a little stiffer to play and to hear.
    const total = cost + placed.filter(bar => !bar.some(n => n.joint)).length * 0.8;
    if (!best || total < best.cost) best = { bars: placed, cost: total };
  }
  return best!.bars;
}

export interface Swap extends Spot { midi: number }

/** Notes that could stand in for one of the line's: the chord's own first, then steps. */
export function swapsFor(bars: BassNote[][], bar: number, k: number, chords: Tone[][], area: AreaId, open: readonly number[]): Swap[] {
  const place = { open, area };
  const flat = bars.flat();
  const at = bars.slice(0, bar).reduce((n, b) => n + b.length, 0) + k;
  const now = midiAt(flat[at], open);
  const around = [flat[at - 1], flat[at + 1]].filter(Boolean).map(n => midiAt(n, open));
  const own = new Set(chords[bar].map(t => t.pc)), scale = scalesFor(chords)[bar];
  const far = (m: number) => around.reduce((n, a) => n + Math.abs(a - m), 0) + (around.includes(m) ? 4 : 0);
  const near = (keep: (m: number) => boolean) => pitchesIn(place).filter(m => m !== now && keep(m)).sort((a, b) => far(a) - far(b));
  const inside = near(m => own.has(mod(m))).slice(0, 3);
  const steps = near(m => !own.has(mod(m)) && scale.has(mod(m))).slice(0, 2);
  return [...inside, ...steps].map(midi => ({ midi, ...spotsOf(midi, place)[0] })).sort((a, b) => a.midi - b.midi);
}
