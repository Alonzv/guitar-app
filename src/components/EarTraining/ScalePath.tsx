import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playOver, playRun, silence } from '../../utils/audioPlayback';
import { BASS_TUNINGS, TUNINGS } from '../../utils/musicTheory';
import type { FretPosition } from '../../types/music';
import { T } from '../../theme';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import type { DotText } from '../ChordBuilder/chordFormula';
import { BigShape } from '../ChordBuilder/Stage';
import { AnswerTile, Ask, WhiteButton, playGlyph } from '../Practice/kit';
import { HeardCard, NeckStage, RoundEnd, RoundTop, StagePath, type RoundProps } from '../Practice/path';
import { useRound, useSequence } from '../Practice/useRound';
import { confused } from '../Practice/stages';
import { KIND, STAGES, degree, makeRound, optionsOf, placeOf, type Kind, type Question, type Run } from './scaleRound';

// ── Scales by ear ────────────────────────────────────────────────────────────
// Major or Minor, and then: which note of the scale was that? The same screens
// and rules as chords and intervals by ear.

export function ScalePath({ lead, desktop }: { lead?: ReactNode; desktop?: boolean }) {
  const he = useLang().lang === 'he';
  return <StagePath stages={STAGES} store="scaleup_ear_scales" lead={lead} desktop={desktop}
    title={he ? 'מה שמעתם?' : 'What did you hear?'} intro={he ? 'שומעים סולם, ובהמשך גם תו אחד מתוכו.' : 'A scale, and later one note out of it.'}
    round={props => <Round {...props} />} />;
}

/** An answer: which scale it was, or which degree of it in semitones. */
type Pick = Kind | number;
interface Shown { shape: FretPosition[]; texts: DotText[]; colors: string[] }

const nameOf = (p: Pick) => (typeof p === 'number' ? degree(p) : KIND[p]);

function Round({ stage, desktop, onFinish, onStart, onLeave }: RoundProps) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { neck, bass } = useSetup();
  const tuning = (bass ? BASS_TUNINGS : TUNINGS)[0].notes;   // the neck the shapes are learned on
  const degrees = optionsOf(stage);
  const options: Pick[] = degrees ?? ['major', 'minor'];

  const { q, of, again, last, marks, missed, over, score, answer, next } = useRound<Question, { was: Pick; as: Pick }>(() => makeRound(stage, neck), onFinish);
  const [picked, setPicked] = useState<Pick | null>(null);
  const truth = (about: Question): Pick => about.semis ?? about.kind;
  const answered = picked != null, right = picked === truth(q);

  const { sounding, run, hush } = useSequence();
  useEffect(() => silence, []);
  const ask = (about: Question, wait = 0) => run([() => {
    const { line } = about.runs[about.kind];
    playRun(line, neck, bass, before(about).shape, about.semis == null ? undefined : line[placeOf(about.runs[about.kind], about.semis)]);
  }], 0, wait);
  /** After a mistake: the scale chosen and the one it was, or each note over the root. */
  const compare = (which: Pick[], wait = 0) => run(which.map(p => () => {
    const { shape } = answerShape(q, p);
    if (typeof p === 'number') playOver(shape, neck, bass, shape.length); else playRun(shape, neck, bass, shape);
  }), degrees ? 2000 : 2700, wait);
  useEffect(() => { ask(q, 350); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const answers = useRef<HTMLDivElement>(null);
  const pick = (p: Pick) => {
    if (answered) return;
    setPicked(p);
    const ok = p === truth(q);
    answer(ok, answers.current, [{ was: truth(q), as: p }]);
    // Answered in the middle of the scale: it stops there.
    hush(); silence();
    if (!ok) compare([p, truth(q)], 450);
  };
  const go = () => {
    hush(); silence();
    const then = next();
    if (then) { setPicked(null); ask(then, 150); }
  };

  const top = <RoundTop marks={marks} of={of} over={over} onLeave={onLeave} />;
  if (over) return <>{top}<RoundEnd stages={STAGES} stage={stage} score={score} mixed={confused(missed, nameOf, he)} desktop={desktop} onStart={onStart} /></>;

  const big = ({ shape, texts, colors }: Shown) => (
    <BigShape voicing={shape} name={null}>
      <MiniFretboard voicing={shape} tuning={tuning} texts={texts} dotColors={colors} from={q.from} to={q.to} showStringLabels showFretNumbers hideFretLabel />
    </BigShape>
  );
  const card = (p: Pick, i: number) => {
    const { shape, texts, colors } = answerShape(q, p);
    return <HeardCard key={i} name={nameOf(p)} shape={shape} texts={texts} colors={colors} tuning={tuning} from={q.from} to={q.to}
      lit={sounding === i} wrong={i === 0} label={i === 0 ? (he ? 'בחרתם' : 'You chose') : (he ? 'זה היה' : 'It was')} onPlay={() => compare([p])} />;
  };
  const question = degrees ? (he ? 'איזה תו מהסולם?' : 'Which note of the scale?') : (he ? 'Major או Minor?' : 'Major or Minor?');
  // Seven answers are two rows on a phone, the short one centred.
  const cols = desktop || options.length <= 5 ? options.length : 4;

  return (
    <>
      {top}
      <Ask desktop={desktop} size={desktop ? 40 : 32}
        title={!answered ? question : right ? (he ? 'נכון!' : 'Right!') : <>{he ? 'זה היה' : 'It was'} <bdi dir="ltr">{nameOf(truth(q))}</bdi></>}
        kicker={answered ? <bdi dir="ltr">{q.root} {KIND[q.kind]}</bdi> : again ? (he ? 'עוד הזדמנות' : 'Another chance') : STAGES[stage].name[lang]} />

      <NeckStage before={big(before(q))}
        after={!answered ? null : right ? big(q.semis == null ? answerShape(q, q.kind) : before(q, q.semis))
          : <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>{[picked, truth(q)].map(card)}</div>} />

      <div ref={answers} dir="ltr" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {options.map(p => (
          <div key={p} style={{ flex: `0 0 calc((100% - ${(cols - 1) * 8}px) / ${cols})`, display: 'flex', flexDirection: 'column' }}>
            <AnswerTile height={64} size={degrees ? 20 : 19} disabled={answered} onClick={() => pick(p)}
              state={answered && p === truth(q) ? 'right' : picked === p ? 'wrong' : 'idle'}>{nameOf(p)}</AnswerTile>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        {answered
          ? <WhiteButton key="next" onClick={go} minWidth={176}>{!last ? (he ? 'הבא' : 'Next') : (he ? 'לסיכום' : 'See how it went')}</WhiteButton>
          : <WhiteButton key="again" onClick={() => ask(q)} icon={playGlyph} minWidth={176}>{he ? 'שוב' : 'Again'}</WhiteButton>}
      </div>
    </>
  );
}

const shownOf = ({ line, labels }: Run, keep: (i: number) => boolean, bright: (i: number) => boolean): Shown => {
  const at = line.map((_, i) => i).filter(keep);
  return {
    shape: at.map(i => line[i]), texts: at.map(i => labels[i]),
    colors: at.map(i => (labels[i].degree === '1' ? T.primary : bright(i) ? T.secondary : T.coral)),
  };
};

/** While asking: only the root when the scale is the question, else the whole
 *  scale; `found` is the note asked for, once it is known. */
function before(q: Question, found?: number): Shown {
  const run = q.runs[q.kind];
  return q.semis == null ? shownOf(run, i => i === 0, () => false) : shownOf(run, () => true, i => found != null && i === placeOf(run, found));
}

/** An answer on the neck: a scale, with the notes that make it Major or Minor
 *  bright; or the root and one note over it. */
function answerShape(q: Question, p: Pick): Shown {
  if (typeof p !== 'number') return shownOf(q.runs[p], () => true, i => [2, 5, 6].includes(i));
  const run = q.runs[q.kind], at = placeOf(run, p);
  return shownOf(run, i => i === 0 || i === at, i => i === at);
}
