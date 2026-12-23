// ── A path of stages ─────────────────────────────────────────────────────────
// What every ear path is made of: a round is ten questions, eight right at the
// first try open the next stage, and the best round of each stage is kept.

export const ROUND = 10;
export const PASS = 8;

export interface Stage<Id extends string = string> {
  id: Id;
  name: { en: string; he: string };
  line: { en: string; he: string };
}

/** The best round of every stage, kept on the device under `key`. */
export function loadBest(key: string, stages: number): number[] {
  let saved: unknown;
  try { saved = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* private mode */ }
  return Array.from({ length: stages }, (_, i) => (Array.isArray(saved) && typeof saved[i] === 'number' ? saved[i] : 0));
}
export function saveBest(key: string, best: number[]): void {
  try { localStorage.setItem(key, JSON.stringify(best)); } catch { /* private mode */ }
}
export const isOpen = (best: number[], i: number) => i === 0 || best[i - 1] >= PASS;

export function shuffled<X>(xs: readonly X[]): X[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const times = (n: number, he: boolean) =>
  he ? (n === 1 ? 'פעם אחת' : n === 2 ? 'פעמיים' : `${n} פעמים`) : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
