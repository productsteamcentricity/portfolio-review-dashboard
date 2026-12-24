// Stage 3, page 3 "Economic look-through" (W-215; the owner's Part H section 16 page 3; FRAMEWORK d "Economic look-through",
// test entries B1 and B3). The client's real company and sector exposure across every wrapper: shares held directly, mutual
// funds (ETFs, index funds, the equity of hybrids by their company weights in the whole fund, funds of funds where the
// engine's look-through resolves them), SIFs, PMS and AIFs with a holdings statement. Calculation and data only: no text.
//
// One look-through: the company rupees are stage 1's (exposure.ts `exposures`: fund value x company weight, a direct share
// at its value, the hedged part of an arbitrage leg taken off as CIO-B1 takes it). Added here, from the same facts: the
// split by wrapper, the number of products, the hedged rupees (so the gross figure reconciles to the look-through section),
// and sectors (a line's value x its equity sleeve x the sector's share of that sleeve, the section's own arithmetic).
// What is not looked through is listed line by line in rupees, never estimated and never spread pro rata.
//
// CIO-B7 (new): a hidden concentration. A company whose equity is at least STAGE3_DEFAULTS.b7CompanyMinShare of the
// portfolio, or a sector above b7SectorMinPctOfEquity of the equity looked through (above the profile's single-sector limit
// when a profile is given, at four decimals as CIO-B3 judges it: D270), that arrives mostly (b7ManagedMinShare)
// through managed products the client does not see line by line. Judged on rupees and share, never on a count of funds.
//
// W-225 (V-206 items 5, 6 and 8; D265): CIO-B7 reads sectors NET of hedges (a fully hedged arbitrage fund fires nothing;
// the gross figure stays for the reconciliation); a catch-all sector ("Other", "Miscellaneous", unclassified) is a row with
// its rupees, never a finding (CIO-B3's filter); the sector floor is the profile's single-sector limit, as CIO-B3 reads it.
// An index fund's or ETF's index weights are no hidden exposure: B7 speaks only of exposure through ACTIVE managed
// products (active funds, SIF, PMS, AIF), and only where CIO-B1 or CIO-B3 has not already made the same company or sector
// an item; otherwise it is silent and the page is its table.

import type { CioTest, CioTestId, DraftFinding, Guard } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { DetailFacts, FundFact, PortfolioFacts } from '../facts.ts';
import { draft } from '../draft.ts';
import { aboveIpsMax, detailOf, expLines, exposures, profileOf, sumCr, type ExpLine, type NotLooked } from '../exposure.ts';
import { runTests } from '../finding.ts';
import { CIO_B1 } from '../tests/cio-b1.ts';
import { CIO_B3 } from '../tests/cio-b3.ts';
import { absent, asOfOf, bookOf, clean, companiesOf, derived, shareSeverity } from '../shared.ts';
import { STAGE3_DEFAULTS } from './defaults.ts';

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The wrapper a line reaches the client through. 'direct' a share held in the client's own name. */
export type Wrapper = 'direct' | 'MF' | 'ETF' | 'SIF' | 'PMS' | 'AIF' | 'other';
export const WRAPPERS: readonly Wrapper[] = ['direct', 'MF', 'ETF', 'SIF', 'PMS', 'AIF', 'other'];
const zero = (): Record<Wrapper, number> => ({ direct: 0, MF: 0, ETF: 0, SIF: 0, PMS: 0, AIF: 0, other: 0 });

/** A line through an ACTIVE managed product: a fund, SIF, PMS or AIF not marked passive (an ETF, an index fund or a fund
 * whose passive flag is unknown is not counted: in doubt, no hidden exposure is claimed). */
export function isActiveManaged(l: ExpLine): boolean {
  if (l.holding || !l.fund) return false;
  const w = wrapperOf(l);
  return (w === 'MF' || w === 'SIF' || w === 'PMS' || w === 'AIF') && l.fund.passive === false;
}

/** The catch-all sector labels (the same filter as CIO-B3's isRankable in tests/cio-b3.ts, which is not changed here). */
export const isRankableSector = (label: string): boolean => !/^(others?|miscellaneous|sector not given)/i.test(label.trim()) && !/not given|not classified|unclassified/i.test(label);

export function wrapperOf(l: ExpLine): Wrapper {
  if (l.holding) return 'direct';
  const p = l.fund!.product;
  if (p.kind === 'missing') return 'other';
  return p.v === 'MF' || p.v === 'ETF' || p.v === 'SIF' || p.v === 'PMS' || p.v === 'AIF' ? p.v : 'other';
}

/** One company of the equity look-through. Crore unrounded; shares percent numbers of their named base. */
export type CompanyPoint = {
  key: string; label: string;
  /** Equity rupees net of hedges (stage 1's figure: the base of CIO-B1 and CIO-B7). */
  netCr: number;
  /** The hedged part of arbitrage legs (counted in the gross, not in the net). */
  hedgedCr: number;
  /** Gross: the look-through section's figure. */
  grossCr: number;
  /** netCr by wrapper (sums to netCr). */
  byWrapper: Record<Wrapper, number>;
  /** Products (lines) it arrives through, the direct share counted as one. */
  products: number;
  /** Share (0 to 1) of netCr that comes through funds, PMS or AIF. */
  managedShare: number;
  /** netCr through active managed products (isActiveManaged), and its share of netCr; the rest of the managed part is the
   * index route (ETFs, index funds, and funds whose passive flag is not known). */
  activeCr: number; activeShare: number; indexRouteCr: number;
  pctOfPortfolio: number;
  /** netCr over the equity looked through (the base named in `LookThroughData.equityBase`). */
  pctOfEquity: number;
  /** The same company's debt held through funds or directly, Crore: for information, outside every equity figure. */
  debtCr: number;
  via: Array<{ line: string; wrapper: Wrapper; weightPct: number; netCr: number }>;
};

export type SectorPoint = {
  key: string; label: string;
  /** Gross equity rupees (the look-through section's figure), by wrapper. */
  cr: number; byWrapper: Record<Wrapper, number>; products: number; managedShare: number;
  pctOfPortfolio: number; pctOfEquity: number;
  /** W-225: net of hedges (the base of CIO-B7), its share of the net equity base, and the part through active managed
   * products. */
  netCr: number; netPctOfEquity: number; activeNetCr: number; activeShare: number;
  /** A catch-all label ("Other", "Miscellaneous", unclassified): a row, never a finding. */
  catchAll: boolean;
};

export type ReconcileRow = { key: string; label: string; mine: number; section: number; diff: number };
export type Reconcile = {
  /** The figure compared, the section's total and ours, and the lines that differ by more than `tolerance` Crore. */
  what: string; mineCr: number; sectionCr: number; tolerance: number; differs: ReconcileRow[];
};

export type LookThroughData = {
  bookCr: number;
  /** Equity of the book: the lines with an equity route, those looked through, and those not (line by line). */
  equity: { eligibleCr: number; coveredCr: number; coverage: number; notLooked: NotLooked[]; notLookedCr: number };
  /** The base every `pctOfEquity` is a share of: the look-through section's equity exposure when the facts carry it, else
   * the gross equity rupees summed here; named in `equityBase.name`. */
  equityBase: { cr: number; name: 'the look-through section\'s equity exposure' | 'the equity rupees looked through here' };
  /** The same base net of the hedged equity of arbitrage legs (the base of every netPctOfEquity). */
  netEquityBase: { cr: number; hedgedCr: number };
  companies: CompanyPoint[];
  sectors: SectorPoint[];
  /** Equity rupees of lines looked through for companies whose sector split is not given. */
  sectorNotGivenCr: number;
  /** Totals by wrapper: equity rupees (gross) and how much of each wrapper is not looked through. */
  wrappers: Array<{ wrapper: Wrapper; grossCr: number; notLookedCr: number }>;
  /** Against the look-through section (facts.detail.equity: the scope's equity block, copied by the adapter). Empty when
   * the facts carry no such block. */
  reconcile: Reconcile[];
};

const lineMap = (facts: PortfolioFacts): Map<string, ExpLine> => new Map(expLines(facts).map((l) => [l.key, l]));

/** Equity share of a line (percent of its value), and its sectors (shares of the equity sleeve): null where not given. */
function sleeveOf(d: DetailFacts, l: ExpLine): { eqPct: number | null; sectors: Array<{ key: string; label: string; pct: number }> | null } {
  if (l.holding) {
    const c = d.holdings[l.holding.id]?.company;
    const ex = d.holdings[l.holding.id]?.exposure;
    const secs = ex && ex.sectors.kind === 'value' ? ex.sectors.v : c && c.kind === 'value' && c.v.sector ? [{ key: c.v.sector, label: c.v.sector, pct: 100 }] : null;
    return { eqPct: 100, sectors: secs };
  }
  const ex = d.funds[l.fund!.key]?.exposure;
  const eqPct = ex && ex.sleeves.kind === 'value' ? ex.sleeves.v.equityPct : null;
  return { eqPct, sectors: ex && ex.sectors.kind === 'value' ? ex.sectors.v : null };
}

export function lookThrough(facts: PortfolioFacts): { data: LookThroughData } | { missing: ReturnType<typeof absent>[] } {
  const book = bookOf(facts);
  if ('missing' in book) return { missing: [book.missing] };
  const det = detailOf(facts);
  if ('missing' in det) return { missing: [det.missing] };
  const d = det.d;
  const ex = exposures(facts, d);
  const lines = lineMap(facts);
  const funds = new Map(facts.funds.map((f) => [f.key, f]));
  const hedgedOf = new Map(ex.hedged.map((h) => [h.line, Math.min(100, h.hedgedPct)]));

  // companies: stage 1's net figure, split by wrapper; the hedged part added back for the gross
  const byKey = new Map<string, CompanyPoint>();
  const point = (key: string, label: string): CompanyPoint => {
    let p = byKey.get(key);
    if (!p) byKey.set(key, (p = { key, label, netCr: 0, hedgedCr: 0, grossCr: 0, byWrapper: zero(), products: 0, managedShare: 0, activeCr: 0, activeShare: 0, indexRouteCr: 0, pctOfPortfolio: 0, pctOfEquity: 0, debtCr: 0, via: [] }));
    return p;
  };
  for (const c of ex.companies) {
    const p = point(c.key, c.label);
    p.debtCr = c.viaDebtCr;
    for (const v of c.via) {
      if (v.route === 'debt') continue;
      const l = lines.get(v.line);
      const w: Wrapper = v.route === 'direct' ? 'direct' : l ? wrapperOf(l) : 'other';
      p.via.push({ line: v.line, wrapper: w, weightPct: v.weightPct, netCr: v.valueCr });
      p.byWrapper[w] = clean(p.byWrapper[w] + v.valueCr);
      if (l && isActiveManaged(l)) p.activeCr = clean(p.activeCr + v.valueCr);
    }
    p.netCr = clean(c.directCr + c.viaFundsCr);
  }
  for (const [lineKey, h] of hedgedOf) {
    const f = funds.get(lineKey);
    const l = lines.get(lineKey);
    if (!f || !l) continue;
    for (const c of companiesOf(f) ?? []) {
      const p = point(c.key, c.label);
      p.hedgedCr = clean(p.hedgedCr + (l.valueCr * c.pct * h) / 1e4);
      if (!p.via.some((v) => v.line === lineKey)) p.via.push({ line: lineKey, wrapper: wrapperOf(l), weightPct: 0, netCr: 0 });
    }
  }

  // sectors and the equity rupees by wrapper, over the lines the company look-through covers
  const covered = new Set<string>();
  for (const p of byKey.values()) for (const v of p.via) covered.add(v.line);
  const notLookedKeys = new Set(ex.equityNotLooked.map((x) => x.line));
  const sectors = new Map<string, SectorPoint & { lines: Set<string> }>();
  let hedgedEquity = 0;
  const wrapGross = zero();
  const wrapNot = zero();
  let sectorNotGiven = 0;
  let grossEquity = 0;
  for (const l of lines.values()) {
    if (notLookedKeys.has(l.key)) { wrapNot[wrapperOf(l)] = clean(wrapNot[wrapperOf(l)] + l.valueCr); continue; }
    if (!covered.has(l.key) || !(l.valueCr > 0)) continue;
    const s = sleeveOf(d, l);
    const w = wrapperOf(l);
    if (s.eqPct === null) { sectorNotGiven += l.valueCr; continue; }
    const eqCr = (l.valueCr * s.eqPct) / 100;
    const net = 1 - (hedgedOf.get(l.key) ?? 0) / 100;
    const active = isActiveManaged(l);
    grossEquity += eqCr;
    hedgedEquity += eqCr * (1 - net);
    wrapGross[w] = clean(wrapGross[w] + eqCr);
    if (!s.sectors || s.sectors.length === 0) { sectorNotGiven += eqCr; continue; }
    let given = 0;
    for (const sec of s.sectors) {
      if (!(sec.pct > 0)) continue;
      const cr = (eqCr * sec.pct) / 100;
      given += sec.pct;
      let p = sectors.get(sec.key);
      if (!p) sectors.set(sec.key, (p = { key: sec.key, label: sec.label, cr: 0, byWrapper: zero(), products: 0, managedShare: 0, pctOfPortfolio: 0, pctOfEquity: 0, netCr: 0, netPctOfEquity: 0, activeNetCr: 0, activeShare: 0, catchAll: !isRankableSector(sec.label), lines: new Set() }));
      p.cr = clean(p.cr + cr);
      p.netCr = clean(p.netCr + cr * net);
      if (active) p.activeNetCr = clean(p.activeNetCr + cr * net);
      p.byWrapper[w] = clean(p.byWrapper[w] + cr);
      p.lines.add(l.key);
    }
    if (given < 100) sectorNotGiven += (eqCr * (100 - given)) / 100;
  }

  const eqBlock = d.equity.kind === 'value' ? d.equity.v : null;
  const base = eqBlock && eqBlock.exposureCr > 0
    ? { cr: eqBlock.exposureCr, name: 'the look-through section\'s equity exposure' as const }
    : { cr: clean(grossEquity), name: 'the equity rupees looked through here' as const };
  const pctOf = (cr: number, of: number): number => (of > 0 ? clean((cr / of) * 100) : 0);
  const netBase = { cr: clean(Math.max(0, base.cr - hedgedEquity)), hedgedCr: clean(hedgedEquity) };
  const companies = [...byKey.values()].map((p) => {
    p.grossCr = clean(p.netCr + p.hedgedCr);
    p.products = new Set(p.via.map((v) => v.line)).size;
    p.managedShare = p.netCr > 0 ? clean((p.netCr - p.byWrapper.direct) / p.netCr) : 0;
    p.activeShare = p.netCr > 0 ? clean(p.activeCr / p.netCr) : 0;
    p.indexRouteCr = clean(Math.max(0, p.netCr - p.byWrapper.direct - p.activeCr));
    p.pctOfPortfolio = pctOf(p.netCr, book.cr);
    p.pctOfEquity = pctOf(p.netCr, base.cr);
    p.via.sort((a, b) => b.netCr - a.netCr || byText(a.line, b.line));
    return p;
  }).sort((a, b) => b.netCr - a.netCr || b.grossCr - a.grossCr || byText(a.key, b.key));
  const sectorList: SectorPoint[] = [...sectors.values()].map(({ lines: ls, ...p }) => ({
    ...p, products: ls.size, managedShare: p.cr > 0 ? clean((p.cr - p.byWrapper.direct) / p.cr) : 0, pctOfPortfolio: pctOf(p.cr, book.cr), pctOfEquity: pctOf(p.cr, base.cr),
    netPctOfEquity: pctOf(p.netCr, netBase.cr), activeShare: p.netCr > 0 ? clean(p.activeNetCr / p.netCr) : 0,
  })).sort((a, b) => b.cr - a.cr || byText(a.key, b.key));

  const reconcile: Reconcile[] = [];
  if (eqBlock) {
    const tol = 1e-6;
    reconcile.push({ what: 'equity exposure', mineCr: clean(grossEquity), sectionCr: eqBlock.exposureCr, tolerance: tol,
      differs: Math.abs(grossEquity - eqBlock.exposureCr) > tol ? [{ key: 'exposure', label: 'equity exposure', mine: clean(grossEquity), section: eqBlock.exposureCr, diff: clean(grossEquity - eqBlock.exposureCr) }] : [] });
    const cmp = (what: string, mine: ReadonlyMap<string, { label: string; cr: number }>, section: ReadonlyArray<{ key: string; label: string; cr: number }>): void => {
      const sec = new Map(section.filter((x) => !x.key.startsWith('rest:')).map((x) => [x.key, x]));
      const keys = [...new Set([...mine.keys(), ...sec.keys()])].sort();
      const differs: ReconcileRow[] = [];
      for (const k of keys) {
        const a = mine.get(k)?.cr ?? 0;
        const b = sec.get(k)?.cr ?? 0;
        if (Math.abs(a - b) > tol) differs.push({ key: k, label: mine.get(k)?.label ?? sec.get(k)!.label, mine: clean(a), section: clean(b), diff: clean(a - b) });
      }
      differs.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || byText(x.key, y.key));
      reconcile.push({ what, mineCr: clean([...mine.values()].reduce((t, x) => t + x.cr, 0)), sectionCr: clean([...sec.values()].reduce((t, x) => t + x.cr, 0)), tolerance: tol, differs });
    };
    if (eqBlock.companies) cmp('companies (gross)', new Map(companies.map((c) => [c.key, { label: c.label, cr: c.grossCr }])), eqBlock.companies);
    cmp('sectors (gross)', new Map(sectorList.map((s) => [s.key, { label: s.label, cr: s.cr }])), eqBlock.sectors);
  }

  const notLookedCr = sumCr(ex.equityNotLooked);
  return { data: {
    bookCr: book.cr,
    equity: { eligibleCr: ex.equityEligibleCr, coveredCr: ex.equityCoveredCr, coverage: ex.equityEligibleCr > 0 ? clean(ex.equityCoveredCr / ex.equityEligibleCr) : 0, notLooked: ex.equityNotLooked, notLookedCr },
    equityBase: base, netEquityBase: netBase, companies, sectors: sectorList, sectorNotGivenCr: clean(sectorNotGiven),
    wrappers: WRAPPERS.map((w) => ({ wrapper: w, grossCr: wrapGross[w], notLookedCr: wrapNot[w] })).filter((x) => x.grossCr > 0 || x.notLookedCr > 0),
    reconcile,
  } };
}

export type B7Figures = {
  kind: 'company' | 'sector';
  subject: { key: string; label: string };
  /** Equity rupees net of hedges, and its shares (a sector's of the net equity base). */
  cr: number; pctOfPortfolio: number; pctOfEquity: number; equityBaseCr: number; equityBaseName: string;
  directCr: number; managedCr: number; managedShare: number; byWrapper: Record<Wrapper, number>; products: number;
  /** The part through active managed products, and its share: the test's route (W-225). */
  activeCr: number; activeShare: number;
  /** The floor it crossed, and on which base (a sector's: the profile's single-sector limit, as CIO-B3). */
  floor: { pct: number; base: 'portfolio' | 'equity'; from: 'b7CompanyMinShare' | 'the profile\'s single-sector limit' | 'b7SectorMinPctOfEquity' };
  notLookedThroughCr: number; coverage: number;
  caveats: Array<{ code: string; subjects: string[]; effect: Guard['effect'] }>;
};

/** The companies and sectors CIO-B1 and CIO-B3 already make an item (a finding that is no positive). */
function itemsOfB1B3(facts: PortfolioFacts): { companies: Set<string>; sectors: Set<string> } {
  const out = { companies: new Set<string>(), sectors: new Set<string>() };
  for (const r of runTests([CIO_B1, CIO_B3], facts)) {
    if (r.kind !== 'fired') continue;
    for (const f of r.findings) {
      if (f.severity === 'positive') continue;
      for (const s of f.subjects) {
        if (s.startsWith('company:')) out.companies.add(s.slice(8));
        if (s.startsWith('sector:')) out.sectors.add(s.slice(7).trim().toLowerCase());
      }
    }
  }
  return out;
}

export const CIO_B7: CioTest = {
  id: 'CIO-B7' as CioTestId, version: 2, section: 'risk', family: 'concentration',
  evaluate(facts) {
    const r = lookThrough(facts);
    if ('missing' in r) return { kind: 'missing', missing: r.missing };
    const x = r.data;
    if (!(x.equity.eligibleCr > 0)) return { kind: 'missing', missing: [absent('equity lines', 'the scope holds no equity', 'NOT APPLICABLE')] };
    if (!(x.equity.coveredCr > 0)) return { kind: 'missing', missing: [absent('funds[].companies', 'no equity line has a company list or a share identity')] };
    const d = STAGE3_DEFAULTS;
    const det = detailOf(facts);
    const prof = 'missing' in det ? null : profileOf(det.d);
    const sectorFloor = prof && !('missing' in prof)
      ? { pct: prof.p.singleSectorEquityPct, from: 'the profile\'s single-sector limit' as const }
      : { pct: d.b7SectorMinPctOfEquity, from: 'b7SectorMinPctOfEquity' as const };
    const already = itemsOfB1B3(facts);
    const asOfs = [...new Set(facts.funds.filter((f: FundFact) => f.companies.kind === 'value').map((f) => asOfOf(f.companies, facts.asOf)))];
    const cls = evidenceClassOf({ coverage: x.equity.coverage, asOfs, reviewAsOf: facts.asOf });
    const guards: Guard[] = x.equity.notLooked.length > 0 ? [{ code: 'not-looked-through', subjects: x.equity.notLooked.map((n) => n.line), effect: 'noted' }] : [];
    const out: DraftFinding[] = [];
    const mk = (kind: 'company' | 'sector', key: string, label: string, cr: number, pctP: number, pctE: number, baseCr: number, baseName: string, byW: Record<Wrapper, number>, products: number, managedShare: number, activeCr: number, activeShare: number, floor: B7Figures['floor']): void => {
      const figures: B7Figures = {
        kind, subject: { key, label }, cr, pctOfPortfolio: pctP, pctOfEquity: pctE, equityBaseCr: baseCr, equityBaseName: baseName,
        directCr: byW.direct, managedCr: clean(cr - byW.direct), managedShare, byWrapper: byW, products, activeCr, activeShare, floor,
        notLookedThroughCr: x.equity.notLookedCr, coverage: x.equity.coverage, caveats: [],
      };
      out.push(draft({
        subjects: [`${kind}:${key}`], valueCr: cr, bookCr: x.bookCr, severity: shareSeverity(cr / x.bookCr), material: true, cls, coverage: x.equity.coverage, figures,
        evidence: [derived(facts, `b7.${kind}.${key}.cr`, cr, 'cr', x.equity.coverage), derived(facts, `b7.${kind}.${key}.activeShare`, activeShare, 'ratio'), derived(facts, `b7.${kind}.${key}.pctOfEquity`, pctE, 'pct')],
        guards,
      }));
    };
    for (const c of x.companies) {
      if (c.netCr / x.bookCr >= d.b7CompanyMinShare && c.activeShare >= d.b7ManagedMinShare && !already.companies.has(c.key)) {
        mk('company', c.key, c.label, c.netCr, c.pctOfPortfolio, c.pctOfEquity, x.equityBase.cr, x.equityBase.name, c.byWrapper, c.products, c.managedShare, c.activeCr, c.activeShare, { pct: d.b7CompanyMinShare * 100, base: 'portfolio', from: 'b7CompanyMinShare' });
      }
    }
    for (const s of x.sectors) {
      if (!s.catchAll && aboveIpsMax(s.netPctOfEquity, sectorFloor.pct) && s.activeShare >= d.b7ManagedMinShare && !already.sectors.has(s.label.trim().toLowerCase())) {
        mk('sector', s.key, s.label, s.netCr, clean((s.netCr / x.bookCr) * 100), s.netPctOfEquity, x.netEquityBase.cr, `${x.equityBase.name}, net of hedges`, s.byWrapper, s.products, s.managedShare, s.activeNetCr, s.activeShare, { pct: sectorFloor.pct, base: 'equity', from: sectorFloor.from });
      }
    }
    if (out.length === 0) return { kind: 'silent', reason: `no company at ${d.b7CompanyMinShare * 100}% of the portfolio and no sector above ${sectorFloor.pct}% of the equity looked through (net of hedges, catch-all sectors apart) arrives mostly through active managed products without CIO-B1 or CIO-B3 already making it an item` };
    return { kind: 'findings', findings: out };
  },
};
