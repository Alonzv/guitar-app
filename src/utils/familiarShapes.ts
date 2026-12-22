import { Chord as TonalChord, Note } from '@tonaljs/tonal';
import type { FretPosition } from '../types/music';
import { TUNINGS } from './musicTheory';
import { findChordVoicings } from './chordVoicings';

// ── The shape everyone knows ─────────────────────────────────────────────────
// For a chord added by name, where nobody picked a shape: the open chord from
// the first lessons when there is one, otherwise the barre chord nearest the
// nut. Low E first, x = not played.

const OPEN: Record<string, string> = {
  C: 'x32010', D: 'xx0232', E: '022100', G: '320003', A: 'x02220',
  Dm: 'xx0231', Em: '022000', Am: 'x02210',
  C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001', A7: 'x02020', B7: 'x21202',
  Dm7: 'xx0211', Em7: '020000', Am7: 'x02010',
  Cmaj7: 'x32000', Dmaj7: 'xx0222', Emaj7: '021100', Fmaj7: 'xx3210', Gmaj7: '320002', Amaj7: 'x02120',
  Dsus4: 'xx0233', Esus4: '022200', Asus4: 'x02230', Dsus2: 'xx0230', Asus2: 'x02200', Adim: 'x0121x', Am7b5: 'x0101x',
};

/** Movable shapes, root at fret 0 on the low E string and on the A string. */
const BARRE: Record<string, [onE: string | null, onA: string]> = {
  '': ['022100', 'x02220'], m: ['022000', 'x02210'], '7': ['020100', 'x02020'],
  m7: ['020000', 'x02010'], maj7: ['021100', 'x02120'], sus4: ['022200', 'x02230'],
  sus2: [null, 'x02200'], dim: [null, 'x0121x'], m7b5: [null, 'x0101x'],
};

const read = (shape: string, up = 0): FretPosition[] =>
  [...shape].flatMap((f, string) => (f === 'x' ? [] : [{ string, fret: Number(f) + up }]));

/** C/E → C: the chord without its slash bass (C6/9 is left alone). */
export const withoutBass = (name: string) => name.replace(/\/[A-G][b#]?$/, '');

export function familiarShape(fullName: string, tuning: string[] = TUNINGS[0].notes): FretPosition[] {
  const name = withoutBass(fullName);
  const found = () => findChordVoicings(name, 1, tuning)[0] ?? [];
  const m = name.match(/^([A-G][b#]?)(.*)$/);
  if (!m || TonalChord.get(name).empty || tuning.join() !== TUNINGS[0].notes.join()) return found();
  const kind = m[2] === 'M' ? '' : m[2];
  if (OPEN[m[1] + kind]) return read(OPEN[m[1] + kind]);
  const barre = BARRE[kind];
  const pc = Note.chroma(m[1]);
  if (!barre || pc == null) return found();
  const onE = (pc - 4 + 12) % 12 || 12, onA = (pc - 9 + 12) % 12 || 12;
  return barre[0] && onE <= onA ? read(barre[0], onE) : read(barre[1], onA);
}
