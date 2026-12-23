// ── Tab lines and the window's width ─────────────────────────────────────────
// Lines break with the width. When it changes, the empty columns after the last
// written one are added or taken away so the tab always ends on a whole line.
// Written columns are never touched.

const EMPTY = () => ({ fret: '' });

/** The grid padded (or its blank tail trimmed) to at least `lines` whole lines.
 *  `marked` are columns that carry something besides a fret: bars, chords. */
export function fitLines<C extends { fret: string }>(grid: C[][], marked: number[], perLine: number, lines: number): C[][] {
  const cols = grid[0]?.length ?? 0;
  if (!(perLine >= 1)) return grid;
  let last = Math.max(-1, ...marked);
  for (const row of grid) for (let c = cols - 1; c > last; c--) if (row[c].fret) { last = c; break; }
  const want = Math.max(lines, Math.ceil((last + 1) / perLine)) * perLine;
  if (want === cols) return grid;
  return grid.map(row => want < cols ? row.slice(0, want) : [...row, ...Array.from({ length: want - cols }, () => EMPTY() as C)]);
}
