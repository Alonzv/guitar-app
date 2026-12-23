import React, { useEffect, useState } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { savedReharms } from '../../services/workspace';
import type { SavedReharm } from '../../services/types';
import { requestNavigate } from '../../services/navigate';
import { fromNames, swappedChords } from '../../utils/chordLists';
import { useSetup } from '../../utils/setup';
import { exportMidi } from '../../utils/midiExport';
import { ItemMenu } from './ItemMenu';
import { EmptyState, Loading, RenameDialog, Tile, Tag, ChordLine } from './shared';
import { formatChordName } from '../../utils/chordIdentifier';
import { matches, formatDate, libWords, TILE_GRID, TILE_GRID_DESKTOP } from './library';

export const ReharmsSection: React.FC<{ desktop?: boolean; query?: string; onCount?: (n: number) => void }> = ({ desktop, query, onCount }) => {
  const { user } = useAuth();
  const { lang } = useLang();
  const he = lang === 'he';
  const w = libWords(he);
  const { tuning } = useSetup();
  const [items, setItems]       = useState<SavedReharm[]>([]);
  const [loading, setLoading]   = useState(true);
  const [renaming, setRenaming] = useState<SavedReharm | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    savedReharms.list(user.id)
      .then(setItems)
      .catch(e => console.warn('load saved_reharms', e))
      .finally(() => setLoading(false));
  }, [user]);

  // Report the count to the Library's filter pills.
  useEffect(() => { if (!loading) onCount?.(items.length); }, [items, loading, onCount]);

  if (loading) return <Loading />;
  if (items.length === 0) return (
    <EmptyState title={he ? 'עוד אין גיוונים' : 'No chord variations yet'}
      hint={he ? 'החליפו אקורד בשיר שלכם ושמרו, והוא יופיע כאן.' : 'Swap a chord in your song and save it to see it here.'} />
  );

  const open = (it: SavedReharm) => {
    const { swaps, chords } = it.result;
    const old = chords?.length === it.original.length ? chords : [];
    swappedChords.set(fromNames(it.original, tuning.notes).map((c, i) => {
      const swap = swaps ? swaps[i]?.swap : old[i];
      return { ...c, swap: swap && swap !== c.chord.name ? swap : undefined, lead: swaps?.[i]?.lead };
    }));
    requestNavigate({ stop: 'chord-variations', sub: 'song' });
  };

  const remove = async (it: SavedReharm) => {
    if (!confirm(w.confirmDelete(it.name))) return;
    await savedReharms.remove(it.id);
    setItems(prev => prev.filter(x => x.id !== it.id));
  };

  const duplicate = async (it: SavedReharm) => {
    if (!user) return;
    const copy = await savedReharms.duplicate(user.id, it);
    setItems(prev => [copy, ...prev]);
  };

  const doRename = async (name: string) => {
    if (!renaming) return;
    await savedReharms.rename(renaming.id, name);
    setItems(prev => prev.map(x => x.id === renaming.id ? { ...x, name } : x));
    setRenaming(null);
  };

  const openL = he ? 'פתיחה' : 'Open';
  const shown = items.filter(it => matches(`${it.name} ${it.genre ?? ''} ${it.original.join(' ')} ${(it.result?.chords ?? []).join(' ')}`, query));
  if (!shown.length) return <EmptyState title={w.noMatchTitle} hint={w.noMatchHint} />;


  return (
    <div style={desktop ? TILE_GRID_DESKTOP : TILE_GRID}>
      {shown.map(it => (
        <Tile key={it.id} type={he ? 'גיוון אקורדים' : 'Chord variation'} name={it.name} date={formatDate(it.updated_at, he)}
          action={{ label: openL, onClick: () => open(it) }}
          menu={<ItemMenu items={[
            { label: openL, onClick: () => open(it) },
            { label: w.rename,         onClick: () => setRenaming(it) },
            { label: w.duplicate,      onClick: () => duplicate(it) },
            { label: w.midi,    onClick: () => exportMidi(it.result.chords, it.name) },
            { label: w.del,         onClick: () => remove(it), danger: true },
          ]} />}>
          {/* Original → new */}
          <ChordLine chords={it.original.map(formatChordName)} strong={false} />
          <ChordLine chords={(it.result?.chords ?? []).map(formatChordName)} />
          {(it.genre || it.tension != null) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {it.genre && <Tag>{it.genre}</Tag>}
              {it.tension != null && <Tag>{he ? `מתח ${it.tension}` : `Tension ${it.tension}`}</Tag>}
            </div>
          )}
        </Tile>
      ))}

      {renaming && (
        <RenameDialog initial={renaming.name} onSave={doRename} onCancel={() => setRenaming(null)} />
      )}
    </div>
  );
};

