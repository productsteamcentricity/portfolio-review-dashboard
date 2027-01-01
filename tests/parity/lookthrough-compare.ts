// Comparison of the look-through with the legacy computeReview() (index.html 07_engine.js: "attach matches", the analytics
// pass and the overlap matrix, through tools/engine-host.js). Test code only. Two layers, so that a difference in which
// record a holding uses never hides a difference in the maths:
//   - compareRecords: for each holding, the analytics record the two sides use;
//   - compareMaths: every figure of the equity and debt blocks, with the new engine given the legacy's records.

import type { LegacyHost } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { HoldingLookthrough, LookthroughSeries } from '../../app/src/model/lookthrough.ts';
import { lookthroughOf, readRecord, type Found, type LookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../app/src/engine/lookthrough/block.ts';
import { computeEquity, equityOnSharesAlone } from '../../app/src/engine/lookthrough/equity.ts';
import { arbitrageItems } from '../../app/src/engine/lookthrough/arbitrage.ts';
import { computeDebt } from '../../app/src/engine/lookthrough/debt.ts';
import { companyIdentity, namesNoCompany } from '../../app/src/engine/lookthrough/company.ts';
import type { RatingMap } from '../../app/src/engine/lookthrough/ratings.ts';
import { present } from '../../app/src/engine/value.ts';

export type LtDiff = { kind: string; fixture: string; label: string; legacy: unknown; new: unknown };
export type LtLedgerEntry = { id: string; kind: string | string[]; class: string; reference: string; description: string; labels?: string[]; fixtures: string[] };
export type LtLedger = { schema: string; entries: LtLedgerEntry[] };

type Pct = { k: string; pct: number };
type LegacyFund = { name: string; key: string | null; exp: number; pct: number };
export type LegacyRow = {
  name: string; asset: string; product: string; cmvCr: number; client: string; distributor: string;
  eqKey?: string | null; hyKey?: string | null; dbKey?: string | null; directEquity?: boolean; stockInfo?: unknown[] | null; amcKey?: string;
};
export type LegacyModel = {
  equityAnalytics: {
    hasData: boolean; exposureCr: number; uniqueStockCount: number; totalStockCount: number; mcap: Pct[]; sectors: Pct[];
    stocks: Array<Pct & { mcap: string }>; funds: LegacyFund[]; excluded: Array<{ name: string; cmv: number; reason: string }>;
    /** CR-0076: the block on the shares alone, and the arbitrage funds counted by their parts; absent without one. */
    shares?: LegacyModel['equityAnalytics']; arbitrage?: { note: string | null; funds: Array<{ name: string; cashPct: number; debtPct: number }> };
  };
  debtAnalytics: {
    hasData: boolean; exposureCr: number; sectors: Pct[]; ratings: Pct[]; issuers: Pct[]; funds: LegacyFund[];
    excluded: Array<{ name: string; cmv: number; reason: string }>; avgYTM: number | null; avgModDur: number | null; mfCount: number;
  };
  overlap: { eligible: boolean; funds: string[]; meta: Array<{ label: string; clients: string[]; distributors: string[] }>; matrix: number[][] };
  amc: { rows: Array<{ amc: string; key: string; cmv: number; pct: number; breach: boolean }>; notGiven: null | { count: number; cmv: number; pct: number; capSafe: boolean } };
};

/**
 * The legacy review of one file, run as the page runs it, with the rows it annotated. Only the rows the new reader also
 * includes are given to it: a row whose market value the new reader cannot read is excluded there (OD-8), a difference
 * the base-file and aggregation ledgers already carry.
 */
export function legacyReview(host: LegacyHost, bytes: Uint8Array, holdings: readonly Holding[]): { rows: LegacyRow[]; model: LegacyModel } {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const sh = wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]];
  const all = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
  const kept = new Set(pairRows(holdings, all as LegacyRow[]).map((p) => p.row));
  for (let i = all.length - 1; i >= 0; i--) if (!kept.has(all[i])) all.splice(i, 1);
  const rows = all;
  const model = host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
  return { rows, model };
}

export const near = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

const FOF = /\bfofs?\b|fund of funds?/i;

/** The legacy row of each holding: same order, the rows of one merged or kept holding by name and market value. */
export function pairRows(holdings: readonly Holding[], rows: readonly LegacyRow[]): Array<{ h: Holding; row: LegacyRow }> {
  const left = [...rows];
  const out: Array<{ h: Holding; row: LegacyRow }> = [];
  for (const h of holdings) {
    if (h.cmv.kind !== 'value') continue;
    const cmv = h.cmv.v;
    const i = left.findIndex((r) => r.name === h.instrumentName && near(r.cmvCr, cmv, 1e-9));
    if (i >= 0) out.push({ h, row: left.splice(i, 1)[0]! });
  }
  return out;
}

/** The record the legacy look-through reads for a row, as the analytics pass reads it. */
export function legacyRecord(row: LegacyRow, category: string | null): Found | 'stock' | null {
  if (FOF.test(`${row.name} ${category ?? ''}`)) return null;
  if (row.directEquity) return row.stockInfo ? 'stock' : null;
  if (row.eqKey) return { block: 'EQUITY_ANALYTICS', key: row.eqKey, uploaded: false };
  if (row.hyKey) return { block: 'HYBRID_ANALYTICS', key: row.hyKey, uploaded: false };
  if (row.dbKey) return { block: 'DEBT_ANALYTICS', key: row.dbKey, uploaded: false };
  return null;
}

const recordText = (r: Found | 'stock' | null): string | null => (r === null ? null : r === 'stock' ? 'stock' : `${r.block}:${r.key}`);
export function newRecordText(lt: HoldingLookthrough): string | null {
  if (lt.provider === 'direct-equity') return 'stock';
  const block = { 'equity-vendor': 'EQUITY_ANALYTICS', 'hybrid-vendor': 'HYBRID_ANALYTICS', 'debt-vendor': 'DEBT_ANALYTICS' }[lt.provider as string];
  return block ? `${block}:${lt.sourceKey}` : null;
}

export function compareRecords(fixture: string, pairs: ReturnType<typeof pairRows>, ctx: LookthroughContext): LtDiff[] {
  const out: LtDiff[] = [];
  for (const { h, row } of pairs) {
    const legacy = recordText(legacyRecord(row, h.categoryLabel));
    const now = newRecordText(lookthroughOf(h, ctx));
    if (legacy !== now) out.push({ kind: 'record', fixture, label: h.instrumentName, legacy, new: now });
  }
  return out;
}

const val = (v: { kind: string; v?: number }): number => (v.kind === 'value' ? v.v! : NaN);

/** Every figure of the two blocks with the same records on both sides. */
export function compareMaths(fixture: string, pairs: ReturnType<typeof pairRows>, model: LegacyModel, ctx: LookthroughContext, map: RatingMap): LtDiff[] {
  const out: LtDiff[] = [];
  const push = (kind: string, label: string, legacy: unknown, n: unknown): void => { out.push({ kind, fixture, label, legacy, new: n }); };
  const num = (kind: string, label: string, legacy: number, n: number): void => { if (!near(legacy, n)) push(kind, label, legacy, n); };
  const byId = new Map(pairs.map(({ h, row }) => {
    const r = legacyRecord(row, h.categoryLabel);
    const own = lookthroughOf(h, ctx);
    /* the live page counts a holding of zero or negative value; the new build excludes it (the fixtures edge-zero-value and
       edge-negative-value meet it, and their differences are in the ledger) */
    return [h.id, r === null || r === 'stock' || !(h.cmv.kind === 'value' && h.cmv.v > 0) ? { ...own, ...(r === null ? { equity: null, debt: null } : {}) } : readRecord(h, own, r, ctx)] as const;
  }));
  const items = itemsOf(pairs.map((p) => p.h), byId);
  /* CR-0076: an arbitrage fund by its two parts on both dashboards, as scopeLookthrough does */
  const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' }), arb = arbitrageItems(items, map);
  const eq = computeEquity(arb.equityItems, cmv, arb.splits);
  const db = computeDebt(arb.debtItems, map, ctx.sources.MF_PERF, items);
  const L = model.equityAnalytics;
  const D = model.debtAnalytics;

  const series = (kind: string, legacy: readonly Pct[], s: LookthroughSeries): void => {
    const now = new Map(s.lines.filter((l) => l.kind === 'component' || l.key === 'beside:cash').map((l) => [l.label, val(l.pct)]));
    for (const x of legacy) num(kind, x.k, x.pct, now.get(x.k) ?? NaN);
  };
  num('equity-exposure', '*', L.exposureCr, eq.exposure.kind === 'value' ? eq.exposure.v : 0);
  num('debt-exposure', '*', D.exposureCr, db.exposure.kind === 'value' ? db.exposure.v : 0);
  series('market-cap', L.mcap, eq.marketCap);
  series('equity-sector', L.sectors, eq.sectors);
  series('debt-sector', D.sectors, db.sectors);
  series('issuer', D.issuers, db.issuers);
  series('rating-group', D.ratings, db.ratingGroups);
  if (L.hasData) {
    num('positions-total', '*', L.totalStockCount, val(eq.positions.total));
    num('positions-unique', '*', L.uniqueStockCount, val(eq.positions.unique));
  }
  /* A legacy stock line is a raw name; the new line of the same company holds at least as much. */
  const companies = new Map(eq.companies.lines.map((l) => [l.key, val(l.pct)]));
  for (const s of L.stocks) {
    if (namesNoCompany(s.k)) { push('company-none', s.k, s.pct, null); continue; }
    const key = companyIdentity(s.k, ctx.stocks).key;
    const now = companies.get(key) ?? NaN;
    if (near(s.pct, now)) continue;
    push(now > s.pct ? 'company-merged' : 'company', s.k, s.pct, now);
  }
  const funds = (kind: string, legacy: readonly LegacyFund[], n: ReadonlyArray<{ cr: { kind: string; v?: number } }>): void => {
    const a = legacy.map((f) => f.exp).sort((x, y) => x - y);
    const b = n.map((c) => val(c.cr)).sort((x, y) => x - y);
    if (a.length !== b.length || a.some((x, i) => !near(x, b[i]!))) push(kind, '*', a.length, b.length);
  };
  funds('equity-contributors', L.funds, eq.contributors);
  funds('debt-contributors', D.funds, db.contributors);
  const avg = (kind: string, legacy: number | null, n: { kind: string; v?: number }): void => {
    const now = n.kind === 'value' ? n.v! : null;
    if (legacy === null || now === null ? legacy !== now : !near(legacy, now)) push(kind, '*', legacy, now);
  };
  avg('debt-ytm', D.avgYTM, db.ytm.value);
  avg('debt-duration', D.avgModDur, db.modifiedDuration.value);
  /* CR-0076: the funds counted by their parts, and the block on the shares alone, which every judgment reads */
  num('arbitrage-funds', '*', L.arbitrage?.funds.length ?? 0, arb.splits.size);
  const alone = equityOnSharesAlone(items, cmv, arb.splits, eq), own = L.shares;
  if (own && !own.hasData) { if (alone && alone.exposure.kind === 'value' && alone.exposure.v > 0) push('arbitrage-shares', '*', null, alone.exposure.v); }
  else if (own) {
    num('equity-exposure', 'shares alone', own.exposureCr, alone?.exposure.kind === 'value' ? alone.exposure.v : 0);
    series('market-cap', own.mcap, alone!.marketCap);
    series('equity-sector', own.sectors, alone!.sectors);
  }
  return out;
}

/**
 * The class of a legacy exclusion reason (07_engine.js exclReason) and of a new exclusion code: what the reason says
 * about the holding, since the words differ between the two builds. "no-data" is every reason that says the source has
 * nothing for the holding (no record, a stock not in the reference, a class without data, PMS or AIF analytics that cover
 * equity only); fund of funds, commodity, an unknown asset class and a value of zero or less are classes of their own.
 */
export function legacyExclusionClass(reason: string): string {
  if (/^Fund-of-Funds/.test(reason)) return 'fund-of-funds';
  if (/^Commodity/.test(reason)) return 'commodity';
  if (/^Listed stock not found|^No SIF look-through data|^Not a mutual fund|analytics cover equity only|^No .* analytics data for this scheme$/.test(reason)) return 'no-data';
  return `unknown: ${reason}`;
}
const NO_DATA = new Set(['stock-not-in-reference', 'class-without-data', 'class-covers-equity-only', 'scheme-not-in-analytics', 'sleeve-not-in-analytics']);
export function newExclusionClass(code: string): string {
  return NO_DATA.has(code) ? 'no-data' : code;
}

/**
 * E-39: the exclusions of each holding by sleeve and reason class, the new build's own (from its own records) against the
 * legacy's lists. A legacy entry is paired to its holding by name and market value.
 */
export function compareExclusions(fixture: string, pairs: ReturnType<typeof pairRows>, model: LegacyModel, ctx: LookthroughContext): LtDiff[] {
  const out: LtDiff[] = [];
  const legacyOf = (row: LegacyRow, list: LegacyModel['equityAnalytics']['excluded']): string | null => {
    const e = list.find((x) => x.name === row.name && near(x.cmv, row.cmvCr));
    return e ? legacyExclusionClass(e.reason) : null;
  };
  for (const { h, row } of pairs) {
    const own = lookthroughOf(h, ctx).exclusions;
    for (const [sleeve, list] of [['equity', model.equityAnalytics.excluded], ['debt', model.debtAnalytics.excluded]] as const) {
      const legacy = legacyOf(row, list);
      const e = own.find((x) => x.sleeve === sleeve);
      const now = e ? newExclusionClass(e.code) : null;
      if (legacy !== now) out.push({ kind: `exclusion-${sleeve}`, fixture, label: h.instrumentName, legacy, new: now });
    }
  }
  return out;
}

export function entriesFor(d: LtDiff, ledger: LtLedger): LtLedgerEntry[] {
  return ledger.entries.filter((e) => [e.kind].flat().includes(d.kind) && e.fixtures.includes(d.fixture) && (e.labels === undefined || e.labels.includes(d.label)));
}
