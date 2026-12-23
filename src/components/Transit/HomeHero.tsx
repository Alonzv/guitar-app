import type { ReactNode } from 'react';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { stopById } from '../../data/tools';
import { useSetup } from '../../utils/setup';

// ── Home: one thing to continue, three ways to start ─────────────────────────

interface Props {
  lastStop: string;
  onGo: (stopId: string) => void;
}

function Chevron({ rtl }: { rtl: boolean }) {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="rgba(235,235,245,0.3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
      style={{ flex: 'none', transform: rtl ? 'scaleX(-1)' : undefined }}>
      <path d="m1 1 6 6-6 6" />
    </svg>
  );
}

const icon = (d: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);

export function HomeHero({ lastStop, onGo }: Props) {
  const { lang, rtl } = useLang();
  const he = lang === 'he';
  const { bass } = useSetup();
  const last = stopById(lastStop);

  const starts = [
    { id: 'scales', title: he ? 'סולם על הצוואר' : 'See a scale', note: he ? 'בוחרים סולם ורואים איפה מנגנים אותו.' : 'Pick one and see where to play it.',
      icon: icon(<path d="M4 18h4v-4h4v-4h4V6h4" />) },
    { id: 'chord-builder', title: he ? 'למצוא אקורד' : 'Find a chord', note: he ? 'בוחרים אקורד ורואים איך לנגן אותו.' : 'Pick one and see how to play it.',
      icon: icon(<><rect x="3" y="5" width="5" height="14" rx="1.5" /><rect x="10" y="5" width="5" height="14" rx="1.5" /><rect x="17" y="5" width="4" height="14" rx="1.5" /></>) },
    { id: 'tuner', title: he ? (bass ? 'לכוון את הבס' : 'לכוון את הגיטרה') : 'Tune up', note: he ? 'לפני שמתחילים לנגן.' : 'Get in tune before you play.',
      icon: icon(<><path d="M12 20V10" /><path d="M5.6 7.6a9 9 0 0 1 12.8 0" /><path d="M8.5 10.5a5 5 0 0 1 7 0" /></>) },
  ];

  let card: ReactNode;
  if (last) {
    card = (
      <button onClick={() => onGo(last.id)} data-press="soft" className="su-row gc-no-bar gc-notation" style={{ minHeight: 88, padding: '0 22px', borderRadius: 26, background: T.bgCard }}>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontFamily: 'var(--su-display)', fontSize: 22, fontWeight: 700 }}>{last.name[lang]}</span>
          <span style={{ fontSize: 15, color: T.textMuted }}>{he ? 'מאיפה שעצרתם' : 'Where you left off'}</span>
        </span>
        <Chevron rtl={rtl} />
      </button>
    );
  }

  return (
    <>
      {card && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="su-h2">{he ? 'להמשיך' : 'Continue'}</h2>
          {card}
        </section>
      )}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="su-h2">{he ? 'להתחיל משהו חדש' : 'Start something new'}</h2>
        <div className="su-group">
          {starts.map(s => (
            <button key={s.id} onClick={() => onGo(s.id)} className="su-row gc-no-bar" data-press="soft" style={{ minHeight: 76 }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,0.08)', color: T.tintLabel, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{s.icon}</span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 17, fontWeight: 600 }}>{s.title}</span>
                <span style={{ fontSize: 15, color: T.textMuted }}>{s.note}</span>
              </span>
              <Chevron rtl={rtl} />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
