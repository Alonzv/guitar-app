import type { FretPosition } from '../../types/music';

// ── A question with notes missing ────────────────────────────────────────────
// What a chord and a scale to be completed have in common.

export interface Tone { /** Over the root, within the octave. */ semis: number; degree: string; note: string; pos: FretPosition }
export interface Option { semis: number; note: string }
export interface BuildQuestion {
  /** "C Major", "Cmaj7"; `asked` has a question mark for the root while that is what is missing. */
  name: string; asked: string;
  tones: Tone[];
  /** Which of the tones are missing, as indexes. */
  missing: number[];
  options: Option[];
  /** The part of the neck every answer fits in. */
  from: number; to: number;
}
/** The same with a wrong note in it: `slot` is the tone it took the place of,
 *  `wrongAt` which of the dots it is. */
export interface Mistaken { slot: number; shape: FretPosition[]; texts: { degree: string; note: string }[]; wrongAt: number }

/** From one note to another in semitones, the short way round. */
export const step = (from: number, to: number) => ((to - from + 18) % 12) - 6;
