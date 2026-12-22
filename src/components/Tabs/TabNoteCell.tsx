import { T } from '../../theme';

// ── Shared tab-grid cell ──────────────────────────────────────────────────────
// The single source of truth for how one tab cell (fret number + technique
// marks + hover/selection feedback) is drawn. Used by BOTH the Tab Builder
// and the Melody Harmonizer so the two editors can never drift apart again.
//
// Layout contract: the parent renders a flex row of these cells (plus its own
// string label / bar-line separators); each cell is a fixed cw×ch box with
// the string line through its vertical center.

export interface TabCellData {
  fret: string;
  tech?: string; // 'h' | 'p' | '/' | '\\' | 'b' | '~'
}

interface Props {
  cell: TabCellData;
  cw: number;
  ch: number;
  fs: number;
  circleD: number;
  isSel?: boolean;
  isHov?: boolean;
  editable?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  /** Highlighter square drawn behind the note (the playhead). */
  markColor?: string;
  /** Fret number colour (harmoniser: grey for what was added to the melody). */
  fretColor?: string;
  /** A quick note leading into this one, drawn small on its left. */
  lead?: number;
  /** A stressed note: > above it. */
  accent?: boolean;
  /** "string-col" — lets the Tab Writer find the cell to animate. */
  cellId?: string;
}

export function TabNoteCell({
  cell, cw, ch, fs, circleD,
  isSel = false, isHov = false, editable = false,
  onClick, onMouseEnter,
  markColor, fretColor, lead, accent = false, cellId,
}: Props) {
  return (
    <div
      data-tabcell={cellId}
      // onClick isn't gated on `editable`: a read-only view may still take taps.
      onClick={onClick}
      onMouseEnter={editable ? onMouseEnter : undefined}
      style={{
        width: cw, height: ch, flexShrink: 0, position: 'relative',
        cursor: editable || onClick ? 'pointer' : 'default',
      }}
    >
      {/* String line through vertical center — an ink hairline */}
      <div style={{
        position: 'absolute', top: '50%', left: 0, right: 0, height: 0,
        borderTop: `1px solid ${T.text}`,
        pointerEvents: 'none',
      }} />

      {/* Hover / playhead: a hairline square */}
      {isHov && !isSel && (
        <div style={{
          position: 'absolute', width: circleD, height: circleD,
          background: T.hairline,
          top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
        }} />
      )}

      {/* The cursor — the one cobalt cell */}
      {isSel && (
        <div className="su-tab-cursor" style={{
          position: 'absolute', width: circleD, height: circleD,
          background: T.primary,
          top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
        }} />
      )}

      {/* Highlighter behind the note */}
      {markColor && cell.fret !== '' && (
        <div style={{
          position: 'absolute', width: circleD, height: circleD, background: markColor,
          top: '50%', left: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none',
        }} />
      )}

      {/* The quick note before it */}
      {lead != null && (
        <span style={{
          position: 'absolute', top: '50%', left: 0, transform: 'translate(-50%, -50%)',
          fontSize: Math.max(9, fs - 3), fontFamily: 'var(--gc-mono)', fontWeight: 600, color: T.textMuted,
          background: T.bgDeep, padding: '0 1px', lineHeight: 1, zIndex: 1, pointerEvents: 'none',
        }}>{lead}</span>
      )}

      {accent && (
        <span style={{
          position: 'absolute', top: -6, left: '50%', transform: 'translateX(-50%)', fontSize: fs, fontFamily: 'var(--gc-mono)',
          fontWeight: 700, color: T.text, lineHeight: 1, zIndex: 2, pointerEvents: 'none',
        }}>&gt;</span>
      )}

      {/* Fret number */}
      {cell.fret !== '' && (
        <span className="su-tab-fret" style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          fontSize: fs, fontFamily: 'var(--gc-mono)',
          fontWeight: 600,
          color: isSel ? T.onPrimary : fretColor ?? T.text,
          // The number breaks the string line, as on a printed tab.
          background: isSel || isHov || markColor ? 'transparent' : T.bgDeep, padding: '0 1px',
          lineHeight: 1, zIndex: 1,
        }}>
          {cell.fret}
        </span>
      )}

      {/* Technique marks */}
      {(cell.tech === '/' || cell.tech === '\\') && (
        <span style={{
          position: 'absolute', top: '50%', right: 0,
          transform: 'translate(50%, -50%)',
          fontSize: Math.round(fs * 1.5), fontFamily: 'var(--gc-mono)',
          fontWeight: 400, color: T.textMuted,
          lineHeight: 1, zIndex: 2, pointerEvents: 'none',
        }}>
          {cell.tech}
        </span>
      )}
      {(cell.tech === 'h' || cell.tech === 'p') && (
        <span style={{
          position: 'absolute', top: -2, right: 0,
          transform: 'translateX(50%)',
          fontSize: Math.round(fs * 1.1), fontFamily: 'var(--gc-mono)',
          fontWeight: 400, fontStyle: 'italic', color: T.textMuted,
          lineHeight: 1, zIndex: 2, pointerEvents: 'none',
        }}>
          {cell.tech}
        </span>
      )}
      {cell.tech === 'b' && (
        <svg
          width={Math.round(cw * 0.7)} height={Math.round(ch * 0.32)}
          viewBox="0 0 20 8"
          style={{
            position: 'absolute', top: 0, right: 0,
            transform: 'translateX(50%)',
            zIndex: 2, pointerEvents: 'none',
          }}>
          <path d="M 1 7 Q 10 -3 19 7" fill="none"
            stroke="currentColor" strokeWidth="1.6"
            strokeLinecap="square" style={{ color: T.textMuted }} />
        </svg>
      )}
      {cell.tech === '~' && (
        <svg
          width={Math.round(cw * 0.8)} height={Math.round(ch * 0.24)}
          viewBox="0 0 24 6"
          style={{
            position: 'absolute', top: 2, right: 0,
            transform: 'translateX(60%)',
            zIndex: 2, pointerEvents: 'none',
          }}>
          <path d="M 1 3 Q 3.75 -2 6.5 3 T 12 3 T 17.5 3 T 23 3" fill="none"
            stroke="currentColor" strokeWidth="1.6" style={{ color: T.textMuted }} />
        </svg>
      )}
    </div>
  );
}
