import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { silence } from '../../utils/audioPlayback';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import type { FretPosition } from '../../types/music';
import { T } from '../../theme';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import type { DotText } from '../ChordBuilder/chordFormula';
import { BigShape } from '../ChordBuilder/Stage';
import { AnswerTile, Ask, WhiteButton } from './kit';
import { HeardCard, NeckStage, RoundEnd, RoundTop, type RoundProps } from './path';
import { useRound, useSequence } from './useRound';
import { ltr, type Stage } from './stages';
import type { BuildQuestion, Mistaken, Option } from './building';

// ── A round of completing ────────────────────────────────────────────────────
// A chord or a scale on the neck with a question mark where a note is missing;
// which note is it? Nothing sounds until the answer: here it is worked out, and
// then heard. The rules and screens are those of the ear paths.

interface Props<Q extends BuildQuestion> extends RoundProps {
  stages: Stage[]; make: () => Q[];
  mistaken: (q: Q, picked: Option) => Mistaken;
  sound: (shape: FretPosition[]) => void; /** From one shape to the next. */ gap: number;
  /** After a note that is not in it, when several were missing. */ notIn: string;
  /** Written under the name: the degrees with their notes, or the seven notes of a scale. */ row: 'degrees' | 'notes';
}

export function BuildRound<Q extends BuildQuestion>({ stages, stage, desktop, make, mistaken, sound, gap, notIn, row, onFinish, onStart, onLeave }: Props<Q>) {
  const { lang } = useLang();
  const he = lang === 'he';
  const tuning = (useSetup().bass ? BASS_TUNINGS : TUNINGS)[0].notes;   // the neck the shapes are learned on

  const { q, of, again, last, marks, missed, over, score, answer, next } = useRound<Q, string>(make, onFinish);
  /** The tones put in so far, and the note that was not one of them. */
  const [filled, setFilled] = useState<number[]>([]);
  const [wrong, setWrong] = useState<Option | null>(null);
  const done = filled.length === q.missing.length, answered = done || !!wrong;

  const { sounding, run, hush } = useSequence();
  useEffect(() => silence, []);
  const play = (shapes: FretPosition[][], wait = 0) => run(shapes.map(shape => () => sound(shape)), gap, wait);

  const answers = useRef<HTMLDivElement>(null);
  const right = q.tones.map(t => t.pos);
  const notes = row === 'notes' ? q.tones.slice(0, 7) : q.tones;   // a scale's octave is its root again
  const pick = (o: Option) => {
    if (answered) return;
    // Several can be put in in any order.
    const fits = q.missing.filter(i => q.tones[i].semis === o.semis && !filled.includes(i));
    if (!fits.length) {
      setWrong(o);
      answer(false, answers.current, [`${q.name}: ${notes.map(t => t.note).join(' ')}`]);
      play([mistaken(q, o).shape, right], 450);
      return;
    }
    const now = [...filled, ...fits];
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
  if (over) return <>{top}<RoundEnd stages={stages} stage={stage} score={score} mixed={[...new Set(missed)].slice(0, 3).map(ltr)} desktop={desktop} onStart={onStart} /></>;

  const known = (i: number) => answered || !q.missing.includes(i) || filled.includes(i);
  const mistake = wrong && mistaken(q, wrong);
  const several = q.missing.length > 1;   // then there is no one note it should have been
  const was = mistake && q.tones[mistake.slot].note;
  const cards = wrong && mistake && [
    { name: wrong.note, label: he ? 'בחרתם' : 'You chose', colors: colorsOf(mistake.texts), ...mistake },
    { name: several ? q.name : was!, label: he ? 'זה היה' : 'It was', shape: right, texts: q.tones as DotText[], colors: colorsOf(q.tones, i => i === mistake.slot), wrongAt: undefined },
  ];
  // Four side by side; more go in two even rows, or in one where there is room.
  const n = q.options.length, cols = n <= 6 ? n : n / 2;

  return (
    <>
      {top}
      <Ask desktop={desktop} size={desktop ? 40 : 32}
        title={!answered ? <bdi dir="ltr">{q.asked}</bdi> : done ? (he ? 'נכון!' : 'Right!')
          : several ? <><bdi dir="ltr">{wrong?.note}</bdi> {notIn}</>
          : <>{he ? 'זה היה' : 'It was'} <bdi dir="ltr">{was}</bdi></>}
        kicker={answered ? <bdi dir="ltr">{q.name}</bdi> : again ? (he ? 'עוד הזדמנות' : 'Another chance') : stages[stage].name[lang]}
        line={
          <span dir="ltr" style={{ display: 'inline-flex', gap: row === 'notes' ? 10 : 18, fontSize: 17, fontWeight: 600 }}>
            {notes.map((t, i) => {
              const note = <span style={{ display: 'inline-block', minWidth: row === 'notes' ? 28 : 22, textAlign: row === 'notes' ? 'center' : 'start', color: T.text }}>{known(i) ? t.note : '?'}</span>;
              return <span key={i}>{row === 'degrees' && <>{t.degree} </>}{note}</span>;
            })}
          </span>
        } />

      <NeckStage after={!cards ? null : (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          {cards.map((c, i) => (
            <HeardCard key={i} name={c.name} shape={c.shape} texts={c.texts} colors={c.colors} label={c.label}
              tuning={tuning} from={q.from} to={q.to} lit={sounding === i} wrong={i === 0} wrongAt={c.wrongAt} onPlay={() => play([c.shape])} />
          ))}
        </div>
      )} before={
        <BigShape voicing={right} name={null}>
          <MiniFretboard voicing={right} tuning={tuning} from={q.from} to={q.to} showStringLabels showFretNumbers hideFretLabel
            texts={q.tones.map((t, i) => (known(i) ? t : { degree: '?', note: '?' }))}
            dotColors={colorsOf(q.tones.map((t, i) => (known(i) ? t : { degree: '?' })), i => q.missing.includes(i))} />
        </BigShape>
      } />

      <div ref={answers} dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 8 }}>
        {q.options.map(o => {
          const tone = q.missing.find(i => q.tones[i].semis === o.semis);
          return (
            <AnswerTile key={o.note} height={64} size={cols > 4 ? 18 : 20} disabled={answered || (tone != null && filled.includes(tone))} onClick={() => pick(o)}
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
const colorsOf = (tones: { degree: string }[], bright: (i: number) => boolean = () => false) =>
  tones.map((t, i) => (t.degree === '1' ? T.primary : bright(i) ? T.secondary : T.coral));
