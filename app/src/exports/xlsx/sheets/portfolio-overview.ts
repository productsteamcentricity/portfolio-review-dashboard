// Portfolio Overview: one table (architecture §14 sheet 5; D-039 point 5; KI-084, KI-093, KI-094).
// A Block | B Asset Class | C Product | D Liquidity | E Key | F Investment Amount | G Current Market Value | H % CMV |
// I Unrealised Gain/Loss | J Absolute Return (%) | K Invested Coverage (% of CMV) | L Status.
// Rows: the asset rows with their product rows, the Grand Total, then the liquidity rows (the liquidity % in H).
// With Hd = Holdings (as loaded), row r and the Grand Total row T:
//   G = SUMIFS(Hd!X, <criteria>, Hd!AL, "Yes")                    F = SUMIFS(Hd!V, <criteria>, Hd!AL, "Yes", Hd!AN, "Yes")
//   I = SUMIFS(Hd!X, <criteria>, Hd!AL, "Yes", Hd!AN, "Yes") - F   H = G / $G$T * 100
//   J = I / F * 100                                               K = SUMIFS(Hd!X, <criteria>, AL "Yes", AN "Yes") / G * 100
// where <criteria> is Hd!O = $B r (asset), plus Hd!K = $E r (product), none (Grand Total), or Hd!Q = $E r
// (liquidity). A missing figure is a blank cell, named with its status in L.
//
// W-126, D48 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): at a client or adviser
// scope the sheet shows the SCOPE's figures as values (no formula: the holdings sheet is left out there), each one the screen's own
// figure of the same thing at that scope, and no row the screen has no scoped figure for (never a family figure):
//   - a client scope: the rows of section 5's table of that client (views/holdings.ts buildHoldingsVM, the same rows as the client's
//     own sheet): each asset class and product, then the Grand Total; Investment Amount, Current Market Value, % CMV (the row's
//     share of the client's market value), Unrealised Gain/Loss and Absolute Return. The screen has no liquidity rows, no invested
//     coverage and no key for a scope, so those rows and columns are not printed;
//   - an adviser scope (and a client with no table in section 5): the Total row of section 4's "Market value split by
//     look-through" of the scope (views/lookthrough.ts allocationVM): Current Market Value and % CMV only;
//   - neither available (no look-through): the sheet stays left out with its Read Me row, as before.
// The first row names the scope (as the Observations sheet: "Scope: " and the picker's words) with D36's note.

import type { BuildContext, WorkbookInput, WorkbookScope } from '../overview-workbook.ts';
import type { AllocationRow, Figure } from '../../../views/overview-vm.ts';
import type { CellSpec, ColumnSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { HoldingsClientVM } from '../../../views/holdings.ts';
import { CLIENT_NEGATIVE_TOTAL_NOTE } from '../../../views/holdings.ts';
import { NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from '../../../views/notes.ts';
import type { Value } from '../../../model/value.ts';
import type { ScopeLookthrough } from '../../../model/lookthrough.ts';
import { fxCell, numCell, statusOf, strCell } from '../spec.ts';
import { fromCrore } from '../../../engine/units.ts';
import { allocationVM } from '../../../views/lookthrough.ts';
import { ADVISER_SCOPE_NOTE, SCOPE_NOTE_PICKED } from './equity-analytics.ts';
import { fx, type Fx } from '../formula.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { ASSET_LABEL } from '../../../model/review.ts';

const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const ASSET_ROW: StyleSpec = { font: 'bold', fill: 'grey75' };
const TOTAL_ROW: StyleSpec = { font: 'boldWhite', fill: 'ink' };

type FigureField = 'invested' | 'cmv' | 'pct' | 'gain' | 'absReturn' | 'investedCoverage';
const FIELD_COLUMN: ReadonlyArray<[FigureField, string, string]> = [
  ['invested', 'invested', 'Investment Amount'],
  ['cmv', 'cmv', 'Current Market Value'],
  ['pct', 'pct', '% CMV'],
  ['gain', 'gain', 'Unrealised Gain/Loss'],
  ['absReturn', 'absReturn', 'Absolute Return'],
  ['investedCoverage', 'coverage', 'Invested Coverage'],
];

export function overviewColumns(unitHeader: string): ColumnSpec[] {
  return [
    { header: 'Block', key: 'block', width: 18 },
    { header: 'Asset Class', key: 'asset', width: 16 },
    { header: 'Product', key: 'product', width: 26 },
    { header: 'Liquidity', key: 'liquidity', width: 16 },
    { header: 'Key', key: 'key', width: 13 },
    { header: `Investment Amount ${unitHeader}`, key: 'invested', width: 17, style: MONEY },
    { header: `Current Market Value ${unitHeader}`, key: 'cmv', width: 17, style: MONEY },
    { header: '% CMV', key: 'pct', width: 10, style: PCT },
    { header: `Unrealised Gain/Loss ${unitHeader}`, key: 'gain', width: 17, style: MONEY },
    { header: 'Absolute Return (%)', key: 'absReturn', width: 13, style: PCT },
    { header: 'Invested Coverage (% of CMV)', key: 'coverage', width: 15, style: PCT },
    { header: 'Status', key: 'status', width: 60 },
  ];
}

/** The status text a figure needs in L ('Investment Amount: PARTIAL COVERAGE'), or null. */
function figureStatus(f: Figure): string | null {
  if (f.value.kind === 'missing') return f.value.status;
  if (f.display.footnoteStatus !== null) return f.display.footnoteStatus;
  if (f.value.coverage !== undefined && f.value.coverage < 1) return STATUS.PARTIAL;
  return null;
}

const present = (f: Figure): boolean => f.shown.kind === 'value';
const shownOf = (f: Figure): number => {
  if (f.shown.kind !== 'value') throw new Error(`workbook: figure ${f.key} is missing`);
  return f.shown.v;
};

export function portfolioOverviewSheet(ctx: BuildContext): SheetSpec {
  const vm = ctx.input.vm;
  const H = SHEETS.holdings;
  const col = (k: string): Fx => fx.col(H, k);
  const yes = (k: string): [Fx, Fx] => [col(k), fx.str('Yes')];
  const all: AllocationRow[] = [...vm.allocation.rows, ...vm.liquidity.rows];
  const T = vm.allocation.rows.findIndex((r) => r.kind === 'total');
  if (T < 0 || vm.allocation.rows.filter((r) => r.kind === 'total').length !== 1) throw new Error('workbook: the allocation needs one Grand Total row');

  const sheet: SheetSpec = {
    name: SHEETS.overview,
    columns: overviewColumns(ctx.unitHeader),
    rows: [],
    rowStyles: [],
    freeze: { rows: 1, cols: 0 },
    filter: true,
    conditional: [{ kind: 'negative-red', columns: ['invested', 'cmv', 'gain', 'absReturn'] }],
  };

  all.forEach((row, r) => {
    let block: string;
    let asset = '';
    let product = '';
    let liquidity = '';
    let key: string;
    const crit: Array<[Fx, Fx]> = [];
    const here = (k: string): Fx => fx.cell(null, k, r, { col: true });
    switch (row.kind) {
      case 'asset':
      case 'product': {
        if (row.asset === null) throw new Error(`workbook: allocation row "${row.label}" has no asset class`);
        block = 'Asset and product';
        asset = ASSET_LABEL[row.asset];
        crit.push([col('assetClass'), here('asset')]);
        if (row.kind === 'product') {
          // The key is looked up by the engine's label; the cell shows the view-model's text (D-039).
          const raw = row.product ?? row.label;
          product = row.label;
          const pk = ctx.productKeys.get(raw);
          if (pk === undefined) throw new Error(`workbook: no product key for "${raw}"`);
          key = pk;
          crit.push([col('productKey'), here('key')]);
        } else key = asset;
        break;
      }
      case 'total':
        block = 'Total';
        asset = 'Grand Total';
        key = 'ALL';
        break;
      case 'liquidity': {
        block = 'Liquidity';
        liquidity = row.label;
        const raw = row.liquidity ?? row.label;
        const lk = ctx.liquidityKeys.get(raw);
        if (lk === undefined) throw new Error(`workbook: no liquidity key for "${raw}"`);
        key = lk;
        crit.push([col('liquidityKey'), here('key')]);
        break;
      }
    }

    const cmvSum = fx.sumifs(col('cmv'), ...crit, yes('included'));
    const invSum = fx.sumifs(col('invested'), ...crit, yes('included'), yes('investedPresent'));
    const cmvWithInv = fx.sumifs(col('cmv'), ...crit, yes('included'), yes('investedPresent'));
    const at = (k: string, rr: number = r, abs = false): Fx => fx.cell(null, k, rr, abs ? { col: true, row: true } : {});
    const totalCmv = vm.allocation.rows[T]!.cmv;
    const need = (f: Figure, deps: Figure[]): void => {
      for (const d of deps) {
        if (!present(d)) throw new Error(`workbook: ${f.key} is present but ${d.key}, which its formula reads, is missing`);
      }
    };
    const formulas: Record<FigureField, () => Fx> = {
      invested: () => invSum,
      cmv: () => cmvSum,
      pct: () => { need(row.pct, [row.cmv, totalCmv]); return fx.mul(fx.div(at('cmv'), at('cmv', T, true)), fx.num(100)); },
      gain: () => { need(row.gain, [row.invested]); return fx.sub(cmvWithInv, at('invested')); },
      absReturn: () => { need(row.absReturn, [row.invested, row.gain]); return fx.mul(fx.div(at('gain'), at('invested')), fx.num(100)); },
      investedCoverage: () => { need(row.investedCoverage, [row.cmv]); return fx.mul(fx.div(cmvWithInv, at('cmv')), fx.num(100)); },
    };

    const cells: CellSpec[] = [strCell(block), asset ? strCell(asset) : null, product ? strCell(product) : null,
      liquidity ? strCell(liquidity) : null, strCell(key)];
    const statuses: string[] = [];
    for (const [field, colKey, label] of FIELD_COLUMN) {
      const f = row[field];
      const st = figureStatus(f);
      if (st !== null) statuses.push(`${label}: ${st}`);
      if (!present(f)) { cells.push(null); continue; }
      cells.push(fxCell(formulas[field](), shownOf(f)));
      ctx.record(f, sheet, colKey, r);
    }
    cells.push(statuses.length ? strCell(statuses.join('; ')) : null);
    sheet.rows.push(cells);
    sheet.rowStyles!.push(row.kind === 'asset' ? ASSET_ROW : row.kind === 'total' ? TOTAL_ROW : undefined);
  });

  // The headline figures are the Grand Total row's.
  const fieldOf: Partial<Record<string, [FigureField, string]>> = {
    invested: ['invested', 'invested'], cmv: ['cmv', 'cmv'], gain: ['gain', 'gain'], absReturn: ['absReturn', 'absReturn'],
  };
  for (const k of vm.kpis) {
    const m = fieldOf[k.id];
    if (!m) continue;
    if (present(k.figure) && present(vm.allocation.rows[T]![m[0]])) ctx.record(k.figure, sheet, m[1], T);
  }
  return sheet;
}

/** W-126 (D48): where the scoped sheet's figures come from (see the head of this file), or null: the sheet is left out. */
export type ScopedOverviewSource =
  | { kind: 'holdings'; client: HoldingsClientVM }
  | { kind: 'lookthrough'; scope: ScopeLookthrough };

/** W-126 (D48): the screen's own view of the scope's figures. `clientIndexes`: the client holdings tables of the scope (W-118b2's
 * scopedParts: the client's own at a client scope, none at an adviser scope). */
export function scopedOverviewSource(input: WorkbookInput, scope: WorkbookScope, clientIndexes: readonly number[]): ScopedOverviewSource | null {
  if (scope.kind === 'client' && clientIndexes.length === 1) {
    const client = input.clientHoldings?.clients[clientIndexes[0]!];
    if (client) return { kind: 'holdings', client };
  }
  const lt = input.lookthrough?.result?.scopes.find((x) => x.basis.key === scope.key);
  return lt ? { kind: 'lookthrough', scope: lt } : null;
}

const SCOPED_COLUMNS: Readonly<Record<ScopedOverviewSource['kind'], readonly string[]>> = {
  holdings: ['block', 'asset', 'product', 'invested', 'cmv', 'pct', 'gain', 'absReturn', 'status'],
  lookthrough: ['block', 'asset', 'cmv', 'pct', 'status'],
};

/** W-126 (D48): the Portfolio Overview of a client or adviser scope, values only, from `source` (scopedOverviewSource). */
export function scopedPortfolioOverviewSheet(ctx: BuildContext, scope: WorkbookScope, source: ScopedOverviewSource): SheetSpec {
  const unit = ctx.input.vm.meta.unit;
  const keys = SCOPED_COLUMNS[source.kind];
  const columns = overviewColumns(ctx.unitHeader).filter((c) => keys.includes(c.key!));
  const rows: CellSpec[][] = [];
  const rowStyles: Array<StyleSpec | undefined> = [];
  const put = (cells: Partial<Record<string, CellSpec>>, style?: StyleSpec): void => {
    rows.push(columns.map((c) => cells[c.key!] ?? null));
    rowStyles.push(style);
  };
  put({ block: strCell(`Scope: ${scope.label}`), status: strCell(SCOPE_NOTE_PICKED) });
  if (scope.kind === 'advisor') put({ status: strCell(ADVISER_SCOPE_NOTE) }); // W-126 fix 1, D51: directly under the scope note
  const label = (k: string): string => FIELD_COLUMN.find(([, ck]) => ck === k)![2];
  const figures = (vals: Partial<Record<string, Value<number>>>, statusText: (k: string, v: Value<number>) => string | null): Partial<Record<string, CellSpec>> => {
    const out: Partial<Record<string, CellSpec>> = {};
    const statuses: string[] = [];
    for (const k of keys) {
      const v = vals[k];
      if (v === undefined) continue;
      if (v.kind === 'value') out[k] = numCell(v.v);
      const st = statusText(k, v);
      if (st !== null) statuses.push(`${label(k)}: ${st}`);
    }
    if (statuses.length > 0) out.status = strCell(statuses.join('; '));
    return out;
  };
  if (source.kind === 'holdings') {
    const money = (v: Value<number>): Value<number> => (v.kind === 'value' ? { ...v, v: fromCrore(v.v, unit) } : v);
    let asset = '';
    source.client.sheet.rows.forEach((r, i) => {
      if (r.level === 'item') return;
      const name = source.client.rows[i]!.name;
      if (r.level === 'asset') asset = name;
      const vals = { invested: money(r.invested), cmv: money(r.cmv), pct: r.allocationPct, gain: money(r.gain), absReturn: r.absReturnPct };
      const cells = figures(vals, (_k, v) => statusOf(v));
      if (r.level === 'grand') {
        put({ block: strCell('Total'), asset: strCell('Grand Total'), ...cells }, TOTAL_ROW);
        // W-144b (the Moderator's decisions D139, D144 and D147 (1) under the owner's delegation of 10 Dec 2026): a client
        // total below zero (the test of views/holdings.ts) says why its shares are not applicable, in its own row. W-153 (the
        // Moderator's decisions D153 (6) and D154, same delegation): a client total of 0 to the paisa takes the zero sentence.
        const ct = source.client.sheet.cmv;
        if (ct.kind === 'value' && ct.v <= 0) put({ status: strCell(ct.v < 0 ? CLIENT_NEGATIVE_TOTAL_NOTE : ZERO_TOTAL_NOTE) });
      } else put({ block: strCell('Asset and product'), asset: strCell(asset), ...(r.level === 'product' ? { product: strCell(name) } : {}), ...cells }, r.level === 'asset' ? ASSET_ROW : undefined);
    });
  } else {
    const total = allocationVM(source.scope, { unit }).total; // only the total: no holding is named (W-126 fix 1, code review F1)
    const byKey: Record<string, Figure> = { cmv: total.cr, pct: total.pct };
    // W-144b (the Moderator's decisions D139, D144 and D147 (1) under the owner's delegation of 10 Dec 2026): the scope's
    // own total below zero (data: the scope's market value) makes its share NOT APPLICABLE, not the look-through's
    // INSUFFICIENT EVIDENCE, and the scope's sentence follows in its own row. A positive total keeps the look-through status.
    // W-153 (the Moderator's decisions D153 (6) and D154, same delegation): a total of 0 to the paisa is treated the same,
    // with the zero sentence.
    const cmv = source.scope.basis.cmv;
    const atOrBelow = cmv.kind === 'value' && cmv.v <= 0;
    put({ block: strCell('Total'), asset: strCell('Grand Total'), ...figures({ cmv: total.cr.shown, pct: total.pct.shown }, (k) => (atOrBelow && k === 'pct' ? STATUS.NOT_APPLICABLE : figureStatus(byKey[k]!))) }, TOTAL_ROW);
    if (atOrBelow) put({ status: strCell(cmv.v === 0 ? ZERO_TOTAL_NOTE : scope.kind === 'client' ? CLIENT_NEGATIVE_TOTAL_NOTE : NEGATIVE_TOTAL_NOTE) });
  }
  const negative = ['invested', 'cmv', 'gain', 'absReturn'].filter((k) => keys.includes(k));
  return {
    name: SHEETS.overview,
    columns,
    rows,
    rowStyles,
    freeze: { rows: 1, cols: 0 },
    filter: true,
    conditional: [{ kind: 'negative-red', columns: negative }],
  };
}
