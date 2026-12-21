// covers: U-17 E-51 OD-13 KI-066 CR-0027
// CR-0027 round 2 (the Moderator's ruling D268, both dashboards): the IPS allocation rows place a holding only by its own split on file.
//   A: a Hybrid holding with no equity and debt split on file is on no allocation row (REITs/InvITs and Commodities are their
//      classes' market values) and its market value is stated once, under the table and on the slide, in the same words;
//      nothing is printed when it is zero;
//   B: a Hybrid holding's debt sleeve is min(the vendor's debt weight, 100 minus its equity weight).
// The three hard books of the review V-209, synthetic (fictional names unless a rule needs a scheme of the reference data),
// run on the new dashboard (engine/ips.ts, views/ips-vm.ts) and on the current page (its own getIPSData, run headless by
// tests/parity/legacy-ui.ts on the legacy model of the same file). Known answers by hand, crore:
//
// H1a, an unsplit hybrid and no REIT or commodity: ABSL Large Cap 4.0 (Equity), 360 ONE Liquid 3.0 (Debt), "Sample Balanced
//   Hybrid Fund" 3.0 (Hybrid, no record: no split on file); total 10.0. Equity 4.0 / 10 = 40.00%, Debt 3.0 / 10 = 30.00%,
//   REITs 0.00%, Commodities 0.00%; the four rows add to 70.00% = 100% less the 30.00% stated:
//   "Hybrid funds with no equity and debt split on file: Rs 3.00 Cr (30.00% of the portfolio), on no row."
//   (Round 1 printed the same rows and no sentence.)
// H1b, the same with gold: + Sovereign Gold Bond 0.5 (Commodity); total 10.5. Equity 4.0 / 10.5 = 38.10%, Debt 3.0 / 10.5 =
//   28.57%, Commodities 0.5 / 10.5 = 4.76% (round 1 put the hybrid there too: (0.5 + 3.0) / 10.5 = 33.33%), the four rows
//   71.43% = 100% less 28.57%: "Rs 3.00 Cr (28.57% of the portfolio)".
// H2, arbitrage and equity savings (HYBRID_ANALYTICS weights, equity / debt): ABSL Large Cap 4.0, 360 ONE Liquid 3.0, Axis
//   Arbitrage 2.0 (66.5124 / 100.1033), ABSL Arbitrage 1.0 (64.1297 / 37.3828), Axis Equity Savings 1.0 (68.916 / 66.0861);
//   total 11.0. Equity sleeves 2.0 x 66.5124% + 1.0 x 64.1297% + 1.0 x 68.916% = 1.330248 + 0.641297 + 0.68916 = 2.660705;
//   Equity (4.0 + 2.660705) / 11 = 60.55%. Debt sleeves, each at most 100 less its equity weight: 2.0 x 33.4876% + 1.0 x
//   35.8703% + 1.0 x 31.084% = 0.669752 + 0.358703 + 0.31084 = 1.339295; Debt (3.0 + 1.339295) / 11 = 39.45%. The four rows
//   add to 100.00%. (Round 1: the current page 60.55% and 39.59%, as it took ABSL Arbitrage's stated 37.3828%, the rows
//   adding to 100.14%; the new dashboard 60.55% and 54.74%, Axis Arbitrage's debt rows of 100.1033% on top of its equity.)
//   The new look-through reads ABSL Arbitrage's debt from the vendor's rows, 37.3828 less a cash row of 1.512554 =
//   35.870246, a little below 35.8703: its Debt is smaller by 0.000054 Cr, the same 39.45%.
// H3, funds of funds holding debt and gold, filed as Hybrid: ABSL Large Cap 4.0, 360 ONE Liquid 3.0, "Sample Multi Asset
//   Allocation FoF" 2.0 and "Sample Income Plus Arbitrage Active FOF" 1.0 (no split on file; a fund of funds is outside the
//   look-through by design); total 10.0: Equity 40.00%, Debt 30.00%, "Rs 3.00 Cr (30.00% of the portfolio)".

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookBytes, loadLegacyHost } from '../../fixtures/make-books.ts';
import { committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { HARD_BOOKS } from '../../helpers/ips-hard-books.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { legacyIps } from '../../parity/legacy-ui.ts';
import { legacyReview } from '../../parity/lookthrough-compare.ts';
import { isLoaded } from '../../../app/src/ingest/load-base.ts';
import { matchLoaded } from '../../../app/src/engine/match/resolve-holdings.ts';
import { isIncluded } from '../../../app/src/engine/aggregate/totals.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { ipsActuals, ipsUnsplitHybrid, type IpsInput } from '../../../app/src/engine/ips.ts';
import { buildIpsVM, unsplitSentence } from '../../../app/src/views/ips-vm.ts';

type Rows = { effEq: number; effDebt: number; reit: number; commodity: number };
type Both = { cur: Rows & { note: string | null; cr: number }; nw: Rows & { note: string | null; cr: number; vmUnsplit: string | null; slideFirst: string | undefined; screenNotes: string[] } };
const run: Record<string, Both> = {};
const KEYS = ['effEq', 'effDebt', 'reit', 'commodity'] as const;

before(() => {
  const host = loadLegacyHost();
  const w0 = nodeWiring();
  const w = { ...w0, loadBaseFile: (...a: Parameters<typeof w0.loadBaseFile>) => { const l = w0.loadBaseFile(...a); return isLoaded(l) ? matchLoaded(l, committedMatchContext()).loaded : l; } };
  const ctx = committedLookthroughContext(), ratingMap = committedRatingMap();
  for (const [id, book] of Object.entries(HARD_BOOKS)) {
    const bytes = bookBytes(host.XLSX, book);
    const review = reviewOf(w, { id, bytes }).review;
    const lt = lookthroughForReview(review, ctx, { ratingMap, amcCapPct: 20 });
    const inp: IpsInput = { holdings: review.holdings, totals: review.totals, assets: review.assets, liquidity: review.liquidity,
      family: lt.scopes.find((s) => s.basis.scope.kind === 'family') ?? null, lookthroughs: new Map(lt.holdings.map((x) => [x.holdingId, x])), cost: null };
    const N = ipsActuals(inp), U = ipsUnsplitHybrid(inp), vm = buildIpsVM(N, 2, 'regular', U);
    const { model } = legacyReview(host, bytes, review.holdings.filter(isIncluded));
    const L = legacyIps(host, model, null) as any;
    run[id] = {
      cur: { effEq: L.actuals.effEq, effDebt: L.actuals.effDebt, reit: L.actuals.reit, commodity: L.actuals.commodity, note: L.unsplitNote, cr: L.unsplitHybrid.cr },
      nw: { effEq: N.effEq.v!, effDebt: N.effDebt.v!, reit: N.reit.v!, commodity: N.commodity.v!, note: unsplitSentence(U), cr: U?.cr ?? 0,
        vmUnsplit: vm.unsplit, slideFirst: vm.slide.notes[0], screenNotes: vm.notes },
    };
  }
});

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;
const near = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol;
const sum4 = (r: Rows): number => KEYS.reduce((s, k) => s + r[k], 0);
const sentence = (cr: string, share: string): string => `Hybrid funds with no equity and debt split on file: Rs ${cr} Cr (${share} of the portfolio), on no row.`;

function expectRows(id: string, want: Rows, note: string | null, tolNew = 1e-9): void {
  const b = run[id]!;
  for (const side of ['cur', 'nw'] as const) {
    for (const k of KEYS) assert.ok(near(b[side][k], want[k], side === 'nw' ? tolNew : 1e-9), `${id} ${side} ${k}: ${b[side][k]} (want ${want[k]})`);
    assert.deepEqual(KEYS.map((k) => pct(b[side][k])), KEYS.map((k) => pct(want[k])), `${id} ${side}: as printed`);
    assert.equal(b[side].note, note, `${id} ${side}: the sentence`);
  }
  assert.equal(b.nw.vmUnsplit, note, `${id}: the new dashboard's view-model carries the sentence for under the table`);
  if (note !== null) {
    assert.equal(b.nw.slideFirst, note, `${id}: the sentence leads C-12's footnote`);
    assert.ok(!b.nw.screenNotes.includes(note), `${id}: stated once on the screen (under the table, not again in the notes)`);
  }
}

describe('CR-0027 round 2 (D268): the hard books, both dashboards, by hand', () => {
  test('H1a: an unsplit hybrid with no REIT or commodity is on no row and its 3.00 Cr is stated', () => {
    expectRows('H1a', { effEq: 0.4, effDebt: 0.3, reit: 0, commodity: 0 }, sentence('3.00', '30.00%'));
    assert.ok(near(sum4(run.H1a!.cur), 0.7) && near(sum4(run.H1a!.nw), 0.7), 'the four rows add to 70.00%');
  });
  test('H1b: with gold, Commodities is the gold alone, 4.76% (not 33.33%)', () => {
    expectRows('H1b', { effEq: 4 / 10.5, effDebt: 3 / 10.5, reit: 0, commodity: 0.5 / 10.5 }, sentence('3.00', '28.57%'));
    assert.ok(near(sum4(run.H1b!.cur) + 3 / 10.5, 1) && near(sum4(run.H1b!.nw) + 3 / 10.5, 1), 'the four rows add to 100% less 28.57%');
  });
  test('H2: arbitrage and equity savings: each debt sleeve at most what its equity leaves; the two dashboards equal, nothing stated', () => {
    const eq = (4 + 2 * 0.665124 + 0.641297 + 0.68916) / 11;
    const debt = (3 + 2 * (1 - 0.665124) + (1 - 0.641297) + (1 - 0.68916)) / 11;
    expectRows('H2', { effEq: eq, effDebt: debt, reit: 0, commodity: 0 }, null, 1e-7);
    assert.equal(pct(eq), '60.55%'); assert.equal(pct(debt), '39.45%');
    assert.ok(near(sum4(run.H2!.cur), 1) && near(sum4(run.H2!.nw), 1, 1e-7), 'the four rows add to 100.00%: no fund counts for more than its value');
    assert.ok(near(run.H2!.cur.effDebt - run.H2!.nw.effDebt, (0.358703 - 0.35870246) / 11, 1e-12), 'the new look-through reads ABSL Arbitrage\'s debt from the vendor\'s rows, 0.000054 Cr less');
  });
  test('H3: funds of funds filed as Hybrid have no split on file: on no row, 3.00 Cr stated', () => {
    expectRows('H3', { effEq: 0.4, effDebt: 0.3, reit: 0, commodity: 0 }, sentence('3.00', '30.00%'));
  });
  test('nothing is printed when the amount is zero', () => {
    assert.equal(unsplitSentence(null), null);
    assert.equal(unsplitSentence({ cr: 0, share: 0 }), null);
    assert.equal(run.H2!.cur.cr, 0); assert.equal(run.H2!.nw.cr, 0);
  });
});
