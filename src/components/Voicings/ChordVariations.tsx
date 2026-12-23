import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import type { ChordInProgression, FretPosition } from '../../types/music';
import { swappedChords, useChordList } from '../../utils/chordLists';
import { chordsOfKey, closestShape, keyOfChords, shapesThrough, swapsFor, type Swap } from '../../utils/chordSwaps';
import type { Key } from '../../utils/melodyChords';
import { fretToNote } from '../../utils/musicTheory';
import { formatChordName } from '../../utils/chordIdentifier';
import { withoutBass } from '../../utils/chordVoicings';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { soundEnabled } from '../../utils/previewSound';
import { useDragOrder } from '../../motion/useDragOrder';
import { ExampleChips } from '../ExampleChips';
import { ChordBox, type BoxDot } from '../Fretboard/ChordBox';
import { PlayButton, SoftButton, TextBtn, icon } from '../ChordBuilder/Stage';
import { buildChromaColorMap } from '../ChordBuilder/chordColors';
import { dotTexts } from '../ChordBuilder/chordFormula';
import { SaveToLibraryButton } from '../Workspace/SaveToLibraryButton';
import { StopActions } from '../Transit/StopActions';
import { AddChord } from './AddChord';
import { KeyName, KeySheet } from './KeySheet';
import { SwapSheet } from './SwapSheet';

// ── Chord variations ─────────────────────────────────────────────────────────
// Tap a chord and hear what else could be there. "In my song" starts from the
// player's own chords, swaps in place and compares with the original; "By key"
// starts from the seven chords of a key. Both open the same window.
//
// Left out on purpose: styles, levels, explanations, numerals, playing options,
// a button that changes everything.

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

/** A chord's card: its name opens the window, its shape flips numbers and notes. */
function ChordCard({ name, shape, note, small, lit, onOpen, openLabel }: {
  name: string; shape: FretPosition[]; note?: ReactNode; small?: boolean; lit?: boolean; onOpen: () => void; openLabel: string;
}) {
  const { tuning } = useSetup();
  const shown = formatChordName(name);
  return (
    <>
      <button onClick={onOpen} aria-label={openLabel} className="gc-no-bar gc-notation"
        style={{
          width: '100%', minHeight: 48, borderRadius: 16, color: lit ? '#000' : T.text, background: lit ? T.text : 'rgba(255,255,255,0.08)', transition: 'background 200ms ease, color 200ms ease',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: small ? 2 : 4, padding: '0 4px', fontSize: small || shown.length > 5 ? 15 : 20, fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap',
        }}>
        {shown}<span aria-hidden style={{ display: 'flex', opacity: 0.55 }}>{icon(<path d="m6 9 6 6 6-6" />, 12)}</span>
      </button>
      <span style={{ height: 16, fontSize: 12, lineHeight: '16px', color: T.textMuted, textAlign: 'center', whiteSpace: 'nowrap' }}>{note}</span>
      <div style={{ width: '100%', maxWidth: small ? 96 : 140, alignSelf: 'center' }}>
        <ChordBox dots={dotsOf(shape, name, tuning.notes)} label={shown} />
      </div>
    </>
  );
}

// ── In my song ───────────────────────────────────────────────────────────────

const nowOf = (c: ChordInProgression) => c.swap ?? c.chord.name;

function InSong() {
  const { lang } = useLang();
  const he = lang === 'he';
  const { bpm, tuning } = useSetup();
  const list = useChordList(swappedChords);
  const { hear, stop: quiet } = useSequence();
  const [side, setSide] = useState<'before' | 'after'>('after');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const changed = list.some(c => c.swap || c.lead);
  const showNew = side === 'after' || !changed;

  // Each side with shapes that keep the hand near the chord before.
  const { before, after } = useMemo(() => ({
    before: shapesThrough(list.map(c => ({ name: c.chord.name })), tuning.notes).map(x => x.shape),
    after: shapesThrough(list.map(c => ({ name: nowOf(c), lead: c.lead })), tuning.notes),
  }), [list, tuning.notes]);
  const key = useMemo(() => keyOfChords(list.map(c => c.chord.name)), [list]);

  // ── Playing it through ─────────────────────────────────────────────────
  // One chord a bar; a leading chord takes the second half of the bar before.
  // The side is read as each chord comes up, so it can be flipped on the way.
  const [playing, setPlaying] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const live = useRef({ showNew, after, before });
  useEffect(() => { live.current = { showNew, after, before }; }, [showNew, after, before]);
  const { tuning: { openFreqs }, capo } = useSetup();
  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setPlaying(null); quiet(); }, [quiet]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const play = () => {
    if (playing) { stop(); return; }
    quiet();
    const half = (60 / bpm) * 1000;
    const step = (h: number) => {
      const { showNew, after, before } = live.current;
      if (h >= before.length * 2) { timer.current = null; setPlaying(null); return; }
      const i = Math.floor(h / 2);
      const lead = h % 2 !== 0;
      const shape = lead ? (showNew ? after[i + 1]?.lead : null) : showNew ? after[i].shape : before[i];
      if (shape?.length) {
        playChord(shape, openFreqs, capo);
        setPlaying(lead ? `lead-${i + 1}` : `main-${i}`);
        row.current?.children[lead ? i + 1 : i]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      timer.current = setTimeout(() => step(h + 1), half);
    };
    unlockAudio().then(() => step(showNew && after[0]?.lead ? -1 : 0));
  };

  // ── Changing a chord ───────────────────────────────────────────────────
  const at = list.findIndex(c => c.id === open);
  const here = at >= 0 ? list[at] : null;
  const prev = at > 0 ? list[at - 1] : null, next = at >= 0 ? list[at + 1] : undefined;
  const nearShape = at > 0 ? after[at - 1].shape : null;
  const options = here && swapsFor(here.chord.name, {
    key, tuning: tuning.notes, current: nowOf(here), before: prev && nowOf(prev), after: next ? nowOf(next) : null, near: nearShape,
  });
  const patch = (id: string, p: Pick<ChordInProgression, 'swap' | 'lead'>) => {
    setSide('after');
    swappedChords.set(list.map(c => (c.id === id ? { ...c, ...p } : c)));
  };
  /** The chord with its neighbours around it. */
  const hearHere = (shape: FretPosition[], lead: FretPosition[] | null) => {
    const half = Math.min(700, (60 / bpm) * 1000);
    const from = nearShape ? 2 * half : lead ? half : 0;
    hear([
      ...(nearShape ? [{ shape: nearShape, at: 0 }] : []),
      ...(lead ? [{ shape: lead, at: from - half }] : []),
      { shape, at: from },
      ...(next ? [{ shape: closestShape(nowOf(next), shape, tuning.notes), at: from + 2 * half }] : []),
    ]);
  };
  const pickChord = (s: Swap) => {
    if (!here) return;
    const off = here.swap === s.name;
    // A leading chord leads to one chord only; when that goes, so does it.
    const sameRoot = (off ? here.chord.name : s.name).match(/^[A-G][b#]?/)?.[0] === nowOf(here).match(/^[A-G][b#]?/)?.[0];
    const lead = sameRoot ? here.lead : undefined;
    patch(here.id, { swap: off ? undefined : s.name, lead });
    const shape = off ? closestShape(here.chord.name, nearShape, tuning.notes) : s.shape;
    hearHere(shape, lead ? closestShape(lead, nearShape, tuning.notes) : null);
  };
  const pickLead = (s: Swap) => {
    if (!here) return;
    const off = here.lead === s.name;
    patch(here.id, { swap: here.swap, lead: off ? undefined : s.name });
    hearHere(closestShape(nowOf(here), off ? nearShape : s.shape, tuning.notes), off ? null : s.shape);
  };
  const openAt = (i: number) => { stop(); setSide('after'); setOpen(list[i].id); hear([{ shape: after[i].shape, at: 0 }]); };
  const close = useCallback(() => setOpen(null), []);

  // ── The list itself ────────────────────────────────────────────────────
  const names = list.map(c => c.chord.name);
  const { card, dragging } = useDragOrder(row, list.length, (from, to) => {
    stop();
    const moved = [...list];
    moved.splice(to, 0, ...moved.splice(from, 1));
    swappedChords.set(moved);
  });
  const add = (name: string) => { stop(); swappedChords.setNames([...names, name], tuning.notes); };

  if (!list.length) {
    return (
      <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 640, margin: '0 auto' }}>
        <span className="su-sub">{he ? 'הוסיפו את האקורדים של השיר, או התחילו ממהלך מוכר.' : 'Add the chords of your song, or start from a familiar progression.'}</span>
        <AddChord onAdd={add} />
        <ExampleChips onPick={n => swappedChords.setNames(n, tuning.notes)} title={he ? 'מהלכים מוכרים' : 'Familiar progressions'} />
      </div>
    );
  }

  const sideBtn = (id: 'before' | 'after', text: string) => (
    <button role="radio" aria-checked={side === id} onClick={() => setSide(id)} className="gc-no-bar"
      style={{ height: 44, padding: '0 20px', borderRadius: 22, fontSize: 15, fontWeight: 600, background: side === id ? T.text : 'transparent', color: side === id ? '#000' : T.text, transition: 'background 200ms ease' }}>{text}</button>
  );

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: Math.max(560, Math.min(1000, list.length * 170)), margin: '0 auto' }}>
      <StopActions>
        {changed && (
          <SaveToLibraryButton size="sm" label={he ? 'שמירה' : 'Save'} style={{ height: 44, borderRadius: 22, padding: '0 18px', fontSize: 14, fontWeight: 600 }}
            getPayload={() => ({
              kind: 'reharm', name: names.map(formatChordName).join(' – '), original: names,
              result: { chords: list.flatMap(c => [...(c.lead ? [c.lead] : []), nowOf(c)]), analysis: '', theory: '', swaps: list.map(c => ({ swap: c.swap, lead: c.lead })) },
            })} />
        )}
      </StopActions>

      <span className="su-sub" style={{ textAlign: 'center' }}>{he ? 'הקישו על שם של אקורד כדי לשמוע מה אפשר לנגן במקומו.' : 'Tap a chord’s name to hear what else could be there.'}</span>

      <div ref={row} dir="ltr" className="gc-no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {list.map((c, i) => {
          const now = showNew ? nowOf(c) : c.chord.name;
          const lead = showNew ? c.lead : undefined;
          const { style: moved, ...handlers } = card(i);
          const label = (n: string) => (he ? `לגוון את ${formatChordName(n)}` : `Vary ${formatChordName(n)}`);
          return (
            <section key={c.id} aria-label={formatChordName(now)} {...handlers} style={{
              flex: lead ? '1.7 0 146px' : '1 0 82px', boxSizing: 'border-box', borderRadius: 22, padding: 6, position: 'relative',
              display: 'flex', gap: 6, background: dragging === i ? T.bgInput : T.bgCard, ...moved,
            }}>
              {lead && (
                <div style={{ flex: '0.7 1 0', minWidth: 0, paddingTop: 26, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <ChordCard name={lead} shape={after[i].lead ?? []} small lit={playing === `lead-${i}`} note={he ? 'רגע לפני' : 'just before'} onOpen={() => openAt(i)} openLabel={label(c.chord.name)} />
                </div>
              )}
              <div style={{ flex: '1 1 0', minWidth: 0, paddingTop: 26, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <ChordCard name={now} shape={showNew ? after[i].shape : before[i]} lit={playing === `main-${i}`} onOpen={() => openAt(i)} openLabel={label(c.chord.name)}
                  note={showNew && c.swap ? <span dir={he ? 'rtl' : 'ltr'}>{he ? 'במקום ' : 'was '}<bdi dir="ltr">{formatChordName(c.chord.name)}</bdi></span> : null} />
              </div>
              <button onClick={() => { stop(); swappedChords.set(list.filter(x => x.id !== c.id)); }} onPointerDown={e => e.stopPropagation()} className="gc-no-bar"
                aria-label={he ? `הסרת ${formatChordName(c.chord.name)}` : `Remove ${formatChordName(c.chord.name)}`}
                style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, background: 'rgba(255,255,255,0.1)', color: T.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {icon(<path d="M6 6l12 12M18 6 6 18" />, 12)}
              </button>
            </section>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <PlayButton onPlay={play} label={playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
        {changed && (
          <div role="radiogroup" aria-label={he ? 'איזו גרסה' : 'Which version'} style={{ display: 'flex', padding: 3, borderRadius: 25, background: 'rgba(255,255,255,0.08)' }}>
            {sideBtn('before', he ? 'מקור' : 'Original')}
            {sideBtn('after', he ? 'חדש' : 'New')}
          </div>
        )}
        <TextBtn onClick={() => setAdding(a => !a)} pressed={adding}>{adding ? (he ? 'סיום' : 'Done') : (he ? 'הוספת אקורד' : 'Add a chord')}</TextBtn>
      </div>
      {adding && <AddChord onAdd={add} />}

      {here && options && (
        <SwapSheet name={here.chord.name} now={nowOf(here)} options={options} chosen={here.swap ?? null} lead={here.lead ?? null}
          onChord={pickChord} onLead={pickLead} onClose={close}
          onBack={here.swap || here.lead ? () => { patch(here.id, { swap: undefined, lead: undefined }); hearHere(closestShape(here.chord.name, nearShape, tuning.notes), null); } : undefined} />
      )}
    </div>
  );
}

// ── By key ───────────────────────────────────────────────────────────────────

const KEY_LS = 'scaleup_variations_key';

function ByKey() {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning } = useSetup();
  const { hear } = useSequence();
  const [key, setKey] = useState<Key>(() => {
    try { const k = JSON.parse(localStorage.getItem(KEY_LS) ?? 'null'); if (typeof k?.root === 'string') return { root: k.root, minor: !!k.minor }; } catch { /* unreadable */ }
    return { root: 'C', minor: false };
  });
  const [keyOpen, setKeyOpen] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [heard, setHeard] = useState<{ chord?: string; lead?: string }>({});
  const closeKey = useCallback(() => setKeyOpen(false), []);
  const close = useCallback(() => setOpen(null), []);
  const change = (k: Key) => { setKey(k); try { localStorage.setItem(KEY_LS, JSON.stringify(k)); } catch { /* private mode */ } };

  const chords = chordsOfKey(key).map(name => ({ name, shape: closestShape(name, null, tuning.notes) }));
  const here = chords.find(c => c.name === open);
  const options = here && swapsFor(here.name, { key, tuning: tuning.notes });

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        <SoftButton onClick={() => setKeyOpen(true)}><span>{he ? 'סולם' : 'Key'} <KeyName value={key} /></span></SoftButton>
        <span className="su-sub">{he ? 'שבעת האקורדים של הסולם. הקישו על שם כדי לשמוע איך אפשר לגוון אותו.' : 'The seven chords of the key. Tap a name to hear how it can be varied.'}</span>
      </div>
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 6 }}>
        {chords.map(c => (
          <section key={c.name} aria-label={formatChordName(c.name)} style={{ borderRadius: 22, padding: 6, background: T.bgCard, display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
            <ChordCard name={c.name} shape={c.shape} openLabel={he ? `לגוון את ${formatChordName(c.name)}` : `Vary ${formatChordName(c.name)}`}
              onOpen={() => { setHeard({}); setOpen(c.name); hear([{ shape: c.shape, at: 0 }]); }} />
          </section>
        ))}
      </div>
      {keyOpen && <KeySheet title={he ? 'סולם' : 'Key'} value={key} onChange={change} onClose={closeKey} />}
      {here && options && (
        <SwapSheet name={here.name} now={here.name} options={options} chosen={heard.chord ?? null} lead={heard.lead ?? null} onClose={close}
          onChord={s => { setHeard({ chord: s.name }); hear([{ shape: s.shape, at: 0 }]); }}
          onLead={s => { setHeard({ lead: s.name }); hear([{ shape: s.shape, at: 0 }, { shape: closestShape(here.name, s.shape, tuning.notes), at: 700 }]); }} />
      )}
    </div>
  );
}
