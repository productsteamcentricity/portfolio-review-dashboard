// Hand-built PortfolioFacts for the insight engine's known-answer tests (app/src/insights). Synthetic names and money only.

import type { Value } from '../../app/src/model/value.ts';
import type { CompanyLine, FundFact, HoldingFact, OverlapPairFact, PlanHeld, PortfolioFacts, ProductKind } from '../../app/src/insights/facts.ts';
import { FACTS_SCHEMA } from '../../app/src/insights/facts.ts';
import type { PerfFundRow } from '../../app/src/observations/rules/perf-06.ts';

export const AS_OF = '2026-11-30';
const prov = { sources: ['TEST'], method: 'hand-built', asOf: AS_OF };
export const v = <T>(x: T, unit: 'cr' | 'pct' | 'bp' | 'label' | 'count' = 'label'): Value<T> => ({ kind: 'value', v: x, unit, prov });
export const gap = (reason: string): Value<never> => ({ kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason });

export type FundSpec = {
  key: string; cr: number; cat?: string; cls?: string; product?: ProductKind; house?: string; passive?: boolean | null; hybrid?: boolean; satellite?: boolean;
  companies?: Array<[string, number]> | null; ter?: [number | null, number | null];
  perf?: Partial<PerfFundRow> | null; rank?: [number, number]; alpha?: number;
  /** Holdings of the fund: plan and distributor each; default one Regular holding through 'North'. */
  holdings?: Array<{ cr: number; plan?: PlanHeld | null; dist?: string; client?: string }>;
};

export function fund(s: FundSpec): { fund: FundFact; holdings: HoldingFact[] } {
  const product = s.product ?? 'MF';
  const hs = (s.holdings ?? [{ cr: s.cr, plan: product === 'MF' ? 'regular' : null }]).map((h, i): HoldingFact => ({
    id: `${s.key}#${i + 1}`, name: `${s.key} ${h.plan === 'direct' ? 'Direct' : 'Regular'}`, fundKey: s.key, schemeKey: s.key.toLowerCase(),
    assetClass: s.cls ?? 'Equity', product: v(product), plan: h.plan === undefined || h.plan === null ? (product === 'MF' ? gap('plan not stated') : { kind: 'missing', status: 'NOT APPLICABLE', reason: 'not a mutual fund' }) : v(h.plan),
    category: s.cat ?? null, fundHouse: s.house ?? null, distributor: h.dist ?? 'North', client: h.client ?? 'Client A', valueCr: v(h.cr, 'cr'),
  }));
  const companies: Value<CompanyLine[]> = s.companies === null || s.companies === undefined ? gap('no company list')
    : v(s.companies.map(([k, pct]) => ({ key: k, label: k, pct })), 'pct');
  const ter = s.ter ?? [null, null];
  const perfRow = s.perf ? { key: s.key, name: s.key, category: s.cat ?? null, bench: 'Test Index', ...s.perf } as PerfFundRow : null;
  return {
    fund: {
      key: s.key, label: s.key, holdingIds: hs.map((h) => h.id), valueCr: v(s.cr, 'cr'), product: v(product), assetClass: s.cls ?? 'Equity',
      category: s.cat ?? null, fundHouse: s.house ?? null, passive: s.passive === undefined ? false : s.passive, hybrid: s.hybrid ?? false, satellite: s.satellite ?? false,
      companies,
      ter: { regular: ter[0] === null ? gap('no Regular ratio') : v(ter[0], 'bp'), direct: ter[1] === null ? gap('no Direct ratio') : v(ter[1], 'bp') },
      perf: perfRow ? v(perfRow, 'pct') : gap('no returns'),
      reading: { rank: s.rank ? v({ rank: s.rank[0], of: s.rank[1] }, 'count') : gap('no pack'), alpha3y: s.alpha === undefined ? gap('no pack') : v(s.alpha, 'pct'), rolling3y: gap('no pack') },
    },
    holdings: hs,
  };
}

/** A holding that is no fund (a share or a bond). */
export function line(id: string, cr: number, product: ProductKind = 'EQUITY', cls = 'Equity'): HoldingFact {
  return {
    id, name: id, fundKey: null, schemeKey: id.toLowerCase(), assetClass: cls, product: v(product), plan: { kind: 'missing', status: 'NOT APPLICABLE', reason: 'not a mutual fund' },
    category: null, fundHouse: null, distributor: 'North', client: 'Client A', valueCr: v(cr, 'cr'),
  };
}

export function book(specs: FundSpec[], opts: { totalCr?: number; pairs?: OverlapPairFact[] | null; extra?: HoldingFact[] } = {}): PortfolioFacts {
  const built = specs.map(fund);
  const holdings = [...built.flatMap((b) => b.holdings), ...(opts.extra ?? [])];
  const total = opts.totalCr ?? holdings.reduce((t, h) => t + (h.valueCr.kind === 'value' ? h.valueCr.v : 0), 0);
  return {
    schema: FACTS_SCHEMA, scopeKey: 'family', asOf: AS_OF, totalValueCr: v(Math.round(total * 1e9) / 1e9, 'cr'),
    holdings, funds: built.map((b) => b.fund),
    overlap: opts.pairs === null ? gap('no matrix') : v(opts.pairs ?? [], 'pct'),
    equityPositions: positionsIn(specs),
  };
}

/** CR-0036: the equity look-through's own count, which the pages state: every line of the funds' lists, and the companies apart. */
function positionsIn(specs: readonly FundSpec[]): PortfolioFacts['equityPositions'] {
  const lists = specs.flatMap((s) => (s.companies ? [s.companies] : []));
  return lists.length === 0 ? gap('no company list') : v({ total: lists.reduce((t, l) => t + l.length, 0), unique: new Set(lists.flatMap((l) => l.map(([k]) => k))).size }, 'count');
}

/** The overlap of two hand company lists, as the engine defines it (sum of the smaller weights), for building pairs. */
export function pairOf(a: FundSpec, b: FundSpec): OverlapPairFact {
  const wa = new Map(a.companies ?? []);
  let pct = 0;
  let common = 0;
  for (const [k, w] of b.companies ?? []) if (wa.has(k)) { pct += Math.min(w, wa.get(k)!); common++; }
  return { a: a.key, b: b.key, pct: Math.round(pct * 100) / 100, commonCompanies: common };
}
export const allPairs = (specs: FundSpec[]): OverlapPairFact[] =>
  specs.flatMap((a, i) => specs.slice(i + 1).map((b) => pairOf(a, b)));
