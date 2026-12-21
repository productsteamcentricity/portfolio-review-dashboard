// The part-2 books through the real engines (W-199): base file bytes, the matcher, the look-through (with the bonds file a
// case carries), the performance tables and the quants on the committed reference data, then the new dashboard's adapter
// with the detail (insights/next-adapter.ts nextFactsWithDetail) and every CIO test. Synthetic books only.

import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { committedLookthroughContext, committedLookthroughSources, committedRatingMap } from './lookthrough.ts';
import { committedMatchContext } from './match-blocks.ts';
import { refdataBlock } from './legacy-engine.ts';
import { loadSheetJS } from './sheetjs.ts';
import { FILE_BLOCK_TEXT } from './node-wiring.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { readBonds } from '../../app/src/ingest/bonds.ts';
import { resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { computePerformance, type PerformanceSources } from '../../app/src/engine/returns/performance.ts';
import { portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../app/src/engine/match/product-class.ts';
import { tableDateOf } from '../../app/src/data/refdata.ts';
import type { ErTable } from '../../app/src/engine/cost.ts';
import { nextFactsWithDetail } from '../../app/src/insights/next-adapter.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import { IPS_DEFAULT_PROFILE } from '../../app/src/engine/ips.ts';

export const BOOK_AS_OF = '2026-11-30';
const xlsx = loadSheetJS();
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
let perfSrc: PerformanceSources | undefined;
const perfSources = (): PerformanceSources => (perfSrc ??= {
  MF: refdataBlock('MF_PERF'), MF_DIRECT: refdataBlock('MF_PERF_DIRECT'), PMS: refdataBlock('PMS_PERF'), AIF: refdataBlock('AIF_PERF'),
  SIF: refdataBlock('SIF_PERF'), SIF_DIRECT: refdataBlock('SIF_PERF_DIRECT'), STOCK: refdataBlock('STOCK_RET'), BENCH: refdataBlock('BENCH_RET'),
  BENCH_PA: refdataBlock('PA_BENCH'), asOn: { PMS: tableDateOf('PMS_PERF', FILE_BLOCK_TEXT), AIF: tableDateOf('AIF_PERF', FILE_BLOCK_TEXT) },
  rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
} as unknown as PerformanceSources);

/** The facts of a book's family scope, with the part-2 detail and the returns (no IRR file, no Screener pack). */
export function bookFacts(id: string, rows: readonly BookRow[], bonds?: unknown[][]): PortfolioFacts {
  const loaded = loadBaseFile(bookBytes(xlsx, rows), `${id}.xlsx`, xlsx, { now: () => '2026-12-01T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
  let ctx = committedLookthroughContext();
  if (bonds) {
    const r = readBonds(bonds as never);
    assert.ok(r.ok, 'the bonds file reads');
    if (r.ok) ctx = buildLookthroughContext(withClientUploads(committedLookthroughSources(), null, { records: r.records, report: r.report }).sources, committedMatchContext());
  }
  const lt = lookthroughForReview({ clients: loaded.base.clients, distributors: loaded.base.distributors, holdings }, ctx, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const scope = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
  const quants = portfolioQuants(holdings, computePerformance(holdings, perfSources()), { scope: 'family' });
  const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
  return withInventedBenchmarks(nextFactsWithDetail({
    scope, holdings, lookthrough: lt.holdings, asOf: BOOK_AS_OF, erTable: ER, quants, noReadingsWhy: 'no Screener pack in the books',
    stocks: ctx.stocks, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>, ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}),
    noScopeReturnsWhy: 'the books carry no IRR file', ipsProfile: IPS_DEFAULT_PROFILE,
  }));
}

// W-201 round 2: the committed performance table gives the books' funds their returns but no benchmark row of the same
// date, so no fund could be read against a benchmark. These are INVENTED benchmark figures (test data, not market data),
// so that CIO-D1, D1P and C3 run on the books: by default each benchmark is 0.60 points below the fund on every tenor (the
// fund ahead); the funds below trail by the points given (a fund absent from a tenor stays absent). Axis Large Cap trails
// wherever it is held, which keeps book 8 consistent with its client XIRR gap.
const BENCH_BY_CATEGORY: ReadonlyArray<[RegExp, string]> = [
  [/Banking & Financial|Banking and Financial/i, 'NIFTY Financial Services TRI'], [/Gold/i, 'Domestic Price of Gold'], [/ETF/i, 'NIFTY Bank TRI'],
  [/Index/i, 'NIFTY 50 TRI'], [/Large Cap/i, 'NIFTY 100 TRI'], [/Mid Cap/i, 'NIFTY Midcap 150 TRI'], [/Liquid/i, 'CRISIL Liquid Debt Index'],
  [/Bond|Credit|Debt/i, 'CRISIL Composite Bond Index'], [/./, 'NIFTY 500 TRI'],
];
const INVENTED_LAG: ReadonlyArray<[RegExp, { d1y?: number; d3y?: number; d5y?: number }]> = [
  [/^Axis Large Cap Fund/, { d1y: 2.1, d3y: 1.4 }],
  [/^Mirae Asset Large Cap/, { d1y: 1.2, d5y: 0.8 }],
  [/^HSBC Credit Risk/, { d3y: 0.9, d5y: 1.1 }],
];
function withInventedBenchmarks(facts: PortfolioFacts): PortfolioFacts {
  const funds = facts.funds.map((f) => {
    if (f.perf.kind !== 'value' || f.perf.v.bench !== null) return f;
    const row = f.perf.v;
    const bench = BENCH_BY_CATEGORY.find(([re]) => re.test(row.category ?? f.category ?? ''))![1];
    const lag = INVENTED_LAG.find(([re]) => re.test(f.label))?.[1] ?? {};
    const bm = (r: number | undefined, d: number | undefined): number | undefined => (r === undefined ? undefined : Math.round((r + (d ?? -0.6)) * 100) / 100);
    const { benchWhy: _w, ...rest } = row;
    return { ...f, perf: { ...f.perf, v: { ...rest, bench, bm1y: bm(row.r1y, lag.d1y), bm3y: bm(row.r3y, lag.d3y), bm5y: bm(row.r5y, lag.d5y) } } };
  });
  return { ...facts, funds };
}
