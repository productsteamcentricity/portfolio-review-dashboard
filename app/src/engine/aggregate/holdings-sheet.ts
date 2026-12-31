// The per-client holding sheets (parity row E-25; roadmap M3, NB-M3b; test build 1). A port of the live page's
// PER-CLIENT HOLDING SHEETS (07_engine.js:1815-1880) on the new build's figures:
//   - one sheet per client, highest CMV first (ties keep their first appearance); holdings without a client together;
//   - rows: each asset class in ASSET_ORDER, then its products by CMV, highest first, then the holdings, then the client's Grand
//     Total. CR-0072: the holdings of one fund (one scheme at two distributors, say) stand next to each other: the funds by their
//     whole CMV, then a fund's holdings by CMV; a fund of one holding stands where it did;
//   - invested value, gain and absolute return follow the totals' rules (totals.ts groupFigures: KI-007, OD-18), the
//     allocation is a row's CMV over the client's CMV;
//   - CR-0028 (the owner's rulings of 22 Dec 2026; KI-535): an asset or product row's XIRR and BMXIRR are the sleeve rule's
//     (engine/returns/sleeve-xirr.ts): the XIRR of the pooled IRR-file flows of its holdings that have transactions,
//     shown when they hold at least 90% of its market value (the share as its coverage below 100%, for its note);
//     a row of one holding is that holding's figure;
//   - CR-0036 (the owner's brief of 26 Dec 2026, section 6.1 item 8): the Grand Total is a row of several holdings like any
//     other, so the same rule gives it: the pooled transactions of the client's holdings on the sheet, 90% cover.
//     What the client redeemed is in the Fund IRR figures, not here;
//   - CR-0085 (the owner, 31 Dec 2026): where the transactions give one of these rows no figure (no IRR file, or cover under 90%), it
//     is the XIRR of its holdings averaged by market value (sleeve-xirr.ts totalXirr), flagged `xirrAverage`, `bmXirrAverage`;
//   - a holding's row is the holding's own XIRR and BMXIRR as the review carries them (W-186, D213: the IRR file's for a
//     holding joined to its transactions, else the base file's; engine/returns/holding-returns.ts);
//   - CR-0056: a holding whose base-file rows state different XIRRs, with no transactions to pool, is listed row by row,
//     each row with the file's own figures; the rows add up to the holding, which is still one holding in every count;
//   - the `flows` option is the accepted IRR file's holding flow index (ReviewReturns.holdingFlows); without it no row of
//     several holdings has transactions to pool.
//   - CR-0086 (the owner, 31 Dec 2026): `categories`, a line for each category of the base file under its asset class (the classes as the
//     base file has them), by value within the class, by the same rule (totalXirr); a small table of its own, no row of the sheet.
// Only included holdings enter a sheet (OD-8). Money in Crore, unrounded. Pure.

import type { Holding } from '../../model/holding.ts';
import type { ClientId, HoldingId } from '../../model/ids.ts';
import type { AssetKey } from '../../model/review.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import { ASSET_LABEL, ASSET_ORDER } from '../../model/review.ts';
import { fundLineKey } from '../match/fund-key.ts';
import { present } from '../value.ts';
import { groupFigures, isIncluded, pctOf, sourcesOf } from './totals.ts';
import { assetKeyOf } from './allocation.ts';
import { moneyTotal } from './sum.ts';
import { holdingReturnsSource, printedLinesOf } from '../returns/holding-returns.ts';
import { totalXirr, type HoldingFlowIndex } from '../returns/sleeve-xirr.ts';
import type { HoldingReturnsSource } from '../returns/holding-returns.ts';

export type HoldingsRowLevel = 'asset' | 'product' | 'item' | 'grand';

export type HoldingsSheetRow = {
  level: HoldingsRowLevel;
  label: string;
  holdingIds: HoldingId[];
  cmv: Value<number>;
  invested: Value<number>;
  gain: Value<number>;
  absReturnPct: Value<number>;
  /** The row's CMV over the client's CMV, percent. */
  allocationPct: Value<number>;
  xirr: Value<number>;
  bmXirr: Value<number>;
  /** The CMV share the row's figure rests on, percent, when below 100%: its holdings with transactions; of an average, what has a figure. */
  xirrCoveragePct?: Value<number>;
  bmXirrCoveragePct?: Value<number>;
  /** CR-0085: The side is an average by market value, which a page marks and explains; why it is not the transactions' figure, where there is a reason. */
  xirrAverage?: true;
  bmXirrAverage?: true;
  xirrAverageWhy?: string;
  bmXirrAverageWhy?: string;
  /** 'irr': a row of several holdings, by the sleeve rule; 'holding': a holding's own figure (its row, or a row of one). */
  xirrSource: 'holding' | 'irr';
  /** Item rows: where the holding's XIRR and BMXIRR come from (W-186, D213: engine/returns/holding-returns.ts). */
  holdingSource?: HoldingReturnsSource;
  withoutInvested: number;
  /** Item rows only. */
  distributor?: string | null;
  purchaseDate?: Value<DayNumber>;
  /** CR-0072, item rows: the fund the holding is of, whatever its folio, distributor, plan or option. */
  fund?: string;
  /** CR-0056: this row is the n-th of the base-file rows of one holding whose rows state different XIRRs. */
  part?: { n: number; of: number };
};

export type ClientHoldingsSheet = {
  clientId: ClientId | null;
  clientLabel: string | null;
  cmv: Value<number>;
  rows: HoldingsSheetRow[];
  /** CR-0086: the client's categories, by asset class, then by value: `row.label` the category. */
  categories: CategoryLine[];
};
export type CategoryLine = { assetLabel: string; row: HoldingsSheetRow };
export const NO_CATEGORY = 'Category not given';

const COVERAGE = "engine: CMV of the row's holdings with transactions, as a percent of its CMV";
const AVERAGE_COVERAGE = "engine: CMV of what has a figure on the row, as a percent of its CMV without signs";

function cmvOf(h: Holding): number {
  return h.cmv.kind === 'value' ? h.cmv.v : Number.NEGATIVE_INFINITY;
}

/** Highest CMV first; equal values keep their order. */
function byCmv<T>(items: T[], cmv: (t: T) => number): T[] {
  return items.sort((a, b) => { const x = cmv(a), y = cmv(b); return x === y ? 0 : x > y ? -1 : 1; });
}

function groupBy<K>(members: readonly Holding[], keyOf: (h: Holding) => K): Map<K, Holding[]> {
  const out = new Map<K, Holding[]>();
  for (const h of members) {
    const k = keyOf(h);
    const g = out.get(k);
    if (g) g.push(h);
    else out.set(k, [h]);
  }
  return out;
}

function sumCmv(members: readonly Holding[]): number {
  let s = 0;
  const parts: number[] = [];
  for (const h of members) if (h.cmv.kind === 'value') { s += h.cmv.v; parts.push(h.cmv.v); }
  return moneyTotal(s, parts); // W-153: zero to the paisa is zero
}

export function computeHoldingsSheets(holdings: readonly Holding[], opts: { flows?: HoldingFlowIndex | null; deck?: boolean } = {}): ClientHoldingsSheet[] {
  const included = holdings.filter(isIncluded);
  const byClient = groupBy(included, (h) => h.clientId);
  const clients = byCmv([...byClient.entries()], ([, ms]) => sumCmv(ms));
  return clients.map(([clientId, members]): ClientHoldingsSheet => {
    const label = members[0]?.clientLabel ?? null;
    const what = label ?? 'this client';
    const total = groupFigures(members, what);
    const rows: HoldingsSheetRow[] = [];

    const subtotal = (level: 'asset' | 'product' | 'grand', rowLabel: string, ms: readonly Holding[]): HoldingsSheetRow => {
      const f = groupFigures(ms, rowLabel);
      const base = {
        level, label: rowLabel, holdingIds: ms.map((h) => h.id), cmv: f.cmv, invested: f.invested, gain: f.gain, absReturnPct: f.absReturnPct,
        allocationPct: pctOf(f.cmv, total.cmv), withoutInvested: f.withoutInvested,
      };
      /* CR-0028: the sleeve rule, whether or not an IRR file is loaded; CR-0085: the average where it gives none */
      const r = totalXirr(ms, opts.flows ?? null, { deck: opts.deck === true });
      if (r.one) return { ...base, xirr: r.fund, bmXirr: r.bench, xirrSource: 'holding', holdingSource: holdingReturnsSource(ms[0]!) };
      const shareOf = (c: number | null, average: boolean) => (c !== null && c < 1 ? present(c * 100, 'pct', { sources: sourcesOf(ms), method: average ? AVERAGE_COVERAGE : COVERAGE }) : undefined);
      /* round 2: each side its own share (a holding whose own benchmark flows give no rate is off the benchmark side only) */
      const xs = r.fund.kind === 'value' ? shareOf(r.coverage, r.fundAverage) : undefined;
      const bs = r.bench.kind === 'value' ? shareOf(r.benchCoverage, r.benchAverage) : undefined;
      return { ...base, xirr: r.fund, bmXirr: r.bench, ...(xs ? { xirrCoveragePct: xs } : {}), ...(bs ? { bmXirrCoveragePct: bs } : {}),
        ...(r.fundAverage ? { xirrAverage: true as const, ...(r.fundWhy !== null ? { xirrAverageWhy: r.fundWhy } : {}) } : {}),
        ...(r.benchAverage ? { bmXirrAverage: true as const, ...(r.benchWhy !== null ? { bmXirrAverageWhy: r.benchWhy } : {}) } : {}),
        /* one holding on several rows of the file, with an XIRR of its own beside an averaged BMXIRR */
        ...(ms.length === 1 && !r.fundAverage ? { xirrSource: 'holding' as const, holdingSource: holdingReturnsSource(ms[0]!) } : { xirrSource: 'irr' as const }) };
    };

    const byAsset = groupBy(members, assetKeyOf);
    const categories: CategoryLine[] = [];
    for (const asset of ASSET_ORDER) {
      const ams = byAsset.get(asset as AssetKey);
      if (!ams) continue;
      rows.push(subtotal('asset', ASSET_LABEL[asset], ams));
      for (const [category, cms] of byCmv([...groupBy(ams, (h) => (h.categoryLabel ?? '').trim()).entries()], ([, ms]) => sumCmv(ms))) {
        categories.push({ assetLabel: ASSET_LABEL[asset], row: subtotal('product', category === '' ? NO_CATEGORY : category, cms) });
      }
      const prods = byCmv([...groupBy(ams, (h) => h.product).entries()], ([, ms]) => sumCmv(ms));
      for (const [product, pms] of prods) {
        rows.push(subtotal('product', product, pms));
        const funds = byCmv([...groupBy(pms, fundLineKey).values()], (ms) => ms.reduce((s, h) => s + cmvOf(h), 0));
        for (const h of funds.flatMap((ms) => byCmv(ms, cmvOf))) {
          const lines = printedLinesOf(h);
          lines.forEach((l, i) => {
            const f = groupFigures([lines.length > 1 ? { ...h, cmv: l.cmv, invested: l.invested } : h], h.instrumentName);
            rows.push({
              level: 'item', label: h.instrumentName, holdingIds: [h.id], cmv: f.cmv, invested: f.invested, gain: f.gain, absReturnPct: f.absReturnPct,
              allocationPct: pctOf(f.cmv, total.cmv), xirr: l.xirr, bmXirr: l.bmXirr, xirrSource: 'holding', holdingSource: holdingReturnsSource(h), withoutInvested: f.withoutInvested,
              distributor: h.distributorLabel, purchaseDate: l.purchaseDate, fund: fundLineKey(h), ...(lines.length > 1 ? { part: { n: i + 1, of: lines.length } } : {}),
            });
          });
        }
      }
    }
    rows.push(subtotal('grand', 'Grand Total', members));

    return { clientId, clientLabel: label, cmv: total.cmv, rows, categories };
  });
}
