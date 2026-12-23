import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { useSetup } from '../../utils/setup';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { blurIn, stagger } from '../../utils/motion';
import { shake } from '../../motion';
import { chime } from '../../practice/feedback';
import { recordSolved } from '../../practice/daily';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { rootColors } from '../ChordBuilder/chordColors';
import { BigShape, SoftButton, TextBtn, icon } from '../ChordBuilder/Stage';
import { TopActions } from '../Voicings/ChordActions';
import { AnswerTile, Ask, PracticeColumn, WhiteButton, playGlyph, type TileState } from '../Practice/kit';
import { PASS, ROUND, STAGES, isOpen, isRight, loadBest, makeRound, saveBest, type Question, type Sound } from './chordRound';

// ── Chords by ear ────────────────────────────────────────────────────────────
// A path of five stages. A round is ten questions with an end to it: a missed
// one is heard next to what was chosen, and comes back once later on.

type Mark = 'right' | 'wrong' | 'fixed' | null;

export function ChordPath({ lead, desktop }: { lead?: ReactNode; desktop?: boolean }) {
  const { rtl } = useLang();
  const [best, setBest] = useState(loadBest);
  const [stage, setStage] = useState<number | null>(null);
  const [round, setRound] = useState(0);   // a new one is a new Round

  const start = (i: number) => { unlockAudio(); setStage(i); setRound(n => n + 1); };
  const finish = useCallback((i: number, score: number) => setBest(old => {
    if (score <= old[i]) return old;
    const next = old.map((b, k) => (k === i ? score : b));
    saveBest(next);
    return next;
  }), []);

  return (
    <PracticeColumn key={stage == null ? 'path' : `round${round}`} desktop={desktop} rtl={rtl}>
      {stage == null
        ? <><div style={{ display: 'flex', justifyContent: 'center' }}>{lead}</div><Path best={best} onStart={start} /></>
        : <Round stage={stage} desktop={desktop} onFinish={finish} onStart={start} onLeave={() => setStage(null)} />}
    </PracticeColumn>
  );
}

// ── The path ─────────────────────────────────────────────────────────────────

const lock = <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>;
const check = <path d="m5 12.5 4.5 4.5L19 7.5" />;

function Path({ best, onStart }: { best: number[]; onStart: (i: number) => void }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => stagger(list.current), []);
  // Where the player left off: the first stage not passed yet.
  const at = best.findIndex(b => b < PASS);
  const now = at < 0 ? STAGES.length - 1 : at;

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--su-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em' }}>{he ? 'Major או Minor?' : 'Major or Minor?'}</h2>
        <p className="su-sub" style={{ fontSize: 16, lineHeight: 1.5, maxWidth: 380 }}>
          {he ? `${ROUND} שאלות בסיבוב. ${PASS} נכונות פותחות את השלב הבא.` : `${ROUND} questions a round. ${PASS} right open the next stage.`}
        </p>
      </div>
      <div ref={list} className="su-group">
        {STAGES.map((s, i) => {
          const open = isOpen(best, i), done = best[i] >= PASS, here = i === now;
          return (
            <button key={s.id} className="su-row gc-no-bar" data-press="soft" disabled={!open} onClick={() => onStart(i)}
              aria-current={here ? 'step' : undefined} style={{ opacity: open ? 1 : 0.45, cursor: open ? 'pointer' : 'default' }}>
              <span aria-hidden style={{
                width: 36, height: 36, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700,
                background: done ? T.success : here ? T.text : 'rgba(255,255,255,0.08)', color: done ? T.onPrimary : here ? '#000' : T.text,
              }}>{done ? icon(check, 18) : i + 1}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 17, fontWeight: 600 }}>{s.name[lang]}</span>
                <span style={{ fontSize: 14, color: T.textMuted }}>{s.line[lang]}</span>
              </span>
              <span style={{ flex: 'none', color: T.textMuted, fontSize: 15, fontWeight: 600, display: 'flex' }}>
                {!open ? <span role="img" aria-label={he ? 'נעול' : 'Locked'} style={{ display: 'flex' }}>{icon(lock, 18)}</span>
                  : best[i] > 0 && <bdi dir="ltr" aria-label={he ? `השיא ${best[i]} מתוך ${ROUND}` : `Best ${best[i]} of ${ROUND}`}>{best[i]}/{ROUND}</bdi>}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <WhiteButton onClick={() => onStart(now)} icon={playGlyph}>{at === 0 && best[0] === 0 ? (he ? 'התחלה' : 'Start') : he ? `לשלב ${now + 1}` : `To stage ${now + 1}`}</WhiteButton>
      </div>
    </>
  );
}

// ── A round ──────────────────────────────────────────────────────────────────

interface Turn { q: Question; of: number; again?: boolean }

function Round({ stage, desktop, onFinish, onStart, onLeave }: {
  stage: number; desktop?: boolean; onFinish: (stage: number, score: number) => void; onStart: (i: number) => void; onLeave: () => void;
}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning, capo } = useSetup();
  const { id, name } = STAGES[stage];

  const [turns, setTurns] = useState<Turn[]>(() => makeRound(id, tuning.notes).map((q, of) => ({ q, of })));
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<(boolean | number)[]>([]);
  const [marks, setMarks] = useState<Mark[]>(() => Array(ROUND).fill(null));
  /** What was heard as what, first tries only. */
  const [missed, setMissed] = useState<Sound[]>([]);
  const [over, setOver] = useState(false);

  const { q, of, again } = turns[at];
  const needed = q.which ? 1 : q.sounds.length;
  const answered = picks.filter(p => p !== undefined).length === needed;
  const right = answered && isRight(q, picks);

  // ── Sound ──
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [sounding, setSounding] = useState<number | null>(null);
  const hush = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; setSounding(null); }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const play = useCallback((sounds: Sound[], wait = 0) => {
    hush();
    const gap = sounds.length > 2 ? 1150 : 1400;
    sounds.forEach((s, i) => {
      timers.current.push(setTimeout(() => playChord(s.shape, tuning.openFreqs, capo), wait + i * gap));
      timers.current.push(setTimeout(() => setSounding(i), wait + 300 + i * gap));
    });
    timers.current.push(setTimeout(() => setSounding(null), wait + 300 + sounds.length * gap));
  }, [hush, tuning, capo]);

  // The round opens with its first question; from then on Next plays the one after.
  useEffect(() => {
    const first = setTimeout(() => play(turns[0].q.sounds), 350);
    return () => clearTimeout(first);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Answering ──
  const answers = useRef<HTMLDivElement>(null);
  const shown = compared(q, picks);
  const pick = (i: number, value: boolean | number) => {
    if (answered) return;
    const next = [...picks];
    next[q.which ? 0 : i] = value;
    setPicks(next);
    if (next.filter(p => p !== undefined).length < needed) return;
    const ok = isRight(q, next);
    setMarks(m => m.map((x, k) => (k === of ? (again ? (ok ? 'fixed' : x) : ok ? 'right' : 'wrong') : x)));
    if (ok) recordSolved();
    else {
      navigator.vibrate?.(30);
      shake(answers.current);
      if (!again) {
        setMissed(m => [...m, ...(q.which ? q.sounds.filter(s => s.minor) : q.sounds.filter((s, k) => s.minor !== next[k]))]);
        // It comes back three questions on.
        setTurns(ts => [...ts.slice(0, at + 4), { q, of, again: true }, ...ts.slice(at + 4)]);
      }
    }
    // A mistake is heard next to what was chosen. A right answer stays quiet: played
    // again, it ran into the next question and sounded like one chord struck twice.
    if (ok) hush(); else play(compared(q, next).map(c => c.sound), 450);
  };

  const score = marks.filter(m => m === 'right').length;
  const next = () => {
    if (at + 1 < turns.length) { setAt(at + 1); setPicks([]); play(turns[at + 1].q.sounds, 150); return; }
    hush();
    setOver(true);
    onFinish(stage, score);
    if (score >= PASS) chime();
  };

  const top = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <TextBtn onClick={onLeave}>{he ? 'לשלבים' : 'Stages'}</TextBtn>
      <Marks marks={marks} at={over ? -1 : of} label={he ? `שאלה ${of + 1} מתוך ${ROUND}` : `Question ${of + 1} of ${ROUND}`} />
    </div>
  );

  if (over) return <>{top}<End stage={stage} score={score} missed={missed} desktop={desktop} onStart={onStart} /></>;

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

      {/* An empty neck until the answer, then the chord on it. Always one height. */}
      <div style={{ position: 'relative' }}>
        <div style={{ visibility: answered ? 'hidden' : undefined, display: 'flex', flexDirection: 'column' }}>
          <BigShape voicing={[]} name={null} tuning={tuning.notes} />
        </div>
        {answered && (
          <div className="su-in" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            {shown.length === 1
              ? <BigShape voicing={shown[0].sound.shape} name={shown[0].sound.name} tuning={tuning.notes} />
              : <div dir={q.sounds.length === 2 ? 'ltr' : undefined} style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                  {shown.map((c, i) => (
                    <Heard key={i} sound={c.sound} tuning={tuning.notes} lit={sounding === i} wrong={c.role === 'chosen'} onPlay={() => play([c.sound])}
                      label={c.role === 'chosen' ? (he ? 'בחרתם' : 'You chose') : c.role === 'was' ? (he ? 'זה היה' : 'It was') : kind(c.sound.minor)} />
                  ))}
                </div>}
          </div>
        )}
      </div>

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
          ? <WhiteButton key="next" onClick={next} minWidth={176}>{at + 1 < turns.length ? (he ? 'הבא' : 'Next') : (he ? 'לסיכום' : 'See how it went')}</WhiteButton>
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

/** A small card with a chord on it; a tap plays it. The one chosen by mistake is red. */
function Heard({ sound, label, tuning, lit, wrong, onPlay }: { sound: Sound; label: string; tuning: string[]; lit: boolean; wrong: boolean; onPlay: () => void }) {
  return (
    <button onClick={onPlay} className="gc-no-bar" data-press="soft" style={{
      flex: '1 1 0', minWidth: 0, maxWidth: 240, borderRadius: 18, padding: '10px 10px 6px', background: 'rgba(255,255,255,0.06)', color: T.text,
      boxShadow: lit ? `inset 0 0 0 2px ${T.text}` : undefined, display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, padding: '0 4px' }}>
        <bdi dir="ltr" className="gc-notation" style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{sound.name}</bdi>
        <span style={{ fontSize: 13, fontWeight: 600, color: wrong ? T.fitBad : T.textMuted }}>{label}</span>
      </span>
      <span dir="ltr" style={{ display: 'block' }}>
        <MiniFretboard voicing={sound.shape} tuning={tuning} chord={sound.name} dotColors={wrong ? sound.shape.map(() => T.fitBad) : rootColors(sound.shape, sound.name, tuning)} nested />
      </span>
    </button>
  );
}

/** The ten questions of a round: lit when right, half lit when put right later. */
function Marks({ marks, at, label }: { marks: Mark[]; at: number; label: string }) {
  return (
    <div role="img" aria-label={label} style={{ flex: 1, display: 'flex', gap: 5 }}>
      {marks.map((m, i) => (
        <span key={i} style={{
          flex: 1, height: 6, borderRadius: 3, transition: 'background var(--gc-dur-base) var(--gc-ease-out)',
          background: m === 'right' ? T.success : m === 'fixed' ? T.primaryGlow : i === at ? T.text : 'rgba(255,255,255,0.14)',
          boxShadow: m === 'wrong' && i !== at ? `inset 0 0 0 1.5px ${T.textMuted}` : undefined,
        }} />
      ))}
    </div>
  );
}

// ── The end of a round ───────────────────────────────────────────────────────

function End({ stage, score, missed, desktop, onStart }: { stage: number; score: number; missed: Sound[]; desktop?: boolean; onStart: (i: number) => void }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => blurIn(box.current), []);
  const passed = score >= PASS, last = stage === STAGES.length - 1;

  const news = score === ROUND && !last ? (he ? `מושלם. שלב ${stage + 2} פתוח` : `Perfect. Stage ${stage + 2} is open`)
    : passed ? (last ? (he ? 'סיימתם את המסלול' : 'You finished the path') : (he ? `שלב ${stage + 2} פתוח` : `Stage ${stage + 2} is open`))
    : (he ? `עוד ${PASS - score === 1 ? 'אחת' : PASS - score} ותעברו` : `${PASS - score} more to pass`);

  const minors = missed.filter(s => s.minor).length, majors = missed.length - minors;
  const times = (n: number) => (he ? (n === 1 ? 'פעם אחת' : n === 2 ? 'פעמיים' : `${n} פעמים`) : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const mixed = !missed.length ? (he ? 'שום דבר לא בלבל אתכם.' : 'Nothing threw you off.')
    : STAGES[stage].id === 'song' ? (he ? `ה-Minor שפספסתם: ${[...new Set(missed.map(s => s.name))].join(', ')}` : `The Minor you missed: ${[...new Set(missed.map(s => s.name))].join(', ')}`)
    : [
        minors > 0 && (he ? `Minor נשמע לכם כמו Major ${times(minors)}` : `Minor sounded like Major ${times(minors)}`),
        majors > 0 && (he ? `Major נשמע לכם כמו Minor ${times(majors)}` : `Major sounded like Minor ${times(majors)}`),
      ].filter(Boolean).map((line, i) => <span key={i} style={{ display: 'block' }}>{line}</span>);

  const forward = passed && !last;
  return (
    <div ref={box} style={{ display: 'flex', flexDirection: 'column', gap: desktop ? 26 : 22, padding: '18px 0 6px' }}>
      <Ask desktop={desktop} notation kicker={STAGES[stage].name[lang]} title={<>{score}<span style={{ color: T.textMuted }}>/{ROUND}</span></>} name={news} line={mixed} />
      <TopActions>
        <WhiteButton onClick={() => onStart(forward ? stage + 1 : stage)} icon={playGlyph}>{forward ? (he ? `לשלב ${stage + 2}` : `To stage ${stage + 2}`) : (he ? 'סיבוב נוסף' : 'Another round')}</WhiteButton>
        {forward && <SoftButton onClick={() => onStart(stage)}>{he ? 'סיבוב נוסף' : 'Another round'}</SoftButton>}
      </TopActions>
    </div>
  );
}
