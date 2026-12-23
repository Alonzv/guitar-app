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

/** Keeps a flat on the left of its number inside a Hebrew line. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** What was taken for what, the two that happened most. */
export function confused<A>(missed: { was: A; as: A }[], name: (a: A) => string, he: boolean): string[] {
  const count = new Map<string, { was: A; as: A; n: number }>();
  for (const { was, as } of missed) {
    const key = `${was}>${as}`;
    count.set(key, { was, as, n: (count.get(key)?.n ?? 0) + 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n).slice(0, 2)
    .map(({ was, as, n }) => (he ? `${ltr(name(was))} נשמע לכם כמו ${ltr(name(as))} ${times(n, he)}` : `${name(was)} sounded like ${name(as)} ${times(n, he)}`));
}

export const times = (n: number, he: boolean) =>
  he ? (n === 1 ? 'פעם אחת' : n === 2 ? 'פעמיים' : `${n} פעמים`) : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
