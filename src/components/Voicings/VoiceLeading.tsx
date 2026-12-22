import { useEffect, useRef, useState } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { voiceLeadingChords, useChordList } from '../../utils/chordLists';
import type { FretPosition } from '../../types/music';
import { toDisplayChord } from '../../utils/chordName';
import { fretToNote } from '../../utils/musicTheory';
import { familiarShape, withoutBass } from '../../utils/chordVoicings';
import { playChord, playMidi, unlockAudio } from '../../utils/audioPlayback';
import { previewChordName } from '../../utils/previewSound';
import { useDragOrder } from '../../motion/useDragOrder';
import { ExampleChips } from '../ExampleChips';
import { ChordBox, type BoxDot } from '../Fretboard/ChordBox';
import { Chips, PlayButton, TextBtn, icon } from '../ChordBuilder/Stage';
import { chordFormula, dotTexts } from '../ChordBuilder/chordFormula';

// ── Voice leading ────────────────────────────────────────────────────────────
// The player's chords side by side, each with its 1, 3 and 5 (and 7, when a
// chord has one) as notes and on the player's own shape. Turn a number off and
// it leaves every chord, so what remains can be read straight across. Play
// sounds only what is showing; tapping a note lights it wherever it returns.
//
// Left out on purpose: styles, neck areas, harmonic analysis, scores.

interface Tone { num: number; degree: string; note: string; pc: number }

const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KINDS = [
  { id: 'M', en: 'Major', he: 'מז׳ור' }, { id: 'm', en: 'Minor', he: 'מינור' },
  { id: '7', en: '7', he: '7' }, { id: 'maj7', en: 'maj7', he: 'maj7' }, { id: 'm7', en: 'm7', he: 'm7' },
  { id: 'sus4', en: 'sus4', he: 'sus4' }, { id: 'dim', en: 'dim', he: 'dim' },
];

const pretty = (note: string) => note.replace(/#/g, '♯').replace(/(?<=^[A-G])b+/, m => '♭'.repeat(m.length));

function tonesOf(name: string): Tone[] {
  return (chordFormula(withoutBass(name))?.tones ?? []).flatMap(t => {
    const pc = Note.chroma(t.note);
    const num = parseInt(t.degree.replace(/\D/g, ''), 10);
    return pc == null || !num ? [] : [{ num, degree: t.degree, note: pretty(t.note), pc }];
  });
}

const colorOf = (num: number) => (num === 1 ? T.primary : num === 3 || num === 5 ? T.secondary : T.coral);

export function VoiceLeading() {
  const { lang } = useLang();
  const he = lang === 'he';
  const progression = useChordList(voiceLeadingChords);
  const { bpm, capo, tuning } = useSetup();
  const setNames = (names: string[]) => voiceLeadingChords.setNames(names, tuning.notes);

  const [off, setOff] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);   // a tapped note, by pitch class
  const [adding, setAdding] = useState(false);
  const [root, setRoot] = useState('C');
  const [kind, setKind] = useState('M');
  const nameFor = (r: string, k: string) => r + (k === 'M' ? '' : k);

  const chords = progression.map(c => {
    const tones = tonesOf(c.chord.name);
    const shape = c.fretPositions.length ? c.fretPositions : familiarShape(c.chord.name, tuning.notes);
    return { id: c.id, name: c.chord.name, tones, shape };
  });

  // 1, 3 and 5 are always offered; other numbers only when a chord has them.
  const numbers = [...new Set([1, 3, 5, ...chords.flatMap(c => c.tones.map(t => t.num))])].sort((a, b) => a - b);
  const shown = numbers.filter(n => !off.includes(n));
  const toggle = (n: number) => {
    stop();
    const next = off.includes(n) ? off.filter(x => x !== n) : [...off, n];
    setOff(numbers.every(x => next.includes(x)) ? [] : next);   // the last one off brings them all back
  };
  const toneAt = (tones: Tone[], p: FretPosition) => {
    const pc = Note.chroma(fretToNote(p.string, p.fret, tuning.notes));
    return tones.find(t => t.pc === pc);
  };

  // ── Playing what is showing ──────────────────────────────────────────────
  const [playing, setPlaying] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const row = useRef<HTMLDivElement>(null);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setPlaying(null); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** One number on its own is a tune: each note in the octave nearest the last. */
  const line = (num: number) => {
    let last = 60;
    return chords.map(c => {
      const tone = c.tones.find(t => t.num === num);
      if (!tone) return null;
      const up = ((tone.pc - last) % 12 + 12) % 12;
      last += up > 6 ? up - 12 : up;
      if (last < 52) last += 12; else if (last > 76) last -= 12;
      return last + capo;
    });
  };
  const sound = (i: number) => {
    const c = chords[i];
    const heard = c.shape.filter(p => { const t = toneAt(c.tones, p); return !t || shown.includes(t.num); });
    playChord(heard, tuning.openFreqs, capo);
  };
  const play = () => {
    if (playing != null) { stop(); return; }
    const gap = (60 / bpm) * 2000;
    const tune = shown.length === 1 ? line(shown[0]) : null;
    unlockAudio().then(() => {
      chords.forEach((_, i) => timers.current.push(setTimeout(() => {
        setPlaying(i);
        row.current?.children[i]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        if (!tune) sound(i);
        else if (tune[i] != null) playMidi(tune[i]!, 1.2);
      }, i * gap)));
      timers.current.push(setTimeout(() => setPlaying(null), chords.length * gap));
    });
  };
  const tap = (t: Tone) => {
    stop();
    setLit(lit === t.pc ? null : t.pc);
    playMidi(57 + ((t.pc - 57) % 12 + 12) % 12 + capo);
  };

  // ── Changing the chords ──────────────────────────────────────────────────
  const names = chords.map(c => c.name);
  const add = () => { stop(); setNames([...names, nameFor(root, kind)]); };
  const remove = (id: string) => { stop(); setLit(null); voiceLeadingChords.set(progression.filter(c => c.id !== id)); };
  const { card, dragging } = useDragOrder(row, chords.length, (from, to) => {
    stop();
    const next = [...progression];
    next.splice(to, 0, ...next.splice(from, 1));
    voiceLeadingChords.set(next);
  });

  const picker = (
    <div className="su-in" style={{ borderRadius: 26, background: T.bgCard, padding: 18, display: 'flex', flexDirection: 'column', gap: 16, width: '100%', boxSizing: 'border-box' }}>
      <Chips label={he ? 'אקורד' : 'Chord'} cols={6} value={root} onChange={r => { setRoot(r); previewChordName(nameFor(r, kind)); }}
        items={ROOTS.map(r => ({ id: r, label: pretty(r) }))} />
      <Chips label={he ? 'סוג' : 'Type'} value={kind} onChange={k => { setKind(k); previewChordName(nameFor(root, k)); }}
        items={KINDS.map(k => ({ id: k.id, label: k[lang] }))} />
      <button onClick={add} className="su-primary gc-no-bar" style={{ height: 48 }}>
        {/* one span: a flex button drops the space between separate pieces */}
        <span>{he ? 'הוספת ' : 'Add '}<bdi dir="ltr" className="gc-notation">{pretty(root) + (kind === 'M' ? '' : kind)}</bdi></span>
      </button>
    </div>
  );

  if (!chords.length) {
    return (
      <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 640, margin: '0 auto' }}>
        <span className="su-sub">{he ? 'הוסיפו את האקורדים שלכם, או התחילו ממהלך מוכר.' : 'Add your chords, or start from a familiar progression.'}</span>
        {picker}
        <ExampleChips onPick={setNames} title={he ? 'מהלכים מוכרים' : 'Familiar progressions'} />
      </div>
    );
  }

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: Math.max(560, Math.min(1000, chords.length * 170)), margin: '0 auto' }}>
      {/* The numbers: tap one to take it off every chord, tap again to bring it back */}
      <div role="group" aria-label={he ? 'אילו מספרים להציג' : 'Which numbers to show'} dir="ltr" style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
        {numbers.map(n => {
          const on = shown.includes(n);
          return (
            <button key={n} onClick={() => toggle(n)} aria-pressed={on} className="gc-no-bar"
              style={{
                width: numbers.length > 5 ? 48 : 56, height: 48, borderRadius: 24, fontSize: 19, fontWeight: 700,
                background: on ? (n === 1 ? T.primary : T.text) : 'rgba(255,255,255,0.08)',
                color: on ? (n === 1 ? T.onPrimary : '#000') : T.textMuted,
              }}>{n}</button>
          );
        })}
      </div>

      {/* The chords, side by side */}
      <div ref={row} dir="ltr" className="gc-no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {chords.map((c, i) => {
          const texts = dotTexts(c.shape, c.name, tuning.notes);
          const dots: BoxDot[] = c.shape.map((p, j) => {
            const t = toneAt(c.tones, p);
            const hidden = !!t && !shown.includes(t.num);
            return { ...p, ...texts[j], color: colorOf(t?.num ?? 0), faded: hidden || (lit != null && t?.pc !== lit) };
          });
          const { style: moved, ...handlers } = card(i);
          return (
            <section key={c.id} aria-label={toDisplayChord(c.name)} {...handlers} style={{
              flex: '1 0 76px', minWidth: 76, boxSizing: 'border-box', borderRadius: 22, padding: 6, display: 'flex', flexDirection: 'column', gap: 6,
              background: dragging === i ? T.bgInput : playing === i ? 'rgba(255,255,255,0.16)' : T.bgCard, transition: 'background 200ms ease', ...moved,
            }}>
              <div style={{ position: 'relative', paddingTop: 18 }}>
                <button onClick={() => { stop(); sound(i); }} className="gc-no-bar gc-notation" aria-label={he ? `השמעת ${toDisplayChord(c.name)}` : `Play ${toDisplayChord(c.name)}`}
                  style={{ width: '100%', height: 46, fontSize: c.name.length > 4 ? 16 : 21, fontWeight: 700, letterSpacing: '-0.02em', color: T.text }}>
                  {toDisplayChord(c.name)}
                </button>
                <button onClick={() => remove(c.id)} onPointerDown={e => e.stopPropagation()} aria-label={he ? `הסרת ${toDisplayChord(c.name)}` : `Remove ${toDisplayChord(c.name)}`} className="gc-no-bar"
                  style={{ position: 'absolute', top: 0, right: 0, width: 28, height: 28, borderRadius: 14, background: 'rgba(255,255,255,0.1)', color: T.textMuted, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {icon(<path d="M6 6l12 12M18 6 6 18" />, 12)}
                </button>
              </div>
              {[...shown].reverse().map(n => {
                const t = c.tones.find(x => x.num === n);
                if (!t) return <span key={n} aria-hidden style={{ height: 50 }} />;
                const on = lit === t.pc;
                return (
                  <button key={n} onClick={() => tap(t)} aria-pressed={on} aria-label={`${t.note}, ${t.degree}`} className="gc-no-bar"
                    style={{
                      height: 50, borderRadius: 16, display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 5, lineHeight: '50px',
                      background: on ? T.text : n === 1 ? T.primaryBg : 'rgba(255,255,255,0.08)', color: on ? '#000' : T.text,
                      opacity: lit != null && !on ? 0.35 : 1, transition: 'opacity 200ms ease, background 200ms ease',
                    }}>
                    <span style={{ fontSize: 21, fontWeight: 700 }}>{t.note}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.6 }}>{t.degree}</span>
                  </button>
                );
              })}
              <div style={{ padding: '6px 0 2px', width: '100%', maxWidth: 150, alignSelf: 'center' }}>
                <ChordBox dots={dots} label={he ? `הצורה של ${toDisplayChord(c.name)}` : `${toDisplayChord(c.name)} shape`} />
              </div>
            </section>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <PlayButton onPlay={play} label={playing != null ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
        <TextBtn onClick={() => setAdding(a => !a)} pressed={adding}>{adding ? (he ? 'סיום' : 'Done') : (he ? 'הוספת אקורד' : 'Add a chord')}</TextBtn>
      </div>
      {adding && picker}
    </div>
  );
}
