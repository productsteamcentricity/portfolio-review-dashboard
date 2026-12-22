// covers: E-25 KI-535
// CR-0028 (W-246; the owner's rulings of 22 Dec 2026, "Compute a true XIRR" and "Covered part above 90%"): the XIRR of a
// row of several holdings on both dashboards, on one synthetic book whose clients are the hand-worked cases
// (tools/sleeve-xirr-book.js): two holdings pooled (100 x^2 + 100 x = 241, x = (-1 + sqrt(10.64)) / 2, 13.0951%); at 93%
// coverage the same figure with its share; at 85% no figure; one holding its own 10.0000%; under a year annualised; a
// switch between two schemes of the sleeve cancels (sqrt(1.26) - 1 = 12.2497%); flows of one sign give no figure. The
// new dashboard (engine/returns/sleeve-xirr.ts through computeHoldingsSheets) and the current dashboard (index.html,
// computeReview's client sheets through tools/engine-host.js) give the same figure, share and blank on every row, with
// and without the transactions file; the answers are checked to four decimals.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Holding } from '../../app/src/model/holding.ts';
import type { HoldingId } from '../../app/src/model/ids.ts';
import type { IrrFileImport } from '../../app/src/model/transactions.ts';
import type { ClientHoldingsSheet } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { computeHoldingsSheets } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { applyHoldingReturns } from '../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview } from '../../app/src/engine/returns/review-returns.ts';
import { SLEEVE_MIN_COVERAGE, sleevePct, sleeveXirr, type HoldingFlowIndex } from '../../app/src/engine/returns/sleeve-xirr.ts';
import { loadLegacyHost, type LegacyHost } from '../fixtures/make-books.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { REPO } from '../helpers/sheetjs.ts';

const require = createRequire(import.meta.url);
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SB = require(path.join(REPO, 'tools', 'sleeve-xirr-book.js')) as Any;
const W = SB.answers() as Record<string, { xirr: number | null; cov: number | null }>;
const close = (a: number | null, b: number | null): boolean => (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) < 5e-5);
const num = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v! : null);

let host: LegacyHost;
let liveIrr: Any[];
let liveNone: Any[];
let next: ClientHoldingsSheet[];
let nextNone: ClientHoldingsSheet[];

before(() => {
  host = loadLegacyHost();
  const book = SB.build(host.XLSX);
  const aoa = (wb: Any, n: string): Any[] => host.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
  const wbB = host.XLSX.read(book.baseBuf, { type: 'buffer', cellDates: true });
  const wbI = host.XLSX.read(book.irrBuf, { type: 'buffer', cellDates: true });
  const irr = host.E.parsers.parseIRR(wbI.SheetNames, (n: string) => aoa(wbI, n));
  const meta = { familyName: 'Sample Family', asOnDate: '30 Sep 2026' };
  liveIrr = host.E.computeReview(host.E.parseBaseRows(aoa(wbB, 'Base File')), Object.assign({}, host.REF, { IRR: irr }), meta).clients;
  liveNone = host.E.computeReview(host.E.parseBaseRows(aoa(wbB, 'Base File')), host.REF, meta).clients;
  const w = nodeWiring();
  const run = reviewOf(w, { id: 'sleeve-cases', bytes: new Uint8Array(book.baseBuf) });
  const l = w.loadIrrFile!(new Uint8Array(book.irrBuf), 'sleeve-cases-irr.xlsx');
  if (!('irr' in l)) throw new Error(String(l.kind));
  const file: IrrFileImport = l.irr;
  const review = applyHoldingReturns(run.review, file);
  next = computeHoldingsSheets(review.holdings, { flows: returnsForReview(review, file).holdingFlows ?? null });
  nextNone = computeHoldingsSheets(run.review.holdings, { flows: null });
});

describe('CR-0028: the sleeve XIRR on both dashboards', () => {
  test('the hand-worked answers, to four decimals', () => {
    assert.equal(W['Sample Case Full']!.xirr!.toFixed(4), '13.0951');
    assert.equal(W['Sample Case Switch']!.xirr!.toFixed(4), '12.2497');
    assert.equal(sleevePct(2.41 / 2.59), '93%');
    assert.equal(sleevePct(2.41 / 2.83), '85%');
    assert.ok(2.41 / 2.83 < SLEEVE_MIN_COVERAGE && 2.41 / 2.59 >= SLEEVE_MIN_COVERAGE);
  });

  test('with the transactions file: every row of several holdings on both pages equals the answer, with its share', () => {
    for (const c of SB.CASES as Array<{ client: string }>) {
      const want = W[c.client]!;
      const live = liveIrr.find((x) => x.name === c.client).rows.filter((r: Any) => r.level !== 'item');
      const neu = next.find((s) => s.clientLabel === c.client)!.rows.filter((r) => r.level !== 'item');
      assert.equal(live.length, 3, c.client);
      assert.equal(neu.length, 3, c.client);
      for (let i = 0; i < 3; i++) {
        assert.ok(close(live[i].xirr, want.xirr) && close(num(neu[i]!.xirr), want.xirr), `${c.client} ${neu[i]!.label}: live ${live[i].xirr}, new ${num(neu[i]!.xirr)}, want ${want.xirr}`);
        assert.ok(close(live[i].bmxirr, want.xirr) && close(num(neu[i]!.bmXirr), want.xirr), `${c.client} ${neu[i]!.label} BMXIRR`);
        const partial = want.xirr !== null && want.cov !== null && want.cov < 1;
        const nc = neu[i]!.xirrCoveragePct;
        assert.ok(partial ? close(live[i].xcov, want.cov! * 100) && nc !== undefined && close(num(nc), want.cov! * 100) : live[i].xcov == null && nc === undefined,
          `${c.client} ${neu[i]!.label} share: live ${live[i].xcov}, new ${nc ? num(nc) : 'none'}`);
      }
    }
  });

  test('the blanks carry their reasons on both pages', () => {
    const n85 = next.find((s) => s.clientLabel === 'Sample Case Eighty')!.rows.find((r) => r.level === 'asset')!;
    assert.equal(n85.xirr.kind, 'missing');
    assert.ok(n85.xirr.kind === 'missing' && n85.xirr.status === STATUS.NOT_AVAILABLE && /hold 85% of its value, under 90%/.test(n85.xirr.reason));
    assert.match(liveIrr.find((x) => x.name === 'Sample Case Eighty').covNote, /hold 85% of its value, under 90%/);
    const nr = next.find((s) => s.clientLabel === 'Sample Case No Rate')!.rows.find((r) => r.level === 'grand')!;
    assert.ok(nr.xirr.kind === 'missing' && /give no rate of return/.test(nr.xirr.reason));
    assert.match(liveIrr.find((x) => x.name === 'Sample Case No Rate').covNote, /give no rate of return/);
  });

  test('without the transactions file: no average under XIRR on either page; one holding keeps its own figure', () => {
    for (const c of SB.CASES as Array<{ client: string; hold: Array<[string, number, number]> }>) {
      const live = liveNone.find((x) => x.name === c.client).rows.filter((r: Any) => r.level !== 'item');
      const neu = nextNone.find((s) => s.clientLabel === c.client)!.rows.filter((r) => r.level !== 'item');
      const one = c.hold.length === 1 ? c.hold[0]![2] : null;
      for (let i = 0; i < 3; i++) assert.ok(close(live[i].xirr, one) && close(num(neu[i]!.xirr), one), `${c.client} ${neu[i]!.label}`);
    }
  });

  test('the rule on its own: a negative market value gives no share; each instrument is pooled once', () => {
    const h = (id: string, cmv: number): Holding => ({ id: id as HoldingId, cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } } } as unknown as Holding);
    const flows: HoldingFlowIndex = {
      byHolding: { a: ['k1'], b: ['k1'] },
      fund: { k1: [{ day: 0 as never, amount: -100 }, { day: 365 as never, amount: 110 }] },
      bench: {},
    };
    const both = sleeveXirr([h('a', 1), h('b', 1)], flows);
    assert.ok(both.fund.kind === 'value' && Math.abs(both.fund.v - 10) < 1e-9, 'two holdings joined to one instrument pool it once (10%, not the flows twice)');
    assert.ok(both.bench.kind === 'missing' && /no benchmark flows/.test(both.bench.reason));
    const neg = sleeveXirr([h('a', 1), h('b', -0.5)], flows);
    assert.ok(neg.fund.kind === 'missing' && neg.fund.status === STATUS.NOT_COMPARABLE);
  });
});
