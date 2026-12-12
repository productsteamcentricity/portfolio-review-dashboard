// Fund-house concentration of one scope (parity row E-23; contract I-33 AmcConcentration; KI-004, KI-061; the owner's
// decisions OD-1, OD-32, OD-33 and OD-34). Pure.
//
// The base of every share here is the scope's MUTUAL-FUND BOOK, never the scope's total value (OD-1; KI-004: the live page's
// AI Analyst measured the same cap on the total, and the two do not mix). The book is the included holdings whose product is
// a mutual fund, an index fund, an ETF or a fund of funds (isMfBookProduct, the test the live page shares with the tax); a
// PMS, AIF, SIF or share of the same group is outside the book and outside the cap (OD-33), and `outsideBook` gives its value,
// so book, outside and the excluded rows below are the scope's total. A holding with no house given counts in the book and in
// no house (OD-34).
//
// The cap test is the family's only (OD-1; the owner's ruling of 3 Dec 2026, "Family only"): the caller passes no cap for a
// client's or an advisor's own book, which then has the shares and no breach, no cap test and no `capSafe` (null, never false).
//
// A house is one line whatever its spellings (amcKey), and has one name in every scope of a review: amcHouseNames() reads the
// whole family.
//
// A mutual-fund row of negative value is left out of the book and of every share and listed in `excluded` with its reason (the
// owner's ruling of 3 Dec 2026, "Leave out, list it"), as the look-through of the same scope leaves it out (KI-348). Every
// share then lies between 0 and 100. This differs from the live page, which nets such a row into the book and its house
// (parity ledger). A row of value 0 stays in its house and adds nothing.

import type { Holding } from '../../model/holding.ts';
import type { AmcConcentration, AmcLine, LookthroughExclusion } from '../../model/lookthrough.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { AMC_DISPLAY, amcDisplay, amcFormer, amcKey } from '../match/amc.ts';
import { isMfBookProduct } from '../tax/classify.ts';
import { sourcesOf } from './totals.ts';
import { exclusionReason } from '../lookthrough/provider.ts';

/** The owner's cap for one fund house, % of the mutual-fund book (OD-1): the value the callers pass, never read below. */
export const AMC_CAP_PCT = 20;

/** A house at the cap exactly is within it, also when the division leaves a last digit over it. */
const ROUNDING = 1e-9;

const cmvOf = (h: Holding): number => (h.cmv.kind === 'value' ? h.cmv.v : 0);

/**
 * A holding of the scope's mutual-fund book: its product passes the book's product test (isMfBookProduct, KI-099) and its
 * value is not negative (a negative row is left out, as above). ONE test for every reader of "the mutual fund book": this
 * page's shares, and the returns reader's funds (Portfolio Quants, E-132) and weighted returns (E-147) (W-108b; the
 * Moderator's decision D128 (1) under the owner's delegation of 10 Dec 2026, he can overturn it). A holding with no value
 * given is a holding of the book (the reader then treats its value as it does).
 */
export function inMfBook(h: Holding): boolean {
  return isMfBookProduct(h.product) && !(cmvOf(h) < 0);
}

/**
 * The name of each house, by key (the live page's rule, KI-061 and OD-32): a house under one label keeps that label; a house
 * under several, or with a former name among them, takes the name the engine knows it by (AMC_DISPLAY), else the label with
 * the most market value, equal ones by the alphabet. `holdings` are the family's, so that no scope names a house differently.
 */
export function amcHouseNames(holdings: readonly Holding[]): Map<string, string> {
  const labels = new Map<string, Map<string, number>>();
  const former = new Set<string>();
  for (const h of holdings) {
    const key = amcKey(h.amcLabel);
    if (h.inclusion.status !== 'included' || key === '' || !isMfBookProduct(h.product)) continue;
    const g = labels.get(key) ?? new Map<string, number>();
    const label = amcDisplay(h.amcLabel);
    g.set(label, (g.get(label) ?? 0) + cmvOf(h));
    labels.set(key, g);
    if (amcFormer(h.amcLabel)) former.add(key);
  }
  return new Map([...labels].map(([key, g]) => {
    const byValue = [...g].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return [key, g.size > 1 || former.has(key) ? AMC_DISPLAY.get(key) ?? byValue[0]![0] : byValue[0]![0]];
  }));
}

/**
 * The fund houses of a scope: `holdings` are its included holdings in review order, `capPct` the cap as a percent number, or
 * null for a scope without a cap test (a client's or an advisor's own book), and `names` the house names of the whole review.
 */
export function computeAmc(holdings: readonly Holding[], capPct: number | null, names: ReadonlyMap<string, string>): AmcConcentration {
  if (capPct !== null && !(capPct > 0 && capPct <= 100)) throw new RangeError('the fund-house cap is a percent number above 0, up to 100');
  const negative = holdings.filter((h) => isMfBookProduct(h.product) && cmvOf(h) < 0);
  const inBook = holdings.filter(inMfBook);
  const outside = holdings.filter((h) => !isMfBookProduct(h.product));
  const sum = (hs: readonly Holding[]): number => hs.reduce((s, h) => s + cmvOf(h), 0);
  const prov = (method: string, hs: readonly Holding[] = inBook): Provenance => ({ sources: sourcesOf(hs), method: `engine: ${method}` });
  const total = sum(inBook);
  const bookProv = prov('market value of the mutual-fund book: mutual funds, index funds, ETFs and funds of funds');
  const pctProv = prov('market value over the market value of the scope\'s mutual-fund book, not of its total value');
  const pct = (cr: number): Value<number> => (total > 0 ? present((cr / total) * 100, 'pct', pctProv)
    : missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope has no positive market value', pctProv));
  const above = (cr: number): boolean => capPct !== null && total > 0 && (cr / total) * 100 > capPct + ROUNDING;
  const tested = <T>(x: T): T | null => (capPct === null ? null : x);

  const groups = new Map<string, Holding[]>();
  const none: Holding[] = [];
  for (const h of inBook) {
    const key = amcKey(h.amcLabel);
    if (key === '') { none.push(h); continue; }
    const g = groups.get(key);
    if (g) g.push(h); else groups.set(key, [h]);
  }
  const houses: AmcLine[] = [...groups].map(([key, hs]) => ({ key, hs, cr: sum(hs) })).sort((a, b) => b.cr - a.cr).map(({ key, hs, cr }) => ({
    key, name: names.get(key) ?? amcDisplay(hs[0]!.amcLabel), holdingIds: hs.map((h) => h.id),
    cr: present(cr, 'cr', prov('sum of the market values of the house\'s mutual funds', hs)), pct: pct(cr), breach: tested(above(cr)),
  }));
  /* The house that could reach the highest share if every holding without a house were its own: the largest named one, or a
     house the scope does not name. No row of the book is negative. */
  const largest = Math.max(0, ...[...groups.values()].map(sum));
  const couldAdd = sum(none);
  /* the share total of the lines, from the unrounded shares (W-23: a total row is never summed in the view) */
  let shareSum = 0;
  for (const x of houses) if (x.pct.kind === 'value') shareSum += x.pct.v;
  if (none.length > 0 && total > 0) shareSum += (sum(none) / total) * 100;
  const excluded: LookthroughExclusion[] = negative.map((h) => ({
    holdingId: h.id, code: 'value-not-positive', reason: exclusionReason('value-not-positive', 'equity', null), cmv: h.cmv,
  }));
  return {
    book: inBook.length > 0 ? present(total, 'cr', bookProv) : missing(STATUS.NOT_APPLICABLE, negative.length > 0
      ? 'the scope holds no mutual fund of zero or positive value; its rows of negative value are listed as excluded' : 'the scope holds no mutual fund', bookProv),
    bookHoldings: inBook.length,
    capPct,
    houses,
    notGiven: none.length === 0 ? null : {
      holdingIds: none.map((h) => h.id),
      cr: present(sum(none), 'cr', prov('sum of the market values of the mutual funds with no fund house given', none)),
      pct: pct(sum(none)),
      capSafe: tested(total > 0 && !above(largest + couldAdd)),
    },
    pctTotal: total > 0 ? present(shareSum, 'pct', prov('sum of the unrounded shares of the houses and of the funds with no house given'))
      : missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope has no positive market value', pctProv),
    breaches: tested(houses.filter((x) => x.breach === true).map((x) => x.key)),
    excluded,
    outsideBook: {
      holdings: outside.length,
      cmv: present(sum(outside), 'cr', prov('sum of the market values of the scope\'s holdings outside the mutual-fund book', outside)),
    },
    top2: topHouses(houses, groups, total, sum, prov),
  };
}

/**
 * W-38 (rule bank §2 `amc.top2Pct`; CON-02 line 383-384, "top two ... of the mutual fund book"): the two largest houses
 * together over the mutual-fund book, from their unrounded market values. The funds with no house given are in the book and
 * in no house (OD-34): in the base, never one of the two. One house gives n = 1 and its own share.
 */
function topHouses(houses: readonly AmcLine[], groups: ReadonlyMap<string, Holding[]>, total: number,
  sum: (hs: readonly Holding[]) => number, prov: (method: string, hs?: readonly Holding[]) => Provenance): AmcConcentration['top2'] {
  const two = houses.slice(0, 2);
  const hs = two.flatMap((h) => groups.get(h.key) ?? []);
  const p = prov(`the ${two.length === 1 ? 'one fund house the scope has' : 'two largest fund houses together'}: market value over the `
    + 'market value of the scope\'s mutual-fund book (the funds with no house given in the book and in no house), not of its total value', hs);
  if (!(total > 0)) return { n: 0, keys: [], pct: missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope has no positive market value', p) };
  if (two.length === 0) return { n: 0, keys: [], pct: missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope names no fund house', p) };
  return { n: two.length, keys: two.map((h) => h.key), pct: present((sum(hs) / total) * 100, 'pct', p) };
}
