import { useState, useEffect, useCallback } from 'react';
import type { Tuning } from '../../types/music';
import type { VoicingMode, StringGroup } from '../../utils/voicingPaths';
import { TUNINGS } from '../../utils/musicTheory';
import { reharmonizeChords, useChordList } from '../../utils/chordLists';
import { ReharmonizeTab } from './ReharmonizeTab';
import { MelodyHarmonizerTab } from './MelodyHarmonizerTab';
import { consumePendingVoicings, subscribeVoicingsHandoff, type VoicingsHandoff } from '../../services/handoff';

// ── VOICINGS container ───────────────────────────────────────────────────────
// Hosts the two remaining Voicings tools: Harmonize (self-contained) and
// Reharm (needs a progression + neck filters, built here). The old "Paths" and
// its Voice Leading isolator were removed — Voice Leading Studio supersedes
// them and lives as its own top-level sub-tab.

type VoicingsSub = 'harmonizer' | 'reharmonize';

interface Props {
  tuning?: Tuning;
  activeSub?: VoicingsSub;
  desktop?: boolean;
}

// ════════════════════════════════════════════════════════════════════════════
export function VoicingsTab({ tuning = TUNINGS[0], activeSub, desktop }: Props) {
  const chords = useChordList(reharmonizeChords).map(c => c.chord.name);
  const setChords = useCallback((names: string[]) => reharmonizeChords.setNames(names, tuning.notes), [tuning]);

  // Neck filters — shared with ReharmonizeTab
  const [mode,        setMode]        = useState<VoicingMode>('full');
  const [stringGroup, setStringGroup] = useState<StringGroup>('all');

  // ── Library handoff (Open in Reharm) ──────────────────────────────────────
  // Restores a saved progression + filters and seeds the saved AI result
  // (passed down to ReharmonizeTab so no API call is needed).
  const [reharmSeed, setReharmSeed] = useState<VoicingsHandoff['reharm'] | null>(null);

  const applyVoicingsHandoff = useCallback((h: VoicingsHandoff) => {
    setChords(h.chords);
    if (h.settings?.mode)        setMode(h.settings.mode as VoicingMode);
    if (h.settings?.stringGroup) setStringGroup(h.settings.stringGroup as StringGroup);
    setReharmSeed(h.reharm ?? null);
  }, [setChords]);

  useEffect(() => {
    const p = consumePendingVoicings();
    if (p) applyVoicingsHandoff(p);
    return subscribeVoicingsHandoff(() => {
      const q = consumePendingVoicings();
      if (q) applyVoicingsHandoff(q);
    });
  }, [applyVoicingsHandoff]);

  // Sub-tab. Always driven by the shell's Segment — there is no internal bar.
  const subTab: VoicingsSub = activeSub ?? 'reharmonize';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {subTab === 'harmonizer' && (
        <MelodyHarmonizerTab tuning={tuning} desktop={desktop} />
      )}

      {subTab === 'reharmonize' && (
        <ReharmonizeTab
          chords={chords}
          onChordsChange={setChords}
          mode={mode}
          setMode={setMode}
          stringGroup={stringGroup}
          setStringGroup={setStringGroup}
          tuning={tuning}
          desktop={desktop}
          restored={reharmSeed}
          onRestoredConsumed={() => setReharmSeed(null)}
        />
      )}
    </div>
  );
}
