// The stage-2 facts of the CURRENT page (W-208 round 5, for a later piece): from the model index.html's engine returns for a
// scope (07_engine.js computeReview) and its REFDATA, the same Stage2Facts block the new dashboard's stage-2 adapter
// (stage2-adapter.ts) fills, added to the stage-1 facts the current page's adapter (legacy-adapter.ts, W-206) makes. Like
// both adapters it COPIES: every figure is the current page's own, or the output of a rule both dashboards share (imported,
// never copied); what the page does not hold is a named gap, or, where a field no stage-2 test reads has no source on the
// page, listed in LEGACY_STAGE2_SOURCES with what is missing. Pure: no browser global, no clock.
//
// Where the page holds each fact, and what is missing (LEGACY_STAGE2_SOURCES gives the same in data):
//   - risk (CIO-D3): REFDATA.MF_RISK read by the MF Analysis section's own rule. On the page that rule is UI-side
//     (11_app_ui.js renderMFAnalysis); its port (engine/mf-analysis.ts mfAnalysis: the name matcher, the former-names list,
//     the five-year age gate on MF_PERF's inception dates, the category universes) is run here on the page's holdings
//     (name, category, asset, product, perfKey, cmvCr), with the risk date of the page's REFDATA.DATA_DATES.risk (W-217;
//     without it a named gap, never the review's date).
//   - debtQuality (CIO-F2): model.debtAnalytics: exposureCr and the seven rating groups as shares (ratings: {k, pct}); each
//     group's Crore is its share of the exposure. MISSING on the page: the three buckets of the house rating map (credit,
//     high grade, lower grade), the defaulted part and the unmapped and not-rated parts: missing values (null, named in
//     notOnFile), never zero (W-217); F2 reads the groups, and with the default unknown it says nothing of a default.
//   - duration (CIO-I2): model.debtAnalytics.avgModDur (weighted by debt exposure across the pure debt and hybrid funds that
//     have the figure, its basis text), mfCount and hybridCount. MISSING: the debt exposure the average rests on and the
//     share of the funds' exposure that has the figure: recomputed from debtAnalytics.funds (each fund's exposure) and
//     MF_PERF ModDur (the figure the engine averages), and the recomputed average checked against the page's.
//   - fundOfFunds (CIO-H3): the fund-of-funds word rule (engine/lookthrough/index-proxy.ts) on the funds' names and
//     categories, as on the new dashboard.
//   - tax (CIO-X4): model.taxation.positions (and unreconciled), Crore, by client and instrument name: long-term, short-term
//     and unknown gain per position, the instrument class; the rates from the I-21 table (engine/tax/classify.ts), the
//     year's cess and surcharge from engine/tax/rules.ts. The page keeps both records of a holding bought on both sides of
//     1 Apr 2023 (07_engine.js splitPart) and both are read here, each at its own class's rates. MISSING: the split part's
//     name on each record, the lot status beyond reconciled or not.
//   - PMS and AIF lines (CIO-G1, CIO-G3) and purchase dates (CIO-X2, CIO-G3): in the stage-1 facts the current page's
//     adapter already makes (holdings' product, value, purchase date, the IRR file's XIRR and money put in).
//   - indexReturns (CIO-D6): REFDATA.BENCH_RET, the table the page's performance section reads, at the date the caller
//     gives (VINTAGE's, as the new dashboard reads it).

import type { MissingValue, Provenance, Unit, Value } from '../model/value.ts';
import { STATUS } from '../model/status.ts';
import type { Holding } from '../model/holding.ts';
import { formerNamesOf, mfAnalysis, type MfRiskTable } from '../engine/mf-analysis.ts';
import { isFundOfFundsName } from '../engine/lookthrough/index-proxy.ts';
import { i21ByInst } from '../engine/tax/classify.ts';
import { dayToIso, parseDayText } from '../engine/dates.ts';
import type { DebtQualityFacts, DurationFacts, ExposureLine, HoldingTaxFacts, PortfolioFacts, Stage2Facts, TaxPartFacts } from './facts.ts';
import { indexReturnsOf, riskFromMfa, taxYearOf, type PeerTables } from './stage2-adapter.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- the current page's model is untyped JavaScript */
type Any = any;

const METHOD = 'insights legacy stage-2 adapter: copied from the current page\'s';
const gap = (status: MissingValue['status'], reason: string): MissingValue => ({ kind: 'missing', status, reason });
const have = <T>(v: T, unit: Unit, prov: Provenance): Value<T> => ({ kind: 'value', v, unit, prov });
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : null);

export type LegacyStage2Input = {
  /** computeReview's return for the scope (the model the stage-1 facts were made from). */
  model: Any;
  /** The stage-1 facts of the same model (legacy-adapter.ts legacyFactsOf): its holding ids are h1, h2, ... in the order of
   * the model's holdings that have a value. */
  facts: PortfolioFacts;
  ref: {
    MF_RISK?: Any; MF_BENCHMARKS?: Any; MF_PERF?: Any; MF_PERF_DIRECT?: Any; VINTAGE?: Any; OWNER_FUND_ALIASES?: Any; BENCH_RET?: Any;
    /** W-217: the page's own data dates ("30 Nov 2026"): .risk is the risk ratios' date. */
    DATA_DATES?: Any;
  };
  /** The page's as-on text ("30 Sep 2026"). */
  asOnText: string;
  /** The date of the index returns table, ISO (VINTAGE's date for BENCH_RET); absent: no index returns. */
  benchAsOf?: string | null;
  /** W-217 (D259): the page's Expense Ratio table (MF_ER_TABLE), for CIO-D6's peers; with it the peers are read from the
   * page's REFDATA.MF_PERF and MF_PERF_DIRECT at its DATA_DATES.performance and .direct. Absent: no peers (a named gap). */
  erTable?: Readonly<Record<string, unknown>> | null;
};

/** Where each stage-2 fact is held on the current page and what is missing there (in data, for the report and the tests). */
export const LEGACY_STAGE2_SOURCES: ReadonlyArray<{ fact: string; held: string; missing: string | null }> = [
  { fact: 'risk', held: 'REFDATA.MF_RISK, read by the MF Analysis rule (UI-side on the page; its port engine/mf-analysis.ts run on the page\'s holdings), at REFDATA.DATA_DATES.risk', missing: null },
  { fact: 'debtQuality', held: 'model.debtAnalytics.exposureCr and .ratings (seven groups, shares)', missing: 'the house map\'s three buckets, the defaulted part, the unmapped and not-rated parts (missing values, named in notOnFile)' },
  { fact: 'duration', held: 'model.debtAnalytics.avgModDur, .mfCount, .hybridCount, .basis', missing: 'the base exposure and the share with a figure: recomputed from debtAnalytics.funds and MF_PERF ModDur' },
  { fact: 'fundOfFunds', held: 'the fund-of-funds word rule on the funds\' names and categories', missing: null },
  { fact: 'tax', held: 'model.taxation.positions and .unreconciled (Crore, by client and name; class, lt / st / unknown gain)', missing: 'the split part\'s name (the page keeps both records of a split holding, and both are read); a lot status beyond reconciled or not' },
  { fact: 'PMS and AIF lines, purchase dates', held: 'the stage-1 facts (legacy-adapter.ts): product, value, purchaseDate, the IRR file\'s XIRR and money put in', missing: null },
  { fact: 'indexReturns', held: 'REFDATA.BENCH_RET at the caller\'s date', missing: null },
];

/** The page's holdings with a value, in order, with the ids the stage-1 adapter gives them (h1, h2, ...). */
const rowsOf = (model: Any): Array<{ id: string; h: Any }> => (model.holdings ?? []).filter((h: Any) => num(h.cmvCr) !== null).map((h: Any, i: number) => ({ id: `h${i + 1}`, h }));

/** A page holding in the shape the MF Analysis port reads (instrument name, category, asset class, product, value, and the
 * page's MF_PERF key as a confident match: the key the page itself reads the fund by). */
function asHolding(id: string, h: Any): Holding {
  const key = h.perfKey && h.perfSrc === 'MF' ? String(h.perfKey) : null;
  return {
    id, instrumentName: String(h.name), categoryLabel: h.category ?? null, assetClass: h.asset ?? null, product: h.product ?? '', productLabel: h.product ?? null,
    cmv: { kind: 'value', v: Number(h.cmvCr), unit: 'cr', prov: { sources: [], method: METHOD } }, inclusion: { status: 'included' },
    instrument: key ? { productClass: 'MF', vendorKey: key, resolution: { confidence: 'exact' } } : null,
  } as unknown as Holding;
}

function riskOf(inp: LegacyStage2Input, rows: Array<{ id: string; h: Any }>): Stage2Facts['risk'] {
  const risk = inp.ref.MF_RISK as MfRiskTable | undefined;
  if (!risk || Object.keys(risk).length === 0) return gap(STATUS.NOT_AVAILABLE, 'the page carries no risk ratios (MF_RISK)');
  // W-217: the risk ratios' date is the page's own REFDATA.DATA_DATES.risk; without it the risk facts are a named gap (the
  // review's date is never a stand-in: the five-year gate and the records' date read it)
  const riskDate = inp.ref.DATA_DATES?.risk;
  if (typeof riskDate !== 'string' || parseDayText(riskDate) === null) return gap(STATUS.NOT_AVAILABLE, 'the page gives no date for its risk ratios (REFDATA.DATA_DATES.risk)');
  const m = mfAnalysis({
    holdings: rows.map((r) => asHolding(r.id, r.h)), risk, benchmarks: inp.ref.MF_BENCHMARKS ?? {}, inception: inp.ref.MF_PERF ?? null, benchRet: inp.ref.BENCH_RET ?? null,
    riskDate, formerNames: formerNamesOf(inp.ref.OWNER_FUND_ALIASES),
  });
  if (!m.present) return gap(STATUS.NOT_APPLICABLE, 'the scope holds no equity mutual fund (MF Analysis)');
  const byId = new Map(rows.map((r) => [r.id, String(r.h.name)]));
  return riskFromMfa(m, inp.facts.funds, (id) => byId.get(id) ?? null);
}

function debtQualityOf(model: Any): Value<DebtQualityFacts> {
  const d = model.debtAnalytics;
  const exp = num(d?.exposureCr);
  if (!d || !d.hasData || exp === null || !(exp > 0)) return gap(STATUS.NOT_APPLICABLE, 'the page\'s debt analytics hold no exposure');
  const groups: ExposureLine[] = (d.ratings ?? []).filter((r: Any) => num(r.pct) !== null).map((r: Any) => ({ key: String(r.k), label: String(r.k), cr: (exp * Number(r.pct)) / 100, pct: Number(r.pct) }));
  const unrated = groups.filter((g) => /^unrated$/i.test(g.label)).reduce((t, g) => t + g.cr, 0);
  return have<DebtQualityFacts>({
    exposureCr: exp, creditCr: exp, highGradeCr: null, unratedCr: unrated, lowerGradeCr: null, groups, inDefaultCr: null, unmappedCr: null, notRatedCr: null,
    notOnFile: ['highGradeCr', 'lowerGradeCr', 'inDefaultCr', 'unmappedCr', 'notRatedCr'],
    mapVersion: 'the page\'s seven rating groups', mapApproved: false,
  }, 'cr', { sources: ['DEBT_ANALYTICS'], method: `${METHOD} debtAnalytics (exposureCr, ratings)` });
}

function durationOf(inp: LegacyStage2Input, rows: Array<{ id: string; h: Any }>): Value<DurationFacts> {
  const d = inp.model.debtAnalytics;
  const years = num(d?.avgModDur);
  if (!d || years === null) return gap(STATUS.NOT_AVAILABLE, 'the page gives no average modified duration');
  const perf = inp.ref.MF_PERF ?? {};
  const byName = new Map(rows.map((r) => [String(r.h.name), r.h]));
  const fs: Any[] = (d.funds ?? []).filter((f: Any) => num(f.exp) !== null && Number(f.exp) > 0);
  let base = 0; let all = 0; let w = 0; let withN = 0; let withoutN = 0;
  const funds: NonNullable<DurationFacts['funds']> = [];
  for (const f of fs) {
    const h = byName.get(String(f.name));
    const key = h?.perfKey ?? null;
    const y = key !== null && Object.hasOwn(perf, key) ? num(perf[key]?.debt?.ModDur) : null;
    const exp = Number(f.exp);
    all += exp;
    if (y !== null) { base += exp; w += exp * y; withN++; } else withoutN++;
    if (!/hybrid/i.test(String(f.src ?? ''))) funds.push({ holdingId: rows.find((r) => r.h === h)?.id ?? String(f.name), name: String(f.name), cr: Number(f.cmv ?? exp), years: y });
  }
  if (!(base > 0)) return gap(STATUS.NOT_AVAILABLE, 'no debt fund of the page has a modified duration on file');
  return have<DurationFacts>({
    years, baseCr: base, lookedThrough: 1, fundsWith: withN, fundsWithout: withoutN, coverageOfDebtFunds: all > 0 ? base / all : 1,
    funds: funds.sort((a, b) => b.cr - a.cr || (a.name < b.name ? -1 : 1)), hybridCr: Math.max(0, base - funds.filter((f) => f.years !== null).reduce((t, f) => t + f.cr, 0)),
  }, 'years', { sources: ['MF_PERF', 'DEBT_ANALYTICS'], method: `${METHOD} debtAnalytics.avgModDur; the base and the share with a figure from debtAnalytics.funds and MF_PERF ModDur (recomputed average ${(w / base).toFixed(4)})` });
}

function taxOf(inp: LegacyStage2Input, rows: Array<{ id: string; h: Any }>): Stage2Facts['tax'] {
  const t = inp.model.taxation;
  if (!t || !t.hasData) return gap(STATUS.NOT_AVAILABLE, 'the page has no tax positions: the tax split needs the transactions (IRR) file');
  const rules = i21ByInst();
  const idOf = new Map<string, string>();
  for (const r of rows) { const k = `${String(r.h.client ?? '').trim()}\u0000${String(r.h.name)}`; if (!idOf.has(k)) idOf.set(k, r.id); }
  const inScope = new Set(inp.facts.holdings.map((h) => h.id));
  const holdings: Record<string, Value<HoldingTaxFacts>> = {};
  const day = parseDayText(String(t.asOn ?? inp.asOnText)) ?? parseDayText(inp.asOnText);
  const prov: Provenance = { sources: ['IRR', 'TAX_RULES'], method: `${METHOD} taxation.positions (Crore, to rupees); the I-21 rates and the year's cess and surcharge` };
  const parts = new Map<string, TaxPartFacts[]>();
  const cmv = new Map<string, number>();
  const take = (p: Any, status: string): void => {
    const id = idOf.get(`${String(p.client ?? '').trim()}\u0000${String(p.name)}`);
    if (!id || !inScope.has(id)) return;
    const cls = p.cls ? String(p.cls) : null;
    const row = cls ? rules.get(cls) : undefined;
    const rs = (x: unknown): number | null => (num(x) === null ? null : Number(x) * 1e7);
    parts.set(id, [...(parts.get(id) ?? []), {
      splitPart: null, taxRule: cls, ltGain: rs(p.ltGain), stGain: rs(p.stGain), unclassifiedGain: rs(p.unknownGain) ?? 0, ltRate: row?.lt.rate ?? null, stRate: row?.st.rate ?? null,
      status, fundLevel: row?.fundLevel === true, passThrough: row?.passThrough === true, capitalGains: !/crypto|virtual digital/i.test(cls ?? ''),
    }]);
    cmv.set(id, (cmv.get(id) ?? 0) + (num(p.cmv) ?? 0) * 1e7);
  };
  for (const p of t.positions ?? []) take(p, 'ok');
  for (const p of t.unreconciled ?? []) take(p, 'unreconciled');
  const add = (xs: Array<number | null>): number | null => (xs.some((x) => x === null) ? null : (xs as number[]).reduce((s, x) => s + x, 0));
  for (const [id, ps] of parts) {
    holdings[id] = have<HoldingTaxFacts>({ cmvRupees: cmv.get(id) ?? 0, ltGain: add(ps.map((x) => x.ltGain)), stGain: add(ps.map((x) => x.stGain)), unclassifiedGain: add(ps.map((x) => x.unclassifiedGain)), parts: ps }, 'inr', prov);
  }
  if (day === null) return gap(STATUS.NOT_AVAILABLE, 'the page\'s tax date does not read');
  return have({ year: taxYearOf(day), holdings }, 'inr', prov);
}

/** W-217: the page's fund returns tables and their own dates (DATA_DATES "15 Dec 2026", as ISO), for CIO-D6's peers. */
function peersOf(inp: LegacyStage2Input): PeerTables {
  const iso = (t: unknown): string | null => { const d = typeof t === 'string' ? parseDayText(t) : null; return d === null ? null : dayToIso(d); };
  const dd = inp.ref.DATA_DATES ?? {};
  return { regular: inp.ref.MF_PERF ?? null, regularAsOf: iso(dd.performance), direct: inp.ref.MF_PERF_DIRECT ?? null, directAsOf: iso(dd.direct), erTable: inp.erTable ?? null };
}

/** The current page's facts with the stage-2 facts added. Pure: the same inputs give the same facts. */
export function withLegacyStage2(inp: LegacyStage2Input): PortfolioFacts {
  const f = inp.facts;
  const rows = rowsOf(inp.model);
  const stage2: Stage2Facts = {
    risk: riskOf(inp, rows), debtQuality: debtQualityOf(inp.model), duration: durationOf(inp, rows),
    fundOfFunds: f.funds.filter((x) => isFundOfFundsName(x.label) || isFundOfFundsName(x.category)).map((x) => x.key).sort(),
    tax: taxOf(inp, rows),
    ...(inp.benchAsOf !== undefined ? { indexReturns: indexReturnsOf({ benchRet: inp.ref.BENCH_RET ? { block: inp.ref.BENCH_RET, asOf: inp.benchAsOf, ...(inp.erTable ? { peers: peersOf(inp) } : {}) } : null }) } : {}),
  };
  return { ...f, stage2 };
}
