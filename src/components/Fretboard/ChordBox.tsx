import type { FretPosition } from '../../types/music';
import { STRING_COUNT } from '../../utils/musicTheory';
import { T, onFill } from '../../theme';
import { flipDotLabels, useDotNames } from '../../utils/dotLabels';

// ── Chord box ────────────────────────────────────────────────────────────────
// A shape the way chord books draw it: strings standing up, low E on the left,
// the nut on top, and the number of the lowest fret played beside it. Narrow, so a whole progression fits side by side on a phone — and small enough
// there that a tap anywhere on it switches the dots between numbers and notes.

export interface BoxDot extends FretPosition {
  degree: string;
  note: string;
  color: string;
  /** Still there, but out of the way (filtered out). */
  faded?: boolean;
}

export function ChordBox({ dots, label, strings = STRING_COUNT }: { dots: BoxDot[]; label: string; strings?: number }) {
  const names = useDotNames();
  const SP = 17, FRET = 23, TOP = 22, R = 8.6;
  const fretted = dots.map(d => d.fret).filter(f => f > 0);
  const highest = Math.max(0, ...fretted);
  const first = highest <= 4 ? 1 : Math.min(...fretted);
  const lowest = fretted.length ? Math.min(...fretted) : null;
  const LEFT = 28;   // room for the fret number
  const rows = Math.max(4, highest - first + 1);
  const across = SP * (strings - 1), down = FRET * rows;
  const x = (s: number) => LEFT + s * SP;
  const y = (f: number) => (f === 0 ? TOP - 10 : TOP + (f - first + 0.5) * FRET);

  return (
    <svg viewBox={`0 0 ${LEFT + across + 10} ${TOP + down + 4}`} role="button" tabIndex={0} aria-label={label} style={{ width: '100%', display: 'block', cursor: 'pointer' }}
      onClick={flipDotLabels} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipDotLabels(); } }}>
      {Array.from({ length: rows + 1 }, (_, i) => (
        <line key={`f${i}`} x1={LEFT} x2={LEFT + across} y1={TOP + i * FRET} y2={TOP + i * FRET}
          stroke={i === 0 && first === 1 ? 'var(--gc-fretboard-nut)' : 'var(--gc-fretboard-fret)'} strokeWidth={i === 0 && first === 1 ? 3 : 1} />
      ))}
      {Array.from({ length: strings }, (_, s) => (
        <line key={`s${s}`} x1={x(s)} x2={x(s)} y1={TOP} y2={TOP + down} stroke="var(--gc-fretboard-str)" strokeWidth={1.6 - s * 0.14} />
      ))}
      {lowest != null && (
        <text x={LEFT - 19} y={y(lowest) + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill={T.text}>{lowest}</text>
      )}
      {dots.map(d => {
        const text = names ? d.note : d.degree;
        return (
        <g key={`${d.string}-${d.fret}`} style={{ opacity: d.faded ? 0.14 : 1, transition: 'opacity 200ms ease' }}>
          <circle cx={x(d.string)} cy={y(d.fret)} r={R} fill={d.color} />
          {!d.faded && (
            <text x={x(d.string)} y={y(d.fret) + 3.4} textAnchor="middle" fontSize={text.length > 2 ? 7.5 : 9.5} fontWeight={700} fill={onFill(d.color)}>{text}</text>
          )}
        </g>
        );
      })}
    </svg>
  );
}
