import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playChord, silence } from '../../utils/audioPlayback';
import { INTERVALS } from '../../utils/intervals';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import type { FretPosition } from '../../types/music';
import { T } from '../../theme';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import type { DotText } from '../ChordBuilder/chordFormula';
import { BigShape } from '../ChordBuilder/Stage';
import { AnswerTile, Ask, WhiteButton } from '../Practice/kit';
import { HeardCard, NeckStage, RoundEnd, RoundTop, StagePath, type RoundProps } from '../Practice/path';
import { useRound, useSequence } from '../Practice/useRound';
import { ltr } from '../Practice/stages';
import { STAGES, makeRound, slotOf, step, type Option, type Question } from './buildRound';

// ── Building chords ──────────────────────────────────────────────────────────
// A chord on the neck with a question mark where a note is missing; which note is
// it? The rules and screens are those of the ear paths. Nothing sounds until the
// answer: here the chord is worked out, and then heard.

export function ChordBuildPath({ desktop }: { desktop?: boolean }) {
  const he = useLang().lang === 'he';
  return <StagePath stages={STAGES} store="scaleup_build_chords" desktop={desktop}
    title={he ? 'מה חסר באקורד?' : 'What is missing?'} intro={he ? 'בוחרים את התו שמשלים את האקורד.' : 'Pick the note that completes the chord.'}
    round={props => <Round {...props} />} />;
}

function Round({ stage, desktop, onFinish, onStart, onLeave }: RoundProps) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { neck, bass } = useSetup();
  const tuning = (bass ? BASS_TUNINGS : TUNINGS)[0];   // the neck the shapes are learned on
  const { id, name } = STAGES[stage];

  const { q, of, again, last, marks, missed, over, score, answer, next } = useRound<Question, string>(() => makeRound(id, neck), onFinish);
  /** The tones put in so far, and the note that was not one of them. */
  const [filled, setFilled] = useState<number[]>([]);
  const [wrong, setWrong] = useState<Option | null>(null);
  const done = filled.length === q.missing.length, answered = done || !!wrong;

  const { sounding, run, hush } = useSequence();
  useEffect(() => silence, []);
  const play = (shapes: FretPosition[][], wait = 0) => run(shapes.map(shape => () => playChord(shape, tuning.openFreqs)), bass ? 2000 : 1500, wait);

  const answers = useRef<HTMLDivElement>(null);
  const right = q.tones.map(t => t.pos);
  const pick = (o: Option) => {
    if (answered) return;
    // A whole chord can be put together in any order.
    const tone = q.missing.find(i => q.tones[i].semis === o.semis && !filled.includes(i));
    if (tone == null) {
      setWrong(o);
      answer(false, answers.current, [`${q.name}: ${q.tones.map(t => t.note).join(' ')}`]);
      play([mistaken(q, o).shape, right], 450);
      return;
    }
    const now = [...filled, tone];
    setFilled(now);
    if (now.length < q.missing.length) return;
    answer(true, answers.current, []);
    play([right], 200);
  };
  const go = () => {
    hush(); silence();
    if (next()) { setFilled([]); setWrong(null); }
  };

  const top = <RoundTop marks={marks} of={of} over={over} onLeave={onLeave} />;
  if (over) return <>{top}<RoundEnd stages={STAGES} stage={stage} score={score} mixed={[...new Set(missed)].slice(0, 3).map(ltr)} desktop={desktop} onStart={onStart} /></>;

  const known = (i: number) => answered || !q.missing.includes(i) || filled.includes(i);
  const slot = wrong ? slotOf(q.tones.map(t => t.semis), q.missing, wrong.semis) : 0;
  const whole = q.missing.length > 1;   // any order goes, so there is no one note it should have been
  const cards = wrong && [
    { note: wrong.note, label: he ? 'בחרתם' : 'You chose', ...mistaken(q, wrong) },
    { note: whole ? q.name : q.tones[slot].note, label: he ? 'זה היה' : 'It was', shape: right, texts: q.tones as DotText[] },
  ];

  return (
    <>
      {top}
      <Ask desktop={desktop} size={desktop ? 40 : 32}
        title={!answered ? <bdi dir="ltr">{q.asked}</bdi> : done ? (he ? 'נכון!' : 'Right!') 
          : whole ? <><bdi dir="ltr">{wrong?.note}</bdi> {he ? 'לא באקורד' : 'is not in it'}</>
          : <>{he ? 'זה היה' : 'It was'} <bdi dir="ltr">{q.tones[slot].note}</bdi></>}
        kicker={answered ? <bdi dir="ltr">{q.name}</bdi> : again ? (he ? 'עוד הזדמנות' : 'Another chance') : name[lang]}
        line={
          <span dir="ltr" style={{ display: 'inline-flex', gap: 18, fontSize: 17, fontWeight: 600 }}>
            {q.tones.map((t, i) => (
              <span key={i}>{t.degree} <span style={{ display: 'inline-block', minWidth: 22, textAlign: 'start', color: T.text }}>{known(i) ? t.note : '?'}</span></span>
            ))}
          </span>
        } />

      <NeckStage after={!cards ? null : (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          {cards.map((c, i) => (
            <HeardCard key={i} name={c.note} shape={c.shape} texts={c.texts} colors={colorsOf(q, k => k === slot)} label={c.label}
              tuning={tuning.notes} from={q.from} to={q.to} lit={sounding === i} wrong={i === 0} wrongAt={slot} onPlay={() => play([c.shape])} />
          ))}
        </div>
      )} before={
        <BigShape voicing={right} name={null}>
          <MiniFretboard voicing={right} tuning={tuning.notes} from={q.from} to={q.to} showStringLabels showFretNumbers hideFretLabel
            texts={q.tones.map((t, i) => (known(i) ? t : { degree: '?', note: '?' }))}
            dotColors={colorsOf(q, i => q.missing.includes(i), known)} />
        </BigShape>
      } />

      <div ref={answers} dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {q.options.map(o => {
          const tone = q.missing.find(i => q.tones[i].semis === o.semis);
          return (
            <AnswerTile key={o.note} height={64} size={20} disabled={answered || (tone != null && filled.includes(tone))} onClick={() => pick(o)}
              state={tone != null && known(tone) ? 'right' : wrong === o ? 'wrong' : 'idle'}>{o.note}</AnswerTile>
          );
        })}
      </div>

      {/* Its room is kept, so the answer moves nothing. */}
      <div style={{ display: 'flex', justifyContent: 'center', visibility: answered ? undefined : 'hidden' }}>
        <WhiteButton onClick={go} minWidth={176}>{!last ? (he ? 'הבא' : 'Next') : (he ? 'לסיכום' : 'See how it went')}</WhiteButton>
      </div>
    </>
  );
}

/** The root in its own colour, the notes asked for bright, the rest quiet. */
const colorsOf = (q: Question, bright: (i: number) => boolean, known: (i: number) => boolean = () => true) =>
  q.tones.map((t, i) => (t.semis === 0 && known(i) ? T.primary : bright(i) ? T.secondary : T.coral));

/** The chord with the wrong note in it, where it would be on the same string. */
function mistaken(q: Question, picked: Option): { shape: FretPosition[]; texts: DotText[] } {
  const slot = slotOf(q.tones.map(t => t.semis), q.missing, picked.semis);
  return {
    shape: q.tones.map((t, i) => (i === slot ? { ...t.pos, fret: t.pos.fret + step(t.semis, picked.semis) } : t.pos)),
    texts: q.tones.map((t, i) => (i === slot ? { degree: INTERVALS[picked.semis].degree, note: picked.note } : t)),
  };
}
