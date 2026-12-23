// ── The network: lines and stops ─────────────────────────────────────────────
// ScaleUp is laid out as a transit map. Every tool is a stop; tools that do
// the same kind of work share a line. The map (mobile home, desktop sidebar)
// is drawn from this list, search filters it, and routing is by stop id.
// `ask` holds the questions a player would type to find the stop, in either
// language — "which chord is this" lands on Chord Builder › By ear even though
// those words appear nowhere on it.

export type LineId = 'L1' | 'L2' | 'L3';

export interface Line {
  id: LineId;
  name: { en: string; he: string };
  /** The line's colour token: ink, grey, cobalt. */
  color: string;
  /** Text on the line's colour. */
  onColor: string;
}

export interface Sub { id: string; label: { en: string; he: string }; help: string }

export interface Stop {
  id: string;
  line: LineId;
  name: { en: string; he: string };
  /** A few words under the name on the map. */
  meta: { en: string; he: string };
  ask: string[];
  /** Views inside the stop, shown as pills under its title. */
  subs?: Sub[];
  /** Help topic when the stop has no subs. */
  help?: string;
  /** No neck in it, or always the same one: the guitar / bass switch stays out. */
  noNeck?: boolean;
  /** Opens from somewhere else, so the menu and its search leave it out. */
  offMenu?: boolean;
}

export const LINES: Line[] = [
  { id: 'L1', name: { en: 'Harmony',  he: 'הרמוניה' }, color: 'var(--gc-text)',    onColor: 'var(--gc-white)' },
  { id: 'L2', name: { en: 'Theory',   he: 'תיאוריה' }, color: 'var(--gc-coral)',   onColor: 'var(--gc-bg-deep)' },
  { id: 'L3', name: { en: 'Tools & Training', he: 'כלים ואימון' }, color: 'var(--gc-text)', onColor: 'var(--gc-white)' },
];

export const STOPS: Stop[] = [
  // ── L1 Harmony ────────────────────────────────────────────────────────────
  { id: 'chord-builder', line: 'L1',
    name: { en: 'Chord Builder', he: 'בונה אקורדים' },
    meta: { en: 'by name · by ear', he: 'לפי שם · לפי אוזן' },
    ask: ['chord', 'how to play', 'shape', 'voicing', 'fingering', 'which chord is this', 'identify', 'name this chord',
      'אקורד', 'איך מנגנים', 'אצבוע', 'איזה אקורד זה', 'לזהות'],
    subs: [
      { id: 'name', label: { en: 'By name', he: 'לפי שם' },   help: 'chords:finder' },
      { id: 'ear',  label: { en: 'By ear',  he: 'לפי אוזן' }, help: 'chords:builder' },
    ] },
  { id: 'triads', line: 'L1',
    name: { en: 'Triads', he: 'טריאדות' },
    meta: { en: 'small shapes on 3 strings', he: 'צורות קטנות על 3 מיתרים' },
    ask: ['triad', 'inversion', 'string set', 'טריאדה', 'היפוך'], help: 'scales:triads' },
  { id: 'voice-leading', line: 'L1',
    name: { en: 'Voice Leading', he: 'הולכת קולות' },
    meta: { en: '1 · 3 · 5 of every chord', he: '1 · 3 · 5 של כל אקורד' },
    ask: ['progression', 'my chords', 'מהלך', 'פרוגרסיה', 'smooth', 'transitions', 'voice leading', '1 3 5', 'thirds', 'מעברים', 'שלישיות', 'הולכת קולות'], help: 'voicings:voiceleading' },
  { id: 'the-bass', line: 'L1', noNeck: true,
    name: { en: 'The Bass', he: 'The Bass' },
    meta: { en: 'a bass line for your chords', he: 'ליין בס לאקורדים שלך' },
    ask: ['bass', 'bass line', 'bassline', 'walking bass', 'groove', '4 strings', 'בס', 'ליין', 'ליין בס', 'באס', 'גיטרת בס', 'גרוב'],
    subs: [
      { id: 'chords', label: { en: 'Chords', he: 'אקורדים' }, help: 'bass:chords' },
      { id: 'line',   label: { en: 'Line',   he: 'ליין' },    help: 'bass:line' },
    ] },
  { id: 'harmonize', line: 'L1',
    name: { en: 'Harmonize', he: 'הרמוניה למלודיה' },
    meta: { en: 'chords and notes for a melody', he: 'אקורדים וקישוטים למנגינה' },
    ask: ['melody', 'harmony', 'chords for melody', 'chord melody', 'מלודיה', 'אקורדים למנגינה'], help: 'voicings:harmonizer' },
  { id: 'chord-variations', line: 'L1',
    name: { en: 'Chord Variations', he: 'גיוון אקורדים' },
    meta: { en: 'your chords in other colours', he: 'האקורדים שלך בגוונים נוספים' },
    ask: ['reharmonize', 'reharm', 'substitute', 'swap', 'replace', 'richer', 'jazzier', 'extensions', '7th', '9th', 'maj7', 'chords in key', 'jazz chords',
      'רה-הרמוניזציה', 'החלפה', 'להחליף אקורד', 'לגוון', 'ג׳אזי', 'ספטאקורד', 'אקורדים בסולם', 'הרחבות', 'הרחבה'],
    subs: [
      { id: 'song', label: { en: 'In my song', he: 'בשיר שלי' }, help: 'voicings:swaps' },
      { id: 'key',  label: { en: 'By key',     he: 'לפי סולם' }, help: 'voicings:swapskey' },
    ] },

  // ── L2 Theory ─────────────────────────────────────────────────────────────
  { id: 'scales', line: 'L2',
    name: { en: 'Scales', he: 'סולמות' },
    meta: { en: 'modes · positions', he: 'מודוסים · פוזיציות' },
    ask: ['scale', 'learn', 'beginner', 'first scale', 'ללמוד', 'מתחיל', 'סולם ראשון', 'mode', 'pentatonic', 'dorian', 'solo', 'improvise', 'relative', 'סולם', 'מודוס', 'פנטטוני', 'סולו', 'אלתור', 'רלטיבי'],
    help: 'scales:explorer' },
  { id: 'intervals', line: 'L2',
    name: { en: 'Intervals', he: 'אינטרוולים' },
    meta: { en: 'name · neck · sound', he: 'שם · צוואר · צליל' },
    ask: ['interval', 'distance', 'third', 'fifth', 'minor 3rd', 'major 3rd', 'tritone', 'octave', 'how far', 'measure', 'אינטרוול', 'מרווח', 'מרחק', 'מדידה', 'טרצה', 'קווינטה'], help: 'intervals:explore' },
  { id: 'chord-wheel', line: 'L2', noNeck: true,
    name: { en: 'Circle of Fifths', he: 'מעגל החמישיות' },
    meta: { en: 'keys · chord wheel', he: 'סולמות · גלגל' },
    ask: ['circle of fifths', 'wheel', 'key', 'chords that go together', 'progression', 'מעגל החמישיות', 'גלגל', 'מהלך'],
    help: 'scales:wheel' },

  // ── L3 Tools & Training ───────────────────────────────────────────────────
  { id: 'tab-writer', line: 'L3',
    name: { en: 'Tab Writer', he: 'כתיבת טאבים' },
    meta: { en: 'write · play · export', he: 'כתיבה · נגינה · ייצוא' },
    ask: ['write tab', 'tablature', 'riff', 'notation', 'pdf', 'tab builder', 'לכתוב טאב', 'טאבים', 'ריף'], help: 'tools:tabbuilder' },
  // Audio → Tab is shelved (Dec 2026): it was not accurate enough. The code stays
  // in Tools/AudioToTab.tsx; docs/app-book.md says how to bring it back.
  // The Library opens from the account menu.
  { id: 'library', line: 'L3', noNeck: true, offMenu: true,
    name: { en: 'Library', he: 'ספרייה' },
    meta: { en: 'your saved work', he: 'מה ששמרתם' },
    ask: ['library', 'saved', 'workspace', 'my tabs', 'my progressions', 'ספרייה', 'שמורים', 'אזור אישי'] },
  { id: 'tuner', line: 'L3',
    name: { en: 'Tuner', he: 'טיונר' },
    meta: { en: 'chromatic', he: 'כרומטי' },
    ask: ['tune', 'tuning', 'out of tune', 'לכוון', 'כיוון', 'מזויף'], help: 'tools:tuner' },
  { id: 'metronome', line: 'L3', noNeck: true,
    name: { en: 'Metronome', he: 'מטרונום' },
    meta: { en: 'tap · trainer', he: 'טאפ · מאמן מהירות' },
    ask: ['tempo', 'bpm', 'click', 'beat', 'time', 'טמפו', 'קצב', 'קליק'], help: 'tools:metronome' },
  // The switch is App's to show: only some of its drills have a neck.
  { id: 'training', line: 'L3',
    name: { en: 'Training', he: 'אימון' },
    meta: { en: 'ear · chords · scales', he: 'שמיעה · אקורדים · סולמות' },
    ask: ['quiz', 'train', 'exercise', 'practice', 'spell chords', 'spell scales', 'chord training', 'scale training', 'ear training', 'listen', 'major or minor', 'intervals quiz',
      'חידון', 'תרגול', 'תרגול אקורדים', 'תרגול סולמות', 'אימון אקורדים', 'אימון סולמות', 'אימון שמיעה', 'אוזן', 'לזהות אינטרוול'],
    subs: [
      { id: 'ear',    label: { en: 'Ear',    he: 'שמיעה' },   help: 'intervals:practice' },
      { id: 'chords', label: { en: 'Chords', he: 'אקורדים' }, help: 'chords:practice' },
      { id: 'scales', label: { en: 'Scales', he: 'סולמות' },  help: 'scales:practice' },
    ] },
];

/** What the menu lists. */
export const MENU_STOPS = STOPS.filter(s => !s.offMenu);

export const DEFAULT_STOP = 'chord-builder';
export const stopById = (id: string): Stop | undefined => STOPS.find(s => s.id === id);
export const lineOf = (stop: Stop): Line => LINES.find(l => l.id === stop.line)!;

/** Stops ranked against a query — every word must appear somewhere. */
export function searchStops(query: string): Stop[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return MENU_STOPS;
  const scored = MENU_STOPS.map(t => {
    const line = lineOf(t);
    const name = `${t.name.en} ${t.name.he}`.toLowerCase();
    const panel = `${line.name.en} ${line.name.he}`.toLowerCase();
    const subs = (t.subs ?? []).map(s => `${s.label.en} ${s.label.he}`).join(' ').toLowerCase();
    const rest = `${t.meta.en} ${t.meta.he} ${t.ask.join(' ')} ${subs}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (name.startsWith(w)) score += 6;
      else if (name.includes(w)) score += 4;
      else if (t.ask.some(a => a.toLowerCase().startsWith(w))) score += 3;
      else if (panel.includes(w)) score += 2;
      else if (rest.includes(w)) score += 1;
      else return { t, score: 0 };
    }
    // A query that reads like one of the stop's own questions wins outright.
    const phrase = words.join(' ');
    if (t.ask.some(a => a.toLowerCase().includes(phrase))) score += 10;
    return { t, score };
  });
  return scored.filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => x.t);
}
