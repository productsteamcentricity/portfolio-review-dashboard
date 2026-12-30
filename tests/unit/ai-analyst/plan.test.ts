// covers: E-46 E-47 E-48 U-33
// W-178: the AI Analyst's engine on a book small enough to work by hand: the accepted corrections it builds (OD-1 the house
// cap on the mutual-fund book, OD-14 an Exit with no destination retained, OD-19 amounts in full and thresholds as a share of
// the portfolio, OD-35 the unit in the sentences), the draft without an MF Screener data pack (D-026), the pack's ranks joined
// by code, and the draft written as plan rows. The live page's own figures on the sample books are in
// tests/parity/ai-analyst.parity.test.ts. Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaHolding, AiaInput, AiaRefs, AiaTax, AiaTaxPos } from '../../../app/src/engine/ai-analyst/types.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { aiaCompute, EPS_SHARE, NO_PACK_SCORE, TAX_NO_IRR } from '../../../app/src/engine/ai-analyst/plan.ts';
import { aiaRanksFromPack } from '../../../app/src/engine/ai-analyst/inputs.ts';
import { aiaOverwriteQuestion, aiaPlanOf, aiaPlanRows } from '../../../app/src/engine/ai-analyst/apply.ts';
import { applyScenario } from '../../../app/src/engine/scenario.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import { screenerPackFiles } from '../../fixtures/make-screener-pack.ts';

const hold = (id: string, name: string, amc: string, cmv: number, o: Partial<AiaHolding> = {}): AiaHolding => ({
  id: id as HoldingId, name, client: 'Synthetic Client', perfKey: name, cmvCr: cmv, invCr: cmv * 0.8, glCr: cmv * 0.2, xirrFrac: 0.15, bmxirrFrac: 0.10,
  amcDisplay: amc, amcKey: amc.toLowerCase(), mfBook: true, product: 'Mutual Funds', asset: 'Equity', category: 'Flexi Cap', pcls: 'MF', ...o,
});
const A = 'Alpha Flexi Cap Fund', B = 'Beta Flexi Cap Fund', C = 'Gamma Flexi Cap Fund', D = 'Delta Flexi Cap Fund', P = 'Synthetic PMS Strategy';

/** A 10 Cr book: Alpha 3.0 (weak on every fund signal), Beta 0.7 and Gamma 0.7 (strong), a 5.6 Cr PMS outside the mutual-fund
 * book; the mutual-fund book is 4.4 Cr. Delta, not held, ranks 1 of 10. */
function book(unit: AiaInput['unit'] = 'crore', withD = true): { input: AiaInput; refs: AiaRefs } {
  const holdings = [
    hold('a', A, 'Alpha', 3.0, { xirrFrac: 0.05 }), hold('b', B, 'Beta', 0.7), hold('c', C, 'Gamma', 0.7),
    hold('p', P, '', 5.6, { perfKey: null, mfBook: false, product: 'PMS', pcls: 'PMS', amcKey: '', xirrFrac: null, bmxirrFrac: null }),
  ];
  const sheet = 'Flexi Cap Fund';
  const refs: AiaRefs = {
    FUND_RANKS: { [A]: { cat: 'Flexi Cap', rank: 9, of: 10, score: 20, status: 'Ranked' }, [B]: { cat: 'Flexi Cap', rank: 1, of: 10, score: 95, status: 'Ranked' },
      [C]: { cat: 'Flexi Cap', rank: 2, of: 10, score: 92, status: 'Ranked' }, ...(withD ? { [D]: { cat: 'Flexi Cap', rank: 1, of: 10, score: 90, status: 'Ranked' } } : {}) },
    FUND_RANKS_META: { cycle: '2026-11-15', listed: 4, ranked: 4 },
    MF_PERF: { [A]: { sheet, inception: '2015-04-01', r: { '3Y': 5, '5Y': 5 } }, [B]: { sheet, inception: '2015-04-01', r: { '3Y': 20, '5Y': 20 } }, [C]: { sheet, inception: '2015-04-01', r: { '3Y': 20, '5Y': 20 } }, [D]: { sheet, inception: '2015-04-01', r: { '3Y': 15, '5Y': 15 } } },
    MF_RISK: { [A]: { cat: 'Flexi Cap', sharpe: 0.1, sortino: 0.1, alpha: -2 }, [B]: { cat: 'Flexi Cap', sharpe: 1.5, sortino: 1.5, alpha: 3 }, [C]: { cat: 'Flexi Cap', sharpe: 1.5, sortino: 1.5, alpha: 3 } },
    FUND_MGR: {}, FUND_MGR_META: { asOf: '2026-08-31' },
    vintages: { ranks: '15 Nov 2026', fmgr: '31 Aug 2026', performance: '15 Dec 2026', analytics: '30 Nov 2026', risk: '30 Nov 2026' },
  };
  const input: AiaInput = {
    holdings, totalCMV: 10, mfBook: 4.4, overlap: null, tax: null, unit, packLoaded: true,
    amc: { rows: [{ key: 'alpha', amc: 'Alpha', pct: 3.0 / 4.4 * 100, cmv: 3.0 }, { key: 'beta', amc: 'Beta', pct: 0.7 / 4.4 * 100, cmv: 0.7 }, { key: 'gamma', amc: 'Gamma', pct: 0.7 / 4.4 * 100, cmv: 0.7 }], notGivenNote: null },
  };
  return { input, refs };
}

/** The holdings of `book()` as a review gives them: units at 10 rupees, but for those of `over`. */
function REVIEW(over: Record<string, { productClass: string; units: number }> = {}): { holdings: Holding[]; clients: { id: never }[] } {
  const from = { sources: [], method: 'test' } as never;
  const holdings = book().input.holdings.map((h) => {
    const o = over[h.id];
    return {
      id: h.id, sourceId: 's', rows: [], instrumentName: h.name, clientLabel: h.client, clientId: 'cl_1', distributorLabel: '', distributorId: 'di_1', accountId: 'ac_1',
      instrument: { productClass: o?.productClass ?? h.pcls, vendorKey: h.name, nameKey: h.name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
      productLabel: h.product, product: h.product, productDefaulted: false, categoryLabel: h.category, assetLabel: h.asset, assetClass: h.asset, amcLabel: h.amcDisplay, liquidity: '',
      folios: [], folioIds: [], mergeGaps: [], inclusion: { status: 'included' }, units: present(o?.units ?? h.cmvCr * 1e6, 'units', from), cmv: present(h.cmvCr, 'cr', from), invested: present(h.invCr, 'cr', from),
    } as unknown as Holding;
  });
  return { holdings, clients: [{ id: 'cl_1' as never }] };
}

describe('W-178: the draft on a book worked by hand', () => {
  test('Alpha exits on three faults; OD-1: the house cap on the 4.4 Cr mutual-fund book stops Beta and Gamma, Delta takes 0.88 Cr', () => {
    const { input, refs } = book();
    const R = aiaCompute(input, refs);
    assert.ok(R.ok);
    const a = R.recs.find((r) => r.name === A)!;
    // score 9 of 10 (90th percentile) red; perf: XIRR 5 vs 10 (gap -5pp) and 3Y/5Y 5 vs the median 15 of (5, 20, 20)... red;
    // risk 0.1/0.1/-2 under the medians 1.5/1.5/3 red; weight 30% red; impact red (68.18% of the book in Alpha): composite 0
    assert.deepEqual(a.signals.map((s) => s.verdict), ['red', 'red', 'red', 'na', 'na', 'red', 'na', 'red']);
    assert.deepEqual([a.composite, a.assessed, a.conviction, a.action, a.release], [0, 5, 3, 'Exit', 3]);
    // OD-1: Beta holds 0.7 / 4.4 = 15.91% of the book: room to 20% is 0.18 Cr, under the 2% floor of 0.2 Cr: no top-up.
    // Delta: a new house, room 20% of 4.4 = 0.88 Cr, under its 1.0 Cr fund headroom: 0.88 Cr. (On the whole 10 Cr, as the
    // live page measures it, Beta and Gamma would each take 0.3 Cr.)
    assert.deepEqual(a.destinations.map((d) => [d.kind, d.name, Math.round(d.amount * 1e9)]), [['New Addition', D, 880_000_000]]);
    assert.equal(Math.round(a.unfunded * 1e9), 2_120_000_000);
    const sm = R.summary!;
    const cr = (v: number): number => Math.round(v * 1e9) / 1e9;
    assert.deepEqual([cr(sm.released), cr(sm.deployed), cr(sm.unfunded), sm.sources, sm.destinations, sm.exits, sm.fundsBefore, sm.fundsAfter], [3, 0.88, 2.12, 1, 1, 1, 4, 4]);
    // the largest house: Alpha 68.18% of the book before; after, Delta's 0.88 / 4.4 = 20.00% (Alpha 0, Beta and Gamma 15.91)
    assert.deepEqual([sm.amcBefore, sm.amcBeforeWho, sm.amcAfter], [68.18, 'Alpha', 20]);
    // the impact evidence moves on the book too: 68.18% less 3.0 / 4.4 = 0.00% (the live page: 68.18 - 30 = 38.18)
    // the weight after the plan's own amount: an Exit leaves 0.00% (the live page writes the 10% cap)
    assert.equal(a.rationale.at(-1)!.text, 'Expected effect: weight 30.00% → 0.00%; AMC concentration 68.18% → 0.00%.');
    assert.equal(a.rationale[0]!.text, 'Redeem 100% (100.0% of the holding).');
    assert.ok(a.rationale.some((x) => x.text.startsWith(`₹0.88 Cr opens a position in ${D}. That fund ranks 1 of 10 in Flexi Cap on a Centricity score of 90.00/100`)));
    assert.ok(a.rationale.some((x) => x.text.startsWith('₹2.12 Cr of this release could not be placed')));
    // the PMS: assessed on weight and impact only (2 of 8): listed, never given a recommendation
    assert.deepEqual(R.notAssessed.map((x) => [x.name, x.assessed, x.reason]), [[P, 2, 'Assessed on only 2 of 8 signals — no fund score, performance, risk-reward data.']]);
  });

  test('OD-14: without Delta, the Exit has no funded destination and is retained, with a note', () => {
    const { input, refs } = book('crore', false);
    const R = aiaCompute(input, refs);
    const a = R.recs.find((r) => r.name === A)!;
    assert.deepEqual([a.action, a.release, a.destinations.length, a.unfunded], ['Retain', 0, 0, 0]);
    assert.match(a.degraded!, /so the holding is retained\.$/);
    assert.ok(a.rationale.some((x) => x.kind === 'constraint' && x.text === a.degraded));
    assert.deepEqual([R.summary!.released, R.summary!.sources, R.summary!.exits], [0, 0, 0]);
  });

  test('OD-19 and OD-35: a Lakh book writes its amounts in Lakh; a 5 L book trims 0.10 L that the live 0.004 Cr threshold drops', () => {
    const lakh = aiaCompute(book('lakh').input, book('lakh').refs);
    const a = lakh.recs.find((r) => r.name === A)!;
    assert.ok(a.rationale.some((x) => x.text.startsWith(`₹88.00 L opens a position in ${D}.`)));
    assert.ok(a.rationale.some((x) => x.text.startsWith('₹212.00 L of this release could not be placed')));
    // 5 L (0.05 Cr): Beta at 12% with a composite of 100 is trimmed to its 10% target: 2% of 0.05 Cr = 0.001 Cr = 0.10 L.
    // The live page retains it (0.001 < 0.004 Cr); here the threshold is 0.01% of the book, 0.000005 Cr.
    const { refs } = book();
    const small: AiaInput = {
      holdings: [hold('b', B, 'Beta', 0.006), hold('c', C, 'Gamma', 0.044)], totalCMV: 0.05, mfBook: 0.05, overlap: null, tax: null, unit: 'lakh', packLoaded: true,
      amc: { rows: [{ key: 'beta', amc: 'Beta', pct: 12, cmv: 0.006 }, { key: 'gamma', amc: 'Gamma', pct: 88, cmv: 0.044 }], notGivenNote: null },
    };
    const S = aiaCompute(small, refs);
    assert.equal(S.eps, 0.05 * EPS_SHARE);
    const b = S.recs.find((r) => r.name === B)!;
    assert.equal(b.action, 'Partial Rebalance');
    assert.equal(Math.round(b.release * 1e9), 1_000_000);
    assert.equal(b.rationale[0]!.text, 'Reduce by ₹0.10 L (16.7% of the holding, taking it from 12.00% to 10.00% of the portfolio).');
  });

  test('D-026: without a pack the Fund Score is not assessed (with its reason) and no new fund is proposed', () => {
    const { input, refs } = book();
    const R = aiaCompute({ ...input, packLoaded: false }, { ...refs, FUND_RANKS: {}, FUND_RANKS_META: null });
    for (const r of R.recs) assert.deepEqual([r.signals[0]!.verdict, r.signals[0]!.text], ['na', NO_PACK_SCORE]);
    assert.ok(!R.recs.some((r) => r.destinations.some((d) => d.kind === 'New Addition')));
    assert.ok(R.caveats.some((c) => c.startsWith('MF Screener data pack not loaded: no holding is assessed on the Fund Score')));
  });
});

describe('W-182: the Tax signal on the Taxation section\'s lot records, every branch of the live aiaSigTax', () => {
  const pos = (id: string, o: Partial<AiaTaxPos> = {}): AiaTaxPos => ({ holdingId: id, splitPart: false, notSplit: null, usual: false, catAssumed: false, catRuled: false,
    gfLots: 0, ltCmv: 0, stCmv: 0, lockedCmv: 0, ltGain: null, stGain: null, cls: 'Equity MF', ...o });
  const taxOf = (T: AiaTax | null, name: string, unit: AiaInput['unit'] = 'crore') => {
    const { input, refs } = book(unit);
    return aiaCompute({ ...input, tax: T }, refs).recs.find((r) => r.name === name)!.signals.find((s) => s.id === 'tax')!;
  };
  test('long term, short term, locked, pre-2018 lots and the usual bucket; a holding split at 1 Apr 2023 counted once', () => {
    // Alpha 3.00 Cr: 2.40 long, 0.60 short (a 0.05 Cr short-term gain): 80% long term, green
    const a = taxOf({ positions: [pos('a', { ltCmv: 2.4, stCmv: 0.6, stGain: 0.05, ltGain: 0.4 })], unmapped: [], unreconciled: [] }, A);
    assert.deepEqual([a.verdict, a.weight, a.text], ['green', 7, '₹2.40 Cr of this holding is long term and ₹0.60 Cr short term; selling the short-term portion would crystallise ₹0.05 Cr at short-term rates.']);
    // Beta 0.70 Cr split in two records: 0.20 long + 0.10 short, then 0.30 locked ELSS, 2 pre-2018 lots, usual bucket:
    // 0.20 / 0.60 = 33.33% long, amber; one holding (no lots count); in Lakh (OD-35)
    const b = taxOf({ positions: [pos('b', { ltCmv: 0.2, stCmv: 0.1, gfLots: 2, usual: true }), pos('b', { splitPart: true, lockedCmv: 0.3, stGain: -0.01 })], unmapped: [], unreconciled: [] }, B, 'lakh');
    assert.equal(b.verdict, 'amber');
    assert.deepEqual([(b.evidence as Record<string, unknown>).ltShare, (b.evidence as Record<string, unknown>).lots], [33.33, undefined]);
    assert.equal(b.text, '₹20.00 L of this holding is long term and ₹10.00 L short term; selling the short-term portion would crystallise -₹1.00 L at short-term rates; ₹30.00 L is ELSS still inside its lock-in and cannot be sold yet; lots bought before 1 Feb 2018 are measured on actual cost, without the 31 Jan 2018 grandfathered cost, so the long-term gain and tax may be overstated; its tax class is the usual bucket per the tax reckoner; confirm with the fund house.');
  });
  test('no history, no tax class (with its reason), not reconciled, and the three not-split kinds: not assessed, with the live words', () => {
    assert.equal(taxOf(null, A).text, TAX_NO_IRR);
    assert.equal(taxOf({ positions: [], unmapped: [], unreconciled: [] }, A).text, TAX_NO_IRR);
    const only = (T: AiaTax) => taxOf(T, A);
    assert.equal(only({ positions: [pos('b')], unmapped: [{ holdingId: 'a', reason: 'Synthetic reason.' }], unreconciled: [] }).text, 'No tax class is applied to this holding, so its long- and short-term split is not shown. Synthetic reason.');
    assert.equal(only({ positions: [pos('b')], unmapped: [], unreconciled: [{ holdingId: 'a' }] }).text, 'This holding could not be reconciled to a lot history, so its long- and short-term split is not known.');
    const ns = (k: AiaTaxPos['notSplit'], o: Partial<AiaTaxPos> = {}) => only({ positions: [pos('a', { notSplit: k, ...o })], unmapped: [], unreconciled: [] });
    assert.match(ns('fundLevel').text, /^A Category III AIF is taxed inside the fund/);
    assert.match(ns('fundLevel', { catRuled: true }).text, /^This AIF is called a Listed AIF, so it is treated as Category III; confirm the category against the AIF's statement\. A Category III AIF/);
    assert.match(ns('passThrough', { catAssumed: true }).text, /^The file does not state Category I, II or III for this AIF, so it is treated as Category I or II; confirm the category against the AIF's statement\. A Category I or II AIF passes/);
    assert.match(ns('pms').text, /^A PMS holds securities in the investor's own demat account/);
    for (const k of ['fundLevel', 'passThrough', 'pms'] as const) assert.equal(ns(k).verdict, 'na');
  });
});

describe('W-178: the pack\'s ranks, and the draft as plan rows', () => {
  test('ranks are joined by the exact AMFI code; the score fraction is read as a number out of 100', () => {
    const files = screenerPackFiles();
    const pack = { summary: { cycle: '2026-04-15' } as never, files: [...files].map(([name, bytes]) => ({ name: name.replace(/^[^/]+\//, ''), bytes, sha256: '', records: null })), validationReport: null };
    const r = aiaRanksFromPack(pack, { 'Synthetic Name Two': '700002', 'Not In Pack': '999999' })!;
    assert.deepEqual(Object.keys(r.ranks), ['Synthetic Name Two']);
    const x = r.ranks['Synthetic Name Two']!;
    assert.deepEqual([x.rank, x.cat, x.status], [2, 'Fixture Flexi Cap', 'scored']);
    assert.equal(Math.round(x.score! * 100) / 100, 51);
    assert.deepEqual([r.listed, r.ranked], [1, 1]);
  });

  test('one row per assessed holding; amounts in whole paise; the Exit\'s destination as an amount; Retain rows kept', () => {
    const { input, refs } = book();
    const R = aiaCompute(input, refs);
    const rows = aiaPlanRows(R, null);
    assert.equal(rows.length, R.recs.length);
    const exit = rows.find((r) => r.action === 'Exit')!;
    assert.ok(exit.action === 'Exit');
    assert.deepEqual(exit.destinations.map((d) => [d.fund.kind, d.share]), [['typed', { basis: 'amount', paise: 880_000_000 }]]);
    assert.equal(exit.client, 'combined');
    assert.ok(!exit.rationale.includes('opens a position'), 'the destination clauses stay on the AI Analyst');
    assert.equal(aiaOverwriteQuestion({ rows: [], keepUnallocatedAsCash: false }), null);
    assert.deepEqual(aiaPlanOf(R, null, REVIEW()), { rows, left: [] }, 'nothing is left out of a draft whose sales all come to units');
  });

  test('D507: a sale of no whole unit and a proposed fund that buys none are left out and named; the rest is written, and the plan applies', () => {
    const { input, refs } = book();
    const R = aiaCompute(input, refs);
    const alpha = R.recs.find((r) => r.name === A)!, beta = R.recs.find((r) => r.name === B)!;
    const into = (name: string, id: string | null, amount: number) => ({ ...alpha.destinations[0]!, kind: id ? 'Top-Up' as const : 'New Addition' as const, name, amount, holdingIds: id ? [id as HoldingId] : [] });
    // Beta is a listed fund of 7 units at 10,00,000 rupees here: 3,00,000 of it is none; Alpha's 3.00 Crore go into Beta (4,00,000: none), Gamma and Delta
    const draft = { ...R, recs: R.recs.map((r) => (r.name === A ? { ...r, destinations: [into(B, 'b', 0.04), into(C, 'c', 1), into(D, null, 0.5)] }
      : r.name === B ? { ...r, action: 'Partial Rebalance' as const, release: 0.03, destinations: [] } : r)) };
    const review = REVIEW({ b: { productClass: 'ETF', units: 7 } });
    const { rows, left } = aiaPlanOf(draft, null, review);
    // Beta first: no money can go into it while a row sells it
    assert.deepEqual(left.map((x) => [x.name, x.refusal.reason, x.refusal.unit]), [
      [B, 'nothing would be sold', { step: 1, paise: 100_000_000 }], [A, 'nothing would be bought', { step: 1, paise: 100_000_000, fund: { name: B, at: 0 } }],
    ]);
    assert.equal(beta.action, 'Retain');
    assert.deepEqual([rows.length, rows.some((r) => 'holdingIds' in r && r.holdingIds.includes('b' as HoldingId))], [draft.recs.length - 1, false]);
    const exit = rows.find((r) => r.action === 'Exit')!;
    assert.deepEqual('destinations' in exit ? exit.destinations.map((d) => d.share) : null, [{ basis: 'amount', paise: 1_000_000_000 }, { basis: 'amount', paise: 500_000_000 }]);
    const o = applyScenario({ rows: rows.map((r, i) => ({ ...r, id: `row:${i}` })) as never, keepUnallocatedAsCash: false }, review.holdings, review.clients);
    assert.ok(o.kind === 'applied' && o.totals.unallocated === 1_500_000_000, 'what the fund left out was to take is not yet allocated');
  });

  test('the question before a plan with rows is overwritten', () => {
    assert.equal(aiaOverwriteQuestion({ rows: [{} as never, {} as never], keepUnallocatedAsCash: false }), 'The rebalancing plan already has 2 rows.\n\nApplying the AI Analyst draft will overwrite that work.\n\nContinue?');
  });
});
