// covers: E-45 KI-535
// CR-0028 round 7 (W-246; D277, on the owner's 90% cover rule): the two SWOT sentences that rank the asset sleeves by XIRR,
// S6 (the standout performer) and O9 (the sleeve that caps upside), are stated only when the sleeves with the figures they
// compare hold at least 90% of the scope's market value, by value, exactly 90% included; below that neither is printed.
// Both dashboards on the same base files with no transactions file, where a sleeve of several holdings has no figure and a
// sleeve of one holding has that holding's: the new dashboard (observations/swot.ts through swotBookOf) and the current one
// (index.html's computeReview through tools/engine-host.js). S6 needs an XIRR and a BMXIRR of a sleeve, O9 its XIRR.
// The shares, worked by hand: 0.1 + 0.2 Cr of Equity with no figure beside 1.8 Cr of Debt and 0.9 Cr of Hybrid is 2.7 / 3.0,
// exactly 90% (in floating point 0.1 + 0.2 is above 0.3, the trap the whole-paisa test avoids).

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLegacyHost, type LegacyHost } from '../fixtures/make-books.ts';
import { toWorkbook } from '../fixtures/make-irr-files.ts';
import { swotBookOf } from '../../app/src/views/swot-vm.ts';
import { sleevesRankable, swotOf } from '../../app/src/observations/swot.ts';
import { syntheticCases } from '../side-by-side/run.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Lines = { s6: string[]; o9: string[] };
/** asset, market value (Crore), XIRR %, BMXIRR % */
type Row = [string, number, number | null, number | null];
let host: LegacyHost;
let sample: Uint8Array;
before(() => { host = loadLegacyHost(); sample = syntheticCases('sample-swot-cover').find((c) => c.id === 'sample-base-only')!.input.baseBytes; });

const S6 = /standout performer/, O9 = /anchors stability/;
function both(bytes: Uint8Array): { live: Lines; next: Lines } {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const aoa = host.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]!]!, { header: 1, raw: true });
  const sw = (host.E as Any).computeReview((host.E as Any).parseBaseRows(aoa), host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }).observations.swot;
  const review = reviewOf(nodeWiring(), { id: 'swot-cover', bytes } as never).review;
  const n = swotOf(swotBookOf({ review, lookthrough: { result: null, error: null }, scopeKey: 'family', performance: null, irrReturns: null }, null)!);
  return {
    live: { s6: sw.strengths.filter((x: string) => S6.test(x)), o9: sw.opportunities.filter((x: string) => O9.test(x)) },
    next: { s6: n.strengths.filter((x) => x.id === 'S6').map((x) => x.rb), o9: n.opportunities.filter((x) => x.id === 'O9').map((x) => x.rb) },
  };
}
const HEAD = ['Client Name', 'Instrument Name', 'Category Name', 'Asset Name', 'AMC', 'Product Name', 'Distributor Name', 'Invested Value (Cr.)', 'Current Market Value (Cr.)', 'XIRR (%)', 'BMXIRR (%)'];
const fileOf = (rows: Row[]): Uint8Array => toWorkbook(host.XLSX as never, [{ name: 'Base File', rows: [HEAD, ...rows.map(([a, v, x, b], i) => ['Sample Client', `Sample ${a} Scheme ${i + 1}`, `${a} Fund`, a, 'Sample AMC', 'Mutual Funds', 'Centricity', 1, v, x, b])] }] as never);
const REST: Row[] = [['Debt', 1.8, 7, 6.8], ['Hybrid', 0.9, 12, 10]];
const S6_HYBRID = (w: string): string => `The Hybrid sleeve (${w} of the book) is the standout performer, at 12.00% XIRR versus its blended benchmark 10.00%.`;
const O9_DEBT = (w: string): string => `About ${w} of the book (the Debt sleeve, 7.00% XIRR) anchors stability but caps upside relative to the Hybrid sleeve (12.00%); if the family's horizon and risk appetite allow, gradually rotating a portion toward higher-return sleeves would lift return potential without a disproportionate rise in risk.`;
const NONE: Lines = { s6: [], o9: [] };
const check = (rows: Row[], want: Lines, at: string): void => { const g = both(fileOf(rows)); assert.deepEqual(g.next, want, `new dashboard, ${at}`); assert.deepEqual(g.live, want, `current dashboard, ${at}`); };

describe('CR-0028 round 7: S6 and O9 at 90% cover on both dashboards', () => {
  test('one client, no file, its largest sleeve (Equity, 69.6% of the book) without a figure: neither sentence', () => {
    const wb = host.XLSX.read(sample, { type: 'array', cellDates: true });
    const name = wb.SheetNames[0]!;
    const aoa = host.XLSX.utils.sheet_to_json(wb.Sheets[name]!, { header: 1, raw: true }) as Any[][];
    const h = aoa.findIndex((r) => r.includes('Client Name'));
    const c = aoa[h]!.indexOf('Client Name');
    const first = aoa[h + 1]![c];
    const one = toWorkbook(host.XLSX as never, [{ name, rows: [aoa[h]!, ...aoa.slice(h + 1).filter((r) => r[c] === first)] }] as never);
    assert.deepEqual(both(one), { live: NONE, next: NONE });
  });
  test('exactly 90% of the value has a figure: both sentences, in their words', () =>
    check([['Equity', 0.1, 15, 12], ['Equity', 0.2, 15, 12], ...REST], { s6: [S6_HYBRID('30.00%')], o9: [O9_DEBT('60.00%')] }, 'exactly 90%'));
  test('just below 90%: neither', () =>
    check([['Equity', 0.1, 15, 12], ['Equity', 0.20001, 15, 12], ...REST], NONE, 'just below'));
  test('every sleeve with a figure: both, over every sleeve', () => {
    check([['Equity', 0.3, 11, 10], ...REST], { s6: [S6_HYBRID('30.00%')], o9: [O9_DEBT('60.00%')] }, 'Equity not the best');
    const g = both(fileOf([['Equity', 0.9, 15, 12], ['Debt', 1.8, 7, 6.8], ['Hybrid', 0.3, 12, 10]]));
    for (const side of [g.live, g.next]) {
      assert.deepEqual(side.s6, ['The Equity sleeve (30.00% of the book) is the standout performer, at 15.00% XIRR versus its blended benchmark 12.00%.']);
      assert.ok(side.o9.length === 1 && side.o9[0]!.includes('relative to the Equity sleeve (15.00%)'));
    }
  });
  test('no sleeve with a figure: neither', () =>
    check([['Equity', 1, 15, 12], ['Equity', 1, 15, 12], ['Debt', 2, 7, 6], ['Debt', 1, 7, 6]], NONE, 'no figure'));
  test('each sentence counts the figures it compares: an Equity sleeve (14%) with an XIRR and no BMXIRR stops S6 only', () =>
    check([['Equity', 0.45, 11, null], ['Debt', 1.9, 7, 6.8], ['Hybrid', 0.9, 12, 10]], { s6: [], o9: [O9_DEBT('58.46%')] }, 'no BMXIRR'));
  test('the cover test on its own: a sleeve below zero with no figure never raises the cover; a zero sleeve is no obstacle', () => {
    const has = (g: { xirr: number | null }): boolean => g.xirr !== null;
    const g = (cmv: number, xirr: number | null) => ({ cmv, xirr, bmXirr: null, coverage: null });
    assert.equal(sleevesRankable({ Equity: g(-1, null), Debt: g(6, 7) }, 5, has), false);
    assert.equal(sleevesRankable({ Equity: g(0, null), Debt: g(5, 7) }, 5, has), true);
    assert.equal(sleevesRankable({ Equity: g(1, null), Debt: g(9, 7) }, 10, has), true);
    assert.equal(sleevesRankable({ Equity: g(1.0000001, null), Debt: g(9, 7) }, 10.0000001, has), false);
  });
});
