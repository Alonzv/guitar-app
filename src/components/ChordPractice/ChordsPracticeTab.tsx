import { useCallback, useEffect, useRef, useState } from 'react';
import { Chord as TonalChord, Note } from '@tonaljs/tonal';
import { NOTE_BANK, pcOf } from '../ScaleTrainer/engine';
import { playMidi } from '../../utils/audioPlayback';
import { answeredRight, answeredWrong } from '../../practice/feedback';
import { StreakBoard } from '../Practice/StreakBoard';
import { PlayToAnswer } from '../Practice/PlayToAnswer';
import { useMicNotes } from '../../practice/useMicNotes';
import { T } from '../../theme';
import { icon, SoftButton } from '../ChordBuilder/Stage';
import { Segment } from '../ChordBuilder/Stage';
import { PracticeColumn, StartPanel, Ask, SpellBoxes, AnswerTile, Status, Card, WhiteButton } from '../Practice/kit';
import { useLang } from '../../contexts/LanguageContext';

// ── Training: chords ─────────────────────────────────────────────────────────
// Spelling a chord. (Hearing one is EarTraining/ChordPath.) Difficulty toggle + the shared
// second-chance streak (first wrong answer is forgiven with a palette-Error
// flash; a second wrong on the same chord resets the streak). Colours come only
// from the palette — never generic green/red.

// Hard-coded theory content (do NOT generate) — names + formulas.
const chordData: Record<string, { name: string; formula: string }> = {
  maj:  { name: 'Major',        formula: '1-3-5' },
  min:  { name: 'Minor',        formula: '1-b3-5' },
  maj7: { name: 'Major 7',      formula: '1-3-5-7' },
  min7: { name: 'Minor 7',      formula: '1-b3-5-b7' },
  dom7: { name: 'Dominant 7',   formula: '1-3-5-b7' },
  dim:  { name: 'Diminished',   formula: '1-b3-b5' },
  aug:  { name: 'Augmented',    formula: '1-3-#5' },
};
const TONAL_SUFFIX: Record<string, string> = {
  maj: '', min: 'm', maj7: 'maj7', min7: 'm7', dom7: '7', dim: 'dim', aug: 'aug',
};
const BASIC: string[] = ['maj', 'min', 'maj7', 'min7', 'dom7'];
const ADVANCED: string[] = [...BASIC, 'dim', 'aug'];
// Common roots only — keeps the enharmonic spelling answerable from the bank.
const ROOT_POOL = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb'];
const BANK = new Set<string>(NOTE_BANK as readonly string[]);

type Diff = 'basic' | 'advanced';

interface Challenge { root: string; quality: string; chordName: string; notes: string[]; degrees: string[]; midis: number[] }

function makeChallenge(diff: Diff): Challenge {
  const pool = diff === 'advanced' ? ADVANCED : BASIC;
  for (let attempt = 0; attempt < 200; attempt++) {
    const root = ROOT_POOL[Math.floor(Math.random() * ROOT_POOL.length)];
    const quality = pool[Math.floor(Math.random() * pool.length)];
    const chordName = root + TONAL_SUFFIX[quality];
    const notes = TonalChord.get(chordName).notes;
    if (!notes.length) continue;
    if (!notes.every(n => BANK.has(n))) continue;   // spelling must be answerable from the bank
    const degrees = chordData[quality].formula.split('-');
    if (degrees.length !== notes.length) continue;
    // ascending MIDI for playback
    let prev = -Infinity;
    const midis = notes.map(n => { let m = Note.midi(n + '3') ?? 48; while (m <= prev) m += 12; prev = m; return m; });
    return { root, quality, chordName, notes, degrees, midis };
  }
  // Fallback — C major always works.
  const notes = TonalChord.get('C').notes;
  return { root: 'C', quality: 'maj', chordName: 'C', notes, degrees: ['1', '3', '5'], midis: notes.map((_, i) => 48 + [0, 4, 7][i]) };
}

const STORE = 'scaleup_chord_practice';
const loadBest = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}').best ?? 0; } catch { return 0; } };
const saveBest = (best: number) => { try { localStorage.setItem(STORE, JSON.stringify({ best })); } catch { /* private mode */ } };

export function ChordsPracticeTab({ desktop }: { desktop?: boolean }) {
  const { lang, rtl } = useLang();
  const [diff, setDiff] = useState<Diff>('basic');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [filled, setFilled] = useState(1);          // degree 1 (root) pre-filled
  const [phase, setPhase] = useState<'spell' | 'done'>('spell');
  const [wrongs, setWrongs] = useState(0);          // wrong taps on the current chord
  const [errBtn, setErrBtn] = useState<string | null>(null);
  const [hint, setHint] = useState<'retry' | 'wrongSpot' | 'reset' | null>(null);

  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState<number>(loadBest);
  const errTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerArea = useRef<HTMLDivElement>(null);   // shakes on a wrong answer
  useEffect(() => () => { if (errTimer.current) clearTimeout(errTimer.current); }, []);

  const start = useCallback((d: Diff = diff) => {
    setChallenge(makeChallenge(d));
    setFilled(1); setPhase('spell'); setWrongs(0); setErrBtn(null); setHint(null);
  }, [diff]);

  const handlePick = useCallback((name: string) => {
    if (!challenge || phase !== 'spell') return;
    const expected = challenge.notes[filled];
    const rightPitch = pcOf(name) === pcOf(expected);
    const used = new Set(challenge.notes.slice(0, filled).map(n => n[0]));
    const repeatsLetter = name[0] !== expected[0] && used.has(name[0]);
    const accept = name === expected || (rightPitch && !repeatsLetter);

    if (accept) {
      setErrBtn(null); setHint(null);
      const next = filled + 1;
      setFilled(next);
      if (next === challenge.notes.length) {
        // chord complete — count it unless the run already broke this chord
        if (wrongs === 0) {   // streak grows only on a clean, first-try chord
          setStreak(s => { const v = s + 1; setBest(b => { const nb = Math.max(b, v); if (nb !== b) saveBest(nb); return nb; }); return v; });
        }
        answeredRight();
        setPhase('done');
      }
    } else {
      answeredWrong(answerArea.current);
      setErrBtn(name);
      const w = wrongs + 1;
      setWrongs(w);
      // A chord tone picked out of turn is a different mistake from a note that
      // isn't in the chord at all — saying "not in this chord" about the root
      // tells a learner their correct answer was wrong.
      const inChord = challenge.notes.some(n => pcOf(n) === pcOf(name));
      if (w >= 2) { setStreak(0); setHint('reset'); } else { setHint(inChord ? 'wrongSpot' : 'retry'); }
      if (errTimer.current) clearTimeout(errTimer.current);
      errTimer.current = setTimeout(() => setErrBtn(null), 500);
    }
  }, [challenge, phase, filled, wrongs]);

  const playChord = () => { if (challenge) challenge.midis.forEach(m => playMidi(m, 1.1)); };

  // Answer by playing: the played note's pitch picks the bank note with it.
  const mic = useMicNotes(midi => {
    if (!challenge || phase !== 'spell') return;
    const pc = ((midi % 12) + 12) % 12;
    const expected = challenge.notes[filled];
    handlePick(pcOf(expected) === pc ? expected : (NOTE_BANK.find(n => pcOf(n) === pc) ?? expected));
  });

  const qName = challenge ? chordData[challenge.quality].name : '';
  const formula = challenge ? chordData[challenge.quality].formula : '';

  const he = lang === 'he';
  const t = {
    en: { basic: 'Basic', advanced: 'Advanced',
      startTitle: 'Spell chords', startHint: 'You get a chord name and write its notes from the formula, one by one.', start: 'Start',
      spell: 'Spell the chord', done: 'Correct!', formula: 'Formula', nextNote: 'The next note',
      retry: 'That note isn’t in this chord. Try again.', wrongSpot: 'That note is in the chord, but not in this spot.', reset: 'Streak reset. Check the formula.',
      next: 'Next chord', hear: 'Hear the chord' },
    he: { basic: 'בסיסי', advanced: 'מתקדם',
      startTitle: 'אייתו אקורדים', startHint: 'מקבלים שם של אקורד וכותבים את התווים שלו לפי הנוסחה, תו אחרי תו.', start: 'התחלה',
      spell: 'אייתו את האקורד', done: 'נכון!', formula: 'נוסחה', nextNote: 'התו הבא',
      retry: 'התו הזה לא באקורד. נסו שוב.', wrongSpot: 'התו הזה באקורד, אבל לא במקום הזה.', reset: 'הרצף התאפס. בדקו את הנוסחה.',
      next: 'האקורד הבא', hear: 'השמעת האקורד' },
  }[lang];

  const diffs = ['basic', 'advanced'] as Diff[];
  const chordGlyph = icon(<><circle cx="7" cy="17" r="2.5" /><circle cx="17" cy="15" r="2.5" /><path d="M9.5 17V6l10-2v11" /></>, 32);

  return (
    <PracticeColumn desktop={desktop} rtl={rtl} side={!!desktop && !!challenge} top={<>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Segment label={he ? 'רמה' : 'Level'} value={diff}
          onChange={d => { setDiff(d); if (challenge) start(d); }}
          items={diffs.map(d => ({ id: d, label: d === 'basic' ? t.basic : t.advanced }))} />
      </div>

      <StreakBoard streak={streak} best={best} lang={lang} flush />
    </>}>

      {!challenge ? (
        <StartPanel glyph={chordGlyph} title={t.startTitle} hint={t.startHint} label={t.start} onStart={() => start()} />
      ) : (
        <>
          <Ask desktop={desktop} notation
            kicker={phase === 'done' ? t.done : t.spell}
            title={<>{challenge.root}<span style={{ color: T.textMuted }}>{TONAL_SUFFIX[challenge.quality]}</span></>}
            name={qName}
            line={<>{t.formula} <bdi dir="ltr">{formula}</bdi></>} />
          <SpellBoxes notes={challenge.notes} filled={filled} labels={challenge.degrees} done={phase === 'done'} />

          {phase === 'spell' ? (
            <>
              <Status>{hint && t[hint]}</Status>
              <Card ref={answerArea} title={t.nextNote}>
                <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))', gap: 6 }}>
                  {NOTE_BANK.map(n => (
                    <AnswerTile key={n} onClick={() => handlePick(n)} state={errBtn === n ? 'flash' : 'idle'}>{n}</AnswerTile>
                  ))}
                </div>
              </Card>
              <PlayToAnswer lang={lang} mic={mic} />
            </>
          ) : (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <WhiteButton onClick={() => start()}>{t.next}</WhiteButton>
              <SoftButton onClick={playChord}>{icon(<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />, 15)}{t.hear}</SoftButton>
            </div>
          )}
        </>
      )}
    </PracticeColumn>
  );
}
