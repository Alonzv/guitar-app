import type { ReactNode } from 'react';
import { Note } from '@tonaljs/tonal';
import { useLang } from '../../contexts/LanguageContext';
import { prettyNote } from '../../utils/dotLabels';
import { KEY_ROOTS, keyRoot, type Key } from '../../utils/melodyChords';
import { Chips } from '../ChordBuilder/Stage';
import { Sheet } from '../Workspace/Sheet';

/** "C מז׳ור" */
export function KeyName({ value }: { value: Key }) {
  const he = useLang().lang === 'he';
  return <><bdi dir="ltr" className="gc-notation">{prettyNote(value.root)}</bdi> {he ? (value.minor ? 'מינור' : 'מז׳ור') : value.minor ? 'minor' : 'major'}</>;
}

/** The small window a key is chosen in. */
export function KeySheet({ title, value, onChange, onClose, children }: { title: string; value: Key; onChange: (k: Key) => void; onClose: () => void; children?: ReactNode }) {
  const he = useLang().lang === 'he';
  return (
    <Sheet onClose={onClose} maxWidth={440} title={title}>
      <Chips label={he ? 'צליל בסיס' : 'Root'} cols={6} value={String(KEY_ROOTS.findIndex(r => Note.chroma(r) === Note.chroma(value.root)))}
        onChange={i => onChange({ root: keyRoot(Number(i), value.minor), minor: value.minor })}
        items={KEY_ROOTS.map((_, i) => ({ id: String(i), label: prettyNote(keyRoot(i, value.minor)) }))} />
      <Chips label={he ? 'סוג' : 'Type'} cols={2} value={value.minor ? 'minor' : 'major'}
        onChange={t => onChange({ root: keyRoot(Note.chroma(value.root) ?? 0, t === 'minor'), minor: t === 'minor' })}
        items={[{ id: 'major', label: he ? 'מז׳ור' : 'Major' }, { id: 'minor', label: he ? 'מינור' : 'Minor' }]} />
      {children}
    </Sheet>
  );
}
