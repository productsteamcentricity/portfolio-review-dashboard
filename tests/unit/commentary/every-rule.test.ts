// covers: E-114 U-46
// CR-0041: no rule of the commentary may be refused by the commentary's own word rules (say.ts checked), or the engine's raw sentence
// takes its place. Every rule of observations.ts, for a strength and for a finding, in every branch, is given invented figures that
// satisfy it, and its text must pass; then every literal of the rules is read for a banned word, so a branch added later is covered too.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { leadOf, NOT_FOR_A_CLIENT, refusal, Said } from '../../../app/src/commentary/say.ts';
import { concentrated, itemText, LEFT_OFF, NO_EXTRAS, overallText, type Scene, type Tenor } from '../../../app/src/commentary/observations.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { REPO } from '../../helpers/sheetjs.ts';

const have = (v: unknown) => ({ kind: 'value', v });
const NONE = { kind: 'missing', status: 'Not available', reason: 'test' };
type F = Record<string, unknown>;
const find = (testId: string, severity: string, figures: F, over: F = {}): InsightFinding =>
  ({ id: `${testId}@1:family:x`, testId, severity, figures, subjects: [], ...over }) as unknown as InsightFinding;

type Fund = { k: string; label?: string; cr?: number; cls?: string; passive?: boolean; hybrid?: boolean; house?: string };
const FUNDS: Fund[] = [{ k: 'A' }, { k: 'B' }, { k: 'C', cr: 0.4 }, { k: 'I', passive: true }];
/** Funds of invented names, each one Regular holding, with a deposit so that shares of the total are set by hand. */
function factsOf(o: { funds?: Fund[]; debt?: number; other?: number; pairs?: unknown[]; profile?: boolean; issuers?: unknown[] } = {}): PortfolioFacts {
  const funds = o.funds ?? FUNDS;
  const hold = (id: string, name: string, cr: number, cls: string, key: string | null, house: string | null) => ({ id, name, fundKey: key, schemeKey: id, fundHouse: house, valueCr: have(cr), assetClass: cls, product: have(key ? 'MF' : 'OTHER'), plan: have(key ? 'regular' : 'n') });
  const holdings = [
    ...funds.map((f) => hold(`h${f.k}`, f.label ?? `Sample ${f.k} Fund`, f.cr ?? 5, f.cls ?? 'Equity', f.k, f.house ?? `House ${f.k}`)),
    ...((o.debt ?? 60) > 0 ? [hold('dep', 'Sample Deposit', o.debt ?? 60, 'Debt', null, null)] : []),
    ...((o.other ?? 0) > 0 ? [hold('gold', 'Sample Gold', o.other!, 'Commodity', null, null)] : []),
  ];
  return {
    totalValueCr: have(holdings.reduce((t, h) => t + (h.valueCr.v as number), 0)), holdings,
    funds: funds.map((f) => ({ key: f.k, label: f.label ?? `Sample ${f.k} Fund`, holdingIds: [`h${f.k}`], fundHouse: f.house ?? `House ${f.k}`, passive: f.passive ?? false, hybrid: f.hybrid ?? false, reading: { rank: have({ rank: 2, of: 40 }), alpha3y: NONE }, perf: NONE, product: have('MF'), ter: { regular: have(150), direct: have(50) } })),
    overlap: o.pairs ? have(o.pairs) : NONE,
    detail: {
      profile: o.profile ? have({ singleSchemePct: 20 }) : NONE, fundHouses: have({ houses: [] }), debt: o.issuers ? have({ issuers: o.issuers }) : NONE,
      holdings: Object.fromEntries(holdings.map((h) => [h.id, { returns: { investedCr: have(4), xirr: have(12), bmXirr: have(11) } }])),
    },
  } as unknown as PortfolioFacts;
}
const FACTS = factsOf();
const scene = (over: Partial<Scene> = {}): Scene => ({ facts: FACTS, said: new Said('crore'), concerns: [], regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, ...over });
/** The gaps the Performance slide prints, by fund and period. */
const gaps = (g: Record<string, Partial<Record<Tenor, number>>>) => (k: string, t: Tenor): number | null => g[k]?.[t] ?? null;

type Case = { of: string; f: InsightFinding; scene?: Partial<Scene>; folded?: InsightFinding[]; says: RegExp };
const cases: Case[] = [];
const add = (of: string, f: InsightFinding, says: RegExp, sc?: Partial<Scene>, folded?: InsightFinding[]): void => { cases.push({ of, f, says, ...(sc ? { scene: sc } : {}), ...(folded ? { folded } : {}) }); };
const merged = (id: string, ...children: InsightFinding[]): InsightFinding => find(id, 'attention', children[0]!.figures as F, { children });

// ---- the same job
const A1 = find('CIO-A1', 'attention', { equityFunds: 14, positions: 1204, distinctCompanies: 361 });
const A2 = (o: F = {}) => find('CIO-A2', 'attention', { funds: 5, clusterCr: 21.5, pairsAtBand: 3, bandPct: 50, ...o });
const a3 = (o: F = {}, keys = ['A', 'B']) => find('CIO-A3', 'attention', { category: 'Large Cap Fund', funds: 2, categoryCr: 10, shareOfEquityFunds: 0.413, sharedCompanies: 12, ...o }, { subjects: keys });
const H1 = find('CIO-H1', 'attention', { regularCr: 15.4, rupeesPerYear: 1_540_000, bpsOnRegular: 100, planNotStatedCr: 0 });
const PAIRS = [{ a: 'A', b: 'B', pct: 61.2 }];
add('A1 alone', A1, /The equity funds hold 1,204 stock positions between them, but only 361 different companies: the same company is held by several funds\. The average company is held through more than three different holdings\./);
add('A1 with a close pair, a category and its cost', merged('CIO-A1', A1, A2(), a3(), H1), /The highest overlap is between Sample A and Sample B/, { facts: factsOf({ pairs: PAIRS }) });
add('A1 with the cost of every Regular plan', merged('CIO-A1', A1, H1), /Across the portfolio, the Regular plans cost/);
add('A2, a group', A2(), /In a group of five funds/);
add('A2, a group with one pair', A2({ pairsAtBand: 1 }), /one pair has/);
add('A2, one pair named', { ...A2({ funds: 2 }), subjects: ['A', 'B'] }, /Sample A and Sample B, worth/, { facts: factsOf({ pairs: PAIRS }) });
add('A3', a3(), /^Several funds perform the same role\. Two Large Cap funds/);
add('A3, no company shared', a3({ sharedCompanies: 0 }), /41\.30% of the equity fund value\./);
add('A3, one company shared', a3({ sharedCompanies: 1 }), /one company is held by two or more/);
add('A4', find('CIO-A4', 'attention', { lines: 11, linesCr: 3.21, shareOfBook: 0.041, floorPct: 1, ticketFloorCr: 0.5 }), /long tail of small positions/);
add('A4, no small part of the portfolio', find('CIO-A4', 'attention', { lines: 17, linesCr: 13.21, shareOfBook: 0.4172, floorPct: 1.5, ticketFloorCr: 1 }), /^Many positions are too small to influence the result individually\./);
add('A5', find('CIO-A5', 'attention', { scheme: 'Sample A Fund', regularCr: 2, directCr: 1.1 }), /held in two plans at different costs/);
add('A7', find('CIO-A7', 'attention', { scheme: 'Sample A Fund', distributors: 3, schemeCr: 4.4 }), /spread across three distributors/);
// ---- one company, one sector, one house, one line
const b1 = (o: F = {}) => find('CIO-B1', 'attention', { company: { key: 'c', label: 'Sample Mills Ltd.' }, totalCr: 8.5, shareOfBook: 0.1214, directCr: 3, viaFundsCr: 0.35, viaDebtCr: 5.15, fundsHolding: 2, limitPct: 10, pctOfEquity: 14.2, aboveLimit: false, ...o });
const F1 = find('CIO-F1', 'attention', { issuer: { key: 'i', label: 'Sample Mills Ltd.' }, pctOfDebt: 22.4, totalCr: 5.15, limitPct: 15 });
add('B1, inside the limit', find('CIO-B1', 'positive', { largest: { key: 'c', label: 'Sample Mills Ltd.', totalCr: 2, shareOfBook: 0.03, pctOfEquity: 6 }, limitPct: 10 }), /within the limit of 10%/);
add('B1, three routes', b1(), /₹3\.00 Cr in shares, ₹0\.35 Cr through two funds and ₹5\.15 Cr as its debt/);
add('B1, one route and above the limit', b1({ directCr: 0, viaDebtCr: 0, viaFundsCr: 8.5, fundsHolding: 1, aboveLimit: true }), /above the limit of 10% for one stock/);
add('B1 with the issuer', merged('CIO-B1', b1(), F1), /It is also 22\.40% of the debt, against a limit of 15% for one issuer\. We recommend placing the next maturity or purchase elsewhere\.$/);
add('B1 with the issuer, both limits passed', merged('CIO-B1', b1({ aboveLimit: true }), F1), /above the limit of 10% for one stock\..*We recommend placing the next maturity or purchase elsewhere, and reviewing what the funds already hold before adding to the share\.$/);
add('B1 without a breach in the debt keeps the action on the share', b1(), /We recommend reviewing what the funds already hold before adding to the share\.$/);
const b3 = (sev: string, o: F = {}) => find('CIO-B3', sev, { sector: 'Banks', pctOfEquity: 31.4, limitPct: 25, debtCr: 0, next: [{ sector: 'Energy', pctOfEquity: 9 }], ...o });
add('B3 above', b3('attention'), /exceeds the limit for one sector/);
add('B3 above, no next, lent to as well', b3('attention', { next: [], debtCr: 4 }), /₹4\.00 Cr is lent to the same sector/);
add('B3 inside', b3('positive', { pctOfEquity: 15 }), /within the limit/);
add('B3 close, no next', b3('positive', { pctOfEquity: 24, next: [] }), /close to the limit/);
add('B3 inside, lent to as well', b3('positive', { pctOfEquity: 15, debtCr: 4 }), /a common risk across the equity and the debt/);
const over = (...h: Array<[string, number]>) => h.map(([house, pct]) => ({ key: house, house, cr: pct / 2, pctOfMfBook: pct }));
const house = (...h: Array<[string, number]>) => find('CIO-B4', 'attention', { kind: 'house', house: h[0]![0], cr: h[0]![1] / 2, pctOfMfBook: h[0]![1], capPct: 20, over: over(...h) });
add('B4 one house', house(['House A', 31.2]), /^Fund-house concentration exceeds the policy limit\. House A manages/);
// CR-0064: one scheme in two options is one scheme, whatever the facts' own keys say
add('B4 one house with one scheme in two options', house(['House Z', 31.2]), /^Fund-house concentration exceeds the policy limit\. House Z manages \u20b9[\d.]+ Cr, above the single-AMC cap of \d+% of the mutual fund book\. (?!Schemes of one AMC)/, { facts: factsOf({ funds: [{ k: 'A', house: 'House Z', label: 'Sample A Fund - Growth' }, { k: 'B', house: 'House Z', label: 'Sample A Fund - Monthly IDCW Payout' }] }) });
add('B4 one house with several schemes', house(['House Z', 31.2]), /in two schemes/, { facts: factsOf({ funds: [{ k: 'A', house: 'House Z' }, { k: 'B', house: 'House Z' }] }) });
add('B4 two houses', house(['House A', 30.11], ['House B', 25.81]), /House A and House B are each above the single-AMC cap of 20% and together account for 55\.92%/);
add('B4 five houses', house(['House A', 21], ['House B', 21], ['House C', 21], ['House D', 21], ['House E', 20.5]), /two more are each above/);
add('B4 one manager', find('CIO-B4', 'attention', { kind: 'manager', manager: 'Sample Manager', funds: 3, cr: 9, shareOfEquityFunds: 0.33 }), /a single departure would affect all of them/);
add('B4 inside', find('CIO-B4', 'positive', { kind: 'houses-inside-cap', largest: { house: 'House A', pct: 14 }, capPct: 20, houses: 7 }), /^Fund-house exposure is well diversified\./);
const line = (label: string, pct: number) => ({ key: label, label, valueCr: pct / 10, pct });
const b5 = (sev: string, o: F = {}) => find('CIO-B5', sev, { rule: 'line', lines: 9, limitPct: 10, topHoldings: 2, topIsFund: true, largest: line('Sample A Fund', 14), largestNonLiquid: null, ipsRowPct: null, ipsRowName: null, top5Pct: 55.5, top5SingleIssuerPct: 41.2, ...o });
add('B5 positive', b5('positive', { largest: line('Sample A Fund', 6) }), /^No single position can determine/);
add('B5 one line', b5('attention'), /The five largest positions together account for 55\.50%/);
add('B5 one holding, few lines', b5('attention', { topIsFund: false, lines: 3, largest: line('Sample Mills Ltd.', 14) }), /exceeds the limit for one holding/);
add('B5 one line and its gain', b5('attention', { topHoldings: 1 }), /of the total gain, against/, { facts: factsOf({ funds: [{ k: 'A', cr: 9 }, { k: 'B', cr: 5 }] }) });
add('B5 a larger liquid fund', b5('attention', { largest: line('Sample Liquid Fund', 22), largestNonLiquid: line('Sample A Fund', 14) }), /held as cash/);
add('B5 with every plan', b5('attention', { ipsRowPct: 16.5, ipsRowOwn: true }), /it is 16\.50%/);
add('B5 with another scheme\'s plans', b5('attention', { ipsRowPct: 16.5, ipsRowName: 'Sample B Fund' }), /Sample B is 16\.50%/);
add('B5 five single names', b5('attention', { rule: 'single-issuer' }), /^The portfolio depends on five single names\. Together they account for 41\.20%/);
add('B5 five lines', b5('attention', { rule: 'top5' }), /^The portfolio depends on its five largest positions\. Together they account for 55\.50%/);
// ---- shares, one line's return, the funds' returns
const c2 = (sev: string, o: F = {}) => find('CIO-C2', sev, { directCr: 4, overlappedCr: 3.1, shareOfDirect: 0.775, overlappedCompanies: 4, largest: { key: 'c', label: 'Sample Mills Ltd.', directCr: 1.2, viaFundsCr: 0.6, funds: 3 }, ...o });
add('C2 nothing in both', c2('positive', { overlappedCompanies: 0 }), /^The direct shares add exposure the funds do not provide\./);
add('C2', c2('attention'), /77\.50% of the direct shares/);
add('C2, every rupee, one company, no largest', c2('attention', { shareOfDirect: 1, overlappedCompanies: 1, largest: null }), /The entire value of the direct shares/);
add('C2, the company without debt: its share is the Snapshot\'s', merged('CIO-C2', c2('attention'), b1({ viaDebtCr: 0 })), /through three funds\. Holding/);
add('C2 with the company\'s total', merged('CIO-C2', c2('attention'), b1()), /12\.14% of the portfolio once its debt is added/);
const buy = (xirr: number) => ({ id: 'h', xirr, bmXirr: 13.4, gapBp: 210, days: 800, valueCr: 2 });
const c3 = (o: F = {}) => find('CIO-C3', 'attention', { line: { key: 'A', label: 'Sample A Fund', valueCr: 5, pct: 7.2 }, holdings: [buy(9.1)], minGapBp: 210, ...o });
add('C3 one purchase', c3(), /has earned 9\.10% a year since purchase \(XIRR\), against 13\.40%/);
add('C3 several purchases', c3({ holdings: [buy(9.1), buy(8)] }), /by at least 2\.10% a year on every purchase/);
/* CR-0087: rows with their transactions in common: nothing is known of each purchase */
const common = (): { facts: PortfolioFacts } => { const f = factsOf(); for (const h of Object.values(f.detail!.holdings)) (h.returns as { shared?: true }).shared = true; return { facts: f }; };
add('C3 rows that share one figure', c3({ holdings: [buy(9.1), buy(9.1)].map((b) => ({ ...b, id: 'hA' })) }), /and is behind its benchmark by 2\.10% a year since purchase \(XIRR\)\. /, common());
add('C3 rows of which some share', c3({ holdings: [buy(9.1), buy(8)].map((b) => ({ ...b, id: 'hA' })) }), /and is behind its benchmark by at least 2\.10% a year since purchase \(XIRR\)\. /, common());
add('C3 a share', c3({ line: { key: 'holding:1', label: 'Sample Mills Ltd.', valueCr: 5, pct: 7.2 } }), /^Sample Mills has not justified its allocation\./);
const lag = (fund: string, o: F = {}) => ({ fund, benchmark: 'NIFTY 100 TRI', lagging: ['1Y', '3Y'], gapsBps: { '1Y': 210, '3Y': 45 }, ...o });
const d1 = (...laggards: F[]) => find('CIO-D1', 'attention', { sleeve: 'Equity', shareOfBook: 0.14, laggards });
add('D1 one fund', d1(lag('A')), /behind NIFTY 100 TRI by 2\.10% over one year and 45 bps a year over three years/);
add('D1 one fund, no benchmark\'s name, the slide\'s own gaps', d1(lag('A', { benchmark: null })), /behind its benchmark by 1\.90% over one year/, { regularGap: gaps({ A: { '1Y': 1.9, '3Y': 0.4 } }) });
add('D1 two funds', d1(lag('A'), lag('B', { gapsBps: { '1Y': 20, '3Y': 330 } })), /Two equity funds have underperformed.*3\.30% a year over three years/);
const d1p = (o: F = {}) => find('CIO-D1P', 'positive', { laggardsCr: 0, fundsWithReturnsCr: 15, shareOfFunds: 0, fundsWithReturns: 3, ...o });
const FEW = d1p({ laggardsCr: 0.4, shareOfFunds: 0.0266 });
add('D1P none behind', d1p(), /^No active fund trails its benchmark on two or more periods\. Three could be compared/);
add('D1P none behind of two', d1p({ fundsWithReturns: 2 }), /Two could be compared \(₹15\.00 Cr\)/);
add('D1P the one compared', d1p({ fundsWithReturns: 1 }), /One could be compared \(₹15\.00 Cr\)/);
add('D1P one fund behind, named', FEW, /Only Sample C is behind on more than one of the one, three and five year periods, and it holds ₹0\.40 Cr, 2\.66% of the ₹15\.00 Cr/, { regularGap: gaps({ C: { '1Y': 1, '3Y': 1 } }) });
add('D1P two funds behind, named', d1p({ laggardsCr: 5.4, shareOfFunds: 0.04 }), /Only Sample B and Sample C are behind on .* periods, and they hold ₹5\.40 Cr/, { regularGap: gaps({ B: { '1Y': 1, '3Y': 1 }, C: { '1Y': 1, '3Y': 1 } }) });
add('D1P funds behind, no figures printed', FEW, /Funds behind on more than one .* hold ₹0\.40 Cr/);
const NOBODY = { funds: 0, cr: 0, share: 0 };
const d2 = (rs: Array<[string, string, string[]?]>, by: F) => find('CIO-D2', 'attention', { funds: rs.length, fundsCr: 15, readings: rs.map(([fund, reading, tags]) => ({ fund, reading, basis: reading === 'unscored' ? null : 'rank', tags: tags ?? [] })), byReading: { review: NOBODY, unscored: NOBODY, 'earns-its-place': NOBODY, ...by } });
const some = (funds: number, cr: number, share: number) => ({ funds, cr, share });
const E = 'earns-its-place';
add('D2 one behind', d2([['A', 'review']], { review: some(1, 5, 0.33) }), /Sample A is behind its category peers\./);
add('D2 one behind that repeats, one ahead, one not scored', d2([['A', 'review', ['duplicate']], ['B', E], ['C', 'unscored']], { review: some(1, 5, 0.33), [E]: some(1, 5, 0.33), unscored: some(1, 0.4, 0.03) }), /duplicates what other funds hold.*We recommend directing fresh inflows to Sample B instead/);
add('D2 four behind, two not scored', d2([['A', 'review'], ['B', 'review'], ['C', 'review'], ['D', 'review'], ['E', 'unscored'], ['G', 'unscored']], { review: some(4, 15, 0.8), unscored: some(2, 3, 0.2) }), /and one more hold/, { facts: factsOf({ funds: ['A', 'B', 'C', 'D', 'E', 'G'].map((k) => ({ k })) }) });
add('D2 none behind, one ahead', d2([['A', E]], { [E]: some(1, 5, 1) }), /Sample A is ahead of its category peers.*We recommend directing fresh equity inflows to Sample A first/);
add('D2 none behind, two ahead, no money for them, one behind its benchmark', d2([['A', E], ['B', E], ['C', 'in-line']], { [E]: some(2, 10, 0.9) }), /Against its own benchmark at the Regular plan Sample C does trail, by 2\.00% a year over three years/, { equityFull: true, regularGap: gaps({ C: { '1Y': 1, '3Y': 2 } }) });
add('D2 none stands out, one not scored', d2([['A', 'in-line'], ['B', 'unscored']], { unscored: some(1, 5, 0.5) }), /^No active equity fund that could be scored is set apart by its performance\./);
add('D4', find('CIO-D4', 'attention', { top: { label: 'Sample A Fund', gainCr: 3.5, gainShare: 0.8333 }, totalGainCr: 4.2, restGainOnInvested: 0.0526 }), /all other holdings have gained 5\.26%/);
add('D4 no rest', find('CIO-D4', 'attention', { top: { label: 'Sample A Fund', gainCr: 3.5, gainShare: 0.8333 }, totalGainCr: 4.2, restGainOnInvested: null }), /83\.33% of the total gain\./);
// ---- the mix of assets, the debt, the cost
add('E1', find('CIO-E1', 'attention', { labelledPct: 41, effectivePct: 52.5, hybrids: 2, hybridCr: 11 }), /held by two hybrid funds/);
const row = (label: string, pct: number, side: string | null, o: F = {}) => ({ key: label, label, pct, minPct: 40, maxPct: 60, side, edgeCr: 5, edgePct: 3, ...o });
const e2 = (o: F) => find('CIO-E2', 'attention', { profile: 'Balanced', out: [], tightest: null, ...o });
const CHOSEN = { facts: factsOf({ profile: true }) };
// CR-0058 (D425): where a hybrid fund hedges, the finding's two shares differ, and each sentence says which one it prints
const PAIR = { labelledPct: 41, effectivePct: 52.5, effectiveGrossPct: 58, hybrids: 2, hybridCr: 11 }, HEDGED = { facts: factsOf({ profile: true }), hedge: { net: 52.5, hedged: true } };
add('E1, a fund that hedges', find('CIO-E1', 'attention', PAIR), /, net of hedges, equity is 52\.50%\. .*look-through figure of 52\.50%/);
add('E2 above, a fund that hedges', e2({ out: [row('Total Equity', 58, 'above')] }), /Counting what the hybrid funds hold, before hedges, equity is 58\.00% of the portfolio/, HEDGED);
add('E2 inside, a fund that hedges', e2({ tightest: row('Total Equity', 58, null) }), /at 58\.00% before hedges, against a range of 40% to 60%/, HEDGED);
add('E2 above, the share after hedges', e2({ out: [row('Total Equity', 52.5, 'above')] }), /Counting what the hybrid funds hold, equity is 52\.50%/, HEDGED);
add('E2 inside, the share counting hybrids', e2({ tightest: row('Total Equity', 58, null) }), /^The asset mix is consistent with the Balanced profile\..*at 58\.00% against a range of 40% to 60%/, CHOSEN);
add('E2 inside, the table\'s own share', e2({ tightest: row('Total Debt', (60 / 75.4) * 100, null) }), /with a range of 40% to 60%/, CHOSEN);
add('E2 above', e2({ out: [row('Total Equity', 71, 'above'), row('Total Debt', 12, 'below')] }), /^Equity exposure exceeds what the Balanced profile permits\./, CHOSEN);
add('E2 below, no profile chosen, a class with nothing in it', e2({ out: [row('Total Equity', 20, 'below'), row('REITs/InvITs', 0, 'below')] }), /^Equity exposure is below what the limits used require\..*REITs\/InvITs are nil/);
add('E2 another class', e2({ out: [row('Total Debt', (60 / 75.4) * 100, 'above', { minPct: 12.5 })] }), /^The asset mix is not consistent with the Balanced profile\. Debt is above the range of 12\.50% to 60%/, CHOSEN);
const f1p = (largest: unknown) => find('CIO-F1', 'positive', { largest, limitPct: 15, highGradePctOfCredit: 96.4 });
const TOP = { key: 'm', label: 'Sample Mills Ltd.', pctOfDebt: 8.1 }, OWN = { key: 'm', label: 'Sample Mills Ltd.', pct: 8.1 };
add('F1 sound', f1p(TOP), /Sample Mills, the largest issuer, is 8\.10%/, { facts: factsOf({ issuers: [OWN] }) });
add('F1 sound, the sovereign first', f1p(TOP), /and the Government of India, the largest issuer, is 14\.00%/, { facts: factsOf({ issuers: [{ key: 'g', label: 'Government of India', pct: 14 }, OWN] }) });
add('F1 sound, no issuer named', f1p(null), /no issuer passes the limit of 15%/);
add('F1', F1, /^Issuer concentration within the debt exceeds the limit\./);
add('H1', H1, /^The portfolio pays distribution cost through its Regular plans\./);
add('H1 with plans not stated', find('CIO-H1', 'attention', { ...(H1.figures as F), planNotStatedCr: 1.2 }), /₹1\.20 Cr in funds whose names do not state a plan/);
const h2c = (sev: string, overBp: number, o: F = {}) => find('CIO-H2C', sev, { profile: 'Balanced', ceilingBp: 150, overBp, ips: { bp: 150 + overBp, pricedCr: 40, assumedBpShown: 0, assumedCr: 0, ...o } });
add('H2C inside', h2c('positive', -20), /^Portfolio cost is within the permitted ceiling\..*the Balanced profile's ceiling of 1\.50%/, CHOSEN);
add('H2C inside, no profile chosen', h2c('positive', -20), /the ceiling used/);
add('H2C above', h2c('attention', 45), /45 bps a year above the ceiling/, CHOSEN);
add('H2C above, fees assumed, no profile chosen', h2c('attention', 45, { assumedBpShown: 10, assumedCr: 5 }), /^Portfolio cost exceeds the permitted ceiling\..*confirming the fees assumed/);
const x1 = (o: F) => find('CIO-X1', 'attention', { pattern: 'largest-is-review', largest: 'A', medianCr: 4.5, strong: ['B'], review: ['A'], ...o });
add('X1 the largest is behind', x1({}), /Sample B is ahead of its category peers with less/);
add('X1 the largest is behind, none ahead', x1({ strong: [] }), /no fund is ahead/);
add('X1 the best are small', x1({ pattern: 'strong-funds-small', strong: ['B', 'C'] }), /We recommend directing fresh inflows to Sample B and Sample C first/);
add('X1 the best are small, no money for them', x1({ pattern: 'strong-funds-small' }), /We recommend establishing the reason/, { equityFull: true });
// ---- what a folded finding leaves in another item
add('B5 folded into a house', house(['House A', 31.2]), /Separately, Sample A is 14\.00% of the portfolio, above the 10% limit for one scheme\. We recommend/, {}, [b5('attention')]);
add('B5 folded into the item that has said its share', c3({ line: { key: 'A', label: 'Sample A Fund', valueCr: 5, pct: 14 } }), /It is 14\.00% of the portfolio .*At that size it is above the 10% limit for one scheme\. We recommend/, {}, [b5('attention')]);
add('B5 folded, a share', house(['House A', 31.2]), /Separately, Sample Mills is 14\.00%/, {}, [b5('attention', { topIsFund: false, largest: line('Sample Mills Ltd.', 14) })]);
add('X1 folded into the funds\' standing', d2([['A', 'review']], { review: some(1, 5, 0.33) }), /Sample A is also the largest equity fund\./, {}, [x1({})]);

const textOf = (c: Case): { t: ReturnType<typeof itemText>; said: Said } => { const s = scene(c.scene); return { t: itemText(c.f, c.folded ?? [], s), said: s.said }; };
const SOURCE = fs.readFileSync(path.join(REPO, 'app', 'src', 'commentary', 'observations.ts'), 'utf8');
const RULES_TEXT = SOURCE.slice(SOURCE.indexOf('export function overallText'), SOURCE.indexOf('/** The text of an item from the finding it rests on'));

describe('no rule is refused by the commentary\'s own word rules', () => {
  for (const c of cases) {
    test(c.of, () => {
      const { t, said } = textOf(c);
      assert.equal(typeof t, 'string', t === LEFT_OFF ? 'left off the page' : 'no text');
      assert.match(t as string, c.says);
      assert.equal(refusal(t as string, said.facts), null, t as string);
      assert.notEqual(leadOf(t as string).lead, '', 'it opens with its finding');
    });
  }
  test('the overall view: every shape of the portfolio', () => {
    const shapes: Array<[PortfolioFacts, RegExp, boolean?]> = [
      [factsOf({ debt: 0.5 }), /^Limited downside protection in the current portfolio\./], [factsOf({ debt: 0 }), /no debt is held directly to absorb it/],
      [factsOf({ debt: 6 }), /^The debt allocation is sufficient to absorb a moderate equity decline\./], [factsOf({ debt: 15 }), /^The portfolio balances growth and capital protection\./],
      [factsOf({ debt: 15 }), /^The debt allocation is sufficient/, true], [factsOf({ debt: 60 }), /^The portfolio favours capital protection over growth\./], [factsOf({ funds: [], debt: 60 }), /^The portfolio is built for income and holds no equity\./],
    ];
    for (const [facts, says, band] of shapes) { const s = scene({ facts }); const t = overallText(s, band ?? false); assert.match(t ?? '', says); assert.equal(refusal(t!, s.said.facts), null, t!); }
  });
  test('every rule of observations.ts is among these, and each that speaks of a strength is read for one', () => {
    const rules = [...RULES_TEXT.matchAll(/^ {2}'(CIO-[A-Z0-9]+)': /gm)].map((m) => m[1]!);
    assert.ok(rules.length > 20);
    assert.deepEqual(rules.filter((r) => !cases.some((c) => c.f.testId === r)), []);
    for (const id of ['CIO-B1', 'CIO-B3', 'CIO-B4', 'CIO-B5', 'CIO-C2', 'CIO-F1', 'CIO-H2C']) for (const sev of ['positive', 'attention']) assert.ok(cases.some((c) => c.f.testId === id && c.f.severity === sev), `${id} ${sev}`);
  });
  test('no literal of a rule holds a banned word, in any branch', () => {
    const lines = RULES_TEXT.split('\n').map((l) => l.replace(/^\s*(?:\/\/|\*|\/\*).*$/, ''));
    const bad = lines.flatMap((l) => [...l.matchAll(/`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'/g)].map((m) => m[0]).flatMap((t) => NOT_FOR_A_CLIENT.filter(([what, re]) => what !== 'a missing figure' && re.test(t)).map(([what]) => `${what}: ${t.slice(0, 160)}`)));
    assert.deepEqual(bad, []);
  });
  test('a line of cash is no sector: nothing is said of it as the largest sector, and it is not named as the next largest', () => {
    for (const sev of ['attention', 'positive']) assert.equal(itemText(b3(sev, { sector: 'Cash & Equivalents', pctOfEquity: sev === 'positive' ? 15 : 31.4 }), [], scene()), LEFT_OFF, sev);
    const over = itemText(b3('attention', { next: [{ sector: 'Cash', pctOfEquity: 12 }, { sector: 'Energy', pctOfEquity: 9 }] }), [], scene()) as string;
    assert.match(over, /with Energy the next largest/);
    assert.doesNotMatch(over, /Cash/);
    assert.doesNotMatch(itemText(b3('positive', { pctOfEquity: 15, next: [{ sector: 'Cash', pctOfEquity: 12 }] }), [], scene()) as string, /next largest|Cash/);
  });
  test('no single holding: left off beside a finding on one company or one issuer, alone or as a part of another (D339)', () => {
    const strength = b5('positive', { largest: line('Sample A Fund', 6) });
    assert.equal(itemText(strength, [], scene({ oneName: true })), LEFT_OFF);
    assert.match(itemText(strength, [], scene()) as string, /^No single position can determine/);
    const calm = find('CIO-B1', 'positive', {});
    for (const [fs, is] of [[[b1()], true], [[F1], true], [[merged('CIO-C2', c2('attention'), b1())], true], [[calm, b3('attention'), house(['House A', 31.2]), f1p(TOP), strength], false], [[], false]] as const) assert.equal(concentrated(fs), is);
  });
  test('few funds behind: left off where another item says it, or where the Performance slide prints another sum', () => {
    const say = (over: Partial<Scene>) => itemText(FEW, [], scene(over));
    assert.equal(say({ onPage: new Set(['CIO-D2']) }), LEFT_OFF);
    assert.equal(say({ onPage: new Set(['CIO-D1']) }), LEFT_OFF);
    assert.equal(say({ regularGap: gaps({ A: { '1Y': 1, '3Y': 1 } }) }), LEFT_OFF, '5.00 Cr printed behind, 0.40 Cr said');
    assert.equal(say({ regularGap: gaps({ A: { '1Y': -1 } }) }), LEFT_OFF, 'none printed behind');
  });
});
