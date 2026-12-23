import type { ChordInProgression } from '../types/music';

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_seen_at: string;
}

export interface AudioTab {
  id: string;
  user_id: string;
  name: string;
  original_audio_url: string | null;
  tab_content: string | null;
  duration_seconds: number | null;
  created_at: string;
  updated_at: string;
}

/** Mirrors the Tab Builder's TabState shape stored in `content`. */
export interface TabContent {
  title: string;
  subtitle: string;
  grid: { fret: string; tech?: string }[][];
  bars: number[];
}

export interface SavedTab {
  id: string;
  user_id: string;
  name: string;
  content: TabContent;
  tempo: number | null;
  music_key: string | null;
  created_at: string;
  updated_at: string;
}

/** A melody and what was hung on its notes (loose jsonb shapes). Arrangements
 *  saved by the old AI tool have no `extras`; theirs is all in the result. */
export interface HarmonizationMelody {
  grid: { fret: string; tech?: string }[][];
  bars: number[];
  extras?: Record<number, { chord?: string; pair?: 'third' | 'sixth'; lead?: 'below' | 'above' | 'half'; fill?: boolean }>;
  /** Columns with a stressed note. */
  accents?: number[];
}
export interface HarmonizationResult {
  columns: { col: number; notes: { str: string; fret: number; added: boolean; tech?: string }[] }[];
  analysis: string;
}

export interface SavedHarmonization {
  id: string;
  user_id: string;
  name: string;
  scale: string | null;
  styles: string[];
  bpm: number | null;
  melody: HarmonizationMelody;
  result: HarmonizationResult;
  created_at: string;
  updated_at: string;
}

/** VOICINGS → Paths: a progression + the chosen voicing path + filters. */
export interface VoicingPathData {
  label: string;
  description: string;
  smoothness: number;
  voicings: { string: number; fret: number }[][];
}
export interface SavedVoicing {
  id: string;
  user_id: string;
  name: string;
  chords: string[];
  path: VoicingPathData;
  settings: { genre?: string; mode?: string; stringGroup?: string };
  created_at: string;
  updated_at: string;
}

/** Chord Variations: the song's chords and what replaced them. Older saves came
 *  from an AI and carry its words and one chord per original instead of `swaps`. */
export interface ReharmData { chords: string[]; analysis: string; theory: string; swaps?: { swap?: string; lead?: string }[] }
export interface SavedReharm {
  id: string;
  user_id: string;
  name: string;
  original: string[];
  result: ReharmData;
  genre: string | null;
  tension: number | null;
  created_at: string;
  updated_at: string;
}

export interface SavedProgression {
  id: string;
  user_id: string;
  name: string;
  chords: ChordInProgression[];
  detected_key: string | null;
  created_at: string;
  updated_at: string;
}
