import { Note as TonalNote, Scale } from '@tonaljs/tonal';
import { keyRoot } from './melodyChords';

// ── Scale names ──────────────────────────────────────────────────────────────
// What each scale is called in the app, and how its notes are spelled.

export const SCALE_GROUPS = [
  { label: 'Essential', scales: [
    { id: 'major', label: 'Major' },
    { id: 'minor', label: 'Minor' },
    { id: 'major pentatonic', label: 'Major Pentatonic' },
    { id: 'minor pentatonic', label: 'Minor Pentatonic' },
    { id: 'blues', label: 'Blues' },
  ]},
  { label: 'Minor Variants', scales: [
    { id: 'harmonic minor', label: 'Harmonic Minor' },
    { id: 'melodic minor', label: 'Melodic Minor' },
  ]},
  { label: 'Modes', scales: [
    { id: 'dorian', label: 'Dorian' },
    { id: 'phrygian', label: 'Phrygian' },
    { id: 'lydian', label: 'Lydian' },
    { id: 'mixolydian', label: 'Mixolydian' },
    { id: 'locrian', label: 'Locrian' },
    { id: 'phrygian dominant', label: 'Phrygian Dom.' },
  ]},
  { label: 'Other', scales: [
    { id: 'whole tone', label: 'Whole Tone' },
    { id: 'diminished', label: 'Diminished' },
    { id: 'augmented', label: 'Augmented' },
    { id: 'double harmonic major', label: 'Double Harmonic' },
  ]},
];

export const scaleLabel = (type: string) => SCALE_GROUPS.flatMap(g => g.scales).find(s => s.id === type)?.label ?? type;

/** The scale spelled from whichever name of its root needs fewer sharps or flats:
 *  E♭ major, not D♯. When both need the same, the root's usual name. */
export function spelledScale(root: string, type: string) {
  const usual = keyRoot(TonalNote.chroma(root) ?? 0, Scale.get(`C ${type}`).intervals.includes('3m'));
  const [a, b] = [usual, TonalNote.enharmonic(usual)].map(r => Scale.get(`${r} ${type}`));
  const marks = (s: typeof a) => s.notes.join('').replace(/[^#b]/g, '').length;
  return marks(b) < marks(a) ? b : a;
}
