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
  { id: 'M', en: 'Major', he: 'מז׳ור' }, { id: 'm', en: 'Minor', he: 'מינור' },
  { id: '7', en: '7', he: '7' }, { id: 'maj7', en: 'maj7', he: 'maj7' }, { id: 'm7', en: 'm7', he: 'm7' },
  { id: 'sus4', en: 'sus4', he: 'sus4' }, { id: 'dim', en: 'dim', he: 'dim' },
];
/** For a list where a 6 matters as much as a 7. */
const MORE = [{ id: '6', en: '6', he: '6' }, { id: 'm6', en: 'm6', he: 'm6' }, { id: 'm7b5', en: 'm7♭5', he: 'm7♭5' }, { id: '9', en: '9', he: '9' }];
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
        items={(more ? [...KINDS, ...MORE] : KINDS).map(k => ({ id: k.id, label: k[lang] }))} />
      <button onClick={() => onAdd(nameFor(root, kind))} className="su-primary gc-no-bar" style={{ height: 48 }}>
        {/* one span: a flex button drops the space between separate pieces */}
        <span>{he ? 'הוספת ' : 'Add '}<bdi dir="ltr" className="gc-notation">{prettyNote(root) + (kind === 'M' ? '' : kind.replace('b', '♭'))}</bdi></span>
      </button>
    </div>
  );
}
