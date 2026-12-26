// covers: E-25 KI-006 KI-007 KI-048 KI-100 KI-535 OD-8 M3
// The per-client holding sheets (app/src/engine/aggregate/holdings-sheet.ts) on a synthetic base file: the order,
// excluded holdings left out (OD-8), and (CR-0028, KI-535) every asset and product row of several holdings by the sleeve rule: the pooled
// transactions of its holdings that have them, shown at 90% of its value or more with the share, else blank with the
// reason (a blank is never 0, KI-006, KI-100); a row of one holding is that holding's figure. The Grand Total
// follows the same rule over the client's holdings (CR-0036, the owner's brief of 26 Dec 2026, in place of his 23 Dec ruling).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { computeHoldingsSheets } from '../../../app/src/engine/aggregate/holdings-sheet.ts';
import type { HoldingFlowIndex } from '../../../app/src/engine/returns/sleeve-xirr.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { displayPct } from '../../../app/src/views/format.ts';
import { valueCells } from '../../../app/src/exports/xlsx/spec.ts';

const xlsx = loadSheetJS();
function holdings(rows: unknown[][]) {
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(rows), 'Base File');
  const l = loadBaseFile(new Uint8Array(xlsx.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer), 'b.xlsx', xlsx, { now: () => '2026-11-26T00:00:00.000Z' });
  assert.ok(isLoaded(l));
  return l.base.holdings;
}
const HEAD = ['Client Name', 'Instrument Name', 'Asset Name', 'Product Name', 'Invested Value (Cr.)', 'Current Market Value (Cr.)', 'XIRR (%)', 'BMXIRR (%)'];
const H = holdings([
  HEAD,
  ['Sample Client A', 'Fund A1', 'Equity', 'Mutual Funds', 1, 2, 10, 8],
  ['Sample Client A', 'Fund A2', 'Equity', 'Mutual Funds', 2, 3, null, 9],
  ['Sample Client A', 'Bond A3', 'Debt', 'Mutual Funds', 4, 4, 7, 6],
  ['Sample Client A', 'Stock A4', 'Equity', 'Shares', 0.5, 1, 20, 15],
  ['Sample Client B', 'Fund B1', 'Equity', 'Mutual Funds', null, 20, 12, 11],
  ['Sample Client B', 'No Value B2', 'Equity', 'Mutual Funds', 1, null, 5, 5],
]);
const v = (x: { kind: string; v?: number }): number | null => (x.kind === 'value' ? x.v! : null);

describe('computeHoldingsSheets', () => {
  const sheets = computeHoldingsSheets(H);

  test('clients by CMV; assets in the one order; products, then holdings by CMV; a Grand Total', () => {
    assert.deepEqual(sheets.map((s) => s.clientLabel), ['Sample Client B', 'Sample Client A']);
    const a = sheets[1]!;
    assert.deepEqual(a.rows.map((r) => `${r.level}:${r.label}`), [
      'asset:Equity', 'product:Mutual Funds', 'item:Fund A2', 'item:Fund A1', 'product:Shares', 'item:Stock A4',
      'asset:Debt', 'product:Mutual Funds', 'item:Bond A3', 'grand:Grand Total',
    ]);
  });

  test('an excluded holding (no market value) is left out (OD-8)', () => {
    assert.deepEqual(sheets[0]!.rows.filter((r) => r.level === 'item').map((r) => r.label), ['Fund B1']);
  });

  test('invested and gain only over holdings that have an invested value (KI-007); allocation over the client CMV', () => {
    const b = sheets[0]!.rows.find((r) => r.level === 'grand')!;
    assert.equal(b.invested.kind, 'missing');
    const a = sheets[1]!.rows.find((r) => r.level === 'grand')!;
    assert.equal(v(a.invested), 7.5);
    assert.equal(v(a.gain), 10 - 7.5);
    assert.equal(v(sheets[1]!.rows.find((r) => r.label === 'Bond A3')!.allocationPct), 40);
  });

});

/* CR-0028: a hand-built flow index over the holdings above. Fund A1 and Stock A4 have transactions (each -100 on day 0
   and its closing value a year later: A1 110, A4 120); Fund A2 has none. Pooled: -200, +230 a year later: 15% exactly. */
const id = (label: string) => H.find((h) => h.instrumentName === label)!.id as string;
const FLOWS: HoldingFlowIndex = {
  byHolding: { [id('Fund A1')]: ['a1'], [id('Stock A4')]: ['a4'], [id('Bond A3')]: ['a3'] },
  fund: {
    a1: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 110 }],
    a4: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 120 }],
    a3: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 107 }],
  },
  bench: { a1: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 108 }] },
};

describe('CR-0028: the sleeve rule on the sheets', () => {
  test('without transactions a row of several holdings is blank with the reason; a row of one holding is that holding', () => {
    const a = computeHoldingsSheets(H)[1]!;
    const eq = a.rows.find((r) => r.level === 'asset' && r.label === 'Equity')!;
    assert.ok(eq.xirr.kind === 'missing' && eq.xirr.status === STATUS.NOT_AVAILABLE && /no IRR file is loaded/.test(eq.xirr.reason));
    assert.equal(eq.xirrSource, 'irr');
    const shares = a.rows.find((r) => r.level === 'product' && r.label === 'Shares')!;
    assert.equal(shares.xirrSource, 'holding');
    assert.equal(v(shares.xirr), 20);
    /* CR-0036 (item 8): the Grand Total too, never the average by market value, (2 x 10 + 4 x 7 + 1 x 20) / 7 = 9.71 */
    const grand = a.rows.find((r) => r.level === 'grand')!;
    assert.equal(grand.xirrSource, 'irr');
    assert.ok(grand.xirr.kind === 'missing' && /no IRR file is loaded/.test(grand.xirr.reason) && grand.bmXirr.kind === 'missing');
  });

  test('CR-0036: the Grand Total pools the client\'s holdings by the same rule: 7 of 10 Cr have transactions, none; all of them, one XIRR', () => {
    const grand = (hs: typeof H) => computeHoldingsSheets(hs, { flows: FLOWS }).at(-1)!.rows.find((r) => r.level === 'grand')!;
    const part = grand(H);
    assert.ok(part.xirr.kind === 'missing' && /hold 70% of its value, under 90%/.test(part.xirr.reason), JSON.stringify(part.xirr));
    /* A1, A4 and A3: -300 on day 0, 110 + 120 + 107 = 337 a year later: 337 / 300 - 1 = 12.3333% (their average by value is 9.71%) */
    const all = grand(H.filter((h) => ['Fund A1', 'Stock A4', 'Bond A3'].includes(h.instrumentName)));
    assert.ok(Math.abs(v(all.xirr)! - 37 / 3) < 1e-9, JSON.stringify(all.xirr));
    assert.equal(all.xirrSource, 'irr');
    assert.equal(all.xirrCoveragePct, undefined);
  });

  test('Equity: A1 and A4 hold 3 of 6 Cr: under 90%, blank; Equity / Mutual Funds: A1 holds 2 of 5: blank', () => {
    const a = computeHoldingsSheets(H, { flows: FLOWS })[1]!;
    const eq = a.rows.find((r) => r.level === 'asset' && r.label === 'Equity')!;
    assert.ok(eq.xirr.kind === 'missing' && /hold 50% of its value, under 90%/.test(eq.xirr.reason));
  });

  test('a sleeve at 100%: the pooled XIRR (-200, +230 a year later: 15%), not the base-file figures 10% (2 Cr) and 20% (1 Cr) averaged by value (13.33%)', () => {
    const two = H.filter((h) => h.instrumentName === 'Fund A1' || h.instrumentName === 'Stock A4').map((h) => ({ ...h, product: 'Mutual Funds' }));
    const s = computeHoldingsSheets(two, { flows: FLOWS })[0]!;
    const eq = s.rows.find((r) => r.level === 'asset')!;
    assert.ok(Math.abs(v(eq.xirr)! - 15) < 1e-9);
    assert.equal(eq.xirrCoveragePct, undefined);
    /* round 2 (V-217): the benchmark side has its own share: only A1 (2 of 3 Cr) has benchmark flows, so 66%, blank */
    assert.ok(eq.bmXirr.kind === 'missing' && eq.bmXirr.reason === 'its holdings with benchmark flows hold 66% of its value, under 90%', JSON.stringify(eq.bmXirr));
  });

  test('a sleeve at 92%: the figure of the covered part carries the share, the cell its partial marker, the sheet its dagger', () => {
    const three = H.filter((h) => ['Fund A1', 'Stock A4', 'Fund A2'].includes(h.instrumentName)).map((h) => ({ ...h, product: 'Mutual Funds',
      cmv: { ...h.cmv, v: h.instrumentName === 'Fund A2' ? 0.5 : h.instrumentName === 'Fund A1' ? 3 : 2.75 } as typeof h.cmv }));
    const s = computeHoldingsSheets(three, { flows: FLOWS })[0]!;
    const eq = s.rows.find((r) => r.level === 'asset')!;
    assert.ok(Math.abs(v(eq.xirr)! - 15) < 1e-9);
    assert.ok(Math.abs(v(eq.xirrCoveragePct!)! - 5.75 / 6.25 * 100) < 1e-9);
    assert.ok(eq.xirr.kind === 'value' && Math.abs(eq.xirr.coverage! - 0.92) < 1e-12);
    assert.equal(displayPct(eq.xirr).footnoteStatus, STATUS.PARTIAL);
    const [, status] = valueCells(eq.xirr);
    assert.deepEqual(status, { kind: 'str', v: STATUS.PARTIAL });
    assert.notEqual(s.partial, null);
  });

  test('a market value below zero gives no share and so no figure (NOT COMPARABLE)', () => {
    const neg = H.filter((h) => h.instrumentName === 'Fund A1' || h.instrumentName === 'Stock A4').map((h, i) => ({ ...h, product: 'Mutual Funds',
      cmv: { ...h.cmv, v: i === 0 ? 2 : -1 } as typeof h.cmv }));
    const eq = computeHoldingsSheets(neg, { flows: FLOWS })[0]!.rows.find((r) => r.level === 'asset')!;
    assert.ok(eq.xirr.kind === 'missing' && eq.xirr.status === STATUS.NOT_COMPARABLE);
  });
});
