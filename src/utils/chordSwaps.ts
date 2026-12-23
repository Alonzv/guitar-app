import { Chord, Note, Scale } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { findChordVoicings, isPlayable, withoutBass } from './chordVoicings';
import type { Key } from './melodyChords';

// ── Other chords for the one you have ────────────────────────────────────────
// For a chord between its neighbours: another chord in its place, a chord that
// leads into it, or the same chord with another colour. What may stand in for a
// chord shares notes with it, so a tune over it usually still fits. Everything
// is worked out here, and only shapes a hand can hold get through.

export interface Swap { name: string; shape: FretPosition[] }
export interface Swaps { instead: Swap[]; leading: Swap[]; color: Swap[] }

const pc = (n: number) => ((n % 12) + 12) % 12;
const chroma = (n: string) => Note.chroma(n) ?? 0;

interface Parsed { root: number; tonic: string; suffix: string; tones: number[]; minor: boolean; dim: boolean; dominant: boolean }

function parse(name: string): Parsed | null {
  const m = withoutBass(name).match(/^([A-G][b#]?)(.*)$/);
  const info = Chord.get(withoutBass(name));
  if (!m || info.empty) return null;
  const has = (iv: string) => info.intervals.includes(iv);
  return {
    root: chroma(m[1]), tonic: m[1], suffix: m[2], tones: info.notes.map(chroma),
    minor: has('3m') && !has('5d'), dim: has('3m') && has('5d'), dominant: has('3M') && has('7m'),
  };
}

const scaleOf = (key: Key) => Scale.get(`${key.root} ${key.minor ? 'minor' : 'major'}`).notes;
const up = (root: string, interval: string) => Note.simplify(Note.transpose(root, interval)) || root;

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
export function shapesThrough(chords: { name: string; lead?: string }[], tuning: string[]): { shape: FretPosition[]; lead: FretPosition[] | null }[] {
  let near: FretPosition[] | null = null;
  const out: { shape: FretPosition[]; lead: FretPosition[] | null }[] = [];
  for (const c of chords) {
    const lead: FretPosition[] | null = c.lead ? closestShape(c.lead, near, tuning) : null;
    const shape: FretPosition[] = closestShape(c.name, lead?.length ? lead : near, tuning);
    if (shape.length) near = shape;
    out.push({ shape, lead });
  }
  return out;
}

/** From this rank on, an idea only fills in when there are fewer than two. */
const SPARE = 3;

interface Idea { name: string; rank: number }

/** Another chord in its place. */
function instead(target: Parsed, key: Key, before: Parsed | null, after: Parsed | null): Idea[] {
  const triad = target.tones.slice(0, 3);
  const shared = (tones: number[]) => triad.filter(t => tones.includes(t)).length;
  const home = chroma(key.root);
  const step = pc(target.root - home);
  const ideas: Idea[] = [];

  // Chords of the key that share most of its notes; when one more note lets a
  // chord hold all of them, that is the fuller choice (Am7 for C, Fmaj7 for Am).
  const scale = scaleOf(key);
  chordsOfKey(key).forEach((name, i) => {
    const c = parse(name)!;
    if (c.root === target.root || !shared(c.tones)) return;
    if (shared(c.tones) < 2) { ideas.push({ name, rank: c.dim ? 7 : 5 }); return; }
    const seventh = chroma(scale[(i + 6) % 7]);
    const full = !c.dim && triad.every(t => c.tones.includes(t) || t === seventh);
    const suffix = !full ? c.suffix : pc(seventh - c.root) === 11 ? 'maj7' : c.minor ? 'm7' : '7';
    ideas.push({ name: c.tonic + suffix, rank: c.dim ? 4.5 : full ? 1 : 1.3 });
  });

  if (after) {
    // The chord that pulls to the next one: G → E7 on the way to Am.
    const pull = `${up(after.tonic, '5P')}7`;
    const p = parse(pull)!;
    const same = p.root === target.root && !target.minor;
    if (!same && !after.dim && shared(p.tones) >= 1) ideas.push({ name: pull, rank: 2.4 - shared(p.tones) * 0.5 });
    // A half step above the next chord, in place of the one that pulls to it.
    if (same && (step === 7 || target.dominant)) ideas.push({ name: `${up(after.tonic, '2m')}7`, rank: 2.9 });
  }
  if (step === 7 && !target.minor && !target.dim) ideas.push({ name: `${up(target.tonic, '3M')}dim7`, rank: key.minor ? 1.5 : 3.2 });   // E → G♯dim7
  if (!key.minor) {
    if (step === 5 && !target.minor) ideas.push({ name: `${target.tonic}m`, rank: 1.6 });   // F → Fm in C
    if (step === 2 && target.minor) ideas.push({ name: `${up(key.root, '4P')}m`, rank: 2.6 });
    if (step === 7) ideas.push({ name: up(key.root, '7m'), rank: 2.8 });                       // G → B♭ in C
  } else {
    if (step === 7 && target.minor) ideas.push({ name: target.tonic, rank: 0.8 });             // Em → E in A minor
    if (step === 5 && target.minor) ideas.push({ name: target.tonic, rank: 1.8 });             // Dm → D in A minor
  }
  // Standing still beside a neighbour is not much of a change.
  return ideas.map(x => {
    const r = parse(x.name)!.root;
    return { ...x, rank: x.rank + (before?.root === r ? 2.5 : 0) + (after?.root === r ? 2.5 : 0) };
  });
}

/** A chord just before it that leads in. */
function leading(target: Parsed, key: Key, before: Parsed | null): Idea[] {
  if (target.dim) return [];
  const { tonic, root } = target;
  const from = before ? pc(before.root - root) : -1;
  const home = root === chroma(key.root) && target.minor === key.minor;
  const plain = target.tones.length === 3 && !target.minor && !/sus|aug/.test(target.suffix);
  const ideas: Idea[] = [{ name: `${up(tonic, '5P')}7`, rank: from === 7 ? 2.2 : 1 }];
  // C → G/B → Am: the bass walks down into it.
  if (from === 3 && target.minor && before && !before.minor) ideas.push({ name: `${up(tonic, '7m')}/${up(tonic, '2M')}`, rank: 0.5 });
  // G → G♯dim7 → Am: the bass climbs into it.
  ideas.push({ name: `${up(tonic, '-2m')}dim7`, rank: from === 10 ? 0.8 : 3.2 });
  if (home && !key.minor) ideas.push({ name: `${up(tonic, '4P')}m`, rank: from === 5 ? 0.6 : 2 });
  if (plain) ideas.push({ name: `${tonic}sus4`, rank: 2.4 });
  ideas.push({ name: `${up(tonic, '2m')}7`, rank: 3 });
  return ideas;
}

/** The same chord with one more note, or with another bass. */
function color(target: Parsed, key: Key, before: Parsed | null, after: Parsed | null): Idea[] {
  const { tonic, root, suffix } = target;
  const scale = new Set(scaleOf(key).map(chroma));
  const pulls = pc(root - chroma(key.root)) === (key.minor ? 10 : 7) || (key.minor && pc(root - chroma(key.root)) === 7);
  const more: Record<string, string[]> = {
    '': pulls ? ['7', 'sus4'] : ['maj7', 'add9'], m: ['m7', 'm9', '7sus4'], '7': ['9', '13', '7sus4'], m7: ['m9', 'm11', '7sus4'], maj7: ['maj9', '6'],
    dim: ['m7b5', 'dim7'], sus4: ['7sus4', ''], sus2: ['add9', ''], add9: ['maj9', '6'], '6': ['maj7', 'add9'], '9': ['13', '7'], m9: ['m11', 'm7'], maj9: ['maj7', '6'],
  };
  const ideas = (more[suffix] ?? []).map((s, i) => {
    const added = Chord.get(tonic + s).notes.map(chroma).filter(t => !target.tones.includes(t));
    // On a blues 7th the added note need not belong to the key.
    return { name: tonic + s, rank: 1 + i * 0.5 + (suffix === '7' || suffix === 'dim' ? 0 : added.filter(t => !scale.has(t)).length * 4) };
  }).filter(x => x.rank < 4);
  // The bass walks: C → G/B → Am.
  if (before && after && target.tones.length === 3 && !target.dim && !/sus|aug/.test(suffix)) {
    const notes = Chord.get(tonic + suffix).notes;
    for (const raw of notes.slice(1)) {
      const n = Note.simplify(raw) || raw;
      const a = pc(before.root - chroma(n)), b = pc(chroma(n) - after.root);
      if ((a === b || Math.abs(a - b) === 1) && [1, 2].includes(a) && [1, 2].includes(b)) ideas.push({ name: `${tonic}${suffix}/${n}`, rank: 0.5 });
      if ((pc(-a) === pc(-b) || Math.abs(pc(-a) - pc(-b)) === 1) && [1, 2].includes(pc(-a)) && [1, 2].includes(pc(-b))) ideas.push({ name: `${tonic}${suffix}/${n}`, rank: 0.5 });
    }
  }
  return ideas;
}

/** `current` is what now stands in the target's place; the leading chords lead to it. */
export function swapsFor(name: string, at: { key: Key; tuning: string[]; current?: string; before?: string | null; after?: string | null; near?: FretPosition[] | null }): Swaps {
  const target = parse(name), now = parse(at.current ?? name);
  if (!target || !now) return { instead: [], leading: [], color: [] };
  const before = at.before ? parse(at.before) : null, after = at.after ? parse(at.after) : null;
  const taken = new Set<string>([name]);
  const pick = (ideas: Idea[], count: number, except: string[] = []): Swap[] => {
    const out: Swap[] = [];
    for (const { name: n, rank } of [...ideas].sort((a, b) => a.rank - b.rank)) {
      if (out.length === count || (out.length >= 2 && rank >= SPARE)) break;
      if (except.includes(n) || taken.has(n)) continue;
      const shape = closestShape(n, at.near ?? null, at.tuning);
      if (!shape.length || Math.min(...shape.map(p => p.fret)) > 9) continue;
      taken.add(n);
      out.push({ name: n, shape });
    }
    return out;
  };
  const beside = [at.before, at.after].filter((x): x is string => !!x);
  const result = { instead: pick(instead(target, at.key, before, after), 4, beside), color: pick(color(target, at.key, before, after), 2) };
  taken.clear();   // the same chord may both replace one and lead to it
  taken.add(at.current ?? name);
  return { ...result, leading: pick(leading(now, at.key, before), 3, at.before ? [at.before] : []) };
}
