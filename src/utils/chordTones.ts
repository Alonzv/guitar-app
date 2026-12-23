import { Note } from '@tonaljs/tonal';
import { chordFormula } from '../components/ChordBuilder/chordFormula';
import { withoutBass } from './chordVoicings';

// ── A chord as numbers ───────────────────────────────────────────────────────
// 1, 3, 5 and whatever else the chord's name really has (7, 6, 9…), each with
// its spelling and pitch class.

export interface Tone { num: number; degree: string; note: string; pc: number }

const pretty = (note: string) => note.replace(/#/g, '♯').replace(/(?<=^[A-G])b+/, m => '♭'.repeat(m.length));

export function tonesOf(name: string): Tone[] {
  return (chordFormula(withoutBass(name))?.tones ?? []).flatMap(t => {
    const pc = Note.chroma(t.note);
    const num = parseInt(t.degree.replace(/\D/g, ''), 10);
    return pc == null || !num ? [] : [{ num, degree: t.degree, note: pretty(t.note), pc }];
  });
}
