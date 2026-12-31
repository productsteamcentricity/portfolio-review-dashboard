// covers: E-46 E-47 E-48 U-33
// W-178: the AI Analyst's engine on a book small enough to work by hand: the accepted corrections it builds (OD-1 the house
// cap on the mutual-fund book, OD-14 an Exit with no destination retained, OD-19 amounts in full and thresholds as a share of
// the portfolio, OD-35 the unit in the sentences), the draft without an MF Screener data pack (D-026), the pack's ranks joined
// by code, the draft written as plan rows, and D514 (CR-0070): no sale and no purchase of it comes to no unit. The live page's own figures on the sample books are in
// tests/parity/ai-analyst.parity.test.ts. Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaHolding, AiaInput, AiaRefs, AiaTax, AiaTaxPos } from '../../../app/src/engine/ai-analyst/types.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { aiaCompute, EPS_SHARE, NO_PACK_SCORE, TAX_NO_IRR } from '../../../app/src/engine/ai-analyst/plan.ts';
import { aiaRanksFromPack } from '../../../app/src/engine/ai-analyst/inputs.ts';
import { aiaNoUnitOf, aiaOverwriteQuestion, aiaPlanRows } from '../../../app/src/engine/ai-analyst/apply.ts';
import { aiaScreenVM } from '../../../app/src/views/ai-analyst-vm.ts';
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

/** The holdings of a book as a review gives them: units at 10 rupees, but for those of `over`; a client by its label. */
function REVIEW(over: Record<string, { productClass: string; units: number }> = {}, input: AiaInput = book().input): { holdings: Holding[]; clients: { id: never }[] } {
  const from = { sources: [], method: 'test' } as never, clients = [...new Set(input.holdings.map((h) => h.client))];
  const holdings = input.holdings.map((h) => {
    const o = over[h.id];
    return {
      id: h.id, sourceId: 's', rows: [], instrumentName: h.name, clientLabel: h.client, clientId: `cl_${clients.indexOf(h.client) + 1}`, distributorLabel: '', distributorId: 'di_1', accountId: 'ac_1',
      instrument: { productClass: o?.productClass ?? h.pcls, vendorKey: h.name, nameKey: h.name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
      productLabel: h.product, product: h.product, productDefaulted: false, categoryLabel: h.category, assetLabel: h.asset, assetClass: h.asset, amcLabel: h.amcDisplay, liquidity: '',
      folios: [], folioIds: [], mergeGaps: [], inclusion: { status: 'included' }, units: present(o?.units ?? h.cmvCr * 1e6, 'units', from), cmv: present(h.cmvCr, 'cr', from), invested: present(h.invCr, 'cr', from),
    } as unknown as Holding;
  });
  return { holdings, clients: clients.map((_, i) => ({ id: `cl_${i + 1}` as never })) };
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
  });

  test('a cut placed whole in two funds is placed to the paisa: the plan nets to zero, whatever its amounts round to; the fund at its cap stays there', () => {
    const { input, refs } = book(), rounded = new Set<number>();
    for (let k = 0; k < 20; k++) {
      // Beta is half a crore above its cap, 10% of the portfolio; Gamma has room for half of that and Delta takes the rest: k tenths of a paisa more or less each
      const total = 10 + k / 1e9, holdings = [hold('b', B, 'Beta', 1.5), hold('c', C, 'Gamma', 0.75), { ...input.holdings[3]!, cmvCr: total - 2.25 }];
      const inp: AiaInput = { ...input, holdings, totalCMV: total, mfBook: 40, amc: { ...input.amc, rows: input.amc.rows.slice(1) } }, R = aiaCompute(inp, refs);
      const cut = R.recs.find((r) => r.name === B)!, row = aiaPlanRows(R, null).find((r) => r.action === 'Partial Rebalance')!;
      assert.ok(row.action === 'Partial Rebalance' && row.redeem.basis === 'amount');
      assert.deepEqual([cut.destinations.length, Math.round(cut.unfunded * 1e9)], [2, 0]);
      rounded.add(cut.destinations.reduce((sum, d) => sum + Math.round(d.amount * 1e9), 0) - row.redeem.paise);
      const parts = row.destinations.map((d) => (d.share.basis === 'amount' ? d.share.paise : NaN));
      assert.equal(parts.reduce((sum, p) => sum + p, 0), row.redeem.paise, `k ${k}`);
      assert.ok(cut.destinations[0]!.name === C && parts[0]! + 750_000_000 <= 1_000_000_000 + k / 10 + 0.5, `k ${k}: Gamma is filled to a tenth of the portfolio, to the nearest paisa`);
      const review = REVIEW({ b: { productClass: 'MF', units: 12_345.678 }, c: { productClass: 'MF', units: 9_876.543 } }, inp);
      const o = applyScenario({ rows: [{ ...row, id: 'r' as never }] as never, keepUnallocatedAsCash: false }, review.holdings, review.clients);
      assert.ok(o.kind === 'applied');
      assert.equal(o.totals.unallocated, 0, `k ${k}: no paise without a fund`);
    }
    assert.deepEqual([...rounded].sort((a, b) => a - b), [-1, 0, 1], 'the amounts, each rounded, come to a paisa less, as much and a paisa more');
  });

  test('the paisa that rounding leaves goes to the largest fund with room for it; where none has, to the last one placed', () => {
    const rec = book().input.holdings[0]!, member = { id: rec.id, name: A, client: 'Synthetic Client', cmv: 5, plan: '', xirr: null };
    /** Amounts in paise, each with what its caps leave it: a cut of their sum, and the parts of its plan row. */
    const placed = (funds: [amount: number, room?: number][], unplaced = 0): unknown => {
      const destinations = funds.map(([p, room], i) => ({ kind: 'New Addition', name: `Fund ${i}`, amount: p / 1e9, holdingIds: [], ...(room === undefined ? {} : { room: room / 1e9 }) }));
      const release = (funds.reduce((sum, [p]) => sum + p, 0) + unplaced) / 1e9, row = aiaPlanRows({ ok: true, recs: [{ action: 'Partial Rebalance', members: [member], release, destinations, rationale: [] }] } as never, null)[0]!;
      return row.action === 'Partial Rebalance' && row.destinations.map((d) => d.share.basis === 'amount' && d.share.paise);
    };
    // 900.4 + 500.4 + 300.4 = 1,701.2: 1,701 is sold, and the amounts round to 1,700
    assert.deepEqual(placed([[900.4, 0], [500.4, 50], [300.4, 90]]), [900, 501, 300], 'the largest is full');
    assert.deepEqual(placed([[900.4, 0], [500.4, 0.5], [300.4, 90]]), [900, 500, 301], 'half a paisa is no room for one');
    assert.deepEqual(placed([[900.4, 5], [500.4, 50], [300.4, 90]]), [901, 500, 300]);
    assert.deepEqual(placed([[900.4, 0], [500.4, 0], [300.4, 0]]), [900, 500, 301], 'none has room');
    assert.deepEqual(placed([[900.4], [500.4], [300.4]]), [900, 500, 301], 'not known');
    assert.deepEqual(placed([[500.4, 0], [500.4, 50]]), [500, 501], 'two of one size');
    // money without a fund stays so; what rounds past the sale comes off the largest, as before
    assert.deepEqual([placed([[900.4, 5], [500.4, 50]], 40), placed([[900.6, 5], [500.6, 50]])], [[900, 500], [900, 501]]);
  });

  test('the question before a plan with rows is overwritten', () => {
    assert.equal(aiaOverwriteQuestion({ rows: [{} as never, {} as never], keepUnallocatedAsCash: false }), 'The rebalancing plan already has 2 rows.\n\nApplying the AI Analyst draft will overwrite that work.\n\nContinue?');
  });
});

describe('D514 (CR-0070): what comes to no unit is not in the draft', () => {
  const ETF = 'ETF', crore = (v: number): number => Math.round(v * 1e9) / 1e9;
  /** The draft of a book as the app makes it, its plan on the same holdings, and the draft made without asking for the units. */
  const draftOf = (input: AiaInput, refs: AiaRefs, over: Parameters<typeof REVIEW>[0]) => {
    const review = REVIEW(over, input), apply = (P: ReturnType<typeof aiaCompute>) =>
      applyScenario({ rows: aiaPlanRows(P, null).map((r, i) => ({ ...r, id: `row:${i}` })) as never, keepUnallocatedAsCash: false }, review.holdings, review.clients);
    const P = aiaCompute({ ...input, noUnit: aiaNoUnitOf(review) }, refs), bare = aiaCompute(input, refs);
    return { P, plan: apply(P), bare, barePlan: apply(bare) };
  };
  /** Beta is 8 units of an ETF at 1,95,429 rupees: 0.1563432 Crore of 1.5134324, 49,999.60 rupees above the 10% cap. */
  const etf = (): { input: AiaInput; refs: AiaRefs } => {
    const { input, refs } = book();
    const holdings = [hold('b', B, 'Beta', 0.1563432), hold('c', C, 'Gamma', 0.1), { ...input.holdings[3]!, cmvCr: 1.2570892 }];
    return { refs, input: { ...input, holdings, totalCMV: 1.5134324, mfBook: 10, amc: { rows: [{ key: 'beta', amc: 'Beta', pct: 1.56, cmv: 0.1563432 }, { key: 'gamma', amc: 'Gamma', pct: 1, cmv: 0.1 }], notGivenNote: null } } };
  };
  /** `book()` with a mutual-fund book large enough for its houses: Alpha's 3.00 Crore go into Beta (0.30 to its 10% cap), Gamma (0.30) and Delta. */
  const wide = (withD = true): { input: AiaInput; refs: AiaRefs } => {
    const { input, refs } = book('crore', withD);
    return { refs, input: { ...input, mfBook: 40, amc: { ...input.amc, rows: input.amc.rows.map((r) => ({ ...r, pct: (r.cmv / 40) * 100 })) } } };
  };

  test('a cut of less than half of one unit is not made: the holding stays, the figures follow, and the panel says it once', () => {
    const { input, refs } = etf(), { P, plan, bare, barePlan } = draftOf(input, refs, { b: { productClass: ETF, units: 8 } });
    const b = P.recs.find((r) => r.name === B)!, was = bare.recs.find((r) => r.name === B)!;
    assert.deepEqual([was.action, crore(was.release), bare.summary!.sources], ['Partial Rebalance', 0.00499996, 1]);
    assert.ok(barePlan.kind === 'refused' && barePlan.refusals[0]!.reason === 'nothing would be sold', 'the row it would have been');
    assert.deepEqual([b.action, b.release, b.releasePct, b.targetWt, b.unfunded, b.destinations], ['Retain', 0, 0, null, 0, []]);
    assert.equal(b.rationale[0]!.text, 'Retain.');
    assert.deepEqual(b.rationale.filter((x) => x.kind !== 'reason').slice(1).map((x) => x.text), ['A cut to the 10% cap would be \u20b950,000, less than half of one unit (\u20b91,95,429), so nothing is sold.']);
    assert.deepEqual([P.summary!.released, P.summary!.deployed, P.summary!.unfunded, P.summary!.sources, P.summary!.amcAfter], [0, 0, 0, 0, P.summary!.amcBefore]);
    const vm = aiaScreenVM(P, null, 'crore');
    assert.ok(vm.kind === 'draft');
    assert.equal(vm.noUnits, `${B}: the draft's cut of \u20b950,000 is less than half of one unit (\u20b91,95,429), so nothing is sold.`);
    assert.deepEqual([vm.kpis[0], vm.boxes.map((x) => x.n), vm.empty], [{ value: '\u20b90.00 Cr', label: 'released across 0 holdings' }, [0, 0, 2, 0, 0],
      'No other holding meets the criteria for an exit or a partial rebalance. All 2 assessed holdings are retained in full.']);
    assert.ok(plan.kind === 'applied' && plan.rows.length === P.recs.length && plan.totals.released === 0);
    // the same cut of units at 10 rupees is made, and nothing is said
    const small = draftOf(input, refs, { b: { productClass: ETF, units: 156_343.2 } });
    assert.deepEqual(small.P, small.bare);
    const same = aiaScreenVM(small.P, null, 'crore');
    assert.ok(same.kind === 'draft' && same.noUnits === null && small.plan.kind === 'applied');
  });

  test('an index fund with no view of it, a little above the cap, stays too: its sentence no longer says that it is trimmed', () => {
    const { input, refs } = etf(), name = 'Synthetic Index Fund';
    const at = { ...input, holdings: input.holdings.map((h) => (h.id === 'b' ? { ...h, name, perfKey: null, category: 'Index', xirrFrac: null, bmxirrFrac: null } : h)) };
    const { P, bare } = draftOf(at, refs, { b: { productClass: ETF, units: 8 } }), clause = (R: typeof P) => R.recs.find((r) => r.name === name)!.rationale.find((x) => x.text.startsWith('Only '))!.text;
    assert.match(clause(bare), / all the same, so the holding is trimmed to the cap\.$/);
    assert.match(clause(P), /The 10% weight cap applies to an index fund or ETF all the same\.$/);
    const vm = aiaScreenVM(P, null, 'crore');
    assert.ok(vm.kind === 'draft' && vm.empty!.endsWith('All 1 assessed holdings are retained in full.'));
  });

  test('a purchase that pays for no unit is not made: its money is unplaced, the other funds keep theirs', () => {
    const { input, refs } = wide(), { P, plan, bare, barePlan } = draftOf(input, refs, { b: { productClass: ETF, units: 2 } }), a = P.recs.find((r) => r.name === A)!;
    const to = (r: typeof a) => r.destinations.map((d) => [d.name, crore(d.amount)]);
    assert.deepEqual(to(bare.recs.find((r) => r.name === A)!), [[B, 0.3], [C, 0.3], [D, 1]]);
    assert.ok(barePlan.kind === 'refused' && barePlan.refusals[0]!.unit!.fund!.name === B);
    assert.deepEqual([a.action, to(a), crore(a.unfunded)], ['Exit', [[C, 0.3], [D, 1]], 1.7]);
    assert.deepEqual([P.summary!.released, crore(P.summary!.deployed), crore(P.summary!.unfunded), P.summary!.destinations], [3, 1.3, 1.7, 1]);
    assert.deepEqual(a.rationale.filter((x) => x.kind === 'constraint').map((x) => x.text), [`\u20b930,00,000 for ${B} is less than one unit (\u20b935,00,000), so nothing is bought.`,
      '\u20b91.40 Cr of this release could not be placed: every eligible destination is at its 10% fund cap or its AMC is at the 20% cap. It is left uninvested rather than forced past a limit.']);
    const vm = aiaScreenVM(P, null, 'crore');
    assert.ok(vm.kind === 'draft' && vm.noUnits === `${B}: the draft's purchase of \u20b930,00,000 is less than one unit (\u20b935,00,000), so nothing is bought.`);
    assert.ok(plan.kind === 'applied' && plan.totals.unallocated === 1_700_000_000 && plan.unspent === 0);
  });

  test('OD-14: an Exit whose only fund it would pay for no unit of has no destination, and is retained', () => {
    const { input, refs } = wide(false), only = { ...input, holdings: input.holdings.map((h) => (h.id === 'c' ? { ...h, pcls: 'PMS' } : h)) };
    const { P, plan } = draftOf(only, refs, { b: { productClass: ETF, units: 2 } }), a = P.recs.find((r) => r.name === A)!;
    assert.deepEqual([a.action, a.release, a.unfunded, P.summary!.exits, P.summary!.released], ['Retain', 0, 0, 0, 0]);
    assert.deepEqual(a.rationale.filter((x) => x.kind === 'constraint').map((x) => x.text), [a.degraded, `\u20b930,00,000 for ${B} is less than one unit (\u20b935,00,000), so nothing is bought.`]);
    assert.ok(plan.kind === 'applied' && plan.totals.released === 0);
  });

  test('two clients share a purchase: each part has to pay for a unit', () => {
    const { input, refs } = wide(false), half = (id: string, client: string): AiaHolding => ({ ...input.holdings[0]!, id: id as HoldingId, client, cmvCr: 1.5, invCr: 1.2, glCr: 0.3 });
    // Beta, 4 units at 19,00,000: 0.24 Crore to its cap, 12,00,000 of each client
    const both = { ...input, holdings: [half('a', 'Synthetic Client'), half('a2', 'Second Client'), { ...input.holdings[1]!, cmvCr: 0.76 }, input.holdings[2]!, { ...input.holdings[3]!, cmvCr: 5.54 }] };
    const { P, plan } = draftOf(both, refs, { b: { productClass: ETF, units: 4 } }), a = P.recs.find((r) => r.name === A)!, vm = aiaScreenVM(P, null, 'crore');
    assert.deepEqual([a.merged, a.action, a.destinations.map((d) => d.name)], [true, 'Exit', [C]]);
    assert.ok(vm.kind === 'draft' && vm.noUnits === `${B}: the draft's purchase of \u20b924,00,000 is less than one unit (\u20b919,00,000) for each client, so nothing is bought.`);
    assert.ok(plan.kind === 'applied');
  });

  test('a book of funds alone: the draft that asks is the draft that does not, to the byte, over 500 books with awkward units', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { input, refs } = book(), over: Record<string, { productClass: string; units: number }> = {};
      const holdings = input.holdings.map((h, i) => ({ ...h, cmvCr: ((seed * (i + 3) * 7919) % 9973 + 200) / 3000 }));
      holdings.forEach((h, i) => { over[h.id] = { productClass: h.pcls, units: Math.round((h.cmvCr * 1e10) / (11.37 + ((seed * (i + 1) * 104729) % 480000) / 100)) / 1000 }; });
      const { P, bare } = draftOf({ ...input, holdings, totalCMV: holdings.reduce((sum, h) => sum + h.cmvCr, 0), mfBook: 5 + (seed % 30) }, refs, over);
      assert.equal(JSON.stringify(P), JSON.stringify(bare), `seed ${seed}`);
    }
  });

  test('2,000 generated books: the plan of a draft is never refused, and the panel counts the rows that are written; without asking, many are', () => {
    let refused = 0, sales = 0, purchases = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      let x = seed * 7919;
      const next = (n: number): number => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
      const { input, refs } = book(), names = [A, B, C, D], over: Record<string, { productClass: string; units: number }> = {};
      const holdings = names.flatMap((name, i) => Array.from({ length: 1 + next(2) }, (_, k) => {
        const id = `${'abcd'[i]}${k}`, cmv = (1 + next(300)) / 1000;
        if (next(4) > 0) over[id] = { productClass: ETF, units: 1 + next(6) };
        return hold(id, name, name.split(' ')[0]!, cmv, { client: next(3) === 0 ? 'Second Client' : 'Synthetic Client', xirrFrac: next(2) ? 0.05 : 0.15 });
      })).concat(hold('p', P, '', (1 + next(900)) / 1000, { perfKey: null, mfBook: false, product: 'PMS', pcls: 'PMS', amcKey: '', xirrFrac: null, bmxirrFrac: null }));
      const totalCMV = holdings.reduce((sum, h) => sum + h.cmvCr, 0), mfBook = 1 + next(40);
      const rows = names.map((name) => { const amc = name.split(' ')[0]!, cmv = holdings.filter((h) => h.name === name).reduce((sum, h) => sum + h.cmvCr, 0); return { key: amc.toLowerCase(), amc, pct: (cmv / mfBook) * 100, cmv }; });
      const r = draftOf({ ...input, holdings, totalCMV, mfBook, amc: { rows, notGivenNote: null } }, refs, over), sm = r.P.summary!;
      assert.ok(r.plan.kind === 'applied', `seed ${seed}: ${JSON.stringify(r.plan)}`);
      if (r.barePlan.kind === 'refused') refused++;
      const none = r.P.recs.flatMap((q) => q.noUnits ?? []), moving = r.P.recs.filter((q) => q.action !== 'Retain');
      sales += none.filter((q) => q.side === 'sale').length;
      purchases += none.filter((q) => q.side === 'purchase').length;
      assert.deepEqual([sm.sources, sm.exits], [moving.length, moving.filter((q) => q.action === 'Exit').length], `seed ${seed}`);
      assert.ok(Math.abs(sm.released - sm.deployed - sm.unfunded) < 1e-9, `seed ${seed}: released less placed less unplaced`);
      assert.equal(crore(sm.released), crore(moving.reduce((sum, q) => sum + q.release, 0)), `seed ${seed}`);
      if (none.length === 0) assert.deepEqual(r.P, r.bare, `seed ${seed}: nothing else changes`);
    }
    assert.ok(refused > 100 && sales > 100 && purchases > 20, `${refused} plans refused without asking; ${sales} sales, ${purchases} purchases left out`);
  });
});
