import type { FretPosition } from '../types/music';
import { STANDARD_OPEN_MIDI } from './musicTheory';

// ── Triads on three neighbouring strings ─────────────────────────────────────
// Every comfortable close shape of a chord's three notes on a set of strings, from the open
// strings up to `last`. Shapes of one chord never share a fret, so they can all
// be drawn on one neck.

export type TriadType = 'major' | 'minor' | 'dim' | 'aug';
export const TRIAD_STEPS: Record<TriadType, [number, number, number]> = {
  major: [0, 4, 7], minor: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
};

/** A note of the shape; `tone` is 0 for the root, 1 for the 3rd, 2 for the 5th. */
export interface TriadNote extends FretPosition { tone: number }

export function triadShapes(rootPc: number, type: TriadType, strings: readonly number[], open: readonly number[] = STANDARD_OPEN_MIDI, last = 15): TriadNote[][] {
  const steps = TRIAD_STEPS[type];
  const shapes: TriadNote[][] = [];
  for (let bass = 0; bass < 3; bass++) {
    for (let fret = 0; fret <= last; fret++) {
      let midi = open[strings[0]] + fret;
      if ((midi - rootPc - steps[bass]) % 12 !== 0) continue;
      const shape: TriadNote[] = [{ string: strings[0], fret, tone: bass }];
      for (let i = 1; i < 3; i++) {
        const tone = (bass + i) % 3;
        midi += (((rootPc + steps[tone] - midi) % 12) + 12) % 12;   // the next note up
        shape.push({ string: strings[i], fret: midi - open[strings[i]], tone });
      }
      const pressed = shape.map(n => n.fret).filter(f => f > 0);
      const reach = Math.max(...pressed) - Math.min(...pressed);   // past four frets it stops being comfortable
      if (shape.every(n => n.fret >= 0 && n.fret <= last) && !(reach > 3)) shapes.push(shape);
    }
  }
  return shapes.sort((a, b) => Math.min(...a.map(n => n.fret)) - Math.min(...b.map(n => n.fret)));
}

// ── Naming the notes someone marks ───────────────────────────────────────────

const NAMED: { type: TriadType | 'sus4' | 'sus2'; steps: number[] }[] = [
  ...(['major', 'minor', 'dim', 'aug'] as const).map(type => ({ type, steps: TRIAD_STEPS[type] as number[] })),
  { type: 'sus4', steps: [0, 5, 7] },
  { type: 'sus2', steps: [0, 2, 7] },
];

/** The three-note chord these notes make, if they make one. Where the same notes
 *  have two names (aug, sus), the lowest note is taken for the root if it can be. */
export function nameTriad(midis: readonly number[]) {
  const low = Math.min(...midis) % 12;
  const pcs = [...new Set(midis.map(m => m % 12))];
  if (pcs.length !== 3) return null;
  const fits = [low, ...pcs.filter(pc => pc !== low)].flatMap(root => NAMED
    .filter(c => c.steps.every(s => pcs.includes((root + s) % 12)))
    .map(c => ({ root, type: c.type, tones: c.steps.map(s => (root + s) % 12) })));
  return fits[0] ?? null;
}
