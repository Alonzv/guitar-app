import { useState } from 'react';
import { Note } from '@tonaljs/tonal';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';
import { Chips, icon } from '../ChordBuilder/Stage';
import { StopActions } from '../Transit/StopActions';
import { Sheet } from '../Workspace/Sheet';
import { pickOne } from '../../utils/random';
import { prettyNote } from '../../utils/dotLabels';
import { KEY_ROOTS, keyRoot } from '../../utils/melodyChords';

// ── Circle of fifths ───────────────────────────────────────────────────────────
// Tap a note and the wheel turns it to the top: it is the key now, and the
// chords that belong to it light up around it. The middle opens the full choice.

const MAJOR = ['C','G','D','A','E','B','F#','Db','Ab','Eb','Bb','F'];
const MINOR = ['A','E','B','F#','C#','G#','Eb','Bb','F','C','G','D'];

/** The key's chords by their distance from it round the circle: [outer ring, inner ring]. */
const ROLES: Record<'major' | 'minor', [Record<number, string>, Record<number, string>]> = {
  major: [{ 0: 'I', 11: 'IV', 1: 'V' }, { 0: 'vi', 11: 'ii', 1: 'iii', 2: 'vii°' }],
  minor: [{ 0: 'III', 11: 'VI', 1: 'VII' }, { 0: 'i', 11: 'iv', 1: 'v', 2: 'ii°' }],
};

// The labels turn back by the same amount on the same curve, so they stay
// upright all the way round.
const WHEEL_TURN = 'transform 0.7s cubic-bezier(0.37, 0, 0.63, 1)';
/** The nearest turn that brings slice `i` to the top. */
const turnTo = (from: number, i: number) => {
  const d = (((-i * 30 - from) % 360) + 540) % 360 - 180;
  return from + d;
};

// ── Geometry ───────────────────────────────────────────────────────────────────
const SIZE   = 380;
const CX     = SIZE / 2;
const CY     = SIZE / 2;
const R_O_O  = 180;
const R_O_I  = 124;
const R_I_O  = 120;
const R_I_I  = 70;
const TOTAL  = 12;
const SLICE  = (2 * Math.PI) / TOTAL;
const GAP    = 0.013;

function polar(a: number, r: number) {
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}
function arcPath(startAngle: number, rOuter: number, rInner: number): string {
  const a1 = startAngle + GAP, a2 = startAngle + SLICE - GAP;
  const o1 = polar(a1, rOuter), o2 = polar(a2, rOuter);
  const i1 = polar(a1, rInner), i2 = polar(a2, rInner);
  return `M${o1.x} ${o1.y} A${rOuter} ${rOuter} 0 0 1 ${o2.x} ${o2.y} L${i2.x} ${i2.y} A${rInner} ${rInner} 0 0 0 ${i1.x} ${i1.y}Z`;
}
function midPt(startAngle: number, r: number) {
  const a = startAngle + SLICE / 2;
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}

export function ChordWheel({ desktop }: { desktop?: boolean }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const [at, setAt] = useState(0);            // the key's place on the circle
  const [minor, setMinor] = useState(false);
  const [turn, setTurn] = useState(0);
  const [choosing, setChoosing] = useState(false);

  const go = (i: number, m: boolean) => { setAt(i); setMinor(m); setTurn(t => turnTo(t, i)); };
  const goKey = (chroma: number, m: boolean) => go((m ? MINOR : MAJOR).findIndex(n => Note.chroma(n) === chroma), m);
  const roll = () => go(pickOne(MAJOR.map((_, i) => i).filter(i => i !== at)), pickOne([true, false]));

  const root = (minor ? MINOR : MAJOR)[at];
  const chroma = Note.chroma(root) ?? 0;
  const kind = minor ? (he ? 'מינור' : 'minor') : (he ? 'מז׳ור' : 'major');
  const startAngle = (i: number) => -Math.PI / 2 - SLICE / 2 + i * SLICE;
  const onKey = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };

  const slice = (i: number, inner: boolean) => {
    const sa = startAngle(i);
    const role = ROLES[minor ? 'minor' : 'major'][inner ? 1 : 0][(i - at + 12) % 12];
    const isKey = inner === minor && i === at;
    // Inside the key this one is diminished, not minor.
    const name = inner ? `${prettyNote(MINOR[i])}${role?.endsWith('°') ? '°' : 'm'}` : prettyNote(MAJOR[i]);
    const mid = midPt(sa, inner ? (R_I_O + R_I_I) / 2 : (R_O_O + R_O_I) / 2);
    const ink = isKey ? T.onPrimary : role ? T.text : T.textMuted;
    const pick = () => go(i, inner);
    return (
      <g key={`${inner}${i}`}>
        <path d={inner ? arcPath(sa, R_I_O, R_I_I) : arcPath(sa, R_O_O, R_O_I)} role="button" tabIndex={0} aria-pressed={isKey}
          aria-label={`${prettyNote(inner ? MINOR[i] : MAJOR[i])} ${inner ? (he ? 'מינור' : 'minor') : (he ? 'מז׳ור' : 'major')}`}
          fill={isKey ? T.primary : role ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)'} stroke="#000" strokeWidth={3} strokeLinejoin="round"
          style={{ cursor: 'pointer', transition: 'fill 500ms ease' }} onClick={pick} onKeyDown={onKey(pick)} />
        <g style={{ pointerEvents: 'none', transform: `rotate(${-turn}deg)`, transformOrigin: `${mid.x}px ${mid.y}px`, transformBox: 'view-box', transition: WHEEL_TURN }}>
          <text x={mid.x} y={role ? mid.y - 5 : mid.y} textAnchor="middle" dominantBaseline="middle" fontFamily="var(--su-display)"
            fontSize={(inner ? 11 : 13) + (role ? (inner ? 3 : 4) : 0)} fontWeight={role ? 700 : 500} fill={ink}>{name}</text>
          {role && (
            <text x={mid.x} y={mid.y + (inner ? 9 : 10)} textAnchor="middle" dominantBaseline="middle" fontSize={inner ? 9 : 10} fontWeight={500}
              fontStyle="italic" fontFamily="'New York', ui-serif, Georgia, serif" fill={ink}>{role}</text>
          )}
        </g>
      </g>
    );
  };

  // The key's marker stays at the top: outside the outer ring for major, inside the inner one for minor.
  const arcR = minor ? R_I_I - 7 : R_O_O + 7;
  const p1 = polar(startAngle(0) + GAP, arcR), p2 = polar(startAngle(1) - GAP, arcR);

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <StopActions>
        <button onClick={roll} className="lg lg-circle gc-no-bar" aria-label={he ? 'סולם אקראי' : 'Random key'} style={{ color: T.text }}>
          {icon(<><rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="9" cy="9" r="0.6" fill="currentColor" /><circle cx="15" cy="15" r="0.6" fill="currentColor" /><circle cx="15" cy="9" r="0.6" fill="currentColor" /><circle cx="9" cy="15" r="0.6" fill="currentColor" /></>)}
        </button>
      </StopActions>

      <svg viewBox={`-10 -10 ${SIZE + 20} ${SIZE + 20}`} role="group" aria-label={he ? 'מעגל החמישיות' : 'Circle of fifths'} direction="ltr"
        style={{ display: 'block', width: '100%', maxWidth: desktop ? 580 : 420 }}>
        <g style={{ transform: `rotate(${turn}deg)`, transformOrigin: `${CX}px ${CY}px`, transformBox: 'view-box', transition: WHEEL_TURN, willChange: 'transform' }}>
          {MAJOR.map((_, i) => slice(i, false))}
          {MINOR.map((_, i) => slice(i, true))}
        </g>
        <path d={`M${p1.x} ${p1.y} A${arcR} ${arcR} 0 0 1 ${p2.x} ${p2.y}`} fill="none" stroke={T.text} strokeWidth={3} strokeLinecap="round" />

        {/* The middle: the key, and the way to choose another */}
        <g role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`${he ? 'בחירת סולם' : 'Choose a key'}: ${prettyNote(root)} ${kind}`}
          onClick={() => setChoosing(true)} onKeyDown={onKey(() => setChoosing(true))} style={{ cursor: 'pointer' }}>
          <circle cx={CX} cy={CY} r={56} fill="rgba(255,255,255,0.08)" />
          <text x={CX} y={CY + 6} textAnchor="middle" fontSize={42} fontWeight={700} letterSpacing="-1.5" fontFamily="var(--su-display)" fill={T.text}>{prettyNote(root)}</text>
          <text x={CX} y={CY + 25} textAnchor="middle" fontSize={13} fontWeight={500} fill={T.textMuted} fontFamily="var(--gc-font)">{kind}</text>
          <path d={`M${CX - 5} ${CY + 36} l5 5 l5 -5`} fill="none" stroke={T.textMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>

      <span style={{ fontSize: 14, color: T.textMuted, textAlign: 'center' }}>
        {he ? 'הקישו על תו כדי לעבור אליו. האקורדים המוארים שייכים לסולם.' : 'Tap a note to move to it. The lit chords belong to the key.'}
      </span>

      {choosing && (
        <Sheet onClose={() => setChoosing(false)} maxWidth={400} title={he ? 'בחירת סולם' : 'Choose a key'}>
          <Chips label={he ? 'סוג' : 'Type'} cols={2} value={minor ? 'minor' : 'major'} onChange={m => goKey(chroma, m === 'minor')}
            items={[{ id: 'major', label: he ? 'מז׳ור' : 'Major' }, { id: 'minor', label: he ? 'מינור' : 'Minor' }]} />
          {/* Choosing the note closes the window, so the turn is seen. */}
          <Chips label={he ? 'תו השורש' : 'Root note'} cols={6} value={String(chroma)} onChange={i => { goKey(Number(i), minor); setChoosing(false); }}
            items={KEY_ROOTS.map((_, i) => ({ id: String(i), label: prettyNote(keyRoot(i, minor)) }))} />
        </Sheet>
      )}
    </div>
  );
}
