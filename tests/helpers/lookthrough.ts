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
    HYBRID_ROWS: JSON.parse(fs.readFileSync(path.join(REPO, 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json'), 'utf8')) as Record<string, unknown>,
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

/**
 * Two-row books beside the sweep, each meeting one difference of the look-through from the legacy page. Each is a book of
 * its own because a negative holding or an overseas share in the sweep would move every line of it, and only an entry
 * without labels could then classify those differences. Scheme names of the public reference data, picked by rule.
 */
export function edgeBooks(): Array<{ id: string; description: string; book: BookRow[] }> {
  const s = committedLookthroughSources();
  const EQ = (s.EQUITY_ANALYTICS ?? {}) as Record<string, { pcls?: string; sector: Record<string, number>; stocks: Array<[string, number, string]> }>;
  const DB = s.DEBT_ANALYTICS ?? {};
  const MF = s.MF_PERF ?? {};
  const INFO = (s.STOCK_INFO ?? {}) as Record<string, [string, string]>;
  const RET = (s.STOCK_RET ?? {}) as Record<string, { n: string }>;
  const first = <T>(xs: readonly T[], what: string): T => { if (xs.length === 0) throw new Error(`edgeBooks: no ${what} in the reference data`); return xs[0]!; };
  const keys = (b: object): string[] => Object.keys(b).sort();
  /* a large-cap mutual fund that holds "HDFC Bank Ltd." */
  const fund = first(keys(EQ).filter((k) => EQ[k]!.pcls === undefined && Object.hasOwn(MF, k) && /Large Cap Fund-Reg\(G\)/.test(k)
    && EQ[k]!.stocks.some((x) => x[0] === 'HDFC Bank Ltd.')), 'large-cap fund holding HDFC Bank Ltd.');
  /* a PMS record with a sector label written with two spaces, the one where that label ranks highest */
  const rankOf = (k: string): number => Object.entries(EQ[k]!.sector).sort((a, b) => b[1] - a[1]).findIndex(([l]) => /\s\s/.test(l));
  const pms = first(keys(EQ).filter((k) => EQ[k]!.pcls === 'PMS' && rankOf(k) >= 0).sort((a, b) => rankOf(a) - rankOf(b) || (a < b ? -1 : 1)), 'PMS sector with two spaces');
  const spaced = Object.keys(EQ[pms]!.sector).find((l) => /\s\s/.test(l))!;
  const single = spaced.replace(/\s+/g, ' ');
  /* a listed share whose sector is that label with single spaces */
  const share = first(keys(INFO).filter((k) => INFO[k]![1] === single && Object.hasOwn(RET, k)), `share of the sector ${single}`);
  const debtMf = first(keys(DB).filter((k) => Object.hasOwn(MF, k) && /Corporate Bond Fund-Reg\(G\)/.test(k)), 'corporate bond fund');
  /* KI-344 (LT-01): the IDCW option of an ETF that has a record of its own beside the Growth record of the same name, which
     the legacy takes instead; held in its own book so that the entry does not depend on the sweep's sample of the month */
  const etfIdcw = first(['Mirae Asset Nifty 1D Rate Liquid ETF(IDCW)'].filter((k) => Object.hasOwn(DB, k) && Object.hasOwn(MF, k)
    && Object.hasOwn(DB, k.replace('(IDCW)', '(G)'))), 'ETF IDCW option with a Growth record beside it');
  let folio = 0;
  const row = (name: string, asset: string, cr: number, product = 'Mutual Funds'): BookRow => bookRow({ name, asset, product, mv: cr * 1e7, folio: `EDGE-${++folio}` });
  const share1 = (): BookRow => row('HDFC Bank Ltd.', 'Equity', 1, 'Direct Equity');
  return [
    { id: 'edge-ki041', description: 'KI-041: a share written "HDFC Bank" beside a fund that lists "HDFC Bank Ltd."', book: [row('HDFC Bank', 'Equity', 1, 'Direct Equity'), row(fund, 'Equity', 1)] },
    { id: 'edge-sector-spaces', description: 'a sector label written with two spaces beside the same label with one', book: [row(pms, 'Equity', 1, 'PMS'), row(RET[share]!.n, 'Equity', 1, 'Direct Equity')] },
    { id: 'edge-blank-asset', description: 'OD-7: a debt scheme with a blank asset class', book: [row(debtMf, '', 1), row(fund, 'Equity', 1)] },
    { id: 'edge-zero-value', description: 'a holding of zero value', book: [share1(), row(fund, 'Equity', 0)] },
    { id: 'edge-negative-value', description: 'a holding of negative value', book: [share1(), row(fund, 'Equity', -0.6)] },
    { id: 'edge-overseas', description: 'an overseas share whose name reads like an Indian listed company', book: [row('Cummins Inc', 'Equity', 1, 'Direct Equity'), row(fund, 'Equity', 1)] },
    { id: 'edge-gold-unknown', description: 'a gold bond the matcher does not know, asset class Debt', book: [row('Sovereign Gold Bond 2.50% 2031', 'Debt', 1), row(debtMf, 'Debt', 1)] },
    { id: 'edge-etf-idcw', description: 'KI-344: the IDCW option of an ETF with a record of its own beside its Growth record', book: [row(etfIdcw, 'Debt', 1), row(debtMf, 'Debt', 1)] },
  ];
}
