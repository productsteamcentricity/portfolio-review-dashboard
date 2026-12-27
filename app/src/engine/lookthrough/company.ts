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
// the reference data of October 2026 (tests/unit/lookthrough/rules.test.ts).

import { cashLine } from '../classify/line-words.ts';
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
 * overlap, 07_engine.js UQ_CASH), and the source's own "Others". A company with such a word in its name is a company (CR-0040). */
const CASH_WORDS = /treps|tri.?party\s*repo|cblo|ccil|net\s*(?:receivable|current)|reverse\s*repo|liquid\s*bees|overnight/i;
export function namesNoCompany(label: string): boolean {
  const s = label.trim();
  return s === '' || cashLine(s, CASH_WORDS) || /^others?$/i.test(s) || companyKey(s) === '';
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

/** CR-0040 (item 6): how the sources mark a company's partly paid shares: the words "partly paid", with "rights issue" before
 * them or not, to the end of the name, or the exchange symbol in brackets that ends in PP ("(TATASTEELPP)"). */
const PARTLY_PAID_WORDS = /[\s\-\u2013\u2014(.]*(?:\brights\s+issue\s+)?\bpartly[\s-]*paid.*$/i;
const PARTLY_PAID_SYMBOL = /[\s\-\u2013\u2014]*\([A-Z0-9&]{3,}PP\)[\s.]*$/;

/** The company's own name on a line of its partly paid shares; null for any other line. A company's ordinary and partly paid
 * shares are one stock. */
export function partlyPaidOf(label: string): string | null {
  const s = label.trim();
  const m = PARTLY_PAID_WORDS.exec(s) ?? PARTLY_PAID_SYMBOL.exec(s);
  if (!m) return null;
  const company = s.slice(0, m.index).trim();
  if (companyKey(company) === '') return null;
  return /\b(?:ltd|co|corp|inc)$/i.test(company) ? `${company}.` : company;
}

/** One fund's company lines with the partly paid lines of a company joined to its ordinary line, in place. */
export function joinPartlyPaid<T extends { key: string; pct: number }>(lines: T[], partly: readonly T[]): T[] {
  for (const p of partly) {
    const own = lines.find((x) => x !== p && x.key === p.key);
    if (!own) continue;
    own.pct += p.pct;
    lines.splice(lines.indexOf(p), 1);
  }
  return lines;
}

/** The identity of a company line of a fund. */
export function companyIdentity(line: string, stocks: StockIndex): CompanyIdentity {
  const label = partlyPaidOf(line) ?? line;
  const k = companyKey(label);
  if (isOverseasName(label)) return { key: `name:${k} (overseas)`, label };
  const s = stocks.get(k);
  return s ? { key: `isin:${s.isin}`, label: s.name } : { key: `name:${k}`, label };
}
