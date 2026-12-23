import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NOTE_BANK, pcOf, spellScale, validRoots, scaleMidiRun,
} from '../ScaleTrainer/engine';
import { SCALE_DATA } from '../ScaleTrainer/data';
import type { ScaleId } from '../ScaleTrainer/data';
import { playScale } from '../../utils/audioPlayback';
import { answeredRight, answeredWrong } from '../../practice/feedback';
import { StreakBoard } from '../Practice/StreakBoard';
import { PlayToAnswer } from '../Practice/PlayToAnswer';
import { useMicNotes } from '../../practice/useMicNotes';
import { icon, SoftButton } from '../ChordBuilder/Stage';
import { Segment } from '../ChordBuilder/Stage';
import { BackButton, PracticeColumn, StartPanel, Ask, SpellBoxes, AnswerTile, Status, Card, WhiteButton } from '../Practice/kit';
import { useLang } from '../../contexts/LanguageContext';

// ── Training: scales ─────────────────────────────────────────────────────────
// Spelling a scale from its formula. Basic/Advanced difficulty + the shared second-chance
// streak (first wrong forgiven with a palette-Error flash, a second resets).
// Palette colours only — no generic green/red.

const BASIC: ScaleId[] = ['major', 'natural_minor'];
const ADVANCED: ScaleId[] = ['major', 'natural_minor', 'major_pentatonic', 'minor_pentatonic'];

type Diff = 'basic' | 'advanced';
const rnd = (n: number) => Math.floor(Math.random() * n);

interface Challenge { scale: ScaleId; root: string; notes: string[]; midis: number[] }

function makeChallenge(pool: ScaleId[], fixedRoot?: string): Challenge {
  for (let i = 0; i < 60; i++) {
    const scale = pool[rnd(pool.length)];
    const roots = fixedRoot && validRoots(scale).includes(fixedRoot) ? [fixedRoot] : validRoots(scale);
    if (!roots.length) continue;
    const root = roots[rnd(roots.length)];
    const notes = spellScale(root, scale);
    if (!notes) continue;
    return { scale, root, notes, midis: scaleMidiRun(scale, 48 + pcOf(root)) };
  }
  return { scale: 'major', root: 'C', notes: spellScale('C', 'major')!, midis: scaleMidiRun('major', 48) };
}

const challengeFor = (d: Diff): Challenge => makeChallenge(d === 'advanced' ? ADVANCED : BASIC);

const STORE = 'scaleup_scale_practice_v2';
const loadBest = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}').best ?? 0; } catch { return 0; } };
const saveBest = (best: number) => { try { localStorage.setItem(STORE, JSON.stringify({ best })); } catch { /* private mode */ } };

export function ScalesPracticeTab({ desktop }: { desktop?: boolean }) {
  const { lang, rtl } = useLang();
  const [diff, setDiff] = useState<Diff>('basic');
  const scaleName = (s: ScaleId) => SCALE_DATA[s][lang].name;

  const [streak, setStreak] = useState(0);
  const answerArea = useRef<HTMLDivElement>(null);   // shakes on a wrong answer
  const [best, setBest] = useState<number>(loadBest);
  const bumpStreak = () => setStreak(s => { const v = s + 1; setBest(b => { const nb = Math.max(b, v); if (nb !== b) saveBest(nb); return nb; }); return v; });

  // ── Theory: scale speller ──────────────────────────────────────────────────
  const [ch, setCh] = useState<Challenge | null>(null);
  const [filled, setFilled] = useState(1);
  const [phase, setPhase] = useState<'spell' | 'done'>('spell');
  const [wrongs, setWrongs] = useState(0);
  const [errBtn, setErrBtn] = useState<string | null>(null);
  const [hint, setHint] = useState<'retry' | 'reset' | null>(null);
  const errTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (errTimer.current) clearTimeout(errTimer.current); }, []);

  const startSpell = useCallback((d: Diff = diff) => {
    setCh(challengeFor(d));
    setFilled(1); setPhase('spell'); setWrongs(0); setErrBtn(null); setHint(null);
  }, [diff]);

  const pick = useCallback((name: string) => {
    if (!ch || phase !== 'spell') return;
    const expected = ch.notes[filled];
    const rightPitch = pcOf(name) === pcOf(expected);
    const used = new Set(ch.notes.slice(0, filled).map(n => n[0]));
    const repeats = name[0] !== expected[0] && used.has(name[0]);
    if (name === expected || (rightPitch && !repeats)) {
      setErrBtn(null); setHint(null);
      const next = filled + 1; setFilled(next);
      if (next === ch.notes.length) { if (wrongs === 0) bumpStreak(); answeredRight(); setPhase('done'); }
    } else {
      answeredWrong(answerArea.current); setErrBtn(name);
      const w = wrongs + 1; setWrongs(w);
      if (w >= 2) { setStreak(0); setHint('reset'); } else setHint('retry');
      if (errTimer.current) clearTimeout(errTimer.current);
      errTimer.current = setTimeout(() => setErrBtn(null), 500);
    }
  }, [ch, phase, filled, wrongs]);

  // Answer by playing: the played note's pitch picks the bank note with it.
  const mic = useMicNotes(midi => {
    if (!ch || phase !== 'spell') return;
    const pc = ((midi % 12) + 12) % 12;
    const expected = ch.notes[filled];
    pick(pcOf(expected) === pc ? expected : (NOTE_BANK.find(n => pcOf(n) === pc) ?? expected));
  });

  const onDiff = (d: Diff) => { setDiff(d); if (ch) startSpell(d); };

  const he = lang === 'he';
  const t = {
    en: { basic: 'Basic', advanced: 'Advanced',
      startTitle: 'Spell scales', startHint: 'You get a scale name and write its notes from the formula, one by one.', start: 'Start',
      spell: 'Spell the scale', done: 'Correct!', formula: 'Formula', nextNote: 'The next note',
      retry: 'That note isn’t in this scale. Try again.', reset: 'Streak reset. Check the formula.',
      next: 'Next scale', hear: 'Hear the scale' },
    he: { basic: 'בסיסי', advanced: 'מתקדם',
      startTitle: 'אייתו סולמות', startHint: 'מקבלים שם של סולם וכותבים את התווים שלו לפי הנוסחה, תו אחרי תו.', start: 'התחלה',
      spell: 'אייתו את הסולם', done: 'נכון!', formula: 'נוסחה', nextNote: 'התו הבא',
      retry: 'התו הזה לא בסולם. נסו שוב.', reset: 'הרצף התאפס. בדקו את הנוסחה.',
      next: 'הסולם הבא', hear: 'השמעת הסולם' },
  }[lang];

  const diffs = ['basic', 'advanced'] as Diff[];
  const scaleGlyph = icon(<><path d="M4 19h4v-4h4v-4h4V7h4" /></>, 32);

  return (
    <PracticeColumn desktop={desktop} rtl={rtl} side={!!desktop && !!ch} top={<>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: ch ? 'space-between' : 'center' }}>
        {ch && <BackButton onClick={() => { mic.stop(); setCh(null); }} />}
        <Segment label={he ? 'רמה' : 'Level'} value={diff} onChange={onDiff}
          items={diffs.map(d => ({ id: d, label: d === 'basic' ? t.basic : t.advanced }))} />
      </div>

      <StreakBoard streak={streak} best={best} lang={lang} flush />
    </>}>

      {!ch ? (
        <StartPanel glyph={scaleGlyph} title={t.startTitle} hint={t.startHint} label={t.start} onStart={() => startSpell()} />
      ) : (
        <>
          <Ask desktop={desktop} notation
            kicker={phase === 'done' ? t.done : t.spell}
            title={ch.root}
            name={scaleName(ch.scale)}
            line={<>{t.formula} <bdi dir="auto">{SCALE_DATA[ch.scale][lang].formula}</bdi></>} />
          <SpellBoxes small notes={ch.notes} filled={filled} labels={ch.notes.map((_, i) => String(i + 1))} done={phase === 'done'} />

          {phase === 'spell' ? (
            <>
              <Status>{hint && t[hint]}</Status>
              <Card ref={answerArea} title={t.nextNote}>
                <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))', gap: 6 }}>
                  {NOTE_BANK.map(n => (
                    <AnswerTile key={n} onClick={() => pick(n)} state={errBtn === n ? 'flash' : 'idle'}>{n}</AnswerTile>
                  ))}
                </div>
              </Card>
              <PlayToAnswer lang={lang} mic={mic} />
            </>
          ) : (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <WhiteButton onClick={() => startSpell()}>{t.next}</WhiteButton>
              <SoftButton onClick={() => playScale(ch.midis)}>{icon(<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />, 15)}{t.hear}</SoftButton>
            </div>
          )}
        </>
      )}
    </PracticeColumn>
  );
}
