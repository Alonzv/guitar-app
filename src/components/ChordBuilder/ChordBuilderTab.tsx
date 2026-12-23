import { useState, useMemo } from 'react';
import type { FretPosition, Tuning } from '../../types/music';
import { InteractiveFretboard } from '../Fretboard/InteractiveFretboard';
import { ChordStructure } from './ChordStructure';
import { ChordStage, BigShape, PlayButton, TextBtn, ShapeStrip, GlassSelect } from './Stage';
import { StopActions } from '../Transit/StopActions';
import { identifyChord, formatChordName } from '../../utils/chordIdentifier';
import { useSetup } from '../../utils/setup';
import { familiarShape, findChordVoicings } from '../../utils/chordVoicings';
import { SaveToLibraryButton } from '../Workspace/SaveToLibraryButton';
import { T } from '../../theme';
import { Chord, Note } from '@tonaljs/tonal';
import { fretToNote, tuningsLike } from '../../utils/musicTheory';
import { useLang } from '../../contexts/LanguageContext';
import { playChord, unlockAudio } from '../../utils/audioPlayback';
import { dotTexts } from './chordFormula';
import { previewFret, previewVoicing } from '../../utils/previewSound';

interface Props {
  tuning: Tuning;
  onTuningChange: (tuning: Tuning) => void;
  capo: number;
  onCapoChange: (capo: number) => void;
  desktop?: boolean;
}

export function ChordBuilderTab({
  tuning, onTuningChange, capo, onCapoChange, desktop,
}: Props) {
  const { bass, guitarTuning } = useSetup();
  const [activeDots, setActiveDots] = useState<FretPosition[]>([]);
  // From guitar to bass and back: the notes that neck has stay.
  const [on, setOn] = useState(bass);
  if (on !== bass) { setOn(bass); setActiveDots(activeDots.filter(d => d.string < 4)); }
  const [showVariations, setShowVariations] = useState(false);
  const [selectedVariationIndex, setSelectedVariationIndex] = useState<number | undefined>(undefined);

  const handleToggle = (pos: FretPosition) => {
    // A placed note sounds; a removed one is silent.
    if (!activeDots.some(d => d.string === pos.string && d.fret === pos.fret)) {
      previewFret(pos, tuning.openFreqs, capo);
    }
    setActiveDots(prev => {
      const exists = prev.findIndex(d => d.string === pos.string && d.fret === pos.fret);
      if (exists !== -1) return prev.filter((_, i) => i !== exists);
      // A bass plays one note after another, so a string can hold more than one.
      return [...prev.filter(d => bass || d.string !== pos.string), pos];
    });
    setShowVariations(false);
    setSelectedVariationIndex(undefined);
  };

  const chords = useMemo(() => identifyChord(activeDots, tuning.notes, capo), [activeDots, tuning, capo]);
  const voicings = showVariations && chords.length > 0
    ? findChordVoicings(chords[0].name, 6, tuning.notes)
    : [];

  const { lang } = useLang();
  const he = lang === 'he';
  const name = chords[0]?.name ?? null;
  const rootPc = name ? Note.chroma(Chord.get(name).tonic ?? '') : null;
  const texts = dotTexts(activeDots, name, tuning.notes, capo);
  const textFor = (p: FretPosition) => {
    const i = activeDots.findIndex(d => d.string === p.string && d.fret === p.fret);
    return texts[i];
  };
  const isRoot = (p: FretPosition) => rootPc != null && Note.chroma(fretToNote(p.string, p.fret, tuning.notes, capo)) === rootPc;
  // Play: the placed notes, low to high.
  const strum = () => { if (activeDots.length) unlockAudio().then(() => playChord(activeDots, tuning.openFreqs, capo)); };

  const alts = chords.slice(1, 4).map(c => formatChordName(c.name));
  const line = activeDots.length < 2
    ? (he ? 'הקישו על הצוואר כדי להניח תווים' : 'Tap the neck to place notes')
    : !name
      ? (he ? 'עוד לא אקורד. נסו להוסיף תו' : 'Not a chord yet. Try another note')
      : <>
          <span dir="ltr" className="gc-notation">{chords[0].notes.join(' · ')}</span>
          {capo > 0 && <> · {he ? `קאפו ${capo}` : `Capo ${capo}`}</>}
          {alts.length > 0 && <> · {he ? 'גם ' : 'also '}<span dir="ltr" className="gc-notation">{alts.join(', ')}</span></>}
        </>;

  const toolbar = (
    <StopActions>
      <GlassSelect label={he ? 'כיוון' : 'Tuning'} text={tuning.label ?? tuning.name} value={tuning.name}
        onChange={v => { const t = tuningsLike(tuning).find(x => x.name === v); if (t) onTuningChange(t); }}>
        {tuningsLike(tuning).map(t => <option key={t.name} value={t.name}>{t.label ?? t.name}</option>)}
      </GlassSelect>
      {!bass && <GlassSelect label={he ? 'קאפו' : 'Capo'} text={capo ? (he ? `קאפו ${capo}` : `Capo ${capo}`) : (he ? 'בלי קאפו' : 'No capo')} value={capo} onChange={v => onCapoChange(Number(v))}>
        {Array.from({ length: 12 }, (_, n) => (
          <option key={n} value={n}>{n === 0 ? (he ? 'בלי קאפו' : 'No capo') : `${he ? 'שריג' : 'Fret'} ${n}`}</option>
        ))}
      </GlassSelect>}
    </StopActions>
  );

  const stage = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
      <ChordStage desktop={desktop} name={name} empty={he ? 'איזה אקורד זה?' : 'Which chord is this?'} line={line} />
      <BigShape voicing={activeDots} name={name} tuning={tuning.notes} wide>
        <InteractiveFretboard activeDots={activeDots} onToggle={handleToggle} tuning={tuning.notes} capo={capo}
          textFor={textFor} isRoot={isRoot} />
      </BigShape>
      {activeDots.length > 0 && (
        <span style={{ fontSize: 13, color: T.textMuted, textAlign: 'center', marginTop: -10 }}>
          {he ? 'נקודה: החלפה בין מספר לתו · שם המיתר בצד: הסרה' : 'A dot: number or note · The string’s name: remove'}
        </span>
      )}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
        <PlayButton onPlay={strum} disabled={activeDots.length === 0} label={he ? 'נגנו' : 'Play'} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap' }}>
        <TextBtn onClick={() => { setActiveDots([]); setShowVariations(false); }} disabled={activeDots.length === 0}>{he ? 'ניקוי' : 'Clear'}</TextBtn>
        <TextBtn onClick={() => { setShowVariations(v => !v); setSelectedVariationIndex(undefined); }} disabled={!name} pressed={showVariations}>
          {showVariations ? (he ? 'הסתרת צורות' : 'Hide shapes') : (he ? 'עוד צורות' : 'More shapes')}
        </TextBtn>
        {name && (
          <SaveToLibraryButton size="sm" label={he ? 'שמירה לספרייה' : 'Save to Library'}
            style={{ height: 40, padding: '0 14px', borderRadius: 20, fontSize: 15, fontWeight: 500, color: T.tintLabel, background: 'transparent', border: 'none' }}
            getPayload={() => ({
              kind: 'progression', name: chords[0].name,
              chords: [{ id: `chord-${Date.now()}`, chord: chords[0], fretPositions: bass ? familiarShape(chords[0].name, guitarTuning.notes) : [...activeDots] }],
            })} />
        )}
      </div>
      {showVariations && name && voicings.length > 0 && (
        <ShapeStrip voicings={voicings} selected={selectedVariationIndex ?? -1} chordName={name} tuning={tuning.notes}
          onSelect={(v, i) => { previewVoicing(v, tuning.openFreqs, capo); setActiveDots(v); setSelectedVariationIndex(i); }} />
      )}
    </div>
  );

  const structure = name && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: T.textMuted }}>{he ? 'ממה הוא בנוי' : 'What it is made of'}</span>
      <ChordStructure chordName={name} />
    </div>
  );

  // Desktop: the neck runs the full width, like the guitar in your hands;
  // what the chord is made of sits under it.
  if (desktop) {
    return (
      <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
        {toolbar}
        {stage}
        {structure}
      </div>
    );
  }

  return (
    <div className="su-in" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {toolbar}
      {stage}
      {structure}
    </div>
  );
}
