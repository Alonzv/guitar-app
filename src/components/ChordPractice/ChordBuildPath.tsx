import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playChord } from '../../utils/audioPlayback';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import { BuildRound } from '../Practice/BuildRound';
import { StagePath } from '../Practice/path';
import { STAGES, makeRound, mistaken } from './buildRound';

// ── Building chords ──────────────────────────────────────────────────────────
// A chord with a note missing, up to a whole chord from its name.

export function ChordBuildPath({ desktop }: { desktop?: boolean }) {
  const he = useLang().lang === 'he';
  const { neck, bass } = useSetup();
  const { openFreqs } = (bass ? BASS_TUNINGS : TUNINGS)[0];
  return <StagePath stages={STAGES} store="scaleup_build_chords" desktop={desktop}
    title={he ? 'מה חסר באקורד?' : 'What is missing?'} intro={he ? 'בוחרים את התו שמשלים את האקורד.' : 'Pick the note that completes the chord.'}
    round={props => <BuildRound {...props} stages={STAGES} make={() => makeRound(STAGES[props.stage].id, neck)} mistaken={mistaken}
      sound={shape => playChord(shape, openFreqs)} gap={bass ? 2000 : 1500} notIn={he ? 'לא באקורד' : 'is not in it'} row="degrees" />} />;
}
