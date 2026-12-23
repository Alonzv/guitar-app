import { useId } from 'react';
import { STANDARD_OPEN_MIDI, CHROMATIC } from '../../utils/musicTheory';
import { playBass, playMidi, unlockAudio } from '../../utils/audioPlayback';
import { useSounding } from '../../motion/useSounding';
import { useLang } from '../../contexts/LanguageContext';
import { flipDotLabels, useDotNames } from '../../utils/dotLabels';
import { Dot } from './Dot';
import { T } from '../../theme';

// ── The neck ─────────────────────────────────────────────────────────────────
// One fretboard for every tool. Transparent board, ink strings that thicken
// toward the low E, ink frets and a 7px nut. Each dot carries its degree
// (1, ♭3, 5…): the root is the one cobalt thing on the neck, other tones are
// ink, open strings are outlined, and 'faded' tones drop to 12% (the degree
// legend's isolate filter). Every dot is a button that plays its note and
// switches the labels between numbers and note names.
//
// Horizontal: high e on top, frets left to right (desktop, and any tool
// that wants a wide neck). Vertical: low E on the left, frets running down
// from the nut (the phone's Scales view).

export type NeckKind = 'root' | 'tone' | 'faded' | 'ghost';

export interface NeckDot {
  string: number;   // 0 = low E
  fret: number;
  /** Its degree (1, ♭3, 5…). */
  label?: string;
  /** Its name as the scale or chord spells it (the plain sharp name otherwise). */
  note?: string;
  kind?: NeckKind;
  /** Follows the note across changes so the dot slides instead of blinking. */
  id?: string;
  /** Part of a shape that is not the chosen one: dimmed, and a tap chooses it. */
  onChoose?: () => void;
  /** A tap does this instead of flipping numbers and names. */
  onTap?: () => void;
}

/** A group of dots wrapped in one outline, so it reads as a single shape. */
export interface NeckShape {
  id: string;
  cells: { string: number; fret: number }[];
  chosen: boolean;
  label: string;
  onChoose: () => void;
}

interface Props {
  dots: NeckDot[];
  /** First and last fret shown (default 0–15). */
  from?: number;
  to?: number;
  vertical?: boolean;
  /** Open-string MIDI notes, low E first (the guitar's tuning). */
  openMidi?: readonly number[];
  /** Capo fret: sounding pitch is raised by it. */
  capo?: number;
  /** Called after the dot's note plays. */
  onDot?: (dot: NeckDot) => void;
  /** Turn off the built-in sound (the caller plays something else). */
  silent?: boolean;
  /** A 2px ink bracket under the neck, from one fret to another, labelled. */
  bracket?: { from: number; to: number; label: string };
  /** Accessible name for the whole neck. */
  label?: string;
  maxHeight?: number;
  /** Shapes drawn behind the dots (horizontal necks). */
  shapes?: NeckShape[];
  /** Names the strings at the nut; the ones listed here stand out. */
  inUse?: readonly number[];
  /** Every empty spot can be tapped, to put a note there. */
  onPlace?: (spot: { string: number; fret: number }) => void;
  /** A line joins the first two dots. */
  linked?: boolean;
  /** Frets closer together, so a whole vertical neck fits a phone. */
  short?: boolean;
  /** Where the next chord begins: an empty ring with its name, around a dot if one is there. */
  next?: { string: number; fret: number; label: string; onPress: () => void };
  /** A horizontal neck seen through a window five frets wide: always drawn at
   *  one size, and it slides along when `from` changes. Names its strings. */
  glide?: { strings: string[] };
}

const FRET_MARKS = [3, 5, 7, 9, 12, 15, 17, 19, 21];

/** A rounded outline `r` away from three points (or from a line, when they sit on one). */
function outline(points: { x: number; y: number }[], r: number): string {
  const a = points[0];
  let [, b, c] = points;
  const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (turn < 0) [b, c] = [c, b];
  const around = Math.abs(turn) < 1 ? [a, c] : [a, b, c];
  const sides = around.map((p, i) => {
    const q = around[(i + 1) % around.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const dx = ((q.y - p.y) / len) * r, dy = (-(q.x - p.x) / len) * r;
    return { from: `${p.x + dx} ${p.y + dy}`, to: `${q.x + dx} ${q.y + dy}` };
  });
  const arc = `A${r} ${r} 0 0 1`;
  return `M${sides[0].from}` + sides.map((side, i) => ` L${side.to} ${arc} ${sides[(i + 1) % sides.length].from}`).join('') + ' Z';
}

export function Neck({
  dots, from = 0, to = 15, vertical, openMidi = STANDARD_OPEN_MIDI, capo = 0,
  onDot, silent, bracket, label, maxHeight, shapes, inUse, onPlace, linked, short, next, glide,
}: Props) {
  const mask = `neck${useId().replace(/\W/g, '')}`;
  const sounding = useSounding();
  const { lang } = useLang();
  const names = useDotNames();
  const strings = openMidi.length;
  const isBass = strings === 4;
  const first = glide ? 0 : from, last = glide ? 14 : to;   // what is drawn; a gliding neck is drawn whole
  const frets = last - first;              // fret spaces drawn
  const open = first === 0;                // a nut and an open-string column
  const SP_STR = 26;                       // string spacing
  const SP_FRET = short ? 28 : vertical ? 46 : 50;
  const OPEN = open ? 34 : 14;             // room before the first fret line
  const PAD = 18;
  const R = 11;
  const along = OPEN + frets * SP_FRET;    // neck length
  const across = (strings - 1) * SP_STR;
  const SEEN = 14 + 5 * SP_FRET;           // what a gliding neck shows at once
  const W = vertical ? across + PAD * 2 + 20 : (glide ? SEEN : along) + PAD + 28;
  const H = vertical ? along + PAD + 28 : across + PAD * 2 + 20 + (bracket ? 30 : 0);

  // Positions along the neck (a) and across it (c).
  const fretLine = (f: number) => OPEN + (f - first) * SP_FRET;     // line after fret f
  const fretMid = (f: number) => f === 0 ? OPEN / 2 - 2 : fretLine(f) - SP_FRET / 2;
  const strC = (s: number) => vertical ? s * SP_STR : (strings - 1 - s) * SP_STR;   // high e on top
  const x0 = vertical ? PAD + 10 : 22;
  const y0 = vertical ? 22 : PAD;
  const xy = (a: number, c: number) => vertical ? { x: x0 + c, y: y0 + a } : { x: x0 + a, y: y0 + c };
  const line = (a1: number, c1: number, a2: number, c2: number) => {
    const p = xy(a1, c1), q = xy(a2, c2);
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };

  const slid = { transform: `translateX(${glide && from > 0 ? 14 - fretLine(from) : 0}px)`, transition: glide ? 'transform 420ms cubic-bezier(0.32, 0.72, 0, 1)' : undefined };

  const strW = (s: number) => 2.6 - s * 0.32;    // low E thickest
  const midiOf = (d: NeckDot) => openMidi[d.string] + d.fret + capo;
  const noteName = (d: NeckDot) => CHROMATIC[midiOf(d) % 12];

  const press = (d: NeckDot) => {
    if (!silent) unlockAudio().then(() => (isBass ? playBass : playMidi)(midiOf(d)));
    flipDotLabels();
    onDot?.(d);
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label ?? (isBass ? (lang === 'he' ? 'צוואר הבס' : 'Bass neck') : lang === 'he' ? 'צוואר הגיטרה' : 'Guitar neck')}
      style={{ width: '100%', maxHeight, display: 'block', overflow: 'visible' }}>
      {glide && (<>
        <linearGradient id={`${mask}g`} gradientUnits="userSpaceOnUse" x1={x0} x2={x0 + SEEN + 14} y1={0} y2={0}>
          <stop offset="0" stopColor="#fff" stopOpacity={0} /><stop offset="0.045" stopColor="#fff" /><stop offset="0.955" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x={x0} y={-10} width={SEEN + 14} height={H + 20}><rect x={x0} y={-10} width={SEEN + 14} height={H + 20} fill={`url(#${mask}g)`} /></mask>
        <clipPath id={`${mask}c`}><rect x={x0 - 4} y={-20} width={SEEN + 80} height={H + 40} /></clipPath>
        {glide.strings.map((s, i) => <text key={s + i} x={x0 - 14} y={y0 + strC(i) + 3.5} textAnchor="middle" fontSize={10} fontWeight={600} fill={T.textMuted}>{s}</text>)}
      </>)}
      <g mask={glide && `url(#${mask})`}><g style={slid}>
      {/* Frets */}
      {Array.from({ length: frets + 1 }, (_, i) => first + i).map(f => (f === 0 ? null :
        <line key={`f${f}`} {...line(fretLine(f), 0, fretLine(f), across)} stroke="var(--gc-fretboard-fret)" strokeWidth={1.5} />
      ))}
      {/* Strings */}
      {Array.from({ length: strings }, (_, s) => (
        <line key={`s${s}`} {...line(open ? OPEN - 4 : 0, strC(s), along, strC(s))} stroke="var(--gc-fretboard-str)" strokeWidth={strW(s)}
          opacity={inUse && !inUse.includes(s) ? 0.35 : 1} />
      ))}
      {inUse && !vertical && openMidi.map((m, s) => (
        <text key={`o${s}`} x={x0 - 14} y={y0 + strC(s) + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="var(--gc-mono)"
          fill={inUse.includes(s) ? T.text : T.textDim}>{CHROMATIC[m % 12]}</text>
      ))}
      {/* Nut */}
      {open && (() => {
        const p = xy(OPEN - 7, -1), q = xy(OPEN, across + 1);
        return <rect x={Math.min(p.x, q.x)} y={Math.min(p.y, q.y)} width={Math.abs(q.x - p.x) || 7} height={Math.abs(q.y - p.y) || 7}
          fill="var(--gc-fretboard-nut)" />;
      })()}
      {/* Fret numbers */}
      {FRET_MARKS.filter(f => f > first && f <= last).map(f => {
        const p = xy(fretMid(f), vertical ? -16 : across + 16);
        return <text key={`n${f}`} x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize={9.5} fill={T.textMuted}
          fontFamily="var(--gc-mono)" letterSpacing="0.06em">{f}</text>;
      })}
      </g></g>

      <g clipPath={glide && `url(#${mask}c)`}><g style={slid}>
      {/* Interval bracket */}
      {bracket && !vertical && (() => {
        const a1 = fretMid(bracket.from), a2 = fretMid(bracket.to);
        const yb = y0 + across + 30;
        const xa = x0 + Math.min(a1, a2), xb = x0 + Math.max(a1, a2);
        return (
          <g>
            <path d={`M${xa} ${yb - 7} V${yb} H${xb} V${yb - 7}`} fill="none" stroke={T.text} strokeWidth={2} />
            <text x={(xa + xb) / 2} y={yb + 14} textAnchor="middle" fontSize={10} fill={T.text}
              fontFamily="var(--gc-mono)" letterSpacing="0.14em">{bracket.label.toUpperCase()}</text>
          </g>
        );
      })()}

      {linked && dots.length > 1 && (() => {
        const [p, q] = dots.map(d => xy(fretMid(d.fret), strC(d.string)));
        return <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={T.text} strokeWidth={2} />;
      })()}

      {/* Empty spots, under the shapes and the dots */}
      {onPlace && Array.from({ length: strings }, (_, s) => Array.from({ length: to - from + 1 }, (_, i) => from + i).map(f => {
        const p = xy(fretMid(f), strC(s));
        const w = vertical ? SP_STR : f === 0 ? OPEN : SP_FRET, h = vertical ? (f === 0 ? OPEN : SP_FRET) : SP_STR;
        const press = () => onPlace({ string: s, fret: f });
        return (
          <rect key={`p${s}-${f}`} x={p.x - w / 2} y={p.y - h / 2} width={w} height={h} rx={10} className="su-neck-spot"
            role="button" tabIndex={0} aria-label={lang === 'he' ? `מיתר ${strings - s} סריג ${f}` : `string ${strings - s} fret ${f}`}
            onClick={press} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } }} />
        );
      }))}

      {/* Shapes: the dots' hull, padded and rounded; the chosen one is outlined */}
      {shapes?.map(sh => (
        <g key={sh.id} role="button" tabIndex={0} aria-pressed={sh.chosen} aria-label={sh.label} className="su-neck-shape" style={{ cursor: 'pointer' }}
          onClick={sh.onChoose} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sh.onChoose(); } }}>
          <path d={outline(sh.cells.map(c => xy(fretMid(c.fret), strC(c.string))), R + 11)}
            fill={T.text} fillOpacity={sh.chosen ? 0.18 : 0.1} stroke={sh.chosen ? T.text : 'none'} strokeWidth={2} />
        </g>
      ))}

      {/* Dots */}
      {dots.filter(d => d.fret >= from && d.fret <= to && d.string < strings).map(d => {
        const p = xy(fretMid(d.fret), strC(d.string));
        const kind: NeckKind = d.kind ?? 'tone';
        const isOpen = d.fret === 0 && kind !== 'root';
        const fill = kind === 'root' ? T.primary : kind === 'ghost' || isOpen ? T.bgDeep : T.secondary;
        const ink = kind === 'root' ? T.onPrimary : kind === 'ghost' || isOpen ? T.text : T.white;
        const text = names ? (d.note ?? noteName(d)) : (d.label ?? d.note ?? noteName(d));
        const name = `${noteName(d)} · ${lang === 'he' ? `מיתר ${strings - d.string} שריג ${d.fret}` : `string ${strings - d.string} fret ${d.fret}`}`;
        return (
          <g key={d.id ?? `${d.string}-${d.fret}`} role="button" tabIndex={kind === 'faded' || d.onChoose ? -1 : 0} aria-label={name}
            data-f={d.fret} className="su-neck-dot"
            style={{ cursor: 'pointer', opacity: kind === 'faded' ? 0.18 : d.onChoose ? 0.6 : 1, scale: kind === 'faded' ? '0.8' : '1' }}
            onClick={() => (d.onChoose ?? d.onTap ?? (() => press(d)))()}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (d.onTap ?? (() => press(d)))(); } }}>
            <Dot x={p.x} y={p.y} r={R} glow={!d.onChoose && sounding.midi(midiOf(d))} ringColor={T.primary}>
              <circle r={R} fill={fill} stroke={kind === 'ghost' ? T.textMuted : T.text} strokeWidth={isOpen || kind === 'ghost' ? 2 : 0} />
              <text y={3.6} textAnchor="middle" fontSize={text.length > 2 ? 8.5 : 10} fill={ink} fontWeight={700}
                fontFamily="var(--gc-mono)">{text}</text>
            </Dot>
          </g>
        );
      })}

      {next && (() => {
        const p = xy(fretMid(next.fret), strC(next.string));
        const held = dots.some(d => d.string === next.string && d.fret === next.fret);
        return (
          <g role="button" tabIndex={0} aria-label={next.label} style={{ cursor: 'pointer' }}
            onClick={next.onPress} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next.onPress(); } }}>
            <circle cx={p.x} cy={p.y} r={held ? R + 3.5 : R} fill={held ? 'none' : T.bgDeep} stroke={T.tintLabel} strokeWidth={1.6} pointerEvents={held ? 'stroke' : 'all'} />
            <text x={p.x + R + 6} y={p.y - 5} fontSize={10.5} fontWeight={700} fill={T.tintLabel} direction="ltr" stroke={T.bgDeep} strokeWidth={3} paintOrder="stroke">{next.label}</text>
          </g>
        );
      })()}
      </g></g>
    </svg>
  );
}
