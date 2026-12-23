import { useState } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { prettyNote } from '../../utils/dotLabels';
import { previewChordName } from '../../utils/previewSound';
import { Chips } from '../ChordBuilder/Stage';

// Pick a chord by root and type and add it to a list (Voice Leading, Chord
// Variations). Every tap is heard.

const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KINDS = [
  { id: 'M', label: 'Major' }, { id: 'm', label: 'Minor' },
  { id: '7', label: '7' }, { id: 'maj7', label: 'maj7' }, { id: 'm7', label: 'm7' },
  { id: 'sus4', label: 'sus4' }, { id: 'dim', label: 'dim' },
];
/** For a list where a 6 matters as much as a 7. */
const MORE = [{ id: '6', label: '6' }, { id: 'm6', label: 'm6' }, { id: 'm7b5', label: 'm7♭5' }, { id: '9', label: '9' }];
const nameFor = (r: string, k: string) => r + (k === 'M' ? '' : k);

export function AddChord({ onAdd, more }: { onAdd: (name: string) => void; more?: boolean }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const [root, setRoot] = useState('C');
  const [kind, setKind] = useState('M');
  return (
    <div className="su-in" style={{ borderRadius: 26, background: T.bgCard, padding: 18, display: 'flex', flexDirection: 'column', gap: 16, width: '100%', boxSizing: 'border-box' }}>
      <Chips label={he ? 'אקורד' : 'Chord'} cols={6} value={root} onChange={r => { setRoot(r); previewChordName(nameFor(r, kind)); }}
        items={ROOTS.map(r => ({ id: r, label: prettyNote(r) }))} />
      <Chips label={he ? 'סוג' : 'Type'} value={kind} onChange={k => { setKind(k); previewChordName(nameFor(root, k)); }}
        items={(more ? [...KINDS, ...MORE] : KINDS).map(k => ({ id: k.id, label: k.label }))} />
      <button onClick={() => onAdd(nameFor(root, kind))} className="su-primary gc-no-bar" style={{ height: 48 }}>
        {/* one span: a flex button drops the space between separate pieces */}
        <span>{he ? 'הוספת ' : 'Add '}<bdi dir="ltr" className="gc-notation">{prettyNote(root) + (kind === 'M' ? '' : kind.replace('b', '♭'))}</bdi></span>
      </button>
    </div>
  );
}
