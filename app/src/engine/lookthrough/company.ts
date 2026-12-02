// The identity of a company in the equity look-through and the overlap (parity rows E-34, E-35, E-40; KI-041). Pure.
//
// The live page added up the top holdings by the name as written, so one company under two spellings had two lines, while
// its count of unique stocks used the normalised name. Here both, and the overlap, use one key:
//   1. "isin:<ISIN>" when the stock reference (STOCK_RET) has the company under its normalised name (companyKey, the live
//      page's normCo, the same key the stock returns use);
//   2. else "name:<normalised name>".
// The normalised name drops "Ltd", "India", "Inc", "Corp" and "Co", so an overseas company reads like its Indian listed
// namesake ("Cummins Inc" and "Cummins India Ltd."; "Pfizer INC" and "Pfizer Ltd."). Those are different companies: a name
// with an overseas form and no Indian one never takes the listed company's ISIN and keeps a key of its own. Five names in
// the reference data of October 2026 (tests/unit/lookthrough/company.test.ts).

import { companyKey } from '../match/resolve-holdings.ts';

type Block = Readonly<Record<string, unknown>>;

/** The company's key and the name to show. */
export type CompanyIdentity = { key: string; label: string };

const wordsOf = (s: string): string[] => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w !== '');
const OVERSEAS = new Set(['inc', 'co', 'corp', 'plc']);
const INDIAN = new Set(['ltd', 'limited', 'india']);

/** True for a name with an overseas company form and no Indian one. */
export function isOverseasName(label: string): boolean {
  const w = wordsOf(label);
  return w.some((x) => OVERSEAS.has(x)) && !w.some((x) => INDIAN.has(x));
}

/** Lines of an equity list that name no company: cash and repo (the live page's test for its unique count and the
 * overlap, 07_engine.js UQ_CASH), and the source's own "Others". */
const CASH_LINE = /treps|tri.?party\s*repo|cblo|ccil|net\s*(?:receivable|current)|reverse\s*repo|liquid\s*bees|overnight|^cash\b|\brepo\b/i;
export function namesNoCompany(label: string): boolean {
  const s = label.trim();
  return s === '' || CASH_LINE.test(s) || /^others?$/i.test(s) || companyKey(s) === '';
}

/** STOCK_RET as an index: normalised name to ISIN and official name. */
export type StockIndex = ReadonlyMap<string, { isin: string; name: string }>;

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

export function buildStockIndex(stockRet: Block | null): StockIndex {
  const out = new Map<string, { isin: string; name: string }>();
  for (const [key, v] of Object.entries(stockRet ?? {})) {
    const r = v as { isin?: unknown; n?: unknown } | null;
    const isin = typeof r?.isin === 'string' ? r.isin.trim().toUpperCase() : '';
    if (ISIN_RE.test(isin)) out.set(key, { isin, name: typeof r?.n === 'string' && r.n !== '' ? r.n : key });
  }
  return out;
}

/** The identity of a company line of a fund. */
export function companyIdentity(label: string, stocks: StockIndex): CompanyIdentity {
  const k = companyKey(label);
  if (isOverseasName(label)) return { key: `name:${k} (overseas)`, label };
  const s = stocks.get(k);
  return s ? { key: `isin:${s.isin}`, label: s.name } : { key: `name:${k}`, label };
}
