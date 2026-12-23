import type { ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { PlayButton, icon } from '../ChordBuilder/Stage';

/** The top of every tool that holds the player's chords: Play, and beside it a
 *  button just like it that opens the chords for a change. Its width stays put
 *  when the word on it changes. */
export function ChordActions({ playing, onPlay, open, onToggle, edit }: {
  playing: boolean; onPlay: () => void; open: boolean; onToggle: () => void;
  /** The chords can be taken out there too, not only added. */
  edit?: boolean;
}) {
  const he = useLang().lang === 'he';
  return (
    <TopActions>
      <PlayButton onPlay={onPlay} label={playing ? (he ? 'עצירה' : 'Stop') : (he ? 'נגנו' : 'Play')} />
      <TopButton onClick={onToggle} expanded={open} minWidth={edit ? 176 : 166}
        glyph={open ? undefined : edit ? <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /> : <path d="M12 5v14M5 12h14" />}>
        {open ? (he ? 'סיום' : 'Done') : edit ? (he ? 'עריכת אקורדים' : 'Edit chords') : (he ? 'הוספת אקורד' : 'Add chord')}
      </TopButton>
    </TopActions>
  );
}

export const TopActions = ({ children }: { children: ReactNode }) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>{children}</div>
);

/** A white pill the size of Play. */
export function TopButton({ onClick, glyph, expanded, minWidth, children }: { onClick: () => void; glyph?: ReactNode; expanded?: boolean; minWidth?: number; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-expanded={expanded} className="gc-no-bar"
      style={{ height: 50, minWidth, padding: '0 22px 0 18px', borderRadius: 25, background: T.text, color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 17, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {glyph && icon(glyph, 17)}{children}
    </button>
  );
}
