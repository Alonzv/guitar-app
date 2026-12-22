import { useSyncExternalStore } from 'react';
import { Note } from '@tonaljs/tonal';

// ── Numbers or notes on the neck ─────────────────────────────────────────────
// Every fretboard in the app labels its dots with the degree (1, ♭3, 5…) or
// with the note (A, C, E…). Tapping a dot switches between the two, on every
// neck at once, and the choice is remembered.

const KEY = 'scaleup_dot_labels';
let names = (() => { try { return localStorage.getItem(KEY) === 'notes'; } catch { return false; } })();
const listeners = new Set<() => void>();

export function flipDotLabels() {
  names = !names;
  try { localStorage.setItem(KEY, names ? 'notes' : 'numbers'); } catch { /* private mode */ }
  listeners.forEach(l => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** True while the dots show note names rather than numbers. */
export const useDotNames = () => useSyncExternalStore(subscribe, () => names);

/** Semitones above the root → degree, for tools that have no chord to spell from. */
const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
export const degreeOfSemis = (n: number) => (n === 12 ? '8' : DEGREES[((n % 12) + 12) % 12]);

/** "Bb" → "B♭", "E##" → "F♯". */
export const prettyNote = (n: string) => (Note.simplify(n) || n).replace(/#/g, '♯').replace(/^([A-G])b$/, '$1♭');
