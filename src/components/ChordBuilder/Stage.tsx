import { useRef, type ReactNode } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import type { FretPosition } from '../../types/music';
import { formatChordName } from '../../utils/chordIdentifier';
import { fretToNote } from '../../utils/musicTheory';
import { blurIn, strumWave, useOnChange } from '../../utils/motion';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { buildChromaColorMap } from './chordColors';
import { shapeMeta, splitName } from './chordFormula';

// ── The Chord Builder's stage ────────────────────────────────────────────────
// Same language as Progression and Tuner: the chord centred and large, one
// white action and one glass one, plain chips to choose with, and the
// tuning in the glass toolbar.

export const icon = (d: ReactNode, size = 19) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);

/** The chord's name, centred: root solid, quality muted, a quiet line under it. */
export function ChordStage({ name, empty, line, desktop, choose }: {
  name: string | null; empty: string; line?: ReactNode; desktop?: boolean;
  /** The name is also where the chord is chosen: larger, with an arrow. */
  choose?: { label: string; onClick: () => void };
}) {
  const [root, suffix] = name ? splitName(formatChordName(name)) : ['', ''];
  const ref = useRef<HTMLDivElement>(null);
  useOnChange(name, () => blurIn(ref.current, 14));
  // A long name is written smaller on the same line, so what is under it stays put.
  const line1 = choose ? (desktop ? 126 : 96) : desktop ? 102 : 82;
  const wide = [...(root + suffix)].reduce((w, c) => w + (/[mM]/.test(c) ? 0.86 : 0.57), 0);   // in ems
  const size = Math.round(choose ? Math.min(line1 - 6, (desktop ? 560 : 252) / wide) : (line1 - 6) * Math.min(1, 7.5 / (root + suffix).length));
  const text = <>{root}<span style={{ color: T.textMuted }}>{suffix}</span></>;
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center', minWidth: 0 }}>
      {name ? (
        <h2 className="gc-notation" dir="ltr" style={{ margin: 0, fontFamily: 'var(--su-display)', fontSize: size, lineHeight: `${line1}px`, fontWeight: 700, letterSpacing: '-0.045em', maxWidth: '100%', overflowWrap: 'anywhere' }}>
          {choose ? (
            // Room for the arrow on both sides, so the name itself is in the middle.
            <button onClick={choose.onClick} aria-haspopup="dialog" aria-label={`${choose.label}: ${root}${suffix}`} className="gc-no-bar"
              style={{ font: 'inherit', letterSpacing: 'inherit', color: T.text, position: 'relative', display: 'block', padding: `0 ${desktop ? 48 : 34}px`, borderRadius: 28, whiteSpace: 'nowrap' }}>
              {text}
              <span aria-hidden style={{ position: 'absolute', right: desktop ? 6 : 2, top: 0, height: '100%', display: 'flex', alignItems: 'center', color: T.textMuted }}>{icon(<path d="m6 9 6 6 6-6" />, desktop ? 32 : 26)}</span>
            </button>
          ) : text}
        </h2>
      ) : (
        <h2 style={{ margin: 0, fontSize: desktop ? 34 : 28, lineHeight: 1.2, fontWeight: 700, letterSpacing: '-0.02em', color: T.textMuted }}>{empty}</h2>
      )}
      {line && <span className="su-sub" style={{ fontSize: 15 }}>{line}</span>}
    </div>
  );
}

/** A scale's name, large, in the chord name's two colours; tapping it chooses another.
 *  Always one line: a long name is written smaller. */
export function ScaleTitle({ root, kind, label, onClick, desktop }: { root: string; kind: string; label: string; onClick: () => void; desktop?: boolean }) {
  const size = desktop ? 64 : Math.round(40 * Math.min(1, 14 / (root.length + kind.length)));
  return (
    <button onClick={onClick} aria-haspopup="dialog" aria-label={`${label}: ${root} ${kind}`}
      className="gc-no-bar gc-notation" dir="ltr"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '4px 16px', borderRadius: 24, color: T.text, maxWidth: '100%' }}>
      <span style={{ fontFamily: 'var(--su-display)', fontSize: size, lineHeight: desktop ? 1.08 : '44px', fontWeight: 700, letterSpacing: '-0.04em', whiteSpace: 'nowrap' }}>
        {root} <span style={{ color: T.textMuted }}>{kind}</span>
      </span>
      <span aria-hidden style={{ display: 'flex', flex: 'none', color: T.textMuted }}>{icon(<path d="m6 9 6 6 6-6" />, desktop ? 28 : 22)}</span>
    </button>
  );
}

/** The shape drawn large; it carries [data-strum-board] so Play ripples it.
 *  `wide` is for a whole neck passed as children, which needs the full column. */
export function BigShape({ voicing, name, tuning, wide, width = 380, children }: { voicing: FretPosition[]; name: string | null; tuning?: string[]; wide?: boolean; width?: number; children?: ReactNode }) {
  const colors = shapeColors(voicing, name, tuning);
  return (
    <div data-strum-board dir="ltr" style={{ width: '100%', maxWidth: wide ? 1100 : width, alignSelf: 'center' }}>
      {children ?? (
        <MiniFretboard voicing={voicing} tuning={tuning} dotColors={colors}
          chord={name} showStringLabels showFretNumbers hideFretLabel />
      )}
    </div>
  );
}

function shapeColors(voicing: FretPosition[], name: string | null, tuning?: string[]) {
  if (!name) return undefined;
  const map = buildChromaColorMap(name);
  return voicing.map(p => {
    const c = Note.chroma(fretToNote(p.string, p.fret, tuning));
    return c != null ? (map.get(c) ?? T.secondary) : T.secondary;
  });
}

/** White pill: the one main action. Plays, and rings the shape's dots. */
export function PlayButton({ onPlay, disabled, label }: { onPlay: () => void; disabled?: boolean; label: string }) {
  const press = () => { onPlay(); strumWave(document.querySelector('[data-strum-board]'), '.gc-dot-face'); };
  return (
    <button onClick={press} disabled={disabled} className="gc-no-bar"
      style={{ height: 50, minWidth: 116, padding: '0 26px 0 22px', borderRadius: 25, background: T.text, color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 17, fontWeight: 600, opacity: disabled ? 0.35 : 1 }}>
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
      {label}
    </button>
  );
}

/** Glass pill: the secondary action. */
export function SoftButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} className="gc-no-bar"
      style={{ height: 50, padding: '0 22px', borderRadius: 25, background: 'rgba(255,255,255,0.08)', color: T.text, display: 'flex', alignItems: 'center', gap: 7, fontSize: 17, fontWeight: 600, opacity: disabled ? 0.35 : 1 }}>
      {children}
    </button>
  );
}

/** A quiet tinted text button (Clear, Save, More shapes). */
export function TextBtn({ onClick, disabled, pressed, children }: { onClick: () => void; disabled?: boolean; pressed?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-pressed={pressed} className="gc-no-bar"
      style={{ height: 40, padding: '0 14px', borderRadius: 20, fontSize: 15, fontWeight: 500, color: T.tintLabel, opacity: disabled ? 0.35 : 1 }}>
      {children}
    </button>
  );
}

/** A labelled group of round chips; the chosen one is white. One that can't be
 *  chosen now is dimmed rather than removed, so nothing below it moves. */
export function Chips<V extends string>({ label, items, value, onChange, cols }: {
  label: string; items: { id: V; label: ReactNode; off?: boolean }[]; value: V | null; onChange: (v: V) => void; cols?: number;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{label}</span>
      <div role="radiogroup" aria-label={label} dir="ltr"
        style={cols ? { display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 6 } : { display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {items.map(it => {
          const on = it.id === value;
          return (
            <button key={it.id} role="radio" aria-checked={on} disabled={it.off} onClick={() => onChange(it.id)} className="gc-no-bar gc-notation"
              style={{
                height: 40, minWidth: 0, padding: cols ? 0 : '0 16px', borderRadius: 20, fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em',
                background: on ? T.text : 'rgba(255,255,255,0.08)', color: on ? '#000' : T.text, opacity: it.off ? 0.3 : 1,
              }}>
              {it.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Two or three small choices in one glass capsule (Together / One by one). */
export function Segment<V extends string>({ label, items, value, onChange, off }: {
  label: string; items: { id: V; label: string }[]; value: V; onChange: (v: V) => void; off?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label}
      style={{ display: 'inline-flex', padding: 4, gap: 2, borderRadius: 22, background: 'rgba(255,255,255,0.08)', opacity: off ? 0.35 : 1 }}>
      {items.map(it => {
        const on = it.id === value;
        return (
          <button key={it.id} role="radio" aria-checked={on} disabled={off} onClick={() => onChange(it.id)} className="gc-no-bar"
            style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
              background: on ? T.text : 'transparent', color: on ? '#000' : T.text }}>
            <bdi dir="auto">{it.label}</bdi>
          </button>
        );
      })}
    </div>
  );
}

/** Neck legend: a coloured dot and its word. */
export const legendDot = (fill: string, label: React.ReactNode) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: T.textMuted }}>
    <span aria-hidden style={{ width: 11, height: 11, borderRadius: '50%', background: fill, display: 'inline-block' }} />{label}
  </span>
);

/** A row of small shapes with nothing written on them; tapping one draws it
 *  large, with its frets and notes. */
export function ShapeStrip({ voicings, selected, onSelect, chordName, tuning, centred }: {
  centred?: boolean;
  voicings: FretPosition[][]; selected: number; onSelect: (v: FretPosition[], i: number) => void; chordName: string; tuning?: string[];
}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const map = buildChromaColorMap(chordName);
  return (
    <div role="radiogroup" aria-label={he ? 'צורות' : 'Shapes'} dir="ltr" className="gc-no-scrollbar"
      style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', padding: 2, margin: -2 }}>
      {voicings.map((v, i) => {
        const on = i === selected;
        const colors = v.map(p => {
          const c = Note.chroma(fretToNote(p.string, p.fret, tuning));
          return c != null ? (map.get(c) ?? T.secondary) : T.secondary;
        });
        return (
          <button key={i} role="radio" aria-checked={on} onClick={() => onSelect(v, i)} className="gc-no-bar"
            aria-label={`${he ? 'צורה' : 'Shape'} ${i + 1}: ${shapeMeta(v, tuning).shape}`}
            style={{
              // Auto margins centre a short row and still let a long one scroll from its start.
              marginLeft: centred && i === 0 ? 'auto' : undefined, marginRight: centred && i === voicings.length - 1 ? 'auto' : undefined,
              flex: '0 0 104px', borderRadius: 18, padding: '12px 6px 8px', background: 'rgba(255,255,255,0.06)',
              boxShadow: on ? `inset 0 0 0 2px ${T.text}` : undefined, color: T.text,
            }}>
            <MiniFretboard voicing={v} tuning={tuning} dotColors={colors} plain />
          </button>
        );
      })}
    </div>
  );
}

/** A glass pill in the toolbar with a native select laid over it. */
export function GlassSelect({ label, text, value, onChange, children }: {
  label: string; text: ReactNode; value: string | number; onChange: (v: string) => void; children: ReactNode;
}) {
  return (
    <label className="lg" style={{ height: 44, borderRadius: 22, display: 'flex', alignItems: 'center', gap: 6, padding: '0 14px 0 16px', fontSize: 14, fontWeight: 600, position: 'relative', whiteSpace: 'nowrap' }}>
      <span>{text}</span>
      {icon(<path d="m6 9 6 6 6-6" />, 13)}
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}
        style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }}>
        {children}
      </select>
    </label>
  );
}

/** A glass panel that folds open: a summary row on top, the choices inside. */
export function Fold({ title, summary, open, onToggle, children }: {
  title: string; summary: ReactNode; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className="lg su-fold" data-open={open || undefined} style={{ borderRadius: 26, minWidth: 0 }}>
      <button onClick={onToggle} aria-expanded={open} className="gc-no-bar"
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', color: T.text, textAlign: 'start', borderRadius: 26 }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{title}</span>
          <span className="gc-notation" style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary}</span>
        </span>
        <span className="su-fold-chev" style={{ flex: 'none', color: T.textMuted, display: 'flex' }}>{icon(<path d="m6 9 6 6 6-6" />, 18)}</span>
      </button>
      <div className="su-fold-body">
        <div style={{ overflow: 'hidden', minHeight: 0 }}>
          <div style={{ padding: '2px 18px 18px' }}>{children}</div>
        </div>
      </div>
    </div>
  );
}
