import { T } from '../theme';
import { useLang } from '../contexts/LanguageContext';
import { updateSetup, useSetup, type Instrument } from '../utils/setup';

// ── Guitar / bass ────────────────────────────────────────────────────────────
// One switch for the whole app: every tool with a neck in it follows, with six
// strings or four.

const NAMES: { id: Instrument; en: string; he: string }[] = [
  { id: 'guitar', en: 'Guitar', he: 'גיטרה' }, { id: 'bass', en: 'Bass', he: 'בס' },
];

export function InstrumentToggle() {
  const { lang } = useLang();
  const { instrument } = useSetup();
  return (
    <div role="radiogroup" aria-label={lang === 'he' ? 'כלי נגינה' : 'Instrument'} className="lg"
      style={{ height: 44, borderRadius: 22, padding: 4, boxSizing: 'border-box', display: 'flex', flex: 'none' }}>
      {NAMES.map(n => {
        const on = n.id === instrument;
        return (
          <button key={n.id} role="radio" aria-checked={on} onClick={() => updateSetup({ instrument: n.id })} className="gc-no-bar"
            style={{ height: 36, padding: '0 12px', borderRadius: 18, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', background: on ? T.text : 'transparent', color: on ? '#000' : T.text, transition: 'background 200ms ease' }}>
            {n[lang]}
          </button>
        );
      })}
    </div>
  );
}
