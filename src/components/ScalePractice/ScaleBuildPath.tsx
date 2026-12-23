import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playRun } from '../../utils/audioPlayback';
import { BuildRound } from '../Practice/BuildRound';
import { StagePath } from '../Practice/path';
import { STAGES, makeRound, mistaken } from './buildRound';

// ── Building scales ──────────────────────────────────────────────────────────
// One octave of a scale with notes missing, up to a whole scale from its name.

export function ScaleBuildPath({ desktop }: { desktop?: boolean }) {
  const he = useLang().lang === 'he';
  const { neck, bass } = useSetup();
  return <StagePath stages={STAGES} store="scaleup_build_scales" desktop={desktop}
    title={he ? 'מה חסר בסולם?' : 'What is missing?'} intro={he ? 'בוחרים את התו שמשלים את הסולם.' : 'Pick the note that completes the scale.'}
    round={props => <BuildRound {...props} stages={STAGES} make={() => makeRound(STAGES[props.stage].id, neck)} mistaken={mistaken}
      sound={shape => playRun(shape, neck, bass, shape)} gap={2700} notIn={he ? 'לא בסולם' : 'is not in it'} row="notes" />} />;
}
