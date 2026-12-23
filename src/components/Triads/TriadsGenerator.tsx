import { useEffect, useMemo, useRef, useState } from 'react';
import { Chord, Note } from '@tonaljs/tonal';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { previewVoicing } from '../../utils/previewSound';
import { prettyNote } from '../../utils/dotLabels';
import { nameTriad, triadShapes, type TriadType } from '../../utils/triads';
import { getPick } from '../../services/pick';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import { Chips, ChordStage, PlayButton } from '../ChordBuilder/Stage';
import { TopActions, TopButton } from '../Voicings/ChordActions';
import { Neck, type NeckDot, type NeckShape } from '../Fretboard/Neck';
import { Sheet } from '../Workspace/Sheet';
import { T } from '../../theme';

// ── Triads ───────────────────────────────────────────────────────────────────
// Tap the name to pick a chord, and pick three strings: every way to play it there, on one neck. Each
// shape has its own outline; tapping one lights it, sounds it and opens a small
// window with its frets and inversion. Play goes through them from the nut up.
//
// And the other way round: mark three notes on the empty neck, and the title says
// which chord they are. As in Intervals, nothing sounds then until Play.
//
// Left out on purpose: filters, sorting, a colour legend.

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TYPES: { id: TriadType; en: string; suffix: string; degrees: string[] }[] = [
  { id: 'major', en: 'Major',      suffix: '',    degrees: ['1', '3', '5'] },
  { id: 'minor', en: 'Minor',      suffix: 'm',   degrees: ['1', '♭3', '5'] },
  { id: 'dim',   en: 'Diminished', suffix: 'dim', degrees: ['1', '♭3', '♭5'] },
  { id: 'aug',   en: 'Augmented',  suffix: 'aug', degrees: ['1', '3', '♯5'] },
];
const SETS = [
  { id: 'gbe', label: 'G · B · E', strings: [3, 4, 5] },
  { id: 'dgb', label: 'D · G · B', strings: [2, 3, 4] },
  { id: 'adg', label: 'A · D · G', strings: [1, 2, 3] },
  { id: 'ead', label: 'E · A · D', strings: [0, 1, 2] },
];
// By the note at the bottom of the shape: the root, the 3rd or the 5th.
const SUS = { sus4: ['1', '4', '5'], sus2: ['1', '2', '5'] };
const INVERSIONS = [
  { en: 'Root position', he: 'מצב יסוד', lowEn: 'the root', lowHe: 'השורש' },
  { en: 'First inversion', he: 'היפוך ראשון', lowEn: 'the 3rd', lowHe: 'השלישית' },
  { en: 'Second inversion', he: 'היפוך שני', lowEn: 'the 5th', lowHe: 'החמישית' },
];
const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'E'];
const PHONE_NECK = 860;   // the neck's width on a phone, where it scrolls sideways

const middle = (s: { fret: number }[]) => s.reduce((sum, n) => sum + n.fret, 0) / s.length;

export function TriadsGenerator({ desktop }: { desktop?: boolean } = {}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const [root, setRoot] = useState(() => getPick().triad?.root ?? 'C');
  const [typeId, setTypeId] = useState<TriadType>(() => getPick().triad?.type ?? 'major');
  const { bass, neck } = useSetup();
  const openFreqs = (bass ? BASS_TUNINGS : TUNINGS)[0].openFreqs;
  const sets = SETS.filter(s => s.strings[2] < neck.length);   // a bass has the four lower strings
  const [pickedSet, setSetId] = useState('gbe');
  const setId = (sets.find(s => s.id === pickedSet) ?? sets[0]).id;
  const [pickedShape, setChosen] = useState(0);
  const [info, setInfo] = useState(false);   // the chosen shape's window
  const [choosing, setChoosing] = useState(false);
  // The notes being marked on the neck; null while the chord's own shapes are shown.
  const [marked, setMarked] = useState<{ string: number; fret: number }[] | null>(null);
  if (marked?.some(p => p.string >= neck.length)) setMarked([]);   // from guitar to bass

  const type = TYPES.find(t => t.id === typeId)!;
  const strings = SETS.find(s => s.id === setId)!.strings;
  const name = root + type.suffix;
  const notes = Chord.get(name).notes.map(prettyNote);
  const shapes = useMemo(() => triadShapes(Note.chroma(root) ?? 0, typeId, strings, neck), [root, typeId, strings, neck]);
  const chosen = Math.min(pickedShape, shapes.length - 1);

  // ── Playing ──────────────────────────────────────────────────────────────
  const [playing, setPlaying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setPlaying(false); };
  const play = () => {
    if (playing) { stop(); return; }
    unlockAudio().then(() => {
      setPlaying(true);
      shapes.forEach((s, i) => timers.current.push(setTimeout(() => { setChosen(i); playChord(s, openFreqs); }, i * 1000)));
      timers.current.push(setTimeout(() => setPlaying(false), shapes.length * 1000));
    });
  };
  const choose = (i: number) => { stop(); setChosen(i); previewVoicing(shapes[i], openFreqs); setInfo(true); };

  /** Another chord or other strings: the hand stays where it is on the neck. */
  const change = (r: string, t: TriadType, set: string, sound = true) => {
    stop();
    const next = triadShapes(Note.chroma(r) ?? 0, t, SETS.find(s => s.id === set)!.strings, neck);
    const here = middle(marked?.length ? marked : shapes[chosen]);
    const i = next.reduce((best, s, k) => (Math.abs(middle(s) - here) < Math.abs(middle(next[best]) - here) ? k : best), 0);
    setRoot(r); setTypeId(t); setSetId(set); setChosen(i); setMarked(null);
    if (sound) previewVoicing(next[i], openFreqs);
  };

  // ── Marking notes ────────────────────────────────────────────────────────
  const midiAt = (p: { string: number; fret: number }) => neck[p.string] + p.fret;
  const left = marked ? 3 - new Set(marked.map(p => midiAt(p) % 12)).size : 0;
  const found = marked && left === 0 ? nameTriad(marked.map(midiAt)) : null;
  const foundSuffix = found && (TYPES.find(t => t.id === found.type)?.suffix ?? found.type);
  const foundName = found && ROOTS[found.root] + foundSuffix;
  const foundNotes = foundName ? Chord.get(foundName).notes.map(prettyNote) : [];
  const foundDegrees = found && (found.type === 'sus4' || found.type === 'sus2' ? SUS[found.type] : TYPES.find(t => t.id === found.type)!.degrees);
  const lowest = found && marked ? found.tones.indexOf(Math.min(...marked.map(midiAt)) % 12) : 0;
  /** One note on a string; once there are three, the next tap starts over. */
  const mark = (p: { string: number; fret: number }) => {
    stop();
    setMarked(m => (!m || left === 0 ? [p] : [...m.filter(x => x.string !== p.string), p]));
  };
  /** Every shape of the triad that was found, on the strings it was marked on (or
   *  the three nearest to them). False when what is marked is not one of the four kinds. */
  const showFound = () => {
    if (!found || !marked || found.type === 'sus4' || found.type === 'sus2') return false;
    const shared = (s: typeof SETS[number]) => s.strings.filter(x => marked.some(p => p.string === x)).length;
    change(ROOTS[found.root], found.type, sets.reduce((best, s) => (shared(s) > shared(best) ? s : best)).id, false);
    return true;
  };
  const showAll = () => { if (!showFound()) setMarked(null); };

  // On a phone the neck is wider than the screen: bring the chosen shape to the middle.
  const scroller = useRef<HTMLDivElement>(null);
  const at = middle(shapes[chosen]);
  // Its ends fade while there is more neck past them, so nothing looks cut off.
  const [more, setMore] = useState({ left: false, right: true });
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const next = { left: el.scrollLeft > 4, right: el.scrollLeft < el.scrollWidth - el.clientWidth - 4 };
    setMore(m => (m.left === next.left && m.right === next.right ? m : next));
  };
  const fade = `linear-gradient(to right, ${more.left ? 'transparent' : '#000'}, #000 44px, #000 calc(100% - 44px), ${more.right ? 'transparent' : '#000'})`;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: (at / 15.6) * PHONE_NECK - el.clientWidth / 2 + 30, behavior: 'smooth' });
  }, [at, desktop]);

  const shape = shapes[chosen];
  const inversion = INVERSIONS[shape[0].tone];
  const low = notes[shape[0].tone];

  // ── The neck ─────────────────────────────────────────────────────────────
  const key = `${name}-${setId}`;
  const dots: NeckDot[] = marked ? marked.map(p => {
    const tone = found ? found.tones.indexOf(midiAt(p) % 12) : -1;
    return {
      ...p, id: `mark-${p.string}`, kind: tone === 0 ? 'root' : 'tone',
      ...(tone >= 0 && { label: foundDegrees![tone], note: foundNotes[tone] }),
      ...(left > 0 && { onTap: () => setMarked(marked.filter(x => x !== p)) }),   // a slip of the finger
    };
  }) : shapes.flatMap((s, i) => s.map(n => ({
    string: n.string, fret: n.fret, id: `${key}-${i}-${n.tone}`,
    label: type.degrees[n.tone], note: notes[n.tone], kind: n.tone === 0 ? 'root' as const : 'tone' as const,
    onChoose: i === chosen ? undefined : () => choose(i),
  })));
  const outlines: NeckShape[] = marked ? [] : shapes.map((s, i) => ({
    id: `${key}-${i}`, cells: s, chosen: i === chosen, onChoose: () => choose(i),
    label: he ? `צורה ${i + 1} מתוך ${shapes.length}, שריגים ${s.map(n => n.fret).join(' ')}` : `Shape ${i + 1} of ${shapes.length}, frets ${s.map(n => n.fret).join(' ')}`,
  }));

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: desktop ? 30 : 20, width: '100%', maxWidth: 940, margin: '0 auto' }}>
      <ChordStage desktop={desktop} name={marked ? foundName ?? '?' : name} empty="" line={marked ? (
        <span aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {found ? (<>
            <bdi dir="ltr" className="gc-notation">{foundNotes.join(' · ')}</bdi>
            {!(found.type in SUS) && <><span aria-hidden style={{ width: 1, height: 14, background: 'rgba(255,255,255,0.28)' }} />{INVERSIONS[lowest][lang]}</>}
          </>) : left === 3 ? (he ? 'סמנו שלושה תווים על הצוואר' : 'Mark three notes on the neck')
            : left === 2 ? (he ? 'עוד שני תווים' : 'Two more notes')
            : left === 1 ? (he ? 'עוד תו אחד' : 'One more note')
            : (he ? 'שלושת התווים האלה הם לא טריאדה' : 'These three notes are not a triad')}
        </span>
      ) : <span dir="ltr" className="gc-notation">{notes.join(' · ')}</span>}
        choose={{ label: he ? 'בחירת אקורד' : 'Choose a chord', onClick: () => { stop(); showFound(); setChoosing(true); } }} />

      {/* The strings stay out: going between them is what the tool is for. */}
      <div style={{ width: '100%', maxWidth: 520, margin: '0 auto' }}>
        <Chips label={he ? 'שלושה מיתרים' : 'Three strings'} cols={sets.length} value={marked ? null : setId} onChange={s => change(root, typeId, s)}
          items={sets.map(s => ({ id: s.id, label: s.label }))} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
        <div ref={scroller} onScroll={onScroll} dir="ltr" className="gc-no-scrollbar"
          style={desktop ? undefined : { overflowX: 'auto', scrollbarWidth: 'none', margin: '0 -16px', padding: '8px 16px 0', maskImage: fade, WebkitMaskImage: fade }}>
          <div style={{ width: desktop ? '100%' : PHONE_NECK }}>
            <Neck openMidi={neck} dots={dots} shapes={outlines} inUse={marked ? neck.map((_, s) => s) : strings} onPlace={mark} silent={!!marked}
              label={marked ? undefined : he ? `הצורות של ${name} על הצוואר` : `${name} shapes on the neck`} />
          </div>
        </div>
        {!desktop && <span style={{ fontSize: 13, color: T.textMuted, textAlign: 'center' }}>{marked ? (he ? 'גררו את הצוואר הצידה · הקישו על תו' : 'Drag the neck sideways · Tap a note') : (he ? 'גררו את הצוואר הצידה · הקישו על צורה' : 'Drag the neck sideways · Tap a shape')}</span>}
      </div>

      <TopActions>
        <PlayButton onPlay={marked ? () => unlockAudio().then(() => playChord(marked, openFreqs)) : play} disabled={!!marked && left > 0}
          label={playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
        <TopButton minWidth={174} onClick={() => { stop(); if (marked) showAll(); else setMarked([]); }}>
          {marked ? (he ? 'כל הצורות' : 'All shapes') : (he ? 'סימון על הצוואר' : 'Mark notes')}
        </TopButton>
      </TopActions>

      {/* Opened from a triad that was marked, it already stands on that triad, and
          closing it leaves all of its shapes on those strings. */}
      {choosing && (
        <Sheet onClose={() => setChoosing(false)} maxWidth={480} title={he ? 'בחירת אקורד' : 'Choose a chord'}>
          {/* The note first; every choice is heard, and none closes the window. */}
          <Chips label={he ? 'תו השורש' : 'Root note'} cols={6} value={found ? ROOTS[found.root] : marked ? null : root} onChange={r => change(r, typeId, setId)}
            items={ROOTS.map(r => ({ id: r, label: prettyNote(r) }))} />
          <Chips label={he ? 'סוג' : 'Quality'} value={marked ? null : typeId} onChange={t => change(found ? ROOTS[found.root] : root, t, setId)}
            items={TYPES.map(t => ({ id: t.id, label: t.en }))} />
        </Sheet>
      )}

      {info && (
        <Sheet onClose={() => setInfo(false)} maxWidth={360} kicker={<bdi dir="ltr" className="gc-notation">{prettyNote(root) + type.suffix}</bdi>} title={inversion[lang]}>
          <span style={{ fontSize: 15, lineHeight: 1.5, color: T.textMuted }}>
            {he ? <>התו הנמוך הוא <bdi dir="ltr">{low}</bdi>, {inversion.lowHe} של האקורד.</> : <>The lowest note is {low}, {inversion.lowEn} of the chord.</>}
          </span>
          <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {shape.map(n => (
              <div key={n.string} dir={he ? 'rtl' : 'ltr'} style={{ borderRadius: 20, background: n.tone === 0 ? T.primaryBg : 'rgba(255,255,255,0.08)', padding: '12px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <span dir="ltr" style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{notes[n.tone]}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{type.degrees[n.tone]}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{n.fret === 0 ? (he ? 'מיתר פתוח' : 'Open') : `${he ? 'שריג' : 'Fret'} ${n.fret}`}</span>
                <span style={{ fontSize: 13, color: T.textMuted }}>{he ? 'מיתר' : 'String'} <bdi dir="ltr">{STRING_NAMES[n.string]}</bdi></span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <PlayButton onPlay={() => unlockAudio().then(() => playChord(shape, openFreqs))} label={he ? 'נגנו' : 'Play'} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
