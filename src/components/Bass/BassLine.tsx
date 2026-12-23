import { useState } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { toDisplayChord } from '../../utils/chordName';
import { midiAt, swapsFor, type AreaId, type BassNote, type Feel, type Spot } from '../../utils/bassLine';
import type { Tone } from '../../utils/chordTones';
import { CHROMATIC } from '../../utils/musicTheory';
import { prettyNote } from '../../utils/dotLabels';
import { playBass } from '../../utils/audioPlayback';
import { PlayButton, Segment, SoftButton, icon } from '../ChordBuilder/Stage';
import { areaItems, feelItems } from './areas';
import type { Playhead } from './TheBass';

// ── The Bass › Line ──────────────────────────────────────────────────────────
// The whole line as a four-string tab, a bar per chord. Tap a note to hear it
// and see what could stand there instead; tap a chord's name to see that chord
// on the neck.

interface Props {
  chords: { name: string; tones: Tone[] }[];
  open: readonly number[];
  /** The strings' names, low to high. */
  strings: string[];
  bars: BassNote[][];
  area: AreaId;
  onArea: (a: AreaId) => void;
  feel: Feel;
  onFeel: (f: Feel) => void;
  playing: boolean;
  head: Playhead | null;
  onPlay: () => void;
  onAnother: () => void;
  /** Back to the line before this one, when there is one. */
  onBack?: () => void;
  onSwap: (bar: number, k: number, spot: Spot) => void;
  onChord: (i: number) => void;
}

const W = 356, EDGE = 22, LEFT = 42, STEP = 18.6, GAP = 21, TOP = 16;
const x = (at: number) => LEFT + at * STEP;
const y = (string: number) => TOP + (3 - string) * GAP;

export function BassLine({ chords, open, strings, bars, area, onArea, feel, onFeel, playing, head, onPlay, onAnother, onBack, onSwap, onChord }: Props) {
  const { lang } = useLang();
  const he = lang === 'he';
  const [sel, setSel] = useState<Playhead | null>(null);
  const picked = !playing && sel ? bars[sel.bar]?.[sel.k] : null;
  const nameAt = (i: number, s: Spot) => {
    const pc = midiAt(s, open) % 12, t = chords[i].tones.find(q => q.pc === pc);
    return { note: t?.note ?? prettyNote(CHROMATIC[pc]), degree: t?.degree };
  };

  const bar = (notes: BassNote[], i: number) => (
    <section key={i} aria-label={toDisplayChord(chords[i].name)} style={{ minWidth: 0 }}>
      <button onClick={() => onChord(i)} className="gc-no-bar gc-notation" aria-label={he ? `${toDisplayChord(chords[i].name)} על הצוואר` : `${toDisplayChord(chords[i].name)} on the neck`}
        style={{ height: 40, padding: '0 14px', borderRadius: 20, fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em', color: T.text, background: head?.bar === i ? 'rgba(255,255,255,0.16)' : 'transparent', transition: 'background 200ms ease' }}>
        {toDisplayChord(chords[i].name)}
      </button>
      <svg viewBox={`0 0 ${W} ${TOP + GAP * 3 + 16}`} role="group" aria-label={he ? 'טאב' : 'Tab'} style={{ width: '100%', display: 'block' }}>
        {[0, 1, 2, 3].map(s => <line key={s} x1={EDGE} x2={W - 4} y1={y(s)} y2={y(s)} stroke="var(--gc-fretboard-str)" strokeWidth={1.7 - s * 0.25} />)}
        {strings.map((name, s) => <text key={s} x={9} y={y(s) + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={T.textMuted}>{prettyNote(name)}</text>)}
        {[EDGE, W - 4].map(v => <line key={v} x1={v} x2={v} y1={y(3)} y2={y(0)} stroke="var(--gc-fretboard-str)" strokeWidth={1.5} />)}
        {notes.map((n, k) => {
          const on = head?.bar === i && head.k === k, chosen = picked === n;
          const root = nameAt(i, n).degree === '1';
          const press = () => { if (playing) onPlay(); setSel(chosen ? null : { bar: i, k }); playBass(midiAt(n, open)); };
          return (
            <g key={k} role="button" tabIndex={0} aria-pressed={chosen} style={{ cursor: 'pointer' }}
              aria-label={`${nameAt(i, n).note}, ${he ? `סריג ${n.fret}` : `fret ${n.fret}`}`}
              onClick={press} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } }}>
              <rect x={x(n.at) - 15} y={y(n.string) - 15} width={30} height={30} fill="transparent" />
              <circle cx={x(n.at)} cy={y(n.string)} r={10} fill={on ? T.primary : chosen ? T.text : T.bgDeep} />
              <text x={x(n.at)} y={y(n.string) + (n.fret > 9 ? 4.4 : 5)} textAnchor="middle" fontSize={n.fret > 9 ? 12.5 : 15} fontWeight={700} fontFamily="var(--gc-mono)"
                fill={on ? T.onPrimary : chosen ? '#000' : root ? T.tintLabel : T.text}>{n.fret}</text>
              {n.joint && <text x={k > 0 ? (x(notes[k - 1].at) + x(n.at)) / 2 : x(0) - 13} y={y(n.string) - (k === 0 ? 6 : n.at - notes[k - 1].at === 1 && Math.max(n.fret, notes[k - 1].fret) > 9 ? 11 : 5)} textAnchor="middle" fontSize={12} fontWeight={600} fill={T.textMuted}>{n.joint}</text>}
            </g>
          );
        })}
      </svg>
    </section>
  );

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 24, width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Segment label={he ? 'אופי הליין' : 'Character'} items={feelItems(he)} value={feel} onChange={onFeel} />
        <Segment label={he ? 'אזור בצוואר' : 'Part of the neck'} items={areaItems(he)} value={area} onChange={onArea} />
      </div>

      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${bars.length > 8 ? 290 : 380}px), 1fr))`, gap: '18px 0' }}>{bars.map(bar)}</div>

      {/* What could stand here instead; the room is kept so nothing jumps */}
      <div style={{ minHeight: 48, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {picked && sel ? (<>
          <span style={{ fontSize: 14, fontWeight: 600, color: T.textMuted }}>{he ? 'במקום ' : 'Instead of '}<bdi dir="ltr">{nameAt(sel.bar, picked).note}</bdi>:</span>
          <div dir="ltr" style={{ display: 'flex', gap: 6 }}>
            {swapsFor(bars, sel.bar, sel.k, chords.map(c => c.tones), area, open).map(s => {
              const { note, degree } = nameAt(sel.bar, s);
              return (
                <button key={s.midi} onClick={() => { onSwap(sel.bar, sel.k, s); playBass(s.midi); }} className="gc-no-bar gc-notation"
                  aria-label={`${note}, ${he ? `סריג ${s.fret}` : `fret ${s.fret}`}`}
                  style={{ height: 44, minWidth: 48, padding: '0 10px', borderRadius: 22, background: 'rgba(255,255,255,0.08)', color: T.text, display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 4, lineHeight: '44px' }}>
                  <span style={{ fontSize: 17, fontWeight: 700 }}>{note}</span>
                  {degree && <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.6 }}>{degree}</span>}
                </button>
              );
            })}
          </div>
        </>) : <span className="su-sub" style={{ fontSize: 14 }}>{he ? 'הקישו על תו כדי להחליף אותו' : 'Tap a note to change it'}</span>}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <PlayButton onPlay={() => { setSel(null); onPlay(); }} label={playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
        <SoftButton onClick={onAnother}>{he ? 'ליין אחר' : 'Another line'}</SoftButton>
        <button onClick={onBack} disabled={!onBack} className="gc-no-bar" aria-label={he ? 'חזרה לליין הקודם' : 'Back to the line before'} title={he ? 'חזרה לליין הקודם' : 'Back to the line before'}
          style={{ width: 50, height: 50, borderRadius: 25, background: 'rgba(255,255,255,0.08)', color: T.text, opacity: onBack ? 1 : 0.35, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {icon(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>)}
        </button>
      </div>
    </div>
  );
}
