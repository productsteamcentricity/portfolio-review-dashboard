// CR-0067: a table of printed amounts that adds up (the rule of CR-0055) with no line carrying the roundings of the others. Each
// amount is rounded by itself, as the deck rounds; what the roundings miss of a printed total is then spread, a hundredth at a time,
// where it leaves the printed figures closest to the exact ones: the amount itself, its row, its column and its group's. So a line
// stands a hundredth from its own rounding at most, however many lines the table has. Pure.

import { displayRounded } from './format.ts';

type Cell = { row: number; col: number; group: number; exact: number; /** The sums the amount is in: itself, its row, its column, its group's column. */ sums: string[] };

/**
 * `exact`: the amounts by row and column, in hundredths, unrounded; null: an empty cell, which stays empty. `group`: the group of each
 * row. `totals`: the printed total of each group over all its rows and columns, in whole hundredths. The answer: whole hundredths, the
 * cells of every group adding up to its total.
 */
export function spread(exact: ReadonlyArray<ReadonlyArray<number | null>>, group: readonly number[], totals: readonly number[]): Array<Array<number | null>> {
  const cells: Cell[] = exact.flatMap((xs, row) => xs.flatMap((v, col) => (v === null ? [] : [{ row, col, group: group[row]!, exact: v, sums: [...new Set([`${row},${col}`, ...(xs.length > 1 ? [`row ${row}`] : []), `column ${col}`, ...(totals.length > 1 ? [`group ${group[row]!}, column ${col}`] : [])])] }])));
  const out = exact.map((xs) => xs.map((v) => (v === null ? null : Math.round(displayRounded(v / 100) * 100))));
  /** How far each printed sum stands from the exact one. */
  const off = new Map<string, number>();
  const add = (c: Cell, by: number): void => { for (const s of c.sums) off.set(s, (off.get(s) ?? 0) + by); };
  for (const c of cells) add(c, (out[c.row]![c.col] as number) - c.exact);
  const move = (c: Cell, by: number): void => { out[c.row]![c.col] = (out[c.row]![c.col] as number) + by; add(c, by); };
  /** What a hundredth more (or less) in some sums does to the squares of those distances, added up. */
  const cost = (sums: readonly string[], by: number): number => sums.reduce((n, s) => n + 2 * by * off.get(s)! + 1, 0);

  totals.forEach((total, g) => {
    const own = cells.filter((c) => c.group === g);
    if (own.length === 0) return;
    for (let miss = total - own.reduce((n, c) => n + (out[c.row]![c.col] as number), 0); miss !== 0; miss -= Math.sign(miss)) {
      const by = Math.sign(miss);
      move(own.reduce((a, c) => { const d = cost(c.sums, by) - cost(a.sums, by); return d < -1e-9 || (d < 1e-9 && Math.abs(c.exact) > Math.abs(a.exact)) ? c : a; }), by);
    }
  });
  // a hundredth from one amount of a group to another, as long as that brings the table closer to the exact figures
  for (;;) {
    let best: { up: Cell; down: Cell; d: number } | null = null;
    for (const up of cells) {
      if (off.get(up.sums[0]!)! >= 0) continue;
      for (const down of cells) {
        if (down.group !== up.group || off.get(down.sums[0]!)! <= 0) continue;
        const d = cost(up.sums.filter((s) => !down.sums.includes(s)), 1) + cost(down.sums.filter((s) => !up.sums.includes(s)), -1);
        if (d < (best?.d ?? 0) - 1e-9) best = { up, down, d };
      }
    }
    if (!best) return out;
    move(best.up, 1);
    move(best.down, -1);
  }
}
