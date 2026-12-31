// covers: U-17 E-51 OD-13 KI-066 CR-0027 CR-0076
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
//
// CR-0027 round 3 (W-237), the cash row of H2 (R2-1): the equity look-through's "Others" share weighed by Equity plus the debt
//   look-through's cash share weighed by Debt, where each holding's cash share now weighs by the debt the Debt row counts for it
//   (a Hybrid holding: its capped sleeve). Crore, from the reference data (EQUITY_ANALYTICS, DEBT_ANALYTICS, HYBRID_ANALYTICS):
//   equity "Others": ABSL Large Cap 4.0 x 0.7337% + Axis Equity Savings 1.0 x 68.916% x 0.644% = 0.029348 + 0.004438 = 0.033786;
//   debt cash: 360 ONE Liquid 3.0 x 7.9253% = 0.237759; Axis Arbitrage, its sleeve capped at 2.0 x 33.4876% = 0.669752, x its
//   cash 66.8015% = 0.447404; Axis Equity Savings, capped at 1.0 x 31.084% = 0.31084, x 54.4031% = 0.169107; ABSL Arbitrage:
//     current page: its debt mix as built (no negative row), capped at 1.0 x 35.8703% = 0.358703, x its cash 13.1143% = 0.047041;
//     new dashboard: its debt from the vendor's rows, the negative cash row (Net Current Asset, -1.512554% of the scheme)
//     netted (LT-23): 1.0 x (37.3828% x 13.1143% - 1.512554%) = 0.033899, on 35.870246% (within the cap of 35.8703%).
//   Current page (0.033786 + 0.237759 + 0.447404 + 0.169107 + 0.047041) / 11 = 0.935097 / 11 = 8.50%; new dashboard
//   (... + 0.033899) / 11 = 0.921955 / 11 = 8.38%; both Within the Balanced 0-10% band. Round 2 read 8.49% on the current page
//   (ABSL Arbitrage's cash on its stated 37.3828%, more debt than the Debt row counts) and 13.20% on the new dashboard (every
//   arbitrage fund's cash on its uncapped vendor weight, Axis Arbitrage 100.1033%). What is left between the two pages,
//   0.12 point, is ABSL Arbitrage's negative cash row, which only the new look-through reads (LT-23, ledger IP-07).
// H4 (R2-2), an AIF filed under "Others": ABSL Large Cap 4.0, 360 ONE Liquid 3.0, "Sample Private Equity Opportunities Fund" 1.0
//   (no asset class the IPS rows read); total 8.0: Equity 50.00%, Debt 37.50%, the four rows 87.50% = 100% less 12.50%:
//   "Holdings with no asset class for the IPS rows: Rs 1.00 Cr (12.50% of the portfolio), on no row."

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
import { IPS_PROFILES, ipsUnclassed, ipsUnsplitHybrid, type IpsInput } from '../../../app/src/engine/ips.ts';
import { ipsActualsOf } from '../../../app/src/engine/ips-arbitrage.ts'; // CR-0076 (D494): the rows as the new dashboard reads them
import { buildIpsVM, unclassedSentence, unsplitSentence } from '../../../app/src/views/ips-vm.ts';

type Rows = { effEq: number; effDebt: number; reit: number; commodity: number };
type Extra = { cash: number; unclassed: string | null; unclassedCr: number };
type Both = { cur: Rows & Extra & { note: string | null; cr: number }; nw: Rows & Extra & { note: string | null; cr: number; vmUnsplit: string | null; vmUnclassed: string | null; slideNotes: string[]; slideFirst: string | undefined; screenNotes: string[] } };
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
    const N = ipsActualsOf(inp), U = ipsUnsplitHybrid(inp), C = ipsUnclassed(inp), vm = buildIpsVM(N, IPS_PROFILES.indexOf('Balanced'), 'regular', U, C);
    const { model } = legacyReview(host, bytes, review.holdings.filter(isIncluded));
    const L = legacyIps(host, model, null) as any;
    run[id] = {
      cur: { effEq: L.actuals.effEq, effDebt: L.actuals.effDebt, reit: L.actuals.reit, commodity: L.actuals.commodity, note: L.unsplitNote, cr: L.unsplitHybrid.cr,
        cash: L.actuals.cashEq, unclassed: L.unclassedNote, unclassedCr: L.unclassed.cr },
      nw: { effEq: N.effEq.v!, effDebt: N.effDebt.v!, reit: N.reit.v!, commodity: N.commodity.v!, note: unsplitSentence(U), cr: U?.cr ?? 0,
        vmUnsplit: vm.unsplit, slideFirst: vm.slide.notes[0], screenNotes: vm.notes,
        cash: N.cashEq.v!, unclassed: unclassedSentence(C), unclassedCr: C?.cr ?? 0, vmUnclassed: vm.unclassed, slideNotes: vm.slide.notes },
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
    // CR-0027 round 4 (the owner's rulings of 22 Dec 2026): the two arbitrage funds count whole on Debt (Axis Arbitrage's legs
    // hedge all its shares; ABSL Arbitrage states no hedge); the equity savings fund keeps its capped sleeves (round 2's B).
    // Round 2 and 3 read 60.55% and 39.45% (tests/unit/engine/ips-arbitrage.test.ts works both by hand).
    const eq = (4 + 0.68916) / 11;
    const debt = (3 + 2 + 1 + (1 - 0.68916)) / 11;
    expectRows('H2', { effEq: eq, effDebt: debt, reit: 0, commodity: 0 }, null, 1e-7);
    assert.equal(pct(eq), '42.63%'); assert.equal(pct(debt), '57.37%');
    assert.ok(near(sum4(run.H2!.cur), 1) && near(sum4(run.H2!.nw), 1, 1e-7), 'the four rows add to 100.00%: no fund counts for more than its value');
    assert.ok(near(run.H2!.cur.effDebt, run.H2!.nw.effDebt, 1e-12), 'both pages count the arbitrage funds whole');
  });
  test('H3: funds of funds filed as Hybrid have no split on file: on no row, 3.00 Cr stated', () => {
    expectRows('H3', { effEq: 0.4, effDebt: 0.3, reit: 0, commodity: 0 }, sentence('3.00', '30.00%'));
  });
  test('R2-1 (round 3): on H2 the cash row weighs each fund\'s cash by the debt the Debt row counts for it, on both pages', () => {
    const eqOthers = 4 * 0.007337 + 1 * 0.68916 * 0.00644;
    const shared = 3 * 0.079253 + 2 * 0.334876 * 0.668015 + 1 * 0.31084 * 0.544031;
    const cur = (eqOthers + shared + 0.358703 * 0.131143) / 11;
    const nw = (eqOthers + shared + (0.373828 * 0.131143 - 0.01512554)) / 11;
    assert.ok(near(run.H2!.cur.cash, cur, 1e-6), `current ${run.H2!.cur.cash} (want ${cur})`);
    assert.ok(near(run.H2!.nw.cash, nw, 1e-6), `new ${run.H2!.nw.cash} (want ${nw})`);
    assert.deepEqual([pct(run.H2!.cur.cash), pct(run.H2!.nw.cash)], ['8.50%', '8.38%']);
    // what is left between the pages is ABSL Arbitrage's negative cash row (LT-23), and only that
    assert.ok(near(run.H2!.cur.cash - run.H2!.nw.cash, (0.358703 * 0.131143 - (0.373828 * 0.131143 - 0.01512554)) / 11, 1e-6));
    // never above what the round 2 pages read (8.49% current, 13.20% new: the cash of more debt than the Debt row counts)
    assert.ok(run.H2!.nw.cash < 0.1320 && Math.abs(run.H2!.cur.cash - 0.0849) < 0.0002);
  });
  test('R2-2 (round 3): H4, an AIF under "Others", is on no row and its 1.00 Cr is stated, the same words on both pages', () => {
    const want = 'Holdings with no asset class for the IPS rows: Rs 1.00 Cr (12.50% of the portfolio), on no row.';
    expectRows('H4', { effEq: 0.5, effDebt: 0.375, reit: 0, commodity: 0 }, null);
    for (const side of ['cur', 'nw'] as const) {
      assert.equal(run.H4![side].unclassed, want, side);
      assert.ok(near(sum4(run.H4![side]) + run.H4![side].unclassedCr / 8, 1), `${side}: the four rows + the stated amount = 100%`);
    }
    assert.equal(run.H4!.nw.vmUnclassed, want, 'under the table');
    assert.ok(run.H4!.nw.slideNotes.includes(want) && !run.H4!.nw.screenNotes.includes(want), 'on C-12, and once on the screen');
    for (const id of ['H1a', 'H1b', 'H2', 'H3'] as const) {
      assert.equal(run[id]!.cur.unclassed, null, id); assert.equal(run[id]!.nw.unclassed, null, id);
    }
    assert.equal(unclassedSentence(null), null); assert.equal(unclassedSentence({ cr: 0, share: 0 }), null);
  });
  test('nothing is printed when the amount is zero', () => {
    assert.equal(unsplitSentence(null), null);
    assert.equal(unsplitSentence({ cr: 0, share: 0 }), null);
    assert.equal(run.H2!.cur.cr, 0); assert.equal(run.H2!.nw.cr, 0);
  });
});
