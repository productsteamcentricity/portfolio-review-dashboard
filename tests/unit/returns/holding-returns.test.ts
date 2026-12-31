// covers: KI-100 KI-048 E-25
// W-186, D213: each holding's XIRR and BMXIRR from its own transactions, decided in one place
// Hand-built holdings and flows; every rate is worked by an independent bisection written here (not the app's solver),
// and the two-flow cases also in closed form:
//   SBI Focused shape (W184-1): -66,00,781 on d0, +90,43,070 on d253: (9043070 / 6600781)^(365/253) - 1 = 57.49%;
//     its benchmark -66,00,781 d0, +72,00,000 d253;
//   a switch: the held fund was bought by a switch out of another fund (that fund's flows are not the holding's);
//   a partly sold holding: -10,00,000 d0, -5,00,000 d100, +6,00,000 d200 (part sold), closing +11,50,000 d400;
//   a joined holding whose flows give no rate (all on one day): a dash with its reason, never the base file's figure;
//   a refused join (Direct holding, Regular flows): the base file's figure stays;
//   two clients with one fund: each its own client's flows.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { IrrFileImport, Transaction } from '../../../app/src/model/transactions.ts';
import type { AccountId, ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { applyHoldingReturns, asLoadedReturns, holdingReturnsOf, holdingReturnsSource, NO_BENCH_FLOWS } from '../../../app/src/engine/returns/holding-returns.ts';
import { computeScopeReturns } from '../../../app/src/engine/returns/scope.ts';
import { computeHoldingsSheets } from '../../../app/src/engine/aggregate/holdings-sheet.ts';
import { buildHoldingsVM, UNITS_SOLD, xirrCaption } from '../../../app/src/views/holdings.ts';

const SRC = 'e'.repeat(64) as SourceFileId;
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2024, 1, 15)!;
const cA = 'cl_A' as ClientId, cB = 'cl_B' as ClientId;

/** An independent XIRR: bisection of the NPV over [-0.99, 10] to a width of 1e-13, actual/365, in percent. */
function bisect(flows: Array<[number, number]>): number {
  const npv = (r: number): number => flows.reduce((s, [d, a]) => s + a / Math.pow(1 + r, d / 365), 0);
  let lo = -0.99, hi = 10;
  const flo = npv(lo);
  for (let i = 0; i < 400 && hi - lo > 1e-13; i++) {
    const mid = (lo + hi) / 2;
    if ((npv(mid) < 0) === (flo < 0)) lo = mid; else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

function holding(id: string, client: ClientId, name: string, cmv: number, x: number, bm: number): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: `Sample Client ${String(client).slice(3)}`, clientId: client,
    distributorLabel: null, distributorId: null, accountId: `ac_${id}` as AccountId, productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: 'Sample Mutual Fund', liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: present(cmv * 0.8, 'cr', P),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: present(bm, 'pct', P),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(side: 'fund' | 'bench', client: ClientId, name: string, days: number, amount: number): Transaction {
  row++;
  return {
    side, at: { sourceId: SRC, sheet: side, row }, clientLabel: `Sample Client ${String(client).slice(3)}`, clientId: client, accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: side === 'bench' ? 'Sample Index' : null, distributorLabel: null, distributorId: null, day: D0 + days, dayForm: 'excel-serial',
    amountRupees: amount, price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}

const FOCUSED = 'Sample Focused Fund - Regular Plan - Growth';
const SWITCHED = 'Sample Midcap Fund - Regular Plan - Growth';
const SOURCE = 'Sample Liquid Fund - Regular Plan - Growth';
const PART = 'Sample Value Fund - Regular Plan - Growth';
const SAMEDAY = 'Sample Same Day Fund - Regular Plan - Growth';
const FLEXI_D = 'Sample Flexi Cap Fund - Direct Plan - Growth';
const FLEXI_R = 'Sample Flexi Cap Fund - Regular Plan - Growth';
const UNTOUCHED = 'Sample Gilt Fund - Regular Plan - Growth';

const HOLDINGS = [
  holding('h1', cA, FOCUSED, 0.9043070, 1.33, 2.1), // base figures unlike the flows (the W184-1 shape)
  holding('h2', cA, SWITCHED, 0.125, 9, 8),
  holding('h3', cA, PART, 0.115, 11, 10),
  holding('h4', cA, SAMEDAY, 0.05, 6, 5),
  holding('h5', cA, FLEXI_D, 0.2, 13, 12),
  holding('h6', cA, UNTOUCHED, 0.3, 7.5, 7),
  holding('h7', cB, FOCUSED, 0.12, 4, 3),
];
const FUND = [
  tx('fund', cA, FOCUSED, 0, -6600781), tx('fund', cA, FOCUSED, 253, 9043070),
  // the switch: out of the liquid fund into the midcap fund on d100; the holding is the midcap fund
  tx('fund', cA, SOURCE, 0, -1000000), tx('fund', cA, SOURCE, 100, 1020000),
  tx('fund', cA, SWITCHED, 100, -1020000), tx('fund', cA, SWITCHED, 465, 1250000),
  tx('fund', cA, PART, 0, -1000000), tx('fund', cA, PART, 100, -500000), tx('fund', cA, PART, 200, 600000), tx('fund', cA, PART, 400, 1150000),
  tx('fund', cA, SAMEDAY, 10, -500000), tx('fund', cA, SAMEDAY, 10, 500000),
  tx('fund', cA, FLEXI_R, 0, -1000000), tx('fund', cA, FLEXI_R, 365, 1300000),
  tx('fund', cB, FOCUSED, 0, -1000000), tx('fund', cB, FOCUSED, 730, 1210000),
];
const BENCH = [
  tx('bench', cA, FOCUSED, 0, -6600781), tx('bench', cA, FOCUSED, 253, 7200000),
  tx('bench', cB, FOCUSED, 0, -1000000), tx('bench', cB, FOCUSED, 730, 1102500),
];
const IRR = { sourceId: SRC, fund: FUND, bench: BENCH, hasDistributor: false } as unknown as IrrFileImport;

const v = (x: Value<number>): number | null => (x.kind === 'value' ? x.v : null);
const near = (a: number | null, b: number, tol = 1e-7): void => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} != ${b}`);
const byId = (hs: readonly Holding[], id: string): Holding => hs.find((h) => h.id === id)!;

describe('each holding\'s XIRR and BMXIRR from its own transactions (W-186, D213)', () => {
  const out = holdingReturnsOf(HOLDINGS, IRR);

  test('the SBI Focused shape: 66,00,781 grows to 90,43,070 in 253 days = 57.49%; its benchmark the same way', () => {
    const r = out.get('h1' as HoldingId)!;
    assert.equal(r.source, 'irr-file');
    const closed = (Math.pow(9043070 / 6600781, 365 / 253) - 1) * 100;
    near(v(r.xirr), closed);
    near(v(r.xirr), bisect([[0, -6600781], [253, 9043070]]));
    assert.equal(v(r.xirr)!.toFixed(2), '57.49');
    near(v(r.bmXirr), (Math.pow(7200000 / 6600781, 365 / 253) - 1) * 100);
  });

  test('a switch: the held fund\'s own flows only, never the fund it was switched out of', () => {
    const r = out.get('h2' as HoldingId)!;
    near(v(r.xirr), bisect([[100, -1020000], [465, 1250000]]));
    near(v(r.xirr), (Math.pow(1250000 / 1020000, 365 / 365) - 1) * 100);
    assert.equal(r.bmXirr.kind, 'missing');
    assert.equal(r.bmXirr.kind === 'missing' && r.bmXirr.reason, NO_BENCH_FLOWS);
  });

  test('a partly sold holding: every flow, the sale included', () => {
    near(v(out.get('h3' as HoldingId)!.xirr), bisect([[0, -1000000], [100, -500000], [200, 600000], [400, 1150000]]));
  });

  test('a joined holding whose flows give no rate: a dash with its reason, not the base file\'s 6%', () => {
    const r = out.get('h4' as HoldingId)!;
    assert.equal(r.source, 'irr-file');
    assert.equal(r.xirr.kind, 'missing');
    assert.match(r.xirr.kind === 'missing' ? r.xirr.reason : '', /one day/);
  });

  test('a refused join (a Direct holding, flows of the Regular plan) and a holding without flows keep the base file\'s figures', () => {
    assert.equal(out.has('h5' as HoldingId), false);
    assert.equal(out.has('h6' as HoldingId), false);
  });

  test('two clients with one fund: each client\'s own flows', () => {
    near(v(out.get('h7' as HoldingId)!.xirr), 10); // 1.21 over two years
    near(v(out.get('h7' as HoldingId)!.bmXirr), 5); // 1.1025 over two years
    near(v(out.get('h1' as HoldingId)!.xirr), bisect([[0, -6600781], [253, 9043070]]));
  });

  test('the contributions read the same figure (scope.ts, one rule)', () => {
    const c = computeScopeReturns({ kind: 'family' }, IRR, HOLDINGS).contributions;
    const line = c.rows.find((r) => r.holdingIds.length === 1 && r.holdingIds[0] === 'h3');
    near(v(line!.xirr), v(out.get('h3' as HoldingId)!.xirr)!, 1e-9);
  });
});

describe('applyHoldingReturns: one place, any order of loading (D213 (4))', () => {
  const review = { holdings: HOLDINGS };
  const applied = applyHoldingReturns(review, IRR);

  test('joined holdings carry the IRR file\'s figures and keep the base file\'s as loaded; the others are the same objects', () => {
    const h1 = byId(applied.holdings, 'h1');
    assert.equal(holdingReturnsSource(h1), 'irr-file');
    assert.equal(v(h1.xirr)!.toFixed(2), '57.49');
    assert.equal(v(asLoadedReturns(h1).xirr), 1.33);
    assert.equal(v(asLoadedReturns(h1).bmXirr), 2.1);
    assert.equal(byId(applied.holdings, 'h5'), byId(HOLDINGS, 'h5'));
    assert.equal(byId(applied.holdings, 'h6'), byId(HOLDINGS, 'h6'));
    assert.equal(holdingReturnsSource(byId(applied.holdings, 'h6')), 'base-file');
  });

  test('applied twice: the same review object; removed: the base file\'s figures again; applied again: the same figures', () => {
    assert.equal(applyHoldingReturns(applied, IRR), applied);
    const removed = applyHoldingReturns(applied, null);
    assert.deepEqual(removed.holdings, HOLDINGS);
    assert.equal(applyHoldingReturns(review, null), review);
    assert.deepEqual(applyHoldingReturns(removed, IRR).holdings, applied.holdings);
  });

  test('another IRR file in place of the first: decided from the figures as loaded, never from the first file\'s', () => {
    const other = { ...IRR, fund: FUND.filter((t) => t.instrumentName !== FOCUSED), bench: [] } as IrrFileImport;
    const next = applyHoldingReturns(applied, other);
    assert.deepEqual(byId(next.holdings, 'h1'), byId(HOLDINGS, 'h1'));
    assert.equal(v(byId(next.holdings, 'h3').xirr), v(byId(applied.holdings, 'h3').xirr));
  });

  test('the holdings sheet: the holding\'s row and the CMV-weighted subtotal read the new figure; the caption says so', () => {
    const sheets = computeHoldingsSheets(applied.holdings);
    const a = sheets.find((s) => s.clientId === cA)!;
    const item = a.rows.find((r) => r.level === 'item' && r.label === FOCUSED)!;
    assert.equal(item.holdingSource, 'irr-file');
    assert.equal(v(item.xirr)!.toFixed(2), '57.49');
    const vm = buildHoldingsVM({ ...reviewStub(), holdings: applied.holdings });
    const client = vm.clients.find((c) => c.key === cA)!;
    assert.equal(client.caption, `${xirrCaption('rows')} ${UNITS_SOLD}`);
    const marked = client.rows.filter((r) => r.markers.includes('irr-file')).map((r) => r.name);
    assert.ok(marked.includes(FOCUSED) && !marked.includes(UNTOUCHED), marked.join(', '));
    assert.ok(client.notes.some((n) => n.startsWith(`${SAMEDAY}: XIRR from the IRR file is blank.`)), client.notes.join(' | '));
    const b = vm.clients.find((c) => c.key === cB)!;
    assert.equal(b.caption, `${xirrCaption('all')} ${UNITS_SOLD}`); // CR-0028: its one holding is from the IRR file, and no row is an average
  });
});

function reviewStub(): Parameters<typeof buildHoldingsVM>[0] {
  return { labels: { clients: {} }, displayUnit: 'crore', holdings: [] } as unknown as Parameters<typeof buildHoldingsVM>[0];
}
