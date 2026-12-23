import type { CSSProperties } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { fretToNote } from '../../utils/musicTheory';
import { formatChordName } from '../../utils/chordIdentifier';
import type { Swap, Swaps } from '../../utils/chordSwaps';
import { TextBtn } from '../ChordBuilder/Stage';
import { buildChromaColorMap } from '../ChordBuilder/chordColors';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { Sheet } from '../Workspace/Sheet';

// The window over one chord: what can stand in its place, what leads into it,
// and the same chord with another colour. A tap plays it; `on` marks what is
// chosen.

const card = (on: boolean): CSSProperties => ({
  borderRadius: 18, padding: '10px 6px', minWidth: 0, color: T.text, background: on ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
  boxShadow: on ? `inset 0 0 0 2px ${T.text}` : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
});

export function SwapSheet({ name, now, options, chosen, lead, onChord, onLead, onBack, onClose }: {
  /** The chord asked about, and what stands there now. */
  name: string; now: string;
  options: Swaps;
  chosen: string | null;
  lead: string | null;
  onChord: (s: Swap) => void;
  onLead: (s: Swap) => void;
  onBack?: () => void;
  onClose: () => void;
}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning } = useSetup();
  const chord = (n: string) => <bdi dir="ltr" className="gc-notation">{formatChordName(n)}</bdi>;

  const row = (title: React.ReactNode, items: Swap[], on: string | null, pick: (s: Swap) => void) => items.length > 0 && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{title}</span>
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(3, items.length)}, minmax(0, 1fr))`, gap: 8 }}>
        {items.map(s => {
          const colors = buildChromaColorMap(s.name.replace(/\/[A-G][b#]?$/, ''));
          return (
            <button key={s.name} aria-pressed={on === s.name} onClick={() => pick(s)} className="gc-no-bar" style={card(on === s.name)}>
              <span className="gc-notation" style={{ fontSize: s.name.length > 5 ? 15 : 18, fontWeight: 700, lineHeight: '24px', whiteSpace: 'nowrap' }}>{formatChordName(s.name)}</span>
              <MiniFretboard voicing={s.shape} tuning={tuning.notes} plain
                dotColors={s.shape.map(p => colors.get(Note.chroma(fretToNote(p.string, p.fret, tuning.notes)) ?? -1) ?? T.secondary)} />
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Sheet onClose={onClose} maxWidth={440} title={<>{he ? 'לגוון את ' : 'Vary '}{chord(name)}</>}>
      {row(he ? 'אקורד אחר במקומו' : 'Another chord in its place', options.instead, chosen, onChord)}
      {row(<>{he ? 'רגע לפניו, מוביל אל ' : 'Just before it, leading to '}{chord(now)}</>, options.leading, lead, onLead)}
      {row(he ? 'אותו אקורד, צבע אחר' : 'The same chord, another colour', options.color, chosen, onChord)}
      {onBack && (
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -10 }}>
          <TextBtn onClick={onBack}><span>{he ? 'חזרה למקור' : 'Back to the original'}</span></TextBtn>
        </div>
      )}
    </Sheet>
  );
}
