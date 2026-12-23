import { useState, useEffect, useCallback, type ReactNode } from 'react';
import type { ChordInProgression, Tuning } from './types/music';

// ── Stop components ────────────────────────────────────────────────────────
// Statically imported (single bundle). Tab-level code-splitting was tried for
// a smaller initial download, but a hashed chunk going 404 after a redeploy —
// amplified by the PWA service worker serving a stale index.html — broke every
// tab mid-session. Stability wins: one bundle can never hit a missing chunk.
// (The large TensorFlow dependency stays lazy-loaded inside audioToTab, which
// is an isolated leaf that never blocks a whole tab.)
import { ChordPickerTab }    from './components/ChordPicker/ChordPickerTab';
import { ChordBuilderTab }   from './components/ChordBuilder/ChordBuilderTab';
import { ChordsPracticeTab } from './components/ChordPractice/ChordsPracticeTab';
import { subscribeNavigate } from './services/navigate';
import { useSetup, updateSetup } from './utils/setup';
import { voiceLeadingChords } from './utils/chordLists';

import { ScaleExplorer }     from './components/ScalePanel/ScaleExplorer';
import { TriadsGenerator }   from './components/Triads/TriadsGenerator';
import { IntervalsTab }      from './components/Intervals/IntervalsTab';
import { ChordWheel }        from './components/ScalePanel/ChordWheel';

import { MelodyChords } from './components/Voicings/MelodyChords';
import { ChordVariations } from './components/Voicings/ChordVariations';
import { VoiceLeading } from './components/Voicings/VoiceLeading';

import { Tuner }             from './components/Tools/Tuner';
import { Metronome }         from './components/Tools/Metronome';
import { ScalesPracticeTab } from './components/ScalePractice/ScalesPracticeTab';

import { TabBuilder }        from './components/Tools/TabBuilder';
import { AudioToTab }        from './components/Tools/AudioToTab';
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
const INTERVAL_VIEWS = ['explore', 'measure', 'inchord'];
// Stops whose tool draws its own poster title (the chord name, the scale, the
// tuner's note, the tempo, the tab's title) — the shell skips the stop name.
const OWN_POSTER = new Set(['scales', 'tuner', 'metronome', 'tab-writer']);

// ════════════════════════════════════════════════════════════════════════════
export default function App() {
  // ── Dark mode ─────────────────────────────────────────────────────────────
  const [darkMode, setDarkMode] = useState(() => readLS('scaleup_dark', '0') === '1');
  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    writeLS('scaleup_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  // ── The guitar ────────────────────────────────────────────────────────────
  const { tuning, capo } = useSetup();
  const setTuning = (t: Tuning) => updateSetup({ tuningName: t.name });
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
      : saved === 'reharmonize' || saved === 'extensions' ? 'chord-variations' : saved;
    return stopById(v) ? v : DEFAULT_STOP;
  });
  const [stop, setStop] = useState<string>('home');
  const shown = stop === 'home' && isDesktop ? lastStop : stop;

  // Each stop with views keeps its own. The chord builder always opens on
  // "By name"; Intervals remembers its view.
  const [chordView, setChordView] = useState('name');
  const [variationView, setVariationView] = useState('song');
  const [intervalView, setIntervalView] = useState(() => {
    const v = readLS('scaleup_seg_intervals', 'explore');
    // 'identify' promised a quiz and delivered a ruler; it is now 'measure'.
    if (v === 'identify') return 'measure';
    return INTERVAL_VIEWS.includes(v) ? v : 'explore';
  });
  const subOf = (id: string) => id === 'chord-builder' ? chordView : id === 'chord-variations' ? variationView : id === 'intervals' ? intervalView : undefined;
  const setSub = (id: string, s: string) => {
    if (id === 'chord-builder') setChordView(s);
    if (id === 'chord-variations') setVariationView(s);
    if (id === 'intervals' && INTERVAL_VIEWS.includes(s)) { setIntervalView(s); writeLS('scaleup_seg_intervals', s); }
  };

  // On mobile a stop is a page: the phone's back button returns to the map.
  const go = useCallback((id: string, sub?: string) => {
    if (id === 'home') { setStop('home'); return; }
    if (!stopById(id)) return;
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
      case 'harmonize':  return <MelodyChords tuning={tuning} desktop={d} />;
      case 'chord-variations': return <ChordVariations sub={variationView} />;
      case 'scales':        return <ScaleExplorer desktop={d} />;
      case 'intervals':     return <IntervalsTab desktop={d} sub={intervalView} />;
      case 'chord-wheel':   return <ChordWheel desktop={d} />;
      case 'tab-writer':    return <TabBuilder desktop={d} />;
      case 'audio-tab':     return <AudioToTab desktop={d} />;
      case 'library':       return <WorkspacePanel desktop={d} onOpenTabInBuilder={handleOpenTab} onOpenProgressionInBuilder={handleOpenProgression} />;
      case 'tuner':         return <Tuner tuning={tuning} onTuningChange={setTuning} />;
      case 'metronome':     return <Metronome />;
      case 'chord-practice': return <ChordsPracticeTab desktop={d} />;
      case 'scale-practice': return <ScalesPracticeTab desktop={d} />;
      case 'ear-training':  return <IntervalsTab desktop={d} sub="practice" />;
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
      lastStop={lastStop}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode(m => !m)}
      userMenu={<UserMenu compact={!isDesktop} onOpenWorkspace={() => go('library')} />}
      sharedBanner={sharedBanner}
      ownPoster={OWN_POSTER.has(shown)}
    >
      <ErrorBoundary key={shown} label={stopName}>
        {renderStop(shown)}
      </ErrorBoundary>
    </TransitShell>
  );
}
