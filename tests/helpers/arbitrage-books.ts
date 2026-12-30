// CR-0076: books with arbitrage funds beside other funds, for whole reviews on the committed reference data (invented clients, amounts and
// dates; public scheme names). `handShares` works out what the other funds hold from the vendor blocks themselves, with none of the
// engine's code: value x weight, an equity scheme whole, a hybrid fund by its equity part.

import type { BookRow } from '../fixtures/make-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { refdataBlock } from './legacy-engine.ts';

const LAKH = 100_000;
let folio = 0;
const row = (name: string, lakh: number, cat: string, over: Partial<BookRow> = {}): BookRow => ({
  client: 'Sample Member One', name, cat, asset: 'Equity', folio: `SA-${++folio}`, amc: name.split(' ')[0]!, product: 'Mutual Funds', dist: 'Centricity',
  units: 1000 + folio, invested: Math.round(lakh * LAKH * 0.8), mv: Math.round(lakh * LAKH), xirr: 12.6, bmxirr: 12.1, days: 760, purchase: [2024, 5, 13], ...over,
});
const HYBRID = { asset: 'Hybrid', xirr: 9.9, bmxirr: 9.4 }, DEBT = { asset: 'Debt', xirr: 7.1, bmxirr: 6.9 }, TWO = { client: 'Sample Member Two' };

export const LARGE = 'SBI Large Cap Fund-Reg(G)', MID = 'HDFC Mid Cap Fund-Reg(G)', BANKS = 'HDFC Banking & Financial Services Fund-Reg(G)', BALANCED = 'HDFC Balanced Advantage Fund(G)';
export const BONDS = 'HSBC Corporate Bond Fund-Reg(G)', LIQUID = 'Axis Liquid Fund-Reg(G)', KOTAK = 'Kotak Arbitrage Fund(G)', AXIS = 'Axis Arbitrage Fund-Reg(G)';
const CATEGORY: Readonly<Record<string, [string, Partial<BookRow>]>> = {
  [LARGE]: ['Large Cap Fund', {}], [MID]: ['Mid Cap Fund', {}], [BANKS]: ['Sectoral / Thematic', {}], [BALANCED]: ['Balanced Advantage Fund', HYBRID],
  [BONDS]: ['Corporate Bond Fund', DEBT], [LIQUID]: ['Liquid Fund', DEBT], [KOTAK]: ['Arbitrage Fund', HYBRID], [AXIS]: ['Arbitrage Fund', HYBRID],
};
const fund = (name: string, lakh: number, over: Partial<BookRow> = {}): BookRow => row(name, lakh, CATEGORY[name]![0], { ...CATEGORY[name]![1], ...over });
const book = (title: string, rows: BookRow[]): DeckBook => ({ id: 'small', title, holdings: rows.length, members: new Set(rows.map((r) => r.client)).size, distributors: 1, book: rows });

/** 10 Crore, 2 of it in two arbitrage funds (Kotak's record lists no hedge, Axis's does). */
export const fifthInArbitrage = (): DeckBook => book('a fifth in arbitrage funds', [
  fund(LARGE, 250), fund(MID, 150, TWO), fund(BALANCED, 100), fund(BONDS, 200), fund(LIQUID, 100, TWO), fund(KOTAK, 120), fund(AXIS, 80, TWO),
]);
/** 90% in the two arbitrage funds, 5% in a large cap fund. */
export const mostInArbitrage = (): DeckBook => book('nine tenths in arbitrage funds', [fund(KOTAK, 500), fund(AXIS, 400), fund(LARGE, 50), fund(LIQUID, 50)]);
/** An arbitrage fund beside debt funds: no other shares. */
export const besideDebt = (): DeckBook => book('an arbitrage fund beside debt funds', [fund(BONDS, 200), fund(LIQUID, 100), fund(KOTAK, 120)]);
export const besideMidCaps = (): DeckBook => book('an arbitrage fund beside a mid cap fund', [fund(MID, 400), fund(KOTAK, 450), fund(BONDS, 150)]);
export const besideLargeCaps = (): DeckBook => book('an arbitrage fund beside a large cap fund', [fund(LARGE, 300), fund(KOTAK, 500), fund(BONDS, 200)]);
/** One sector and two companies above their limits in the shares held. */
export const besideBanks = (): DeckBook => book('an arbitrage fund beside a banking fund', [fund(BANKS, 300), fund(MID, 100, TWO), fund(KOTAK, 400), fund(BONDS, 200, TWO)]);
const isArbitrage = (r: BookRow): boolean => /Arbitrage/.test(r.name);
/** The same money without its arbitrage funds. */
export const without = (b: DeckBook): DeckBook => { const rows = b.book.filter((r) => !isArbitrage(r)); return { ...b, title: `${b.title}, without them`, holdings: rows.length, book: rows }; };

type Shares = { mcap: Record<string, number>; sector: Record<string, number>; stocks: Array<[string, number, string]> };
export type HandShares = { crore: number; caps: Map<string, number>; sectors: Map<string, number>; companies: Map<string, number> };
/** What the funds but the arbitrage funds hold in shares, percent of those shares, from the vendor's own rows; `value`: the Crore of a fund where it is not the book's (after a plan). */
export function handShares(rows: readonly BookRow[], value: (r: BookRow) => number = (r) => r.mv! / 1e7): HandShares {
  const equity = refdataBlock('EQUITY_ANALYTICS') as Record<string, Shares>, hybrid = refdataBlock('HYBRID_ANALYTICS') as Record<string, { eq: Shares & { weight: number } }>;
  const out: HandShares = { crore: 0, caps: new Map(), sectors: new Map(), companies: new Map() };
  const add = (m: Map<string, number>, k: string, cr: number): void => { m.set(k, (m.get(k) ?? 0) + cr); };
  for (const r of rows) {
    if (isArbitrage(r) || r.asset === 'Debt') continue;
    const s = equity[r.name] ?? hybrid[r.name]!.eq, part = equity[r.name] ? 1 : hybrid[r.name]!.eq.weight / 100, cr = value(r) * part;
    out.crore += cr;
    for (const [k, pct] of Object.entries(s.mcap)) add(out.caps, k, (pct / 100) * cr);
    for (const [k, pct] of Object.entries(s.sector)) add(out.sectors, k, (pct / 100) * cr);
    /* a company's weight is of the whole fund, also in a hybrid fund */
    for (const [k, pct] of s.stocks) add(out.companies, k, (pct / 100) * value(r));
  }
  for (const m of [out.caps, out.sectors, out.companies]) for (const [k, cr] of m) m.set(k, (cr / out.crore) * 100);
  return out;
}
export const two = (x: number): string => `${x.toFixed(2)}%`;
/** The largest of a map, but the source's lines that are no name. */
export const largest = (m: ReadonlyMap<string, number>): Array<[string, number]> => [...m].filter(([k]) => !/^(?:others?|cash|treps|net\b)/i.test(k)).sort((a, b) => b[1] - a[1]);
