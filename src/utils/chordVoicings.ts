import { Chord as TonalChord, Interval, Note as TonalNote } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { STRING_COUNT, TUNINGS } from './musicTheory';

// ── Chord shapes ─────────────────────────────────────────────────────────────
// The one place the app gets a shape to play from. Shapes come from a book of
// the ones guitarists really use, root in the bass; only a chord or tuning the
// book does not cover is worked out note by note, under the same rules a hand
// lives by: four fingers, four frets, nothing open under a barre.
//
// Shapes are written low E first, x = not played.

// ── The one playability standard ─────────────────────────────────────────────

export interface PlayabilityRules {
  /** Fewest strings a shape may sound. Triad tools pass 3. */
  minNotes?: number;
  /** How many inner strings may be skipped — muting one mid-shape is hard. */
  maxInnerGaps?: number;
}

/** How many fingers a shape takes. The index may lie across the lowest fret
 *  (unless an open string rings under it), and the last run of neighbouring
 *  strings may share one flattened finger (x24444). */
export function fingersFor(voicing: FretPosition[]): number {
  const fretted = voicing.filter(p => p.fret > 0).sort((a, b) => a.string - b.string);
  if (!fretted.length) return 0;
  const low = Math.min(...fretted.map(p => p.fret));
  const atLow = fretted.filter(p => p.fret === low);
  const from = atLow[0].string, to = atLow[atLow.length - 1].string;
  const openUnder = voicing.some(p => p.fret === 0 && p.string > from && p.string < to);
  const index = openUnder ? atLow.length : 1;

  const above = fretted.filter(p => p.fret > low);
  let run = 0;
  const top = Math.max(...voicing.map(p => p.string));
  const last = above[above.length - 1];
  if (last?.string === top) {
    run = 1;
    while (above.some(p => p.string === top - run && p.fret === last.fret)) run++;
  }
  return index + above.length - Math.max(0, run - 1);
}

export function isPlayable(voicing: FretPosition[], rules: PlayabilityRules = {}): boolean {
  const { minNotes = 4, maxInnerGaps = 1 } = rules;
  if (voicing.length < minNotes) return false;
  const strings = voicing.map(p => p.string).sort((a, b) => a - b);
  if (strings[strings.length - 1] - strings[0] + 1 - strings.length > maxInnerGaps) return false;
  const frets = voicing.map(p => p.fret).filter(f => f > 0);
  if (!frets.length) return true;
  if (Math.max(...frets) - Math.min(...frets) > 3) return false;
  return fingersFor(voicing) <= 4;
}

// ── The book ─────────────────────────────────────────────────────────────────

/** Open chords, exactly as they are taught. */
const OPEN: Record<string, string> = {
  C: 'x32010', D: 'xx0232', E: '022100', F: '133211', G: '320003', A: 'x02220',
  Dm: 'xx0231', Em: '022000', Am: 'x02210',
  C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001', A7: 'x02020', B7: 'x21202',
  Dm7: 'xx0211', Em7: '020000', Am7: 'x02010', Bm7: 'x20202',
  Cmaj7: 'x32000', Dmaj7: 'xx0222', Emaj7: '021100', Fmaj7: 'xx3210', Gmaj7: '320002', Amaj7: 'x02120',
  Csus2: 'x30033', Dsus2: 'xx0230', Fsus2: 'xx3011', Gsus2: '300233', Asus2: 'x02200',
  Csus4: 'x33011', Dsus4: 'xx0233', Esus4: '022200', Gsus4: '330013', Asus4: 'x02230',
  Cadd9: 'x32030', Eadd9: '024100', Gadd9: '320203', Aadd9: 'x02420', Emadd9: '024000', Amadd9: 'x02410',
  C6: 'x32210', D6: 'xx0202', E6: '022120', G6: '320000', A6: 'x02222',
  Dm6: 'xx0201', Em6: '022020', Am6: 'x02212', E9: '020102', Em11: '000000', Esus2: '024400',
  Caug: 'x32110', Daug: 'xx0332', Eaug: '032110', Gaug: '321003', Aaug: 'x03221',
  'C/E': '032010', 'C/G': '332010', 'G/B': 'x20003', 'D/F#': '200232', 'D/A': 'x00232', 'F/C': 'x33211',
  'Am/G': '302210', 'Am/E': '002210', 'G/D': 'xx0003', 'E/B': 'x22100', 'A/E': '002220', 'A/C#': 'x42220',
};

/** Movable shapes, the root on string `r` (0 = low E). They slide up the neck. */
const MOVABLE: Record<string, [r: number, shape: string][]> = {
  '':     [[0, '022100'], [1, 'x02220'], [2, 'xx0232'], [1, 'x32010']],
  m:      [[0, '022000'], [1, 'x02210'], [2, 'xx0231']],
  '5':    [[0, '022xxx'], [1, 'x022xx'], [2, 'xx023x']],
  '7':    [[0, '020100'], [1, 'x02020'], [2, 'xx0212'], [1, 'x3231x']],
  m7:     [[0, '020000'], [1, 'x02010'], [2, 'xx0211']],
  maj7:   [[0, '0x110x'], [1, 'x02120'], [2, 'xx0222'], [1, 'x32000']],
  mMaj7:  [[0, '021000'], [1, 'x02110'], [2, 'xx0221']],
  '6':    [[0, '1x021x'], [1, 'x02222'], [2, 'xx0202']],
  m6:     [[0, '1x011x'], [1, 'x20102'], [2, 'xx0201']],
  sus2:   [[1, 'x02200'], [2, 'xx0230']],
  sus4:   [[0, '022200'], [1, 'x02230'], [2, 'xx0233']],
  '7sus4': [[0, '020200'], [1, 'x02030'], [2, 'xx0213']],
  add9:   [[2, 'xx2102'], [1, 'x3203x']],
  madd9:  [[2, 'xx2002'], [1, 'x3103x']],
  '9':    [[1, 'x10111'], [0, '020102']],
  m9:     [[1, 'x20222'], [0, '020002']],
  maj9:   [[1, 'x1021x'], [0, '0x1102']],
  '6/9':  [[1, 'x10011'], [0, '100011']],
  '11':   [[1, 'x00000'], [0, '2x2100']],
  m11:    [[0, '2x2200'], [1, 'x00010']],
  '13':   [[0, '0x012x'], [1, 'x10113']],
  m13:    [[0, '0x002x']],
  '7b9':  [[1, 'x1010x'], [0, '020101']],
  '7#9':  [[1, 'x1012x']],
  dim:    [[1, 'x0121x'], [2, 'xx0131'], [0, '0120xx']],
  dim7:   [[1, 'x1202x'], [2, 'xx0101'], [0, '1x010x']],
  m7b5:   [[1, 'x0101x'], [0, '1x110x'], [2, 'xx0111']],
  aug:    [[1, 'x2100x'], [2, 'xx2110']],
  '7#5':  [[0, '0x011x'], [1, 'x03021']],
};

const LAST_FRET = 15;
const STANDARD = TUNINGS[0].notes;
const midi = (n: string) => TonalNote.midi(n) ?? 0;
const pc = (n: string) => TonalNote.chroma(n) ?? 0;

const read = (shape: string, up = 0): FretPosition[] =>
  [...shape].flatMap((f, string) => (f === 'x' ? [] : [{ string, fret: Number(f) + up }]));
const lowest = (v: FretPosition[]) => Math.min(...v.map(p => p.fret));

/** C/E → C: the chord without its slash bass (C6/9 is left alone). */
export const withoutBass = (name: string) => name.replace(/\/[A-G][b#]?$/, '');
const bassOf = (name: string) => name.match(/\/([A-G][b#]?)$/)?.[1] ?? null;

/** The name's root (0–11) and every way its quality is written. */
function parse(name: string) {
  const data = TonalChord.get(withoutBass(name));
  if (data.empty || !data.tonic) return null;
  return { root: pc(data.tonic), kinds: [...data.aliases, name.replace(/^[A-G][b#]*/, '')].map(a => (a === 'M' ? '' : a)), data };
}

/** Shapes from the book, in standard tuning, for a root given as a pitch class. */
function fromBook(root: number, kinds: string[], bass: number | null): FretPosition[][] {
  const out: FretPosition[][] = [];
  for (const [name, shape] of Object.entries(OPEN)) {
    const m = withoutBass(name).match(/^([A-G][b#]?)(.*)$/)!;
    const b = bassOf(name);
    if (pc(m[1]) === root && kinds.includes(m[2]) && (b ? pc(b) : null) === bass) out.push(read(shape));
  }
  if (bass != null) return out;
  const kind = Object.keys(MOVABLE).find(k => kinds.includes(k));
  const slid = (kind == null ? [] : MOVABLE[kind]).map(([r, shape]) => {
    const up = (root - pc(STANDARD[r]) - Number(shape[r]) + 24) % 12;
    return { v: read(shape, up), r };
  }).filter(({ v }) => Math.max(...v.map(p => p.fret)) <= LAST_FRET && lowest(v) < 12 && isPlayable(v, { minNotes: 3 }))
    // Lowest first; a barre is preferred to a small shape a few frets below it.
    .sort((a, b) => lowest(a.v) + (a.r === 2 ? 3 : 0) - lowest(b.v) - (b.r === 2 ? 3 : 0));
  const [first, ...rest] = [...out, ...slid.map(s => s.v)];
  if (!first) return [];
  // Not the same shape twice, once with a string less.
  const all = [first, ...rest.sort((a, b) => lowest(a) - lowest(b))];
  return all.filter((v, i) => !all.some((o, j) => (o.length > v.length || (o.length === v.length && j < i))
    && v.every(p => o.some(q => q.string === p.string && q.fret === p.fret))));
}

/** A chord or tuning the book does not know: every shape a hand can hold with
 *  the right bass and the notes that make the chord, best one per area. */
function workOut(name: string, tuning: string[]): FretPosition[][] {
  const info = parse(name);
  if (!info) return [];
  const { data } = info;
  const slash = bassOf(name);
  const bass = slash ? pc(slash) : info.root;
  const tones = new Set([...data.notes.map(pc), bass]);
  // The perfect 5th may go; so may the 9 under an 11, and both under a 13.
  const has = (n: string) => data.intervals.some(iv => iv.startsWith(n));
  const required = data.notes.filter((_, i) => {
    const iv = data.intervals[i];
    if (data.notes.length < 4) return true;
    return !(iv === '5P' || (iv === '9M' && (has('11') || has('13'))) || (iv.startsWith('11') && has('13')));
  }).map(pc);
  const need = data.notes.length < 3 ? 3 : 4;
  const open = tuning.map(pc);

  const areas = new Map<number, { v: FretPosition[]; cost: number }>();
  for (let from = 1; from <= 9; from++) {
    const options = open.map(o => {
      const frets = from === 1 && tones.has(o) ? [0] : [];
      for (let f = from; f <= from + 3; f++) if (tones.has((o + f) % 12)) frets.push(f);
      return frets;
    });
    const visit = (s: number, v: FretPosition[], gaps: number) => {
      if (s === STRING_COUNT) {
        if (v.length < need || !required.every(r => v.some(p => (open[p.string] + p.fret) % 12 === r))) return;
        if (!isPlayable(v, { minNotes: need })) return;
        const frets = v.map(p => p.fret).filter(f => f > 0);
        const at = frets.length ? Math.min(...frets) : 0;
        const inner = v[v.length - 1].string - v[0].string + 1 - v.length;
        const cost = fingersFor(v) * 1.2 + at * 0.35 + inner * 2 - v.length * 0.9 + (frets.length ? Math.max(...frets) - at : 0) * 0.5;
        const area = Math.floor(at / 4);
        const best = areas.get(area);
        if (!best || cost < best.cost) areas.set(area, { v: [...v], cost });
        return;
      }
      if (!v.length) {
        for (const f of options[s]) if ((open[s] + f) % 12 === bass) visit(s + 1, [{ string: s, fret: f }], 0);
        if (s < 2 || (s === 2 && need === 4)) visit(s + 1, v, 0);
        return;
      }
      for (const f of options[s]) visit(s + 1, [...v, { string: s, fret: f }], gaps);
      // Leave this string out: the first inner one, or everything from here up.
      if (gaps === 0) visit(s + 1, v, 1);
      visit(STRING_COUNT, v, gaps);
    };
    visit(0, [], 0);
  }
  return [...areas.entries()].sort((a, b) => a[0] - b[0]).map(([, x]) => x.v);
}

/** On a bass a chord is played one note after another: from the lowest note up,
 *  all in one hand position, sometimes two on a string. One shape from every
 *  place on the three lower strings where that lowest note is. */
function bassShapes(name: string, tuning: string[]): FretPosition[][] {
  const info = parse(name);
  if (!info) return [];
  const slash = bassOf(name);
  const low = slash ? pc(slash) : info.root;
  const open = tuning.map(midi);
  const big = info.data.intervals.length > 4;   // a 9 or more: the 5 is the one to spare
  const steps = info.data.intervals.filter(iv => !(big && iv === '5P')).map(iv => Interval.semitones(iv) ?? 0);
  const above = (n: number) => (((info.root + n - low) % 12) + 12) % 12;
  // The 9 where it belongs, over the octave, if the hand gets there; else beside the 1.
  const ways = [slash ? steps.map(above) : steps, steps.map(above)].map(w => [...new Set([0, ...w])].sort((a, b) => a - b));
  const out: FretPosition[][] = [];
  for (let s = 0; s < tuning.length - 1; s++) for (let f = 0; f < 12; f++) {
    if ((open[s] + f) % 12 !== low) continue;
    let best: { v: FretPosition[]; cost: number } | null = null;
    const climb = (way: number[], i: number, v: FretPosition[]) => {
      const frets = v.map(p => p.fret), reach = Math.max(...frets) - Math.min(...frets);
      if (reach > 4) return;
      if (i === way.length) {
        const cost = reach + v.filter((p, k) => k && p.string === v[k - 1].string).length * 0.4;
        if (!best || cost < best.cost) best = { v, cost };
        return;
      }
      for (let t = v[i - 1].string; t < tuning.length; t++) {
        const fret = open[s] + f + way[i] - open[t];
        if (fret >= 0) climb(way, i + 1, [...v, { string: t, fret }]);
      }
    };
    for (const way of ways) if (!best) climb(way, 1, [{ string: s, fret: f }]);
    if (best) out.push((best as { v: FretPosition[] }).v);
  }
  // Lowest on the neck first; a wide stretch waits for the easier ones.
  const place = (v: FretPosition[]) => {
    const frets = v.map(p => p.fret);
    return frets.reduce((a, b) => a + b, 0) / v.length + (Math.max(...frets) - Math.min(...frets) > 3 ? 5 : 0);
  };
  return out.sort((a, b) => place(a) - place(b));
}

const cache = new Map<string, FretPosition[][]>();

/** Shapes for a chord, the most familiar first, then up the neck. */
export function findChordVoicings(name: string, count = 6, tuning: string[] = STANDARD): FretPosition[][] {
  const id = `${name}|${tuning.join()}`;
  let shapes = cache.get(id);
  if (!shapes && tuning.length === 4) cache.set(id, shapes = bassShapes(name, tuning));
  if (!shapes) {
    const info = parse(name);
    const slash = bassOf(name);
    const bass = info && slash && pc(slash) !== info.root ? pc(slash) : null;
    // Tuned evenly down, the same shapes sound lower: look up the higher name.
    const shifts = tuning.map((n, i) => midi(STANDARD[i]) - midi(n));
    const even = shifts.every(d => d === shifts[1]);
    const upper = shifts.slice(1).every(d => d === shifts[1]);   // only the low string differs (drop tunings)
    const move = (n: number) => (n + shifts[1] + 120) % 12;
    const booked = info && upper ? fromBook(move(info.root), info.kinds, bass == null ? null : move(bass)) : [];
    shapes = even ? booked : booked.filter(v => v[0].string > 0);
    if (!shapes.length) shapes = workOut(name, tuning);
    cache.set(id, shapes);
  }
  return shapes.slice(0, count).map(v => v.map(p => ({ ...p })));
}

/** The shape everyone knows, for a chord added by name. */
export const familiarShape = (name: string, tuning: string[] = STANDARD): FretPosition[] => findChordVoicings(name, 1, tuning)[0] ?? [];
