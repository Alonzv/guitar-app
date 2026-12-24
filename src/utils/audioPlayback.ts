import { damp, forgetRinging, pluckSample } from './samples';

// Guitar open-string frequencies — standard tuning E-A-D-G-B-E
const STANDARD_OPEN_FREQS = [82.41, 110.0, 146.83, 196.0, 246.94, 329.63];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AudioCtxClass: typeof AudioContext = window.AudioContext || (window as any).webkitAudioContext;

// ── Audio graph ───────────────────────────────────────────────────────────
let _ctx: AudioContext | null = null;
let _masterGain: GainNode | null = null;
let _silentPlayed = false;

// ── Now Playing suppression ───────────────────────────────────────────────
// We want two things that iOS normally treats as a package deal:
//   1. Play through the hardware silent switch  → needs a 'playback' audio
//      session (below). That is the ONLY category that ignores the mute switch.
//   2. NOT hijack the lock-screen / Control-Center media player.
// The lock-screen player is driven by MediaSession, NOT by the audio session
// itself. Since every sound here is pure Web Audio (no <audio>/<video> element)
// we can keep a 'playback' session while giving MediaSession a zero footprint:
// never publish metadata, keep playbackState 'none', and null out every
// transport action handler so iOS has no controls to surface. Do that and a
// 'playback' Web-Audio app plays through silent with no Now Playing takeover.
const MEDIA_ACTIONS = [
  'play', 'pause', 'stop', 'seekbackward', 'seekforward',
  'seekto', 'previoustrack', 'nexttrack',
] as const;
let _nowPlayingTimer: ReturnType<typeof setTimeout> | null = null;

function suppressNowPlaying(delayMs = 0): void {
  if (!('mediaSession' in navigator)) return;
  if (_nowPlayingTimer) { clearTimeout(_nowPlayingTimer); _nowPlayingTimer = null; }
  const apply = () => {
    try {
      navigator.mediaSession.metadata      = null;
      navigator.mediaSession.playbackState = 'none';
      // Remove any transport controls iOS might otherwise attach to the session.
      for (const action of MEDIA_ACTIONS) {
        try { navigator.mediaSession.setActionHandler(action, null); } catch { /* unsupported action */ }
      }
    } catch { /* ignore on older browsers */ }
  };
  if (delayMs <= 0) { apply(); return; }
  _nowPlayingTimer = setTimeout(() => { _nowPlayingTimer = null; apply(); }, delayMs);
}

/** Call when the metronome stops so it releases the Now Playing widget. */
export function releaseNowPlaying(): void { suppressNowPlaying(); }

// iOS 16.4+ Web Audio Session API.
// 'playback'        = ignore the silent switch; play-only. Paired with the
//                     MediaSession suppression above so it does NOT take over
//                     the lock-screen player.
// 'play-and-record' = mic + speaker simultaneously (Tuner). Never downgrade a
//                     more permissive mode already set there.
function setPlaybackSession(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const session = (navigator as any).audioSession;
    if (!session) return;
    if (session.type !== 'playback' && session.type !== 'play-and-record') {
      session.type = 'playback';
    }
  } catch { /* not supported on non-Safari or older iOS */ }
}

// Older iOS (< 16.4) has no navigator.audioSession, so it can't be switched to
// 'playback' declaratively. Playing a silent <audio> element synchronously in
// the user gesture flips the underlying session from "ambient" (muted by the
// silent switch) to "playback" (ignores it) — that's what makes sound audible
// on silent there. Skipped on iOS 16.4+ because el.play() would consume the
// user-activation token that ctx.resume() needs on the same gesture.
function playSilentElement(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((navigator as any).audioSession) return; // iOS 16.4+ uses setPlaybackSession()
  if (_silentPlayed) return;
  _silentPlayed = true;
  try {
    const el = document.createElement('audio');
    // Minimal valid WAV: 44-byte header, 0 PCM samples, 44100 Hz mono 16-bit.
    el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
    el.volume = 0;
    el.play().catch(() => { _silentPlayed = false; });
  } catch { _silentPlayed = false; }
}

/** Called by Tuner when it starts recording mic input. */
export function setMicSession(): void {
  _mic = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const session = (navigator as any).audioSession;
    if (session) session.type = 'play-and-record';
  } catch { /* ignore */ }
}

/** Called by Tuner when it stops — revert to playback-only. */
export function clearMicSession(): void {
  _mic = false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const session = (navigator as any).audioSession;
    if (session) session.type = 'playback';
  } catch { /* ignore */ }
}

function initAudioGraph(): void {
  if (_ctx && _ctx.state !== 'closed') return;
  const ctx = _ctx = new AudioCtxClass();
  ctx.addEventListener('statechange', () => { if (ctx === _ctx) settle(); });
  _askedAt = 0;
  _clock = null;
  _stale = _failed = false;
  _usedAt = _bornAt = performance.now();
  _plays = 0;
  ctx.addEventListener('error', () => { if (ctx === _ctx) _failed = true; });
  _masterGain = _ctx.createGain();
  _masterGain.connect(_ctx.destination);
  suppressNowPlaying(); // prevent initial context creation from registering Now Playing
}

export function getSharedContext(): AudioContext {
  initAudioGraph();
  _usedAt = performance.now();
  return _ctx!;
}

/** Use this as the final connect() target instead of ctx.destination. */
export function getOutputNode(): AudioNode {
  initAudioGraph();
  _usedAt = performance.now();
  return _masterGain!;
}

// ── Unlock ────────────────────────────────────────────────────────────────
/** Whoever is waiting for the sound to come on. */
let _waiting: (() => void)[] = [];
/** When it was first asked to come on, while it has not. */
let _askedAt = 0;
/** The context's clock at the last look, to notice one that has stopped. */
let _clock: { audio: number; real: number } | null = null;

function settle(): void {
  if (_ctx?.state !== 'running') return;
  _askedAt = 0;
  const waiting = _waiting;
  _waiting = [];
  watchOutput(_ctx);
  waiting.forEach(done => done());
}

/** Past saving: it was asked to come on and did not, or it says it is running
 *  while its clock stands still. */
function isDead(ctx: AudioContext): boolean {
  if (_failed) return true;
  const real = performance.now();
  if (ctx.state !== 'running') { _clock = null; return _askedAt > 0 && real - _askedAt > 700; }
  if (_clock && real - _clock.real < 500) return false;
  if (_clock && ctx.currentTime === _clock.audio) return true;
  _clock = { audio: ctx.currentTime, real };
  return false;
}

// ── A context does not live long ──────────────────────────────────────────
// A context can say it is running, with its clock moving, and still reach no
// speaker, while every other page is heard: it holds on to an output that is no
// longer there. Nothing in the page can hear that. So none is kept long enough
// for it to matter: the first tap after the last sound has died away starts a
// new one, and what is played is always played through a fresh connection.

let _bornAt = 0;
/** When the context was last asked for. */
let _usedAt = 0;
/** When the last sound announced will have died away. */
let _soundingUntil = 0;
/** Something that plays on by itself, or listens, through this context. */
let _held = 0;
/** The app was away, or the speaker or headphones changed, since it was made. */
let _stale = false;
/** It reported an error, or its sound was seen not to leave for the speaker. */
let _failed = false;
let _mic = false;
/** Sounds asked for since the context was made. */
let _plays = 0;

/** On a phone the audio session is shared with calls and other apps, and is not
 *  opened again at every tap. */
const TOUCH = window.matchMedia?.('(pointer: coarse)').matches ?? false;

function isStale(): boolean {
  if (_mic || _held > 0) return false;
  const now = performance.now(), quiet = now - _usedAt;
  if (quiet < 1000 || now < _soundingUntil) return false;
  return _stale || quiet > 20_000 || (!TOUCH && now - _bornAt > 4000);
}

/** Someone who hears nothing presses again and again, and never leaves the quiet
 *  that isStale() waits for. A new sound replaces the last one anyway. */
function isWorn(): boolean {
  const now = performance.now();
  return !TOUCH && !_mic && _held === 0 && _plays > 2 && now - _bornAt > 4000 && now - _usedAt > 300;
}

/** Looks, a moment after a sound was asked for, whether it is leaving. */
let _watch: ReturnType<typeof setTimeout> | null = null;
function watchOutput(ctx: AudioContext): void {
  if (_watch || !ctx.getOutputTimestamp) return;
  const from = ctx.getOutputTimestamp().contextTime ?? 0;
  _watch = setTimeout(() => {
    _watch = null;
    if (ctx !== _ctx || ctx.state !== 'running' || document.visibilityState !== 'visible') return;
    if ((ctx.getOutputTimestamp().contextTime ?? 0) <= from) _failed = true;
  }, 900);
}

/** Only a tap may start a new context, so only a tap replaces a dead one. */
const inGesture = () => navigator.userActivation?.isActive ?? true;

// Must be called synchronously from a user-gesture handler on every play action.
// Returns a Promise that resolves once the context is actually running.
export function unlockAudio(): Promise<void> {
  setPlaybackSession();   // iOS 16.4+ — play through the silent switch
  playSilentElement();    // older iOS — must be synchronous in gesture handler
  if (_ctx && _ctx.state !== 'closed' && (isDead(_ctx) || isStale() || isWorn()) && inGesture()) {
    const old = _ctx;
    _ctx = null;
    forgetRinging();
    // The new one is on by then, so headphones never fall asleep in between and
    // swallow the first note.
    setTimeout(() => { old.close().catch(() => {}); }, 1500);
  }
  initAudioGraph();
  _plays++;

  const ctx = _ctx!;

  // Always fire a 1-sample buffer on every call — this is both the iOS gesture
  // unlock trick AND a heartbeat that keeps the context alive between interactions.
  // Connect through masterGain to warm up the entire audio graph.
  try {
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(_masterGain!);
    src.start(0);
  } catch { /* best-effort */ }

  // Keep the lock-screen player empty. Re-assert now (in case starting audio
  // made iOS flip the session to "playing") and again shortly after.
  suppressNowPlaying(0);
  suppressNowPlaying(400);

  if (ctx.state === 'running') { watchOutput(ctx); return Promise.resolve(); }

  // Asked again on every call: a phone call, a lock or another app can cut the
  // sound off, and a resume() asked for meanwhile may never be answered.
  _askedAt ||= performance.now();
  ctx.resume().then(settle, () => {});
  return new Promise(done => { _waiting.push(done); });
}

/** Sound that was cut off comes back with the next tap anywhere, or when the app
 *  is opened again, so nobody has to find the button that would do it. */
export function keepAudioAwake(): void {
  const onTap = () => { if (!_ctx || _ctx.state !== 'running' || isDead(_ctx) || isStale()) void unlockAudio(); };
  for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, onTap, { capture: true, passive: true });
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = performance.now();
    else if (performance.now() - hiddenAt > 3000) _stale = true;
    if (document.visibilityState === 'visible' && _ctx && _ctx.state !== 'running' && _ctx.state !== 'closed') _ctx.resume().then(settle, () => {});
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { _stale = true; });
}

// ── What is sounding ──────────────────────────────────────────────────────
// Every note the app plays is announced here with when it starts and how long
// it rings, so a fretboard can light the dot that is sounding at that moment —
// the playhead. `pos` + `shape` identify a fretted note inside a chord shape,
// so a voicing tile glows only when its own shape is the one being played.

export interface NoteEvent {
  midi: number;
  pos?: FretPos;
  /** shapeKey() of the voicing this note belongs to. */
  shape?: string;
  delayMs: number;
  durMs: number;
}
type NoteListener = (events: NoteEvent[]) => void;
const noteListeners = new Set<NoteListener>();

export function onNotes(fn: NoteListener): () => void {
  noteListeners.add(fn);
  return () => { noteListeners.delete(fn); };
}
export function emitNotes(events: NoteEvent[]): void {
  const now = _usedAt = performance.now();
  // A string rings on well after its dot has gone out.
  for (const e of events) _soundingUntil = Math.max(_soundingUntil, now + e.delayMs + e.durMs + 1200);
  if (events.length) noteListeners.forEach(fn => fn(events));
}
/** A stable key for a set of fretted positions, independent of order. */
export function shapeKey(positions: FretPos[]): string {
  return positions.map(p => `${p.string}:${p.fret}`).sort().join(',');
}
const freqToMidi = (f: number) => Math.round(69 + 12 * Math.log2(f / 440));

// ── Helpers ───────────────────────────────────────────────────────────────

/** Below a guitar's low notes a small speaker hears only overtones, so a bass
 *  gets a voice that has them. */
const BASS_BELOW = 60;   // Hz: only a bass has an open string this low

function synthesizeBassNote(ctx: AudioContext, midi: number, t: number, dur: number, out: AudioNode, { from, soft, ring, held }: { from?: number; soft?: boolean; ring?: boolean; /** Can be stopped by silence(). */ held?: boolean } = {}): void {
  if (pluckSample(ctx, 'bass', midi, t, out, { dur: ring ? undefined : dur, from, level: soft ? 0.65 : 1, ring: ring || held })) return;
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
  const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
  const peak = soft ? 0.24 : 0.34;
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(hz(from ?? midi), t);
  if (from != null) osc.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.07);   // a slide is heard sliding
  filter.type = 'lowpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(soft ? 700 : 1100, t);
  filter.frequency.exponentialRampToValueAtTime(420, t + 0.35);
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(peak, t + (soft ? 0.02 : 0.008));
  gain.gain.setTargetAtTime(peak * 0.45, t + 0.03, 0.25);
  gain.gain.setTargetAtTime(0.0001, t + dur, 0.03);
  osc.connect(filter); filter.connect(gain); gain.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.25);
}

// The voices below are what is heard until the recordings are in.
function synthesizeNote(ctx: AudioContext, freq: number, startTime: number, dur?: number): void {
  if (pluckSample(ctx, 'guitar', freqToMidi(freq), startTime, getOutputNode(), { ring: true, dur })) return;
  const osc    = ctx.createOscillator();
  const gain   = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'sawtooth';
  osc.frequency.value = freq;

  filter.type = 'lowpass';
  filter.frequency.value = Math.min(freq * 6, 5000);
  filter.Q.value = 0.7;

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(0.2, startTime + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 1.5);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(getOutputNode());
  osc.start(startTime);
  osc.stop(startTime + 1.6);
}

function synthesizeScaleNote(ctx: AudioContext, freq: number, startTime: number, held = false): void {
  if (pluckSample(ctx, 'guitar', freqToMidi(freq), startTime, getOutputNode(), { dur: 0.42, ring: held })) return;
  const osc  = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(0.18, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);
  osc.connect(gain);
  gain.connect(getOutputNode());
  osc.start(startTime);
  osc.stop(startTime + 0.38);
}

export interface FretPos { string: number; fret: number; }

/** Play scale notes sequentially. Call from a user-gesture handler. */
export function playScale(midiNotes: number[], bass = false): void {
  if (midiNotes.length === 0) return;
  unlockAudio().then(() => {
    const ctx = getSharedContext();
    // Use 0.3s start offset to give the context time to start after unlock
    midiNotes.forEach((midi, i) => {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      if (bass) synthesizeBassNote(ctx, midi, ctx.currentTime + 0.3 + i * 0.35, 0.33, getOutputNode());
      else synthesizeScaleNote(ctx, freq, ctx.currentTime + 0.3 + i * 0.35);
    });
    emitNotes(midiNotes.map((midi, i) => ({ midi, delayMs: 300 + i * 350, durMs: 340 })));
    // Dismiss Now Playing after last note finishes: 0.3 + n*0.35 + 0.4s
    suppressNowPlaying(midiNotes.length * 350 + 750);
  });
}

// ── Ear-training interval playback ──────────────────────────────────────────
// A slightly richer voice than the bare scale sine — a triangle with a short
// filter sweep — so intervals read clearly whether played melodically or
// harmonically. Notes are addressed by absolute MIDI (not fret coordinates),
// which is what makes enharmonic / open-string answers validate correctly.
function synthesizeIntervalNote(
  ctx: AudioContext, midi: number, startTime: number, dur: number,
): void {
  if (pluckSample(ctx, 'guitar', midi, startTime, getOutputNode(), { dur })) return;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const osc    = ctx.createOscillator();
  const gain   = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'triangle';
  osc.frequency.value = freq;

  filter.type = 'lowpass';
  filter.frequency.value = Math.min(freq * 5, 5200);
  filter.Q.value = 0.6;

  const peak = 0.22;
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(getOutputNode());
  osc.start(startTime);
  osc.stop(startTime + dur + 0.05);
}

/** A home note and one over it. The home note stops for the second: a string left
 *  ringing also sounds its own 5th and 3rd, the very notes being asked. `seen`: how many of
 *  the two are on the neck now, so those light up. */
export function playOver(pair: FretPos[], open: readonly number[], bass: boolean, seen: number): void {
  unlockAudio().then(() => {
    const ctx = getSharedContext(), t0 = ctx.currentTime + 0.12, gap = 0.7;
    const shape = shapeKey(pair.slice(0, seen));
    damp(t0);
    pair.forEach((pos, i) => {
      const midi = open[pos.string] + pos.fret, t = t0 + i * gap;
      if (bass) synthesizeBassNote(ctx, midi, t, i === 0 ? gap - 0.05 : 1.1, getOutputNode(), { held: true });
      else synthesizeNote(ctx, 440 * Math.pow(2, (midi - 69) / 12), t, i === 0 ? gap - 0.05 : undefined);
    });
    emitNotes(pair.map((pos, i) => ({ midi: open[pos.string] + pos.fret, pos, shape, delayMs: 120 + i * gap * 1000, durMs: 650 })));
    suppressNowPlaying(2600);
  });
}

/** Seconds from one note of a run to the next. */
const RUN_STEP = 0.27;

/** A scale going up, and after a breath one more note, when there is one. That
 *  note is not announced, so no dot gives it away. `seen`: the dots on the neck now. */
export function playRun(line: FretPos[], open: readonly number[], bass: boolean, seen: FretPos[], then?: FretPos): void {
  unlockAudio().then(() => {
    const ctx = getSharedContext(), t0 = ctx.currentTime + 0.12, shape = shapeKey(seen);
    const midi = (p: FretPos) => open[p.string] + p.fret, hz = (p: FretPos) => 440 * Math.pow(2, (midi(p) - 69) / 12);
    damp(t0);
    line.forEach((p, i) => {
      if (bass) synthesizeBassNote(ctx, midi(p), t0 + i * RUN_STEP, RUN_STEP - 0.02, getOutputNode(), { held: true });
      else synthesizeScaleNote(ctx, hz(p), t0 + i * RUN_STEP, true);
    });
    if (then) {
      const t = t0 + line.length * RUN_STEP + 0.5;
      if (bass) synthesizeBassNote(ctx, midi(then), t, 1.1, getOutputNode(), { held: true });
      else synthesizeNote(ctx, hz(then), t);
    }
    emitNotes(line.map((pos, i) => ({ midi: midi(pos), pos, shape, delayMs: 120 + i * RUN_STEP * 1000, durMs: 260 })));
    suppressNowPlaying(4200);
  });
}

/** Stops what is ringing or still to come, and puts out its dots. */
export function silence(): void {
  if (_ctx) damp(_ctx.currentTime);
  _soundingUntil = 0;
  noteListeners.forEach(fn => fn([]));
}

/** Two notes one after the other, then together. */
export function playIntervalTwice(low: number, high: number, bass = false): void {
  unlockAudio().then(() => {
    const ctx = getSharedContext();
    const t0 = ctx.currentTime + 0.12;
    const note = bass ? (m: number, t: number, d: number) => synthesizeBassNote(ctx, m, t, d, getOutputNode()) : (m: number, t: number, d: number) => synthesizeIntervalNote(ctx, m, t, d);
    note(low, t0, 0.7);
    note(high, t0 + 0.62, 0.9);
    note(low, t0 + 1.6, 1.5);
    note(high, t0 + 1.6, 1.5);
    emitNotes([
      { midi: low, delayMs: 120, durMs: 560 }, { midi: high, delayMs: 740, durMs: 700 },
      { midi: low, delayMs: 1720, durMs: 900 }, { midi: high, delayMs: 1720, durMs: 900 },
    ]);
    suppressNowPlaying(3800);
  });
}


/** Play a single note by absolute MIDI (used for the pinned root preview). */
export function playMidi(midi: number, dur = 0.9): void {
  unlockAudio().then(() => {
    const ctx = getSharedContext();
    synthesizeIntervalNote(ctx, midi, ctx.currentTime + 0.1, dur);
    emitNotes([{ midi, delayMs: 100, durMs: Math.min(dur * 1000, 700) }]);
    suppressNowPlaying(dur * 1000 + 800);
  });
}

/** A single note on the bass. */
export function playBass(midi: number, dur = 0.9): void {
  unlockAudio().then(() => {
    const ctx = getSharedContext();
    synthesizeBassNote(ctx, midi, ctx.currentTime + 0.1, dur, getOutputNode());
    emitNotes([{ midi, delayMs: 100, durMs: Math.min(dur * 1000, 700) }]);
    suppressNowPlaying(dur * 1000 + 800);
  });
}

export interface LoopNote { midi: number; at: number; dur: number; from?: number; soft?: boolean }

/** Plays a bass line over its chords, round and round, until the returned
 *  function is called. Times are in seconds. `onNote` follows the bass. */
export function playBassLoop(bass: LoopNote[], pads: LoopNote[], length: number, onNote: (i: number) => void): () => void {
  let stopped = false;
  let bus: GainNode | null = null;
  let holding = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, ms));
    timers.add(id);
  };
  unlockAudio().then(() => {
    if (stopped) return;
    holding = true;
    _held++;
    const ctx = getSharedContext();
    const out = bus = ctx.createGain();
    out.connect(getOutputNode());
    const pass = (t0: number) => {
      const lead = (t0 - ctx.currentTime) * 1000;
      for (const p of pads) {
        if (pluckSample(ctx, 'guitar', p.midi, t0 + p.at, out, { dur: p.dur, level: 0.4 })) continue;
        const osc = ctx.createOscillator(), gain = ctx.createGain(), t = t0 + p.at;
        osc.type = 'triangle';
        osc.frequency.value = 440 * Math.pow(2, (p.midi - 69) / 12);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.045, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
        osc.connect(gain); gain.connect(out);
        osc.start(t); osc.stop(t + p.dur + 0.05);
      }
      bass.forEach((n, i) => {
        synthesizeBassNote(ctx, n.midi, t0 + n.at, n.dur, out, n);
        later(() => { onNote(i); emitNotes([{ midi: n.midi, delayMs: 0, durMs: n.dur * 1000 }]); }, lead + n.at * 1000);
      });
      later(() => pass(t0 + length), lead + (length - 0.4) * 1000);
    };
    pass(ctx.currentTime + 0.15);
  });
  return () => {
    stopped = true;
    if (holding) { holding = false; _held--; }
    timers.forEach(clearTimeout);
    if (bus) { const b = bus; b.gain.setTargetAtTime(0, getSharedContext().currentTime, 0.02); setTimeout(() => b.disconnect(), 200); }
    suppressNowPlaying(300);
  };
}

/** Arpeggiate a chord low → high. Call only from a user-gesture handler. */
export function playChord(
  fretPositions: FretPos[],
  openFreqs = STANDARD_OPEN_FREQS,
  capo = 0,
  /** Struck as one also on a bass, for shapes spread wide enough. */
  together = false,
): void {
  if (fretPositions.length === 0) return;
  unlockAudio().then(() => {
    const ctx = getSharedContext();
    const sorted = [...fretPositions].sort((a, b) => a.string - b.string || a.fret - b.fret);
    // Use 0.3s start offset to give the context time to start after unlock
    const shape = shapeKey(fretPositions);
    // Low notes struck together are mud: a bass plays its chord note by note.
    const bass = openFreqs[0] < BASS_BELOW ? 0.5 : 0;
    const gap = bass && !together ? 0.22 : 0.065;
    damp(ctx.currentTime + 0.3);
    sorted.forEach((pos, i) => {
      const freq = openFreqs[pos.string] * Math.pow(2, (pos.fret + capo) / 12);
      if (bass) synthesizeBassNote(ctx, freqToMidi(freq), ctx.currentTime + 0.3 + i * gap, i === sorted.length - 1 ? bass * 2 : bass, getOutputNode(), { ring: together });
      else synthesizeNote(ctx, freq, ctx.currentTime + 0.3 + i * gap);
    });
    emitNotes(sorted.map((pos, i) => ({
      midi: freqToMidi(openFreqs[pos.string] * Math.pow(2, (pos.fret + capo) / 12)),
      pos, shape, delayMs: 300 + i * gap * 1000, durMs: bass ? 400 : 650,
    })));
    // Dismiss Now Playing after all strings finish: 0.3 + 5*0.065 + 1.6s ≈ 2.2s
    suppressNowPlaying(2500);
  });
}
