// covers: CR-0020 (ticket W206) legacy adapter: the current page's model to the shared engine's facts, gaps named, nothing estimated
// W-206: known answers of the legacy adapter on a hand-made model of the current page (computeReview's shape), and the same
// facts from the committed bundle (tools/patches/assets) as from the TypeScript source, so the page runs this code.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { allocationRows, engineScopeKey, legacyFactsOf, legacyDateIso, type LegacyFactsInput } from '../../../app/src/insights/legacy-adapter.ts';
import { allocationBasisOf, allocationShares } from '../../../app/src/engine/ips.ts';
import { runInsights, printPage } from '../../../app/src/insights/index.ts';
import { REPO } from '../../helpers/sheetjs.ts';

const EQ = {
  'Alpha Flexi Cap Fund-Reg(G)': { mcap: { 'Large Cap': 70, 'Mid Cap': 30 }, sector: { Bank: 40, IT: 60 }, stocks: [['HDFC Bank Ltd.', 30, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['TREPS', 5, ''], ['Zeta Ltd.', 25, 'Mid Cap']] },
  'Beta Large Cap Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { Bank: 50, IT: 50 }, stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 50, 'Large Cap']] },
};
const h = (o: Record<string, unknown>) => ({ client: 'Client A', distributor: 'Centricity', asset: 'Equity', product: 'Mutual Funds', pcls: 'MF', mfBook: true, perfSrc: 'MF', amcDisplay: 'Alpha', ...o });
function model(): Record<string, unknown> {
  return {
    totalCMV: 10,
    holdings: [
      h({ name: 'Alpha Flexi Cap Fund-Reg(G)', category: 'Flexi Cap Fund', cmvCr: 4, invCr: 3, eqKey: 'Alpha Flexi Cap Fund-Reg(G)', perfKey: 'Alpha Flexi Cap Fund-Reg(G)', xirrFrac: 0.12, bmxirrFrac: 0.1, purchaseDate: '16 Jan 2023', days: 1000 }),
      h({ name: 'Beta Large Cap Fund-Reg(G)', category: 'Large Cap Fund', cmvCr: 3, eqKey: 'Beta Large Cap Fund-Reg(G)', perfKey: 'Beta Large Cap Fund-Reg(G)', amcDisplay: 'Beta' }),
      h({ name: 'Gamma PMS', category: 'Multi Cap', product: 'PMS', pcls: 'PMS', perfSrc: 'PMS', mfBook: false, cmvCr: 2, perfKey: 'Gamma PMS', amcDisplay: '' }),
      h({ name: 'Infosys Ltd.', category: 'Large Cap', product: 'Direct Equity', directEquity: true, heldShare: true, mfBook: false, perfSrc: null, cmvCr: 1, stockInfo: ['Large Cap', 'IT'] }),
    ],
    overlap: { eligible: true, funds: ['Alpha Flexi Cap Fund-Reg(G)', 'Beta Large Cap Fund-Reg(G)'], matrix: [[100, 70], [70, 100]] },
    equityAnalytics: { hasData: true, exposureCr: 8, totalStockCount: 5, uniqueStockCount: 3, mcap: [{ k: 'Large Cap', pct: 85 }], funds: [{ name: 'a', cmv: 7 }, { name: 'b', cmv: 1 }],
      excluded: [{ name: 'Gamma PMS', cmv: 2, reason: 'No PMS analytics data for this scheme' }], allPct: { sectors: { IT: 55, Bank: 45 }, stocks: { 'Infosys Ltd.': 40, 'HDFC Bank Ltd.': 35 } } },
    debtAnalytics: { hasData: false, excluded: [] },
    amc: { mfTotal: 7, rows: [{ amc: 'Alpha', key: 'alpha', cmv: 4, pct: 57.14, breach: true }, { amc: 'Beta', key: 'beta', cmv: 3, pct: 42.86, breach: true }] },
    performance: { regularList: [{ key: 'Equity MF (as on 30 Sep 2026)', rows: [
      { type: 'sub', label: 'Diversified Funds' }, { type: 'fund', key: 'Alpha Flexi Cap Fund-Reg(G)', r: { '1Y': 5, '3Y': 10, '5Y': 12 } }, { type: 'bench', label: 'Nifty 500 - TRI', r: { '1Y': 6, '3Y': 12, '5Y': 13 } },
      { type: 'sub', label: 'Large Cap Funds' }, { type: 'fund', key: 'Beta Large Cap Fund-Reg(G)', r: { '1Y': 8 } }, { type: 'bench', label: 'Nifty 100 - TRI', r: { '1Y': 7 } }] },
      { key: 'PMS', rows: [{ type: 'fund', key: 'Gamma PMS', r: { '1Y': 1 } }, { type: 'bench', label: 'Nifty 500 - TRI', r: { '1Y': 9 } }] }] },
    irr: null,
  };
}
const ROWS: LegacyFactsInput['ips'] = {
  profileIdx: 2, profs: ['C', 'MC', 'Balanced', 'MA', 'A'],
  rows: [['Asset Class', 'Asset Type', 'Equity', ['0-20%', '20-40%', '40-60%', '60-80%', '80-100%'], 'effEq', 'pct'],
    [null, null, 'Single Stock', ['0-10%', '0-10%', '0-10%', '0-10%', '0-10%'], 'snStock', 'pct'], [null, null, 'Single Scheme', ['0-10%', '0-10%', '0-10%', '0-10%', '0-20%'], 'snScheme', 'pct'],
    [null, null, 'Single Issuer', ['0-10%', '0-15%', '0-15%', '0-15%', '0-20%'], 'snIssuer', 'pct'], [null, null, 'Single Sector', ['0-35%', '0-35%', '0-35%', '0-35%', '0-35%'], 'snSector', 'pct'],
    [null, null, 'Single AMC', ['0-25%', '0-25%', '0-25%', '0-25%', '0-25%'], 'snAMC', 'pct'], [null, 'Portfolio Cost', 'Portfolio Cost', ['Max 50 bps', 'Max 60 bps', 'Max 75 bps', 'Max 90 bps', 'Max 110 bps'], 'portCost', 'bps']],
  actuals: { effEq: 0.8, snStock: 0.04, snScheme: 0.4, snIssuer: null, snSector: 0.55, snAMC: 0.5714, portCost: 0.0105 },
};
const ER = { 'Alpha Flexi Cap Fund-Reg(G)': { r: 0.015, d: 0.005 }, 'Beta Large Cap Fund-Reg(G)': { r: 0.01, d: null } };
const input = (over: Partial<LegacyFactsInput> = {}): LegacyFactsInput => ({
  model: model(), scopeKey: 'family', asOf: '2026-09-30', ref: { EQUITY_ANALYTICS: EQ }, stocks: new Map(), erTable: ER as never, ips: ROWS,
  cost: { schemes: [{ name: 'Alpha Flexi Cap Fund-Reg(G)', cmv: 4, er: 0.015, perfSrc: 'MF' }, { name: 'Beta Large Cap Fund-Reg(G)', cmv: 3, er: 0.01, perfSrc: 'MF' },
    { name: 'Gamma PMS', cmv: 2, er: 0.015, perfSrc: 'PMS' }, { name: 'Infosys Ltd.', cmv: 1, er: 0, perfSrc: 'Other' }], isRegular: true, dist: null, fullWtdSum: 0.0120 },
  ...over,
});

describe('W-206 legacy adapter: known answers on a hand-made current-page model', () => {
  const f = legacyFactsOf(input());
  test('holdings and funds: products, plans, fund keys and values are the page\'s own', () => {
    assert.deepEqual(f.holdings.map((x) => [x.name, x.product.kind === 'value' ? x.product.v : null, x.fundKey !== null]),
      [['Alpha Flexi Cap Fund-Reg(G)', 'MF', true], ['Beta Large Cap Fund-Reg(G)', 'MF', true], ['Gamma PMS', 'PMS', true], ['Infosys Ltd.', 'EQUITY', false]]);
    assert.equal(f.funds.length, 3);
    const a = f.funds.find((x) => x.label.startsWith('Alpha'))!;
    assert.equal(a.valueCr.kind === 'value' && a.valueCr.v, 4);
    // the TREPS line is no company; weights as the record reports them, of the whole fund
    assert.deepEqual(a.companies.kind === 'value' && a.companies.v.map((c) => [c.label, c.pct]), [['HDFC Bank Ltd.', 30], ['Infosys Ltd.', 40], ['Zeta Ltd.', 25]]);
    assert.equal(a.ter.regular.kind === 'value' && a.ter.regular.v, 150);
  });
  test('overlap: the matrix\'s own figure, the common companies counted on the matrix\'s key', () => {
    assert.equal(f.overlap.kind, 'value');
    if (f.overlap.kind === 'value') assert.deepEqual(f.overlap.v.map((p) => [p.pct, p.commonCompanies]), [[70, 2]]);
  });
  test('performance: the group\'s benchmark row; a PMS is no fund of the mutual-fund book', () => {
    const a = f.funds.find((x) => x.label.startsWith('Alpha'))!;
    assert.ok(a.perf.kind === 'value' && a.perf.v.bench === 'Nifty 500 - TRI' && a.perf.v.bm3y === 12 && a.perf.prov.asOf === '2026-09-30');
    const g = f.funds.find((x) => x.label === 'Gamma PMS')!;
    assert.equal(g.perf.kind, 'missing');
  });
  test('gaps are named, never defaulted: the Screener readings, the family sleeve returns, the high-grade share', () => {
    const a = f.funds[0]!;
    assert.ok(a.reading.rank.kind === 'missing' && /no Screener pack/.test(a.reading.rank.reason));
    assert.ok(f.detail!.sleeveReturns.kind === 'missing');
    assert.equal(f.detail!.debt.kind, 'missing');
  });
  test('IPS: the tab\'s actuals in the row\'s unit, a breach outside the band, the single-scheme row\'s holding named', () => {
    const ips = f.detail!.ips!;
    assert.equal(ips.kind, 'value');
    if (ips.kind !== 'value') return;
    // W-221: the allocation row is the book's own (every holding here is tagged Equity: 100%), never the tab's 80%
    const eq = ips.v.rows.find((r) => r.key === 'effEq')!;
    assert.deepEqual([eq.actual, eq.breach, Math.round(eq.deviation! * 1e9) / 1e9], [100, true, 40]);
    // W-247 (KI-544): the row is named after the line the IPS tab reads (getIPSData snSchemeOf), never a guess: with no line
    // given, no name; with the tab's line, its name and the holdings it adds
    assert.equal(ips.v.rows.find((r) => r.key === 'snScheme')!.subject, null);
    const g = legacyFactsOf(input({ ips: { ...ROWS!, schemeLine: { name: 'Alpha Flexi Cap Fund-Reg(G)', holdings: [{}, {}] } } }));
    const row = g.detail!.ips!.kind === 'value' ? g.detail!.ips!.v.rows.find((r) => r.key === 'snScheme')! : null;
    assert.deepEqual([row?.subject, row?.subjectHoldings], ['Alpha Flexi Cap Fund-Reg(G)', 2]);
    // cost: disclosed (the Expense Ratio file's ratios) and the assumed PMS fee; the row's figure is the page's fullWtdSum
    assert.ok(ips.v.cost && Math.round(ips.v.cost.bp) === 120 && Math.round(ips.v.cost.disclosed.bp) === 90 && ips.v.cost.assumed[0]!.group === 'PMS' && ips.v.cost.noFeeCr === 1);
  });
  test('cost: a fund priced at a ratio that is neither disclosed nor the PMS / AIF assumption gives no cost fact (OD-9)', () => {
    const c = input().cost!;
    const g = legacyFactsOf(input({ cost: { ...c, schemes: c.schemes.map((s) => (s.name.startsWith('Beta') ? { ...s, er: 0.0150 } : s)) } }));
    const ips = g.detail!.ips!;
    assert.ok(ips.kind === 'value' && ips.v.cost === null);
  });
  test('the engine runs on these facts and writes both pages', () => {
    const r = runInsights(f);
    assert.ok(r.text.page1 && printPage(r.text.page1).includes('PORTFOLIO OBSERVATIONS'));
  });
  test('dates: the engine\'s "16 Jan 2023" reads as 2023-01-16', () => assert.equal(legacyDateIso('16 Jan 2023'), '2023-01-16'));
  test('data dates (W-206 round 2): every dated fact carries the date its table is as of, never the run\'s day', () => {
    // the page's real MF groups carry no date in their heading: the returns take the performance table's date (MF_PERF)
    const m = model(); m.performance.regularList[0].key = 'Equity MF';
    const g = legacyFactsOf(input({ model: m, ref: { EQUITY_ANALYTICS: EQ, DATA_DATES: { analytics: '30 Nov 2026', performance: '15 Dec 2026', direct: '15 Dec 2026' } } }));
    const a = g.funds.find((x) => x.label.startsWith('Alpha'))!;
    assert.ok(a.perf.kind === 'value' && a.perf.prov.asOf === '2026-12-15', 'returns: the performance table\'s date');
    assert.ok(a.companies.kind === 'value' && a.companies.prov.asOf === '2026-11-30', 'companies: the holdings lists\' date');
    assert.ok(g.overlap.kind === 'value' && g.overlap.prov.asOf === '2026-11-30', 'overlap: the holdings lists\' date');
    const hx = g.detail.holdings[a.holdingIds[0]!]!.exposure.sleeves;
    assert.ok(hx.kind === 'value' && hx.prov.asOf === '2026-11-30', 'exposure: the holdings lists\' date');
    const inf = g.holdings.find((x) => x.name === 'Infosys Ltd.')!;
    const ix = g.detail.holdings[inf.id]!.exposure.sleeves;
    assert.ok(ix.kind === 'value' && ix.prov.asOf === undefined, 'a share held directly: no date, as on the new dashboard');
    // no DATA_DATES: no date at all, never a default
    const n = legacyFactsOf(input({ model: m })).funds.find((x) => x.label.startsWith('Alpha'))!;
    assert.ok(n.perf.kind === 'value' && n.perf.prov.asOf === undefined);
  });
  test('plan (W-206 round 2): a fund of funds named "... ETF FOF" has its plan, as on the new dashboard', () => {
    const m = model(); m.holdings[1].name = 'Quantum Nifty 50 ETF FOF-Reg(G)';
    const g = legacyFactsOf(input({ model: m }));
    assert.equal(g.holdings.find((x) => x.name === 'Quantum Nifty 50 ETF FOF-Reg(G)')!.plan.kind === 'value' && (g.holdings.find((x) => x.name === 'Quantum Nifty 50 ETF FOF-Reg(G)')!.plan as { v: string }).v, 'regular');
  });
});

describe('W-221 and W-235: the allocation rows are the shared rule (engine/ips.ts) on the page\'s own holdings and sleeves', () => {
  // a book of 10: Equity 4, Debt 2, a hybrid with a 60 / 40 record 2, a hybrid with no record 1, a gold fund 1; the page's
  // own sleeves (CR-0027: equityAnalytics.sleeveCr and debtAnalytics.sleeveCr, crore, by the holding's position)
  const HY = { 'Delta Balanced Advantage Fund-Reg(G)': { eq: { weight: 60, mcap: { 'Large Cap': 60 }, sector: { Bank: 60 }, stocks: [['HDFC Bank Ltd.', 60, 'Large Cap']] }, db: { weight: 40, sector: {}, rating: {}, issuer: {} } } };
  const book = (): Record<string, unknown> => ({
    ...model(), totalCMV: 10, overlap: null, equityAnalytics: { hasData: false, excluded: [], sleeveCr: [4, 0, 1.2] }, debtAnalytics: { hasData: false, excluded: [], sleeveCr: [0, 2, 0.8] },
    holdings: [
      h({ name: 'Alpha Flexi Cap Fund-Reg(G)', category: 'Flexi Cap Fund', cmvCr: 4, eqKey: 'Alpha Flexi Cap Fund-Reg(G)', perfKey: 'Alpha Flexi Cap Fund-Reg(G)', anAsset: 'equity' }),
      h({ name: 'Epsilon Corporate Bond Fund-Reg(G)', asset: 'Debt', category: 'Corporate Bond Fund', cmvCr: 2, perfKey: 'Epsilon Corporate Bond Fund-Reg(G)', anAsset: 'debt' }),
      h({ name: 'Delta Balanced Advantage Fund-Reg(G)', asset: 'Hybrid', category: 'Balanced Advantage Fund', cmvCr: 2, hyKey: 'Delta Balanced Advantage Fund-Reg(G)', perfKey: 'Delta Balanced Advantage Fund-Reg(G)', anAsset: 'hybrid' }),
      h({ name: 'Zeta Long-Short Fund-Reg(G)', asset: 'Hybrid', category: 'Hybrid', cmvCr: 1, anAsset: 'hybrid' }),
      h({ name: 'Theta Gold ETF FOF-Reg(G)', asset: 'Commodity', category: 'FoF Domestic', cmvCr: 1, perfKey: 'Theta Gold ETF FOF-Reg(G)', eqKey: 'Some Equity Record', commodity: true, ltCommodity: true, anAsset: 'equity' }),
    ],
  });
  // the IPS tab's actuals, on another basis, are not read for the four allocation rows
  const ips: LegacyFactsInput['ips'] = { ...ROWS!, rows: [...ROWS!.rows, [null, null, 'Debt', ['80-100%', '60-80%', '40-60%', '20-40%', '0-20%'], 'effDebt', 'pct'],
    [null, null, 'REITs/ INVITs', ['0-15%', '0-15%', '0-15%', '0-15%', '0-15%'], 'reit', 'pct'], [null, null, 'Commodities (Gold & Others)', ['0-10%', '0-10%', '0-10%', '0-10%', '0-10%'], 'commodity', 'pct']],
    actuals: { ...ROWS!.actuals, effEq: 0.49, effDebt: 0.2, reit: 0, commodity: 0.31 } };
  const g = legacyFactsOf(input({ model: book(), ref: { EQUITY_ANALYTICS: EQ, HYBRID_ANALYTICS: HY }, ips, cost: null }));
  const row = (k: string) => { const x = g.detail!.ips!; assert.equal(x.kind, 'value'); return (x as { v: { rows: Array<{ key: string; actual: number | null; breach: boolean; why: string | null }> } }).v.rows.find((r) => r.key === k)!; };
  const r2 = (x: number | null): number | null => (x === null ? null : Math.round(x * 1e6) / 1e6);
  test('equity and debt: the labelled class plus the hybrid sleeves on market value (OD-13)', () => {
    assert.equal(r2(row('effEq').actual), 52);    // (4 + 2 x 60%) / 10
    assert.equal(r2(row('effDebt').actual), 28);  // (2 + 2 x 40%) / 10
  });
  test('W-235 (CR-0027 round 2, D268 A): a hybrid with no split on file is on no row; commodities are the class\'s own value', () => {
    assert.equal(r2(row('commodity').actual), 10); // the gold fund's 1 / 10; the unsplit hybrid's 1 is on no row (W-221 gave 20)
    assert.equal(r2(row('reit').actual), 0);
    assert.equal(row('commodity').breach, false);   // 10.00% is inside 0% to 10%
    assert.equal(row('effEq').why, null);
  });
  test('W-235 (CR-0027 round 2, D268 B): a hybrid\'s debt sleeve is at most what its equity sleeve leaves', () => {
    const m = book(); (m.debtAnalytics as { sleeveCr: number[] }).sleeveCr = [0, 2, 1.4];   // 1.2 equity + 1.4 debt on a value of 2
    const c = legacyFactsOf(input({ model: m, ref: { EQUITY_ANALYTICS: EQ, HYBRID_ANALYTICS: HY }, ips, cost: null }));
    const x = c.detail!.ips!; assert.equal(x.kind, 'value');
    const d = (x as { v: { rows: Array<{ key: string; actual: number | null }> } }).v.rows.find((r) => r.key === 'effDebt')!;
    assert.equal(r2(d.actual), 28);   // (2 + min(1.4, 2 - 1.2)) / 10
  });
  test('W-235: the rows are the shared rule\'s, imported: allocationRows equals engine/ips.ts allocationShares on the same basis', () => {
    const a = allocationRows(book());
    const want = allocationShares(allocationBasisOf({ eqCMV: 4, debtCMV: 2, reitCMV: 0, commodityCMV: 1 }, [{ cmv: 2, equityPct: 60, debtPct: 40 }, { cmv: 1, equityPct: null, debtPct: null }]), 10);
    assert.ok(a.actuals);
    for (const k of ['effEq', 'effDebt', 'reit', 'commodity'] as const) assert.ok(Math.abs(a.actuals![k]! - want[k]) < 1e-12, k);
  });
  test('W-235 (CR-0027 round 3): a holding in no asset class the rows read is on no row, and still in the book', () => {
    const m = book(); const hs = m.holdings as Array<Record<string, unknown>>; hs.push(h({ name: 'Omega Category II AIF', asset: 'Others', product: 'AIF', pcls: 'AIF', mfBook: false, cmvCr: 10 }));
    m.totalCMV = 20;
    const a = allocationRows(m);
    assert.ok(a.actuals && Math.abs(a.actuals.effEq - 5.2 / 20) < 1e-12 && Math.abs(a.actuals.commodity - 1 / 20) < 1e-12);
  });
  test('no book: the rows are a named gap, never zero', () => {
    const m = book(); for (const x of m.holdings as Array<Record<string, unknown>>) x.cmvCr = 0;
    m.totalCMV = 0;   // W-235: the book is the model's totalCMV, as the IPS tab reads it
    const z = legacyFactsOf(input({ model: m, ref: { EQUITY_ANALYTICS: EQ, HYBRID_ANALYTICS: HY }, ips, cost: null }));
    const x = z.detail!.ips!; assert.equal(x.kind, 'value');
    const e = (x as { v: { rows: Array<{ key: string; actual: number | null; why: string | null }> } }).v.rows.find((r) => r.key === 'effEq')!;
    assert.deepEqual([e.actual, e.why], [null, 'the book has no market value']);
  });
  test('a fund the look-through does not read is keyed by its returns record, not the look-through match', () => {
    const t = g.holdings.find((x) => x.name.startsWith('Theta'))!;
    assert.equal(t.fundKey, 'Theta Gold ETF FOF-Reg(G)');
  });
  test('hybrid: a holding routed to both sleeves is a hybrid fund with or without a record, as on the new dashboard', () => {
    const fund = (n: string) => g.funds.find((x) => x.label.startsWith(n))!;
    assert.deepEqual([fund('Delta').hybrid, fund('Zeta').hybrid, fund('Alpha').hybrid, fund('Theta').hybrid], [true, true, false, false]);
  });
  test('an arbitrage scheme\'s equity sleeve is hedged (the new dashboard\'s flag rule)', () => {
    const m = book(); const d = (m.holdings as Array<Record<string, unknown>>)[2]!; d.category = 'Arbitrage Fund';
    const a = legacyFactsOf(input({ model: m, ref: { EQUITY_ANALYTICS: EQ, HYBRID_ANALYTICS: HY }, ips, cost: null }));
    const id = a.holdings.find((x) => x.name.startsWith('Delta'))!.id;
    const s = a.detail!.holdings[id]!.exposure.sleeves;
    assert.ok(s.kind === 'value' && s.v.hedgedPct === 100 && s.v.equityPct === 60);
    const s0 = g.detail!.holdings[g.holdings.find((x) => x.name.startsWith('Delta'))!.id]!.exposure.sleeves;
    assert.ok(s0.kind === 'value' && s0.v.hedgedPct === 0);
  });
});

describe('W-221: the family scope reads each client\'s asset-class nodes of the IRR tree, as the new dashboard does', () => {
  test('one sleeve per client and class, with the client named and keyed by the new dashboard\'s id', () => {
    const m = model();
    (m.holdings as Array<Record<string, unknown>>)[1]!.client = 'Client B';
    m.irr = [
      { level: 1, label: 'CLIENT A' }, { level: 2, label: 'Equity', fund: 0.12, bench: 0.1, benchName: 'Nifty 500 - TRI' }, { level: 3, label: 'Mutual Funds' }, { level: 4, label: 'Alpha Flexi Cap Fund-Reg(G)', fund: 0.12, bench: 0.1 },
      { level: 1, label: 'CLIENT B' }, { level: 2, label: 'Equity', fund: 0.09, bench: 0.1, benchName: 'Nifty 100 - TRI' }, { level: 3, label: 'Mutual Funds' }, { level: 4, label: 'Beta Large Cap Fund-Reg(G)', fund: 0.09, bench: 0.1 },
    ];
    const g = legacyFactsOf(input({ model: m }));
    const s = g.detail!.sleeveReturns;
    assert.equal(s.kind, 'value');
    if (s.kind !== 'value') return;
    assert.deepEqual(s.v.map((x) => [x.client, x.sleeve, Math.round(x.xirr! * 1e6) / 1e6, x.holdingIds.length]), [['Client A', 'Equity', 12, 1], ['Client B', 'Equity', 9, 1]]);
    assert.equal(s.v[0]!.clientId, engineScopeKey('client:Client A').slice('client:'.length));
    const one = legacyFactsOf(input({ model: m, scopeKey: 'client:Client B' })).detail!.sleeveReturns;
    assert.ok(one.kind === 'value' && one.v.length === 1 && one.v[0]!.client === 'Client B');
  });
});

describe('CR-0040: the debt facts of the current page by the new dashboard\'s rules', () => {
  const facts = (allPct: Record<string, unknown>, more: Record<string, unknown> = {}) => {
    const f = legacyFactsOf(input({ model: { ...model(), debtAnalytics: { hasData: true, exposureCr: 4, funds: [], excluded: [], allPct: { sectors: {}, issuers: {}, ...allPct }, ratings: [], avgYTM: null, avgModDur: null, ...more } } }));
    assert.equal(f.detail!.debt.kind, 'value');
    return (f.detail!.debt as { v: { highGradePctOfCredit: number | null; coverage: number; directBondsCr?: number; issuers: Array<{ label: string; cr: number; pct: number }> } }).v;
  };
  test('item 3, known answer: sovereign, AAA/A1+ (with a suffix) and cash over the credit; derivatives, fund units and a label the map lacks are no credit', () => {
    // high grade 25 + 20 + 5 + 10 = 60; unrated 8; lower grade 7 + 5 = 12; credit 80 of 100: 60 / 80 = 75%
    const ratings = { SOV: 25, 'AAA(CE)': 20, 'A1+': 5, 'Cash & Equivalent': 10, UNRATED: 8, 'AA+': 7, AA: 5, Derivatives: 11, 'Mutual Fund Units': 6, 'No Such Label': 3 };
    assert.ok(Math.abs(facts({ ratings }).highGradePctOfCredit! - 75) < 1e-9);
  });
  test('item 3, a named gap, never a default: no exposure by label from the page, or no credit exposure in it', () => {
    for (const x of [{}, { ratings: {} }, { ratings: { Derivatives: 100 } }]) assert.equal(facts(x).highGradePctOfCredit, null);
  });
  test('item 2: a gold holding is in neither base of the coverage: 3 Cr read of 3 + 1, not of 3 + 1 + 6', () => {
    assert.equal(facts({}, { funds: [{ name: 'A', cmv: 3 }], excluded: [{ name: 'B', cmv: 1, reason: 'x' }, { name: 'Gold ETF', cmv: 6, reason: 'x', commodity: true }] }).coverage, 0.75);
  });
  test('items 4 and 5: the issuer lines are shares of the debt looked through and the bonds held directly, the lines that are no issuer among them', () => {
    const v = facts({ issuers: { 'Omega Finance Ltd.': 50 }, notIssuers: { 'Reverse Repo': 30 } }, { directBonds: { cr: 1, count: 1 } });
    assert.deepEqual([v.directBondsCr, v.issuers.map((i) => [i.label, i.cr])], [1, [['Omega Finance Ltd.', 2.5], ['Reverse Repo', 1.5]]]);
  });
  test('item 4: a bond held directly is its issuer\'s; a sovereign gold bond, whatever words its name uses, has none (V-234 D1)', () => {
    const issuersOf = (name: string): unknown => {
      const m = model();
      (m.holdings as unknown[]).push(h({ name, asset: 'Debt', category: '', product: 'Bonds', pcls: 'Bonds', mfBook: false, perfSrc: null, cmvCr: 1 }));
      const x = legacyFactsOf(input({ model: m }));
      const v = Object.values(x.detail!.holdings).map((d) => d.exposure.issuers).at(-1)!;
      return v.kind === 'value' ? v.v.map((l) => [l.label, l.pct]) : null;
    };
    assert.deepEqual(issuersOf('9% Omega Gold Ltd NCD 2030'), [['Omega Gold Ltd', 100]]);
    for (const n of ['SGB 2031 Series II', 'RBI Gold Bond', 'GOI Gold Bond', '2.50% Gold Bonds 2028']) assert.equal(issuersOf(n), null, n);
  });
});

describe('W-206: the committed bundle is this code', () => {
  test('the asset of tools/patches/assets gives the same facts and text as the source', () => {
    const m = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'patches', 'assets', 'insights.json'), 'utf8')) as { file: string; global: string };
    const ctx: Record<string, unknown> = { TextEncoder, TextDecoder }   /* the browser and Node both have them; the workbook sheets (round 2) read TextDecoder */;
    vm.runInNewContext(`${fs.readFileSync(path.join(REPO, 'tools', 'patches', 'assets', m.file), 'utf8')}\n;this.out=${m.global};`, ctx);
    const B = ctx.out as { run(i: unknown): { facts: unknown }; pagesText(r: unknown): string; version: string };
    const b = B.run(input());
    assert.equal(JSON.stringify(b.facts), JSON.stringify(legacyFactsOf(input())));
    const t = runInsights(legacyFactsOf(input()));
    assert.equal(B.pagesText(b), [t.text.page1, t.text.page2].map((p) => (p ? printPage(p) : '')).join('\n----\n'));
    assert.match(B.version, /^insights@\d+\+legacy@1$/);
  });
});

describe('W-235 (CP-02, CP-06): a fund\'s benchmark by the new dashboard\'s table; the holding ids of the new dashboard\'s reader', () => {
  // a fund of funds in the Equity MF sheet: the sheet's group has no benchmark of its own and prints its category fallback
  const fof = (): Record<string, unknown> => {
    const m = model();
    (m.holdings as Array<Record<string, unknown>>).push(h({ name: 'Kappa US Equity Passive FOF-Reg(G)', category: 'FoFs Overseas', cmvCr: 1, perfKey: 'Kappa US Equity Passive FOF-Reg(G)' }));
    m.totalCMV = 11;
    (m.performance as { regularList: Array<{ rows: unknown[] }> }).regularList[0]!.rows.push({ type: 'sub', label: 'FoFs Overseas' },
      { type: 'fund', key: 'Kappa US Equity Passive FOF-Reg(G)', r: { '1Y': 20, '3Y': 15, '5Y': 14 } }, { type: 'bench', label: 'Nifty 50 - TRI', r: { '1Y': 5, '3Y': 9, '5Y': 10 } });
    return m;
  };
  const perfOf = (f: ReturnType<typeof legacyFactsOf>, n: string) => { const x = f.funds.find((y) => y.label.startsWith(n))!.perf; assert.equal(x.kind, 'value'); return (x as { v: { bench: string | null; benchWhy?: string; bm1y?: number } }).v; };
  test('a fund in a group the new dashboard\'s table names no benchmark for is read against none, and the reason is named', () => {
    const p = perfOf(legacyFactsOf(input({ model: fof() })), 'Kappa');
    assert.equal(p.bench, null);
    assert.equal(p.benchWhy, 'benchmark not identified: the performance table names no benchmark row for the group');
    assert.equal(p.bm1y, undefined);
  });
  test('a fund in a group the table names a benchmark for keeps it', () => {
    const f = legacyFactsOf(input({ model: fof() }));
    assert.equal(perfOf(f, 'Alpha').bench, 'Nifty 500 - TRI');
    assert.equal(perfOf(f, 'Beta').bench, 'Nifty 100 - TRI');
  });
  test('at a client scope the funds are read in the family\'s performance sheet (as the new dashboard reads the family\'s tables)', () => {
    const fam = model();
    const cl = model();
    // the client's own sheet would give the Diversified group one row; the family's gives it two, none the one the table names
    (fam.performance as { regularList: Array<{ rows: Array<Record<string, unknown>> }> }).regularList[0]!.rows.splice(2, 1, { type: 'bench', label: 'Nifty LargeMidcap 250 - TRI', r: { '1Y': 1 } }, { type: 'bench', label: 'Nifty 500 Multicap 50:25:25 - TRI', r: { '1Y': 2 } });
    const own = perfOf(legacyFactsOf(input({ model: cl, scopeKey: 'client:Client A' })), 'Alpha');
    const inFamily = perfOf(legacyFactsOf(input({ model: cl, familyModel: fam, scopeKey: 'client:Client A' })), 'Alpha');
    assert.equal(own.bench, 'Nifty 500 - TRI');
    assert.equal(inFamily.bench, null);   // the family's sheet: two rows, neither the one the benchmark table names for Flexi Cap
    assert.match(String(inFamily.benchWhy), /several benchmark rows/);
    const atFamily = perfOf(legacyFactsOf(input({ model: cl, familyModel: fam, scopeKey: 'family' })), 'Alpha');
    assert.equal(atFamily.bench, 'Nifty 500 - TRI');   // at family scope the model given is read; familyModel is not used
  });
  test('the holding ids are the new dashboard reader\'s: the hash of client, instrument, product and distributor', () => {
    const f = legacyFactsOf(input());
    assert.ok(f.holdings.every((x) => /^h_[0-9a-f]{12}$/.test(x.id)), f.holdings.map((x) => x.id).join(' '));
    assert.equal(new Set(f.holdings.map((x) => x.id)).size, f.holdings.length);
  });
});
