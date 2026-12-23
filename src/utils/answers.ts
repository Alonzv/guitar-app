import { Chord, Note } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import type { Pick } from '../services/pick';
import { findChordVoicings } from './chordVoicings';
import { formatChordName } from './chordIdentifier';
import { prettyNote } from './dotLabels';
import { INTERVALS, spellInterval } from './intervals';
import { keyRoot } from './melodyChords';
import { scaleLabel, spelledScale } from './scaleNames';

// ── Search that answers ──────────────────────────────────────────────────────
// "Am", "טריאדה Am", "D dorian", "לה מינור", "טרצה קטנה": the chord, scale or
// interval itself, each opening its tool right there. It knows names only, in
// Hebrew and English; one word it does not know and it stays out of the way,
// and the search looks for a tool instead.

export interface Answer {
  id: string;
  /** A name in Latin letters (Am, D Dorian), or words in the player's language. */
  title: string;
  words?: boolean;
  /** What it is, and the notes in it. */
  kind: { en: string; he: string };
  notes?: string;
  stop: string;
  sub?: string;
  pick: Pick;
  /** A chord comes with its shape. */
  chord?: { name: string; shape: FretPosition[] };
}

// ── The words ────────────────────────────────────────────────────────────────

const dict = (rows: Record<string, string>) => {
  const m = new Map<string, string>();
  for (const [value, words] of Object.entries(rows)) for (const w of words.split('|')) m.set(w, value);
  return m;
};
const ROOT_HE = dict({ C: 'דו', D: 'רה', E: 'מי', F: 'פה', G: 'סול', A: 'לה', B: 'סי' });
const SIGNS = dict({ '#': 'sharp|דיאז', b: 'flat|במול' });
const TOPICS = dict({ chord: 'chord|chords|אקורד|אקורדים', triad: 'triad|triads|טריאדה|טריאדות|טריאדת', scale: 'scale|scales|mode|סולם|סולמות|מודוס|מוד', interval: 'interval|intervals|אינטרוול|מרווח' });
const FILLERS = new Set("the|of|in|on|from|how|to|play|what|is|an|של|על|את|מה|זה|זו|מהו|מהי|איך|מנגנים|לנגן|מ|natural|טבעי".split('|'));
const QUALITY = dict({
  m: "minor|min|מינור|מינורי|קטנה|קטן", maj: "major|maj|מז'ור|מג'ור|מאז'ור|מז'ורי|מגורי|מזור|מגור|גדולה|גדול",
  dim: 'dim|diminished|מוקטן|מוקטנת', aug: 'aug|augmented|מוגדל|מוגדלת', perfect: 'perfect|זכה|זך',
});
const SCALE_WORDS = dict({
  dorian: 'dorian|דוריאן|דורי', phrygian: "phrygian|פריגי|פריגיאן|פריג'יאן", lydian: 'lydian|לידי|לידיאן', mixolydian: 'mixolydian|מיקסולידי|מיקסולידיאן',
  locrian: 'locrian|לוקרי|לוקריאן', blues: 'blues|בלוז', pentatonic: 'pentatonic|pentatonics|פנטטוני|פנטטונית|פנטטוניק', harmonic: 'harmonic|הרמוני',
  melodic: 'melodic|מלודי', dominant: 'dominant|דומיננטי|דומיננט', double: 'double|כפול', whole: 'whole|שלם|שלמים', tone: 'tone|טון|טונים',
});
const NOUNS = dict({
  1: 'unison|אוניסון', 2: 'second|2nd|סקונדה', 3: 'third|3rd|טרצה|שלישית', 4: 'fourth|4th|קוורטה', 5: 'fifth|5th|קווינטה|קוינטה|חמישית',
  6: 'sixth|6th|סקסטה', 7: 'seventh|7th|ספטימה', 8: 'octave|8th|אוקטבה', tritone: 'tritone|טריטון',
});
const SMALL_BIG: Record<string, [number, number]> = { 2: [1, 2], 3: [3, 4], 6: [8, 9], 7: [10, 11] };
const DEGREES: Record<string, number> = { b2: 1, b3: 3, '#4': 6, b5: 6, '#5': 8, b6: 8, b7: 10 };

/** Where a scale is at home when no note was given: D dorian, A minor pentatonic. */
const HOME: Record<string, string> = {
  dorian: 'D', phrygian: 'E', lydian: 'F', mixolydian: 'G', locrian: 'B', 'minor pentatonic': 'A', blues: 'A', 'harmonic minor': 'A', 'melodic minor': 'A', 'phrygian dominant': 'E',
};

// Chord endings: as typed → [how it is written, and the Chord Builder's two choices].
const ENDINGS: Record<string, [string, string?, string?]> = {
  '': ['', 'M', ''], maj: ['', 'M', ''], 7: ['7', 'M', '7'], maj7: ['maj7', 'M', 'maj7'], 9: ['9', 'M', '9'], add9: ['add9', 'M', 'add9'], 6: ['6', 'M', '6'], 11: ['11', 'M', '11'], 13: ['13', 'M', '13'],
  m: ['m', 'm', ''], m7: ['m7', 'm', '7'], mmaj7: ['mMaj7', 'm', 'maj7'], m9: ['m9', 'm', '9'], madd9: ['madd9', 'm', 'add9'], m6: ['m6', 'm', '6'], m11: ['m11', 'm', '11'], m13: ['m13', 'm', '13'],
  dim: ['dim', 'dim', ''], dim7: ['dim7', 'dim', '7'], aug: ['aug', 'aug', ''], '+': ['aug', 'aug', ''], aug7: ['aug7', 'aug', '7'], '+7': ['aug7', 'aug', '7'], '7#5': ['aug7', 'aug', '7'],
  sus2: ['sus2', 'sus2', ''], sus4: ['sus4', 'sus4', ''], sus: ['sus4', 'sus4', ''],
  // Real chords the Chord Builder has no buttons for: it opens on the name.
  m7b5: ['m7b5'], maj9: ['maj9'], maj13: ['maj13'], '7sus4': ['7sus4'], '7b9': ['7b9'], '7#9': ['7#9'], '7b5': ['7b5'], '6/9': ['6/9'], 69: ['6/9'], 5: ['5'],
};
/** An ending in its one spelling: M7 and Major7 are maj7, min7 and -7 are m7. */
const ending = (s: string) => {
  const t = s.replace(/^M(?!in|aj|IN|AJ)/, 'maj').toLowerCase().replace(/^(minor|min|-)/, 'm').replace(/^major/, 'maj').replace(/^m(major|maj)/, 'mmaj');
  return t in ENDINGS ? t : null;
};

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const pc = (n: string) => Note.chroma(n) ?? 0;
/** B♭m7, F♯/A♯: a chord's name with real signs, like the scales' beside it. */
const chordTitle = (name: string) => formatChordName(name).replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯');
const line = (notes: string[]) => notes.map(prettyNote).join(' · ');

// ── Reading a question ───────────────────────────────────────────────────────

interface Asked {
  root?: string; end: string; bass?: string;
  topics: Set<string>; quality: string[]; scale: Set<string>; noun?: string;
}

function read(query: string): Asked | null {
  const text = query.trim().replace(/[׳’‘`´]/g, "'").replace(/♭/g, 'b').replace(/♯/g, '#').replace(/Δ7?/g, 'maj7').replace(/[°º]/g, 'dim').replace(/[øØ]7?/g, 'm7b5').replace(/[()]/g, '').replace(/[?,.־]/g, ' ');
  const a: Asked = { end: '', topics: new Set(), quality: [], scale: new Set() };
  let end = '', article = false;
  const words = text.split(/\s+/).filter(Boolean);
  for (const [i, raw] of words.entries()) {
    const w = raw.toLowerCase();
    if (w === 'a' && raw === 'a' && words.length > 1 && i < words.length - 1 && !SIGNS.has(words[i + 1].toLowerCase()) && !article) {
      // "a minor third", "play a C chord": only a note if nothing else turns out to be one.
      article = true; continue;
    }
    const sign = SIGNS.get(w);
    if (sign) { if (article && !a.root) a.root = 'A'; if (!a.root || a.root.length > 1) return null; a.root += sign; continue; }
    if (TOPICS.has(w)) { a.topics.add(TOPICS.get(w)!); continue; }
    if (FILLERS.has(w)) continue;
    if (NOUNS.has(w)) { a.noun = NOUNS.get(w); continue; }
    if (SCALE_WORDS.has(w)) { a.scale.add(SCALE_WORDS.get(w)!); continue; }
    if (QUALITY.has(w)) { const v = QUALITY.get(w)!; a.quality.push(v); end += v; continue; }
    const he = ROOT_HE.get(w);
    const note = he ? [he, he, '', '', ''] : raw.replace(/^[מלבה]-?(?=[A-Ga-g])/, '').match(/^([A-Ga-g])([#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/);
    if (note && !a.root) {
      const cap = note[1].toUpperCase();
      if (ending(note[3]) !== null) {
        a.root = cap + note[2]; end += note[3];
        if (note[4]) a.bass = note[4][0].toUpperCase() + note[4].slice(1);
        continue;
      }
    }
    if ((a.root || article) && ending(end + raw) !== null) { end += raw; continue; }
    // Still typing: "D dor", "לה מינ".
    const starts = (m: Map<string, string>) => (a.root && w.length > 1 ? [...m].find(([k]) => k.startsWith(w))?.[1] : undefined);
    const type = starts(SCALE_WORDS), kind = starts(QUALITY);
    if (kind) { a.quality.push(kind); end += kind; continue; }
    if (type) { a.scale.add(type); continue; }
    return null;
  }
  if (article && !a.root && !a.noun) a.root = 'A';
  const e = ending(end);
  a.end = e ?? '';
  if (e === null && !a.noun && !a.scale.size) return null;
  return a;
}

/** The interval sizes a question means: "third" is both of them. */
function sizes(a: Asked): number[] {
  if (!a.noun) return [];
  if (a.noun === 'tritone') return [6];
  const n = a.noun, [q] = a.quality;
  if (SMALL_BIG[n]) return q === 'm' ? [SMALL_BIG[n][0]] : q === 'maj' ? [SMALL_BIG[n][1]] : SMALL_BIG[n];
  if (n === '4') return [q === 'aug' ? 6 : 5];
  if (n === '5') return [q === 'dim' ? 6 : q === 'aug' ? 8 : 7];
  return [n === '1' ? 0 : 12];
}

function scaleType(a: Asked, minor: boolean, major: boolean): string | null {
  const s = a.scale;
  if (s.has('pentatonic')) return major ? 'major pentatonic' : 'minor pentatonic';
  if (s.has('double')) return 'double harmonic major';
  if (s.has('harmonic')) return 'harmonic minor';
  if (s.has('melodic')) return 'melodic minor';
  if (s.has('whole') && s.has('tone')) return 'whole tone';
  if (s.has('phrygian') && s.has('dominant')) return 'phrygian dominant';
  for (const t of ['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'blues']) if (s.has(t)) return t;
  if (s.size) return null;
  return minor ? 'minor' : 'major';
}

// ── The answers ──────────────────────────────────────────────────────────────

const interval = (semis: number, root: string | undefined, he: boolean): Answer => {
  const i = INTERVALS[semis];
  const notes = root ? line(spellInterval(48 + pc(root), semis)) : undefined;
  return {
    id: `interval-${semis}`, title: he ? i.he : i.en, words: true, notes,
    kind: { en: `${semis} semitone${semis === 1 ? '' : 's'}`, he: semis === 1 ? 'חצי טון אחד' : `${semis} חצאי טונים` },
    stop: 'intervals', pick: { interval: { semis, from: root ? pc(root) : undefined } },
  };
};

const scale = (root: string, type: string): Answer => {
  const s = spelledScale(root, type);
  return {
    id: `scale-${type}`, title: `${prettyNote(s.notes[0])} ${scaleLabel(type)}`, notes: line(s.notes), kind: { en: 'Scale', he: 'סולם' },
    stop: 'scales', pick: { scale: { root: SHARPS[pc(root)], type } },
  };
};

const TRIAD: Record<string, { type: 'major' | 'minor' | 'dim' | 'aug'; end: string }> = {
  M: { type: 'major', end: '' }, m: { type: 'minor', end: 'm' }, dim: { type: 'dim', end: 'dim' }, aug: { type: 'aug', end: 'aug' },
};
// As the Triads tool names its roots.
const TRIAD_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const triad = (root: string, kind: string): Answer => {
  const t = TRIAD[kind], name = root + t.end;
  return {
    id: 'triad', title: chordTitle(name), notes: line(Chord.get(name).notes), kind: { en: 'Triad', he: 'טריאדה' },
    stop: 'triads', pick: { triad: { root: TRIAD_ROOTS[pc(root)], type: t.type } },
  };
};

/** What the question asks for, best first; nothing when it is not a chord, a scale or an interval. */
export function answersFor(query: string, tuning: string[], he: boolean): Answer[] {
  const q = query.trim();
  const short = q.replace(/♭/g, 'b').replace(/♯/g, '#');
  const size = short.match(/^([mMP])([2-8])$/);
  if (size) {
    const [, k, n] = size, two = SMALL_BIG[n];
    const semis = two ? (k === 'P' ? null : two[k === 'm' ? 0 : 1]) : k === 'P' ? ({ 4: 5, 5: 7, 8: 12 } as Record<string, number>)[n] : null;
    return semis == null ? [] : [interval(semis, undefined, he)];
  }
  const degree = short in DEGREES ? [interval(DEGREES[short], undefined, he)] : [];

  const a = read(q);
  if (!a) return degree;

  const semis = sizes(a);
  // "C 7th" is the chord C7; "minor 7th from C" is an interval.
  const seventh = !!a.root && !a.quality.length && /[67]th\b/i.test(q);
  if (semis.length && !seventh) return semis.map(n => interval(n, a.root, he));
  const [name, triadKey, ext] = ENDINGS[seventh ? a.end + a.noun : a.end] ?? ENDINGS[a.end];
  const kind = triadKey ?? (name === 'm7b5' ? 'dim' : null);
  const minor = kind === 'm' || a.quality.includes('m'), major = a.quality.includes('maj') || (!!a.root && a.end === 'maj');

  const asksScale = a.topics.has('scale');
  if (a.scale.size || (asksScale && (a.root || a.quality.length))) {
    const type = scaleType(a, minor, major);
    if (!type) return degree;
    if (!a.root && ['harmonic', 'melodic'].some(w => a.scale.has(w)) && !asksScale && !a.quality.length) return degree;
    const root = a.root ?? HOME[type] ?? (type === 'minor' ? 'A' : 'C');
    const both = !a.scale.size && !minor && !major;
    return both ? [scale(root, 'major'), scale(root, 'minor')] : [scale(root, type)];
  }
  if (!a.root) return minor ? [scale('A', 'minor')] : major ? [scale('C', 'major')] : degree;

  const full = a.root + name + (a.bass ? `/${a.bass}` : '');
  const shape = findChordVoicings(full, 1, tuning)[0];
  const card: Answer[] = shape ? [{
    id: 'chord', title: chordTitle(full), notes: line(Chord.get(a.root + name).notes), kind: { en: 'Chord', he: 'אקורד' },
    stop: 'chord-builder', sub: 'name', chord: { name: full, shape },
    pick: { chord: { name: full, root: SHARPS[pc(a.root)], triad: a.bass ? undefined : triadKey, ext: a.bass ? undefined : ext } },
  }] : [];
  const small = kind && TRIAD[kind] ? [triad(a.root, kind)] : [];
  if (a.topics.has('triad')) return [...small, ...card];
  if (kind !== 'M' && kind !== 'm') return [...card, ...small, ...degree];
  const isMinor = kind === 'm', own = keyRoot(pc(a.root), isMinor);
  const vary: Answer = {
    id: 'vary', title: he ? `לגוון את ${chordTitle(own + (isMinor ? 'm' : ''))}` : `Vary ${chordTitle(own + (isMinor ? 'm' : ''))}`, words: true,
    kind: { en: 'The same chord in other colours', he: 'אותו אקורד בגוונים נוספים' }, stop: 'chord-variations', sub: 'key', pick: { vary: { root: own, minor: isMinor } },
  };
  return [...card, ...small, scale(a.root, isMinor ? 'minor' : 'major'), vary, ...degree];
}
