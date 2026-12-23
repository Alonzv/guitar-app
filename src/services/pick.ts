// ── What a tool opens on ─────────────────────────────────────────────────────
// An answer found in the search opens its tool on that very thing: Triads on Am,
// Scales on D dorian. App sets it on the way in and clears it on the next move;
// a tool reads its own as it opens, and otherwise opens as it always does.

export interface Pick {
  /** Chord Builder, by name: the name to show, and the choices that spell it (without them, only the root is chosen). */
  chord?: { name: string; root: string; triad?: string; ext?: string };
  triad?: { root: string; type: 'major' | 'minor' | 'dim' | 'aug' };
  scale?: { root: string; type: string };
  /** `from` is the lower note, 0 = C. */
  interval?: { semis: number; from?: number };
  /** Chord Variations, by key: the window of that key's own chord. */
  vary?: { root: string; minor: boolean };
}

let current: Pick = {};
export const setPick = (p?: Pick) => { current = p ?? {}; };
export const getPick = (): Pick => current;
