// covers: E-25 E-80 KI-535
// CR-0086 (the owner, 31 Dec 2026: "compute xirrs for each instrument, entity, category, asset class seperately and if not then use the base
// file and do a weighted average using sumproduct"): the table "XIRR by category" of a client, worked by hand. An invented book in Crore,
// every year 365 days, the closing at the end of year 2:
//   Equity / Large Cap: A bought 2.00 at year 0, now 2.42; B bought 1.00 at year 1, now 1.20 (their benchmarks close at 3.30 together);
//   Equity / Mid Cap:   C bought 1.00 at year 0, now 1.44; Equity with no category: E and F, 1.00 each; Debt / Gilt: D, 5.00.
// With the cash flow report A, B and C have transactions:
//   Large Cap: 2 y^2 + y = 3.62: y = (-1 + sqrt(29.96)) / 4, 11.84% a year; its benchmark 2 y^2 + y = 3.30: y = (-1 + sqrt(27.4)) / 4, 5.86%;
//   Mid Cap: y^2 = 1.44, 20.00%; a category without transactions is the average of the base file's figures by market value.
// Without it: Large Cap (2.42 x 11 + 1.20 x 21) / 3.62 = 14.31%, benchmark (2.42 x 8 + 1.20 x 14) / 3.62 = 9.99%; no category (5 + 9) / 2 = 7.00%,
// its benchmark F's 6.00% alone, on half of the value.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { Review } from '../../../app/src/model/review.ts';
import type { ReviewReturns } from '../../../app/src/engine/returns/review-returns.ts';
import type { HoldingFlowIndex } from '../../../app/src/engine/returns/sleeve-xirr.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { buildHoldingsVM, CATEGORY_TITLE } from '../../../app/src/views/holdings.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';

const P = { sources: [], method: 'test' }, none = missing(STATUS.NOT_AVAILABLE, 'n'), CR = 1e7;
const holding = (id: string, category: string | null, cmv: number, x: number, bm: number | null, asset: 'Equity' | 'Debt' = 'Equity'): Holding => ({
  id: id as HoldingId, sourceId: 's', rows: [], instrumentName: `Sample Fund ${id}`, instrument: null, clientLabel: 'Sample Client', clientId: 'cl', distributorLabel: null, distributorId: null,
  accountId: 'ac', productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: category, assetLabel: asset, assetClass: asset, amcLabel: null, liquidity: null, folios: [], folioIds: [],
  purchaseDate: none, units: none, invested: present(cmv, 'cr', P), cmv: present(cmv, 'cr', P), fileGain: none, xirr: present(x, 'pct', P), bmXirr: bm === null ? none : present(bm, 'pct', P),
  holdingDays: none, mergeGaps: [], inclusion: { status: 'included' },
} as unknown as Holding);
const BOOK = [
  holding('A', 'Large Cap', 2.42, 11, 8), holding('B', 'Large Cap', 1.2, 21, 14), holding('C', 'Mid Cap', 1.44, 19, 12),
  holding('D', 'Gilt', 5, 7, 6.5, 'Debt'), holding('E', null, 1, 5, null), holding('F', ' ', 1, 9, 6),
];
const fl = (...xs: Array<[number, number]>) => xs.map(([y, cr]) => ({ day: y * 365, amount: cr * CR }));
const FLOWS = {
  byHolding: { A: ['a'], B: ['b'], C: ['c'] },
  fund: { a: fl([0, -2], [2, 2.42]), b: fl([1, -1], [2, 1.2]), c: fl([0, -1], [2, 1.44]) },
  bench: { a: fl([0, -2], [2, 2.2]), b: fl([1, -1], [2, 1.1]), c: fl([0, -1], [2, 1.21]) },
} as unknown as HoldingFlowIndex;
/** With the report the review already has C's own figures from its transactions (engine/returns/holding-returns.ts): one holding's line shows them. */
const reviewOf = (flows: boolean): Review => ({ holdings: flows ? BOOK.map((h) => ((h.id as string) === 'C' ? { ...h, xirr: present(20, 'pct', P), bmXirr: present(10, 'pct', P) } : h)) : BOOK, displayUnit: 'crore', labels: { clients: {} } } as unknown as Review);
const vmOf = (flows: boolean) => buildHoldingsVM(reviewOf(flows), flows ? { returns: { holdingFlows: FLOWS } as unknown as ReviewReturns } : {}).clients[0]!;
const ORDER = [['Equity', 'Large Cap', '3.62'], ['Equity', 'Category not given', '2.00'], ['Equity', 'Mid Cap', '1.44'], ['Debt', 'Gilt', '5.00']];
const lines = (c: ReturnType<typeof vmOf>): string[][] => c.byCategory.rows.map((r) => [r.asset, r.category, ...(['cmv', 'xirr', 'bmXirr'] as const).map((k) => `${r.cells[k].text}${r.cells[k].marker === 'average' ? '*' : ''}`)]);

describe('CR-0086: XIRR by category', () => {
  test('without a cash flow report: the average by market value, marked and explained; one holding, its own figure', () => {
    const c = vmOf(false);
    assert.deepEqual(lines(c), ORDER.map((r, i) => [...r, ['14.31%*', '7.00%*', '19.00%', '7.00%'][i]!, ['9.99%*', '6.00%*', '12.00%', '6.50%'][i]!]));
    assert.deepEqual(c.byCategory.notes, [
      "* Categories of several holdings: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.",
      '* An average counts only what has a figure: Equity / Category not given BMXIRR on 50% of its value.',
    ]);
    assert.ok(!c.rows.some((r) => r.name === 'Large Cap'), 'the holdings table keeps its rows');
  });

  test('with one: the pooled transactions of the category; a category without transactions keeps the average, by name', () => {
    const c = vmOf(true), row = (k: string) => c.sheet.categories.find((x) => x.row.label === k)!.row;
    const near = (x: { kind: string; v?: number }, want: number): void => assert.ok(x.kind === 'value' && Math.abs(x.v! - want) < 1e-6, `${JSON.stringify(x)} ${want}`);
    near(row('Large Cap').xirr, ((-1 + Math.sqrt(29.96)) / 4 - 1) * 100);
    near(row('Large Cap').bmXirr, ((-1 + Math.sqrt(27.4)) / 4 - 1) * 100);
    near(row('Mid Cap').xirr, 20);
    near(row('Mid Cap').bmXirr, 10);
    near(row('Category not given').xirr, 7);
    assert.deepEqual(c.byCategory.rows.map((r) => [r.asset, r.category, r.cells.cmv.text]), ORDER);
    assert.deepEqual(c.byCategory.rows.map((r) => r.cells.xirr.marker), [null, 'average', null, null]);
  });

  test('the categories hold every holding once', () => {
    const c = vmOf(false).sheet;
    assert.deepEqual(c.categories.flatMap((x) => x.row.holdingIds as string[]).sort(), BOOK.map((h) => h.id as string).sort());
  });

  test('the screen: the table under the client\'s, one mark after the figure', async () => {
    const m = await loadTsx('app/src/ui/sections/s5-holdings.tsx');
    const { text } = render((m['ByCategory'] as (p: unknown) => unknown)({ c: vmOf(false) }), m['options'] as Record<string, unknown>);
    assert.ok(text.startsWith(`${CATEGORY_TITLE} Asset class Category Market Value (Cr.) XIRR % BMXIRR % Equity Large Cap 3.62 14.31%* 9.99%* Equity Category not given 2.00`), text);
  });
});
