import { useEffect, useSyncExternalStore } from 'react';
import { Chord as TonalChord } from '@tonaljs/tonal';
import type { ChordInProgression } from '../types/music';
import { familiarShape } from './chordVoicings';

// ── A tool's own chords ──────────────────────────────────────────────────────
// Voice Leading, Chord Variations and The Bass each work on a list of chords. Each keeps its
// own, on the device; nothing done in one tool changes another.

let seq = 0;

/** Chord names as entries with shapes; entries already in `existing` keep theirs. */
export function fromNames(names: string[], tuning: string[] | undefined, existing: ChordInProgression[] = []): ChordInProgression[] {
  const pool = [...existing];
  return names.map(name => {
    const at = pool.findIndex(c => c.chord.name === name);
    if (at !== -1) return pool.splice(at, 1)[0];
    const info = TonalChord.get(name);
    return {
      id: `chord-${Date.now()}-${seq++}`,
      chord: { name, notes: info.notes, aliases: info.aliases ?? [] },
      fretPositions: familiarShape(name, tuning),
    };
  });
}

/** The chords the player had when all tools shared one song: each list starts from them. */
function fromOldSong(): ChordInProgression[] {
  const song = JSON.parse(localStorage.getItem('scaleup_song') ?? 'null');
  const section = song?.sections?.find((s: { id: string }) => s.id === song.activeSection) ?? song?.sections?.[0];
  return section?.progression ?? JSON.parse(localStorage.getItem('scaleup_progression') ?? '[]');
}

function createList(key: string, start: () => ChordInProgression[] = fromOldSong) {
  let list: ChordInProgression[] = [];
  try {
    const saved = localStorage.getItem(key);
    const v = saved ? JSON.parse(saved) : start();
    if (Array.isArray(v)) list = v;
  } catch { /* nothing saved, or unreadable */ }
  let past: ChordInProgression[][] = [];
  let ahead: ChordInProgression[][] = [];
  const subs = new Set<() => void>();
  const show = (next: ChordInProgression[]) => {
    list = next;
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* private mode / full */ }
    subs.forEach(s => s());
  };
  const set = (next: ChordInProgression[]) => { past = [...past.slice(-49), list]; ahead = []; show(next); };
  return {
    get: () => list,
    subscribe: (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; },
    set,
    setNames: (names: string[], tuning?: string[]) => set(fromNames(names, tuning, list)),
    undo: () => { const p = past.pop(); if (p) { ahead.push(list); show(p); } },
    redo: () => { const n = ahead.pop(); if (n) { past.push(list); show(n); } },
  };
}
type ChordList = ReturnType<typeof createList>;

export const voiceLeadingChords = createList('scaleup_voiceleading_chords');
export const swappedChords = createList('scaleup_reharmonize_chords');
export const bassChords = createList('scaleup_bass_chords', () => []);

/** The list, live. While its tool is open, ⌘Z / Ctrl+Z takes back the last change. */
export function useChordList(l: ChordList): ChordInProgression[] {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(e.target.tagName));
      if (typing || !(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); l.undo(); }
      else if (k === 'y' || k === 'z') { e.preventDefault(); l.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [l]);
  return useSyncExternalStore(l.subscribe, l.get);
}
