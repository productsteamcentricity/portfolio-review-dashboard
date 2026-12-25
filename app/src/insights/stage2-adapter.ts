// The stage-2 facts of the new dashboard (W-208): COPIED from engines both dashboards run, onto facts the stage-1 adapter
// (next-adapter.ts nextFactsWithDetail) already made. Nothing is computed twice; what an engine does not give stays a
// MissingValue with its reason. Kept apart from next-adapter.ts so the stage-1 facts, and every page built on them, are
// byte for byte what they were (nothing here is called by a page).
//
// Where each fact comes from, on each dashboard (the legacy adapter, a later piece, reads the same engine's output there):
//   - risk (CIO-D3): the MF Analysis section's own records (engine/mf-analysis.ts mfAnalysis: MF_RISK by the section's name
//     rule, behind its five-year age gate). New dashboard: section 5's MF Analysis. Current page: renderMFAnalysis in the UI
//     block (11_app_ui.js), on REFDATA.MF_RISK, the same rule ported; it is NOT in the engine's model object (computeReview),
//     so the legacy adapter must call the same matcher on REF.MF_RISK. FLAGGED: on the current page this is UI-side.
//   - debtQuality (CIO-F2): the debt look-through's rating buckets and seven-group detail (engine/lookthrough/debt.ts).
//     Current page: model.debtAnalytics.ratings (the seven groups, ratingGroup); the three buckets of the house rating map
//     are the new dashboard's (Q-46); FLAGGED: the legacy model has the groups, not the buckets (F2 reads the groups).
//   - duration (CIO-I2): the weighted modified duration of the debt funds (DebtAverage, E-33, CR-0017). Current page:
//     model.debtAnalytics.avgModDur and its basis.
//   - fundOfFunds (CIO-H3): the fund-of-funds word rule (engine/lookthrough/index-proxy.ts isFundOfFundsName) on the fund's
//     name or category. Current page: the same names in model.holdings.
//   - tax (CIO-X4): the tax lots (engine/tax/lots.ts computeTaxLots, the port of the live TAXATION section) and the I-21
//     table's rates. Current page: model.taxation.positions (lt, st, unclassified per holding).

import type { Holding } from '../model/holding.ts';
import type { ScopeLookthrough, LookthroughSeries } from '../model/lookthrough.ts';
import { STATUS } from '../model/status.ts';
import type { MissingValue, Provenance, Unit, Value } from '../model/value.ts';
import type { MfaResult } from '../engine/mf-analysis.ts';
import { isN, mfaFundOf } from '../engine/mf-analysis.ts';
import { isFundOfFundsName } from '../engine/lookthrough/index-proxy.ts';
import type { TaxLotsResult, TaxPositionRecord } from '../engine/tax/lots.ts';
import { i21ByInst, i21RatesMissing } from '../engine/tax/classify.ts';
import { financialYearOf, TAX_RULES_V1, type TaxRuleTable } from '../engine/tax/rules.ts';
import { dayToIso, parseDayText } from '../engine/dates.ts';
import { portfolioCost, type CostChoice, type ErTable } from '../engine/cost.ts';
import { isCommodityHolding } from '../engine/lookthrough/provider.ts';
import type { IndexPeerLine, IndexReturnFacts, IndexReturnLine, Stage2CostFacts } from './facts.ts';
import type { DebtQualityFacts, DurationFacts, ExposureLine, FundRiskFacts, HoldingTaxFacts, PortfolioFacts, Stage2Facts, TaxPartFacts, TaxYearFacts } from './facts.ts';

const METHOD = 'insights stage-2 adapter: copied from';
const gap = (status: MissingValue['status'], reason: string): MissingValue => ({ kind: 'missing', status, reason });
const have = <T>(v: T, unit: Unit, prov: Provenance): Value<T> => ({ kind: 'value', v, unit, prov });
const num = (x: unknown): number | null => (isN(x) ? Number(x) : null);
const cr = (v: Value<number>): number => (v.kind === 'value' ? v.v : 0);

export type Stage2Input = {
  /** The scope's stage-1 facts (nextFactsWithDetail). */
  facts: PortfolioFacts;
  /** The review's holdings (by id: the instrument names the MF Analysis section keys its funds by). */
  holdings: readonly Holding[];
  scope: ScopeLookthrough;
  /** The MF Analysis of the scope's holdings (engine/mf-analysis.ts mfAnalysis). */
  mfa?: MfaResult | null; noMfaWhy?: string;
  /** The tax lots of the review (engine/tax/lots.ts computeTaxLots); absent without an IRR file. */
  taxLots?: TaxLotsResult | null; noTaxWhy?: string;
  /** W-208 round 4: the Expense Ratio table and the cost section's choice (the IPS cost row's inputs), and the MF_PERF block
   * (each debt fund's own duration). Optional: without them the evidence tables say what is not on file. */
  erTable?: ErTable | null; costChoice?: CostChoice | null; mfPerf?: Record<string, unknown> | null;
  /** W-208 round 5: the index returns table (BENCH_RET, the block the performance tables read) and its date, ISO. */
  benchRet?: { block: Record<string, unknown>; asOf: string | null; peers?: PeerTables } | null;
};

/** W-217 (D259): the fund returns tables CIO-D6 reads a fund's peers from, with their dates (ISO) and the Expense Ratio table. */
export type PeerTables = {
  regular: Record<string, unknown> | null; regularAsOf: string | null; direct: Record<string, unknown> | null; directAsOf: string | null;
  erTable: Readonly<Record<string, unknown>> | null;
};

function series(s: LookthroughSeries): ExposureLine[] {
  return s.lines.filter((l) => l.kind === 'component' && l.cr.kind === 'value' && l.pct.kind === 'value')
    .map((l) => ({ key: l.key, label: l.label, cr: (l.cr as { v: number }).v, pct: (l.pct as { v: number }).v }));
}

function riskOf(input: Stage2Input): Stage2Facts['risk'] {
  const m = input.mfa;
  if (!m) return gap(STATUS.NOT_AVAILABLE, input.noMfaWhy ?? 'the caller passed no MF Analysis result');
  if (!m.present) return gap(STATUS.NOT_APPLICABLE, 'the scope holds no equity mutual fund (MF Analysis)');
  if (!m.riskSupplied) return gap(STATUS.NOT_AVAILABLE, 'the page carries no risk ratios (MF_RISK)');
  const byId = new Map(input.holdings.map((h) => [h.id as string, h]));
  return riskFromMfa(m, input.facts.funds, (id) => byId.get(id)?.instrumentName ?? null);
}

/** W-208 round 5: the risk facts of the funds from an MF Analysis result (shared by the current page's stage-2 adapter):
 * each fund's record by the instrument name of its first holding that the analysis lists. */
export function riskFromMfa(m: Extract<MfaResult, { present: true }>, fundList: PortfolioFacts['funds'], nameOf: (holdingId: string) => string | null): Stage2Facts['risk'] {
  const prov: Provenance = { sources: ['MF_RISK'], method: `${METHOD} the MF Analysis section's records (engine/mf-analysis.ts, its name rule and age gate)` };
  const day = parseDayText(m.riskDate);
  const asOf = day === null ? null : dayToIso(day);
  if (asOf) prov.asOf = asOf;
  const funds: Record<string, Value<FundRiskFacts>> = {};
  for (const f of fundList) {
    const hit = f.holdingIds.map(nameOf).map((n) => (n !== null ? mfaFundOf(m, n) : null)).find((x) => x !== null) ?? null;
    if (!hit) continue;
    const { fund, uni } = hit;
    if (fund.age === 'young') { funds[f.key] = gap(STATUS.NOT_AVAILABLE, `the fund is under five years old at the risk ratios' date (${m.riskDate}): its ratios are not used`); continue; }
    if (fund.age === 'unresolved') { funds[f.key] = gap(STATUS.NOT_AVAILABLE, 'the fund\'s age cannot be told from the data: its ratios are not used'); continue; }
    const rd = fund.rd;
    if (!isN(rd.alpha) && !isN(rd.dc) && !isN(rd.sharpe)) { funds[f.key] = gap(STATUS.NOT_AVAILABLE, 'the risk ratios have no record for this fund'); continue; }
    funds[f.key] = have<FundRiskFacts>({
      alpha: num(rd.alpha), beta: num(rd.beta), sd: num(rd.sd), sharpe: num(rd.sharpe), downCapture: num(rd.dc), riskCategory: fund.rrCat || null,
      categoryAlpha: uni.count > 0 ? num(uni.alpha) : null, categoryDownCapture: uni.count > 0 ? num(uni.dc) : null,
    }, 'pct', prov);
  }
  return have({ asOf, funds }, 'pct', prov);
}

function debtQualityOf(scope: ScopeLookthrough): Value<DebtQualityFacts> {
  const d = scope.debt;
  if (d.exposure.kind === 'missing') return d.exposure;
  const b = d.buckets;
  const bucket = (id: string): number => cr(b.buckets.find((x) => x.id === id)?.cr ?? gap(STATUS.NOT_AVAILABLE, ''));
  return have<DebtQualityFacts>({
    exposureCr: d.exposure.v, creditCr: cr(b.creditExposure), highGradeCr: bucket('high-grade'), unratedCr: bucket('unrated'), lowerGradeCr: bucket('lower-grade'),
    groups: series(d.ratingGroups), inDefaultCr: cr(b.inDefault.cr), unmappedCr: b.unmapped ? cr(b.unmapped.cr) : 0, notRatedCr: b.notRated ? cr(b.notRated.cr) : 0,
    mapVersion: b.map.version, mapApproved: b.map.approved !== null,
  }, 'cr', { sources: d.exposure.prov.sources, method: `${METHOD} ScopeLookthrough.debt (rating buckets and the seven-group detail)` });
}

const NOT_PURE_DEBT = /arbitrage|hybrid|equity savings|balanced|multi[ -]?asset|dynamic asset|asset alloc|conservative|aggressive|solution|retirement|children|fund of fund|\bfof\b/i;

function durationOf(scope: ScopeLookthrough, input?: Stage2Input): Value<DurationFacts> {
  const a = scope.debt.modifiedDuration;
  if (a.value.kind === 'missing') return a.value;
  if (a.base.kind === 'missing') return a.base;
  const lt = a.outside.lookedThrough;
  // round 4: the pure debt mutual funds one by one, as engine/lookthrough/debt.ts debtAverages reads them (MF_PERF ModDur
  // by the instrument's vendor key, weighted at market value); the hybrids' debt shares stay one figure
  let funds: DurationFacts['funds'];
  let hybridCr: number | undefined;
  if (input?.mfPerf) {
    const inScope = new Set<string>(scope.basis.holdingIds);
    const perf = input.mfPerf;
    funds = input.holdings.filter((h) => inScope.has(h.id) && h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0 && h.instrument?.productClass === 'MF'
      && h.assetClass === 'Debt' && !isCommodityHolding(h) && !NOT_PURE_DEBT.test(`${h.categoryLabel ?? ''} ${h.instrumentName}`))
      .map((h) => {
        const key = h.instrument?.vendorKey;
        const rec = key !== undefined && Object.hasOwn(perf, key) ? (perf[key] as { debt?: { ModDur?: unknown } | null }) : null;
        const y = rec?.debt?.ModDur;
        return { holdingId: h.id as string, name: h.instrumentName, cr: (h.cmv as { v: number }).v, years: typeof y === 'number' && Number.isFinite(y) ? y : null };
      }).sort((x, y) => y.cr - x.cr || (x.name < y.name ? -1 : 1));
    const pureWith = funds.filter((f) => f.years !== null).reduce((t, f) => t + f.cr, 0);
    hybridCr = Math.max(0, a.base.v - pureWith);
  }
  return have<DurationFacts>({
    years: a.value.v, baseCr: a.base.v, lookedThrough: lt.kind === 'value' ? lt.v : 0, fundsWith: a.included + a.hybridIncluded, fundsWithout: a.excluded + a.hybridExcluded,
    coverageOfDebtFunds: a.value.coverage ?? 1, ...(funds ? { funds, hybridCr } : {}),
  }, 'years', { sources: a.value.prov.sources, method: `${METHOD} ScopeLookthrough.debt.modifiedDuration (DebtAverage)` });
}

/** W-208 round 2 (D252): the year's cess and surcharge from engine/tax/rules.ts for the financial year of the tax date. */
export function taxYearOf(day: number, table: TaxRuleTable = TAX_RULES_V1): TaxYearFacts {
  const fy = financialYearOf(day as never);
  const cess = table.cess.years.find((y) => fy >= y.fyFrom && fy <= y.fyTo)?.rate ?? null;
  const sc = table.surcharge.years.find((y) => fy >= y.fyFrom && fy <= y.fyTo) ?? null;
  const newMax = sc?.maxNewRegime ?? null;
  const slab = sc === null ? null : newMax !== null && newMax > sc.max ? { r: newMax, regime: 'new' as const } : { r: sc.max, regime: 'old' as const };
  // the special-rate capital gains: s111a, s112a and s112 before the tax year 2026-27, s196 to s198 from it
  const cats = fy >= 2026 ? ['s196', 's197', 's198'] : ['s111a', 's112a', 's112'];
  const capped = cats.every((c) => table.surcharge.capCategories.some((x) => x.category === c && fy >= x.fyFrom && (x.fyTo === null || fy <= x.fyTo)));
  const flat = sc === null ? null : capped ? Math.min(sc.max, table.surcharge.capRate) : Math.max(sc.max, newMax ?? 0);
  return { fy, cess, slabSurchargeMax: slab?.r ?? null, slabSurchargeRegime: slab?.regime ?? null, flatSurchargeMax: flat, flatSurchargeCapped: capped, uncappedSurchargeMax: sc === null ? null : Math.max(sc.max, newMax ?? 0), ratesMissing: i21RatesMissing(day as never) };
}

function taxOf(input: Stage2Input): Stage2Facts['tax'] {
  const t = input.taxLots;
  if (!t) return gap(STATUS.NOT_AVAILABLE, input.noTaxWhy ?? 'no tax lots: the tax split needs the transactions (IRR) file');
  const rules = i21ByInst();
  const by = new Map<string, TaxPositionRecord[]>();
  for (const r of [...t.positions, ...t.unreconciled, ...t.unmapped]) by.set(r.holdingId as string, [...(by.get(r.holdingId as string) ?? []), r]);
  const inScope = new Set(input.facts.holdings.map((h) => h.id));
  const prov: Provenance = { sources: ['IRR', 'TAX_RULES', 'tax-rules'], method: `${METHOD} the tax lots (engine/tax/lots.ts computeTaxLots), each lot record at its own I-21 row's rates; the year's cess and surcharge from engine/tax/rules.ts`, asOf: dayToIso(t.asOn) };
  const holdings: Record<string, Value<HoldingTaxFacts>> = {};
  const add = (xs: Array<number | null>): number | null => (xs.some((x) => x === null) ? null : (xs as number[]).reduce((s, x) => s + x, 0));
  const unclassOf = (r: TaxPositionRecord): number | null => (r.unclassified.cmv === 0 && r.unclassified.gain === null ? 0 : r.unclassified.gain);
  for (const [id, rs] of by) {
    if (!inScope.has(id)) continue;
    const parts: TaxPartFacts[] = rs.map((r) => {
      const row = r.taxRule ? rules.get(r.taxRule) : undefined;
      return { splitPart: r.splitPart, taxRule: r.taxRule, ltGain: r.lt.gain, stGain: r.st.gain, unclassifiedGain: unclassOf(r), ltRate: row?.lt.rate ?? null, stRate: row?.st.rate ?? null, status: r.status, fundLevel: row?.fundLevel === true, passThrough: row?.passThrough === true,
        capitalGains: !/crypto|virtual digital/i.test(r.taxRule ?? '') };
    });
    holdings[id] = have<HoldingTaxFacts>({
      cmvRupees: rs.reduce((s, r) => s + r.cmv, 0), ltGain: add(parts.map((x) => x.ltGain)), stGain: add(parts.map((x) => x.stGain)),
      unclassifiedGain: add(parts.map((x) => x.unclassifiedGain)), parts,
    }, 'inr', prov);
  }
  return have({ year: taxYearOf(t.asOn), holdings }, 'inr', prov);
}

const PEER_FOF = /\bfofs?\b|fund\s+of\s+funds?\b/i;
/** W-217 (D259): the index funds and ETFs of the fund returns tables (the Index sheet of MF_PERF and MF_PERF_DIRECT; growth
 * option only, no fund of funds), each with its own base ratio from the Expense Ratio file (its own key's ratio), as they are. */
export function indexPeerLinesOf(t: PeerTables): IndexPeerLine[] {
  const out: IndexPeerLine[] = [];
  const er = t.erTable ?? {};
  for (const [table, block, asOf] of [['regular', t.regular, t.regularAsOf], ['direct', t.direct, t.directAsOf]] as const) {
    if (!block) continue;
    for (const [key, x] of Object.entries(block)) {
      const rec = x as { sheet?: unknown; r?: Record<string, unknown> } | null;
      if (!rec || rec.sheet !== 'Index' || PEER_FOF.test(key) || /idcw|dividend/i.test(key)) continue;
      const r = Object.hasOwn(er, key) ? num((er[key] as { r?: unknown } | null)?.r) : null;
      out.push({ key, name: key, table, r1y: num(rec.r?.['1Y']), r3y: num(rec.r?.['3Y']), terBp: r === null ? null : Math.round(r * 1e4 * 1e6) / 1e6, asOf });
    }
  }
  return out.sort((a, c) => (a.table < c.table ? -1 : a.table > c.table ? 1 : a.key < c.key ? -1 : a.key > c.key ? 1 : 0));
}

/** W-208 round 5: the index returns table as it is (BENCH_RET: a name and returns by period, percent a year). */
export function indexReturnsOf(input: Pick<Stage2Input, 'benchRet'>): Value<IndexReturnFacts> {
  const b = input.benchRet;
  if (!b) return gap(STATUS.NOT_AVAILABLE, 'the page carries no index returns table');
  const indexes: IndexReturnLine[] = Object.entries(b.block).flatMap(([key, x]) => {
    const rec = x as { name?: unknown; r?: Record<string, unknown> } | null;
    if (!rec || typeof rec.name !== 'string') return [];
    return [{ key, name: rec.name, totalReturn: /\btri\b|total return/i.test(rec.name), r1y: num(rec.r?.['1Y']), r3y: num(rec.r?.['3Y']) }];
  }).sort((a, c) => (a.key < c.key ? -1 : a.key > c.key ? 1 : 0));
  const prov: Provenance = { sources: ['BENCH_RET'], method: `${METHOD} the index returns table the performance tables read (BENCH_RET)` };
  if (b.asOf) prov.asOf = b.asOf;
  return have<IndexReturnFacts>({ asOf: b.asOf, indexes, ...(b.peers ? { peers: indexPeerLinesOf(b.peers) } : {}) }, 'pct', prov);
}

/** W-208 round 4: the cost section's lines on the scope (engine/cost.ts portfolioCost, every distributor), as the IPS
 * "Portfolio Cost" row reads them (next-adapter.ts ipsOf makes the same call): the cost page's evidence table. */
function costOf(input: Stage2Input): Value<Stage2CostFacts> {
  if (!input.erTable) return gap(STATUS.NOT_AVAILABLE, 'this page carries no Expense Ratio file');
  const inScope = new Set<string>(input.scope.basis.holdingIds);
  const held = input.holdings.filter((h) => inScope.has(h.id));
  const c = portfolioCost(held, { ...(input.costChoice ?? { plan: 'regular', distributor: null, overrides: {} }), distributor: null }, input.erTable);
  if (!(c.covCmv > 0)) return gap(STATUS.NOT_AVAILABLE, 'no holding of the scope has a cost line');
  return have<Stage2CostFacts>({
    bookCr: c.totalCmv, pricedCr: c.covCmv, totalBp: c.fullWtdSum * 1e4,
    lines: c.schemes.map((x) => ({ name: x.name, group: x.group, cr: x.cmv, er: x.er, source: x.source, rupeesPerYear: x.er === null ? null : x.cmv * 1e7 * x.er, edited: x.edited })),
  }, 'inr', { sources: ['MF_ER_TABLE'], method: `${METHOD} engine/cost.ts portfolioCost (the IPS Portfolio Cost row's computation)` });
}

/** The facts with the stage-2 facts added. Pure: the same inputs give the same facts. */
export function withStage2(input: Stage2Input): PortfolioFacts {
  const f = input.facts;
  const stage2: Stage2Facts = {
    risk: riskOf(input), debtQuality: debtQualityOf(input.scope), duration: durationOf(input.scope, input),
    fundOfFunds: f.funds.filter((x) => isFundOfFundsName(x.label) || isFundOfFundsName(x.category)).map((x) => x.key).sort(),
    tax: taxOf(input),
    ...(input.erTable !== undefined ? { cost: costOf(input) } : {}),
    ...(input.benchRet !== undefined ? { indexReturns: indexReturnsOf(input) } : {}),
  };
  return { ...f, stage2 };
}
