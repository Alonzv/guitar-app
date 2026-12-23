import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playChord } from '../../utils/audioPlayback';
import { BigShape } from '../ChordBuilder/Stage';
import { AnswerTile, Ask, WhiteButton, playGlyph, type TileState } from '../Practice/kit';
import { HeardCard, NeckStage, RoundEnd, RoundTop, StagePath, type RoundProps } from '../Practice/path';
import { useRound, useSequence } from '../Practice/useRound';
import { times } from '../Practice/stages';
import { STAGES, isRight, makeRound, type Question, type Sound } from './chordRound';

// ── Chords by ear ────────────────────────────────────────────────────────────
// Major or Minor, in five stages. The rules of a round are Practice/useRound's
// and its screens Practice/path's; here is what is heard and what is asked.

export function ChordPath({ lead, desktop }: { lead?: ReactNode; desktop?: boolean }) {
  const he = useLang().lang === 'he';
  return <StagePath stages={STAGES} store="scaleup_ear_chords" title={he ? 'Major או Minor?' : 'Major or Minor?'} lead={lead} desktop={desktop}
    round={props => <Round {...props} />} />;
}

function Round({ stage, desktop, onFinish, onStart, onLeave }: RoundProps) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning, capo } = useSetup();
  const { id, name } = STAGES[stage];

  const { q, of, again, last, marks, missed, over, score, answer, next } = useRound<Question, Sound>(() => makeRound(id, tuning.notes), onFinish);
  const [picks, setPicks] = useState<(boolean | number)[]>([]);
  const needed = q.which ? 1 : q.sounds.length;
  const answered = picks.filter(p => p !== undefined).length === needed;
  const right = answered && isRight(q, picks);

  const { sounding, run, hush } = useSequence();
  const play = useCallback((sounds: Sound[], wait = 0) =>
    run(sounds.map(s => () => playChord(s.shape, tuning.openFreqs, capo)), sounds.length > 2 ? 1150 : 1400, wait), [run, tuning, capo]);
  // The round opens with its first question; from then on Next plays the one after.
  useEffect(() => { play(q.sounds, 350); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const answers = useRef<HTMLDivElement>(null);
  const shown = compared(q, picks);
  const pick = (i: number, value: boolean | number) => {
    if (answered) return;
    const now = [...picks];
    now[q.which ? 0 : i] = value;
    setPicks(now);
    if (now.filter(p => p !== undefined).length < needed) return;
    const ok = isRight(q, now);
    answer(ok, answers.current, q.which ? q.sounds.filter(s => s.minor) : q.sounds.filter((s, k) => s.minor !== now[k]));
    // A mistake is heard next to what was chosen. A right answer stays quiet: played
    // again, it ran into the next question and sounded like one chord struck twice.
    if (ok) hush(); else play(compared(q, now).map(c => c.sound), 450);
  };
  const go = () => {
    const then = next();
    if (then) { setPicks([]); play(then.sounds, 150); } else hush();
  };

  const top = <RoundTop marks={marks} of={of} over={over} onLeave={onLeave} />;
  if (over) return <>{top}<RoundEnd stages={STAGES} stage={stage} score={score} mixed={confused(id, missed, he)} desktop={desktop} onStart={onStart} /></>;

  const title = !answered
    ? (q.which ? (he ? 'איזה מהם Minor?' : 'Which one is Minor?') : q.sounds.length > 1 ? (he ? 'מה היה כל אחד?' : 'What was each one?') : (he ? 'Major או Minor?' : 'Major or Minor?'))
    : right ? (he ? 'נכון!' : 'Right!')
    : q.which ? (he ? `זה היה מספר ${q.sounds.findIndex(s => s.minor) + 1}` : `It was number ${q.sounds.findIndex(s => s.minor) + 1}`)
    : q.sounds.length > 1 ? (he ? 'לא בדיוק' : 'Not quite')
    : (he ? `זה היה ${kind(q.sounds[0].minor)}` : `It was ${kind(q.sounds[0].minor)}`);

  return (
    <>
      {top}
      <Ask desktop={desktop} size={desktop ? 40 : 32} title={title}
        kicker={right && shown.length === 1 ? <bdi dir="ltr">{shown[0].sound.name}</bdi> : again ? (he ? 'עוד הזדמנות' : 'Another chance') : name[lang]} />

      <NeckStage before={<BigShape voicing={[]} name={null} tuning={tuning.notes} />}
        after={!answered ? null : shown.length === 1
          ? <BigShape voicing={shown[0].sound.shape} name={shown[0].sound.name} tuning={tuning.notes} />
          : <div dir={q.sounds.length === 2 ? 'ltr' : undefined} style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              {shown.map((c, i) => (
                <HeardCard key={i} name={c.sound.name} shape={c.sound.shape} chord={c.sound.name} tuning={tuning.notes}
                  lit={sounding === i} wrong={c.role === 'chosen'} onPlay={() => play([c.sound])}
                  label={c.role === 'chosen' ? (he ? 'בחרתם' : 'You chose') : c.role === 'was' ? (he ? 'זה היה' : 'It was') : kind(c.sound.minor)} />
              ))}
            </div>} />

      <div ref={answers} dir="ltr" style={{ display: 'grid', gridTemplateColumns: `repeat(${q.which ? 4 : 2}, minmax(0, 1fr))`, gap: 8 }}>
        {q.which ? q.sounds.map((s, i) => (
          <AnswerTile key={i} height={64} size={19} disabled={answered} onClick={() => pick(0, i)}
            state={answered && s.minor ? 'right' : answered && picks[0] === i ? 'wrong' : !answered && sounding === i ? 'picked' : 'idle'}>
            {answered ? s.name : i + 1}
          </AnswerTile>
        )) : q.sounds.length === 1 ? [false, true].map(minor => (
          <AnswerTile key={kind(minor)} height={64} size={19} disabled={answered} onClick={() => pick(0, minor)} state={tile(q.sounds[0], picks[0], minor, answered)}>{kind(minor)}</AnswerTile>
        )) : q.sounds.map((s, i) => (
          <div key={i} role="radiogroup" aria-label={he ? `אקורד ${i + 1}` : `Chord ${i + 1}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span aria-hidden style={{ alignSelf: 'center', fontSize: 15, fontWeight: 600, color: !answered && sounding === i ? T.text : T.textMuted }}>{i + 1}</span>
            {[false, true].map(minor => (
              <AnswerTile key={kind(minor)} height={56} size={19} disabled={answered} onClick={() => pick(i, minor)} state={tile(s, picks[i], minor, answered)}>{kind(minor)}</AnswerTile>
            ))}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        {answered
          ? <WhiteButton key="next" onClick={go} minWidth={176}>{!last ? (he ? 'הבא' : 'Next') : (he ? 'לסיכום' : 'See how it went')}</WhiteButton>
          : <WhiteButton key="again" onClick={() => play(q.sounds)} icon={playGlyph} minWidth={176}>{he ? 'שוב' : 'Again'}</WhiteButton>}
      </div>
    </>
  );
}

const kind = (minor: boolean) => (minor ? 'Minor' : 'Major');

function tile(sound: Sound, picked: boolean | number | undefined, minor: boolean, answered: boolean): TileState {
  if (!answered) return picked === minor ? 'picked' : 'idle';
  return sound.minor === minor ? 'right' : picked === minor ? 'wrong' : 'idle';
}

/** What goes on the neck after an answer: the chord, or after a mistake what was
 *  chosen and what it was. Two in a row are always both shown, as they came. */
function compared(q: Question, picks: (boolean | number)[]): { sound: Sound; role?: 'chosen' | 'was' }[] {
  if (q.which) {
    const was = q.sounds.find(s => s.minor)!, chosen = q.sounds[picks[0] as number];
    return !chosen || chosen.minor ? [{ sound: was }] : [{ sound: chosen, role: 'chosen' }, { sound: was, role: 'was' }];
  }
  if (q.sounds.length > 1) return q.sounds.map(sound => ({ sound }));
  return picks[0] === q.sounds[0].minor ? [{ sound: q.sounds[0] }] : [{ sound: q.others[0], role: 'chosen' }, { sound: q.sounds[0], role: 'was' }];
}

/** What was heard as what, first tries only. */
function confused(id: string, missed: Sound[], he: boolean): string[] {
  if (!missed.length) return [];
  if (id === 'song') {
    const names = [...new Set(missed.map(s => s.name))].join(', ');
    return [he ? `ה-Minor שפספסתם: ${names}` : `The Minor you missed: ${names}`];
  }
  const minors = missed.filter(s => s.minor).length;
  return [[minors, 'Minor', 'Major'] as const, [missed.length - minors, 'Major', 'Minor'] as const].filter(([n]) => n > 0)
    .map(([n, was, as]) => (he ? `${was} נשמע לכם כמו ${as} ${times(n, he)}` : `${was} sounded like ${as} ${times(n, he)}`));
}
