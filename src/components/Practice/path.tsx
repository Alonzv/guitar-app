import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { unlockAudio } from '../../utils/audioPlayback';
import { blurIn, stagger } from '../../utils/motion';
import type { FretPosition } from '../../types/music';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { rootColors } from '../ChordBuilder/chordColors';
import type { DotText } from '../ChordBuilder/chordFormula';
import { SoftButton, TextBtn, icon } from '../ChordBuilder/Stage';
import { TopActions } from '../Voicings/ChordActions';
import { Ask, PracticeColumn, WhiteButton, playGlyph } from './kit';
import { PASS, ROUND, isOpen, loadBest, saveBest, type Stage } from './stages';
import type { Mark } from './useRound';

// ── The screens of an ear path ───────────────────────────────────────────────
// The list of stages, the row over a round, the card a mistake is shown on, and
// the end of a round. What is asked and heard belongs to each path.

export interface RoundProps {
  stage: number; desktop?: boolean;
  onFinish: (score: number) => void; onStart: (stage: number) => void; onLeave: () => void;
}

export function StagePath({ stages, store, title, intro, lead, desktop, round }: {
  stages: Stage[]; /** Where the best rounds are kept. */ store: string;
  title: string; /** Said before how a round works. */ intro?: string; lead?: ReactNode; desktop?: boolean;
  round: (props: RoundProps) => ReactNode;
}) {
  const { rtl } = useLang();
  const [best, setBest] = useState(() => loadBest(store, stages.length));
  const [stage, setStage] = useState<number | null>(null);
  const [nth, setNth] = useState(0);   // a new one is a new round

  const start = (i: number) => { unlockAudio(); setStage(i); setNth(n => n + 1); };
  const finish = useCallback((i: number, score: number) => setBest(old => {
    if (score <= old[i]) return old;
    const next = old.map((b, k) => (k === i ? score : b));
    saveBest(store, next);
    return next;
  }), [store]);

  return (
    <PracticeColumn key={stage == null ? 'path' : `round${nth}`} desktop={desktop} rtl={rtl}>
      {stage == null
        ? <>{lead && <div style={{ display: 'flex', justifyContent: 'center' }}>{lead}</div>}<List stages={stages} best={best} title={title} intro={intro} onStart={start} /></>
        : round({ stage, desktop, onFinish: score => finish(stage, score), onStart: start, onLeave: () => setStage(null) })}
    </PracticeColumn>
  );
}

const lock = <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>;
const check = <path d="m5 12.5 4.5 4.5L19 7.5" />;

function List({ stages, best, title, intro, onStart }: { stages: Stage[]; best: number[]; title: string; intro?: string; onStart: (i: number) => void }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => stagger(list.current), []);
  // Where the player left off: the first stage not passed yet.
  const at = best.findIndex(b => b < PASS);
  const now = at < 0 ? stages.length - 1 : at;

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--su-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em' }}>{title}</h2>
        <p className="su-sub" style={{ fontSize: 16, lineHeight: 1.5, maxWidth: 380 }}>
          {intro && <>{intro} </>}{he ? `${ROUND} שאלות בסיבוב. ${PASS} נכונות פותחות את השלב הבא.` : `${ROUND} questions a round. ${PASS} right open the next stage.`}
        </p>
      </div>
      <div ref={list} className="su-group">
        {stages.map((s, i) => {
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

/** Back to the stages, and the ten questions: lit when right, half lit when put right later. */
export function RoundTop({ marks, of, over, onLeave }: { marks: Mark[]; of: number; over: boolean; onLeave: () => void }) {
  const he = useLang().lang === 'he';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <TextBtn onClick={onLeave}>{he ? 'לשלבים' : 'Stages'}</TextBtn>
      <div role="img" aria-label={he ? `שאלה ${of + 1} מתוך ${ROUND}` : `Question ${of + 1} of ${ROUND}`} style={{ flex: 1, display: 'flex', gap: 5 }}>
        {marks.map((m, i) => {
          const here = i === of && !over;
          return (
            <span key={i} style={{
              flex: 1, height: 6, borderRadius: 3, transition: 'background var(--gc-dur-base) var(--gc-ease-out)',
              background: m === 'right' ? T.success : m === 'fixed' ? T.primaryGlow : here ? T.text : 'rgba(255,255,255,0.14)',
              boxShadow: m === 'wrong' && !here ? `inset 0 0 0 1.5px ${T.textMuted}` : undefined,
            }} />
          );
        })}
      </div>
    </div>
  );
}

/** What the neck shows: nothing, or a dot, until the answer; then the answer in
 *  the same room, so the screen never moves. */
export function NeckStage({ before, after }: { before: ReactNode; after: ReactNode | null }) {
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ visibility: after ? 'hidden' : undefined, display: 'flex', flexDirection: 'column' }}>{before}</div>
      {after && <div className="su-in" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>{after}</div>}
    </div>
  );
}

/** A small card with what was heard on it; a tap plays it. The one chosen by mistake is red. */
export function HeardCard({ name, shape, chord, texts, colors, label, tuning, from, to, lit, wrong, wrongAt, onPlay }: {
  name: string; shape: FretPosition[]; /** Whose tones the dots are. */ chord?: string; /** Or what they say and their colours. */ texts?: DotText[]; colors?: string[]; label: string; tuning: string[];
  from?: number; to?: number; lit: boolean; wrong: boolean; /** The one dot that is wrong, when the rest are right. */ wrongAt?: number; onPlay: () => void;
}) {
  const own = colors ?? rootColors(shape, chord, tuning);
  return (
    <button onClick={onPlay} className="gc-no-bar" data-press="soft" style={{
      flex: '1 1 0', minWidth: 0, maxWidth: 240, borderRadius: 18, padding: '10px 10px 6px', background: 'rgba(255,255,255,0.06)', color: T.text,
      boxShadow: lit ? `inset 0 0 0 2px ${T.text}` : undefined, display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, padding: '0 4px' }}>
        <bdi dir="ltr" className="gc-notation" style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{name}</bdi>
        <span style={{ fontSize: 13, fontWeight: 600, color: wrong ? T.fitBad : T.textMuted }}>{label}</span>
      </span>
      <span dir="ltr" style={{ display: 'block' }}>
        <MiniFretboard voicing={shape} tuning={tuning} chord={chord} texts={texts} from={from} to={to} nested
          dotColors={wrong ? shape.map((_, i) => (wrongAt == null || wrongAt === i ? T.fitBad : own?.[i] ?? T.secondary)) : own} />
      </span>
    </button>
  );
}

/** The end of a round: how many, what it opened, and what was confused. */
export function RoundEnd({ stages, stage, score, mixed, desktop, onStart }: {
  stages: Stage[]; stage: number; score: number; mixed: string[]; desktop?: boolean; onStart: (i: number) => void;
}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => blurIn(box.current), []);
  const passed = score >= PASS, last = stage === stages.length - 1;

  const news = score === ROUND && !last ? (he ? `מושלם. שלב ${stage + 2} פתוח` : `Perfect. Stage ${stage + 2} is open`)
    : passed ? (last ? (he ? 'סיימתם את המסלול' : 'You finished the path') : (he ? `שלב ${stage + 2} פתוח` : `Stage ${stage + 2} is open`))
    : (he ? `עוד ${PASS - score === 1 ? 'אחת' : PASS - score} ותעברו` : `${PASS - score} more to pass`);

  const forward = passed && !last;
  return (
    <div ref={box} style={{ display: 'flex', flexDirection: 'column', gap: desktop ? 26 : 22, padding: '18px 0 6px' }}>
      <Ask desktop={desktop} notation kicker={stages[stage].name[lang]} title={<>{score}<span style={{ color: T.textMuted }}>/{ROUND}</span></>} name={news}
        line={mixed.length ? mixed.map((line, i) => <span key={i} style={{ display: 'block' }}>{line}</span>) : (he ? 'שום דבר לא בלבל אתכם.' : 'Nothing threw you off.')} />
      <TopActions>
        <WhiteButton onClick={() => onStart(forward ? stage + 1 : stage)} icon={playGlyph}>{forward ? (he ? `לשלב ${stage + 2}` : `To stage ${stage + 2}`) : (he ? 'סיבוב נוסף' : 'Another round')}</WhiteButton>
        {forward && <SoftButton onClick={() => onStart(stage)}>{he ? 'סיבוב נוסף' : 'Another round'}</SoftButton>}
      </TopActions>
    </div>
  );
}
