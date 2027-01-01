// covers: U-23 E-25 E-80 KI-006 KI-007 KI-048 KI-100 KI-121 KI-535 M3
// Section 5's holdings view-model (app/src/views/holdings.ts) on the sample reviews (tests/helpers/sample-review.ts):
// the CZHOLD columns in the review's unit, one table per client by CMV with the analyst's label as title, the display
// of the engine's figures, the double dagger and its note where a holding has no invested value (KI-007), and (CR-0028,
// KI-535) the rows of several holdings by the sleeve rule, else their average marked (w) (CR-0085), the reason in one note, the
// dagger and the share where a figure rests on part of the value, the per-client XIRR caption (KI-121).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { Value } from '../../../app/src/model/value.ts';
import type { Review } from '../../../app/src/model/review.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { buildHoldingsVM, UNITS_SOLD, xirrCaption } from '../../../app/src/views/holdings.ts';
import { applyHoldingReturns } from '../../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { buildOverviewVM } from '../../../app/src/views/overview.ts';
import { sampleReview } from '../../helpers/sample-review.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { dateCell, irrFixtures, standardSheets, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

/** CR-0085: the notes on the averages, with the base file alone and with the client's transactions. */
const W_BASE = "* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.";
const wIrr = (rows: string): string => `* ${rows}: XIRR and BMXIRR are averages weighted by market value, from the XIRR of each holding: its transactions' where the report has them, else the base file's XIRR; a holding whose transactions give none is left out; BMXIRR the same way.`;
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

describe('buildHoldingsVM on syn-standard', () => {
  const review = sampleReview('standard');
  const vm = buildHoldingsVM(review);

  test('the CZHOLD columns, Instrument Name locked, money headers in Crore', () => {
    assert.deepEqual(vm.columns.map((c) => c.label), [
      'Instrument Name', 'Purchase Date', 'Distributor', 'Invested Value (Cr.)', 'Current Market Value (Cr.)',
      'Unrealised Gain/Loss (Cr.)', 'Allocation %', 'XIRR %', 'BMXIRR %', 'Absolute Return %', // CR-0072: the gain is of the units still held (OD-18)
    ]);
    assert.deepEqual(vm.columns.filter((c) => c.locked).map((c) => c.id), ['name']);
    assert.equal(vm.empty, null);
  });

  test('one table per client, highest CMV first; rows asset, product, holding, Grand Total', () => {
    assert.deepEqual(vm.clients.map((c) => c.title), ['Sample Client A', 'Sample Client B']);
    const a = vm.clients[0]!;
    assert.deepEqual(a.rows.map((r) => `${r.level}:${r.name}`), [
      'asset:Equity', 'product:Mutual Funds', 'item:Sample Bluechip Fund - Regular Plan - Growth',
      'item:Sample Flexi Cap Fund - Regular Plan - Growth', 'asset:Debt', 'product:Mutual Funds',
      'item:Sample Corporate Bond Fund - Regular Plan - Growth', 'grand:Grand Total',
    ]);
  });

  test('the displays of the engine figures; date and distributor on holdings only', () => {
    const a = vm.clients[0]!;
    const item = a.rows[2]!;
    assert.equal(item.purchaseDate, '16 Jan 2023');
    assert.equal(item.distributor, 'Centricity');
    assert.deepEqual(Object.fromEntries(Object.entries(item.cells).map(([k, d]) => [k, d.text])), {
      invested: '0.50', cmv: '0.63', gain: '0.13', allocation: '31.68%', xirr: '14.25%', bmXirr: '12.50%', absReturn: '25.00%',
    });
    const grand = a.rows[a.rows.length - 1]!;
    assert.equal(grand.distributor, '');
    /* CR-0085: with no IRR file the average by value: (0.625 x 14.25 + 0.452 x 11.8 + 0.896 x 7.2) / 1.973 */
    assert.deepEqual([grand.cells.cmv.text, grand.cells.gain.text, grand.cells.allocation.text], ['1.97', '0.27', '100.00%']);
    assert.deepEqual([grand.cells.xirr, grand.cells.bmXirr].map((d) => [d.text, d.marker]), [['10.49%', 'average'], ['9.87%', 'average']]);
    assert.ok(vm.clients.every((c) => c.rows.every((r) => r.markers.length === 0)));
    assert.deepEqual(vm.clients.map((c) => c.notes), [
      [W_BASE],
      [W_BASE],
    ]);
    /* a row of one holding is that holding's figure */
    assert.equal(a.rows.find((r) => r.level === 'asset' && r.name === 'Debt')!.cells.xirr.text, a.rows.find((r) => r.name === 'Sample Corporate Bond Fund - Regular Plan - Growth')!.cells.xirr.text);
  });

  test('the XIRR caption per client (KI-121): the base file\'s rows, and the sleeve rule named (CR-0028)', () => {
    assert.ok(vm.clients.every((c) => c.caption === `${xirrCaption('base')} ${UNITS_SOLD}`)); // CR-0072: every holding's figure is the file's own
    assert.match(xirrCaption('base'), /a row of several holdings, the Grand Total included, is their average weighted by market value\.$/);
    for (const k of ['all', 'rows'] as const) assert.match(xirrCaption(k), /a row of several holdings, the Grand Total included, pools their transactions, at 90% cover or more, and is an average weighted by market value below that\.$/);
  });

  test('the analyst\'s client label is the title', () => {
    const a = vm.clients[0]!;
    const labelled: Review = { ...review, labels: { ...review.labels, clients: { ...review.labels.clients, [a.key]: 'Analyst Label' } } };
    assert.equal(buildHoldingsVM(labelled).clients[0]!.title, 'Analyst Label');
  });

  test('the money headers follow the unit (Lakh)', () => {
    assert.equal(buildHoldingsVM(sampleReview('lakh')).columns[3]!.label, 'Invested Value (L)');
  });
});

describe('markers and notes', () => {
  test('a holding without an invested value: the mark, blanks, and one note with the count (KI-007)', () => {
    const a = buildHoldingsVM(sampleReview('blank-invested')).clients[0]!;
    const marked = a.rows.filter((r) => r.markers.includes('no-invested')).map((r) => r.name);
    assert.deepEqual(marked, ['Sample Bluechip Fund - Regular Plan - Growth', 'Sample Corporate Bond Fund - Regular Plan - Growth']);
    const blank = a.rows[2]!.cells;
    assert.doesNotMatch(blank.invested.text, /[0-9]/);
    assert.deepEqual([blank.gain.text, blank.absReturn.text], [blank.invested.text, blank.invested.text]);
    /* N5: the legacy's share of CMV (07_engine.js:1284): Bluechip 0.625 and Corporate Bond 0.896 of 1.973 Cr. = 77.09% */
    assert.deepEqual(a.notes, [
      `* Invested value, gain/loss and absolute return count only the holdings that have an invested value: 2 holdings without one (77.09% of CMV).`,
      W_BASE,
    ]);
  });

  test('no sentence of the view contains an en or em dash (D-029)', () => {
    const vm = buildHoldingsVM(sampleReview('blank-invested'));
    for (const c of vm.clients) for (const s of [c.caption, ...c.notes]) assert.doesNotMatch(s, DASHES, s);
  });
});

describe('CR-0028: syn-standard with the irr-standard transactions file', () => {
  /* irr-standard's flows: client A's Bluechip (0.625 Cr) and Corporate Bond (0.896 Cr) have transactions, its Flexi Cap
     (0.452 Cr) none; client B's Hybrid fund only. irr-aggregate.test.ts works the Bluechip's flows to 7.76%. */
  const w = nodeWiring();
  const run = reviewOf(w, fixtureById('syn-standard'));
  const loaded = w.loadIrrFile!(irrFixtures().find((f) => f.id === 'irr-standard')!.bytes, 'irr.xlsx');
  if (!('irr' in loaded)) throw new Error(loaded.kind);
  const review = applyHoldingReturns(run.review, loaded.irr);
  const returns = returnsForReview(review, loaded.irr);
  const vm = buildHoldingsVM(review, { returns: returns });
  const [a, b] = vm.clients;

  test('a row whose holdings with transactions hold under 90% of its value is the average, marked, with that share as the reason; the rows of one reason together; the BMXIRR\'s own reason apart', () => {
    const eq = a!.rows.find((r) => r.level === 'asset' && r.name === 'Equity')!;
    /* the Bluechip's transactions 7.7633% on 0.625 Cr, the Flexi Cap's base-file 11.80% on 0.452: 9.4575%; 5.8657 and 12.10: 8.4821% */
    assert.deepEqual([eq.cells.xirr.text, eq.cells.bmXirr.text], ['9.46%', '8.48%']);
    assert.deepEqual([eq.cells.xirr.marker, eq.cells.bmXirr.marker, eq.markers.length], ['average', 'average', 0]);
    assert.equal(a!.rows.find((r) => r.level === 'asset' && r.name === 'Debt')!.cells.xirr.text, '9.97%', 'one holding: its own figure');
    assert.ok(a!.rows.find((r) => r.level === 'asset' && r.name === 'Debt')!.markers.includes('irr-file'));
    assert.equal(a!.caption, `${xirrCaption('rows')} ${UNITS_SOLD}`);
    assert.deepEqual(a!.notes, [
      wIrr('Equity, Equity / Mutual Funds, Grand Total'),
      'Not calculated from transactions for Equity, Equity / Mutual Funds: its holdings with transactions hold 58% of its value, under 90%; Grand Total: its holdings with transactions hold 77% of its value, under 90%; Grand Total (BMXIRR): its holdings with benchmark flows hold 31% of its value, under 90%.',
      `* An average counts only what has a figure: Grand Total BMXIRR on 54% of its value.`,
      'Sample Corporate Bond Fund - Regular Plan - Growth: BMXIRR from the IRR file is blank. There are no benchmark flows for this holding\'s instrument.',
      "* From the IRR file's transactions for this client: every holding but Sample Flexi Cap Fund - Regular Plan - Growth; the total rows Debt, Debt / Mutual Funds.",
    ]);
    assert.deepEqual(b!.notes, [wIrr('Grand Total'), 'Not calculated from transactions for Grand Total: its holdings with transactions hold 24% of its value, under 90%.', "* From the IRR file's transactions for this client: Sample Balanced Advantage Fund - Regular Plan - Growth; the total rows Hybrid, Hybrid / Mutual Funds."]);
  });

  test('the client sheet: the average, its mark, its basis and the reason among its notes (the same rows as the screen)', () => {
    const t = sheetTable(sheetByName(readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(review, buildOverviewVM(review)), clientHoldings: vm })), 'Sample Client A'));
    const head = t[0]!;
    const eq = t.find((r) => r[0] === 'Asset class' && r[1] === 'Equity')!;
    assert.ok(Math.abs((eq[head.indexOf('XIRR (%)')] as number) - 9.457461) < 1e-6);
    assert.deepEqual(['Note', 'XIRR Status', 'XIRR Basis'].map((k) => eq[head.indexOf(k)]), ['Average weighted by market value', null, 'Average by market value']);
    const total = t.find((r) => r[0] === 'Grand Total')!;
    assert.deepEqual(['Note', 'XIRR Status', 'BMXIRR Status'].map((k) => total[head.indexOf(k)]), ['Average weighted by market value, on part of its value', null, STATUS.PARTIAL]);
    for (const x of a!.notes) assert.ok(t.some((r) => r[0] === 'Note' && r[1] === x.replace(/^\* /, '')), x);
  });

  test('at 90% or more the figure of the covered part carries its mark, and its note gives the share', () => {
    /* the Flexi Cap cut to 0.05 Cr: the Bluechip holds 0.625 / 0.675 = 92.6% of Equity */
    const hs = review.holdings.map((h) => (h.instrumentName === 'Sample Flexi Cap Fund - Regular Plan - Growth' && h.cmv.kind === 'value' ? { ...h, cmv: { ...h.cmv, v: 0.05 } } : h));
    const c = buildHoldingsVM({ ...review, holdings: hs } as Review, { returns: returns }).clients.find((x) => x.title === 'Sample Client A')!;
    const eq = c.rows.find((r) => r.level === 'asset' && r.name === 'Equity')!;
    assert.equal(eq.cells.xirr.text.replace(/[^0-9.%]/g, ''), '7.76%');
    assert.equal(eq.cells.xirr.marker, 'p');
    assert.ok(eq.markers.includes('part'));
    assert.ok(c.notes.includes(`* XIRR and BMXIRR of the holdings with transactions only: Equity on 92% of its value; Equity / Mutual Funds on 92% of its value; Grand Total XIRR on 96% of its value.`), JSON.stringify(c.notes));
  });
});

describe('the follow-up\'s financial review (27 Nov 2026): S1 to S4', () => {
  const w = nodeWiring();
  const run = reviewOf(w, fixtureById('syn-standard'));
  const review = run.review;

  test('L1 (Gate B of d93da80): the share without an invested value never reads 0.00% for a holding with a value, and is not given when a market value is negative', () => {
    const gap = missing(STATUS.NOT_AVAILABLE, 'not in the file');
    const FLEXI = 'Sample Flexi Cap Fund - Regular Plan - Growth';
    const of = (holdings: unknown) => buildHoldingsVM({ ...review, holdings } as Review).clients.find((c) => c.title === 'Sample Client A')!.notes.find((x) => x.startsWith('* Invested value'))!;
    /* a residual 0.00001 Cr without an invested value, beside Bluechip 0.625 and the bond 0.896: 0.00066% of 1.52101 Cr */
    const tiny = of(review.holdings.map((h) => (h.instrumentName === FLEXI && h.cmv.kind === 'value' ? { ...h, invested: gap, cmv: { ...h.cmv, v: 0.00001 } } : h)));
    assert.equal(tiny, `* Invested value, gain/loss and absolute return count only the holdings that have an invested value: 1 holding without one (under 0.01% of CMV).`);
    /* the same holding at its own 0.452 Cr: 0.452 / 1.973 = 22.91% */
    const usual = of(review.holdings.map((h) => (h.instrumentName === FLEXI ? { ...h, invested: gap } : h)));
    assert.match(usual, /1 holding without one \(22\.91% of CMV\)\.$/);
    /* Bluechip made negative (-0.625): the client's CMV is 0.723 and the holding's 0.452 would read 62.52%, a share of nothing real */
    const neg = of(review.holdings.map((h) => {
      if (h.instrumentName === FLEXI) return { ...h, invested: gap };
      if (h.instrumentName === 'Sample Bluechip Fund - Regular Plan - Growth' && h.cmv.kind === 'value') return { ...h, cmv: { ...h.cmv, v: -h.cmv.v } };
      return h;
    }));
    assert.equal(neg, `* Invested value, gain/loss and absolute return count only the holdings that have an invested value: 1 holding without one (their share of CMV is not given, as a market value is negative).`);
    assert.doesNotMatch(neg, /[0-9]%/);
  });

  test('L1, the boundaries: a share of exactly 0, one just above the "under 0.01%" bar, a client of no value, and the whole (never 99.99%)', () => {
    const gap = missing(STATUS.NOT_AVAILABLE, 'not in the file');
    const FLEXI = 'Sample Flexi Cap Fund - Regular Plan - Growth';
    const note = (holdings: unknown, title = 'Sample Client A') => buildHoldingsVM({ ...review, holdings } as Review).clients.find((c) => c.title === title)!.notes.find((x) => x.startsWith('* Invested value'))!;
    const head = `* Invested value, gain/loss and absolute return count only the holdings that have an invested value: `;
    const flexiAt = (v: number) => review.holdings.map((h) => (h.instrumentName === FLEXI && h.cmv.kind === 'value' ? { ...h, invested: gap, cmv: { ...h.cmv, v } } : h));
    /* a holding of no value: 0 of 1.521 Cr is 0.00%, a true share */
    assert.equal(note(flexiAt(0)), `${head}1 holding without one (0.00% of CMV).`);
    /* 0.0003 of 1.5213 Cr = 0.0197%: above the bar, so the figure */
    assert.equal(note(flexiAt(0.0003)), `${head}1 holding without one (0.02% of CMV).`);
    /* every holding of client A at 0: no value to take a share of */
    const zero = review.holdings.map((h) => (h.clientLabel === 'Sample Client A' && h.cmv.kind === 'value' ? { ...h, invested: gap, cmv: { ...h.cmv, v: 0 } } : h));
    assert.equal(note(zero), `${head}3 holdings without one (their share of CMV is not given, as the CMV is 0).`);
    /* the whole: four holdings, none with an invested value, 0.607 + 0.365 + 0.017 + 0.872 = 1.861 Cr. The table sums
       them in another order than the total, and the ratio of the two sums falls a hair below 100 */
    const A0 = review.holdings.find((h) => h.instrumentName === 'Sample Bluechip Fund - Regular Plan - Growth')!;
    const mk = (id: string, asset: string, v: number) => ({ ...A0, id, instrumentName: `Sample Fund ${id}`, assetClass: asset, invested: gap, cmv: { ...A0.cmv, v } });
    const all = [mk('w1', 'Equity', 0.607), mk('w2', 'Equity', 0.365), mk('w3', 'Debt', 0.017), mk('w4', 'Debt', 0.872)];
    assert.equal(buildHoldingsVM({ ...review, holdings: all } as unknown as Review).clients[0]!.notes.find((x) => x.startsWith('* Invested value')), `${head}4 holdings without one (100.00% of CMV).`);
    /* the same four beside a fifth that has an invested value and no market value: still the whole, 1.861 / 1.861 */
    const withZero = [...all, { ...mk('w5', 'Debt', 0), invested: A0.invested }];
    assert.equal(buildHoldingsVM({ ...review, holdings: withZero } as unknown as Review).clients[0]!.notes.find((x) => x.startsWith('* Invested value')), `${head}4 holdings without one (100.00% of CMV).`);
  });

  test('a market value below zero has no weight in the average; its note gives no share, and says why (V-277, F2 and F5)', () => {
    const holdings = review.holdings.map((h) => (h.instrumentName === 'Sample Flexi Cap Fund - Regular Plan - Growth' && h.cmv.kind === 'value'
      ? { ...h, cmv: { ...h.cmv, v: -h.cmv.v } } : h));
    const a = buildHoldingsVM({ ...review, holdings } as Review).clients.find((c) => c.title === 'Sample Client A')!;
    const eq = a.sheet.rows.find((r) => r.level === 'asset' && r.label === 'Equity')!;
    assert.ok(eq.xirr.kind === 'value' && Math.abs(eq.xirr.v - 14.25) < 1e-9, 'the Bluechip\'s own');
    assert.deepEqual(a.notes, [W_BASE, `* An average counts only what has a figure and a market value above zero: Equity, Equity / Mutual Funds, Grand Total (no share is given, as a market value is negative).`]);
  });

  test('M1, restored for the sleeve rule (CR-0028 round 2, V-217): a holding whose own flows give no rate is never pooled into a figure', () => {
    /* client A: the Bluechip (0.625 Cr) has a purchase and a Closing row (10% a year), the Flexi Cap (0.452 Cr) a
       purchase and no Closing row (no rate of its own), the bond none. Round 1 pooled the Flexi Cap's purchase and showed
       Equity at 100% coverage with a figure; now the Flexi Cap is not covered: 0.625 / 1.077 = 58%, the average with the reason */
    const byName = (n: string) => review.holdings.find((h) => h.instrumentName === n)!.id as string;
    const BLUE = byName('Sample Bluechip Fund - Regular Plan - Growth'), FLEXI = byName('Sample Flexi Cap Fund - Regular Plan - Growth');
    const flows = {
      byHolding: { [BLUE]: ['blue'], [FLEXI]: ['flexi'] },
      fund: { blue: [{ day: 0 as never, amount: -1e7 }, { day: 365 as never, amount: 1.1e7 }], flexi: [{ day: 100 as never, amount: -5e6 }] },
      bench: { blue: [{ day: 0 as never, amount: -1e7 }, { day: 365 as never, amount: 1.08e7 }], flexi: [{ day: 100 as never, amount: -5e6 }] },
    };
    /* as applyHoldingReturns leaves the two: their transactions' figures, none for the Flexi Cap */
    const own = (id: string, x: Value<number>) => (h: Holding): Holding => (h.id === id ? { ...h, returnsAsLoaded: { xirr: h.xirr, bmXirr: h.bmXirr }, xirr: x, bmXirr: x } : h);
    const applied = { ...review, holdings: review.holdings.map(own(BLUE, present(10, 'pct', { sources: [], method: 't' }))).map(own(FLEXI, missing(STATUS.NOT_AVAILABLE, 'no rate'))) } as Review;
    for (const deck of [false, true]) {
      const a = buildHoldingsVM(applied, { returns: { scopes: [], holdingFlows: flows } as never, deck }).clients.find((c) => c.title === 'Sample Client A')!;
      const eq = a.rows.find((r) => r.level === 'asset' && r.name === 'Equity')!;
      assert.deepEqual([eq.cells.xirr.text, eq.cells.xirr.marker], ['10.00%', 'average'], 'the Bluechip\'s alone; the base file\'s figure of the Flexi Cap does not stand in');
      assert.ok(a.notes.some((x) => x.startsWith('Not calculated from transactions for Equity, Equity / Mutual Funds: its holdings with transactions hold 58% of its value, under 90%; the transactions of 1 of its holdings give no rate of return, so they do not count;')), JSON.stringify(a.notes));
      assert.ok(a.notes.some((x) => x.startsWith(`* An average counts only what has a figure: Equity on 58%; Equity / Mutual Funds on 58%; Grand Total on 77% of its value.`)), JSON.stringify(a.notes));
    }
    /* with the Flexi Cap at a residual 0.05 Cr the Bluechip holds 92.6%: the figure is the Bluechip's own 10%, marked */
    const small = review.holdings.map((h) => (h.id === FLEXI && h.cmv.kind === 'value' ? { ...h, cmv: { ...h.cmv, v: 0.05 } } : h));
    const b = buildHoldingsVM({ ...review, holdings: small } as Review, { returns: { scopes: [], holdingFlows: flows } as never }).clients.find((c) => c.title === 'Sample Client A')!;
    const eq = b.rows.find((r) => r.level === 'asset' && r.name === 'Equity')!;
    assert.equal(eq.cells.xirr.text.replace(/[^0-9.%]/g, ''), '10.00%');
    assert.equal(eq.cells.xirr.marker, 'p');
  });
});
