// Calculations more than one part-2 test reads, written once (W-199): the company and issuer exposure of the book through
// every wrapper (CIO-B1, C2, F1), the not-looked-through value, and the gate on the part-2 facts. Pure and deterministic:
// every list in a stated order. Exposure is copied weight times value, never estimated: a line without a list is listed
// with its value and reason, and counted out of the coverage.

import { notAnIssuer } from '../engine/lookthrough/issuer-lines.ts';
import { nonMfRule, parseProductClassRules } from '../engine/match/product-class.ts';
import rawProductClassRules from '../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };
import type { DetailFacts, ExposureLine, FundFact, HoldingFact, IpsFacts, IpsLimits, IpsRowFact, PortfolioFacts } from './facts.ts';
import type { MissingFact } from './finding.ts';
import { PART2_DEFAULTS } from './defaults.ts';
import { roundTo } from './language/format.ts';
import { absent, clean, companiesOf, fundCr, missingFact, val } from './shared.ts';

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The part-2 facts, or what is missing. */
export function detailOf(facts: PortfolioFacts): { d: DetailFacts } | { missing: MissingFact } {
  return facts.detail ? { d: facts.detail } : { missing: absent('detail', 'the adapter gives no look-through, returns or profile facts (part 2)') };
}

/** One "line" of the book for exposure: a fund (all its holdings) or a holding that is no fund. */
export type ExpLine = { key: string; label: string; valueCr: number; fund: FundFact | null; holding: HoldingFact | null; assetClass: string | null };

export function expLines(facts: PortfolioFacts): ExpLine[] {
  const out: ExpLine[] = facts.funds.map((f) => ({ key: f.key, label: f.label, valueCr: fundCr(f), fund: f, holding: null, assetClass: f.assetClass }));
  for (const h of facts.holdings) {
    if (h.fundKey !== null) continue;
    out.push({ key: `holding:${h.id}`, label: h.name, valueCr: val(h.valueCr) ?? 0, fund: null, holding: h, assetClass: h.assetClass });
  }
  return out.sort((a, b) => b.valueCr - a.valueCr || byText(a.key, b.key));
}

/** The exposure record of a line (the fund's, or the holding's own). */
export const exposureOf = (d: DetailFacts, l: ExpLine) => (l.fund ? d.funds[l.fund.key]?.exposure : d.holdings[l.holding!.id]?.exposure);

/** Non-issuer debt lines: cash, repo, current assets and the source's "Others" (company.ts namesNoCompany's rule), and
 * sovereign paper, which an issuer limit does not cover (counted apart). */
/** CR-0040: the lines of an issuer list that are no issuer, by the one rule both dashboards read (sovereign paper is counted first). */
export const SOVEREIGN = /government of india|\bgoi\b|treasury bill|t-?bill|g-?sec|state development loan|\bsdl\b|sovereign/i;

export type CompanyExposure = {
  key: string; label: string; directCr: number; viaFundsCr: number; viaDebtCr: number; totalCr: number;
  /** Each line it is reached through: a direct share, a fund's company weight, or a debt issuer weight. */
  via: Array<{ line: string; route: 'direct' | 'fund' | 'debt'; weightPct: number; valueCr: number }>;
};
export type IssuerExposure = { key: string; label: string; viaFundsCr: number; directCr: number; totalCr: number; via: CompanyExposure['via'] };
export type NotLooked = { line: string; label: string; valueCr: number; reason: string };

export type Exposures = {
  companies: CompanyExposure[];
  /** Equity: value of the lines with an equity sleeve, and of those whose companies are listed. */
  equityEligibleCr: number; equityCoveredCr: number; equityNotLooked: NotLooked[];
  issuers: IssuerExposure[];
  /** Debt: the debt sleeve's value (lines with sleeves), of it the part with an issuer list, sovereign and cash lines. */
  debtCr: number; debtWithIssuersCr: number; sovereignCr: number; cashCr: number; debtNotLooked: NotLooked[];
  /** Fund lines whose equity is partly hedged: their company weights count net of the hedge (W-201, review item 7). */
  hedged: Array<{ line: string; hedgedPct: number }>;
};

const add = (m: Map<string, CompanyExposure>, key: string, label: string, route: 'direct' | 'fund' | 'debt', line: string, weightPct: number, cr: number): void => {
  let r = m.get(key);
  if (!r) m.set(key, (r = { key, label, directCr: 0, viaFundsCr: 0, viaDebtCr: 0, totalCr: 0, via: [] }));
  r.via.push({ line, route, weightPct, valueCr: clean(cr) });
  if (route === 'direct') r.directCr = clean(r.directCr + cr);
  else if (route === 'fund') r.viaFundsCr = clean(r.viaFundsCr + cr);
  else r.viaDebtCr = clean(r.viaDebtCr + cr);
  r.totalCr = clean(r.directCr + r.viaFundsCr + r.viaDebtCr);
};

const isEquityRoute = (l: ExpLine): boolean => l.assetClass === 'Equity' || l.assetClass === 'Hybrid' || (l.fund?.hybrid ?? false)
  || (l.holding !== null && l.holding.product.kind === 'value' && l.holding.product.v === 'EQUITY');
const isDebtRoute = (l: ExpLine): boolean => l.assetClass === 'Debt' || l.assetClass === 'Hybrid' || (l.fund?.hybrid ?? false)
  || (l.holding !== null && l.holding.product.kind === 'value' && l.holding.product.v === 'BOND');

/** Company and issuer exposure of the book through every line. */
export function exposures(facts: PortfolioFacts, d: DetailFacts): Exposures {
  const companies = new Map<string, CompanyExposure>();
  const issuers = new Map<string, CompanyExposure>();
  const out = { equityEligibleCr: 0, equityCoveredCr: 0, equityNotLooked: [] as NotLooked[], debtCr: 0, debtWithIssuersCr: 0, sovereignCr: 0, cashCr: 0, debtNotLooked: [] as NotLooked[] };
  const hedged: Exposures['hedged'] = [];
  for (const l of expLines(facts)) {
    if (!(l.valueCr > 0)) continue;
    const ex = exposureOf(d, l);
    if (isEquityRoute(l) && l.assetClass !== 'Debt') {
      out.equityEligibleCr += l.valueCr;
      if (l.holding) {
        const c = d.holdings[l.holding.id]?.company;
        if (c && c.kind === 'value') { out.equityCoveredCr += l.valueCr; add(companies, c.v.key, c.v.label, 'direct', l.key, 100, l.valueCr); }
        else out.equityNotLooked.push({ line: l.key, label: l.label, valueCr: l.valueCr, reason: c && c.kind === 'missing' ? c.reason : 'no look-through record' });
      } else {
        const list = companiesOf(l.fund!);
        if (list) {
          out.equityCoveredCr += l.valueCr;
          // a hedged (arbitrage) long is no exposure to the company: the weight counts net of the hedge
          const sl = ex?.sleeves;
          const hedgedPct = sl && sl.kind === 'value' && sl.v.hedgedPct > 0 ? Math.min(100, sl.v.hedgedPct) : 0;
          if (hedgedPct > 0) hedged.push({ line: l.key, hedgedPct });
          const net = 1 - hedgedPct / 100;
          for (const c of list) if (net > 0) add(companies, c.key, c.label, 'fund', l.key, clean(c.pct * net), (l.valueCr * c.pct * net) / 100);
        } else out.equityNotLooked.push({ line: l.key, label: l.label, valueCr: l.valueCr, reason: l.fund!.companies.kind === 'missing' ? l.fund!.companies.reason : 'no company list' });
      }
    }
    if (!isDebtRoute(l)) continue;
    const sl = ex?.sleeves;
    if (!sl || sl.kind === 'missing' || !(sl.v.debtPct > 0)) {
      if (l.assetClass === 'Debt' || (l.holding?.product.kind === 'value' && l.holding.product.v === 'BOND')) {
        out.debtNotLooked.push({ line: l.key, label: l.label, valueCr: l.valueCr, reason: sl && sl.kind === 'missing' ? sl.reason : 'no debt look-through' });
      }
      continue;
    }
    const debtCr = (l.valueCr * sl.v.debtPct) / 100;
    out.debtCr += debtCr;
    const iss = ex!.issuers;
    if (iss.kind === 'missing') { out.debtNotLooked.push({ line: l.key, label: l.label, valueCr: clean(debtCr), reason: iss.reason }); continue; }
    out.debtWithIssuersCr += debtCr;
    for (const i of iss.v) {
      const cr = (debtCr * i.pct) / 100;
      if (!(i.pct > 0)) continue;
      if (SOVEREIGN.test(i.label)) { out.sovereignCr += cr; continue; }
      if (notAnIssuer(i.label)) { out.cashCr += cr; continue; }
      const route = l.holding ? 'direct' : 'fund';
      add(issuers, i.key, i.label, route, l.key, i.pct, cr);
      add(companies, i.key, i.label, 'debt', l.key, clean((sl.v.debtPct * i.pct) / 100), cr);
    }
  }
  const order = (a: { totalCr: number; key: string }, b: { totalCr: number; key: string }): number => b.totalCr - a.totalCr || byText(a.key, b.key);
  return {
    companies: [...companies.values()].sort(order),
    issuers: [...issuers.values()].map((r) => ({ key: r.key, label: r.label, directCr: r.directCr, viaFundsCr: r.viaFundsCr, totalCr: r.totalCr, via: r.via })).sort(order),
    equityEligibleCr: clean(out.equityEligibleCr), equityCoveredCr: clean(out.equityCoveredCr), equityNotLooked: out.equityNotLooked,
    debtCr: clean(out.debtCr), debtWithIssuersCr: clean(out.debtWithIssuersCr), sovereignCr: clean(out.sovereignCr), cashCr: clean(out.cashCr), debtNotLooked: out.debtNotLooked,
    hedged,
  };
}

/** The profile's limits, or what is missing. */
export function profileOf(d: DetailFacts): { p: IpsLimits; asOf: string | null } | { missing: MissingFact } {
  return d.profile.kind === 'value' ? { p: d.profile.v, asOf: d.profile.prov.asOf ?? null } : { missing: missingFact('detail.profile', d.profile) };
}

/** Sum of a line list's values. */
export const sumCr = (xs: ReadonlyArray<{ valueCr: number }>): number => clean(xs.reduce((t, x) => t + x.valueCr, 0));

/** W-205 (D243.1): the IPS table's rows for the scope, or null when the adapter gives none. */
export function ipsOf(d: DetailFacts): IpsFacts | null {
  return d.ips && d.ips.kind === 'value' ? d.ips.v : null;
}
/** One IPS row by key (engine/ips.ts IpsKey), or null. */
export const ipsRowOf = (d: DetailFacts, key: string): IpsRowFact | null => ipsOf(d)?.rows.find((r) => r.key === key) ?? null;
/** The IPS table's rule for a share against an upper limit: outside only when the share at four decimals of a percentage point
 * is above it (engine/ips.ts ipsDeviation; roundTo rounds as its roundShare4; KI-550, CR-0033, D274, D280), so a figure the page
 * and the table both print is judged the same way. D270: the one rule of all five limits of the CIO pages (stock B1, sector B3,
 * fund house B4, scheme B5, issuer F1) and of the debt page's issuer table; a figure exactly at the limit is inside it. */
export const aboveIpsMax = (pct: number, maxPct: number): boolean => roundTo(pct, 4) > maxPct;

/** W-217 (V-198 finding 9): a line of the debt look-through's issuer list that is no issuer, by the rules the dashboard
 * already has: the look-through's one rule for issuer lines (CR-0040, engine/lookthrough/issuer-lines.ts notAnIssuer: cash and
 * repo, money-market placements, gold and silver, derivatives, fund units), and here also REIT and InvIT
 * units (the product-class rules' "REITs and InvITs"); else null (an issuer). */
const PRODUCT_RULES = parseProductClassRules(rawProductClassRules);
export function nonIssuerOf(label: string): string | null {
  const none = notAnIssuer(label);
  if (none) return none.what;
  if (nonMfRule(label, PRODUCT_RULES)?.label === 'REITs and InvITs') return 'REIT or InvIT units';
  return null;
}

/** CR-0040 (KI-577): whether the scope's largest issuer is at or under the single-issuer limit AS THE IPS ROW COUNTS IT: government
 * bonds and Treasury Bills count (the owner's ruling of 27 Dec 2026). The row's own verdict; where the scope has no such row (no
 * profile chosen), the same count, every issuer line of the debt look-through, against the limit CIO-F1 reads. False where neither
 * can be read. The one condition for any sentence that says no issuer is above the limit. */
export function singleIssuerWithin(d: DetailFacts): boolean {
  const row = ipsRowOf(d, 'snIssuer');
  if (row) return row.actual !== null && !row.breach;
  if (d.debt.kind === 'missing') return false;
  const limitPct = d.profile.kind === 'value' ? d.profile.v.singleIssuerDebtPct : PART2_DEFAULTS.f1IssuerMinPctOfDebt;
  return !issuerRowsOf(d).some((i) => aboveIpsMax(i.pct, limitPct));
}
/** The issuer table's rows, the largest first, as the IPS single-issuer row reads them (its figure is the first row's share). */
export function issuerRowsOf(d: DetailFacts): ExposureLine[] {
  return d.debt.kind === 'missing' ? [] : d.debt.v.issuers.filter((i) => notAnIssuer(i.label) === null).sort((a, b) => b.pct - a.pct || byText(a.label, b.label));
}
/** CR-0040 (V-234 D3): whether a company CIO-F1 names, at the share it states, IS the first row of the issuer table: government paper
 * is a row of the table and never a company of F1's, and a REIT or InvIT is an issuer that the CIO debt page lists apart. Where the
 * scope has no look-through rows (only bonds held directly), the IPS row's own figure decides. The one condition for any sentence that
 * calls a company the largest issuer or the one borrower. */
export function isLargestIssuerRow(d: DetailFacts, label: string, pct: number): boolean {
  if (nonIssuerOf(label) !== null) return false;
  const [top, next] = issuerRowsOf(d);
  if (top === undefined) return Math.abs((ipsRowOf(d, 'snIssuer')?.actual ?? NaN) - pct) < 0.005;
  return top.label === label && Math.abs(top.pct - pct) < 0.005 && !(next && next.pct === top.pct);
}

/** W-205 (D243.1, review item 3): a company's share of the scope's equity exposure as the IPS single-stock row reads it (the
 * look-through's company series), with that exposure; null when the look-through gives no company series. */
export function equityShareOf(d: DetailFacts): { exposureCr: number; pctOf(key: string): number | null; top: { key: string; label: string; pct: number; cr: number } | null } | null {
  const eq = d.equity;
  if (eq.kind === 'missing' || !eq.v.companies) return null;
  const lines = eq.v.companies;
  const by = new Map(lines.map((l) => [l.key, l]));
  const top = [...lines].sort((a, b) => b.pct - a.pct || (a.key < b.key ? -1 : 1))[0] ?? null;
  return { exposureCr: eq.v.exposureCr, pctOf: (k) => by.get(k)?.pct ?? null, top: top ? { key: top.key, label: top.label, pct: top.pct, cr: top.cr } : null };
}
