import type { ReactNode } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { fretToNote } from '../../utils/musicTheory';
import { formatChordName } from '../../utils/chordIdentifier';
import { withoutBass } from '../../utils/chordVoicings';
import type { Swap } from '../../utils/chordSwaps';
import { TextBtn } from '../ChordBuilder/Stage';
import { buildChromaColorMap } from '../ChordBuilder/chordColors';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { Sheet } from '../Workspace/Sheet';
import { TopButton } from './ChordActions';
import { fitFrame, fitText } from './fitFrame';

// The window over one chord: the same chord in other colours. A tap plays one;
// `chosen` is what stands there now. The frame says how a colour sits with the
// rest of the song, from green to red.

export function SwapSheet({ name, hint, options, chosen, onPick, onBack, onAdd, onClose }: {
  name: string;
  hint?: ReactNode;
  options: Swap[];
  chosen: string | null;
  onPick: (s: Swap) => void;
  /** null: nothing to go back to yet; the button keeps its place, dimmed. */
  onBack?: (() => void) | null;
  /** By key: takes the colour chosen here, or the chord as it is, to the song. */
  onAdd?: () => void;
  onClose: () => void;
}) {
  const he = useLang().lang === 'he';
  const { tuning } = useSetup();
  return (
    <Sheet onClose={onClose} maxWidth={440} title={<>{he ? 'לגוון את ' : 'Vary '}<bdi dir="ltr" className="gc-notation">{formatChordName(name)}</bdi></>}>
      {hint && <span style={{ fontSize: 14, color: T.textMuted }}>{hint}</span>}
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {options.map(s => {
          const on = chosen === s.name;
          const colors = buildChromaColorMap(withoutBass(s.name));
          return (
            <button key={s.name} aria-pressed={on} aria-label={formatChordName(s.name) + fitText(s.fit, he)} onClick={() => onPick(s)} className="gc-no-bar"
              style={{
                borderRadius: 18, padding: '10px 6px', minWidth: 0, color: T.text, background: on ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.06)',
                boxShadow: fitFrame(s.fit) ?? (on ? `inset 0 0 0 2px ${T.text}` : undefined), transition: 'background 200ms ease, box-shadow 200ms ease', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
              }}>
              <span className="gc-notation" style={{ fontSize: s.name.length > 6 ? 15 : 18, fontWeight: 700, lineHeight: '24px', whiteSpace: 'nowrap' }}>{formatChordName(s.name)}</span>
              <MiniFretboard voicing={s.shape} tuning={tuning.notes} plain position
                dotColors={s.shape.map(p => colors.get(Note.chroma(fretToNote(p.string, p.fret, tuning.notes)) ?? -1) ?? T.secondary)} />
            </button>
          );
        })}
      </div>
      {onBack !== undefined && (
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -10 }}>
          <TextBtn disabled={!onBack} onClick={() => onBack?.()}><span>{he ? 'חזרה למקור' : 'Back to the original'}</span></TextBtn>
        </div>
      )}
      {onAdd && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <TopButton onClick={onAdd} glyph={<path d="M12 5v14M5 12h14" />}>{he ? 'הוספה לשיר שלי' : 'Add to my song'}</TopButton>
        </div>
      )}
    </Sheet>
  );
}
