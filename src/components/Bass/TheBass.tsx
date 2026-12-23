import { useEffect, useMemo, useRef, useState } from 'react';
import { Note } from '@tonaljs/tonal';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { bassChords, useChordList } from '../../utils/chordLists';
import { tonesOf } from '../../utils/chordTones';
import { toDisplayChord } from '../../utils/chordName';
import { BAR, midiAt, withJoints, writeLine, type AreaId, type BassNote, type Feel, type Spot } from '../../utils/bassLine';
import { playBassLoop, type LoopNote } from '../../utils/audioPlayback';
import { SaveToLibraryButton } from '../Workspace/SaveToLibraryButton';
import { StopActions } from '../Transit/StopActions';
import { ExampleChips } from '../ExampleChips';
import { AddChord } from '../Voicings/AddChord';
import { BassChords } from './BassChords';
import { BassLine } from './BassLine';

// ── The Bass ─────────────────────────────────────────────────────────────────
// Up to four chords in, a bass line out. "Chords" shows one chord at a time on
// one area of a bass neck, with a ring where the next one begins. "Line" is the
// tab of a line written from those same notes. Both share the chords, the area
// and the playing, so switching views while it plays keeps the music going.
//
// Left out on purpose: styles, slap, drums, a fifth string, theory talk, scores.

const MOST = 4;
const KEY = 'scaleup_bass';

/** `seeds`: which line is showing for each character. `edits`: notes the player
 *  swapped, by line, so a line found again still has them. */
interface Saved { feel: Feel; area: AreaId; seeds: Partial<Record<Feel, number>>; edits: Record<string, Record<string, Spot>> }
const FRESH: Saved = { feel: 'bounce', area: 'mid', seeds: {}, edits: {} };

function load(): Saved {
  try { return { ...FRESH, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return FRESH; }
}

export interface Playhead { bar: number; k: number }

export function TheBass({ view, onView }: { view: string; onView: (v: string) => void }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { bpm, bassTuning } = useSetup();
  const list = useChordList(bassChords);
  const open = useMemo(() => bassTuning.notes.map(n => Note.midi(n) ?? 0), [bassTuning]);

  const [saved, setSaved] = useState(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode / full */ } }, [saved]);
  const { feel, area } = saved;
  const seed = saved.seeds[feel] ?? 0;

  const [cur, setCur] = useState(0);
  const [editing, setEditing] = useState(false);
  const at = Math.min(cur, Math.max(0, list.length - 1));

  const song = list.map(c => c.chord.name).join(' ');
  const chords = useMemo(() => (song ? song.split(' ') : []).map(name => ({ name, tones: tonesOf(name) })), [song]);
  const tones = useMemo(() => chords.map(c => c.tones), [chords]);
  const id = [song, feel, area, seed, bassTuning.name].join('|');
  const edits = saved.edits[id];
  const bars = useMemo(() => {
    const written = writeLine(tones, feel, area, open, seed);
    if (!edits) return written;
    return withJoints(written.map((bar, i) => bar.map((n, k) => ({ ...n, ...edits[`${i}-${k}`] }))));
  }, [tones, feel, area, open, seed, edits]);

  // ── Playing ──────────────────────────────────────────────────────────────
  const [head, setHead] = useState<Playhead | null>(null);
  const [playing, setPlaying] = useState(false);
  const halt = useRef<(() => void) | null>(null);
  const stop = () => { halt.current?.(); halt.current = null; setPlaying(false); setHead(null); };
  useEffect(() => () => halt.current?.(), []);
  const play = () => {
    if (playing) { stop(); return; }
    const step = 60 / bpm / 4;
    const where: Playhead[] = [];
    let before: BassNote | null = null;
    const bass: LoopNote[] = bars.flatMap((bar, i) => bar.map((n, k) => {
      where.push({ bar: i, k });
      const slid = before && (n.joint === '/' || n.joint === '\\') ? midiAt(before, open) : undefined;
      before = n;
      return { midi: midiAt(n, open), at: (i * BAR + n.at) * step, dur: n.len * step * 0.92, from: slid, soft: !!n.joint };
    }));
    const pads: LoopNote[] = tones.flatMap((c, i) => c.map(t => ({ midi: 60 + t.pc, at: i * BAR * step, dur: BAR * step })));
    setPlaying(true);
    setEditing(false);
    halt.current = playBassLoop(bass, pads, bars.length * BAR * step, n => { setHead(where[n]); setCur(where[n].bar); });
  };

  // ── Changing things ──────────────────────────────────────────────────────
  const change = (patch: Partial<Saved>) => { stop(); setSaved(s => ({ ...s, ...patch })); };
  const setNames = (names: string[]) => { stop(); bassChords.setNames(names.slice(0, MOST)); };
  const add = (name: string) => { setNames([...list.map(c => c.chord.name), name]); setCur(list.length); setEditing(list.length + 1 < MOST); };
  const swap = (bar: number, k: number, spot: Spot) => {
    const kept = Object.entries(saved.edits).filter(([key]) => key !== id).slice(-19);
    change({ edits: { ...Object.fromEntries(kept), [id]: { ...edits, [`${bar}-${k}`]: { string: spot.string, fret: spot.fret } } } });
  };
  /** The next line that is really another one, or back to the one before. */
  const another = (dir: 1 | -1) => {
    const now = JSON.stringify(writeLine(tones, feel, area, open, seed));
    let n = seed + dir;
    while (n > 0 && n < seed + 20 && JSON.stringify(writeLine(tones, feel, area, open, n)) === now) n += dir;
    change({ seeds: { ...saved.seeds, [feel]: Math.max(0, n) } });
  };

  if (!chords.length) {
    return (
      <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 640, margin: '0 auto' }}>
        <span className="su-sub">{he ? 'הוסיפו עד 4 אקורדים, וקבלו ליין בס שעובר ביניהם.' : 'Add up to 4 chords and get a bass line that runs through them.'}</span>
        <AddChord onAdd={name => { add(name); onView('chords'); }} more />
        <ExampleChips onPick={names => { setNames(names); setCur(0); setEditing(false); }} title={he ? 'מהלכים מוכרים' : 'Familiar progressions'} />
      </div>
    );
  }

  const shared = { chords, open, area, onArea: (a: AreaId) => change({ area: a }), playing, head, onPlay: play };
  const save = () => {
    // Four rows, high string first. In the Tab Writer a mark sits on the note it leaves from.
    const grid = [3, 2, 1, 0].map(() => Array.from({ length: bars.length * BAR }, (): { fret: string; tech?: string } => ({ fret: '' })));
    const flat = bars.flatMap((bar, i) => bar.map(n => ({ ...n, col: i * BAR + n.at })));
    flat.forEach((n, i) => { grid[3 - n.string][n.col] = { fret: String(n.fret), tech: flat[i + 1]?.joint }; });
    const name = `The Bass · ${chords.map(c => toDisplayChord(c.name)).join(' ')}`;
    return { kind: 'tab' as const, name, tempo: bpm, content: { title: name, subtitle: '', grid, bars: bars.slice(1).map((_, i) => (i + 1) * BAR - 1) } };
  };

  return (
    <>
      <StopActions>
        <SaveToLibraryButton size="sm" label={he ? 'שמירה' : 'Save'} getPayload={save}
          style={{ height: 44, borderRadius: 22, padding: '0 18px', fontSize: 14, fontWeight: 600 }} />
      </StopActions>
      {view === 'line'
        ? <BassLine key={`${song}|${feel}|${area}|${seed}`} {...shared} bars={bars} feel={feel} onFeel={f => change({ feel: f })} onSwap={swap}
            onAnother={() => another(1)} onBack={seed > 0 ? () => another(-1) : undefined}
            onChord={i => { setCur(i); onView('chords'); }} />
        : <BassChords {...shared} cur={at} onCur={i => { stop(); setCur(i); }} editing={editing} onEditing={e => { stop(); setEditing(e); }}
            line={bars} full={list.length >= MOST} onAdd={add}
            onRemove={i => { stop(); setCur(Math.max(0, at - (i <= at ? 1 : 0))); bassChords.set(list.filter((_, j) => j !== i)); }}
            onMove={(from, to) => { stop(); const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); bassChords.set(next); setCur(to); }} />}
    </>
  );
}
