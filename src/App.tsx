import { useState, useEffect, useCallback, type ReactNode } from 'react';
import type { ChordInProgression, Tuning } from './types/music';

// ── Stop components ────────────────────────────────────────────────────────
// Statically imported (single bundle). Tab-level code-splitting was tried for
// a smaller initial download, but a hashed chunk going 404 after a redeploy —
// amplified by the PWA service worker serving a stale index.html — broke every
// tab mid-session. Stability wins: one bundle can never hit a missing chunk.
import { ChordPickerTab }    from './components/ChordPicker/ChordPickerTab';
import { ChordBuilderTab }   from './components/ChordBuilder/ChordBuilderTab';
import { subscribeNavigate } from './services/navigate';
import { setPick, type Pick } from './services/pick';
import { useSetup, updateSetup, setTuningName } from './utils/setup';
import { voiceLeadingChords } from './utils/chordLists';

import { ScaleExplorer }     from './components/ScalePanel/ScaleExplorer';
import { TriadsGenerator }   from './components/Triads/TriadsGenerator';
import { IntervalFinder }    from './components/Intervals/IntervalFinder';
import { Training, type Heard } from './components/Practice/Training';
import { ChordWheel }        from './components/ScalePanel/ChordWheel';

import { MelodyChords } from './components/Voicings/MelodyChords';
import { ChordVariations } from './components/Voicings/ChordVariations';
import { VoiceLeading } from './components/Voicings/VoiceLeading';
import { TheBass } from './components/Bass/TheBass';

import { Tuner }             from './components/Tools/Tuner';
import { Metronome }         from './components/Tools/Metronome';

import { TabBuilder }        from './components/Tools/TabBuilder';
import { WorkspacePanel }    from './components/Workspace/WorkspacePanel';
import { useLang }           from './contexts/LanguageContext';

// ── Shell ──────────────────────────────────────────────────────────────────
import { TransitShell }        from './components/Transit/TransitShell';
import { UserMenu }            from './components/Auth/UserMenu';
import { ErrorBoundary }       from './components/ErrorBoundary';
import { DEFAULT_STOP, stopById } from './data/tools';

// ── Hooks ──────────────────────────────────────────────────────────────────
import { useIsDesktop, useWindowShell }        from './hooks/useIsDesktop';

// ── Services ───────────────────────────────────────────────────────────────
import { subscribeHandoff, requestOpenTabInBuilder, subscribeHarmonizationHandoff } from './services/handoff';
import type { TabContent } from './services/types';
import { T, btn } from './theme';

// ── Helpers ────────────────────────────────────────────────────────────────
function decodeSharedProgression(): ChordInProgression[] | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#s=')) return null;
    const raw: { n: string; f: ChordInProgression['fretPositions'] }[] =
      JSON.parse(atob(hash.slice(3)));
    if (!Array.isArray(raw)) return null;
    return raw.map((r, i) => ({
      id: `chord-shared-${i}`,
      chord: { name: r.n, notes: [], aliases: [] },
      fretPositions: r.f ?? [],
    }));
  } catch { return null; }
}

function readLS(key: string, fallback: string): string {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writeLS(key: string, val: string) {
  try { localStorage.setItem(key, val); } catch { /* storage unavailable */ }
}

const LAST_STOP_KEY = 'scaleup_last_stop';
const TRAINING_KEY = 'scaleup_training';
// The three training tools became one; each opens on its own kind.
const OLD_TRAINING: Record<string, string> = { 'chord-practice': 'chords', 'scale-practice': 'scales', 'ear-training': 'ear' };
// Stops whose tool draws its own poster title (the chord name, the scale, the
// tuner's note, the tempo, the tab's title) — the shell skips the stop name.
const OWN_POSTER = new Set(['scales', 'intervals', 'tuner', 'metronome', 'tab-writer']);

// ════════════════════════════════════════════════════════════════════════════
export default function App() {
  // ── Dark mode ─────────────────────────────────────────────────────────────
  const [darkMode, setDarkMode] = useState(() => readLS('scaleup_dark', '0') === '1');
  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    writeLS('scaleup_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  // ── The guitar ────────────────────────────────────────────────────────────
  const { tuning, capo, instrument } = useSetup();
  const setTuning = (t: Tuning) => setTuningName(t.name);
  const setCapo = (c: number) => updateSetup({ capo: c });

  const isDesktop = useWindowShell();
  const wide = useIsDesktop();

  // ── Where we are: a stop on the network map ──────────────────────────────
  // Mobile opens on the map ('home'); desktop always shows a stop, the last
  // one used. The last stop is remembered for the Next-stop pill.
  const [lastStop, setLastStop] = useState(() => {
    const saved = readLS(LAST_STOP_KEY, DEFAULT_STOP);
    // Tools that were retired send you to the one that took over.
    const v = saved === 'learn-scale' ? 'scales' : saved === 'progression' ? 'voice-leading'
      : saved === 'reharmonize' || saved === 'extensions' ? 'chord-variations'
      : saved in OLD_TRAINING ? 'training' : saved;
    return stopById(v) ? v : DEFAULT_STOP;
  });
  const [stop, setStop] = useState<string>('home');
  const shown = stop === 'home' && isDesktop ? lastStop : stop;

  // Each stop with views keeps its own. The chord builder always opens on
  // "By name".
  const [chordView, setChordView] = useState('name');
  const [variationView, setVariationView] = useState('song');
  const [bassView, setBassView] = useState('chords');
  // Training opens on the kind you last practised.
  const [training, setTraining] = useState<{ view: string; heard: Heard }>(() => {
    try { const t = JSON.parse(readLS(TRAINING_KEY, '')); if (t.view && t.heard) return t; } catch { /* first time */ }
    return { view: OLD_TRAINING[readLS(LAST_STOP_KEY, '')] ?? 'chords', heard: 'intervals' };
  });
  useEffect(() => writeLS(TRAINING_KEY, JSON.stringify(training)), [training]);
  const subOf = (id: string) => id === 'chord-builder' ? chordView : id === 'chord-variations' ? variationView : id === 'the-bass' ? bassView : id === 'training' ? training.view : undefined;
  const setSub = (id: string, s: string) => {
    if (id === 'chord-builder') setChordView(s);
    if (id === 'chord-variations') setVariationView(s);
    if (id === 'the-bass') setBassView(s);
    if (id === 'training') setTraining(t => ({ ...t, view: s }));
  };

  // On mobile a stop is a page: the phone's back button returns to the map.
  const go = useCallback((id: string, sub?: string, pick?: Pick) => {
    if (id === 'home') { setStop('home'); return; }
    if (!stopById(id)) return;
    setPick(pick);
    if (sub) setSub(id, sub);
    setStop(id);
    setLastStop(id);
    writeLS(LAST_STOP_KEY, id);
    if (!isDesktop && history.state?.suStop == null) history.pushState({ suStop: id }, '');
    window.scrollTo(0, 0);
  }, [isDesktop]);
  const goHome = () => {
    if (history.state?.suStop != null) history.back();
    else setStop('home');
  };
  useEffect(() => {
    // Only the phone keeps stops in history; on the Mac a pop is a step
    // inside a stop, never a trip Home.
    const onPop = () => { if (!isDesktop && history.state?.suStop == null) setStop('home'); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isDesktop]);

  // ── Shared progression banner ─────────────────────────────────────────────
  const [sharedProgression] = useState<ChordInProgression[] | null>(decodeSharedProgression);
  const [showSharedBanner, setShowSharedBanner] = useState(() => !!decodeSharedProgression());
  const dismissShared = () => { setShowSharedBanner(false); history.replaceState(history.state, '', window.location.pathname); };
  const handleLoadShared = () => {
    if (sharedProgression) handleOpenProgression(sharedProgression);
    dismissShared();
  };

  // ── Handoffs from the Library land on their stop ─────────
  useEffect(() => subscribeHandoff(() => go('tab-writer')), [go]);
  useEffect(() => subscribeHarmonizationHandoff(() => go('harmonize')), [go]);
  useEffect(() => subscribeNavigate(({ stop: id, sub }) => go(id, sub)), [go]);

  const handleOpenProgression = (chords: ChordInProgression[]) => {
    voiceLeadingChords.set(chords.map((c, i) => ({ ...c, id: `chord-loaded-${Date.now()}-${i}` })));
    go('voice-leading');
  };
  const handleOpenTab = (content: TabContent) => {
    // A saved tab says what it is for: four lines are a bass.
    if (content.grid) updateSetup({ instrument: content.grid.length === 4 ? 'bass' : 'guitar' });
    requestOpenTabInBuilder(content);
    go('tab-writer');
  };

  const { lang } = useLang();
  const he = lang === 'he';

  const sharedBanner = showSharedBanner && sharedProgression ? (
    <div style={{ borderBottom: `var(--su-rule) solid ${T.border}`, padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', flexShrink: 0, background: T.bgDeep }}>
      <span style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
        {he ? `מהלך ששותף · ${sharedProgression.length} אקורדים` : `Shared progression · ${sharedProgression.length} chords`}
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={handleLoadShared} className="gc-no-bar" style={{ ...btn.cta(false), minHeight: 36 }}>{he ? 'טעינה' : 'Load'}</button>
        <button onClick={dismissShared} className="gc-no-bar" style={{ ...btn.secondary(), minHeight: 36 }}>{he ? 'סגירה' : 'Dismiss'}</button>
      </div>
    </div>
  ) : null;

  // ── The stop itself ────────────────────────────────────────────────────────
  const d = wide || undefined;
  const renderStop = (id: string): ReactNode => {
    switch (id) {
      case 'chord-builder': return chordView === 'ear'
        ? <ChordBuilderTab desktop={d} tuning={tuning} onTuningChange={setTuning} capo={capo} onCapoChange={setCapo} />
        : <ChordPickerTab desktop={d} tuning={tuning} onTuningChange={setTuning} />;
      case 'triads':        return <TriadsGenerator desktop={d} />;
      case 'voice-leading': return <VoiceLeading />;
      case 'the-bass':      return <TheBass view={bassView} onView={setBassView} />;
      case 'harmonize':  return <MelodyChords key={instrument} tuning={tuning} desktop={d} />;
      case 'chord-variations': return <ChordVariations sub={variationView} />;
      case 'scales':        return <ScaleExplorer desktop={d} />;
      case 'intervals':     return <IntervalFinder desktop={d} />;
      case 'chord-wheel':   return <ChordWheel desktop={d} />;
      case 'tab-writer':    return <TabBuilder key={instrument} desktop={d} />;
      case 'library':       return <WorkspacePanel desktop={d} onOpenTabInBuilder={handleOpenTab} onOpenProgressionInBuilder={handleOpenProgression} />;
      case 'tuner':         return <Tuner key={instrument} tuning={tuning} onTuningChange={setTuning} />;
      case 'metronome':     return <Metronome />;
      case 'training':      return <Training key={instrument} view={training.view} heard={training.heard} onHeard={heard => setTraining(t => ({ ...t, heard }))} desktop={d} />;
      default:              return null;
    }
  };

  const stopName = stopById(shown)?.name.en ?? 'Stop';

  return (
    <TransitShell
      desktop={isDesktop}
      stop={shown}
      sub={subOf(shown)}
      onGo={go}
      onSub={s => setSub(shown, s)}
      onHome={goHome}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode(m => !m)}
      userMenu={<UserMenu inline={!isDesktop} onOpenWorkspace={() => go('library')} />}
      sharedBanner={sharedBanner}
      ownPoster={OWN_POSTER.has(shown)}
      noNeck={shown === 'training' && !(training.view === 'ear' && training.heard === 'intervals')}
    >
      <ErrorBoundary key={shown} label={stopName}>
        {renderStop(shown)}
      </ErrorBoundary>
    </TransitShell>
  );
}
