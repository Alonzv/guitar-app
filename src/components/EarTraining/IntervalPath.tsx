import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playOver } from '../../utils/audioPlayback';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import { INTERVALS } from '../../utils/intervals';
import type { FretPosition } from '../../types/music';
import { T } from '../../theme';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { rootColors } from '../ChordBuilder/chordColors';
import { BigShape } from '../ChordBuilder/Stage';
import { AnswerTile, Ask, WhiteButton, playGlyph } from '../Practice/kit';
import { HeardCard, NeckStage, RoundEnd, RoundTop, StagePath, type RoundProps } from '../Practice/path';
import { useRound, useSequence } from '../Practice/useRound';
import { times } from '../Practice/stages';
import { STAGES, chordOf, ltr, makeRound, optionsOf, type Question } from './intervalRound';

// ── Intervals by ear ─────────────────────────────────────────────────────────
// How far over the home note is the second one? The same screens and rules as
// chords by ear; the home note is on the neck from the start.

export function IntervalPath({ lead, desktop }: { lead?: ReactNode; desktop?: boolean }) {
  const he = useLang().lang === 'he';
  return <StagePath stages={STAGES} store="scaleup_ear_intervals" lead={lead} desktop={desktop}
    title={he ? 'מה המרחק?' : 'How far apart?'} intro={he ? 'שומעים תו, ומעליו תו נוסף.' : 'A note, and another one over it.'}
    round={props => <Round {...props} />} />;
}

const degree = (semis: number) => INTERVALS[semis].degree;

function Round({ stage, desktop, onFinish, onStart, onLeave }: RoundProps) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { neck, bass } = useSetup();
  const tuning = (bass ? BASS_TUNINGS : TUNINGS)[0].notes;   // the neck the intervals are learned on
  const options = optionsOf(stage);

  const { q, of, again, last, marks, missed, over, score, answer, next } =
    useRound<Question, { was: number; as: number }>(() => makeRound(stage, neck), onFinish);
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked != null, right = picked === q.semis;

  const { sounding, run, hush } = useSequence();
  /** `seen`: what is on the neck meanwhile, so its dots light up as they sound. */
  const play = (about: Question, which: number[], seen: 'home' | 'both', wait = 0) =>
    run(which.map(semis => () => playOver(about.shapes[semis], neck, bass, seen === 'home' ? 1 : 2)), 2000, wait);
  useEffect(() => { play(q, [q.semis], 'home', 350); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const answers = useRef<HTMLDivElement>(null);
  const pick = (semis: number) => {
    if (answered) return;
    setPicked(semis);
    const ok = semis === q.semis;
    answer(ok, answers.current, [{ was: q.semis, as: semis }]);
    // As with chords: a mistake is heard next to what it was, a right answer stays quiet.
    if (ok) hush(); else play(q, [semis, q.semis], 'both', 450);
  };
  const go = () => {
    const then = next();
    if (then) { setPicked(null); play(then, [then.semis], 'home', 150); } else hush();
  };

  const top = <RoundTop marks={marks} of={of} over={over} onLeave={onLeave} />;
  if (over) return <>{top}<RoundEnd stages={STAGES} stage={stage} score={score} mixed={confused(missed, he)} desktop={desktop} onStart={onStart} /></>;

  const big = (shape: FretPosition[], chord: string) => (
    <BigShape voicing={shape} name={chord}>
      <MiniFretboard voicing={shape} tuning={tuning} chord={chord} dotColors={rootColors(shape, chord, tuning)} from={q.from} to={q.to} showStringLabels showFretNumbers hideFretLabel />
    </BigShape>
  );
  const card = (semis: number, i: number) => (
    <HeardCard key={i} name={degree(semis)} shape={q.shapes[semis]} chord={chordOf(q.root, semis)} tuning={tuning} from={q.from} to={q.to}
      lit={sounding === i} wrong={i === 0} label={i === 0 ? (he ? 'בחרתם' : 'You chose') : (he ? 'זה היה' : 'It was')} onPlay={() => play(q, [semis], 'both')} />
  );

  return (
    <>
      {top}
      <Ask desktop={desktop} size={desktop ? 40 : 32}
        title={!answered ? (he ? 'מה המרחק?' : 'How far apart?') : right ? (he ? 'נכון!' : 'Right!') : <>{he ? 'זה היה' : 'It was'} <bdi dir="ltr">{degree(q.semis)}</bdi></>}
        kicker={answered ? <bdi dir="ltr">{INTERVALS[q.semis].en}</bdi> : again ? (he ? 'עוד הזדמנות' : 'Another chance') : STAGES[stage].name[lang]} />

      <NeckStage before={big(q.shapes[q.semis].slice(0, 1), chordOf(q.root, 7))}
        after={!answered ? null : right ? big(q.shapes[q.semis], chordOf(q.root, q.semis))
          : <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>{[picked, q.semis].map(card)}</div>} />

      <div ref={answers} dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length > 4 ? 3 : options.length}, minmax(0, 1fr))`, gap: 8 }}>
        {options.map(semis => (
          <AnswerTile key={semis} height={64} size={20} disabled={answered} onClick={() => pick(semis)}
            state={answered && semis === q.semis ? 'right' : picked === semis ? 'wrong' : 'idle'}>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
              {degree(semis)}
              <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: 0, whiteSpace: 'nowrap', color: answered && semis === q.semis ? T.onPrimary : T.textMuted }}>{INTERVALS[semis].en}</span>
            </span>
          </AnswerTile>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        {answered
          ? <WhiteButton key="next" onClick={go} minWidth={176}>{!last ? (he ? 'הבא' : 'Next') : (he ? 'לסיכום' : 'See how it went')}</WhiteButton>
          : <WhiteButton key="again" onClick={() => play(q, [q.semis], 'home')} icon={playGlyph} minWidth={176}>{he ? 'שוב' : 'Again'}</WhiteButton>}
      </div>
    </>
  );
}

/** What was taken for what, the two that happened most. */
function confused(missed: { was: number; as: number }[], he: boolean): string[] {
  const count = new Map<string, number>();
  for (const m of missed) { const k = `${m.was}>${m.as}`; count.set(k, (count.get(k) ?? 0) + 1); }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => {
    const [was, as] = k.split('>').map(x => ltr(degree(Number(x))));
    return he ? `${was} נשמע לכם כמו ${as} ${times(n, he)}` : `${was} sounded like ${as} ${times(n, he)}`;
  });
}
