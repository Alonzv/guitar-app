import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { LINES, MENU_STOPS, type Stop } from '../../data/tools';

// ── Stop list ────────────────────────────────────────────────────────────────
// The Mac sidebar: every tool by name, grouped by what it is for.

interface Props {
  stops?: Stop[];
  current?: string;
  onGo: (stopId: string) => void;
  /** Side by side, for a short window. */
  columns?: number;
}

export function StopList({ stops = MENU_STOPS, current, onGo, columns = 1 }: Props) {
  const { lang } = useLang();
  const he = lang === 'he';
  const groups = LINES.map(l => ({ line: l, stops: stops.filter(s => s.line === l.id) })).filter(g => g.stops.length);

  if (!groups.length) {
    return <p className="su-sub" style={{ padding: '24px 4px' }}>{he ? 'לא מצאנו כלי כזה.' : 'No tool by that name.'}</p>;
  }

  return (
    <nav aria-label={he ? 'כלים' : 'Tools'} style={columns > 1 ? { columns, columnGap: 10 } : { display: 'flex', flexDirection: 'column', gap: 18 }}>
      {groups.map(({ line, stops: ls }) => (
        <div key={line.id} style={{ display: 'flex', flexDirection: 'column', gap: 1, ...(columns > 1 ? { breakInside: 'avoid', paddingBottom: 14 } : null) }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: T.textDim, padding: '0 12px 6px' }}>{line.name[lang]}</span>
          {ls.map(s => {
            const on = s.id === current;
            return (
              <button key={s.id} onClick={() => onGo(s.id)} aria-current={on ? 'page' : undefined}
                className={`gc-no-bar gc-notation${on ? ' lg-on' : ''}`} data-press="soft"
                style={{
                  height: 34, borderRadius: 10, padding: '0 12px', display: 'flex', alignItems: 'center',
                  fontSize: 14, fontWeight: on ? 600 : 500, textAlign: 'start',
                  color: on ? T.text : 'rgba(235,235,245,0.78)',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                {s.name[lang]}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
