// Portfolio cost (parity rows U-27, E-60; slide C-25): the live page's renderCost (11_app_ui.js "renderCost", getER and
// getMFER) ported rule for rule, with the owner's accepted corrections:
//   - OD-9 (KI-059): a mutual fund or SIF takes only its BASE expense ratio from the Expense Ratio file (MF_ER_TABLE: `r`
//     for the Regular plan, `d` for the Direct plan). The live page's later fallbacks are dropped: the monitors' all-in
//     ratio, the SEBI category estimates (SHEET_TER_REG) and the MF_RISK category estimates. Without a base ratio the
//     scheme is blank, left out of the cost and of the coverage.
//   - OD-10 (KI-012, KI-035, KI-060): the plan, the distributor and the analyst's ratios belong to one family; nothing is
//     stored in the browser, so a ratio above 300 bps is never cut on a reload.
//   - CR-0036 (item 7 of the owner's brief of 26 Dec 2026): each holding is priced at the ratio of the plan it is held in
//     (heldPlanOf): `d` for a Direct plan, `r` for a Regular one, and `r` for a key that is itself one plan (an ETF, a scheme
//     the file lists only as Direct). With no ratio for that plan the scheme is NA and out of the weighted cost: the cost is
//     the average over the value that has a ratio, and the coverage says how much that is. One figure: this one.
// Everything else is the live page's: schemes are the included holdings grouped by instrument name; a weight is the
// scheme's market value over the book's (or the distributor's) market value; PMS 1.5% and AIF 2.5% (matched, or "AIF" in the name or category); Sovereign Gold
// Bonds 0; bonds, NCDs, deposits, unlisted shares and listed shares 0; anything else blank.
//   - CR-0068: a scheme is listed and added up under its own class (`cls`), whether its fee is known or not, so a class's value is the
//     one the asset allocation gives. `group` stays the rule its ratio is read by: no ratio and no cost depends on the class.

import type { Holding } from '../model/holding.ts';
import { isDirectKey } from './match/rekey.ts';
import { isMutualFundHolding } from './classify/mutual-fund.ts';

export type CostPlan = 'regular' | 'direct';
export type CostGroupKey = 'MF' | 'SIF' | 'PMS' | 'AIF' | 'Other';
/** One row of the Expense Ratio file: Regular (`r`) and Direct (`d`) base ratios as fractions (0.0075 = 0.75%). */
export type ErRow = { r: number | null; d: number | null };
export type ErTable = Readonly<Record<string, ErRow>>;

/** Where a scheme's ratio comes from. */
export type ErSource = 'analyst' | 'sgb' | 'er-file' | 'pms-default' | 'aif-default' | 'no-fee' | 'none';

/** The plan a scheme is held in, by its name (match/rekey.ts isDirectKey, as every reader of the plan): Direct where the name
 * says so, else Regular. */
export const heldPlanOf = (name: string): CostPlan => (isDirectKey(name) ? 'direct' : 'regular');

export type CostChoice = {
  /** The list the Performance section shows (OD-10). No cost reads it: each holding is priced at its own plan (CR-0036). */
  plan: CostPlan;
  /** A distributor's name as the base file gives it (trimmed), or null for every distributor. */
  distributor: string | null;
  /** The analyst's ratios by instrument name, as fractions. */
  overrides: Readonly<Record<string, number>>;
};

export type CostScheme = {
  name: string;
  category: string;
  /** The rule its ratio is read by: the universe it is matched in, else 'Other'. */
  group: CostGroupKey;
  /** The class it is listed under (costClassOf). */
  cls: CostGroupKey;
  /** Crore. */
  cmv: number;
  wt: number;
  er: number | null;
  source: ErSource;
  /** Ratio x the scheme's share of the value that has a ratio (CR-0036): the contributions add to the weighted cost. */
  contrib: number | null;
  /** The plan its ratio is read at; null outside mutual funds and SIFs. */
  plan: CostPlan | null;
  /** True when the analyst's ratio is in use. */
  edited: boolean;
};

/** The schemes of one class (`cls`). */
export type CostGroup = { key: CostGroupKey; schemes: CostScheme[]; cmv: number; contrib: number };

export type CostResult = {
  /** The distributor applied (null: all); a name the book does not have is dropped, as on the live page. */
  distributor: string | null;
  /** Every distributor of the book, by market value, largest first. */
  distributors: string[];
  /** Crore: the book's, or the distributor's. */
  totalCmv: number;
  schemes: CostScheme[];
  groups: CostGroup[];
  /** The average ratio over the priced value (a fraction): the sum of the contributions. */
  wtdSum: number;
  /** Crore of the priced schemes. */
  covCmv: number;
  /** The weighted cost of the whole book, whatever the distributor (the IPS Portfolio Cost row reads it). */
  fullWtdSum: number;
  /** Crore of the whole book's priced schemes (the base of `fullWtdSum`). */
  fullCovCmv: number;
  /** Schemes without a ratio (OD-9). */
  blanks: number;
};

export const GROUP_ORDER: readonly CostGroupKey[] = ['MF', 'SIF', 'PMS', 'AIF', 'Other'];
export const PMS_DEFAULT = 0.015;
export const AIF_DEFAULT = 0.025;

const CONFIRMED = new Set(['exact', 'pinned']);

/** The live page's perfSrc: the matched universe of a fund, else null. */
export function costGroupOf(h: Holding): Exclude<CostGroupKey, 'Other'> | null {
  const ref = h.instrument;
  if (!ref || !ref.vendorKey || !CONFIRMED.has(ref.resolution.confidence)) return null;
  return ref.productClass === 'MF' || ref.productClass === 'SIF' || ref.productClass === 'PMS' || ref.productClass === 'AIF' ? ref.productClass : null;
}

/** A PMS, an AIF or a SIF by the words of its product (the IPS category table reads the same, ips-profiles.ts categoryOf). */
const VEHICLE_WORDS = [['PMS', /\bpms\b|portfolio management/i], ['AIF', /\baif\b|alternative investment/i], ['SIF', /\bsif\b|specialised investment|specialized investment/i]] as const;

/** CR-0068: the class a holding is listed under: its own, by the class it was matched in or its product, whether its fee is known or
 * not. 'Other': shares, bonds, deposits and what names none of the four. */
export function costClassOf(h: Holding): CostGroupKey {
  if (costGroupOf(h) === 'MF') return 'MF';
  const product = h.productLabel ?? h.product;
  const vehicle = VEHICLE_WORDS.find(([key, words]) => h.instrument?.productClass === key || words.test(product));
  return vehicle ? vehicle[0] : isMutualFundHolding(h) ? 'MF' : 'Other';
}

/** Each scheme's ratio is looked up in the Expense Ratio file as the live page does (_ertRowFor, _ertLookup, _ertByRaw).
 * `rowFor` is the one lookup (CR-0036, round 2): a holding whose own name is a row of the file is priced from that row, and where
 * that row lacks a plan's ratio, from the row of the same scheme and plan under another option or spelling (samePlan: "HSBC Liquid
 * Fund-Reg(W-IDCW)" is "HSBC Liquid Fund(G)"); never from another plan ("-Ret", "-Inst", an unclaimed-amounts plan) or another
 * scheme its name resembles. Only a name the file does not list takes the row of the scheme it is matched to. */
export function erLookup(table: ErTable): { byKey(k: string): ErRow | null; byName(name: string): ErRow | null; rowFor(name: string, key: string | null | undefined): ErRow | null } {
  const norm = (k: string): string => k.replace(/Fund of Funds/gi, 'FoF').replace(/Fund of Fund/gi, 'FoF');
  const stripPay = (k: string): string => String(k).replace(/\s*\((?:G|B|D|IDCW[^)]*|MD|QD|HD|AD|DD|WD|FN|Growth|Bonus|Div(?:idend)?|Payout|Reinv[^)]*)\)\s*$/i, '').trim().toLowerCase();
  let base: Map<string, ErRow> | null = null;
  const baseIndex = (): Map<string, ErRow> => {
    if (base) return base;
    base = new Map();
    for (const k of Object.keys(table)) {
      const b = stripPay(k);
      if (!b) continue;
      if (!base.has(b) || /\(g\)\s*$/i.test(k)) base.set(b, table[k] as ErRow);
    }
    return base;
  };
  const own = (k: string): ErRow | null => (Object.prototype.hasOwnProperty.call(table, k) ? (table[k] as ErRow) : null);
  const byKey = (k: string): ErRow | null => {
    if (!k) return null;
    const r = own(k) ?? own(norm(k));
    if (r) return r;
    const b = stripPay(norm(k));
    return (b && baseIndex().get(b)) || null;
  };
  const byName = (name: string): ErRow | null => {
    const rn = norm(name).replace(/\s*[-–\s]+(regular|direct)\s*(plan\s*)?(growth|dividend|idcw\S*)?\s*$/i, '').trim();
    return byKey(`${rn}-Reg(G)`);
  };
  const samePlan = (k: string): string => norm(k).toLowerCase()
    .replace(/\s*\((?:g|growth|b|bonus|d|div(?:idend)?|payout|(?:[a-z]{1,2}-)?idcw[^)]*|md|qd|hd|ad|dd|wd|fn)\)\s*$/, '')
    .replace(/[\s-]+(?:reg|regular)(?:\s+plan)?$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  let plans: Map<string, ErRow> | null = null;
  const planIndex = (): Map<string, ErRow> => {
    if (plans) return plans;
    plans = new Map();
    for (const k of Object.keys(table)) {
      // the growth option's row first, as the file's base row (baseIndex)
      const id = samePlan(k), row = table[k] as ErRow, at = plans.get(id), g = /\(g\)\s*$/i.test(k);
      plans.set(id, g ? { r: row.r ?? at?.r ?? null, d: row.d ?? at?.d ?? null } : { r: at?.r ?? row.r, d: at?.d ?? row.d });
    }
    return plans;
  };
  const rowFor = (name: string, key: string | null | undefined): ErRow | null => {
    const mine = own(name) ?? own(norm(name));
    if (!mine) return key ? byKey(key) : byName(name);
    const alias = planIndex().get(samePlan(name));
    // a Direct plan's own row gives that plan's ratio (in the file's one column); the Regular ratio is on the matched scheme's row
    if (isDirectKey(name)) {
      const held = mine.r ?? alias?.r ?? null;
      return { r: key && isDirectKey(key) ? held : (key ? byKey(key)?.r : null) ?? null, d: held ?? mine.d };
    }
    return { r: mine.r ?? alias?.r ?? null, d: mine.d ?? alias?.d ?? null };
  };
  return { byKey, byName, rowFor };
}

/** The ratio of each plan of a scheme (CR-0036): a scheme with only a Direct plan has one ratio on its row, the Direct plan's. */
export function planRatios(row: ErRow | null, key: string | null | undefined): { r: number | null; d: number | null } {
  return { r: row?.r ?? null, d: (key && isDirectKey(key) ? row?.r ?? row?.d : row?.d) ?? null };
}

type Raw = { name: string; cmv: number; category: string; group: CostGroupKey; cls: CostGroupKey; key: string | null; directEq: boolean; /** a mutual fund by its product (classify/mutual-fund.ts) */ mf: boolean };

function ratioOf(sc: Raw, overrides: CostChoice['overrides'], er: ReturnType<typeof erLookup> | null): { er: number | null; source: ErSource; edited: boolean } {
  if (/sovereign gold bond|\bsgb/i.test(sc.name.toLowerCase())) return { er: 0, source: 'sgb', edited: false };
  const o = Object.prototype.hasOwnProperty.call(overrides, sc.name) ? overrides[sc.name] : undefined;
  if (o != null) return { er: o, source: 'analyst', edited: true };
  // a mutual fund the data does not know has no fee-free rule: its own row of the file, or NA
  if (sc.group === 'MF' || sc.group === 'SIF' || (sc.group === 'Other' && sc.mf)) {
    const row = er === null ? null : er.rowFor(sc.name, sc.key);
    const v = planRatios(row, sc.key)[heldPlanOf(sc.name) === 'direct' ? 'd' : 'r'];
    return v != null ? { er: v, source: 'er-file', edited: false } : { er: null, source: 'none', edited: false };
  }
  if (sc.group === 'PMS') return { er: PMS_DEFAULT, source: 'pms-default', edited: false };
  if (sc.group === 'AIF') return { er: AIF_DEFAULT, source: 'aif-default', edited: false };
  const nm = sc.name.toLowerCase();
  const cat = sc.category.toLowerCase();
  if (/\baif\b/.test(cat) || /\baif\b/.test(nm)) return { er: AIF_DEFAULT, source: 'aif-default', edited: false };
  if (/bond|ncd|debenture|sdi|cp\b|commercial paper|fmp|fd\b|fixed deposit/.test(nm) || /bond|ncd|debenture/.test(cat)
    || /unlisted|pre.?ipo/.test(nm) || /unlisted/.test(cat) || sc.directEq) return { er: 0, source: 'no-fee', edited: false };
  return { er: null, source: 'none', edited: false };
}

const cmvOf = (h: Holding): number => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0);

function schemesOf(holdings: readonly Holding[], tcmv: number, overrides: CostChoice['overrides'], er: ReturnType<typeof erLookup> | null) {
  const map = new Map<string, Raw>();
  for (const h of holdings) {
    const k = h.instrumentName;
    let sc = map.get(k);
    if (!sc) {
      const group = costGroupOf(h);
      sc = { name: k, cmv: 0, category: h.categoryLabel ?? '', group: group ?? 'Other', cls: costClassOf(h), key: group ? (h.instrument?.vendorKey ?? null) : null, directEq: h.instrument?.productClass === 'EQUITY', mf: isMutualFundHolding(h) };
      map.set(k, sc);
    }
    sc.cmv += cmvOf(h);
  }
  const priced = [...map.values()].map((sc) => ({ sc, r: ratioOf(sc, overrides, er) }));
  const covered = priced.reduce((t, x) => t + (x.r.er != null ? x.sc.cmv : 0), 0);
  const list: CostScheme[] = priced.map(({ sc, r }) => {
    const wt = sc.cmv / tcmv;
    return { name: sc.name, category: sc.category, group: sc.group, cls: sc.cls, cmv: sc.cmv, wt, er: r.er, source: r.source, contrib: r.er != null ? (covered > 0 ? (r.er * sc.cmv) / covered : 0) : null,
      plan: sc.group === 'MF' || sc.group === 'SIF' ? heldPlanOf(sc.name) : null, edited: r.edited };
  }).sort((a, b) => b.cmv - a.cmv);
  let wsum = 0;
  let cov = 0;
  for (const sc of list) if (sc.contrib != null) { wsum += sc.contrib; cov += sc.cmv; }
  return { schemes: list, wtdSum: wsum, covCmv: cov };
}

/** The Portfolio Cost of the review's holdings for the analyst's choice. Pure. */
export function portfolioCost(holdings: readonly Holding[], choice: CostChoice, table: ErTable | null): CostResult {
  const included = holdings.filter((h) => h.inclusion.status === 'included');
  const agg = new Map<string, number>();
  for (const h of included) {
    const d = (h.distributorLabel ?? '').trim();
    if (d) agg.set(d, (agg.get(d) ?? 0) + cmvOf(h));
  }
  const distributors = [...agg.keys()].sort((a, b) => (agg.get(b) as number) - (agg.get(a) as number));
  const distributor = choice.distributor && distributors.includes(choice.distributor) ? choice.distributor : null;
  const fullCmv = included.reduce((t, h) => t + cmvOf(h), 0) || 1;
  const view = distributor ? included.filter((h) => (h.distributorLabel ?? '').trim() === distributor) : included;
  let totalCmv = distributor ? view.reduce((t, h) => t + cmvOf(h), 0) : fullCmv;
  if (!(totalCmv > 0)) totalCmv = 1;
  const er = table ? erLookup(table) : null;
  const v = schemesOf(view, totalCmv, choice.overrides, er);
  const full = distributor ? schemesOf(included, fullCmv, choice.overrides, er) : v;
  const groups: CostGroup[] = GROUP_ORDER.map((key) => {
    const schemes = v.schemes.filter((s) => s.cls === key);
    return {
      key, schemes,
      cmv: schemes.reduce((t, s) => t + s.cmv, 0),
      contrib: schemes.reduce((t, s) => t + (s.contrib ?? 0), 0),
    };
  }).filter((g) => g.schemes.length > 0);
  return {
    distributor, distributors, totalCmv, schemes: v.schemes, groups, wtdSum: v.wtdSum, covCmv: v.covCmv, fullWtdSum: full.wtdSum, fullCovCmv: full.covCmv,
    blanks: v.schemes.filter((s) => s.er == null).length,
  };
}

/** The cost of the whole book: every distributor, with the analyst's ratios. CR-0036: the one result the cost section, its slide, the IPS
 * row and the CIO pages read. */
export const bookCost = (holdings: readonly Holding[], choice: CostChoice | null | undefined, table: ErTable | null): CostResult =>
  portfolioCost(holdings, { ...(choice ?? { plan: 'regular', distributor: null, overrides: {} }), distributor: null }, table);
