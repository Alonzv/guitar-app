import { fitLines } from '../Tabs/fitLines';
import { useLineWidth } from '../Transit/useFit';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import type { Tuning } from '../../types/music';
import type { HarmonizationMelody } from '../../services/types';
import { consumePendingHarmonization, subscribeHarmonizationHandoff, type HarmonizationHandoff } from '../../services/handoff';
import { useLang } from '../../contexts/LanguageContext';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { soundEnabled } from '../../utils/previewSound';
import { prettyNote } from '../../utils/dotLabels';
import { formatChordName } from '../../utils/chordIdentifier';
import { useSetup } from '../../utils/setup';
import {
  arrange, chordsFor, decorationsFor, findKey, momentOf, notesAt, readPulse, spell, toTab,
  type Extra, type Extras, type Key, type Moment,
} from '../../utils/melodyChords';
import { SoftButton, TextBtn, icon } from '../ChordBuilder/Stage';
import { buildChromaColorMap } from '../ChordBuilder/chordColors';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { SaveToLibraryButton } from '../Workspace/SaveToLibraryButton';
import { Sheet } from '../Workspace/Sheet';
import { StopActions } from '../Transit/StopActions';
import { KeyName, KeySheet } from './KeySheet';
import { TabKeypad } from '../Tabs/TabKeypad';
import { TabNoteCell } from '../Tabs/TabNoteCell';
import {
  circleDiameter, emptyGrid, nextFret, useKeypad, useTabEditing,
  BASE_CH, BASE_CW, BASS_ROWS, STR_ROWS, type Tech, type TabCell,
} from '../Tabs/tabEditing';

// ── Chords for a melody ──────────────────────────────────────────────────────
// Write a melody as tab, tap one of its notes, and choose what goes with it: a
// chord of the key that holds the note, or one more note before it, with it or
// after it. What comes first depends on the moment: a beat, a build-up, an
// ending. Everything is worked out here, at once.
//
// Left out on purpose: styles, takes, photo import, MIDI, explanations.

interface Melody { grid: TabCell[][]; bars: number[]; extras: Extras; accents: number[]; key: Key | null }

const MOMENTS: Record<Moment, { en: string; he: string }> = {
  home:    { en: 'An ending: time to come home', he: 'סיום: כאן חוזרים הביתה' },
  open:    { en: 'An open ending: leave it hanging', he: 'סיום פתוח: כאן משאירים מתח' },
  tension: { en: 'Just before the ending: build it up', he: 'רגע לפני הסיום: כאן בונים מתח' },
  ready:   { en: 'On the way to an ending', he: 'בדרך לסיום' },
  start:   { en: 'The opening', he: 'פתיחה' },
  strong:  { en: 'A strong beat', he: 'פעימה חזקה' },
  beat:    { en: 'A light beat', he: 'פעימה חלשה' },
  between: { en: 'Between beats: a decoration is often enough', he: 'בין הפעימות: לרוב מספיק קישוט' },
};

// A bass melody is kept apart from the guitar's.
const keyFor = (bass: boolean) => `scaleup_harmonizer_melody${bass ? '_bass' : ''}`;
const FS = 14;
const blank = (cols: number, rows: string[]) => emptyGrid<TabCell>(cols, () => ({ fret: '' }), rows);
const written = (m: Melody) => m.grid.some(row => row.some(c => c.fret !== ''));

function parseKey(scale: string | null | undefined): Key | null {
  const m = scale?.match(/^([A-G][b#]?) (major|minor)$/);
  return m ? { root: m[1], minor: m[2] === 'minor' } : null;
}
/** A saved melody; stressed notes used to be marked on the cells, as anchors. */
function read(m: Partial<HarmonizationMelody> & { key?: Key | null } | null, rows: number, scale?: string | null): Melody | null {
  if (!Array.isArray(m?.grid) || m.grid.length !== rows || !Array.isArray(m.grid[0])) return null;
  const cells = m.grid as { fret: string; anchor?: boolean }[][];
  return {
    accents: m.accents ?? cells[0].flatMap((_, c) => (cells.some(row => row[c]?.anchor) ? [c] : [])),
    grid: m.grid.map(row => row.map(c => ({ fret: c.fret ?? '', tech: c.tech as Tech | undefined }))),
    bars: Array.isArray(m.bars) ? m.bars : [], extras: m.extras ?? {}, key: m.key ?? parseKey(scale),
  };
}
function load(bass: boolean): Melody {
  const rows = bass ? BASS_ROWS : STR_ROWS;
  try {
    const saved = read(JSON.parse(localStorage.getItem(keyFor(bass)) ?? 'null'), rows.length);
    if (saved) return saved;
  } catch { /* a broken draft: start fresh */ }
  return { grid: blank(16, rows), bars: [], extras: {}, accents: [], key: null };
}

export function MelodyChords({ tuning, desktop }: { tuning: Tuning; desktop?: boolean }) {
  const { lang } = useLang();
  const he = lang === 'he';
  // Guitar or bass is settled when the tool opens; the toggle opens it afresh.
  const { bpm, capo, meter, bass } = useSetup();
  const ROWS = bass ? BASS_ROWS : STR_ROWS, last = ROWS.length - 1;
  const [melody, setMelody] = useState<Melody>(() => load(bass));
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [hov, setHov] = useState<[number, number] | null>(null);
  const [open, setOpen] = useState<number | null>(null);   // the note whose window is open, by column
  const [keyOpen, setKeyOpen] = useState(false);
  const { grid, bars, extras, accents } = melody;
  const numCols = grid[0].length;
  const hasNotes = written(melody);

  const openMidi = useMemo(() => tuning.notes.map(n => Note.midi(n) ?? 0), [tuning]);
  const pulse = useMemo(() => readPulse(grid, bars, meter, accents), [grid, bars, meter, accents]);
  const foundKey = useMemo(() => findKey(grid, openMidi, pulse), [grid, openMidi, pulse]);
  const key = melody.key ?? foundKey;
  const beats = useMemo(() => arrange(grid, extras, key, openMidi), [grid, extras, key, openMidi]);
  const beatAt = useMemo(() => new Map(beats.map(b => [b.col, b])), [beats]);

  useEffect(() => { try { localStorage.setItem(keyFor(melody.grid.length === 4), JSON.stringify(melody)); } catch { /* full or private */ } }, [melody]);

  // ── History ────────────────────────────────────────────────────────────
  const now = useRef(melody);
  useEffect(() => { now.current = melody; }, [melody]);
  const past = useRef<Melody[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const change = useCallback((fn: (m: Melody) => Melody) => {
    past.current = [...past.current.slice(-30), now.current];
    setCanUndo(true);
    setMelody(fn);
  }, []);
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (prev) setMelody(prev);
    setCanUndo(past.current.length > 0);
  }, []);

  // A melody opened from the Library.
  useEffect(() => {
    const take = () => {
      const h: HarmonizationHandoff | null = consumePendingHarmonization();
      const m = h && read(h.melody, ROWS.length, h.scale);
      if (m) { change(() => m); setSel(null); }
    };
    take();
    return subscribeHarmonizationHandoff(take);
  }, [change, ROWS]);

  // ── Writing ────────────────────────────────────────────────────────────
  // Changing a note takes off what was hung on it.
  const setCell = useCallback((s: number, c: number, patch: Partial<TabCell>) => change(m => {
    const next = m.grid.map(row => [...row]);
    next[s][c] = { ...next[s][c], ...patch };
    const kept = { ...m.extras };
    if (patch.fret !== undefined) delete kept[c];
    const empty = next.every(row => row[c].fret === '');
    return { ...m, grid: next, extras: kept, accents: empty ? m.accents.filter(a => a !== c) : m.accents };
  }), [change]);
  const pad = useKeypad({ sel, setSel, grid, setCell });
  const toggleBar = () => {
    if (!sel) return;
    const c = sel[1];
    change(m => ({ ...m, bars: m.bars.includes(c) ? m.bars.filter(b => b !== c) : [...m.bars, c] }));
  };
  const toggleAccent = () => {
    const c = pad.markCol;
    if (c == null || !beatAt.has(c)) return;
    change(m => ({ ...m, accents: m.accents.includes(c) ? m.accents.filter(a => a !== c) : [...m.accents, c] }));
  };
  const onKey = useTabEditing({
    sel, setSel, numCols, rows: ROWS.length, undo, toggleBar, applyTech: pad.onTech,
    applyDigit: d => { if (sel) setCell(sel[0], sel[1], { fret: nextFret(grid[sel[0]][sel[1]].fret, d) }); },
    clearCell: (s, c) => setCell(s, c, { fret: '', tech: undefined }),
    extraKeys: { a: toggleAccent, enter: () => { if (sel && beatAt.has(sel[1])) setOpen(sel[1]); } },
  });
  useEffect(() => {
    if (open != null || keyOpen) return;
    const listen = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      onKey(e);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [onKey, open, keyOpen]);

  // Lines break with the width, always on a multiple of four.
  const [width, wrap] = useLineWidth(desktop ? 560 : 330);
  const perLine = Math.max(8, Math.floor((width - 24) / BASE_CW / 4) * 4);
  const cw = Math.min(44, (width - 24) / perLine);
  const minLines = useRef(2);
  const cursor = sel?.[1] ?? -1;
  useLayoutEffect(() => {
    setMelody(m => {
      const grid = fitLines(m.grid, [...m.bars, ...m.accents, ...Object.keys(m.extras).map(Number), cursor], perLine, minLines.current);
      return grid === m.grid ? m : { ...m, grid };
    });
  }, [perLine, numCols, cursor]);
  // The cursor's column may have been a blank one that the new width took away.
  if (sel && sel[1] >= numCols) setSel(null);

  const addLine = () => { minLines.current = Math.ceil(numCols / perLine) + 1; change(m => ({ ...m, grid: m.grid.map(r => [...r, ...Array.from({ length: perLine }, () => ({ fret: '' }))]) })); };
  const clear = () => { stop(); minLines.current = 2; change(() => ({ grid: blank(perLine * 2, ROWS), bars: [], extras: {}, accents: [], key: null })); setSel(null); };
  // The opening of "Ode to Joy", with the first chords already on it.
  const loadExample = () => {
    const tune: [col: number, row: number, fret: number][] = bass ? [
      [0, 0, 4], [2, 0, 4], [4, 0, 5], [6, 0, 7], [8, 0, 7], [10, 0, 5], [12, 0, 4], [14, 0, 2],
      [16, 0, 0], [18, 0, 0], [20, 0, 2], [22, 0, 4], [24, 0, 4], [27, 0, 2], [28, 0, 2],
    ] : [
      [0, 0, 0], [2, 0, 0], [4, 0, 1], [6, 0, 3], [8, 0, 3], [10, 0, 1], [12, 0, 0], [14, 1, 3],
      [16, 1, 1], [18, 1, 1], [20, 1, 3], [22, 0, 0], [24, 0, 0], [27, 1, 3], [28, 1, 3],
    ];
    change(() => {
      const g = blank(32, ROWS);
      tune.forEach(([c, row, fret]) => { g[row][c] = { fret: String(fret) }; });
      return { grid: g, bars: [7, 15, 23, 31], extras: bass ? { 0: { chord: 'G' }, 8: { chord: 'D' } } : { 0: { chord: 'C' }, 8: { chord: 'G' } }, accents: [], key: null };
    });
    setSel(null);
  };

  // ── Playing ────────────────────────────────────────────────────────────
  // One column is an eighth note. A chord is rolled so that its top note, the
  // melody, lands on the beat; a lead comes half a column early.
  const [playCol, setPlayCol] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setPlayCol(null); setPlaying(false); };
  const play = (list: typeof beats) => {
    stop();
    if (!list.length) return;
    const step = 30_000 / bpm, roll = 65, start = list[0].col;
    unlockAudio().then(() => {
      setPlaying(true);
      const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, 330 + ms));
      for (const b of list) {
        const t = (b.col - start) * step;
        const mine = b.notes.findIndex(n => !n.added);
        if (b.lead) { const lead = b.lead; at(t - step / 2, () => playChord([lead], tuning.openFreqs, capo)); }
        at(t - mine * roll, () => playChord(b.notes, tuning.openFreqs, capo, true));
        if (b.fill) { const fill = b.fill; at((fill.col - start) * step, () => playChord([fill], tuning.openFreqs, capo)); }
        at(t + 250, () => setPlayCol(b.col));
      }
      at((list[list.length - 1].col - start) * step + 900, stop);
    });
  };

  // ── What can go with the open note ───────────────────────────────────────
  const mine = open == null ? [] : notesAt(grid, open);
  const here = open == null ? {} : extras[open] ?? {};
  const before = open == null ? null : beats.filter(b => b.col < open && b.chord).pop()?.chord ?? null;
  const after = open == null ? null : beats.find(b => b.col > open && b.chord)?.chord ?? null;
  const moment = key && open != null ? momentOf(open, pulse, grid, key, openMidi) : null;
  const chords = key && moment ? chordsFor(mine, key, openMidi, moment, before, after) : [];
  const nameOf = (p: { string: number; fret: number }) => (key ? prettyNote(spell(openMidi[p.string] + p.fret, key)) : '');
  const HOW = { before: he ? 'רגע לפני' : 'just before', together: he ? 'יחד איתו' : 'together', after: he ? 'רגע אחרי' : 'just after' };
  const near = key && open != null && moment ? decorationsFor(grid, open, key, openMidi, moment).map(({ patch, at, how }) => {
    const [k, v] = Object.entries(patch)[0] as [keyof Extra, Extra[keyof Extra]];
    return { id: `${k}-${v}`, patch, on: here[k] === v, note: nameOf(at), how: HOW[how] };
  }) : [];
  /** Put it on the note, or take it off, and hear it where it sits. */
  const toggle = (patch: Extra) => {
    if (open == null) return;
    const next: Extra = { ...here };
    for (const k of Object.keys(patch) as (keyof Extra)[]) {
      if (next[k] === patch[k]) delete next[k];
      else {
        Object.assign(next, { [k]: patch[k] });
        if (k === 'chord') delete next.pair;    // both sound with the note: one or the other
        if (k === 'pair') delete next.chord;
      }
    }
    const all = { ...extras, [open]: next };
    if (!Object.keys(next).length) delete all[open];
    change(m => ({ ...m, extras: all }));
    if (!soundEnabled()) return;
    const heard = arrange(grid, all, key, openMidi);
    const i = heard.findIndex(b => b.col === open);
    play(heard.slice(Math.max(0, i - 2), i + 2));
  };
  const closeNote = useCallback(() => setOpen(null), []);
  const closeKey = useCallback(() => setKeyOpen(false), []);

  // ── Taking it away ───────────────────────────────────────────────────────
  const keyName = key ? `${key.root} ${key.minor ? 'minor' : 'major'}` : null;
  const keyLabel = key ? <KeyName value={key} /> : null;
  const [busy, setBusy] = useState(false);
  const exportPdf = async () => {
    setBusy(true);
    try {
      const { exportTabPDF } = await import('../../utils/pdfExport');
      const { rows, names } = toTab(grid, beats);
      const end = Math.ceil((beats[beats.length - 1].col + 1) / perLine) * perLine;
      await exportTabPDF(he ? 'מנגינה עם אקורדים' : 'Melody with chords', keyName ?? '', rows.map(r => r.slice(0, end)), bars, ROWS, Math.min(16, perLine * 2),
        undefined, Object.fromEntries(Object.entries(names).map(([c, n]) => [c, formatChordName(n)])), accents);
    } finally { setBusy(false); }
  };
  const savePayload = () => (hasNotes ? {
    kind: 'harmonization' as const, name: he ? 'מנגינה עם אקורדים' : 'Melody with chords', scale: keyName, bpm,
    melody: { grid, bars, extras, accents },
    result: {
      analysis: '',
      columns: beats.flatMap(b => [
        { col: b.col, notes: b.notes.map(n => ({ str: ROWS[last - n.string], fret: n.fret, added: n.added, tech: n.added ? undefined : grid[last - n.string][b.col].tech })) },
        ...(b.fill ? [{ col: b.fill.col, notes: [{ str: ROWS[last - b.fill.string], fret: b.fill.fret, added: true }] }] : []),
      ]),
    },
  } : null);

  // ── The tab ──────────────────────────────────────────────────────────────
  const barSet = new Set(bars);
  const fillAt = new Map(beats.flatMap(b => (b.fill ? [[b.fill.col, { ...b.fill, of: b.col }] as const] : [])));
  const tapCell = (row: number, col: number) => { const fill = fillAt.get(col); if (fill?.string === last - row) setOpen(fill.of); else if (beatAt.has(col) && (grid[row][col].fret !== '' || extras[col])) setOpen(col); else setSel([row, col]); };
  const tab = (
    <div style={{ padding: '18px 14px 14px', minWidth: 0, borderRadius: 26, background: T.bgCard }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minHeight: 36, marginBottom: 8 }}>
        <span style={{ fontSize: 14, color: T.textMuted }}>
          {hasNotes ? (he ? 'הקישו על תו כדי להוסיף לו אקורד או קישוט' : 'Tap a note to give it a chord or a decoration') : (he ? 'הקישו על מיתר וכתבו מנגינה' : 'Tap a string and write a melody')}
        </span>
        {!hasNotes && <SoftButton onClick={loadExample}>{he ? 'מנגינה לדוגמה' : 'Try an example'}</SoftButton>}
      </div>
      <div ref={wrap} dir="ltr" onMouseLeave={() => setHov(null)}>
        {Array.from({ length: Math.ceil(numCols / perLine) }, (_, line) => {
          const from = line * perLine, to = Math.min(from + perLine, numCols);
          const range = Array.from({ length: to - from }, (_, i) => from + i);
          return (
            <div key={line} style={{ marginBottom: 18, userSelect: 'none' }}>
              {/* Chord names, over their notes; close neighbours step up out of each other's way. */}
              <div style={{ position: 'relative', height: 34 }}>
                {range.map(c => {
                  const chord = beatAt.get(c)?.chord;
                  if (!chord) return null;
                  const crowded = c > from && (beatAt.get(c - 1)?.chord?.length ?? 0) > 1 && (c - from) % 2 === 1;
                  return (
                    <button key={c} onClick={() => setOpen(c)} className="gc-no-bar gc-notation"
                      style={{ position: 'absolute', left: 20 + (c - from + 0.5) * cw, bottom: crowded ? 17 : 0, transform: 'translateX(-50%)', padding: '2px 4px', fontSize: 15, lineHeight: '18px', fontWeight: 700, color: T.text, whiteSpace: 'nowrap' }}>
                      {formatChordName(chord)}
                    </button>
                  );
                })}
              </div>
              {ROWS.map((label, row) => (
                <div key={row} style={{ display: 'flex', alignItems: 'center' }}>
                  <span style={{ width: 18, fontSize: 12, fontFamily: 'var(--gc-mono)', fontWeight: 700, color: T.textMuted, textAlign: 'right', paddingRight: 5, flexShrink: 0, boxSizing: 'border-box' }}>{label}</span>
                  <div style={{ width: 2, height: BASE_CH, background: T.text, flexShrink: 0 }} />
                  {range.map(c => {
                    const beat = beatAt.get(c);
                    const fill = fillAt.get(c);
                    const added = beat?.notes.find(n => n.added && n.string === last - row) ?? (fill?.string === last - row ? fill : undefined);
                    const accent = !!beat && accents.includes(c) && grid.findIndex(r => r[c].fret !== '') === row;
                    const lead = beat?.lead?.string === last - row ? beat.lead.fret : undefined;
                    return (
                      <div key={c} style={{ position: 'relative', flexShrink: 0 }}>
                        <TabNoteCell
                          cell={added ? { fret: String(added.fret) } : grid[row][c]}
                          fretColor={added ? T.textMuted : undefined} lead={lead} accent={accent}
                          cw={cw} ch={BASE_CH} fs={FS} circleD={circleDiameter(BASE_CH)}
                          isSel={sel?.[0] === row && sel[1] === c}
                          isHov={hov?.[0] === row && hov[1] === c || c === playCol} markColor={c === playCol ? T.hairline : undefined}
                          editable cellId={`${row}-${c}`}
                          onClick={() => tapCell(row, c)} onMouseEnter={() => setHov([row, c])}
                        />
                        {barSet.has(c) && <div style={{ position: 'absolute', right: -1, top: 0, width: 2, height: BASE_CH, background: T.text }} />}
                      </div>
                    );
                  })}
                  {!barSet.has(to - 1) && <div style={{ width: 2, height: BASE_CH, background: T.text, flexShrink: 0 }} />}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <TextBtn onClick={addLine}>{he ? '+ שורה' : '+ Line'}</TextBtn>
        <TextBtn onClick={clear} disabled={!hasNotes}>{he ? 'ניקוי' : 'Clear'}</TextBtn>
      </div>
    </div>
  );
  const keypad = (onDone?: () => void) => (
    <TabKeypad {...pad} barOn={!!sel && barSet.has(sel[1])} onBar={toggleBar}
      accentOn={pad.markCol != null && accents.includes(pad.markCol)} onAccent={toggleAccent} onDone={onDone} he={he} />
  );

  const section = (text: string) => <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{text}</span>;
  const card = (on: boolean): React.CSSProperties => ({
    borderRadius: 18, padding: '10px 6px', minWidth: 0, color: T.text, background: on ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
    boxShadow: on ? `inset 0 0 0 2px ${T.text}` : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
  });

  return (
    // No entrance animation here: a transform would unpin the phone's keypad.
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
      <StopActions>
        <button onClick={undo} disabled={!canUndo} aria-label={he ? 'ביטול' : 'Undo'} className="lg lg-circle gc-no-bar" style={{ color: canUndo ? T.text : T.textDim }}>
          {icon(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>)}
        </button>
        <SaveToLibraryButton size="sm" label={he ? 'שמירה' : 'Save'} getPayload={savePayload}
          style={{ height: 44, borderRadius: 22, padding: '0 18px', fontSize: 14, fontWeight: 600 }} />
      </StopActions>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={() => (playing ? stop() : play(beats))} disabled={!hasNotes} className="gc-no-bar"
          style={{ height: 50, padding: '0 24px 0 20px', borderRadius: 25, background: T.text, color: '#000', display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, fontWeight: 600, opacity: hasNotes ? 1 : 0.35 }}>
          <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden>{playing ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /> : <path d="M7 4.5v15l13-7.5z" fill="currentColor" />}</svg>
          {playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')}
        </button>
        {key && <SoftButton onClick={() => setKeyOpen(true)}><span>{he ? 'סולם' : 'Key'} {keyLabel}</span></SoftButton>}
        {hasNotes && <SoftButton onClick={exportPdf} disabled={busy}>{busy ? '…' : 'PDF'}</SoftButton>}
      </div>

      {/* The tab keeps its place in both layouts, so resizing never rebuilds it. */}
      <div style={desktop ? { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 32, alignItems: 'start' } : undefined}>
        {tab}
        {desktop ? <div style={{ position: 'sticky', top: 0 }}>{keypad()}</div> : sel && (
            <>
              <div aria-hidden style={{ height: 250 }} />
              <div style={{ position: 'fixed', insetInline: 0, bottom: 0, zIndex: 60, padding: '0 8px calc(8px + env(safe-area-inset-bottom))' }}>
                {keypad(() => { setSel(null); pad.onPrefix(null); })}
              </div>
            </>
        )}
      </div>

      {open != null && (
        <Sheet onClose={closeNote} maxWidth={440} kicker={moment && MOMENTS[moment][lang]}
          title={<>{he ? 'מה מתאים ל־' : 'What fits '}<bdi dir="ltr" className="gc-notation">{mine.map(nameOf).join(' · ')}</bdi></>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {section(he ? 'אקורד' : 'Chord')}
            {chords.length ? (
              <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(3, chords.length)}, minmax(0, 1fr))`, gap: 8 }}>
                {chords.map(({ name, shape }) => {
                  const colors = buildChromaColorMap(name);
                  return (
                    <button key={name} aria-pressed={here.chord === name} onClick={() => toggle({ chord: name })} className="gc-no-bar" style={card(here.chord === name)}>
                      <span className="gc-notation" style={{ fontSize: 19, fontWeight: 700 }}>{formatChordName(name)}</span>
                      <MiniFretboard voicing={shape} tuning={tuning.notes} dotColors={shape.map(p => colors.get((openMidi[p.string] + p.fret) % 12) ?? T.secondary)} plain />
                    </button>
                  );
                })}
              </div>
            ) : <span style={{ fontSize: 15, color: T.textMuted }}>{he ? 'אין אקורד פשוט בסולם הזה שמחזיק את התו.' : 'No simple chord in this key holds this note.'}</span>}
          </div>
          {near.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {section(he ? 'קישוט: תו נוסף' : 'Decoration: one more note')}
              <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {near.map(n => (
                  <button key={n.id} aria-pressed={n.on} onClick={() => toggle(n.patch)} className="gc-no-bar" style={{ ...card(n.on), gap: 2 }}>
                    <span className="gc-notation" style={{ fontSize: 19, fontWeight: 700 }}>{n.note}</span>
                    <span style={{ fontSize: 13, color: T.textMuted }}>{n.how}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -10 }}>
            <TextBtn onClick={() => { const top = mine[mine.length - 1]; if (top && open != null) setSel([last - top.string, open]); setOpen(null); }}>{he ? 'שינוי התו עצמו' : 'Change the note itself'}</TextBtn>
          </div>
        </Sheet>
      )}

      {keyOpen && key && (
        <KeySheet title={he ? 'הסולם של המנגינה' : 'The melody’s key'} value={key} onChange={k => change(m => ({ ...m, key: k }))} onClose={closeKey}>
          {melody.key && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -10 }}>
              <TextBtn onClick={() => change(m => ({ ...m, key: null }))}>{he ? 'חזרה לזיהוי אוטומטי' : 'Back to automatic'}</TextBtn>
            </div>
          )}
        </KeySheet>
      )}
    </div>
  );
}
