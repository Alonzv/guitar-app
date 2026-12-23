import { useMemo, useRef, useState } from 'react';
import { Scale, Note as TonalNote, Mode } from '@tonaljs/tonal';
import type { Note } from '../../types/music';
import { Neck, type NeckDot } from '../Fretboard/Neck';
import { prettyNote } from '../../utils/dotLabels';
import { getScalePositions } from '../../utils/scaleUtils';
import { scaleBoxes } from '../../utils/scaleBoxes';
import { useSetup } from '../../utils/setup';
import { keyRoot } from '../../utils/melodyChords';
import { playScale } from '../../utils/audioPlayback';
import { T } from '../../theme';
import { previewNote, previewMidi, previewRun } from '../../utils/previewSound';
import { useLang } from '../../contexts/LanguageContext';
import { blurIn, dotsIn, useOnChange } from '../../utils/motion';
import { Chips, PlayButton, icon } from '../ChordBuilder/Stage';
import { Sheet } from '../Workspace/Sheet';

// ── Scales ───────────────────────────────────────────────────────────────────
// A scale's name, its notes, and where they are on the neck. The name opens the
// choice; a note lights itself up on the neck; a position is one box that holds
// every note of the scale in reach of one hand.

const ALL_NOTES: Note[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const chroma = (n: string) => TonalNote.chroma(n) ?? 0;

const SCALE_GROUPS = [
  { label: 'Essential', scales: [
    { id: 'major', label: 'Major' },
    { id: 'minor', label: 'Minor' },
    { id: 'major pentatonic', label: 'Major Pentatonic' },
    { id: 'minor pentatonic', label: 'Minor Pentatonic' },
    { id: 'blues', label: 'Blues' },
  ]},
  { label: 'Minor Variants', scales: [
    { id: 'harmonic minor', label: 'Harmonic Minor' },
    { id: 'melodic minor', label: 'Melodic Minor' },
  ]},
  { label: 'Modes', scales: [
    { id: 'dorian', label: 'Dorian' },
    { id: 'phrygian', label: 'Phrygian' },
    { id: 'lydian', label: 'Lydian' },
    { id: 'mixolydian', label: 'Mixolydian' },
    { id: 'locrian', label: 'Locrian' },
    { id: 'phrygian dominant', label: 'Phrygian Dom.' },
  ]},
  { label: 'Other', scales: [
    { id: 'whole tone', label: 'Whole Tone' },
    { id: 'diminished', label: 'Diminished' },
    { id: 'augmented', label: 'Augmented' },
    { id: 'double harmonic major', label: 'Double Harmonic' },
  ]},
];

const GROUP_HE: Record<string, string> = { Essential: 'הבסיס', 'Minor Variants': 'גרסאות של מינור', Modes: 'מודוסים', Other: 'עוד' };
const labelOf = (type: string) => SCALE_GROUPS.flatMap(g => g.scales).find(s => s.id === type)?.label ?? type;

/** The scale spelled from whichever name of its root needs fewer sharps or flats:
 *  E♭ major, not D♯. When both need the same, the root's usual name. */
function spelled(root: Note, type: string) {
  const usual = keyRoot(chroma(root), Scale.get(`C ${type}`).intervals.includes('3m'));
  const [a, b] = [usual, TonalNote.enharmonic(usual)].map(r => Scale.get(`${r} ${type}`));
  const marks = (s: typeof a) => s.notes.join('').replace(/[^#b]/g, '').length;
  return marks(b) < marks(a) ? b : a;
}

const DEGREE: Record<string, string> = {
  '1P': '1', '2m': '♭2', '2M': '2', '2A': '♯2', '3m': '♭3', '3M': '3', '4P': '4', '4A': '♯4',
  '5d': '♭5', '5P': '5', '5A': '♯5', '6m': '♭6', '6M': '6', '7m': '♭7', '7M': '7',
};

/** The scale with the same notes that this one leans on: its relative, or a mode's major. */
const RELATIVE: Record<string, { type: string; up: number }> = {
  major: { type: 'minor', up: 9 }, minor: { type: 'major', up: 3 },
  'major pentatonic': { type: 'minor pentatonic', up: 9 }, 'minor pentatonic': { type: 'major pentatonic', up: 3 },
};
function relativeOf(root: Note, type: string): { root: Note; type: string } | null {
  const rel = RELATIVE[type];
  if (rel) return { root: ALL_NOTES[(chroma(root) + rel.up) % 12], type: rel.type };
  if (!['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian'].includes(type)) return null;
  return { root: ALL_NOTES[chroma(Mode.relativeTonic('major', type, root))], type: 'major' };
}

export function ScaleExplorer({ desktop }: { desktop?: boolean } = {}) {
  const { lang } = useLang();
  const he = lang === 'he';
  const { bass, neck } = useSetup();
  // Opens on C major rather than an empty neck.
  const [root, setRoot] = useState<Note>('C');
  const [type, setType] = useState('major');
  const [pos, setPos] = useState<number | null>(null);
  const [only, setOnly] = useState<number | null>(null);   // the one note lit on the neck
  const [choosing, setChoosing] = useState(false);

  const scale = useMemo(() => spelled(root, type), [root, type]);
  const boxes = useMemo(() => scaleBoxes(chroma(root), type, neck), [root, type, neck]);
  const relative = relativeOf(root, type);
  const tonic = scale.notes[0];

  // The neck runs to fret 15; frets 13–15 repeat 1–3 an octave up.
  const everywhere = useMemo(() => {
    const ps = getScalePositions(root, type).filter(p => p.string < neck.length);   // a bass is the four lower strings
    return [...ps, ...ps.filter(p => p.fret >= 1 && p.fret <= 3).map(p => ({ ...p, fret: p.fret + 12 }))];
  }, [root, type, neck]);
  const shown = pos === null ? everywhere : boxes[pos];

  // Each dot is named by its note's place in the scale and which one of them it
  // is along its string, over the whole neck. A new root or mode then slides the
  // dots along their strings instead of redrawing the neck.
  const dotIds = useMemo(() => {
    const ids = new Map<string, string>(), seen = new Map<string, number>();
    [...everywhere].sort((a, b) => a.string - b.string || a.fret - b.fret).forEach(p => {
      const k = `${p.string}:${scale.notes.findIndex(n => chroma(n) === (neck[p.string] + p.fret) % 12)}`;
      const n = seen.get(k) ?? 0;
      seen.set(k, n + 1);
      ids.set(`${p.string}-${p.fret}`, `${k}:${n}`);
    });
    return ids;
  }, [everywhere, scale, neck]);

  const dots: NeckDot[] = shown.map(p => {
    const i = scale.notes.findIndex(n => chroma(n) === (neck[p.string] + p.fret) % 12);
    return {
      ...p, id: dotIds.get(`${p.string}-${p.fret}`),
      note: prettyNote(scale.notes[i]), label: DEGREE[scale.intervals[i]] ?? String(i + 1),
      kind: only !== null && i !== only ? 'faded' : i === 0 ? 'root' : 'tone',
    };
  });

  /** Where a scale starts when it is played: on a bass, its lowest root. */
  const lowRoot = (r: Note) => (bass ? 28 + ((chroma(r) - 4 + 12) % 12) : 48 + chroma(r));
  const octave = (r: Note, ty: string) => {
    const base = lowRoot(r);
    return [...Scale.get(`C ${ty}`).notes.map(n => base + chroma(n)), base + 12];
  };
  // A position is played as it lies, from its lowest root to its highest. With
  // one root in it, as a bass's can be, all of it is played.
  const play = () => {
    if (pos === null) { playScale(octave(root, type), bass); return; }
    const midis = boxes[pos].map(p => neck[p.string] + p.fret);
    const roots = midis.filter(m => m % 12 === chroma(root));
    playScale(roots.length > 1 ? midis.filter(m => m >= roots[0] && m <= roots[roots.length - 1]) : midis, bass);
  };
  const go = (r: Note, ty: string) => { setRoot(r); setType(ty); setOnly(null); };

  // A new scale: the title rises and unblurs; the dots spring in along the neck, nut first.
  const titleRef = useRef<HTMLDivElement>(null);
  const neckRef = useRef<HTMLDivElement>(null);
  useOnChange(`${root}-${type}`, () => { blurIn(titleRef.current, 0); dotsIn(neckRef.current); });

  // On a phone a position fills the neck, so it shows whole without scrolling.
  const frets = shown.map(p => p.fret);
  const [from, to] = desktop ? [0, 15] : pos === null ? [0, 12] : [Math.max(0, Math.min(...frets) - 1), Math.max(...frets)];

  const controls = (
    <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <Chips label={he ? 'איפה על הצוואר' : 'Where on the neck'} value={pos === null ? 'all' : String(pos)}
        onChange={v => setPos(v === 'all' ? null : Number(v))}
        items={[{ id: 'all', label: he ? 'הכול' : 'All' }, ...boxes.map((_, i) => ({ id: String(i), label: String(i + 1) }))]} />
      <PlayButton onPlay={play} label={he ? 'נגנו' : 'Play'} />
    </div>
  );

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: desktop ? 26 : 22 }}>
      <div ref={titleRef} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <button onClick={() => setChoosing(true)} aria-haspopup="dialog" aria-label={`${he ? 'בחירת סולם' : 'Choose a scale'}: ${prettyNote(tonic)} ${labelOf(type)}`}
          className="gc-no-bar gc-notation" dir="ltr"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '4px 16px', borderRadius: 24, color: T.text, maxWidth: '100%' }}>
          <span style={{ fontFamily: 'var(--su-display)', fontSize: desktop ? 64 : 40, lineHeight: 1.08, fontWeight: 700, letterSpacing: '-0.04em' }}>
            {prettyNote(tonic)} <span style={{ color: T.textMuted }}>{labelOf(type)}</span>
          </span>
          <span aria-hidden style={{ display: 'flex', flex: 'none', color: T.textMuted }}>{icon(<path d="m6 9 6 6 6-6" />, desktop ? 28 : 22)}</span>
        </button>

        <div dir="ltr" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }}>
          <div role="group" aria-label={he ? 'תווי הסולם' : 'The scale\u2019s notes'} style={{ display: 'flex' }}>
            {scale.notes.map((n, i) => (
              <button key={i} aria-pressed={only === i} className="gc-no-bar gc-notation"
                onClick={() => { setOnly(only === i ? null : i); previewMidi(lowRoot(tonic) + ((chroma(n) - chroma(tonic) + 12) % 12) + (bass ? 0 : 12), 0.7, bass); }}
                style={{ minWidth: desktop ? 40 : 30, height: 36, padding: '0 4px', borderRadius: 18, fontSize: 17, fontWeight: 600,
                  background: only === i ? T.text : 'transparent', color: only === i ? '#000' : T.text, opacity: only !== null && only !== i ? 0.5 : 1,
                  transition: 'opacity 200ms ease, background-color 200ms ease' }}>
                {prettyNote(n)}
              </button>
            ))}
          </div>
          {relative && (
            <>
              <span aria-hidden style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.28)' }} />
              <button onClick={() => { go(relative.root, relative.type); previewRun(octave(relative.root, relative.type)); }} className="gc-no-bar gc-notation"
                aria-label={`${RELATIVE[type] ? (he ? 'הסולם הרלטיבי' : 'Relative scale') : (he ? 'סולם האם' : 'Parent scale')}: ${prettyNote(spelled(relative.root, relative.type).notes[0])} ${labelOf(relative.type)}`}
                style={{ height: 36, padding: '0 6px', borderRadius: 18, fontSize: 17, fontWeight: 500, color: T.textMuted }}>
                {prettyNote(spelled(relative.root, relative.type).notes[0])} {labelOf(relative.type)}
              </button>
            </>
          )}
        </div>
      </div>

      {!desktop && controls}
      <div ref={neckRef} style={{ borderRadius: 26, background: T.bgCard, padding: desktop ? '20px 18px 14px' : '18px 12px 14px' }}>
        <div dir="ltr" style={desktop ? undefined : { width: '100%', maxWidth: bass ? 166 : 230, margin: '0 auto' }}>
          <Neck openMidi={neck} dots={dots} from={from} to={to} vertical={!desktop} label={`${tonic} ${labelOf(type)}`} />
        </div>
      </div>

      {desktop && controls}

      {choosing && (
        <Sheet onClose={() => setChoosing(false)} maxWidth={480} title={he ? 'בחירת סולם' : 'Choose a scale'}>
          {/* The note first, then the kind; both can be changed before closing. */}
          <Chips label={he ? 'תו השורש' : 'Root note'} cols={6} value={root} onChange={n => { setRoot(n); setOnly(null); previewNote(n, bass ? 2 : 3, bass); }}
            items={ALL_NOTES.map(n => ({ id: n, label: prettyNote(spelled(n, type).notes[0]) }))} />
          {SCALE_GROUPS.map(g => (
            <Chips key={g.label} label={he ? GROUP_HE[g.label] : g.label} value={type}
              onChange={id => { go(root, id); previewRun(octave(root, id)); }}
              items={g.scales.map(s => ({ id: s.id, label: s.label }))} />
          ))}
        </Sheet>
      )}
    </div>
  );
}
