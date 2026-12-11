// The asset mix of each column of a client or distributor allocation matrix (slides C-09 and C-10; piece W-117a): each
// asset class's cell over THAT column's market value, in percent, by the engine's own share function (pctOf). Nothing
// else is computed: the cells and the column totals are the matrix's own unrounded values (the screen's view-model,
// views/overview.ts matrixVM), so the mix of a column is the matrix's figures re-expressed, never a second sum.
//
// Decision D22 (the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the chart of
// the allocation slides shows each entity's asset mix in percent of that entity's market value. A column is left out of
// the chart (never of the table) when its market value is not a value or is 0 or less, or when any of its asset cells is
// negative (ticket check 10, W-117a amendment 4): a share of a negative or empty whole is no share.

import type { AssetKey } from '../model/review.ts';
import { pctOf } from '../engine/aggregate/totals.ts';
import type { EntityMatrixVM } from './overview-vm.ts';

export type EntityMixColumn = {
  /** The column's place in the matrix (0-based), its id and label as the matrix holds them. */
  index: number;
  id: string;
  label: string;
  /** One share per asset of EntityMix.assets, in percent, unrounded; null when the column is left out of the chart. */
  shares: number[] | null;
};

export type EntityMix = {
  /** The asset classes of the matrix's asset rows, in the matrix's order (ASSET_ORDER). */
  assets: AssetKey[];
  columns: EntityMixColumn[];
};

/** The mix of every column of the matrix, in the matrix's column order. */
export function entityMixOf(matrix: Pick<EntityMatrixVM, 'columns' | 'rows'>): EntityMix {
  const assetRows = matrix.rows.filter((r) => r.kind === 'asset');
  const assets = assetRows.map((r) => r.asset as AssetKey);
  const columns = matrix.columns.map((c, i): EntityMixColumn => {
    const whole = c.cmv.value;
    const cells = assetRows.map((r) => r.cells[i]?.value);
    const drawable = whole.kind === 'value' && whole.v > 0
      && cells.every((v) => v !== undefined && v.kind === 'value' && v.v >= 0);
    if (!drawable) return { index: i, id: c.id, label: c.label, shares: null };
    const shares = cells.map((v) => {
      const s = pctOf(v!, whole);
      return s.kind === 'value' ? s.v : NaN;
    });
    return { index: i, id: c.id, label: c.label, shares: shares.every(Number.isFinite) ? shares : null };
  });
  return { assets, columns };
}
