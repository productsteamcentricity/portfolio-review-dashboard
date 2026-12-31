// Current vs Sample Portfolio (W-179; parity rows U-29 and E-62; slide C-26): a port of the live page's renderCVS and its
// helpers (11_app_ui.js "renderCVS (Current vs Sample Portfolio)", _cvsBucket, _cvsEqShare, _cvsAllocate, calcSums,
// buildCVS, cvsExportWarning) and of the figures its slide prints (08_exporters.js, the CVS slide). Pure: the screen
// (ui/sections/s6-cvs.tsx) and the slide (exports/pptx/components/C-26-current-vs-sample.ts) read this one view-model.
//
// Same rule, figure, label and wording as the live tab. The returns, the inflation and the values are the live tab's
// illustrative house assumptions. Corrections the owner accepted (docs/audits/2026-10-19-decisions.md, KNOWN_ISSUES):
//   KI-067, OD-29, OD-30: a hybrid is split by its own equity sleeve; a Fund-of-Funds or a hybrid with no sleeve is
//     "Unallocated †", its return blank until the analyst types one, the column's totals "—" while blank;
//   CR-0076 (the owner, 30 Dec 2026; D517): an arbitrage fund is not split, all of it counts as debt. It replaces OD-30 (a),
//     the shares before hedges, for these funds alone;
//   KI-068: the Sample column follows the rebalancing plan (the store's after-list), typed cells kept;
//   KI-086: typed cells are kept across a recompute; Re-seed discards the typed Sample allocations only, Reset to Actual
//     the typed Current allocations and the typed CMV only (the live page re-seeded every cell on a full re-render);
//   KI-114: an entry is committed on change (the screen redraws only then);
//   KI-081: the slide's headers say "Exp. Return %", as the screen, and the slide carries the inflation rows.

import type { Holding } from '../model/holding.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import { isArbitrageHolding } from '../engine/lookthrough/arbitrage.ts';
import { isHedgedScheme } from '../engine/lookthrough/hybrid.ts';
import { NOTE_MARK, withMark } from './note-mark.ts';

/** The row's name with the mark of its note, on the screen and the slide. */
export const unallocatedName = (): string => withMark(CVS.unallocated, true);

export type CvsField = 'currAlloc' | 'currRet' | 'propAlloc' | 'propRet';
export const CVS_FIELDS: readonly CvsField[] = ['currAlloc', 'currRet', 'propAlloc', 'propRet'];

type Seed = { label: string; currRet: number; propAlloc: number; propRet: number };
/** The live tab's rows and house defaults (the Centricity "Current & Sample Portfolio" Excel template). */
export const CVS_GROUPS: ReadonlyArray<{ label: string; rows: readonly Seed[] }> = [
  { label: 'Debt', rows: [
    { label: 'Mutual Funds', currRet: 6.75, propAlloc: 2.5, propRet: 6.75 },
    { label: 'Bonds', currRet: 8.0, propAlloc: 0, propRet: 8.0 },
    { label: 'Debt – AIF', currRet: 12.0, propAlloc: 12.5, propRet: 12.0 },
    { label: 'Long-Short AIF', currRet: 8.0, propAlloc: 0, propRet: 8.0 },
    { label: 'Hybrid Long Short SIF', currRet: 9.0, propAlloc: 7.5, propRet: 10.0 },
    { label: 'PMS', currRet: 10.0, propAlloc: 5.0, propRet: 10.0 },
    { label: 'MLD', currRet: 9.0, propAlloc: 0, propRet: 9.0 },
  ] },
  { label: 'Equity', rows: [
    { label: 'Mutual Funds', currRet: 14.0, propAlloc: 20.0, propRet: 14.0 },
    { label: 'PMS', currRet: 16.0, propAlloc: 10.0, propRet: 16.0 },
    { label: 'Listed Direct Equity', currRet: 15.0, propAlloc: 5.0, propRet: 18.0 },
    { label: 'Global Equity', currRet: 15.0, propAlloc: 10.0, propRet: 15.0 },
    { label: 'Unlisted AIF / Stocks', currRet: 25.0, propAlloc: 15.0, propRet: 25.0 },
    { label: 'AIF – Listed', currRet: 17.0, propAlloc: 5.0, propRet: 17.0 },
    { label: 'Long-Short AIF', currRet: 12.0, propAlloc: 0, propRet: 12.0 },
  ] },
  { label: 'Commodity', rows: [{ label: 'Commodity', currRet: 9.0, propAlloc: 5.0, propRet: 9.0 }] },
  { label: 'REITs / InvITs', rows: [{ label: 'REITs / InvITs', currRet: 10.0, propAlloc: 2.5, propRet: 10.0 }] },
];

export const CVS_DEFAULT_INFLATION = 6.5;
export const CVS_YEARS = [3, 5, 10] as const;

// ---------- the analyst's inputs (the store keeps them; family data) ----------

export type CvsState = {
  /** Typed cells, key `${g}|${r}|${field}`; a typed Sample allocation is held against the plan. */
  cells: Readonly<Record<string, number>>;
  /** The Unallocated row's expected returns (null: blank, the default; OD-29). */
  unRet: { cr: number | null; pr: number | null };
  /** A typed Portfolio CMV and the review it was typed against (live: kept only for the same family, date and CMV). */
  cmv: { value: number; sig: string } | null;
  /** A typed inflation, percent number; null: the default. */
  infl: number | null;
  /** The action last applied, so its button shows pressed. */
  action: 'actual' | 'reseed' | null;
};
export const NO_CVS: CvsState = Object.freeze({ cells: Object.freeze({}), unRet: Object.freeze({ cr: null, pr: null }), cmv: null, infl: null, action: null }) as CvsState;

export type CvsEdit =
  | { kind: 'cell'; g: number; r: number; field: CvsField; text: string }
  | { kind: 'un'; k: 'cr' | 'pr'; text: string }
  | { kind: 'cmv'; text: string; sig: string }
  | { kind: 'infl'; text: string }
  | { kind: 'reset-actual' }
  | { kind: 'reseed' };

const r2 = (v: number): number => Math.max(0, Math.round(v * 100) / 100);
const cellKey = (g: number, r: number, f: CvsField): string => `${g}|${r}|${f}`;
const without = (cells: Readonly<Record<string, number>>, f: CvsField): Record<string, number> =>
  Object.fromEntries(Object.entries(cells).filter(([k]) => !k.endsWith(`|${f}`)));

/** The inputs after one edit; the same object when nothing changes (text that is not a number changes nothing). */
export function cvsReduce(s: CvsState, e: CvsEdit): CvsState {
  switch (e.kind) {
    case 'cell': {
      if (!(Number.isInteger(e.g) && Number.isInteger(e.r) && CVS_GROUPS[e.g]?.rows[e.r] && CVS_FIELDS.includes(e.field))) return s;
      const v = parseFloat(e.text);
      if (Number.isNaN(v)) return s;
      const key = cellKey(e.g, e.r, e.field);
      return s.cells[key] === r2(v) ? s : { ...s, cells: { ...s.cells, [key]: r2(v) } };
    }
    case 'un': {
      const t = String(e.text ?? '').trim();
      let v: number | null = null;
      if (t !== '') { const x = parseFloat(t); if (Number.isNaN(x)) return s; v = r2(x); }
      return s.unRet[e.k] === v ? s : { ...s, unRet: { ...s.unRet, [e.k]: v } };
    }
    case 'cmv': {
      const v = parseFloat(e.text);
      if (!v) return s; // live: parseFloat(value) || the CMV in use
      return s.cmv && s.cmv.value === v && s.cmv.sig === e.sig ? s : { ...s, cmv: { value: v, sig: e.sig } };
    }
    case 'infl': {
      const v = parseFloat(e.text);
      if (!v) return s; // live: parseFloat(value) || the inflation in use
      return s.infl === v ? s : { ...s, infl: v };
    }
    case 'reset-actual':
      return { ...s, cells: without(s.cells, 'currAlloc'), cmv: null, action: 'actual' };
    case 'reseed':
      return { ...s, cells: without(s.cells, 'propAlloc'), action: 'reseed' };
  }
}

// ---------- the live page's bucketing and hybrid split ----------

/** The CVS row [group, row] of a holding, or null for a hybrid (split by its sleeve). _cvsBucket, on the base file's fields. */
export function cvsBucket(h: Pick<Holding, 'product' | 'categoryLabel' | 'instrumentName' | 'assetClass' | 'assetLabel'>): [number, number] | null {
  const prod = (h.product || '').toLowerCase();
  const cat = (h.categoryLabel || '').toLowerCase();
  const nm = (h.instrumentName || '').toLowerCase();
  const asset = (h.assetClass ?? h.assetLabel ?? '').toLowerCase();
  const pc = `${prod} ${cat}`;
  const isMF = /mutual.?fund|\bmf\b|\bfof\b|fund.?of.?fund/.test(prod);
  const isMLD = /\bmld\b|market.?linked/.test(pc);
  const isSIF = /\bsif\b|specialis|specializ/.test(pc);
  const isAIF = /\baif\b|alternat/.test(pc);
  const isPMS = /\bpms\b|portfolio.?management/.test(pc);
  const isBond = /bond|ncd|debenture|\bsdi\b|commercial.?paper|treasury|\bg.?sec\b|fixed.?income.?secur|direct.?debt/.test(pc);
  const isLS = /long.?short/.test(`${pc} ${nm}`);
  const isUnl = /unlisted|pre.?ipo|private.?equity/.test(pc);
  const isGlob = /global|international|overseas|offshore|feeder/.test(pc);
  const isDirEq = /direct.?equity|listed.?equity|\bstocks?\b|\bshares?\b|\bequity\b$/.test(prod);
  if (/debt|fixed.?income/.test(asset)) {
    if (isMF) return [0, 0];
    if (isMLD) return [0, 6];
    if (isSIF) return [0, 4];
    if (isAIF) return [0, isLS ? 3 : 2];
    if (isPMS) return [0, 5];
    if (isBond) return [0, 1];
    if (/bond|ncd|debenture|\bsdi\b|commercial.?paper|fmp|fixed.?mat/.test(nm)) return [0, 1];
    return [0, 0];
  }
  if (/reit|invit/.test(asset)) return [3, 0];
  if (/commodit|gold|silver|precious/.test(asset)) return [2, 0];
  if (/hybrid/.test(asset)) return null;
  if (isMF) return [1, 0];
  if (isPMS) return [1, 1];
  if (isUnl) return [1, 4];
  if (isGlob) return [1, 3];
  if (isAIF) return [1, isLS ? 6 : 5];
  if (isDirEq) return [1, 2];
  if (/unlisted|pre.?ipo/.test(nm)) return [1, 4];
  return [1, 0];
}

const isFoF = (h: Pick<Holding, 'instrumentName' | 'categoryLabel'>): boolean => /\bfofs?\b|fund of funds?/i.test(`${h.instrumentName || ''} ${h.categoryLabel || ''}`);

/**
 * A hybrid's own equity share (0 to 1), or null when unknown (KI-067): _cvsEqShare on the engine's look-through of the
 * holding (an uploaded statement's included). A Fund-of-Funds is never split; a hybrid record's equity weight (gross, OD-30 (a)); a hybrid record with no
 * equity sleeve is all debt; a hybrid the engine matched to the equity analytics counts its market-cap mix, at most 1.
 */
export function cvsEquityShare(h: Pick<Holding, 'instrumentName' | 'categoryLabel'>, lt: HoldingLookthrough | null): number | null {
  if (isFoF(h) || !lt) return null;
  if (lt.provider === 'hybrid-vendor' || lt.provider === 'soa-upload') {
    if (lt.equity) { const w = lt.equity.weightPct; return Number.isFinite(w) && w >= 0 && w <= 100 ? w / 100 : null; }
    return lt.debt ? 0 : null;
  }
  if (lt.provider === 'equity-vendor' && lt.equity) {
    const s = lt.equity.weightPct;
    return Number.isFinite(s) && s > 0 ? Math.min(1, s / 100) : null;
  }
  return null;
}

/** CR-0076 (D517): an arbitrage fund by the look-through's own test (engine/lookthrough/arbitrage.ts), also where there is no look-through of it. */
const isArbitrage = (h: Holding, lt: HoldingLookthrough | null): boolean =>
  (lt ? isArbitrageHolding({ h, lt }) : isHedgedScheme(h.categoryLabel, h.instrumentName, '') && !isFoF(h));

export type CvsAllocation = { pct: number[][]; total: number; unPct: number; unCr: number; unNames: string[]; unFof: boolean; split?: true;
  /** CR-0076: an arbitrage fund is among them. */
  arbitrage?: true };

/** _cvsAllocate: percentages per row of the holdings of value, hybrids split by their sleeve, the rest Unallocated. CR-0076 (the owner: an
 * arbitrage fund's "net equity becomes 0"): all of an arbitrage fund is in the Debt row of its product, whether the base file calls it Hybrid,
 * Equity or Debt and whether or not there is a look-through of it, as on the IPS rows (engine/ips.ts). */
export function cvsAllocate(holdings: readonly Holding[], ltOf: (h: Holding) => HoldingLookthrough | null): CvsAllocation {
  const acc = CVS_GROUPS.map((g) => g.rows.map(() => 0));
  const rows = holdings.filter((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value');
  const cmvOf = (h: Holding): number => (h.cmv.kind === 'value' ? h.cmv.v : 0) || 0;
  let tot = 0;
  for (const h of rows) tot += cmvOf(h);
  if (!(tot > 0)) return { pct: acc, total: 0, unPct: 0, unCr: 0, unNames: [], unFof: false };
  let unCr = 0;
  const unNames: string[] = [];
  let unFof = false;
  let split = false;
  let arbitrage = false;
  for (const h of rows) {
    const cmv = cmvOf(h);
    const own = cvsBucket(h);
    const lt = ltOf(h);
    const arb = (own === null || own[0] < 2) && isArbitrage(h, lt);
    if (arb) arbitrage = true;
    const b = arb ? cvsBucket({ ...h, assetClass: 'Debt' }) : own;
    if (b) { acc[b[0]]![b[1]]! += cmv; continue; }
    const eq = cvsEquityShare(h, lt);
    if (eq === null) {
      unCr += cmv;
      if (!unNames.includes(h.instrumentName)) unNames.push(h.instrumentName);
      if (isFoF(h)) unFof = true;
      continue;
    }
    split = true;
    acc[1]![0]! += cmv * eq;
    acc[0]![0]! += cmv * (1 - eq);
  }
  const flat: Array<[number, number]> = [];
  acc.forEach((g, gi) => g.forEach((v, ri) => { acc[gi]![ri] = Math.round((v / tot) * 10000) / 100; flat.push([gi, ri]); }));
  const unPct = Math.round((unCr / tot) * 10000) / 100;
  let sum = unPct;
  for (const [g, r] of flat) sum += acc[g]![r]!;
  if (sum > 0 && Math.abs(sum - 100) < 0.5) {
    let big = flat[0]!;
    for (const p of flat) if (acc[p[0]]![p[1]]! > acc[big[0]]![big[1]]!) big = p;
    acc[big[0]]![big[1]] = Math.round((acc[big[0]]![big[1]]! + (100 - sum)) * 100) / 100;
  }
  return { pct: acc, total: tot, unPct, unCr, unNames, unFof, ...(split ? { split: true as const } : {}), ...(arbitrage ? { arbitrage: true as const } : {}) };
}

// ---------- the view-model ----------

export const CVS = {
  title: 'Current & Sample Portfolio',
  noReview: 'Upload a base file to view Current vs Sample Portfolio.',
  cmvLabel: 'Portfolio CMV (₹ Cr):',
  inflLabel: 'Inflation (%):',
  resetActual: 'Reset to Actual',
  resetActualTitle: 'Restore the Current Portfolio column to the allocations derived from the base file',
  reseed: 'Re-seed from rebalancing plan',
  reseedTitle: 'Discard hand-typed Sample Portfolio values and take them from the rebalancing plan again',
  current: 'Current Portfolio',
  sample: 'Sample Portfolio',
  particulars: 'Particulars',
  alloc: 'Alloc %',
  ret: 'Exp. Return %',
  unallocated: 'Unallocated',
  unallocatedTitle: 'Hybrid holdings not split between Equity and Debt: no sleeve in the look-through data, or a Fund-of-Funds',
  grand: 'Grand Total',
  remaining: 'Remaining allocation (to reach 100%)',
  nominal: (y: number): string => `Valuation After ${y}Y, Nominal`,
  real: 'Real (inflation-adjusted)',
  difference: 'Difference (Sample vs Current)',
  inflRow: (infl: number): string => `Inflation-Adjusted Return (@ ${infl.toFixed(1)}% inflation)`,
  override: (actual: number): string => `Manual override - actual from base file is ${actual.toFixed(2)}%`,
  unRetTitle: (k: 'cr' | 'pr'): string => `Expected return for the unallocated share. While blank, no return is assumed and the ${k === 'cr' ? 'current' : 'sample'} totals show —`,
  /** The slide's lines (08_exporters.js), its headers in the screen's words (KI-081). */
  slideTitle: 'Current vs Sample Portfolio',
  slideIllustrative: 'Illustrative projections based on assumed returns. Not a guarantee of future performance.',
  slideHead: ['Particulars', 'Current Alloc %', 'Current Exp. Return %', 'Sample Alloc %', 'Sample Exp. Return %', 'Delta Alloc'] as const,
  slideProjHead: ['Particulars', 'Current Portfolio', 'Sample Portfolio', 'Difference'] as const,
  chartTitle: 'Allocation by asset class (%)',
  /** CR-0076 (D517): on the screen and the slide, only where an arbitrage fund is in a column. */
  arbitrageAsDebt: 'Arbitrage funds count as debt here: their shares are fully hedged.',
  /** Not in the live page: the store refuses a plan with a bad row, which the live page has no state for (W-179). */
  planRefused: 'The rebalancing plan has a refused row, so the Sample Portfolio is seeded from the current holdings.',
} as const;

export type CvsCellVM = { field: CvsField; value: number; text: string; edited: boolean; title: string | null };
export type CvsRowVM = { g: number; r: number; label: string; cells: CvsCellVM[]; delta: number; deltaText: string };
export type CvsGroupVM = { label: string; currAlloc: string; currRet: string; propAlloc: string; propRet: string; ca: number; pa: number; rows: CvsRowVM[] };
export type CvsTotals = { currRet: number | null; propRet: number | null; currAlloc: number; propAlloc: number; cadjRet: number | null; padjRet: number | null; years: Array<{ y: number; cn: number | null; cr: number | null; pn: number | null; pr: number | null; dn: number | null }> };
export type CvsVM =
  | { present: false; reason: string }
  | {
      present: true;
      scope: { family: string; asOn: string; actualCmv: string };
      cmv: number; cmvText: string; cmvSig: string; infl: number; inflText: string; action: CvsState['action'];
      groups: CvsGroupVM[];
      unalloc: null | { ca: number; pa: number; caText: string; paText: string; cr: number | null; pr: number | null; crText: string; prText: string; delta: number; deltaText: string };
      grand: { currAlloc: string; currRet: string; propAlloc: string; propRet: string; caOk: boolean; paOk: boolean };
      remaining: null | { curr: string; prop: string; caOk: boolean; paOk: boolean };
      comp: { inflLabel: string; cadj: string; padj: string; years: Array<{ y: number; label: string; cn: string; pn: string; cr: string; pr: string; dn: string; dnSign: 'pos' | 'neg' | null }> };
      totals: CvsTotals;
      /** The screen's footnote (with what to do) and the slide's (a statement); null with no Unallocated share. */
      note: string | null; slideNote: string | null;
      /** CR-0043: a hybrid fund counts by its equity and debt parts in a column (the slide says so); absent when none does. */
      hybridSplit?: true;
      /** CR-0076: the sentence on arbitrage funds (CVS.arbitrageAsDebt); absent when neither column has one. */
      arbitrageAsDebt?: string;
      /** cvsExportWarning: '' when no total is "—". */
      exportWarning: string;
      planNote: string | null;
    };

export type CvsInput = {
  /** The review's holdings, in review order. */
  holdings: readonly Holding[];
  /** The holdings after the analyst's plan; null: no plan applied (the Sample column then seeds from `holdings`). */
  after: readonly Holding[] | null;
  /** The plan has a refused row (no after-list). */
  planRefused: boolean;
  /** The engine's look-through of a holding (current or after the plan); null when there is none. */
  ltOf: (h: Holding) => HoldingLookthrough | null;
  family: string;
  asOnText: string | null;
  state: CvsState;
};

const fPct = (v: number): string => `${v.toFixed(2)}%`;
const fRet = (v: number | null): string => (v === null ? '—' : fPct(v * 100));
const fCr = (v: number | null): string => (v === null ? '—' : `₹ ${v.toFixed(1)} Cr`);
const fBadge = (v: number | null): string => (v === null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(1)} Cr`);
const fDelta = (d: number): string => `${d >= 0 ? '+' : ''}${d.toFixed(2)}%`;

export function buildCvsVM(inp: CvsInput): CvsVM {
  const included = inp.holdings.filter((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value');
  if (included.length === 0) return { present: false, reason: CVS.noReview };
  const st = inp.state;
  const cur = cvsAllocate(inp.holdings, inp.ltOf);
  let prop: CvsAllocation | null = cvsAllocate(inp.after ?? inp.holdings, inp.ltOf);
  if (!(prop.total > 0)) prop = null;
  const actualCMV = included.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
  const groups = CVS_GROUPS.map((g, gi) => ({
    label: g.label,
    rows: g.rows.map((r, ri) => {
      const typed = (f: CvsField): number | undefined => st.cells[cellKey(gi, ri, f)];
      return {
        label: r.label,
        currAlloc: typed('currAlloc') ?? cur.pct[gi]![ri]!,
        currRet: typed('currRet') ?? r.currRet,
        propAlloc: typed('propAlloc') ?? (prop ? prop.pct[gi]![ri]! : r.propAlloc),
        propRet: typed('propRet') ?? r.propRet,
        actual: cur.pct[gi]![ri]!,
      };
    }),
  }));
  const un = { ca: cur.unPct || 0, pa: prop ? prop.unPct || 0 : 0, names: [] as string[], any: false, note: '' };
  for (const n of [...cur.unNames, ...(prop?.unNames ?? [])]) if (!un.names.includes(n)) un.names.push(n);
  un.any = cur.unCr > 0 || !!(prop && prop.unCr > 0);
  if (un.any) {
    const n = un.names.length;
    const fof = cur.unFof || !!prop?.unFof;
    un.note = `${NOTE_MARK} Unallocated: ${n} hybrid holding${n === 1 ? '' : 's'} (${un.names.slice(0, 5).join('; ')}${n > 5 ? `; and ${n - 5} more` : ''}) ${n === 1 ? 'has' : 'have'} no equity / debt sleeve in the look-through data${fof ? ' (Fund-of-Funds are not looked through)' : ''}, so ${un.ca.toFixed(2)}% of the current portfolio and ${un.pa.toFixed(2)}% of the sample are not split between Equity and Debt.`;
  }
  const ur = st.unRet;
  const unNote = (slide: boolean): string => {
    if (!un.any) return '';
    const given: string[] = [];
    const blank: string[] = [];
    for (const [name, share, v] of [['current', un.ca, ur.cr], ['sample', un.pa, ur.pr]] as const) {
      if (!(share > 0)) continue;
      if (v === null) blank.push(name);
      else given.push(`${v.toFixed(2)}% (${name})`);
    }
    let t = un.note + (slide ? '' : " The sample's Unallocated share follows the rebalancing plan and cannot be typed over.");
    if (given.length) t += ` Expected return entered for it: ${given.join(', ')}.`;
    if (blank.length) t += ` No return is assumed for ${given.length ? `the ${blank[0]} share` : 'it'}, so the ${blank.join(' and ')} expected return${blank.length > 1 ? 's' : ''} and valuations are shown as —.${slide ? '' : ' Enter an expected return for the unallocated share to see the totals.'}`;
    return t;
  };

  const sig = `${inp.family}|${inp.asOnText ?? ''}|${actualCMV.toFixed(4)}`;
  let cmv = st.cmv && st.cmv.sig === sig && st.cmv.value > 0 ? st.cmv.value : actualCMV;
  if (!(cmv > 0)) cmv = actualCMV || 100;
  const infl = st.infl ?? CVS_DEFAULT_INFLATION;

  // calcSums
  let cr: number | null = 0;
  let pr: number | null = 0;
  let ca = 0;
  let pa = 0;
  for (const g of groups) for (const r of g.rows) { cr += (r.currAlloc * r.currRet) / 10000; pr += (r.propAlloc * r.propRet) / 10000; ca += r.currAlloc; pa += r.propAlloc; }
  ca += un.ca;
  pa += un.pa;
  if (un.ca > 0) cr = ur.cr === null ? null : cr + (un.ca * ur.cr) / 10000;
  if (un.pa > 0) pr = ur.pr === null ? null : pr + (un.pa * ur.pr) / 10000;
  const i = infl / 100;
  const cadj = cr === null ? null : (1 + cr) / (1 + i) - 1;
  const padj = pr === null ? null : (1 + pr) / (1 + i) - 1;
  const years = CVS_YEARS.map((y) => {
    const cn = cr === null ? null : cmv * Math.pow(1 + cr, y);
    const crl = cadj === null ? null : cmv * Math.pow(1 + cadj, y);
    const pn = pr === null ? null : cmv * Math.pow(1 + pr, y);
    const prl = padj === null ? null : cmv * Math.pow(1 + padj, y);
    return { y, cn, cr: crl, pn, pr: prl, dn: cn === null || pn === null ? null : pn - cn };
  });
  const caOk = Math.abs(ca - 100) < 0.06;
  const paOk = Math.abs(pa - 100) < 0.06;

  const groupVMs: CvsGroupVM[] = groups.map((g, gi) => {
    let gca = 0, gpa = 0, gcw = 0, gpw = 0;
    for (const r of g.rows) { gca += r.currAlloc; gpa += r.propAlloc; gcw += r.currAlloc * r.currRet; gpw += r.propAlloc * r.propRet; }
    return {
      label: g.label, ca: gca, pa: gpa,
      currAlloc: `${gca.toFixed(2)}%`, currRet: gca > 0.001 ? `${(gcw / gca).toFixed(2)}%` : '—',
      propAlloc: `${gpa.toFixed(2)}%`, propRet: gpa > 0.001 ? `${(gpw / gpa).toFixed(2)}%` : '—',
      rows: g.rows.map((r, ri) => {
        const cell = (field: CvsField): CvsCellVM => {
          const value = r[field];
          const edited = field === 'currAlloc' && Math.abs(value - r.actual) > 0.005;
          return { field, value, text: value.toFixed(2), edited, title: edited ? CVS.override(r.actual) : null };
        };
        const delta = r.propAlloc - r.currAlloc;
        return { g: gi, r: ri, label: r.label, cells: CVS_FIELDS.map(cell), delta, deltaText: fDelta(delta) };
      }),
    };
  });
  const note = un.any ? unNote(false) : null;
  const slideNote = un.any ? unNote(true) : null;
  const blankCols = [un.ca > 0 && ur.cr === null ? 'current' : null, un.pa > 0 && ur.pr === null ? 'sample' : null].filter((x): x is string => x !== null);
  return {
    present: true,
    scope: { family: inp.family || 'Portfolio', asOn: inp.asOnText ?? '—', actualCmv: actualCMV.toFixed(2) },
    cmv, cmvText: cmv.toFixed(2), cmvSig: sig, infl, inflText: infl.toFixed(1), action: st.action,
    groups: groupVMs,
    unalloc: un.any ? { ca: un.ca, pa: un.pa, caText: `${un.ca.toFixed(2)}%`, paText: `${un.pa.toFixed(2)}%`, cr: ur.cr, pr: ur.pr, crText: ur.cr === null ? '' : ur.cr.toFixed(2), prText: ur.pr === null ? '' : ur.pr.toFixed(2), delta: un.pa - un.ca, deltaText: fDelta(un.pa - un.ca) } : null,
    grand: { currAlloc: `${ca.toFixed(2)}%${caOk ? '' : ' ⚠'}`, currRet: fRet(cr), propAlloc: `${pa.toFixed(2)}%${paOk ? '' : ' ⚠'}`, propRet: fRet(pr), caOk, paOk },
    remaining: caOk && paOk ? null : { curr: caOk ? '—' : `${(100 - ca).toFixed(2)}%`, prop: paOk ? '—' : `${(100 - pa).toFixed(2)}%`, caOk, paOk },
    comp: {
      inflLabel: CVS.inflRow(infl), cadj: fRet(cadj), padj: fRet(padj),
      years: years.map((x) => ({ y: x.y, label: CVS.nominal(x.y), cn: fCr(x.cn), pn: fCr(x.pn), cr: fCr(x.cr), pr: fCr(x.pr), dn: fBadge(x.dn), dnSign: x.dn === null ? null : x.dn >= 0 ? 'pos' : 'neg' })),
    },
    totals: { currRet: cr, propRet: pr, currAlloc: ca, propAlloc: pa, cadjRet: cadj, padjRet: padj, years },
    note, slideNote, ...(cur.split || prop?.split ? { hybridSplit: true as const } : {}), ...(cur.arbitrage || prop?.arbitrage ? { arbitrageAsDebt: CVS.arbitrageAsDebt } : {}),
    exportWarning: blankCols.length ? `The Current vs Sample slide shows NA for the ${blankCols.join(' and ')} totals: no expected return is set for the unallocated share (Current vs Sample tab).` : '',
    planNote: inp.planRefused ? CVS.planRefused : null,
  };
}

/** The scope line of the live tab, in its words (the base file's family and date; the CMV ties to Asset Allocation). */
export function cvsScopeText(vm: Extract<CvsVM, { present: true }>): { lead: string; rest: string } {
  return {
    lead: `Scope: ${vm.scope.family}, all clients / all holdings, as on ${vm.scope.asOn}. Actual CMV ₹ ${vm.scope.actualCmv} Cr (ties to Asset Allocation Grand Total).`,
    rest: 'Current Portfolio Alloc % is derived from base-file holdings using the same asset / product mapping as the Asset Allocation tab. '
      + 'Each hybrid fund is split between Equity and Debt Mutual Funds by its own equity sleeve in the look-through data; a hybrid with no sleeve data, or a Fund-of-Funds, is shown as Unallocated and never estimated, and its Exp. Return stays blank (totals shown as —) until you enter one. '
      + 'Cells you edit are highlighted in tan; use Reset to Actual to restore. '
      + 'Sample Portfolio seeds from the rebalancing plan, re-bucketed the same way as the current column, so with no rebalancing actions it equals the current portfolio. '
      + 'Once you type into a Sample cell it is yours and later changes to the plan will not overwrite it; use Re-seed from rebalancing plan to take it back. Exp. Return % columns are house assumptions and are never seeded.',
  };
}

/** The slide's line under the title (08_exporters.js), with the screen's CMV text. */
export function cvsSlideLead(vm: Extract<CvsVM, { present: true }>): string {
  return `Portfolio CMV: ₹ ${vm.cmvText} Cr  |  Inflation assumption: ${vm.inflText}%  |  Returns based on dashboard inputs`;
}
