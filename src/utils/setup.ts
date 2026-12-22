import { useSyncExternalStore } from 'react';
import type { Tuning } from '../types/music';
import { TUNINGS } from './musicTheory';

// ── The player's setup ───────────────────────────────────────────────────────
// How the guitar is tuned, where the capo sits, and the metronome's tempo and
// metre. Set once, the same in every tool, remembered on the device.

export type Meter = '4/4' | '3/4' | '6/8';
interface Setup { tuningName: string; capo: number; bpm: number; meter: Meter }

const KEY = 'scaleup_setup';

function load(): Setup {
  const base: Setup = { tuningName: 'standard', capo: 0, bpm: 90, meter: '4/4' };
  try {
    // These used to be kept with the song; the first visit carries them over.
    const s = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem('scaleup_song') ?? '{}');
    return {
      tuningName: s.tuningName ?? base.tuningName, capo: s.capo ?? base.capo,
      bpm: s.bpm ?? base.bpm, meter: s.meter ?? base.meter,
    };
  } catch { return base; }
}

let setup = load();
const subs = new Set<() => void>();

export function updateSetup(patch: Partial<Setup>): void {
  setup = { ...setup, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(setup)); } catch { /* private mode / full */ }
  subs.forEach(s => s());
}

const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };

export function useSetup(): Setup & { tuning: Tuning } {
  const s = useSyncExternalStore(subscribe, () => setup);
  return { ...s, tuning: TUNINGS.find(t => t.name === s.tuningName) ?? TUNINGS[0] };
}
