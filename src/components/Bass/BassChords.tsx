import { useRef, useState } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { toDisplayChord } from '../../utils/chordName';
import { AREAS, midiAt, type AreaId, type BassNote } from '../../utils/bassLine';
import type { Tone } from '../../utils/chordTones';
import { CHROMATIC } from '../../utils/musicTheory';
import { useDragOrder } from '../../motion/useDragOrder';
import { Neck, type NeckDot } from '../Fretboard/Neck';
import { PlayButton, Segment, TextBtn, icon } from '../ChordBuilder/Stage';
import { AddChord } from '../Voicings/AddChord';
import { areaItems } from './areas';
import type { Playhead } from './TheBass';

// ── The Bass › Chords ────────────────────────────────────────────────────────
// One chord on one hand's width of the neck: the 1 in the app's blue, the rest
// white. A hollow ring shows where the next chord begins; tap it to go there.

interface Props {
  chords: { name: string; tones: Tone[] }[];
  open: readonly number[];
  area: AreaId;
  onArea: (a: AreaId) => void;
  playing: boolean;
  head: Playhead | null;
  onPlay: () => void;
  cur: number;
  onCur: (i: number) => void;
  line: BassNote[][];
  editing: boolean;
  onEditing: (e: boolean) => void;
  full: boolean;
  onAdd: (name: string) => void;
  onRemove: (i: number) => void;
  onMove: (from: number, to: number) => void;
}

export function BassChords({ chords, open, area, onArea, playing, head, onPlay, cur, onCur, line, editing, onEditing, full, onAdd, onRemove, onMove }: Props) {
  const { lang } = useLang();
  const he = lang === 'he';
  const [off, setOff] = useState<number[]>([]);
  const row = useRef<HTMLDivElement>(null);
  const { card, dragging } = useDragOrder(row, chords.length, onMove);

  const { from, to } = AREAS[area];
  const { tones } = chords[cur];
  const after = chords.length > 1 ? (cur + 1) % chords.length : null;
  const numbers = [...new Set(tones.map(t => t.num))].sort((a, b) => a - b);
  const shown = numbers.filter(n => !off.includes(n));
  const lit = shown.length ? shown : numbers;   // never an empty neck

  const spots = open.flatMap((_, string) => Array.from({ length: to - from + 1 }, (_, i) => ({ string, fret: from + i })));
  const pcAt = (p: { string: number; fret: number }) => midiAt(p, open) % 12;
  const dots: NeckDot[] = spots.flatMap(p => {
    const t = tones.find(x => x.pc === pcAt(p));
    return t && lit.includes(t.num) ? [{ ...p, label: t.degree, note: t.note, kind: t.num === 1 ? 'root' as const : 'tone' as const }] : [];
  });
  // While it plays, a note of the line that is not on the map shows for as long as it rings.
  const now = head && line[head.bar]?.[head.k];
  if (now && !dots.some(d => d.string === now.string && d.fret === now.fret)) {
    const t = tones.find(x => x.pc === pcAt(now));
    dots.push({ string: now.string, fret: now.fret, label: t?.degree ?? CHROMATIC[pcAt(now)], note: t?.note, kind: 'ghost' });
  }

  // The next chord's 1, at the spot nearest to this chord's own.
  const next = (() => {
    if (after == null || playing) return undefined;
    const rootOf = (i: number) => spots.filter(p => pcAt(p) === chords[i].tones.find(t => t.num === 1)?.pc);
    const here = rootOf(cur)[0], there = rootOf(after);
    if (!here || !there.length) return undefined;
    const spot = there.reduce((a, b) => (Math.abs(midiAt(b, open) - midiAt(here, open)) < Math.abs(midiAt(a, open) - midiAt(here, open)) ? b : a));
    return { ...spot, label: toDisplayChord(chords[after].name), onPress: () => onCur(after) };
  })();

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, width: '100%', maxWidth: 760, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div ref={row} dir="ltr" role="group" aria-label={he ? 'האקורדים' : 'The chords'} style={{ display: 'flex', gap: 8 }}>
          {chords.map((c, i) => {
            const on = i === cur, name = toDisplayChord(c.name);
            const { style: moved, ...handlers } = card(i);
            return (
              <div key={`${i}-${c.name}`} {...handlers} style={{ position: 'relative', width: 74, flex: 'none', ...moved }}>
                <button onClick={() => onCur(i)} aria-pressed={on} className="gc-no-bar gc-notation"
                  style={{
                    width: '100%', height: 48, borderRadius: 24, fontSize: name.length > 5 ? 14 : 18, fontWeight: 700, letterSpacing: '-0.02em',
                    background: on ? T.text : dragging === i ? T.bgInput : 'rgba(255,255,255,0.08)', color: on ? '#000' : i === after ? T.tintLabel : T.text,
                    boxShadow: i === after && !on ? `inset 0 0 0 1.5px ${T.tintLabel}` : undefined,
                  }}>{name}</button>
                {editing && (
                  <button onClick={() => onRemove(i)} onPointerDown={e => e.stopPropagation()} className="gc-no-bar" aria-label={he ? `הסרת ${name}` : `Remove ${name}`}
                    style={{ position: 'absolute', top: -10, right: -6, width: 28, height: 28, borderRadius: 14, background: T.bgInput, color: T.text, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {icon(<path d="M6 6l12 12M18 6 6 18" />, 12)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <TextBtn onClick={() => onEditing(!editing)} pressed={editing}>
          {editing ? (he ? 'סיום' : 'Done') : full ? (he ? 'שינוי אקורדים' : 'Change chords') : (he ? 'הוספת אקורד' : 'Add a chord')}
        </TextBtn>
      </div>

      {editing ? (full
        ? <span className="su-sub" style={{ textAlign: 'center' }}>{he ? 'יש כבר 4 אקורדים. הסירו אחד כדי להוסיף אחר, או גררו כדי לשנות את הסדר.' : 'That makes 4 chords. Remove one to add another, or drag to reorder.'}</span>
        : <AddChord onAdd={onAdd} more />)
        : (<>
        <div dir="ltr"><Neck dots={dots} from={from === 0 ? 0 : from - 1} to={to} openMidi={open} next={next} /></div>
        <div role="group" aria-label={he ? 'אילו מספרים להציג' : 'Which numbers to show'} dir="ltr" style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
          {numbers.map(n => {
            const on = lit.includes(n);
            return (
              <button key={n} aria-pressed={on} className="gc-no-bar"
                onClick={() => { const rest = on ? lit.filter(x => x !== n) : [...lit, n]; setOff(rest.length ? numbers.filter(x => !rest.includes(x)) : []); }}
                style={{ width: 52, height: 44, borderRadius: 22, fontSize: 18, fontWeight: 700,
                  background: on ? (n === 1 ? T.primary : T.text) : 'rgba(255,255,255,0.08)', color: on ? (n === 1 ? T.onPrimary : '#000') : T.textMuted }}>{n}</button>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <PlayButton onPlay={onPlay} label={playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
          <Segment label={he ? 'אזור בצוואר' : 'Part of the neck'} items={areaItems(he)} value={area} onChange={onArea} />
        </div>
      </>)}
    </div>
  );
}
