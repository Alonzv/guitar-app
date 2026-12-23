import React from 'react';
import type { FretPosition } from '../../types/music';
import { STRING_COUNT } from '../../utils/musicTheory';
import { T, onFill } from '../../theme';
import { useSounding } from '../../motion/useSounding';
import { shapeKey } from '../../utils/audioPlayback';
import { dotTexts, type DotText } from '../ChordBuilder/chordFormula';
import { flipDotLabels, useDotNames } from '../../utils/dotLabels';
import { Dot } from './Dot';

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'] as const;

// Frets with position markers on a real guitar
const POSITION_DOTS = [3, 5, 7, 9, 12];

interface Props {
  voicing: FretPosition[];
  dotColor?: string;
  dotColors?: string[];
  tuning?: string[];
  /** The chord this shape plays: its dots carry 1, ♭3, 5…, or notes when flipped. */
  chord?: string | null;
  /** What the dots say, when no chord has them all: a scale. */
  texts?: DotText[];
  /** A small preview: no text on it at all, just the shape. */
  plain?: boolean;
  /** One number under the neck: the lowest fret played. Large, for small cards. */
  position?: boolean;
  /** Drawn inside a button (a card): a dot still flips the labels, the rest is the card's. */
  nested?: boolean;
  hideFretLabel?: boolean;
  showStringLabels?: boolean;
  showFretNumbers?: boolean;
  /** Holds the drawn part of the neck still whatever is on it: the fret line it starts at, and its last fret. */
  from?: number;
  to?: number;
}

export const MiniFretboard: React.FC<Props> = ({
  voicing, dotColor = T.secondary, dotColors, tuning,
  chord, plain, position, nested, hideFretLabel, showStringLabels, showFretNumbers, from, to, texts: given,
}) => {
  const names = useDotNames();
  const texts = plain ? null : given ?? dotTexts(voicing, chord, tuning);
  const flip = (e: React.SyntheticEvent) => { e.stopPropagation(); e.preventDefault(); flipDotLabels(); };
  const sounding = useSounding();
  const shape = shapeKey(voicing);
  const hasOpen = voicing.some(p => p.fret === 0);
  const nonZeroFrets = voicing.map(p => p.fret).filter(f => f > 0);
  const minFret = nonZeroFrets.length > 0 ? Math.min(...nonZeroFrets) : 0;
  const maxFret = voicing.length > 0 ? Math.max(...voicing.map(p => p.fret)) : 0;

  const displayMin = from ?? (hasOpen ? 0 : Math.max(0, minFret - 1));
  const displayMax = to ?? Math.max(maxFret, displayMin + 4);
  const fretCount = displayMax - displayMin;

  // Room under the strings for fret numbers, so a low-E dot never covers one.
  const count = tuning?.length ?? STRING_COUNT, strSp = 14;
  const board = (count - 1) * strSp;
  const W = 200, H = board + (position ? 46 : showFretNumbers ? 30 : 20);
  const strLabelW = showStringLabels ? 14 : 0;
  const NUT_W = 6;

  const minLeftForOpen = displayMin === 0 && hasOpen
    ? Math.ceil((16 * fretCount + W - 8) / (2 * fretCount + 1))
    : 0;
  // With string names and open-string dots, the names sit left of the dots.
  const openRoom = showStringLabels && displayMin === 0 && hasOpen ? 14 : 0;
  const LEFT = Math.max(displayMin === 0 ? 16 : 24, minLeftForOpen) + strLabelW + openRoom;
  const fretSp = (W - LEFT - 8) / Math.max(fretCount, 1);
  const topY = 8;
  const botY = topY + board;
  const midY = (topY + botY) / 2;

  const fretX = (f: number) =>
    f === 0 ? LEFT - fretSp * 0.5 : LEFT + (f - displayMin - 0.5) * fretSp;
  const strY = (s: number) => topY + board - s * strSp;

  // String thickness: high-e thin → low-E thick
  const strW = (s: number) => 1.9 + s * 0.25;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>

      {/* Fretboard background */}
      <rect x={LEFT} y={topY - 8}
        width={fretCount * fretSp} height={board + 16}
        fill="var(--gc-fretboard-bg)" />

      {/* Fret lines */}
      {Array.from({ length: fretCount + 1 }).map((_, i) => (
        <line key={i}
          x1={LEFT + i * fretSp} y1={topY}
          x2={LEFT + i * fretSp} y2={botY}
          stroke="var(--gc-fretboard-fret)"
          strokeWidth={1.5}
        />
      ))}

      {/* Position dots — visible when in range */}
      {POSITION_DOTS.filter(f => f > displayMin && f <= displayMax).map(f => {
        const cx = LEFT + (f - displayMin - 0.5) * fretSp;
        if (f === 12) {
          // double dot
          return (
            <g key={f}>
              <circle cx={cx} cy={midY - strSp * 0.8} r={3.5} fill="var(--gc-fretboard-pos)" />
              <circle cx={cx} cy={midY + strSp * 0.8} r={3.5} fill="var(--gc-fretboard-pos)" />
            </g>
          );
        }
        return <circle key={f} cx={cx} cy={midY} r={3.5} fill="var(--gc-fretboard-pos)" />;
      })}

      {/* String lines — graduating thickness */}
      {Array.from({ length: count }).map((_, s) => (
        <line key={s}
          x1={LEFT} y1={strY(s)}
          x2={LEFT + fretCount * fretSp} y2={strY(s)}
          stroke="var(--gc-fretboard-str)" strokeWidth={strW(s)}
        />
      ))}

      {/* Nut — drawn last to cover overlapping lines */}
      {displayMin === 0 && (
        <rect x={LEFT - 1} y={topY - 8}
          width={NUT_W} height={board + 16}
          fill="var(--gc-fretboard-nut)" />
      )}

      {/* Fret position label (top-left, when not hidden) */}
      {displayMin > 0 && !plain && !hideFretLabel && !showFretNumbers && (
        <text x={LEFT - strLabelW - 4} y={topY + board / 2 + 4}
          textAnchor="end" fontSize={7} fill={T.textMuted} fontFamily="var(--gc-mono)">{displayMin + 1}fr</text>
      )}

      {/* String name labels on the left */}
      {showStringLabels && Array.from({ length: count }).map((_, s) => (
        <text key={`sl-${s}`}
          x={openRoom ? LEFT - fretSp * 0.5 - 13 : LEFT - strLabelW / 2 - 1}
          y={strY(s) + 2.5}
          textAnchor="middle" dominantBaseline="middle"
          fontSize={6.5} fontWeight={700} fill={T.textMuted} fontFamily="var(--gc-mono)"
        >{STRING_NAMES[s]}</text>
      ))}

      {/* Where on the neck it is played */}
      {position && minFret > 0 && (
        <text x={fretX(minFret)} y={H - 5} textAnchor="middle" fontSize={26} fontWeight={700} fill={T.text}>{minFret}</text>
      )}

      {/* Fret number labels at the bottom */}
      {showFretNumbers && Array.from({ length: fretCount }).map((_, i) => {
        const fretNum = displayMin + 1 + i;
        return (
          <text key={`fn-${fretNum}`}
            x={LEFT + (i + 0.5) * fretSp}
            y={H - 3}
            textAnchor="middle" fontSize={6.5} fill={T.textMuted} fontFamily="var(--gc-mono)"
          >{fretNum}</text>
        );
      })}

      {/* Dots — keyed by string so stepping to another voicing slides them;
          each lights up while this shape is the one being played. */}
      {voicing.map((p, i) => {
        const label = texts ? (names ? texts[i].note : texts[i].degree) : '';
        const nth = voicing.slice(0, i).filter(o => o.string === p.string).length;
        return (
          <g key={`${p.string}-${nth}`} style={plain ? undefined : { cursor: 'pointer' }} onClick={plain ? undefined : flip}
            {...(plain || nested ? {} : { role: 'button', tabIndex: 0, 'aria-label': `${texts![i].note} · ${texts![i].degree}`,
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') flip(e); } })}>
          <Dot x={fretX(p.fret)} y={strY(p.string)} r={7}
            glow={sounding.pos(p.string, p.fret, shape)}>
            {!plain && <rect x={-11} y={-7} width={22} height={14} fill="transparent" />}
            <circle r={7} fill={dotColors?.[i] ?? dotColor} stroke={T.bgDeep} strokeWidth={1.25} />
            {label && <text y={2.4} textAnchor="middle" fontSize={label.length > 2 ? 5 : 6} fill={onFill(dotColors?.[i] ?? dotColor)} fontWeight="700" fontFamily="var(--gc-mono)">{label}</text>}
          </Dot>
          </g>
        );
      })}
    </svg>
  );
};
