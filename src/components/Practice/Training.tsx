import { useLang } from '../../contexts/LanguageContext';
import { Segment } from '../ChordBuilder/Stage';
import { ChordsPracticeTab } from '../ChordPractice/ChordsPracticeTab';
import { ScalesPracticeTab } from '../ScalePractice/ScalesPracticeTab';
import { EarTrainingTab } from '../EarTraining/EarTrainingTab';

// ── Training ─────────────────────────────────────────────────────────────────
// One tool, three kinds of training: write the notes of a chord, write the
// notes of a scale, or name what you hear. Everything by ear lives in the Ear
// tab, where one more choice says what is played.

export type Heard = 'intervals' | 'chords' | 'scales';

export function Training({ view, heard, onHeard, desktop }: {
  view: string; heard: Heard; onHeard: (h: Heard) => void; desktop?: boolean;
}) {
  const he = useLang().lang === 'he';
  if (view === 'chords') return <ChordsPracticeTab key="write" mode="theory" desktop={desktop} />;
  if (view === 'scales') return <ScalesPracticeTab key="write" mode="theory" desktop={desktop} />;
  const lead = (
    <Segment label={he ? 'מה שומעים' : 'What you hear'} value={heard} onChange={onHeard} items={[
      { id: 'intervals' as Heard, label: he ? 'אינטרוולים' : 'Intervals' },
      { id: 'chords' as Heard, label: he ? 'אקורדים' : 'Chords' },
      { id: 'scales' as Heard, label: he ? 'סולמות' : 'Scales' },
    ]} />
  );
  if (heard === 'chords') return <ChordsPracticeTab key="hear" mode="ear" lead={lead} desktop={desktop} />;
  if (heard === 'scales') return <ScalesPracticeTab key="hear" mode="ear" lead={lead} desktop={desktop} />;
  return <EarTrainingTab lead={lead} desktop={desktop} />;
}
