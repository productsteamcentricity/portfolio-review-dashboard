// Hand-built part-2 detail for the insight engine's known-answer tests (W-199): adds DetailFacts to a book of
// tests/helpers/insight-facts.ts. Synthetic names and money only. Every fact not given is missing with a reason, never 0.

import type { Value } from '../../app/src/model/value.ts';
import type { DetailFacts, ExposureFacts, ExposureLine, FundDetail, HoldingDetail, IpsLimits, PortfolioFacts, ReturnFacts, SleeveReturn, WeightLine } from '../../app/src/insights/facts.ts';
import { gap, v } from './insight-facts.ts';

const na = (reason: string): Value<never> => ({ kind: 'missing', status: 'NOT APPLICABLE', reason });

export type ExpSpec = { eq?: number; debt?: number; hedged?: number; sectors?: Array<[string, number]>; issuers?: Array<[string, number]>; ratings?: Array<[string, number]> };
const wl = (xs: Array<[string, number]>): WeightLine[] => xs.map(([k, pct]) => ({ key: k, label: k, pct }));

export function exp(s: ExpSpec | null): ExposureFacts {
  if (s === null) { const m = gap('no look-through record'); return { sleeves: m, sectors: m, marketCap: m, issuers: m, debtSectors: m, ratings: m }; }
  return {
    sleeves: v({ equityPct: s.eq ?? 0, debtPct: s.debt ?? 0, hedgedPct: s.hedged ?? 0 }, 'pct'),
    sectors: s.sectors ? v(wl(s.sectors), 'pct') : gap('no sectors'), marketCap: gap('no market caps'),
    issuers: s.issuers ? v(wl(s.issuers), 'pct') : gap('no issuer list'), debtSectors: gap('no debt sectors'), ratings: s.ratings ? v(wl(s.ratings), 'pct') : gap('no ratings'),
  };
}

export type RetSpec = { x?: number; bm?: number; inv?: number; days?: number; bench?: string };
export function ret(s: RetSpec | null): ReturnFacts {
  const n = (x: number | undefined, unit: 'pct' | 'cr' | 'count'): Value<number> => (x === undefined ? gap('not given') : v(x, unit));
  return {
    xirr: n(s?.x, 'pct'), bmXirr: n(s?.bm, 'pct'), investedCr: n(s?.inv, 'cr'), purchaseDate: gap('not given'), holdingDays: n(s?.days, 'count'),
    benchmarkName: s?.bench ? v(s.bench) : gap('no benchmark name'),
  };
}

export type DetailSpec = {
  /** By holding id. */
  holdings?: Record<string, { company?: [string, string] | [string, string, string | null] | null; exp?: ExpSpec | null; ret?: RetSpec | null }>;
  /** By fund key. */
  funds?: Record<string, { exp?: ExpSpec | null; managers?: string[] | null }>;
  equity?: { exposureCr: number; coverage: number; sectors: Array<[string, number, number]> } | null;
  debt?: { exposureCr: number; coverage: number; sectors?: Array<[string, number, number]>; highGrade?: number | null; ytm?: number | null } | null;
  notLookedThrough?: Array<{ holdingId: string; cr: number; reasons: string[] }> | null;
  fundHouses?: { capPct: number | null; bookCr: number; houses: Array<[string, number, number, boolean | null]> } | null;
  sleeveReturns?: SleeveReturn[] | null;
  profile?: IpsLimits | null;
};

/** The Balanced profile's limits of engine/ips.ts IPS_ROWS (Max 75 bps, single issuer 15%, sector 35%, stock 10%, scheme 10%, AMC 25%). */
export const BALANCED: IpsLimits = { profile: 'Balanced', costCeilingBp: 75, singleIssuerDebtPct: 15, singleSectorEquityPct: 35, singleStockPct: 10, singleSchemePct: 10, singleAmcPct: 25 };

const lines = (xs: Array<[string, number, number]>): ExposureLine[] => xs.map(([k, cr, pct]) => ({ key: k, label: k, cr, pct }));

export function withDetail(facts: PortfolioFacts, s: DetailSpec): PortfolioFacts {
  const holdings: Record<string, HoldingDetail> = {};
  for (const h of facts.holdings) {
    const x = s.holdings?.[h.id];
    holdings[h.id] = {
      company: x?.company ? v({ key: x.company[0], label: x.company[0], sector: x.company[1], marketCap: x.company[2] ?? null }) : h.product.kind === 'value' && h.product.v === 'EQUITY' ? gap('stock not in the reference') : na('not a share held directly'),
      exposure: exp(x?.exp ?? null), returns: ret(x?.ret ?? null),
    };
  }
  const funds: Record<string, FundDetail> = {};
  for (const f of facts.funds) {
    const x = s.funds?.[f.key];
    funds[f.key] = { exposure: exp(x?.exp ?? null), managers: x?.managers ? v(x.managers) : gap('no manager history') };
  }
  const detail: DetailFacts = {
    holdings, funds,
    equity: s.equity ? v({ exposureCr: s.equity.exposureCr, coverage: s.equity.coverage, sectors: lines(s.equity.sectors), marketCap: [] }, 'cr') : gap('no equity look-through'),
    debt: s.debt ? v({ exposureCr: s.debt.exposureCr, coverage: s.debt.coverage, sectors: lines(s.debt.sectors ?? []), issuers: [], highGradePctOfCredit: s.debt.highGrade ?? null, ytmPct: s.debt.ytm ?? null, durationYrs: null }, 'cr') : gap('no debt look-through'),
    notLookedThrough: s.notLookedThrough ? v(s.notLookedThrough, 'cr') : gap('no allocation'),
    fundHouses: s.fundHouses ? v({ capPct: s.fundHouses.capPct, bookCr: s.fundHouses.bookCr, notGivenCr: 0, houses: s.fundHouses.houses.map(([k, cr, pct, breach]) => ({ key: k, name: k, cr, pct, breach })) }, 'pct') : gap('no fund houses'),
    sleeveReturns: s.sleeveReturns ? v(s.sleeveReturns, 'pct') : gap('no IRR file'),
    profile: s.profile ? v(s.profile) : gap('no IPS profile chosen'),
  };
  return { ...facts, detail };
}
