// The IPS model profiles (CR-0025): Conservative, Balanced and Growth, read from ONE data file, data/owner/model-portfolios.json,
// and the analyst's own numbers over them for one family. Every reader of a profile value (section 2's IPS table and slide
// C-12, the Portfolio Cost row's ceiling, the category allocation table) takes it from resolveIps: the profile's values with
// the analyst's overrides on top. Pure: the file is parsed once at module load and checked; a bad file is refused whole
// (parseModelPortfolios throws with every reason), so no reader sees half a table.
//
// The category allocation: one row per category the dashboard already uses (the Performance tables' groups of
// app/src/config/performance.json for equity and debt funds, and the asset classes and product classes beside them). Each
// profile carries a target percent and an optional min and max per row; null is "not set", never zero (rule 3). A profile's
// allocation is loaded when every row has a target; until the owner's file is entered every row is not set and the screen
// says "model allocation not loaded".

import type { Holding } from '../model/holding.ts';
import type { Totals } from '../model/review.ts';
import { IPS_KEYS, IPS_ROW_SHAPES, ipsBandText, parseIpsRange, type IpsKey, type IpsUnit } from './ips-rows.ts';
import { isIncluded } from './aggregate/totals.ts';
import { assetKeyOf } from './aggregate/allocation.ts';
import { costGroupOf } from './cost.ts';
import { legacyDirectEquity } from './classify/direct-equity.ts';
import { isMutualFundHolding } from './classify/mutual-fund.ts';
import { categoryKey } from './returns/performance.ts';
import perf from '../config/performance.json' with { type: 'json' };
import { FUND_HOUSE_CAP_TOKEN, fundHouseBand } from '../config/fund-house-cap.ts';
import rawModels from '../../../data/owner/model-portfolios.json' with { type: 'json' };

// ---------------------------------------------------------------------------------------------------------------
// The category rows

export type CategoryId =
  | 'equity-index' | 'equity-large-cap' | 'equity-diversified' | 'equity-mid-cap' | 'equity-small-cap' | 'equity-sector-thematic'
  | 'equity-international' | 'equity-fof' | 'equity-direct' | 'debt-liquid' | 'debt-short' | 'debt-gilt' | 'debt-medium-long'
  | 'debt-direct' | 'hybrid' | 'gold-commodities' | 'reit-invit' | 'pms' | 'aif' | 'sif' | 'cash';

/** [id, the row's words, the Performance table's equity group it is (equity funds only)]. */
export const CATEGORY_ROWS: ReadonlyArray<{ id: CategoryId; label: string; group: 'Equity' | 'Debt' | 'Other' }> = [
  { id: 'equity-index', label: 'Equity: index funds and ETFs', group: 'Equity' },
  { id: 'equity-large-cap', label: 'Equity: large cap', group: 'Equity' },
  { id: 'equity-diversified', label: 'Equity: flexi cap and diversified (multi cap, large and mid cap, focused, ELSS, value, contra, dividend yield)', group: 'Equity' },
  { id: 'equity-mid-cap', label: 'Equity: mid cap', group: 'Equity' },
  { id: 'equity-small-cap', label: 'Equity: small cap', group: 'Equity' },
  { id: 'equity-sector-thematic', label: 'Equity: sector and thematic', group: 'Equity' },
  { id: 'equity-international', label: 'Equity: international (global funds)', group: 'Equity' },
  { id: 'equity-fof', label: 'Equity: fund of funds', group: 'Equity' },
  { id: 'equity-direct', label: 'Equity: shares held directly', group: 'Equity' },
  { id: 'debt-liquid', label: 'Debt: overnight, liquid, money market and ultra short', group: 'Debt' },
  { id: 'debt-short', label: 'Debt: low and short duration, floater, corporate bond, banking and PSU, credit risk', group: 'Debt' },
  { id: 'debt-gilt', label: 'Debt: gilt and constant maturity', group: 'Debt' },
  { id: 'debt-medium-long', label: 'Debt: medium, medium to long, dynamic bond and long duration', group: 'Debt' },
  { id: 'debt-direct', label: 'Debt: bonds, debentures and deposits held directly', group: 'Debt' },
  { id: 'hybrid', label: 'Hybrid', group: 'Other' },
  { id: 'gold-commodities', label: 'Gold and commodities', group: 'Other' },
  { id: 'reit-invit', label: 'REITs and InvITs', group: 'Other' },
  { id: 'pms', label: 'PMS', group: 'Other' },
  { id: 'aif', label: 'AIF', group: 'Other' },
  { id: 'sif', label: 'SIF', group: 'Other' },
  { id: 'cash', label: 'Cash', group: 'Other' },
];
export const CATEGORY_IDS: readonly CategoryId[] = CATEGORY_ROWS.map((r) => r.id);
const isCategoryId = (x: unknown): x is CategoryId => typeof x === 'string' && (CATEGORY_IDS as readonly string[]).includes(x);

/** The Performance table's equity groups (performance.json equityGroups) as rows, in the table's order. */
const EQUITY_GROUP_ROW: Readonly<Record<string, CategoryId>> = {
  'Index Funds': 'equity-index', 'Large Cap Funds': 'equity-large-cap', 'Diversified Funds': 'equity-diversified',
  'Mid Cap Funds': 'equity-mid-cap', 'Small Cap Funds': 'equity-small-cap', 'Thematic and Sectoral Funds': 'equity-sector-thematic',
  'Global Funds': 'equity-international', 'Fund of Funds': 'equity-fof',
};
/** The debt funds' members of performance.json by their risk rank: the live page's benchmark groups (liquid, short term
 * bond, gilt, composite). Rank 17, the member that takes any other debt category, places nothing here: a debt fund whose
 * category is none of these is counted apart, never guessed into a row. */
const DEBT_RANK_ROW = (rank: number): CategoryId | null =>
  rank >= 1 && rank <= 4 ? 'debt-liquid' : rank >= 5 && rank <= 11 ? 'debt-short' : rank === 15 ? 'debt-gilt' : rank >= 12 && rank <= 16 ? 'debt-medium-long' : null;

type PerfMember = { match: string; rank?: number };
const PERF = perf as unknown as { equityGroups: Array<{ label: string; members: PerfMember[] }>; debt: PerfMember[] };

const PMS_WORDS = /\bpms\b|portfolio management/i;
const AIF_WORDS = /\baif\b|alternative investment/i;
const SIF_WORDS = /\bsif\b|specialised investment|specialized investment/i;

/** Where a holding is counted in the category table, or null with the reason it is in no row. */
export function categoryOf(h: Holding): { id: CategoryId; why: null } | { id: null; why: string } {
  const prod = `${h.productLabel ?? h.product ?? ''}`;
  const group = costGroupOf(h);
  if (group === 'PMS' || PMS_WORDS.test(prod)) return { id: 'pms', why: null };
  if (group === 'AIF' || AIF_WORDS.test(prod)) return { id: 'aif', why: null };
  if (group === 'SIF' || SIF_WORDS.test(prod)) return { id: 'sif', why: null };
  const asset = assetKeyOf(h);
  if (asset === 'Commodity') return { id: 'gold-commodities', why: null };
  if (asset === 'REITs/InvITs') return { id: 'reit-invit', why: null };
  if (asset === 'Hybrid') return { id: 'hybrid', why: null };
  const cat = categoryKey(h.categoryLabel);
  if (asset === 'Equity') {
    if (!isMutualFundHolding(h)) return legacyDirectEquity(h.productLabel ?? h.product) ? { id: 'equity-direct', why: null } : { id: null, why: 'an equity holding that is neither a fund nor a share held directly' };
    for (const g of PERF.equityGroups) {
      const row = EQUITY_GROUP_ROW[g.label];
      if (row && g.members.some((m) => new RegExp(m.match).test(cat))) return { id: row, why: null };
    }
    return { id: null, why: 'an equity fund whose category is none of the rows' };
  }
  if (asset === 'Debt') {
    if (!isMutualFundHolding(h)) return { id: 'debt-direct', why: null };
    const m = PERF.debt.find((x) => x.match !== '' && new RegExp(x.match).test(cat));
    const row = m && typeof m.rank === 'number' ? DEBT_RANK_ROW(m.rank) : null;
    return row ? { id: row, why: null } : { id: null, why: 'a debt fund whose category is none of the rows' };
  }
  return { id: null, why: 'a holding with no known asset class' };
}

/** The family's market value by category row, and what is in no row. Money in Crore. */
export type CategoryActuals = {
  totalCr: number;
  byRow: Readonly<Record<CategoryId, number>>;
  /** Holdings in no row: how many and their market value, by reason. */
  unplaced: Array<{ why: string; count: number; cr: number }>;
};
export function categoryActuals(holdings: readonly Holding[], totals: Totals): CategoryActuals {
  const byRow = Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0])) as Record<CategoryId, number>;
  const un = new Map<string, { count: number; cr: number }>();
  for (const h of holdings.filter(isIncluded)) {
    const cr = h.cmv.kind === 'value' ? h.cmv.v : 0;
    const c = categoryOf(h);
    if (c.id !== null) byRow[c.id] += cr;
    else { const u = un.get(c.why) ?? { count: 0, cr: 0 }; u.count++; u.cr += cr; un.set(c.why, u); }
  }
  return { totalCr: totals.cmv.kind === 'value' ? totals.cmv.v : 0, byRow, unplaced: [...un].map(([why, u]) => ({ why, ...u })) };
}
/** Why a row's actual is not measured (the base file has no cash class: cash is not read as any holding). */
export const CATEGORY_NOT_MEASURED: Partial<Record<CategoryId, string>> = { cash: 'not measured: the base file has no cash class' };

// ---------------------------------------------------------------------------------------------------------------
// The data file

export type ProfileId = 'conservative' | 'balanced' | 'growth';
export const PROFILE_IDS: readonly ProfileId[] = ['conservative', 'balanced', 'growth'];
export const PROFILE_NAMES: Readonly<Record<ProfileId, string>> = { conservative: 'Conservative', balanced: 'Balanced', growth: 'Growth' };

export type Band = { min: number; max: number };
export type CategoryTarget = { target: number; min: number | null; max: number | null };
export type ModelProfile = {
  id: ProfileId;
  name: string;
  /** Each IPS row's band as the table writes it. */
  limits: Readonly<Record<IpsKey, string>>;
  /** The category allocation: each row's target, or null (not set). */
  allocation: Readonly<Record<CategoryId, CategoryTarget | null>>;
  /** True when every row has a target. */
  allocationLoaded: boolean;
};
export type ModelPortfolios = { version: string; defaultProfile: ProfileId; profiles: readonly ModelProfile[] };

const UNIT_OF: Readonly<Record<IpsKey, IpsUnit>> = Object.fromEntries(IPS_ROW_SHAPES.map((r) => [r[3], r[4]])) as Record<IpsKey, IpsUnit>;
export const unitOf = (k: IpsKey): IpsUnit => UNIT_OF[k];

/** W-220 (V-204 F1, F2): the ceilings a limit may take, in the file and as the analyst's own alike. A share is at most 100%.
 * A modified duration is at most 50 years: the longest government bond issued in India runs 50 years, so no debt book's
 * duration reaches it. A cost ceiling is from 1 to 1000 basis points a year: zero would put every book with any cost in
 * breach, and 10% a year is far above any fee a client book carries (Growth's ceiling is 110 bps). */
export const IPS_LIMIT_CEILING = { pct: 100, yrs: 50, bpsMin: 1, bpsMax: 1000 } as const;
/** The reason a band's bounds in the row's unit are out of range, or null. */
function rangeProblem(u: IpsUnit, max: number): string | null {
  if (u === 'pct' && max > IPS_LIMIT_CEILING.pct) return 'a percent above 100';
  if (u === 'yrs' && max > IPS_LIMIT_CEILING.yrs) return `a duration above ${IPS_LIMIT_CEILING.yrs} years`;
  if (u === 'bps' && max < IPS_LIMIT_CEILING.bpsMin) return 'a cost ceiling below 1 basis point';
  if (u === 'bps' && max > IPS_LIMIT_CEILING.bpsMax) return `a cost ceiling above ${IPS_LIMIT_CEILING.bpsMax} bps (10% a year)`;
  return null;
}

/** A band that reads as the row's unit writes it: a percent row "a-b%" or "a%", a years row "a-b", the cost row "Max n bps". */
function bandProblem(k: IpsKey, s: unknown): string | null {
  if (typeof s !== 'string') return 'is not a text';
  const u = UNIT_OF[k];
  const shapeOk = u === 'bps' ? /^Max\s+\d+\s*bps$/i.test(s.trim()) : u === 'yrs' ? /^\d+(\.\d+)?-\d+(\.\d+)?$/.test(s.trim()) : /^(\d+(\.\d+)?-)?\d+(\.\d+)?%$/.test(s.trim());
  const r = parseIpsRange(s);
  if (!shapeOk || !r) return `"${s}" does not read as a ${u === 'bps' ? 'cost ceiling (Max n bps)' : u === 'yrs' ? 'band in years (a-b)' : 'percent band (a-b%)'}`;
  if (r.min > r.max) return `"${s}": the min is above the max`;
  if (u === 'pct' && r.max > 100) return `"${s}": above 100%`;
  const range = rangeProblem(u, r.max);
  return range === null ? null : `"${s}": ${range}`;
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const SUM_TOLERANCE = 0.005;

/** Checks the file and reads it; throws with every reason when anything is wrong (a wrong limit is worse than none). */
export function parseModelPortfolios(raw: unknown): ModelPortfolios {
  const errs: string[] = [];
  const f = raw as { table?: unknown; version?: unknown; defaultProfile?: unknown; profiles?: unknown };
  if (!f || typeof f !== 'object') throw new Error('model portfolios: the file is not an object');
  if (f.table !== 'model-portfolios') errs.push('table is not "model-portfolios"');
  if (typeof f.version !== 'string' || f.version === '') errs.push('version is missing');
  if (!PROFILE_IDS.includes(f.defaultProfile as ProfileId)) errs.push(`defaultProfile "${String(f.defaultProfile)}" is not one of ${PROFILE_IDS.join(', ')}`);
  const list = Array.isArray(f.profiles) ? (f.profiles as unknown[]) : [];
  if (!Array.isArray(f.profiles)) errs.push('profiles is not a list');
  const ids = list.map((p) => (p as { id?: unknown })?.id);
  if (ids.length !== PROFILE_IDS.length || PROFILE_IDS.some((id, i) => ids[i] !== id)) errs.push(`profiles must be ${PROFILE_IDS.join(', ')} in that order (found ${ids.map(String).join(', ')})`);
  const profiles: ModelProfile[] = [];
  for (const p of list) {
    const q = p as { id?: unknown; name?: unknown; limits?: unknown; allocation?: { rows?: unknown } };
    const id = q.id as ProfileId;
    const at = `profile ${String(q.id)}`;
    if (!PROFILE_IDS.includes(id)) continue;
    if (q.name !== PROFILE_NAMES[id]) errs.push(`${at}: name is not "${PROFILE_NAMES[id]}"`);
    const lim = { ...(q.limits && typeof q.limits === 'object' ? q.limits : {}) } as Record<string, unknown>;
    /* CR-0036 (item 1): the Single AMC exposure limit is the one fund-house cap (config/fund-house-cap.ts) */
    if (lim.snAMC === FUND_HOUSE_CAP_TOKEN) lim.snAMC = fundHouseBand();
    else if ('snAMC' in lim) errs.push(`${at}: limit snAMC is "${FUND_HOUSE_CAP_TOKEN}", the one value of the cap, never a number here`);
    for (const k of Object.keys(lim)) if (!(IPS_KEYS as readonly string[]).includes(k)) errs.push(`${at}: unknown limit "${k}"`);
    for (const k of IPS_KEYS) {
      if (!(k in lim)) { errs.push(`${at}: limit ${k} is missing`); continue; }
      const e = bandProblem(k, lim[k]);
      if (e) errs.push(`${at}: limit ${k} ${e}`);
    }
    const rows = Array.isArray(q.allocation?.rows) ? (q.allocation!.rows as unknown[]) : null;
    if (!rows) errs.push(`${at}: allocation.rows is not a list`);
    const alloc = Object.fromEntries(CATEGORY_IDS.map((c) => [c, null])) as Record<CategoryId, CategoryTarget | null>;
    const seen = new Set<string>();
    for (const r of rows ?? []) {
      const x = r as { category?: unknown; target?: unknown; min?: unknown; max?: unknown };
      if (!isCategoryId(x.category)) { errs.push(`${at}: unknown category "${String(x.category)}"`); continue; }
      if (seen.has(x.category)) { errs.push(`${at}: category ${x.category} is listed twice`); continue; }
      seen.add(x.category);
      const bad = (['target', 'min', 'max'] as const).filter((k) => x[k] !== null && x[k] !== undefined && !(isNum(x[k]) && (x[k] as number) >= 0 && (x[k] as number) <= 100));
      if (bad.length) { errs.push(`${at}: category ${x.category}: ${bad.join(', ')} not a percent from 0 to 100`); continue; }
      const t = isNum(x.target) ? x.target : null, mn = isNum(x.min) ? x.min : null, mx = isNum(x.max) ? x.max : null;
      if (t === null) { if (mn !== null || mx !== null) errs.push(`${at}: category ${x.category}: a min or max without a target`); continue; }
      if (mn !== null && mx !== null && mn > mx) errs.push(`${at}: category ${x.category}: min ${mn} is above max ${mx}`);
      if (mn !== null && t < mn) errs.push(`${at}: category ${x.category}: target ${t} is below its min ${mn}`);
      if (mx !== null && t > mx) errs.push(`${at}: category ${x.category}: target ${t} is above its max ${mx}`);
      alloc[x.category] = { target: t, min: mn, max: mx };
    }
    const set = CATEGORY_IDS.filter((c) => alloc[c] !== null);
    if (set.length > 0 && set.length < CATEGORY_IDS.length) errs.push(`${at}: the allocation is partly set; not set: ${CATEGORY_IDS.filter((c) => alloc[c] === null).join(', ')}`);
    if (set.length === CATEGORY_IDS.length) {
      const sum = set.reduce((s, c) => s + alloc[c]!.target, 0);
      if (Math.abs(sum - 100) > SUM_TOLERANCE) errs.push(`${at}: the targets add to ${Number(sum.toFixed(4))}%, ${sum > 100 ? 'over' : 'under'} 100%`);
    }
    profiles.push({ id, name: PROFILE_NAMES[id], limits: lim as Record<IpsKey, string>, allocation: alloc, allocationLoaded: set.length === CATEGORY_IDS.length });
  }
  if (errs.length) throw new Error(`model portfolios refused: ${errs.join('; ')}`);
  return { version: f.version as string, defaultProfile: f.defaultProfile as ProfileId, profiles };
}

/** data/owner/model-portfolios.json, read once. */
export const MODEL_PORTFOLIOS: ModelPortfolios = parseModelPortfolios(rawModels);

// ---------------------------------------------------------------------------------------------------------------
// The analyst's own numbers for one family, and the one resolved object every reader takes

/** What the analyst typed over the profile for this family (family data: a new base file clears it). A limit in its row's
 * unit (percent number, years, bps); a category in percent. */
export type IpsOverrides = {
  limits: Readonly<Partial<Record<IpsKey, Band>>>;
  categories: Readonly<Partial<Record<CategoryId, CategoryTarget>>>;
};
export const NO_IPS_OVERRIDES: IpsOverrides = Object.freeze({ limits: Object.freeze({}), categories: Object.freeze({}) });

export type ResolvedLimit = { key: IpsKey; unit: IpsUnit; band: string; min: number; max: number; profileBand: string; own: boolean };
export type ResolvedCategory = { id: CategoryId; label: string; value: CategoryTarget | null; profileValue: CategoryTarget | null; own: boolean };
export type ResolvedIps = {
  /** The profile's index in MODEL_PORTFOLIOS.profiles (and engine/ips.ts IPS_PROFILES). */
  index: number;
  id: ProfileId;
  name: string;
  limits: Readonly<Record<IpsKey, ResolvedLimit>>;
  categories: readonly ResolvedCategory[];
  /** The profile's own model allocation is loaded (every row has a target). */
  profileAllocationLoaded: boolean;
  /** Some row has a target (the profile's, or the analyst's own). */
  anyTarget: boolean;
  /** Something differs from the profile. */
  adjusted: boolean;
  /** "Balanced", or "Balanced profile, adjusted by the analyst". */
  label: string;
  /** Each change, in the table's order: "Equity 40-60% to 30-50%". */
  changes: string[];
};

export const PROFILE_INDEX_DEFAULT = MODEL_PORTFOLIOS.profiles.findIndex((p) => p.id === MODEL_PORTFOLIOS.defaultProfile);
/** Each IPS row's particulars (its words in the table). */
export const IPS_PARTICULARS: Readonly<Record<IpsKey, string>> = Object.fromEntries(IPS_ROW_SHAPES.map((r) => [r[3], r[2]])) as Record<IpsKey, string>;
const PARTICULARS = IPS_PARTICULARS;

/** W-258: a category's range is judged and printed at four decimals, the finest a share row's verdict takes (KI-550), as
 * ipsBandText writes an IPS row's band: a range typed with more (1/3) reads as the range the verdict is on. */
const edge4 = (x: number): number => Number(x.toFixed(4));
const pctText = (x: number): string => `${edge4(x)}%`;
/** A category's value as text: "20% (15% to 25%)", "20%", or "not set". */
export function categoryText(v: CategoryTarget | null): string {
  if (!v) return 'not set';
  const range = v.min !== null || v.max !== null ? ` (${v.min !== null ? pctText(v.min) : 'no min'} to ${v.max !== null ? pctText(v.max) : 'no max'})` : '';
  return `${pctText(v.target)}${range}`;
}
const rangeAt4 = (v: CategoryTarget | null): CategoryTarget | null =>
  v === null ? null : { target: v.target, min: v.min === null ? null : edge4(v.min), max: v.max === null ? null : edge4(v.max) };
const sameTarget = (a: CategoryTarget | null, b: CategoryTarget | null): boolean =>
  a === null || b === null ? a === b : a.target === b.target && a.min === b.min && a.max === b.max;

/** The profile with the analyst's overrides on top. An override equal to the profile's value changes nothing. */
export function resolveIps(index: number, overrides: IpsOverrides = NO_IPS_OVERRIDES): ResolvedIps {
  const i = Number.isInteger(index) && index >= 0 && index < MODEL_PORTFOLIOS.profiles.length ? index : PROFILE_INDEX_DEFAULT;
  const p = MODEL_PORTFOLIOS.profiles[i]!;
  const changes: string[] = [];
  const limits = {} as Record<IpsKey, ResolvedLimit>;
  for (const k of IPS_KEYS) {
    const unit = UNIT_OF[k];
    const profileBand = p.limits[k];
    const pr = parseIpsRange(profileBand)!;
    const o = overrides.limits[k];
    const band = o ? ipsBandText(o.min, o.max, unit) : profileBand;
    const r = o ? parseIpsRange(band)! : pr;
    const own = !!o && (r.min !== pr.min || r.max !== pr.max);
    if (own) changes.push(`${PARTICULARS[k]} ${profileBand} to ${band}`);
    limits[k] = { key: k, unit, band: own ? band : profileBand, min: own ? r.min : pr.min, max: own ? r.max : pr.max, profileBand, own };
  }
  const categories = CATEGORY_ROWS.map((c): ResolvedCategory => {
    const profileValue = rangeAt4(p.allocation[c.id]);
    const o = rangeAt4(overrides.categories[c.id] ?? null);
    const own = o !== null && !sameTarget(o, profileValue);
    if (own) changes.push(`${c.label} ${categoryText(profileValue)} to ${categoryText(o)}`);
    return { id: c.id, label: c.label, value: own ? o : profileValue, profileValue, own };
  });
  const adjusted = changes.length > 0;
  return {
    index: i, id: p.id, name: p.name, limits, categories,
    profileAllocationLoaded: p.allocationLoaded, anyTarget: categories.some((c) => c.value !== null),
    adjusted, label: adjusted ? `${p.name} profile, adjusted by the analyst` : p.name, changes,
  };
}

/** Checks an analyst's limit in the row's unit: null when it can be taken, else the reason. */
export function limitProblem(key: IpsKey, b: Band): string | null {
  const u = UNIT_OF[key];
  if (!isNum(b.min) || !isNum(b.max) || b.min < 0 || b.max < 0) return 'enter numbers of zero or more';
  if (b.min > b.max) return 'the min is above the max';
  if (u === 'bps' && (b.min !== 0 || !Number.isInteger(b.max))) return 'the cost ceiling is a whole number of basis points';
  const range = rangeProblem(u, b.max);
  if (range !== null) return range;
  // the band as the table writes it must read back (a guard: within the ceilings above it always does)
  return parseIpsRange(ipsBandText(b.min, b.max, u)) === null ? 'a value the table cannot show' : null;
}
/** Checks an analyst's category target: null when it can be taken, else the reason. */
export function categoryProblem(v: CategoryTarget): string | null {
  const pc = (x: number | null): boolean => x === null || (isNum(x) && x >= 0 && x <= 100);
  if (!isNum(v.target) || !pc(v.target) || !pc(v.min) || !pc(v.max)) return 'enter percents from 0 to 100';
  if (v.min !== null && v.max !== null && v.min > v.max) return 'the min is above the max';
  if (v.min !== null && v.target < v.min) return 'the target is below the min';
  if (v.max !== null && v.target > v.max) return 'the target is above the max';
  return null;
}
/** The IPS rows' keys as a set (the store refuses an unknown key). */
export const IPS_KEYS_OF: ReadonlySet<string> = new Set(IPS_KEYS);
