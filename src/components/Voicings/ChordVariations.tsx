import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { getPick } from '../../services/pick';
import { useSetup } from '../../utils/setup';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { anim, blurIn, useOnChange } from '../../utils/motion';
import { prettyNote } from '../../utils/dotLabels';
import { scaleLabel } from '../../utils/scaleNames';
import type { ChordInProgression, FretPosition } from '../../types/music';
import { fromNames, swappedChords, useChordList } from '../../utils/chordLists';
import { chordsOfKey, closestShape, colorsFor, fitAt, keyOfSong, shapesThrough } from '../../utils/chordSwaps';
import type { Key } from '../../utils/melodyChords';
import { fretToNote } from '../../utils/musicTheory';
import { formatChordName } from '../../utils/chordIdentifier';
import { withoutBass } from '../../utils/chordVoicings';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { soundEnabled } from '../../utils/previewSound';
import { useDragOrder } from '../../motion/useDragOrder';
import { useDragToTab } from '../../motion/useDragToTab';
import { ChordBox, type BoxDot } from '../Fretboard/ChordBox';
import { ScaleTitle, icon } from '../ChordBuilder/Stage';
import { buildChromaColorMap } from '../ChordBuilder/chordColors';
import { dotTexts } from '../ChordBuilder/chordFormula';
import { SaveToLibraryButton } from '../Workspace/SaveToLibraryButton';
import { StopActions } from '../Transit/StopActions';
import { AddChord } from './AddChord';
import { ChordActions } from './ChordActions';
import { KeySheet } from './KeySheet';
import { fitFrame, fitText } from './fitFrame';
import { SwapSheet } from './SwapSheet';
import { UndoNote } from './UndoNote';

// ── Chord variations ─────────────────────────────────────────────────────────
// Tap a chord and hear it in other colours. "In my song" starts from the
// player's own chords, measures each colour against the song as it now stands
// (green to red), and compares with the original; "By key" starts from the seven chords of a key.
// Both open the same window. The chord always stays itself. From "By key" a chord goes to
// the end of the song: its card is dragged onto the tab, or added from its window.
//
// Left out on purpose: jumping to the song after a drop, choosing the place while
// dragging, dragging back out, adding all seven at once, other chords in its place, styles, levels, explanations,
// numerals, playing options, a button that changes everything.

const dotsOf = (shape: FretPosition[], name: string, tuning: string[]): BoxDot[] => {
  const texts = dotTexts(shape, name, tuning);
  const colors = buildChromaColorMap(withoutBass(name));
  return shape.map((p, i) => ({ ...p, ...texts[i], color: colors.get(Note.chroma(fretToNote(p.string, p.fret, tuning)) ?? -1) ?? T.secondary }));
};

export function ChordVariations({ sub }: { sub: string }) {
  return sub === 'key' ? <ByKey /> : <InSong />;
}

/** Chords one after another, `gap` ms apart; a new call or leaving stops it. */
function useSequence() {
  const { tuning, capo } = useSetup();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  useEffect(() => stop, [stop]);
  const hear = (steps: { shape: FretPosition[]; at: number }[]) => {
    stop();
    if (!soundEnabled()) return;
    unlockAudio().then(() => steps.forEach(s => timers.current.push(setTimeout(() => playChord(s.shape, tuning.openFreqs, capo), s.at))));
  };
  return { hear, stop };
}

/** The song's last change with a way back, for as long as the song stays as that change left it. */
function useUndoNote() {
  const list = useSyncExternalStore(swappedChords.subscribe, swappedChords.get);
  const [note, setNote] = useState<{ text: ReactNode; list: ChordInProgression[] } | null>(null);
  const over = useRef<HTMLDivElement>(null);
  const gone = useCallback(() => setNote(null), []);
  const undo = useCallback(() => { swappedChords.undo(); setNote(null); }, []);
  return {
    over,
    say: (text: ReactNode) => setNote({ text, list: swappedChords.get() }),
    // A new change starts the time again.
    note: note && note.list === list ? <UndoNote key={list[list.length - 1]?.id ?? 'none'} over={over} onUndo={undo} onGone={gone}>{note.text}</UndoNote> : null,
  };
}

/** A chord's card: its name opens the window, its shape flips numbers and notes. */
function ChordCard({ name, shape, note, lit, onOpen, openLabel }: {
  name: string; shape: FretPosition[]; note?: ReactNode; lit?: boolean; onOpen: () => void; openLabel: string;
}) {
  const { tuning } = useSetup();
  const shown = formatChordName(name);
  return (
    <>
      <button onClick={onOpen} aria-label={openLabel} className="gc-no-bar gc-notation"
        style={{
          width: '100%', minHeight: 48, borderRadius: 16, color: lit ? '#000' : T.text, background: lit ? T.text : 'rgba(255,255,255,0.08)', transition: 'background 200ms ease, color 200ms ease',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '0 4px', fontSize: shown.length > 5 ? 15 : 20, fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap',
        }}>
        {shown}<span aria-hidden style={{ display: 'flex', opacity: 0.55 }}>{icon(<path d="m6 9 6 6 6-6" />, 12)}</span>
      </button>
      <span style={{ height: 16, fontSize: 12, lineHeight: '16px', color: T.textMuted, textAlign: 'center', whiteSpace: 'nowrap' }}>{note}</span>
      <div style={{ width: '100%', maxWidth: 140, alignSelf: 'center' }}>
        <ChordBox strings={tuning.notes.length} dots={dotsOf(shape, name, tuning.notes)} label={shown} />
      </div>
    </>
  );
}

// ── In my song ───────────────────────────────────────────────────────────────

const nowOf = (c: ChordInProgression) => c.swap ?? c.chord.name;

function InSong() {
  const { lang } = useLang();
  const he = lang === 'he';
  const { bpm, tuning, guitarTuning } = useSetup();
  const list = useChordList(swappedChords);
  const { hear, stop: quiet } = useSequence();
  const [side, setSide] = useState<'before' | 'after'>('after');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const changed = list.some(c => c.swap);
  const showNew = side === 'after' || !changed;

  // Each side with shapes that keep the hand near the chord before.
  const { before, after } = useMemo(() => ({
    before: shapesThrough(list.map(c => c.chord.name), tuning.notes),
    after: shapesThrough(list.map(nowOf), tuning.notes),
  }), [list, tuning.notes]);
  const key = useMemo(() => keyOfSong(list.map(c => ({ name: c.chord.name, from: c.from }))), [list]);
  // Each chosen colour is measured again whenever anything around it changes.
  const fits = useMemo(() => list.map((c, i) => (c.swap ? fitAt(list.map(nowOf), i, key, c.chord.name) : null)), [list, key]);

  // ── Playing it through ─────────────────────────────────────────────────
  // The side is read as each chord comes up, so it can be flipped on the way.
  const [playing, setPlaying] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const live = useRef({ showNew, after, before });
  useEffect(() => { live.current = { showNew, after, before }; }, [showNew, after, before]);
  const { tuning: { openFreqs }, capo } = useSetup();
  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setPlaying(null); quiet(); }, [quiet]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const play = () => {
    if (playing != null) { stop(); return; }
    quiet();
    const step = (i: number) => {
      const { showNew, after, before } = live.current;
      if (i >= before.length) { timer.current = null; setPlaying(null); return; }
      playChord((showNew ? after : before)[i], openFreqs, capo);
      setPlaying(i);
      row.current?.children[i]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      timer.current = setTimeout(() => step(i + 1), (120 / bpm) * 1000);
    };
    unlockAudio().then(() => step(0));
  };

  // ── Changing a chord ───────────────────────────────────────────────────
  const at = list.findIndex(c => c.id === open);
  const here = at >= 0 ? list[at] : null;
  const prev = at > 0 ? list[at - 1] : null, next = at >= 0 ? list[at + 1] : undefined;
  const nearShape = at > 0 ? after[at - 1] : null;
  const options = here ? colorsFor(list.map(nowOf), at, { key, tuning: tuning.notes, name: here.chord.name, near: nearShape }) : [];
  /** Puts a colour in (or the original back) and plays it between its neighbours. */
  const put = (swap: string | undefined, shape: FretPosition[]) => {
    if (!here) return;
    setSide('after');
    swappedChords.set(list.map(c => (c.id === here.id ? { ...c, swap } : c)));
    const beat = Math.min(1400, (120 / bpm) * 1000), from = nearShape ? beat : 0;
    hear([
      ...(nearShape ? [{ shape: nearShape, at: 0 }] : []),
      { shape, at: from },
      ...(next ? [{ shape: closestShape(nowOf(next), shape, tuning.notes), at: from + beat }] : []),
    ]);
  };
  const back = () => { if (here) put(undefined, closestShape(here.chord.name, nearShape, tuning.notes)); };
  const chordText = (c: ChordInProgression) => <bdi dir="ltr" className="gc-notation">{formatChordName(nowOf(c))}</bdi>;
  const hint = prev && next ? (he ? <>לפי {chordText(prev)} שלפניו ו־{chordText(next)} שאחריו</> : <>Between {chordText(prev)} and {chordText(next)}</>)
    : next ? (he ? <>לפי {chordText(next)} שאחריו</> : <>Before {chordText(next)}</>)
    : prev ? (he ? <>לפי {chordText(prev)} שלפניו</> : <>After {chordText(prev)}</>) : null;
  const openAt = (i: number) => { stop(); setSide('after'); setOpen(list[i].id); hear([{ shape: after[i], at: 0 }]); };
  const close = useCallback(() => setOpen(null), []);

  // ── The list itself ────────────────────────────────────────────────────
  const names = list.map(c => c.chord.name);
  const { card, dragging } = useDragOrder(row, list.length, (from, to) => {
    stop();
    const moved = [...list];
    moved.splice(to, 0, ...moved.splice(from, 1));
    swappedChords.set(moved);
  });
  const { over, say, note } = useUndoNote();
  const clear = () => { stop(); setAdding(false); swappedChords.set([]); say(he ? 'השיר נוקה' : 'Song cleared'); };
  const add = (name: string) => { stop(); swappedChords.setNames([...names, name], guitarTuning.notes); };

  if (!list.length) {
    return (
      <div ref={over} className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 640, margin: '0 auto' }}>
        <span className="su-sub">{he ? 'הוסיפו את האקורדים של השיר.' : 'Add the chords of your song.'}</span>
        <AddChord onAdd={add} />
        {note}
      </div>
    );
  }

  const sideBtn = (id: 'before' | 'after', text: string) => (
    <button role="radio" aria-checked={side === id} onClick={() => setSide(id)} className="gc-no-bar"
      style={{ height: 44, padding: '0 20px', borderRadius: 22, fontSize: 15, fontWeight: 600, background: side === id ? T.text : 'transparent', color: side === id ? '#000' : T.text, transition: 'background 200ms ease' }}>{text}</button>
  );

  return (
    <div ref={over} className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: Math.max(560, Math.min(1000, list.length * 170)), margin: '0 auto' }}>
      <StopActions>
        {changed && (
          <SaveToLibraryButton size="sm" label={he ? 'שמירה' : 'Save'} style={{ height: 44, borderRadius: 22, padding: '0 18px', fontSize: 14, fontWeight: 600 }}
            getPayload={() => ({
              kind: 'reharm', name: names.map(formatChordName).join(' – '), original: names,
              result: { chords: list.map(nowOf), analysis: '', theory: '' },
            })} />
        )}
        <button onClick={clear} className="lg gc-no-bar" aria-label={he ? 'ניקוי השיר' : 'Clear the song'}
          style={{ height: 44, borderRadius: 22, padding: '0 18px', fontSize: 14, fontWeight: 600, color: T.text }}>{he ? 'ניקוי' : 'Clear'}</button>
      </StopActions>

      <ChordActions playing={playing != null} onPlay={play} open={adding} onToggle={() => setAdding(a => !a)} />
      {adding && <AddChord onAdd={add} />}

      <span className="su-sub" style={{ textAlign: 'center' }}>{he ? 'הקישו על שם של אקורד כדי לשמוע אותו בגוונים נוספים.' : 'Tap a chord’s name to hear it in other colours.'}</span>

      <div ref={row} dir="ltr" className="gc-no-scrollbar su-chord-row" style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {list.map((c, i) => {
          const now = showNew ? nowOf(c) : c.chord.name;
          const { style: moved, ...handlers } = card(i);
          return (
            <section key={c.id} aria-label={formatChordName(now) + fitText(showNew ? fits[i] : null, he)} {...handlers} style={{
              flex: '1 0 82px', boxSizing: 'border-box', borderRadius: 22, padding: 6, position: 'relative', boxShadow: showNew ? fitFrame(fits[i]) : undefined,
              paddingTop: 32, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, background: dragging === i ? T.bgInput : T.bgCard, ...moved,
            }}>
              <ChordCard name={now} shape={(showNew ? after : before)[i]} lit={playing === i} onOpen={() => openAt(i)}
                openLabel={he ? `לגוון את ${formatChordName(c.chord.name)}` : `Vary ${formatChordName(c.chord.name)}`}
                note={showNew && c.swap ? <span dir={he ? 'rtl' : 'ltr'}>{he ? 'במקום ' : 'was '}<bdi dir="ltr">{formatChordName(c.chord.name)}</bdi></span> : null} />
              <button onClick={() => { stop(); swappedChords.set(list.filter(x => x.id !== c.id)); }} onPointerDown={e => e.stopPropagation()} className="gc-no-bar"
                aria-label={he ? `הסרת ${formatChordName(c.chord.name)}` : `Remove ${formatChordName(c.chord.name)}`}
                style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, background: 'rgba(255,255,255,0.1)', color: T.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {icon(<path d="M6 6l12 12M18 6 6 18" />, 12)}
              </button>
            </section>
          );
        })}
      </div>

      {/* Its room is kept, so nothing moves when it comes. */}
      <div style={{ display: 'flex', justifyContent: 'center', minHeight: 50 }}>
        {changed && (
          <div role="radiogroup" aria-label={he ? 'איזו גרסה' : 'Which version'} style={{ display: 'flex', padding: 3, borderRadius: 25, background: 'rgba(255,255,255,0.08)' }}>
            {sideBtn('before', he ? 'מקור' : 'Original')}
            {sideBtn('after', he ? 'חדש' : 'New')}
          </div>
        )}
      </div>

      {here && (
        <SwapSheet name={here.chord.name} hint={hint} options={options} chosen={here.swap ?? null} onClose={close}
          onPick={s => (here.swap === s.name ? back() : put(s.name, s.shape))} onBack={here.swap ? back : null} />
      )}
    </div>
  );
}

// ── By key ───────────────────────────────────────────────────────────────────

const KEY_LS = 'scaleup_variations_key';

function ByKey() {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning, guitarTuning } = useSetup();
  const { hear } = useSequence();
  const [key, setKey] = useState<Key>(() => {
    const asked = getPick().vary;   // searched for: that chord's own key, not kept as the player's
    if (asked) return asked;
    try { const k = JSON.parse(localStorage.getItem(KEY_LS) ?? 'null'); if (typeof k?.root === 'string') return { root: k.root, minor: !!k.minor }; } catch { /* unreadable */ }
    return { root: 'C', minor: false };
  });
  const [keyOpen, setKeyOpen] = useState(false);
  const [open, setOpen] = useState<string | null>(() => { const v = getPick().vary; return v ? v.root + (v.minor ? 'm' : '') : null; });
  const [heard, setHeard] = useState<string | null>(null);
  const closeKey = useCallback(() => setKeyOpen(false), []);
  const close = useCallback(() => setOpen(null), []);
  const change = (k: Key) => { setKey(k); try { localStorage.setItem(KEY_LS, JSON.stringify(k)); } catch { /* private mode */ } };

  const desktop = useIsDesktop();
  const titleRef = useRef<HTMLDivElement>(null);
  useOnChange(`${key.root}-${key.minor}`, () => blurIn(titleRef.current, 0));

  const chords = chordsOfKey(key).map(name => ({ name, shape: closestShape(name, null, tuning.notes) }));
  const here = chords.find(c => c.name === open);
  const options = here ? colorsFor([here.name], 0, { key, tuning: tuning.notes }) : [];

  // ── To the song ────────────────────────────────────────────────────────
  const { over, say, note } = useUndoNote();
  const toSong = (name: string, shape: FretPosition[]) => {
    const [chord] = fromNames([name], guitarTuning.notes);
    swappedChords.set([...swappedChords.get(), { ...chord, from: key }]);
    hear([{ shape, at: 0 }]);
    const shown = <bdi dir="ltr" className="gc-notation">{formatChordName(name)}</bdi>;
    say(he ? <>{shown} נוסף לשיר</> : <>{shown} added to your song</>);
  };
  const grid = useRef<HTMLDivElement>(null);
  const { card, carrying } = useDragToTab('song', i => {
    toSong(chords[i].name, chords[i].shape);
    anim(grid.current?.children[i], [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
  });

  return (
    <div ref={over} className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        <div ref={titleRef} style={{ maxWidth: '100%' }}>
          <ScaleTitle root={prettyNote(key.root)} kind={scaleLabel(key.minor ? 'minor' : 'major')} label={he ? 'בחירת סולם' : 'Choose a key'} onClick={() => setKeyOpen(true)} desktop={desktop} />
        </div>
        <span className="su-sub">{he ? 'שבעת האקורדים של הסולם. הקישו על שם של אקורד כדי לשמוע אותו בגוונים נוספים.' : 'The seven chords of the key. Tap a name to hear it in other colours.'}</span>
      </div>
      <div ref={grid} dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 6 }}>
        {chords.map((c, i) => {
          const { style: moved, ...handlers } = card(i);
          return (
          <section key={c.name} aria-label={formatChordName(c.name)} {...handlers} style={{ borderRadius: 22, padding: 6, background: carrying === i ? T.bgInput : T.bgCard, display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0, ...moved }}>
            <ChordCard name={c.name} shape={c.shape} openLabel={he ? `לגוון את ${formatChordName(c.name)}` : `Vary ${formatChordName(c.name)}`}
              onOpen={() => { setHeard(null); setOpen(c.name); hear([{ shape: c.shape, at: 0 }]); }} />
          </section>
          );
        })}
      </div>
      {keyOpen && <KeySheet title={he ? 'סולם' : 'Key'} value={key} onChange={change} onClose={closeKey} />}
      {here && (
        <SwapSheet name={here.name} options={options} chosen={heard} onClose={close}
          onPick={s => { setHeard(s.name); hear([{ shape: s.shape, at: 0 }]); }}
          onAdd={() => { const s = options.find(o => o.name === heard) ?? here; toSong(s.name, s.shape); }} />
      )}
      {note}
    </div>
  );
}
