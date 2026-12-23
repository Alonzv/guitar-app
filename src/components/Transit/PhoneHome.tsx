import { useMemo, useState, type ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { searchStops } from '../../data/tools';
import type { Pick } from '../../services/pick';
import { answersFor, type Answer } from '../../utils/answers';
import { useSetup } from '../../utils/setup';
import { MiniFretboard } from '../Fretboard/MiniFretboard';
import { icon } from '../ChordBuilder/Stage';
import { InstrumentToggle } from '../InstrumentToggle';
import { Sheet } from '../Workspace/Sheet';
import { Wordmark } from '../Wordmark';
import { StopSearch } from './StopSearch';
import { ToolGrid } from './ToolGrid';
import { SettingsRows } from './SettingsRows';

// ── The phone's first screen ─────────────────────────────────────────────────
// You come with a question. The search answers it (a chord with its shape, a
// scale, an interval, each opening its tool right there), and under it is every
// tool, once, by name, on one screen.
//
// Left out on purpose: what you did last, ways to start, explanations.

function Chevron() {
  const { rtl } = useLang();
  return <span aria-hidden style={{ display: 'flex', flex: 'none', color: 'rgba(235,235,245,0.3)' }}>{icon(<path d={rtl ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />, 18)}</span>;
}

function AnswerRow({ a, onOpen }: { a: Answer; onOpen: () => void }) {
  const { lang } = useLang();
  const { tuning } = useSetup();
  return (
    <button onClick={onOpen} className="gc-no-bar" data-press="soft" style={{
      width: '100%', minHeight: 72, padding: a.chord ? '16px 18px' : '12px 18px', borderRadius: 22, background: T.bgCard, color: T.text,
      display: 'flex', alignItems: 'center', gap: 14, textAlign: 'start',
    }}>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}>
        <span className="gc-notation" dir={a.words ? 'auto' : 'ltr'} style={a.chord
          ? { fontFamily: 'var(--su-display)', fontSize: 38, lineHeight: '44px', fontWeight: 700, letterSpacing: '-0.03em' }
          : { fontSize: 18, fontWeight: 600 }}>{a.title}</span>
        <span style={{ fontSize: 14, lineHeight: '20px', color: T.textMuted }}>
          {a.kind[lang]}{a.notes && <> · <bdi dir="ltr" className="gc-notation">{a.notes}</bdi></>}
        </span>
      </span>
      {a.chord
        ? <span dir="ltr" style={{ width: 148, flex: 'none' }}><MiniFretboard voicing={a.chord.shape} tuning={tuning.notes} chord={a.chord.name} position nested /></span>
        : <Chevron />}
    </button>
  );
}

/** Coming back from an answer, the other answers are still there. */
let asked = '';

export function PhoneHome({ onGo, account }: {
  onGo: (stopId: string, sub?: string, pick?: Pick) => void;
  /** Sign in, or the account's own rows. */
  account: ReactNode;
}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { tuning } = useSetup();
  const [q, show] = useState(asked);
  const setQ = (v: string) => { asked = v; show(v); };
  const [settings, setSettings] = useState(false);
  const answers = useMemo(() => answersFor(q, tuning.notes, he), [q, tuning, he]);
  const tools = searchStops(q);
  const tool = (id: string) => { asked = ''; onGo(id); };
  const open = (a: Answer) => onGo(a.stop, a.sub, a.pick);

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: 'calc(12px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 'clamp(12px, 2.2dvh, 18px)' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Wordmark size={30} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <InstrumentToggle />
          <button onClick={() => setSettings(true)} className="lg lg-circle gc-no-bar" aria-haspopup="dialog" aria-label={he ? 'הגדרות וחשבון' : 'Settings and account'} style={{ color: T.text }}>
            {icon(<><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>, 20)}
          </button>
        </div>
      </header>

      <StopSearch value={q} onChange={setQ} large placeholder={he ? 'Am, טרצה קטנה, טיונר' : 'Am, minor third, tuner'}
        onSubmit={() => { if (answers[0]) open(answers[0]); else if (q && tools[0]) tool(tools[0].id); }} />

      {answers.length > 0 ? (
        <section aria-label={he ? 'תשובות' : 'Answers'} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {answers.map(a => <AnswerRow key={a.id} a={a} onOpen={() => open(a)} />)}
        </section>
      ) : <ToolGrid stops={tools} onGo={tool} />}
      <span aria-live="polite" className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
        {answers[0]?.title}
      </span>

      {settings && (
        <Sheet onClose={() => setSettings(false)} title={he ? 'הגדרות' : 'Settings'} maxWidth={420}>
          <SettingsRows />
          {account}
        </Sheet>
      )}
    </div>
  );
}
