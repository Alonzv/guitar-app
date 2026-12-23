import { Note } from '@tonaljs/tonal';
import { STANDARD_OPEN_MIDI } from './musicTheory';

// ── Intervals ────────────────────────────────────────────────────────────────
// The distance between two notes: what it is called (as guitarists say it, and
// as Israeli teachers say it), how its notes are spelled, and where on the neck
// one hand can play it.

export const INTERVALS: { en: string; he: string; tonal: string; degree: string; feelEn: string; feelHe: string }[] = [
  { en: 'Unison',      he: 'אוניסון',      tonal: '1P', degree: '1',  feelEn: 'The very same note',                  feelHe: 'אותו תו בדיוק' },
  { en: 'Minor 2nd',   he: 'סקונדה קטנה',  tonal: '2m', degree: '♭2', feelEn: 'Rubbing and tense',                   feelHe: 'צמוד וצורם, מלא מתח' },
  { en: 'Major 2nd',   he: 'סקונדה גדולה', tonal: '2M', degree: '2',  feelEn: 'One step up the scale',               feelHe: 'צעד אחד בסולם' },
  { en: 'Minor 3rd',   he: 'טרצה קטנה',    tonal: '3m', degree: '♭3', feelEn: 'The heart of a minor chord: sad',     feelHe: 'הלב של אקורד מינור: עצוב' },
  { en: 'Major 3rd',   he: 'טרצה גדולה',   tonal: '3M', degree: '3',  feelEn: 'The heart of a major chord: happy',   feelHe: 'הלב של אקורד מז׳ור: שמח' },
  { en: 'Perfect 4th', he: 'קוורטה',       tonal: '4P', degree: '4',  feelEn: 'Open and stable, the sound of sus4',  feelHe: 'פתוח ויציב, הצליל של sus4' },
  { en: 'Tritone',     he: 'טריטון',       tonal: '5d', degree: '♭5', feelEn: 'The most restless: wants to resolve', feelHe: 'הכי מתוח שיש, רוצה להיפתר' },
  { en: 'Perfect 5th', he: 'קווינטה',      tonal: '5P', degree: '5',  feelEn: 'The most stable: the power chord',    feelHe: 'הכי יציב, זה אקורד הפאוור' },
  { en: 'Minor 6th',   he: 'סקסטה קטנה',   tonal: '6m', degree: '♭6', feelEn: 'A dark colour, common in minor keys', feelHe: 'צבע כהה, נפוץ בסולם מינורי' },
  { en: 'Major 6th',   he: 'סקסטה גדולה',  tonal: '6M', degree: '6',  feelEn: 'Warm and sweet',                      feelHe: 'חם ומתוק' },
  { en: 'Minor 7th',   he: 'ספטימה קטנה',  tonal: '7m', degree: '♭7', feelEn: 'The bluesy sound of a 7 chord',       feelHe: 'הצליל הבלוזי של אקורד 7' },
  { en: 'Major 7th',   he: 'ספטימה גדולה', tonal: '7M', degree: '7',  feelEn: 'Pulls hard up to the root',           feelHe: 'מושך חזק למעלה אל השורש' },
  { en: 'Octave',      he: 'אוקטבה',       tonal: '8P', degree: '8',  feelEn: 'The same note, higher',               feelHe: 'אותו תו, גבוה יותר' },
];

export interface IntervalInfo { en: string; he: string; degree: string; feelEn: string; feelHe: string }

/** Names any distance: 3 is a Minor 3rd and 15 a Minor 10th. Past a 13th nobody
 *  counts on, so it is the plain name and its octaves. */
export function describeInterval(semis: number): IntervalInfo {
  if (semis <= 12) return INTERVALS[semis];
  const octaves = Math.floor(semis / 12), rem = semis % 12;
  const more = octaves === 1 ? { en: 'octave', he: 'אוקטבה' } : { en: `${octaves} octaves`, he: octaves === 2 ? 'שתי אוקטבות' : `${octaves} אוקטבות` };
  if (rem === 0) return { ...INTERVALS[12], ...more, en: more.en === '2 octaves' ? 'Two octaves' : more.en };
  const base = INTERVALS[rem], he = `${base.he} + ${more.he}`;
  if (octaves > 1 || rem === 6 || rem > 9) return { ...base, he, en: `${base.en} + ${more.en}` };
  const up = (s: string) => s.replace(/\d+/, n => String(Number(n) + 7));
  return { ...base, he, en: up(base.en).replace(/(\d+)\D+$/, '$1th'), degree: up(base.degree) };
}

/** The two notes, spelled as the interval spells them (C to E♭, not D♯), with
 *  the fewest sharps and flats. */
export function spellInterval(lowMidi: number, semis: number): [string, string] {
  const sharp = Note.pitchClass(Note.fromMidiSharps(lowMidi)), flat = Note.pitchClass(Note.fromMidi(lowMidi));
  const tonal = INTERVALS[semis === 0 ? 0 : semis % 12 || 12].tonal;
  const marks = (p: [string, string]) => {
    const each = p.map(n => n.replace(/[^#b]/g, '').length);
    return each[0] + each[1] + (Math.max(...each) > 1 ? 10 : 0);
  };
  const [a, b] = [sharp, flat].map((n): [string, string] => [n, Note.transpose(n, tonal)]);
  return marks(b) < marks(a) ? b : a;
}

export interface Place { string: number; fret: number }
const midiAt = (p: Place) => STANDARD_OPEN_MIDI[p.string] + p.fret;

/** Where one hand can play the two notes together: each low note once, with the
 *  upper note wherever it is closest. Lowest string first, then up the neck. */
export function intervalPlaces(semis: number, lastFret: number): [Place, Place][] {
  const reach = semis === 0 ? 5 : 4;
  const out: [Place, Place][] = [];
  for (let s = 0; s < 6; s++) for (let f = 1; f <= lastFret; f++) {
    let best: Place | null = null;
    for (let t = s + 1; t < 6; t++) {
      const fret = midiAt({ string: s, fret: f }) + semis - STANDARD_OPEN_MIDI[t];
      if (fret < 1 || fret > lastFret || Math.abs(fret - f) > reach) continue;
      if (!best || Math.abs(fret - f) < Math.abs(best.fret - f)) best = { string: t, fret };
    }
    if (best) out.push([{ string: s, fret: f }, best]);
  }
  return out;
}
