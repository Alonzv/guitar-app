// ── Recorded strings ─────────────────────────────────────────────────────────
// A real acoustic guitar and a real electric bass, one recording to a note
// (public/sounds, credited in docs/app-book.md and the help). They load quietly
// after the app opens; until they are in, callers fall back to the old voice.

type Kind = 'guitar' | 'bass';
const NOTES: Record<Kind, number[]> = {
  // D2 to D5, every note but A2 and A#2: in those two takes the string soon rings
  // louder at its own 5th than at the note, which made an A sound like an E in
  // the ear training. Their neighbours play them.
  guitar: Array.from({ length: 37 }, (_, i) => 38 + i).filter(m => m !== 45 && m !== 46),
  bass: Array.from({ length: 17 }, (_, i) => 25 + i * 3), // Db1 to Db5, every third
};
/** Level against the rest of the app's sounds. */
const LEVEL: Record<Kind, number> = { guitar: 0.5, bass: 0.85 };

interface Take { buffer: AudioBuffer; start: number }
const takes: Record<Kind, Map<number, Take>> = { guitar: new Map(), bass: new Map() };
let loading: Promise<void> | null = null;

/** Where the string is struck: encoders put a little silence in front. */
function strike(buffer: AudioBuffer): number {
  const x = buffer.getChannelData(0), end = Math.min(x.length, buffer.sampleRate * 0.2);
  let i = 0;
  while (i < end && Math.abs(x[i]) < 0.012) i++;
  return i < end ? Math.max(0, i / buffer.sampleRate - 0.002) : 0;
}

async function loadKind(kind: Kind, ctx: BaseAudioContext) {
  const got = await Promise.all(NOTES[kind].map(async midi => {
    const res = await fetch(`${import.meta.env.BASE_URL}sounds/${kind}/${midi}.m4a`);
    if (!res.ok) throw new Error(`${kind} ${midi}: ${res.status}`);
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    // A recording that came out silent must not stand in for the voice that is heard without it.
    if (!buffer.getChannelData(0).some(x => Math.abs(x) > 0.02)) throw new Error(`${kind} ${midi}: silent`);
    return [midi, { buffer, start: strike(buffer) }] as const;
  }));
  // All at once, so an instrument never mixes recorded notes with made-up ones.
  takes[kind] = new Map(got);
}

/** Fetches the recordings once; a failure is tried again on the next call. */
export function loadSamples(): Promise<void> {
  return loading ??= (async () => {
    // Decoding needs no user gesture this way, so it is done before the first tap.
    const ctx = new OfflineAudioContext(1, 1, 44100);
    await loadKind('guitar', ctx);
    await loadKind('bass', ctx);
  })().catch(() => { loading = null; });
}

// ── Playing ──────────────────────────────────────────────────────────────────

interface Voice { src: AudioBufferSourceNode; gain: GainNode; at: number; end: number }
/** What the last strum left ringing. */
let ringing: Voice[] = [];

/** The strings of a context that is gone. */
export function forgetRinging(): void { ringing = []; }

/** A new strum stops the strings of the one before, as a hand would. */
export function damp(t: number): void {
  for (const v of ringing) {
    if (v.end <= t) continue;
    if (v.at >= t) { v.src.stop(v.at); continue; }   // not struck yet, so never
    v.gain.gain.setTargetAtTime(0, t, 0.035);
    v.src.stop(t + 0.3);
  }
  ringing = [];
}

export interface PluckOptions {
  /** Let go after this many seconds; left out, the string rings on. */
  dur?: number;
  level?: number;
  /** Slides in from this note. */
  from?: number;
  /** Part of a strum: rings until damp(). */
  ring?: boolean;
}

/** Plays a recorded note; false when the recordings are not in yet. */
export function pluckSample(ctx: AudioContext, kind: Kind, midi: number, t: number, out: AudioNode, { dur, level = 1, from, ring }: PluckOptions = {}): boolean {
  const all = takes[kind];
  if (!all.size) return false;
  let near = NOTES[kind][0];
  for (const n of NOTES[kind]) if (Math.abs(n - midi) < Math.abs(near - midi)) near = n;
  const { buffer, start } = all.get(near)!;
  const rate = (m: number) => Math.pow(2, (m - near) / 12);

  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(rate(from ?? midi), t);
  if (from != null) src.playbackRate.exponentialRampToValueAtTime(rate(midi), t + 0.07);
  gain.gain.setValueAtTime(LEVEL[kind] * level, t);
  src.connect(gain); gain.connect(out);
  src.start(t, start);
  let end = t + (buffer.duration - start) / rate(midi);
  if (dur != null && t + dur < end) {
    gain.gain.setTargetAtTime(0, t + dur, 0.05);
    end = t + dur + 0.35;
    src.stop(end);
  }
  if (ring) ringing.push({ src, gain, at: t, end });
  return true;
}
