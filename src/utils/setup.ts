import { useSyncExternalStore } from 'react';
import type { Tuning } from '../types/music';
import { BASS_OPEN_MIDI, BASS_TUNINGS, STANDARD_OPEN_MIDI, TUNINGS } from './musicTheory';

// ── The player's setup ───────────────────────────────────────────────────────
// Guitar or bass, how it is tuned, where the capo sits, and the metronome's tempo and
// metre. Set once, the same in every tool, remembered on the device.

export type Meter = '4/4' | '3/4' | '6/8';
export type Instrument = 'guitar' | 'bass';
interface Setup { instrument: Instrument; tuningName: string; bassTuningName: string; capo: number; bpm: number; meter: Meter }

const KEY = 'scaleup_setup';

function load(): Setup {
  const base: Setup = { instrument: 'guitar', tuningName: 'standard', bassTuningName: 'bass', capo: 0, bpm: 90, meter: '4/4' };
  try {
    // These used to be kept with the song; the first visit carries them over.
    const s = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem('scaleup_song') ?? '{}');
    return {
      instrument: s.instrument === 'bass' ? 'bass' : 'guitar', bassTuningName: s.bassTuningName ?? base.bassTuningName,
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

const bassTuningOf = (s: Setup) => BASS_TUNINGS.find(t => t.name === s.bassTuningName) ?? BASS_TUNINGS[0];
const tuningOf = (s: Setup) => (s.instrument === 'bass' ? bassTuningOf(s) : TUNINGS.find(t => t.name === s.tuningName) ?? TUNINGS[0]);

/** `tuning` and `capo` are the chosen instrument's (nobody puts a capo on a bass);
 *  a tool that is always a guitar or always a bass asks for that one's. `neck` is
 *  its open strings in standard tuning, for the tools that teach the neck itself. */
export function useSetup(): Setup & { tuning: Tuning; guitarTuning: Tuning; guitarCapo: number; bassTuning: Tuning; bass: boolean; neck: readonly number[] } {
  const s = useSyncExternalStore(subscribe, () => setup);
  const bass = s.instrument === 'bass';
  return { ...s, bass, neck: bass ? BASS_OPEN_MIDI : STANDARD_OPEN_MIDI, capo: bass ? 0 : s.capo, tuning: tuningOf(s), guitarTuning: tuningOf({ ...s, instrument: 'guitar' }), guitarCapo: s.capo, bassTuning: bassTuningOf(s) };
}

/** Retunes the chosen instrument. */
export const setTuningName = (name: string) => updateSetup(setup.instrument === 'bass' ? { bassTuningName: name } : { tuningName: name });
