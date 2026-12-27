// MF Analysis (parity rows U-30, E-63, E-12; slides C-18 and C-19): the live page's renderMFAnalysis (11_app_ui.js) ported
// rule for rule, with its age gate (09_parsers.js mfaAgeStatus, mfaMask, ddMinusYears; KI-053):
//   - the equity mutual funds of the book (Asset "Equity", a product naming a mutual fund, no non-equity category word);
//   - each fund's risk record from the in-house risk ratios (MF_RISK): the fund's own record by the words that
//     name it, never another fund's that shares part of the name (D231); its display category (the base file's, else the record's) and its risk category (CAT_ALIAS);
//   - the five-year gate: a fund younger than five years at the risk date, or whose age cannot be told, has every ratio
//     and the rolling return blanked, and is counted;
//   - the same fund held more than once is one row (its market values added);
//   - the universe average per risk category (the mean over the funds that report each figure, with the count), the
//     category benchmarks (CAT_BMS) and their rows; green or red against the universe average;
//   - the rationale paragraphs and the verdict (how many of seven figures beat the universe average).
// No Screener score or rank is read: the live tab reads none (D-026 is not touched). Only included holdings count: a
// holding without a market value (OD-8) is left out, as the live model leaves it out; a blank Asset label stays unknown
// (OD-7), so such a holding is not an equity fund here. Pure.

import { isMutualFundHolding } from './classify/mutual-fund.ts';
import { normalizeV2 } from './match/normalize.ts';
import { HOLDS_TRACKERS, isIndexFund, isTrackerFundOfFunds, nameWords, ownIndexKey } from './returns/own-index.ts';
import { activePeers, riskOnFile } from './risk-on-file.ts';
import type { Holding } from '../model/holding.ts';
import perf from '../config/performance.json' with { type: 'json' };

export type RiskMetric = 'beta' | 'sd' | 'alpha' | 'sortino' | 'sharpe' | 'corr' | 'ir' | 'dc' | 'r3y';
export const RISK_METRICS: readonly RiskMetric[] = ['beta', 'sd', 'alpha', 'sortino', 'sharpe', 'corr', 'ir', 'dc', 'r3y'];
/** One fund's record in MF_RISK: ratios as the file holds them (sd, alpha, dc in percent numbers; r3y a fraction). */
export type RiskRecord = { cat?: string } & Partial<Record<RiskMetric, number | string | null>>;
export type MfRiskTable = Readonly<Record<string, RiskRecord>>;
/** MF_BENCHMARKS: a benchmark's SD, Sortino, Sharpe and 3Y rolling return on the funds' basis. */
export type MfBenchTable = Readonly<Record<string, Partial<Record<RiskMetric, number | string | null>>>>;
/** MF_PERF entries, for the inception date only. */
export type InceptionTable = Readonly<Record<string, { inception?: string | null; sheet?: unknown }>>;

export type AgeStatus = 'ok' | 'young' | 'unresolved';

export type MfaInput = {
  holdings: readonly Holding[];
  risk: MfRiskTable | null;
  benchmarks: MfBenchTable | null;
  /** The index returns table (BENCH_RET), for its names: an index fund is set against its own index only (CR-0036, item 4). */
  benchRet?: Readonly<Record<string, { name?: string } | undefined>> | null;
  inception: InceptionTable | null;
  /** The risk ratios' date as the live page writes it ("30 Nov 2026"): DATA_DATES.risk, else .performance, else the as-on. */
  riskDate: string;
  /** D233: former names by present vendor key (formerNamesOf); absent: no former-name step. */
  formerNames?: FormerNames | null;
};

export const isN = (v: unknown): boolean => v != null && v !== '' && !Number.isNaN(Number(v));
export const better = (v: unknown, u: unknown, hiGood: boolean): boolean => (hiGood ? Number(v) > Number(u) : Number(v) < Number(u));
/** CR-0036: a figure against its average, at the two decimals both are printed with (a rolling return in percent): two
 * figures that print alike are the same, so neither is better. The colour, the count and the words all read this. */
export const sameAsPrinted = (v: unknown, u: unknown, pct = false): boolean => (Number(v) * (pct ? 100 : 1)).toFixed(2) === (Number(u) * (pct ? 100 : 1)).toFixed(2);

// ---- the tab's name matcher (v7: cap-compound canon + closeness scoring) ----
const normStr = (n: string): string => n.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const CAPPAIRS: ReadonlyArray<[string, string]> = [['mid cap', 'midcap'], ['small cap', 'smallcap'], ['large cap', 'largecap'], ['flexi cap', 'flexicap'], ['multi cap', 'multicap'], ['micro cap', 'microcap'], ['mid small', 'midsmall']];
const CAP_RE = CAPPAIRS.map(([a, b]) => [new RegExp(`\\b${a}\\b`, 'g'), b] as const);
function canon(n: string): string {
  let s = normStr(n);
  for (const [re, b] of CAP_RE) s = s.replace(re, b);
  return s;
}
const JUNK = new Set(['reg', 'regular', 'direct', 'growth', 'g', 'idcw', 'plan', 'the', 'of', 'dir']);

/** Words that do not tell two funds of one house apart: one file writes "Focused Equity Fund", "Mid-Cap Opportunities", "Gr", the
 * other does not. */
const GENERIC = new Set(['fund', 'funds', 'equity', 'opp', 'gr', 'payout']);
/** A house has one tax-saving fund under each index: "ELSS Tax Saver" and "ELSS" are the same one. */
const ELSS_WORDS = new Set(['tax', 'saver', 'sav']);
/** The words and numbers that name a fund (match/normalize.ts: caps joined, houses and common words in one spelling), whatever its
 * plan and option. */
export function fundWords(n: string): string {
  const w = normalizeV2(n).filter((t) => !GENERIC.has(t));
  return (w.includes('elss') ? w.filter((t) => !ELSS_WORDS.has(t)) : w).sort().join(' ');
}

/** The matcher (D231): the fund's own record, by its name as written or by the words that name it (its IDCW record, say); never a
 * record that only shares part of the name, which is another fund's, nor the direct plan's record for another plan. No record: the
 * fund shows dashes. */
export function riskMatcher(table: MfRiskTable): (name: string) => RiskRecord | null {
  const direct = (k: string): boolean => /\b(direct|dir)\b/i.test(k);
  const byWords = new Map<string, string[]>();
  for (const k of Object.keys(table)) { const w = fundWords(k); const l = byWords.get(w); if (l) l.push(k); else byWords.set(w, [k]); }
  return (name) => {
    if (!name) return null;
    if (Object.prototype.hasOwnProperty.call(table, name)) return table[name] as RiskRecord;
    const w = fundWords(name);
    const keys = (w === '' ? [] : byWords.get(w) ?? []).filter((k) => direct(name) || !direct(k));
    const key = keys.find((k) => canon(k) === canon(name)) ?? keys.find((k) => direct(k) === direct(name)) ?? keys[0];
    return key === undefined ? null : table[key] as RiskRecord;
  };
}

/** D233: a renamed scheme's former names, by its present Regular and Direct vendor keys, read off the owner's renamed-scheme list
 * (data/owner/fund-aliases.json: old name -> present name, read the other way round). Lines that share a target keep their order. */
export type FormerNames = Readonly<Record<string, readonly string[]>>;
export function formerNamesOf(aliases: unknown): FormerNames {
  const out: Record<string, string[]> = {};
  const lines = (aliases as { aliases?: unknown } | null)?.aliases;
  if (!Array.isArray(lines)) return out;
  for (const l of lines as Array<Record<string, unknown>>) {
    if (typeof l?.oldName !== 'string') continue;
    for (const k of [l.regular, l.direct]) if (typeof k === 'string' && k !== '') (out[k] ??= []).push(l.oldName);
  }
  return out;
}
/** D233: the record still filed under a former name of the fund identified by `key`, asked only when the fund has no record of its
 * own: each former name the list gives for that key, through the same matcher (the same words, never a similar name), in the
 * identified plan (a Regular plan never takes a Direct record). */
export function formerRecord(match: (name: string) => RiskRecord | null, former: FormerNames | null | undefined, key: string | null): RiskRecord | null {
  if (!key || !former || !Object.prototype.hasOwnProperty.call(former, key)) return null;
  const dir = /\b(direct|dir)\b/i.test(key);
  for (const old of former[key] as readonly string[]) { const r = match(dir ? `${old} Direct Plan` : old); if (r) return r; }
  return null;
}

// ---- universe averages and categories ----
export type Universe = { count: number } & Partial<Record<RiskMetric, number | null>> & { n: Partial<Record<RiskMetric, number>> };

/** The averages of `table`'s records; a category only `named` holds has none (no active fund). */
export function universeOf(table: MfRiskTable, named: MfRiskTable = table): Record<string, Universe> {
  const groups: Record<string, RiskRecord[]> = {};
  for (const k of Object.keys(named)) groups[((named[k] as RiskRecord).cat ?? '').trim() || 'Other'] ??= [];
  for (const k of Object.keys(table)) {
    const r = table[k] as RiskRecord;
    const c = (r.cat ?? '').trim() || 'Other';
    (groups[c] ??= []).push(r);
  }
  const out: Record<string, Universe> = {};
  for (const [c, fds] of Object.entries(groups)) {
    const u: Universe = { count: fds.length, n: {} };
    for (const m of RISK_METRICS) {
      const vals = fds.map((f) => f[m]).filter(isN).map(Number);
      u[m] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      u.n[m] = vals.length;
    }
    out[c] = u;
  }
  return out;
}

const CAT_ALIAS: Readonly<Record<string, string>> = {
  'large cap fund': 'Large Cap', 'large cap': 'Large Cap', 'large cap funds': 'Large Cap',
  'mid cap fund': 'Mid Cap', 'mid cap': 'Mid Cap', 'mid cap funds': 'Mid Cap',
  'small cap fund': 'Small Cap', 'small cap': 'Small Cap', 'small cap funds': 'Small Cap',
  'large & mid cap fund': 'Large & Mid Cap', 'large and mid cap fund': 'Large & Mid Cap',
  'large & mid cap funds': 'Large & Mid Cap', 'large & mid cap': 'Large & Mid Cap',
  'flexi cap fund': 'Flexi Cap', 'flexi cap funds': 'Flexi Cap', 'flexi cap': 'Flexi Cap',
  'multi cap fund': 'Multi Cap', 'multi cap funds': 'Multi Cap', 'multi cap': 'Multi Cap',
  'focused fund': 'Focused', 'focused funds': 'Focused', focused: 'Focused',
  elss: 'ELSS', 'tax saver': 'ELSS', 'equity linked savings scheme': 'ELSS', 'equity linked savings schemes': 'ELSS',
  // CR-0036: Value and Contra are two peer sets; a combined label is settled by the fund's own record (peerCategory)
  contra: 'Contra', 'contra fund': 'Contra', 'contra funds': 'Contra', value: 'Value', 'value fund': 'Value', 'value funds': 'Value',
  'dividend yield fund': 'Dividend Yield', 'dividend yield funds': 'Dividend Yield', 'dividend yield': 'Dividend Yield',
  'sectoral / thematic': 'Thematic/Sectoral', 'sectoral/thematic': 'Thematic/Sectoral',
  thematic: 'Thematic/Sectoral', sectoral: 'Thematic/Sectoral', sector: 'Thematic/Sectoral',
  'sectoral / thematic funds': 'Thematic/Sectoral',
  'index fund / etf': 'Index', 'index fund/etf': 'Index', 'index fund': 'Index',
  etf: 'Index', index: 'Index', 'index funds': 'Index',
};

export function resolveRRCat(cat: string | null, uni: Readonly<Record<string, Universe>>): string | null {
  if (!cat) return null;
  const lo = cat.trim().toLowerCase();
  const own = (k: string): string | undefined => (Object.prototype.hasOwnProperty.call(CAT_ALIAS, k) ? CAT_ALIAS[k] : undefined);
  if (own(lo)) return own(lo) as string;
  if (lo.slice(-1) === 's' && own(lo.slice(0, -1))) return own(lo.slice(0, -1)) as string;
  const stripped = lo.replace(/ funds?$/, '').trim();
  if (own(stripped)) return own(stripped) as string;
  if (Object.prototype.hasOwnProperty.call(uni, cat.trim())) return cat.trim();
  const nc = normStr(cat);
  const uk = Object.keys(uni);
  for (const k of uk) if (normStr(k) === nc) return k;
  const ct = normStr(cat).replace(/ fund[s]?/, '').trim();
  for (const k of uk) if (normStr(k).replace(/ fund[s]?/, '').trim() === ct) return k;
  return null;
}

/** A label that names both peer sets ("Value / Contra Fund", as a base file writes SEBI's shared limb). */
const VALUE_OR_CONTRA = /^\s*value\s*(?:\/|&|and|or)?\s*contra(?:\s+funds?)?\s*$/i;
/** CR-0036: the category a fund is listed and compared under. A combined Value / Contra label takes the set the fund's own
 * risk record names; with no such record the label stays and there is no peer set to compare with. */
export function peerCategory(label: string, recordCat: string | null | undefined): string {
  if (!VALUE_OR_CONTRA.test(label)) return label;
  return recordCat === 'Value' ? 'Value Fund' : recordCat === 'Contra' ? 'Contra Fund' : label;
}

/** CR-0036: a category's benchmark is the Performance table's (config/performance.json equityGroups, the one map). */
const MAP = (perf as unknown as { equityGroups: Array<{ members: Array<{ match: string; bench?: string[] }> }> }).equityGroups.flatMap((g) => g.members);
export function categoryBenchmarks(rrCat: string): readonly string[] {
  const s = ` ${rrCat.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return MAP.find((m) => new RegExp(m.match).test(s))?.bench ?? [];
}
/** The risk table also lists these indices for reference, beside the category's own benchmark. */
const REFERENCE: Readonly<Record<string, { before?: readonly string[]; after?: readonly string[] }>> = {
  'Large Cap': { before: ['Nifty 50 - TRI'] }, Index: { after: ['Nifty 100 - TRI', 'Nifty 500 - TRI'] },
};
export const riskBenchmarks = (rrCat: string): readonly string[] => [...(REFERENCE[rrCat]?.before ?? []), ...categoryBenchmarks(rrCat), ...(REFERENCE[rrCat]?.after ?? [])];

const NON_EQUITY_RE = /\b(liquid|overnight|ultra.?short|short.?duration|medium.?duration|long.?duration|dynamic.?bond|banking.*psu|corporate.?bond|credit.?risk|gilt|floater|money.?market|arbitrage|balanced.?advantage|balanced|conservative|aggressive|multi.?asset|debt|fixed.?income|hybrid|global|international|overseas|world|commodity|gold|silver|precious.?metal|fof|fund.?of.?fund)\b/i;

export const CAT_ORDER: readonly string[] = ['Large Cap Fund', 'Large Cap', 'Large & Mid Cap Fund', 'Large & Mid Cap',
  'Mid Cap Fund', 'Mid Cap', 'Small Cap Fund', 'Small Cap', 'Flexi Cap Fund', 'Flexi Cap',
  'Multi Cap Fund', 'Multi Cap', 'Focused Fund', 'Focused', 'ELSS',
  'Value / Contra Fund', 'Value Fund', 'Contra Fund', 'Contra', 'Dividend Yield Fund', 'Dividend Yield',
  'Sectoral / Thematic', 'Thematic/Sectoral', 'Index Fund / ETF', 'Index', 'Other'];

/** The live tab's filter: asset class Equity, a mutual fund product, and no non-equity word in the category. */
export function isEquityMf(h: Holding): boolean {
  // the asset class the base file's label reads as (OD-7), as the live model's h.asset: a blank label is read from the row
  if (h.assetClass !== 'Equity') return false;
  // the one reader of a mutual fund (D195): "MFs", "M.F." and "SIP" are the fund they are; as on the live page, a product
  // labelled an ETF, an index fund or a fund of funds is not in this tab
  const product = (h.productLabel ?? '').toLowerCase();
  if (!isMutualFundHolding(h) || (!/mutual|\bmf\b/.test(product) && /\betfs?\b|index\s*funds?|\bfofs?\b|fund\s*of\s*funds?/.test(product))) return false;
  const cat = (h.categoryLabel ?? '').trim();
  return !(cat && NON_EQUITY_RE.test(cat));
}

// ---- the five-year gate (09_parsers.js) ----
const MON: Readonly<Record<string, number>> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseAsOn(s: string): number | null {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const mo = MON[(m[2] as string).toLowerCase()];
  return mo === undefined ? null : Date.UTC(Number(m[3]), mo, Number(m[1]));
}
/** "31 Jul 2026" -> "31 Jul 2021" (the rolling window's start); '' when the text is not such a date. */
export function minusYears(s: string, n: number): string {
  const m = /^(\s*\d{1,2}\s+[A-Za-z]{3,}\s+)(\d{4})\s*$/.exec(String(s ?? ''));
  return m ? `${m[1]}${Number(m[2]) - n}`.trim() : '';
}
/** The fund's MF_PERF key, as the live page's perfKey: a mutual fund matched with confidence. */
function perfKeyOf(h: Holding): string | null {
  const r = h.instrument;
  return r && r.productClass === 'MF' && r.vendorKey && (r.resolution.confidence === 'exact' || r.resolution.confidence === 'pinned') ? r.vendorKey : null;
}
export function ageStatus(h: Holding, rd: RiskRecord, inception: InceptionTable | null, asOnText: string): AgeStatus {
  const k = perfKeyOf(h);
  const inc = k && inception && Object.prototype.hasOwnProperty.call(inception, k) ? inception[k]?.inception ?? null : null;
  const asOn = parseAsOn(asOnText);
  if (inc && asOn !== null) {
    const d = Date.parse(`${inc}T00:00:00Z`);
    if (!Number.isNaN(d)) {
      const a = new Date(asOn);
      return d <= Date.UTC(a.getUTCFullYear() - 5, a.getUTCMonth(), a.getUTCDate()) ? 'ok' : 'young';
    }
  }
  if (Object.keys(rd).length === 0) return 'unresolved';
  return rd.r3y == null ? 'young' : 'ok';
}
const mask = (rd: RiskRecord): RiskRecord => {
  const o: RiskRecord = {};
  for (const [k, v] of Object.entries(rd)) if (!(RISK_METRICS as readonly string[]).includes(k)) (o as Record<string, unknown>)[k] = v;
  return o;
};

// ---- the result ----
export type Run = { text: string; bold?: boolean; tone?: VerdictTone };
export type Paragraph = { heading: string; runs: Run[] };
export type VerdictTone = 'strong' | 'positive' | 'mixed' | 'weak' | 'none';
export type Verdict = { label: string; tone: VerdictTone; above: number; below: number };

export type MfaFund = {
  name: string;
  /** Crore (null only if no holding had a market value, which the inclusion rule already leaves out). */
  cmv: number | null;
  holdings: number;
  dispCat: string;
  rrCat: string;
  age: AgeStatus;
  /** The risk record after the gate. */
  rd: RiskRecord;
  /** An index fund or ETF: never judged against the active funds of its category (KI-569). */
  passive: boolean;
  rationale: Paragraph[];
  verdict: Verdict;
};
export type MfaBenchmark = { key: string } & Partial<Record<RiskMetric, number | string | null>>;
export type MfaCategory = { dispCat: string; rrCat: string; uni: Universe; benchmarks: MfaBenchmark[]; funds: MfaFund[]; cmv: number; holdings: number };

export type MfaResult =
  | { present: false; reason: 'no-equity-mf' }
  | {
    present: true;
    funds: number;
    /** Crore. */
    totalCmv: number;
    /** The screen's order (CAT_ORDER, then first seen). */
    categories: MfaCategory[];
    /** The summary slide's order: market value, largest first, CAT_ORDER breaking ties. */
    bySize: string[];
    withRisk: number;
    withRolling: number;
    young: number;
    unresolved: number;
    /** CR-0036: funds old enough for a 3-year rolling return whose record holds other ratios and no such return. */
    noRolling: number;
    riskDate: string;
    /** Five years before the risk date ('' when it is not a date). */
    riskDate5: string;
    /** False when the page carries no risk ratios at all. */
    riskSupplied: boolean;
  };

const fv = (v: unknown): string => (isN(v) ? Number(v).toFixed(2) : '—');
const pctT = (v: unknown): string => (isN(v) ? `${(Number(v) * 100).toFixed(2)}%` : 'N/A');

const VERDICTS: ReadonlyArray<{ min: number; label: string; tone: VerdictTone }> = [
  { min: 5, label: 'strong overall profile', tone: 'strong' },
  { min: 3, label: 'mixed-to-positive profile', tone: 'positive' },
  { min: 2, label: 'mixed profile with some concerns', tone: 'mixed' },
  { min: 0, label: 'weak relative profile requiring close monitoring', tone: 'weak' },
];

export function verdictOf(rd: RiskRecord, uni: Universe): Verdict {
  let above = 0;
  let below = 0;
  const card: Array<[unknown, unknown, boolean, boolean?]> = [
    [rd.sharpe, uni.sharpe, true], [rd.sortino, uni.sortino, true], [rd.alpha, uni.alpha, true], [rd.sd, uni.sd, false],
    [rd.dc, uni.dc, false], [rd.beta, uni.beta, false], [rd.r3y, uni.r3y, true, true],
  ];
  for (const [v, u, hi, pct] of card) if (isN(v) && isN(u) && !sameAsPrinted(v, u, pct)) { if (better(v, u, hi)) above++; else below++; }
  // V-184 (rule 2b): nothing compared is no judgement; a figure equal to the average counts on neither side
  if (above + below === 0) return { label: 'not assessed', tone: 'none', above, below };
  const v = VERDICTS.find((x) => above >= x.min) as (typeof VERDICTS)[number];
  return { label: v.label, tone: v.tone, above, below };
}

/** CR-0036: why a fund shows no 3-year rolling return: its age only when its age is the reason. A fund launched before the
 * window opened has none when the risk data holds none (its NAV record there starts later, as after a change of fund house). */
export function noRollingReason(age: AgeStatus, d5: string): string {
  if (age === 'young') return d5 ? `: it was launched after ${d5}` : ': it was launched less than 5 years ago';
  return age === 'ok' ? ': the risk data does not carry one, although the fund is more than 5 years old' : ': its launch date could not be resolved';
}

/** CR-0036 (KI-569): the assessment of an index fund or ETF. */
const PASSIVE_FUND = ' is an index fund or ETF: it is read against its own index, not against the average of the active funds.';
/** The same in the words of its kind (CR-0044): a fund of funds that holds index funds or ETFs is named as one. */
export const passiveFundText = (category: string | null, name: string): string =>
  (isTrackerFundOfFunds(category, name) ? PASSIVE_FUND.replace('an index fund or ETF', HOLDS_TRACKERS) : PASSIVE_FUND);

/** The live buildRationale, as paragraphs of runs (bold where the live page wrote <b>). */
export function rationaleOf(name: string, rrCat: string, rd: RiskRecord, uni: Universe, bms: readonly MfaBenchmark[], riskDate: string, verdict: Verdict, age: AgeStatus, passiveText: string | null = null): Paragraph[] {
  const paras: Paragraph[] = [];
  const t = (text: string): Run => ({ text });
  const b = (text: string): Run => ({ text, bold: true });
  // CR-0036: a figure that prints the same as its average is neither better nor worse
  const level = (lead: Run, v: unknown, u: unknown, tail = '', pct = false): Run[] => [lead, b(pct ? pctT(v) : fv(v)), t(`, the same as the ${rrCat} universe average${tail}.`)];
  const risk: Run[][] = [];
  if (isN(rd.sd) && isN(uni.sd) && sameAsPrinted(rd.sd, uni.sd)) risk.push([b(name), ...level(t(' has an annualised standard deviation of '), rd.sd, uni.sd)]);
  else if (isN(rd.sd) && isN(uni.sd)) {
    const good = Number(rd.sd) < Number(uni.sd);
    risk.push([b(name), t(' has an annualised standard deviation of '), b(fv(rd.sd)), t(`, ${good ? 'lower' : 'higher'} than the ${rrCat} universe average of ${fv(uni.sd)}, ${good ? 'indicating relatively contained volatility within the category' : 'suggesting elevated price volatility compared to category peers'}.`)]);
  }
  if (isN(rd.beta) && isN(uni.beta) && sameAsPrinted(rd.beta, uni.beta)) risk.push(level(t('The beta of the fund is '), rd.beta, uni.beta));
  else if (isN(rd.beta) && isN(uni.beta)) {
    risk.push([t('With a beta of '), b(fv(rd.beta)), t(` (universe avg: ${fv(uni.beta)}), the fund is ${Number(rd.beta) > Number(uni.beta) ? 'more' : 'less'} sensitive to benchmark movements than its category peers${Number(rd.beta) < 1 && Number(rd.beta) <= Number(uni.beta) ? ', behaving more defensively in volatile markets.' : '.'}`)]);
  }
  if (isN(rd.dc) && isN(uni.dc) && sameAsPrinted(rd.dc, uni.dc)) risk.push(level(t('The down capture ratio is '), rd.dc, uni.dc));
  else if (isN(rd.dc) && isN(uni.dc)) {
    const good = Number(rd.dc) < Number(uni.dc);
    risk.push([t('The down capture ratio of '), b(fv(rd.dc)), t(` is ${good ? 'lower' : 'higher'} than the universe average of ${fv(uni.dc)}; ${good ? 'the fund captures a smaller share of benchmark downswings, limiting drawdown impact' : 'the fund participates more in benchmark declines, amplifying downside risk'}.`)]);
  }
  const join = (lines: Run[][]): Run[] => lines.flatMap((l, i) => (i ? [t(' '), ...l] : l));
  if (risk.length) paras.push({ heading: 'Volatility & Risk', runs: join(risk) });

  const ra: Run[][] = [];
  if (isN(rd.sharpe) && isN(uni.sharpe) && sameAsPrinted(rd.sharpe, uni.sharpe)) ra.push(level(t('The Sharpe ratio is '), rd.sharpe, uni.sharpe));
  else if (isN(rd.sharpe) && isN(uni.sharpe)) {
    const good = Number(rd.sharpe) > Number(uni.sharpe);
    ra.push([t('The Sharpe ratio of '), b(fv(rd.sharpe)), t(` is ${good ? 'above' : 'below'} the category universe average of ${fv(uni.sharpe)}, ${good ? 'indicating the fund delivers superior returns per unit of total risk' : 'suggesting suboptimal return compensation for the risk taken'}.`)]);
  }
  if (isN(rd.sortino) && isN(uni.sortino) && sameAsPrinted(rd.sortino, uni.sortino)) ra.push(level(t('Its Sortino ratio is '), rd.sortino, uni.sortino));
  else if (isN(rd.sortino) && isN(uni.sortino)) {
    const good = Number(rd.sortino) > Number(uni.sortino);
    ra.push([t('Its Sortino ratio of '), b(fv(rd.sortino)), t(` is ${good ? 'above' : 'below'} the universe average of ${fv(uni.sortino)}, ${good ? 'reflecting stronger returns relative to downside risk' : 'implying the fund undercompensates investors for downside volatility'}.`)]);
  }
  if (isN(rd.alpha) && isN(uni.alpha)) {
    const pos = Number(rd.alpha) >= 0;
    ra.push([t("Jensen's Alpha of "), b(fv(rd.alpha)), t(` is ${pos ? 'positive' : 'negative'}, ${pos ? 'suggesting the fund manager has generated excess returns above what benchmark-predicted performance would imply' : 'indicating the fund has underperformed relative to its expected benchmark-adjusted return'}. This compares to a universe average alpha of ${fv(uni.alpha)}.`)]);
  }
  if (isN(rd.ir) && isN(uni.ir) && sameAsPrinted(rd.ir, uni.ir)) ra.push(level(t('The information ratio is '), rd.ir, uni.ir));
  else if (isN(rd.ir) && isN(uni.ir)) {
    const good = Number(rd.ir) > Number(uni.ir);
    ra.push([t('The information ratio of '), b(fv(rd.ir)), t(` is ${good ? 'above' : 'below'} the universe average of ${fv(uni.ir)}${good ? (Number(rd.ir) > 0 ? ', reflecting consistent active outperformance per unit of active risk.' : ', though it is not positive, so no active outperformance is shown.') : ', indicating inconsistent or insufficient active returns relative to active risk.'}`)]);
  }
  if (ra.length) paras.push({ heading: 'Risk-Adjusted Performance', runs: join(ra) });

  const roll: Run[][] = [];
  if (isN(rd.r3y)) {
    if (isN(uni.r3y) && sameAsPrinted(rd.r3y, uni.r3y, true)) roll.push(level(t("The fund's 3-year average rolling return is "), rd.r3y, uni.r3y, '', true));
    else if (isN(uni.r3y)) {
      const good = Number(rd.r3y) > Number(uni.r3y);
      const diff = Math.abs((Number(rd.r3y) - Number(uni.r3y)) * 100).toFixed(2);
      roll.push([t("The fund's 3-year average rolling return of "), b(pctT(rd.r3y)), t(` ${good ? 'exceeds' : 'trails'} the ${rrCat} category universe average of ${pctT(uni.r3y)} by ${diff}%, ${good ? 'placing it above peers in long-term return generation.' : 'indicating lagging long-term return delivery relative to the category.'}`)]);
    } else {
      roll.push([t("The fund's 3-year average rolling return stands at "), b(pctT(rd.r3y)), t('.')]);
    }
    for (const bm of bms) {
      if (!isN(bm.r3y)) continue;
      if (sameAsPrinted(rd.r3y, bm.r3y, true)) { roll.push([t('Against the '), b(bm.key), t(` benchmark (${pctT(bm.r3y)}), the fund's rolling return is the same.`)]); continue; }
      const good = Number(rd.r3y) > Number(bm.r3y);
      const diff = Math.abs((Number(rd.r3y) - Number(bm.r3y)) * 100).toFixed(2);
      roll.push([t('Against the '), b(bm.key), t(` benchmark (${pctT(bm.r3y)}), the fund ${good ? 'outperforms' : 'underperforms'} by `), b(`${diff}%`), t(good ? ', demonstrating benchmark-beating consistency over the rolling period.' : ', suggesting the fund has not consistently beaten its index benchmark over the measured period.')]);
    }
  } else {
    const d5 = minusYears(riskDate, 5);
    roll.push([t(`3-year rolling return data is not available for this fund${noRollingReason(age, d5)}.`)]);
  }
  paras.push({ heading: '3-Year Rolling Return', runs: join(roll) });

  if (isN(rd.corr)) {
    const c = Number(rd.corr);
    const desc = c >= 0.97 ? 'very high' : c >= 0.90 ? 'high' : c >= 0.75 ? 'moderate' : 'low';
    paras.push({ heading: 'Benchmark Correlation', runs: [t('The fund shows a '), b(desc), t(' correlation of '), b(fv(rd.corr)), t(` with its benchmark${c >= 0.97 ? ', indicating highly index-like behaviour with limited room for active differentiation.' : c >= 0.90 ? ', suggesting predominantly index-like returns with some degree of active positioning.' : ', suggesting meaningful divergence from benchmark composition and return pattern.'}`)] });
  }

  const d5 = minusYears(riskDate, 5);
  if (passiveText !== null) {
    paras.push({ heading: 'Overall Assessment', runs: [b(name), t(passiveText)] });
    return paras;
  }
  if (verdict.tone === 'none') {
    paras.push({ heading: 'Overall Assessment', runs: [b(name), t(' is '), { text: verdict.label, bold: true, tone: verdict.tone }, t(`: none of its figures can be compared with the ${rrCat} category average. The risk ratios need a fund of five years or more with a record in the data.`)] });
    return paras;
  }
  paras.push({ heading: 'Overall Assessment', runs: [
    t('Based on available data, '), b(name), t(' presents a '), { text: verdict.label, bold: true, tone: verdict.tone },
    t(` within the ${rrCat} category (${verdict.above} metrics better than the universe average, ${verdict.below} worse). This analysis is based on ${riskDate} risk ratios and 3-year rolling returns computed from NAV data${d5 ? ` (${d5} – ${riskDate})` : ''}.`),
  ] });
  return paras;
}

/** One fund under its spellings: the key its rows are joined on. Short words count ("Nifty IT" is not "Nifty"; V-186 N3). */
const fundKey = (name: string): string => canon(name).split(' ').filter((t) => t !== '' && !JUNK.has(t)).sort().join(' ') || normStr(name);
const NO_PEERS: Universe = { count: 0, n: {} };
/** The averages a fund is judged against: its category's active funds; none for an index fund or ETF. */
export const peersOf = (f: { passive: boolean }, uni: Universe): Universe => (f.passive ? NO_PEERS : uni);
/** The fund's row of the analysis with its category's averages, or null (not an equity mutual fund, or not analysed). */
export function mfaFundOf(r: MfaResult, name: string): { fund: MfaFund; uni: Universe } | null {
  if (!r.present) return null;
  const key = fundKey(name);
  for (const c of r.categories) for (const fund of c.funds) if (fundKey(fund.name) === key) return { fund, uni: peersOf(fund, c.uni) };
  return null;
}

type Row = { h: Holding; name: string; cmv: number | null; holdings: number; rd: RiskRecord; dispCat: string; rrCat: string; age: AgeStatus; passive: boolean };

/** The benchmarks a fund's sentences are set against: its category's, and for an index fund or ETF its own index only, where the
 * risk data holds it (CR-0036, item 4). */
function ownBenchmarks(r: Row, category: readonly MfaBenchmark[], inp: MfaInput): readonly MfaBenchmark[] {
  if (!r.passive) return category;
  const key = inp.benchRet ? ownIndexKey(r.name, inp.benchRet) : null;
  const words = key === null ? null : nameWords(inp.benchRet![key]!.name!).join(' ');
  return Object.keys(inp.benchmarks ?? {}).filter((k) => nameWords(k).join(' ') === words).map((k) => ({ key: k, ...(inp.benchmarks![k] ?? {}) }));
}

/** The MF Analysis of the book. */
export function mfAnalysis(inp: MfaInput): MfaResult {
  const table = riskOnFile(inp.risk ?? {});
  const match = riskMatcher(table);
  const uniData = universeOf(activePeers(inp.risk ?? {}, inp.inception), table);
  const bmTable = inp.benchmarks ?? {};
  let young = 0;
  let unresolved = 0;
  const cmvOf = (h: Holding): number | null => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : null);
  const enriched: Row[] = inp.holdings.filter((h) => h.inclusion.status === 'included' && isEquityMf(h)).map((h) => {
    const cat = (h.categoryLabel ?? '').trim();
    // the name the holding was identified by first: the base file's spelling of a fund is not always the risk file's
    // D233: only a fund without a record of its own asks for the record filed under a former name
    let rd: RiskRecord = match(perfKeyOf(h) ?? '') ?? match(h.instrumentName) ?? formerRecord(match, inp.formerNames, perfKeyOf(h)) ?? {};
    const dispCat = peerCategory(cat || (rd.cat ?? 'Other'), rd.cat);
    const rrCat = resolveRRCat(dispCat, uniData) ?? (rd.cat ?? 'Other');
    const age = ageStatus(h, rd, inp.inception, inp.riskDate);
    if (age === 'young') { young++; rd = mask(rd); } else if (age === 'unresolved') { unresolved++; rd = mask(rd); }
    return { h, name: h.instrumentName, cmv: cmvOf(h), holdings: 1, rd, dispCat, rrCat, age, passive: isIndexFund(h.categoryLabel, h.instrumentName, inp.inception?.[perfKeyOf(h) ?? '']?.sheet) };
  });
  if (enriched.length === 0) return { present: false, reason: 'no-equity-mf' };

  // the same fund held more than once is one row; a later holding with a Sharpe ratio gives the row its record
  const byKey = new Map<string, Row>();
  for (const e of enriched) {
    const key = fundKey(e.name);
    const g = byKey.get(key);
    if (!g) { byKey.set(key, { ...e }); continue; }
    const cmv = g.cmv === null && e.cmv === null ? null : (g.cmv ?? 0) + (e.cmv ?? 0);
    const n = g.holdings + 1;
    if (!isN(g.rd.sharpe) && isN(e.rd.sharpe)) byKey.set(key, { ...e, cmv, holdings: n });
    else { g.cmv = cmv; g.holdings = n; }
  }
  const rows = [...byKey.values()];

  const catMap = new Map<string, Row[]>();
  for (const r of rows) { const l = catMap.get(r.dispCat); if (l) l.push(r); else catMap.set(r.dispCat, [r]); }
  const cats = CAT_ORDER.filter((c) => catMap.has(c));
  for (const c of catMap.keys()) if (!cats.includes(c)) cats.push(c);
  const totalCmv = rows.reduce((a, r) => a + (r.cmv ?? 0), 0);

  const categories: MfaCategory[] = cats.map((dispCat) => {
    const fr = catMap.get(dispCat) as Row[];
    const rrCat = (fr[0] as Row).rrCat;
    const uni = Object.prototype.hasOwnProperty.call(uniData, rrCat) ? uniData[rrCat] as Universe : { count: 0, n: {} };
    const benchmarks: MfaBenchmark[] = riskBenchmarks(rrCat).map((key) => ({ key, ...(bmTable[key] ?? {}) }));
    const funds: MfaFund[] = fr.map((r) => {
      const peers = peersOf(r, uni);
      const verdict = verdictOf(r.rd, peers);
      return { name: r.name, cmv: r.cmv, holdings: r.holdings, dispCat, rrCat: r.rrCat, age: r.age, rd: r.rd, passive: r.passive, verdict, rationale: rationaleOf(r.name, rrCat, r.rd, peers, ownBenchmarks(r, benchmarks, inp), inp.riskDate, verdict, r.age, r.passive ? passiveFundText(r.h.categoryLabel, r.h.instrumentName) : null) };
    });
    return { dispCat, rrCat, uni, benchmarks, funds, cmv: fr.reduce((a, r) => a + (r.cmv ?? 0), 0), holdings: fr.reduce((a, r) => a + r.holdings, 0) };
  });
  const cmvBy = new Map(categories.map((c) => [c.dispCat, c.cmv]));
  const ord = (c: string): number => { const i = CAT_ORDER.indexOf(c); return i < 0 ? CAT_ORDER.length : i; };
  const bySize = [...cats].sort((a, b) => ((cmvBy.get(b) as number) - (cmvBy.get(a) as number)) || ord(a) - ord(b));

  return {
    present: true, funds: rows.length, totalCmv, categories, bySize,
    withRisk: rows.filter((r) => isN(r.rd.sharpe)).length, withRolling: rows.filter((r) => isN(r.rd.r3y)).length,
    young, unresolved, noRolling: rows.filter((r) => r.age === 'ok' && isN(r.rd.sharpe) && !isN(r.rd.r3y)).length, riskDate: inp.riskDate, riskDate5: minusYears(inp.riskDate, 5), riskSupplied: inp.risk !== null && Object.keys(inp.risk).length > 0,
  };
}
