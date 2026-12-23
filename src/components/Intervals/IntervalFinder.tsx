import { useState } from 'react';
import { Neck, type NeckDot } from '../Fretboard/Neck';
import { Chips, PlayButton, icon } from '../ChordBuilder/Stage';
import { Sheet } from '../Workspace/Sheet';
import { useLang } from '../../contexts/LanguageContext';
import { getPick } from '../../services/pick';
import { useSetup } from '../../utils/setup';
import { playIntervalTwice } from '../../utils/audioPlayback';
import { prettyNote } from '../../utils/dotLabels';
import { INTERVALS, describeInterval, intervalPlaces, spellInterval, type Place } from '../../utils/intervals';
import { T } from '../../theme';

// ── Intervals ────────────────────────────────────────────────────────────────
// Two ways in, one answer. Heard a name? Tap the title, choose it and the note it
// starts from, and see it on the neck. Saw two notes in a lick? Tap them, and the title says what they are.
// Nothing sounds until Play.

/** The interval that was searched for, near the fifth fret; from D when no note was named. */
function asked(neck: readonly number[], lastFret: number): Place[] | null {
  const want = getPick().interval;
  if (!want) return null;
  const list = intervalPlaces(want.semis, lastFret, neck).filter(([a]) => (neck[a.string] + a.fret) % 12 === (want.from ?? 2));
  return list.length ? list.reduce((best, p) => (Math.abs(p[0].fret - 5) < Math.abs(best[0].fret - 5) ? p : best)) : null;
}

const same = (a: Place, b: Place) => a.string === b.string && a.fret === b.fret;

export function IntervalFinder({ desktop }: { desktop?: boolean }) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { bass, neck } = useSetup();
  const midiAt = (p: Place) => neck[p.string] + p.fret;
  const lastFret = desktop ? 15 : 12;
  // Opens on a minor 3rd from D. One note while the second is still to be tapped.
  const [notes, setNotes] = useState<Place[]>(() => asked(neck, lastFret) ?? [{ string: 1, fret: 5 }, { string: 2, fret: 3 }]);
  const [choosing, setChoosing] = useState(false);

  // From guitar to bass and back: the same interval from the same note, where that neck has it.
  const [on, setOn] = useState(neck);
  if (on !== neck) {
    setOn(neck);
    if (notes.some(p => p.string >= neck.length) || (notes.length === 2 && on[notes[1].string] - on[notes[0].string] !== neck[notes[1].string] - neck[notes[0].string])) {
      const midis = notes.map(p => on[p.string] + p.fret);
      const n = midis.length === 2 ? Math.abs(midis[1] - midis[0]) : 3, note = Math.min(...midis) % 12;
      const fits = (d: number) => intervalPlaces(d, lastFret, neck).filter(([a]) => (neck[a.string] + a.fret) % 12 === note);
      const list = fits(n).length ? fits(n) : fits(n % 12 || 12);
      setNotes(list[0] ?? [{ string: 1, fret: 5 }, { string: 2, fret: 3 }]);
    }
  }

  const pair = notes.length === 2;
  const [low, high] = pair && midiAt(notes[1]) < midiAt(notes[0]) ? [notes[1], notes[0]] : notes;
  const semis = pair ? midiAt(high) - midiAt(low) : 0;
  const info = describeInterval(semis);
  const spelled = pair ? spellInterval(midiAt(low), semis).map(prettyNote) : [];

  /** The places where the interval starts from this note (0 = C). */
  const placesFrom = (note: number, n: number) => intervalPlaces(n, lastFret, neck).filter(([a]) => midiAt(a) % 12 === note);
  const from = midiAt(low) % 12;
  // The arrows keep the two notes and move the hand.
  const places = pair ? placesFrom(from, semis) : [];
  const at = places.findIndex(([a, b]) => same(a, low) && same(b, high));

  /** The place closest to where the hand is now. */
  const nearest = (list: [Place, Place][], hand: Place) => list.reduce((best, p) => {
    const far = ([a]: [Place, Place]) => Math.abs(a.string - hand.string) * 4 + Math.abs(a.fret - hand.fret);
    return far(p) < far(best) ? p : best;
  });
  const choose = (note: number, n: number) => {
    const list = placesFrom(note, n);
    // Two notes far apart may not fit one hand from every note: then the same interval within an octave.
    setNotes(nearest(list.length ? list : placesFrom(note, n % 12 || 12), low));
  };
  const step = (d: number) => setNotes(at < 0 ? nearest(places, low) : places[(at + d + places.length) % places.length]);
  const place = (p: Place) => setNotes(n => (n.length === 1 ? [n[0], p] : [p]));

  const dots: NeckDot[] = notes.map((p, i) => ({
    ...p, id: i === 0 ? 'first' : 'second',
    kind: p === low ? 'root' : 'tone',
    ...(pair && { label: p === low ? '1' : info.degree, note: spelled[p === low ? 0 : 1] }),
  }));

  const arrow = (d: number, label: string) => (
    <button onClick={() => step(d)} disabled={!places.length || (places.length === 1 && at === 0)} aria-label={label} className="gc-no-bar"
      style={{ width: 50, height: 50, borderRadius: 25, background: 'rgba(255,255,255,0.08)', color: T.text, display: 'flex', alignItems: 'center', justifyContent: 'center',
        opacity: places.length ? 1 : 0.35 }}>
      {icon(<path d={d < 0 ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />, 20)}
    </button>
  );
  const controls = (
    <div dir="ltr" style={{ display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'center' }}>
      {arrow(-1, he ? 'המקום הקודם על הצוואר' : 'Previous place on the neck')}
      <PlayButton onPlay={() => playIntervalTwice(midiAt(low), midiAt(high), bass)} disabled={!pair} label={he ? 'נגנו' : 'Play'} />
      {arrow(1, he ? 'המקום הבא על הצוואר' : 'Next place on the neck')}
    </div>
  );

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: desktop ? 26 : 20 }}>
      {/* Its height never changes, so the neck stays put while you tap. */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textAlign: 'center' }}>
        <button onClick={() => setChoosing(true)} aria-haspopup="dialog" className="gc-no-bar gc-notation" dir="ltr"
          aria-label={`${he ? 'בחירת אינטרוול' : 'Choose an interval'}${pair ? `: ${info.en}` : ''}`}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '4px 16px', borderRadius: 24, color: T.text, maxWidth: '100%' }}>
          <span style={{ fontFamily: 'var(--su-display)', fontSize: desktop ? 64 : info.en.length > 14 ? 26 : 40, lineHeight: desktop ? 1.08 : '44px', fontWeight: 700, letterSpacing: '-0.04em', whiteSpace: 'nowrap' }}>
            {pair ? info.en : '?'}
          </span>
          <span aria-hidden style={{ display: 'flex', flex: 'none', color: T.textMuted }}>{icon(<path d="m6 9 6 6 6-6" />, desktop ? 28 : 22)}</span>
        </button>
        <div aria-live="polite" aria-atomic="true" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: he ? 84 : 54 }}>
          {pair ? (
            <>
              {he && <span style={{ fontSize: 20, lineHeight: '24px', fontWeight: 600 }}>{info.he}</span>}
              <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 17, lineHeight: '24px', fontWeight: 600 }}>
                <bdi dir="ltr" className="gc-notation">{spelled.join(' · ')}</bdi>
                <span aria-hidden style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.28)' }} />
                <span style={{ color: T.textMuted, fontWeight: 500 }}>{he ? (semis === 1 ? 'חצי טון אחד' : `${semis} חצאי טונים`) : `${semis} semitone${semis === 1 ? '' : 's'}`}</span>
              </span>
              <span style={{ fontSize: 15, lineHeight: '20px', color: T.textMuted }}>{he ? info.feelHe : info.feelEn}</span>
            </>
          ) : <span style={{ fontSize: 17, color: T.textMuted }}>{he ? 'עכשיו התו השני' : 'Now the second note'}</span>}
        </div>
      </div>

      {!desktop && controls}
      <div style={{ borderRadius: 26, background: T.bgCard, padding: desktop ? '20px 18px 14px' : '14px 12px 10px' }}>
        <div dir="ltr" style={desktop ? undefined : { width: '100%', maxWidth: bass ? 166 : 230, margin: '0 auto' }}>
          <Neck openMidi={neck} dots={dots} silent from={0} to={Math.max(lastFret, ...notes.map(p => p.fret))} vertical={!desktop} short={!desktop} linked={pair}
            onPlace={place} />
        </div>
      </div>
      {desktop && controls}

      {choosing && (
        <Sheet onClose={() => setChoosing(false)} maxWidth={480} title={he ? 'בחירת אינטרוול' : 'Choose an interval'}>
          {/* The note first, as in Scales. */}
          <Chips label={he ? 'מאיזה תו' : 'From which note'} cols={6} value={String(from)}
            onChange={v => { choose(Number(v), pair ? semis : 3); }}
            items={Array.from({ length: 12 }, (_, n) => ({ id: String(n), label: prettyNote(spellInterval(48 + n, pair ? semis : 3)[0]) }))} />
          <div role="radiogroup" aria-label={he ? 'אינטרוול' : 'Interval'} dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {INTERVALS.slice(1).map((v, i) => {
              const on = pair && semis === i + 1;
              return (
                <button key={v.en} role="radio" aria-checked={on} onClick={() => choose(from, i + 1)} className="gc-no-bar"
                  style={{ minHeight: he ? 56 : 44, padding: '6px 16px', borderRadius: 22, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 1,
                    background: on ? T.text : 'rgba(255,255,255,0.08)', color: on ? '#000' : T.text }}>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{v.en}</span>
                  {he && <span style={{ fontSize: 13, opacity: 0.65 }}>{v.he}</span>}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}
