// covers: E-25 KI-535
// CR-0028 (W-246; the owner's rulings of 22 Dec 2026, "Compute a true XIRR" and "Covered part above 90%"): the XIRR of an
// asset or product row of several holdings on both dashboards (the Grand Total keeps its own rule, the owner's ruling of
// 23 Dec 2026: grand-total.parity.test.ts), on one synthetic book whose clients are the hand-worked cases
// (tools/sleeve-xirr-book.js): two holdings pooled (100 x^2 + 100 x = 241, x = (-1 + sqrt(10.64)) / 2, 13.0951%); at 93%
// coverage the same figure with its share; at 85% no figure; one holding its own 10.0000%; under a year annualised; a
// switch between two schemes of the sleeve cancels (sqrt(1.26) - 1 = 12.2497%); flows of one sign give no figure. Round 2
// (review V-217): exactly 90.00% is shown (0.01 y^2 + 0.20 y = 0.27: 26.9428%), 89.9996% is not and its note says 89%; a
// holding whose own flows give no rate is not covered (50%: blank); a benchmark with no rate leaves the pooled benchmark
// (BMXIRR 10% on 92% of the value beside the XIRR at 100%); and a family of two clients: the family scope's Equity sleeve
// pools the two clients' schemes, and the two SWOT sleeve sentences (S6, O9) read the same figures on both dashboards.
// The new dashboard (engine/returns/sleeve-xirr.ts through computeHoldingsSheets and the SWOT view) and the current
// dashboard (index.html, computeReview's client sheets and observations through tools/engine-host.js) give the same
// figure and share on every row, with and without the transactions file; the answers are checked to four decimals.
// EXPECTED DIFFERENCE (CR-0085, the owner, 31 Dec 2026): where the transactions give no figure, the current dashboard shows the
// average by market value of the figures under the row, marked (w) (tests/fixtures/weighted-totals.cjs works it apart from the page);
// the new dashboard shows NA with the reason until it follows in a later piece.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Holding } from '../../app/src/model/holding.ts';
import type { HoldingId } from '../../app/src/model/ids.ts';
import type { IrrFileImport } from '../../app/src/model/transactions.ts';
import type { Review } from '../../app/src/model/review.ts';
import type { ClientHoldingsSheet } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { computeHoldingsSheets } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { applyHoldingReturns } from '../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview, type ReviewReturns } from '../../app/src/engine/returns/review-returns.ts';
import { SLEEVE_MIN_COVERAGE, sleevePct, sleeveXirr, type HoldingFlowIndex } from '../../app/src/engine/returns/sleeve-xirr.ts';
import { swotBookOf } from '../../app/src/views/swot-vm.ts';
import { swotOf } from '../../app/src/observations/swot.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { loadLegacyHost, type LegacyHost } from '../fixtures/make-books.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { REPO } from '../helpers/sheetjs.ts';

const require = createRequire(import.meta.url);
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SB = require(path.join(REPO, 'tools', 'sleeve-xirr-book.js')) as Any;
type Want = { xirr: number | null; cov: number | null; bm?: number | null; bcov?: number | null };
const AVG = require(path.join(REPO, 'tests', 'fixtures', 'weighted-totals.cjs')) as { averages: (rows: Any[]) => Array<{ x: number | null; b: number | null; xc: number; bc: number; n: number; marked: boolean } | null> };
/** A client's asset and product rows of the current dashboard, each with the average of the rows under it. */
const liveRows = (clients: Any[], client: string) => { const rows = clients.find((x) => x.name === client).rows as Any[], avg = AVG.averages(rows); return rows.map((r, i) => ({ r, avg: avg[i]! })).filter((x) => x.r.level !== 'item' && x.r.level !== 'grand'); };
const W = SB.answers() as Record<string, Want>;
const close = (a: number | null | undefined, b: number | null | undefined): boolean => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 5e-5);
const num = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v! : null);

let host: LegacyHost;
const META = { familyName: 'Sample Family', asOnDate: '30 Sep 2026' };
/** Both dashboards on one book: the current page's computeReview, the new dashboard's review, IRR file and returns. */
function both(book: { baseBuf: Any; irrBuf: Any }, withIrr: boolean) {
  const aoa = (wb: Any, n: string): Any[] => host.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
  const wbB = host.XLSX.read(book.baseBuf, { type: 'buffer', cellDates: true });
  const wbI = host.XLSX.read(book.irrBuf, { type: 'buffer', cellDates: true });
  const ref = withIrr ? Object.assign({}, host.REF, { IRR: host.E.parsers.parseIRR(wbI.SheetNames, (n: string) => aoa(wbI, n)) }) : host.REF;
  const live = host.E.computeReview(host.E.parseBaseRows(aoa(wbB, 'Base File')), ref, META);
  const w = nodeWiring();
  const run = reviewOf(w, { id: 'sleeve-cases', bytes: new Uint8Array(book.baseBuf) } as never);
  if (!withIrr) return { live, review: run.review as Review, returns: null as ReviewReturns | null };
  const l = w.loadIrrFile!(new Uint8Array(book.irrBuf), 'sleeve-cases-irr.xlsx');
  if (!('irr' in l)) throw new Error(String(l.kind));
  const file: IrrFileImport = l.irr;
  const review = applyHoldingReturns(run.review, file);
  return { live, review, returns: returnsForReview(review, file) as ReviewReturns | null };
}
let liveIrr: Any[];
let liveNone: Any[];
let next: ClientHoldingsSheet[];
let nextNone: ClientHoldingsSheet[];
let nextReview: Review;
let nextReturns: ReviewReturns;
let fam: ReturnType<typeof both>;

before(() => {
  host = loadLegacyHost();
  const book = SB.build(host.XLSX);
  const a = both(book, true), b = both(book, false);
  liveIrr = a.live.clients; liveNone = b.live.clients;
  nextReview = a.review; nextReturns = a.returns!;
  next = computeHoldingsSheets(a.review.holdings, { flows: a.returns!.holdingFlows ?? null });
  nextNone = computeHoldingsSheets(b.review.holdings, { flows: null });
  fam = both(SB.buildFamily(host.XLSX), true);
});

describe('CR-0028: the sleeve XIRR on both dashboards', () => {
  test('the hand-worked answers, to four decimals', () => {
    assert.equal(W['Sample Case Full']!.xirr!.toFixed(4), '13.0951');
    assert.equal(W['Sample Case Switch']!.xirr!.toFixed(4), '12.2497');
    assert.equal(W['Sample Case Exact']!.xirr!.toFixed(4), '26.9428');
    assert.equal(W['Sample Case Bad Bench']!.xirr!.toFixed(4), '10.5251');
    assert.equal(sleevePct(2.41 / 2.59), '93%');
    assert.equal(sleevePct(2.41 / 2.83), '85%');
    assert.ok(2.41 / 2.83 < SLEEVE_MIN_COVERAGE && 2.41 / 2.59 >= SLEEVE_MIN_COVERAGE);
    /* the trap of round 1: the case's 0.01 + 0.26 Cr over 0.01 + 0.26 + 0.03 Cr in floating point is under 0.9, and 89.9996% floors to 89 */
    const exact = (0.01 + 0.26) / (0.01 + 0.26 + 0.03);
    assert.ok(exact < 0.9, 'floating point puts exactly 90% under 0.9');
    assert.equal(sleevePct(exact, true), '90%');
    assert.equal(sleevePct(2.41 / 2.67779, false), '89%');
  });

  test('with the transactions file: every asset and product row of several holdings on both pages equals the answer, with its share, both sides; where there is none the current page shows the average', () => {
    for (const c of SB.CASES as Array<{ client: string }>) {
      const want = W[c.client]!;
      const bm = want.bm === undefined ? want.xirr : want.bm;
      const bcov = want.bcov === undefined ? want.cov : want.bcov;
      const live = liveRows(liveIrr, c.client);
      const neu = next.find((s) => s.clientLabel === c.client)!.rows.filter((r) => r.level !== 'item' && r.level !== 'grand');
      assert.equal(live.length, 2, c.client);
      assert.equal(neu.length, 2, c.client);
      for (let i = 0; i < 2; i++) {
        const at = `${c.client} ${neu[i]!.label}`;
        const { r, avg } = live[i]!, lx = want.xirr ?? avg.x, lb = bm ?? avg.b;
        assert.deepEqual([r.xavg, r.bavg], [want.xirr === null && avg.x !== null, bm === null && avg.b !== null], `${at}: marked where it is an average`);
        assert.ok(close(r.xirr, lx) && close(num(neu[i]!.xirr), want.xirr), `${at}: live ${r.xirr}, new ${num(neu[i]!.xirr)}, want ${want.xirr}`);
        assert.ok(close(r.bmxirr, lb) && close(num(neu[i]!.bmXirr), bm), `${at} BMXIRR: live ${r.bmxirr}, new ${num(neu[i]!.bmXirr)}, want ${bm}`);
        for (const [side, fig, cov, lc, nc] of [['XIRR', want.xirr, want.cov, r.xcov, neu[i]!.xirrCoveragePct], ['BMXIRR', bm, bcov, r.bcov, neu[i]!.bmXirrCoveragePct]] as const) {
          const partial = fig !== null && cov !== null && cov < 1, ac = side === 'XIRR' ? avg.xc : avg.bc;
          assert.ok(partial ? close(lc, cov! * 100) && nc !== undefined && close(num(nc), cov! * 100) : (fig === null && ac > 0 && ac < 1 ? close(lc, ac * 100) : lc == null) && nc === undefined,
            `${at} ${side} share: live ${lc}, new ${nc ? num(nc) : 'none'}`);
        }
      }
    }
  });

  test('the reasons on both pages, beside a blank on the new and an average on the current one; a share refused never reads 90%', () => {
    const reason = (client: string, level: string) => {
      const n = next.find((s) => s.clientLabel === client)!.rows.find((r) => r.level === level)!;
      const l = liveIrr.find((x) => x.name === client).rows.find((r: Any) => r.level === level);
      return { n: n.xirr.kind === 'missing' ? n.xirr : null, nb: n.bmXirr.kind === 'missing' ? n.bmXirr : null, l: l.xwhy as string | null, avg: l.xavg as boolean, note: liveIrr.find((x) => x.name === client).covNote as string };
    };
    const e = reason('Sample Case Eighty', 'asset');
    assert.ok(e.n && e.n.status === STATUS.NOT_AVAILABLE && /hold 85% of its value, under 90%/.test(e.n.reason) && e.l === null && e.avg && e.note.includes(e.n.reason), JSON.stringify(e));
    const u = reason('Sample Case Under', 'product');
    assert.ok(u.n && /hold 89% of its value, under 90%/.test(u.n.reason) && u.l === null && u.avg && u.note.includes(u.n.reason), JSON.stringify(u));
    const nc = reason('Sample Case No Close', 'asset');
    assert.ok(nc.n && nc.n.reason === 'its holdings with transactions hold 50% of its value, under 90%; the transactions of 1 of its holdings give no rate of return, so they do not count', JSON.stringify(nc));
    assert.ok(nc.l === null && nc.avg && nc.note.includes(nc.n.reason), JSON.stringify(nc));
    const bb = reason('Sample Case Bad Bench', 'asset');
    assert.equal(bb.n, null, 'the XIRR is shown');
    assert.equal(bb.nb, null, 'the BMXIRR is shown on 92% of the value');
    const nr = reason('Sample Case No Rate', 'product');
    assert.ok(nr.n && nr.n.reason === 'the transactions of its holdings give no rate of return, each on its own' && nr.l === `${nr.n.reason}, and no holding on it with a market value above zero has an XIRR or a BMXIRR`, JSON.stringify(nr));
    assert.match(liveIrr.find((x) => x.name === 'Sample Case Eighty').covNote, /hold 85% of its value, under 90%/);
  });

  test('the dagger note gives each side\'s share on both pages (the benchmark side apart where it differs)', () => {
    const vm = buildHoldingsVM(nextReview, { returns: nextReturns });
    const c = vm.clients.find((x) => x.title === 'Sample Case Bad Bench')!;
    const dagger = String.fromCharCode(0x2020);
    assert.ok(c.notes.includes(`${dagger} XIRR and BMXIRR of the holdings with transactions only: Equity BMXIRR on 92% of its value; Equity / Mutual Funds BMXIRR on 92% of its value; Grand Total BMXIRR on 92% of its value.`), JSON.stringify(c.notes));
    assert.match(liveIrr.find((x) => x.name === 'Sample Case Bad Bench').covNote, /Equity BMXIRR on 92% of its value; Equity \/ Mutual Funds BMXIRR on 92% of its value; Grand Total BMXIRR on 92% of its value\./);
    const x = vm.clients.find((y) => y.title === 'Sample Case Exact')!;
    assert.ok(x.notes.some((n) => n.includes('Equity on 90% of its value')), JSON.stringify(x.notes));
    assert.match(liveIrr.find((y) => y.name === 'Sample Case Exact').covNote, /Equity on 90% of its value/);
  });

  test('without the transactions file: the current page averages the base file\'s figures by market value, the new one shows none; one holding keeps its own figure', () => {
    for (const c of SB.CASES as Array<{ client: string; hold: Array<[string, number, number]> }>) {
      const live = liveRows(liveNone, c.client);
      const neu = nextNone.find((s) => s.clientLabel === c.client)!.rows.filter((r) => r.level !== 'item' && r.level !== 'grand');
      const one = c.hold.length === 1 ? c.hold[0]![2] : null;
      /* hold: [name, value, XIRR] */
      const avg = c.hold.reduce((s, h) => s + h[1] * h[2], 0) / c.hold.reduce((s, h) => s + h[1], 0);
      for (let i = 0; i < 2; i++) assert.ok(close(live[i]!.r.xirr, avg) && live[i]!.r.xavg === (one === null) && close(num(neu[i]!.xirr), one), `${c.client} ${neu[i]!.label}`);
    }
  });

  test('the family scope: the Equity sleeve pools the two clients\' schemes; S6 and O9 read the same figures on both pages', () => {
    const A = SB.familyAnswers();
    const hs = fam.review.holdings.filter((h) => h.assetClass === 'Equity');
    const s = sleeveXirr(hs, fam.returns!.holdingFlows ?? null);
    assert.ok(close(num(s.fund), A.equity) && close(num(s.bench), A.equityBm), JSON.stringify(s));
    const book = swotBookOf({ review: fam.review, lookthrough: { result: null, error: null }, scopeKey: 'family', performance: null, irrReturns: fam.returns }, null)!;
    const sw = swotOf(book);
    const s6 = sw.strengths.find((x) => x.id === 'S6');
    const o9 = sw.opportunities.find((x) => x.id === 'O9');
    assert.ok(s6 && o9, JSON.stringify(sw));
    const p2 = (x: number) => `${x.toFixed(2)}%`;
    assert.equal(s6.rb, `The Equity sleeve (${p2(A.equityW)} of the book) is the standout performer, at ${p2(A.equity)} XIRR versus its blended benchmark ${p2(A.equityBm)}.`);
    assert.ok(o9.rb.startsWith(`About ${p2(A.debtW)} of the book (the Debt sleeve, ${p2(A.debt)} XIRR) anchors stability but caps upside relative to the Equity sleeve (${p2(A.equity)})`), o9.rb);
    const live = fam.live.observations.swot;
    assert.ok(live.strengths.includes(s6.rb), JSON.stringify(live.strengths));
    assert.ok(live.opportunities.includes(o9.rb), JSON.stringify(live.opportunities));
    /* each client's Equity row is its one scheme's own figure on both pages */
    const sheets = computeHoldingsSheets(fam.review.holdings, { flows: fam.returns!.holdingFlows ?? null });
    for (const c of fam.live.clients as Any[]) {
      const eq = sheets.find((x) => x.clientLabel === c.name)!.rows.find((r) => r.level === 'asset' && r.label === 'Equity')!;
      assert.ok(close(num(eq.xirr), c.rows.find((r: Any) => r.level === 'asset' && r.label === 'Equity').xirr), c.name);
    }
  });

  test('the rule on its own: a negative market value gives no share; each instrument is pooled once', () => {
    const h = (id: string, cmv: number): Holding => ({ id: id as HoldingId, cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } } } as unknown as Holding);
    const flows: HoldingFlowIndex = {
      byHolding: { a: ['k1'], b: ['k1'] },
      fund: { k1: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 110 }] },
      bench: {},
    };
    const one = sleeveXirr([h('a', 1), h('b', 1)], flows);
    assert.ok(one.fund.kind === 'value' && Math.abs(one.fund.v - 10) < 1e-9, 'two holdings joined to one instrument pool it once (10%, not the flows twice)');
    assert.ok(one.bench.kind === 'missing' && /no benchmark flows/.test(one.bench.reason));
    const neg = sleeveXirr([h('a', 1), h('b', -0.5)], flows);
    assert.ok(neg.fund.kind === 'missing' && neg.fund.status === STATUS.NOT_COMPARABLE);
  });
});
