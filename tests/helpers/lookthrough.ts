// The look-through on the committed reference data, for the Node tests: the context as the page would build it, and a
// synthetic book whose holdings are real scheme names of the embedded (public) reference data, so every branch of the
// look-through is met: no client data.

import fs from 'node:fs';
import path from 'node:path';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { SheetJS } from './sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, type LookthroughContext, type LookthroughSources } from '../../app/src/engine/lookthrough/provider.ts';
import { parseRatingMap, type RatingMap } from '../../app/src/engine/lookthrough/ratings.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { present } from '../../app/src/engine/value.ts';
import { committedMatchContext } from './match-blocks.ts';
import { refdataBlock } from './legacy-engine.ts';
import { REPO } from './sheetjs.ts';

export function committedRatingMapRaw(): unknown {
  return JSON.parse(fs.readFileSync(path.join(REPO, 'data/owner/rating-map.json'), 'utf8')) as unknown;
}
export function committedRatingMap(): RatingMap {
  return parseRatingMap(committedRatingMapRaw());
}

export function committedLookthroughSources(): LookthroughSources {
  return {
    EQUITY_ANALYTICS: refdataBlock('EQUITY_ANALYTICS'), HYBRID_ANALYTICS: refdataBlock('HYBRID_ANALYTICS'),
    DEBT_ANALYTICS: refdataBlock('DEBT_ANALYTICS'), STOCK_INFO: refdataBlock('STOCK_INFO'), STOCK_RET: refdataBlock('STOCK_RET'),
    MF_PERF: refdataBlock('MF_PERF'),
    asOn: { EQUITY_ANALYTICS: present(ymdToDay(2026, 10, 31)!, 'date', { sources: ['VINTAGE'], method: 'test' }) },
  };
}

let ctx: LookthroughContext | undefined;
export function committedLookthroughContext(): LookthroughContext {
  return (ctx ??= buildLookthroughContext(committedLookthroughSources(), committedMatchContext()));
}

/** Holdings of a base file, read and resolved as the page does. */
export function holdingsOf(bytes: Uint8Array, xlsx: SheetJS, answers?: Parameters<typeof loadBaseFile>[3]['answers']): Holding[] {
  const loaded = loadBaseFile(bytes, 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z', ...(answers ? { answers } : {}) });
  if (!isLoaded(loaded)) throw new Error('the synthetic book did not load');
  return resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
}

/** One holding of a synthetic book; money in rupees. */
export function bookRow(p: Partial<BookRow> & Pick<BookRow, 'name' | 'asset' | 'mv'>): BookRow {
  return {
    client: 'Sample Client A', cat: '', folio: '', amc: '', product: 'Mutual Funds', dist: 'Centricity', units: 1000,
    invested: Math.round(p.mv * 0.8), xirr: 10, bmxirr: 9, days: 400, purchase: [2025, 1, 15], ...p,
  };
}

export function bookHoldings(xlsx: SheetJS, book: readonly BookRow[]): Holding[] {
  return holdingsOf(bookBytes(xlsx, book), xlsx);
}

export const COMMODITY_WORD = /\b(gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)\b/i;

/** Schemes of every analytics block, shares and other products, across three clients and two distributors. */
export function sweepBook(): BookRow[] {
  const s = committedLookthroughSources();
  const out: BookRow[] = [];
  let i = 0;
  const push = (name: string, asset: string, product: string, cat: string): void => {
    i++;
    out.push(bookRow({
      name, asset, product, cat, mv: 100000 + i * 1237, folio: `SWEEP-${i}`, client: `Sample Client ${'ABC'[i % 3]}`,
      dist: i % 2 ? 'Centricity' : 'Other Distributor',
    }));
  };
  const keys = (b: Readonly<Record<string, unknown>> | null): string[] => Object.keys(b ?? {}).sort();
  const pcls = (k: string): unknown => (s.EQUITY_ANALYTICS?.[k] as { pcls?: unknown }).pcls;
  const eq = keys(s.EQUITY_ANALYTICS);
  eq.filter((k) => pcls(k) === undefined).filter((_, n) => n % 9 === 0).forEach((k) => push(k, 'Equity', 'Mutual Funds', ''));
  eq.filter((k) => pcls(k) === 'PMS').forEach((k) => push(k, 'Equity', 'PMS', ''));
  eq.filter((k) => pcls(k) === 'AIF').forEach((k) => push(k, 'Equity', 'AIF', ''));
  keys(s.HYBRID_ANALYTICS).filter((_, n) => n % 4 === 0).forEach((k) => push(k, 'Hybrid', 'Mutual Funds', /arbitrage/i.test(k) ? 'Arbitrage Fund' : ''));
  keys(s.DEBT_ANALYTICS).filter((_, n) => n % 8 === 0).forEach((k) => push(k, 'Debt', 'Mutual Funds', ''));
  /* schemes with a commodity word in their name that are not commodity funds (the live page drops them) */
  eq.filter((k) => pcls(k) === undefined && COMMODITY_WORD.test(k)).forEach((k) => push(k, 'Equity', 'Mutual Funds', ''));
  const stocks = keys(s.STOCK_RET);
  ['hdfc bank', 'icici bank', 'reliance industries', 'infosys', 'cummins', 'pfizer'].filter((k) => stocks.includes(k))
    .forEach((k) => push(String((s.STOCK_RET?.[k] as { n: string }).n), 'Equity', 'Direct Equity', ''));
  return out;
}
