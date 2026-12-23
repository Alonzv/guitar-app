import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { LINES, type Stop } from '../../data/tools';

/** The tools by name, two to a row, under what they are for. The rows give a
 *  little on a short phone, so all of them stay on one screen. */
export function ToolGrid({ stops, onGo }: { stops: Stop[]; onGo: (stopId: string) => void }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const groups = LINES.map(line => ({ line, stops: stops.filter(s => s.line === line.id) })).filter(g => g.stops.length);
  if (!groups.length) return <p className="su-sub" style={{ padding: '16px 4px' }}>{he ? 'לא מצאנו. נסו שם של אקורד, סולם, אינטרוול או כלי.' : 'Nothing found. Try a chord, a scale, an interval or a tool.'}</p>;
  return (
    <nav aria-label={he ? 'כלים' : 'Tools'} style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(10px, 2dvh, 16px)' }}>
      {groups.map(({ line, stops: ls }) => (
        <section key={line.id} style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(5px, 1dvh, 8px)' }}>
          <h2 style={{ margin: '0 6px', fontSize: 14, lineHeight: '18px', fontWeight: 600, color: T.textMuted }}>{line.name[lang]}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'clamp(6px, 1dvh, 8px)' }}>
            {ls.map(s => (
              <button key={s.id} onClick={() => onGo(s.id)} className="gc-no-bar gc-notation" data-press="soft" style={{
                minHeight: 'clamp(40px, 6.6dvh, 52px)', padding: '0 16px', borderRadius: 18, background: T.bgCard, color: T.text,
                display: 'flex', alignItems: 'center', textAlign: 'start', fontSize: 16, lineHeight: '20px', fontWeight: 600,
              }}>{s.name[lang]}</button>
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
