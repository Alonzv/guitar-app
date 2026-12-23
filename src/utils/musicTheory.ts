import { Note as TonalNote, Interval } from '@tonaljs/tonal';
import type { FretPosition, Note, Tuning } from '../types/music';

// ── Shared music constants ─────────────────────────────────────────────────
export const CHROMATIC: string[] = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const ENHARMONICS: Record<string, string> = {
  'C#':'Db','D#':'Eb','F#':'Gb','G#':'Ab','A#':'Bb',
  'Db':'C#','Eb':'D#','Gb':'F#','Ab':'G#','Bb':'A#',
};

export const TUNINGS: Tuning[] = [
  // ── Standard & drop ───────────────────────────────────────────────────────
  { name: 'standard', label: 'E Standard',     notes: ['E2','A2','D3','G3','B3','E4'],  openFreqs: [82.41, 110.0,  146.83, 196.0,  246.94, 329.63] },
  { name: 'dropD',    label: 'Drop D',          notes: ['D2','A2','D3','G3','B3','E4'],  openFreqs: [73.42, 110.0,  146.83, 196.0,  246.94, 329.63] },
  { name: 'halfDown', label: 'Eb Standard (½↓)',notes: ['Eb2','Ab2','Db3','Gb3','Bb3','Eb4'], openFreqs: [77.78, 103.83, 138.59, 185.0,  233.08, 311.13] },
  { name: 'dStd',     label: 'D Standard (1↓)', notes: ['D2','G2','C3','F3','A3','D4'],  openFreqs: [73.42, 98.0,  130.81, 174.61, 220.0,  293.66] },
  { name: 'dropC',    label: 'Drop C',          notes: ['C2','G2','C3','F3','A3','D4'],  openFreqs: [65.41, 98.0,  130.81, 174.61, 220.0,  293.66] },
  // ── Open tunings ──────────────────────────────────────────────────────────
  { name: 'openE',    label: 'Open E',          notes: ['E2','B2','E3','G#3','B3','E4'], openFreqs: [82.41, 123.47, 164.81, 207.65, 246.94, 329.63] },
  { name: 'openD',    label: 'Open D',          notes: ['D2','A2','D3','F#3','A3','D4'], openFreqs: [73.42, 110.0,  146.83, 185.0,  220.0,  293.66] },
  { name: 'openG',    label: 'Open G',          notes: ['D2','G2','D3','G3','B3','D4'],  openFreqs: [73.42, 98.0,  146.83, 196.0,  246.94, 293.66] },
  { name: 'openA',    label: 'Open A',          notes: ['E2','A2','E3','A3','C#4','E4'], openFreqs: [82.41, 110.0,  164.81, 220.0,  277.18, 329.63] },
  { name: 'openC',    label: 'Open C',          notes: ['C2','G2','C3','G3','C4','E4'],  openFreqs: [65.41, 98.0,  130.81, 196.0,  261.63, 329.63] },
  // ── Other ─────────────────────────────────────────────────────────────────
  { name: 'dadgad',   label: 'DADGAD',          notes: ['D2','A2','D3','G3','A3','D4'],  openFreqs: [73.42, 110.0,  146.83, 196.0,  220.0,  293.66] },
];

/** Four-string bass, low E first. */
export const BASS_TUNINGS: Tuning[] = [
  { name: 'bass',         label: 'E Standard',         notes: ['E1','A1','D2','G2'],     openFreqs: [41.2, 55.0, 73.42, 98.0] },
  { name: 'bassDropD',    label: 'Drop D',             notes: ['D1','A1','D2','G2'],     openFreqs: [36.71, 55.0, 73.42, 98.0] },
  { name: 'bassHalfDown', label: 'Eb Standard (½↓)',   notes: ['Eb1','Ab1','Db2','Gb2'], openFreqs: [38.89, 51.91, 69.3, 92.5] },
  { name: 'bassDStd',     label: 'D Standard (1↓)',    notes: ['D1','G1','C2','F2'],     openFreqs: [36.71, 49.0, 65.41, 87.31] },
];

/** The tunings to choose from beside this one: a bass's or a guitar's. */
export const tuningsLike = (t: Tuning) => (t.notes.length === 4 ? BASS_TUNINGS : TUNINGS);

export const STANDARD_TUNING: Note[] = TUNINGS[0].notes;
export const FRET_COUNT = 12;
export const STRING_COUNT = 6;
/** MIDI values for open strings in standard tuning (index 0 = low E2). */
export const STANDARD_OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const;
/** The same on a four-string bass (index 0 = low E1). */
export const BASS_OPEN_MIDI = [28, 33, 38, 43] as const;
/** All 12 chromatic pitch classes using sharp notation. */
export const ALL_NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'] as const;

// Convert string index + fret to a note name (pitch class, e.g. "C", "F#")
export function fretToNote(
  stringIndex: number,
  fret: number,
  tuning: string[] = TUNINGS[0].notes,
  capo = 0,
): Note {
  const openNote = tuning[stringIndex];
  const effectiveFret = fret + capo;
  if (effectiveFret === 0) return TonalNote.pitchClass(openNote) ?? openNote;
  const transposed = TonalNote.transpose(openNote, Interval.fromSemitones(effectiveFret));
  return TonalNote.pitchClass(transposed) ?? transposed;
}

// Map an array of fret positions to their pitch class notes
export function fretPositionsToNotes(
  positions: FretPosition[],
  tuning: string[] = TUNINGS[0].notes,
  capo = 0,
): Note[] {
  return positions.map(p => fretToNote(p.string, p.fret, tuning, capo));
}

// Deduplicate and normalize pitch classes
export function notesToPitchClasses(notes: Note[]): Note[] {
  const seen = new Set<string>();
  const result: Note[] = [];
  for (const n of notes) {
    const pc = TonalNote.pitchClass(n) ?? n;
    if (!seen.has(pc)) {
      seen.add(pc);
      result.push(pc);
    }
  }
  return result;
}
