// CIO-B3 (rule bank CON-06+): sector dependence, debt included. FRAMEWORK a: the largest sector's share of the listed equity
// the look-through covers (the scope's equity look-through, engine/lookthrough), plus the debt the book holds in that sector
// (the debt look-through's sector of the same label: the two sources share one sector list), as a share of the whole book.
// Relevant when the top sector is above 35% of equity (the IPS profile's single-sector limit when a profile is given), at the
// four decimals the IPS table judges a share at (exposure.ts aboveIpsMax; D270: a sector exactly at the limit is inside it);
// FRAMEWORK's route through a broad index's weight needs an index proxy no fact gives and is not used. Coverage of the
// equity look-through sets the class. Positive: the largest sector not above the limit.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { cashLine } from '../../engine/classify/line-words.ts';
import { aboveIpsMax, detailOf, expLines, exposureOf, profileOf, SOVEREIGN } from '../exposure.ts';
import type { DetailFacts, PortfolioFacts } from '../facts.ts';
import { asOfOf, bookOf, clean, derived, missingFact, shareSeverity } from '../shared.ts';

export type B3Figures = {
  sector: string; equityCr: number; pctOfEquity: number; debtCr: number; totalCr: number; shareOfBook: number;
  equityExposureCr: number; coverage: number; limitPct: number;
  /** W-218 (V-199 item 2): the base the share is read on, the equity looked through (never the sector's own equity). */
  equityLtCr: number;
  /** W-223: debtCr's parts: through the debt funds' look-through, and bonds held directly whose issuer is of the sector; and the
   * directly held bond money whose issuer has no sector on file (not in debtCr; when above zero, the text names its base). */
  debtViaFundsCr: number; debtDirectCr: number; debtUnclassedCr: number;
  /** The next sectors, for the bar beside it. */
  next: Array<{ sector: string; pctOfEquity: number }>;
};

const CASH = /treps|tri.?party|cblo|net\s*(?:receivable|current)|current\s*asset|reverse\s*repo|\brepo\b|^cash\b|cash\s*&|^others?$/i;

/** W-223: the debt of the bonds held directly, by their issuer's sector, where the debt look-through gives the line no
 * sector. An issuer's sector is known when the scope holds a share of the same company directly (its record's sector). */
export function directBondSectors(facts: PortfolioFacts, d: DetailFacts): { bySector: Map<string, number>; unclassedCr: number } {
  const sectorOf = new Map<string, string>();
  for (const h of Object.values(d.holdings)) if (h.company.kind === 'value' && h.company.v.sector) sectorOf.set(h.company.v.key, h.company.v.sector);
  const bySector = new Map<string, number>();
  let unclassedCr = 0;
  for (const l of expLines(facts)) {
    if (l.holding === null || !(l.valueCr > 0)) continue;
    const ex = exposureOf(d, l);
    if (!ex || ex.sleeves.kind !== 'value' || !(ex.sleeves.v.debtPct > 0) || ex.issuers.kind !== 'value') continue;
    if (ex.debtSectors.kind === 'value' && ex.debtSectors.v.length > 0) continue; // classed by the look-through already
    const debtCr = (l.valueCr * ex.sleeves.v.debtPct) / 100;
    for (const i of ex.issuers.v) {
      if (!(i.pct > 0) || cashLine(i.label, CASH)) continue;
      const cr = (debtCr * i.pct) / 100;
      const sec = SOVEREIGN.test(i.label) ? undefined : sectorOf.get(i.key);
      if (sec === undefined) unclassedCr += cr;
      else bySector.set(sec.trim().toLowerCase(), (bySector.get(sec.trim().toLowerCase()) ?? 0) + cr);
    }
  }
  return { bySector, unclassedCr: clean(unclassedCr) };
}

const isRankable = (label: string): boolean => !/^(others?|miscellaneous|sector not given)/i.test(label.trim()) && !/not given|not classified/i.test(label);

export const CIO_B3: CioTest = {
  id: 'CIO-B3', version: 1, section: 'risk', family: 'concentration',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const eq = det.d.equity;
    if (eq.kind === 'missing') return { kind: 'missing', missing: [missingFact('detail.equity', eq)] };
    const sectors = eq.v.sectors.filter((s) => isRankable(s.label) && s.pct > 0);
    if (sectors.length === 0) return { kind: 'missing', missing: [{ fact: 'detail.equity.sectors', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'the equity look-through classifies no sector' }] };
    const prof = profileOf(det.d);
    const limitPct = 'missing' in prof ? PART2_DEFAULTS.b3SectorMaxPctOfEquity : prof.p.singleSectorEquityPct;
    // W-201 (review item 12): the top sector by value, not by its place in the list
    const top = [...sectors].sort((a, b) => b.cr - a.cr || b.pct - a.pct || (a.label < b.label ? -1 : 1))[0]!;
    const debt = det.d.debt.kind === 'value' ? det.d.debt.v.sectors.find((s) => s.label.trim().toLowerCase() === top.label.trim().toLowerCase()) : undefined;
    const bonds = directBondSectors(facts, det.d);
    const debtViaFundsCr = debt ? debt.cr : 0;
    const debtDirectCr = clean(bonds.bySector.get(top.label.trim().toLowerCase()) ?? 0);
    const debtCr = clean(debtViaFundsCr + debtDirectCr);
    const totalCr = clean(top.cr + debtCr);
    const coverage = eq.v.coverage;
    const asOfs = [asOfOf(eq, facts.asOf), ...(det.d.debt.kind === 'value' && debt ? [asOfOf(det.d.debt, facts.asOf)] : [])];
    const cls = evidenceClassOf({ coverage, asOfs, reviewAsOf: facts.asOf });
    const figures: B3Figures = {
      sector: top.label, equityCr: top.cr, pctOfEquity: top.pct, debtCr, totalCr, shareOfBook: clean(totalCr / book.cr),
      equityExposureCr: eq.v.exposureCr, equityLtCr: eq.v.exposureCr, debtViaFundsCr: clean(debtViaFundsCr), debtDirectCr, debtUnclassedCr: bonds.unclassedCr, coverage: clean(coverage), limitPct, next: sectors.slice(1, 5).map((s) => ({ sector: s.label, pctOfEquity: s.pct })),
    };
    const evidence = [derived(facts, 'b3.pctOfEquity', top.pct, 'pct', coverage), derived(facts, 'b3.equityCr', top.cr, 'cr'), derived(facts, 'b3.debtCr', debtCr, 'cr'), derived(facts, 'b3.sector', top.label, 'label'),
      ...(debtDirectCr > 0 ? [derived(facts, 'b3.debtDirectCr', debtDirectCr, 'cr')] : []), ...(bonds.unclassedCr > 0 ? [derived(facts, 'b3.debtUnclassedCr', bonds.unclassedCr, 'cr')] : [])];
    const guards = debt ? [{ code: 'sector-label-match' as const, subjects: [top.label], effect: 'noted' as const }] : [];
    if (aboveIpsMax(top.pct, limitPct)) {
      return { kind: 'findings', findings: [draft({ subjects: [`sector:${top.label}`], valueCr: totalCr, bookCr: book.cr, severity: shareSeverity(totalCr / book.cr), material: true, cls, coverage, figures, evidence, guards })] };
    }
    if (!positiveAllowed(cls.cls)) return { kind: 'silent', reason: `the largest sector is not above ${limitPct}% of equity, on a look-through too thin for a positive` };
    return { kind: 'findings', findings: [draft({ subjects: ['book:sectors'], valueCr: eq.v.exposureCr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage, figures, evidence, guards })] };
  },
};
