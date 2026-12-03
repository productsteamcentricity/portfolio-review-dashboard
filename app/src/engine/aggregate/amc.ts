// Fund-house concentration of one scope (parity row E-23; contract I-33 AmcConcentration; KI-004, KI-061; the owner's
// decisions OD-1, OD-32, OD-33 and OD-34). Pure.
//
// The base of every share here is the scope's MUTUAL-FUND BOOK, never the scope's total value (OD-1; KI-004: the live page's
// AI Analyst measured the same cap on the total, and the two do not mix). The book is the included holdings whose product is
// a mutual fund, an index fund, an ETF or a fund of funds (isMfBookProduct, the test the live page shares with the tax); a
// PMS, AIF, SIF or share of the same group is outside the book and outside the cap (OD-33), and `outsideBook` gives its value,
// so book plus outside is the scope's total. A holding with no house given counts in the book and in no house (OD-34).
//
// A house is one line whatever its spellings (amcKey), and has one name in every scope of a review: amcHouseNames() reads the
// whole family.
//
// A negative market value can move the cap test either way (an owner question; the equity look-through leaves such a holding
// out, KI-348). The arithmetic kept here, the Moderator's default, pending the owner, is the live page's and the allocation's (engine/aggregate/allocation.ts): it
// makes the book smaller, so the other houses' shares are larger, and it nets inside its own house. Shares still sum to 100.

import type { Holding } from '../../model/holding.ts';
import type { AmcConcentration, AmcLine } from '../../model/lookthrough.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { AMC_DISPLAY, amcDisplay, amcFormer, amcKey } from '../match/amc.ts';
import { isMfBookProduct } from '../tax/classify.ts';
import { sourcesOf } from './totals.ts';

/** The owner's cap for one fund house, % of the mutual-fund book (OD-1): the value the callers pass, never read below. */
export const AMC_CAP_PCT = 20;

/** A house at the cap exactly is within it, also when the division leaves a last digit over it. */
const ROUNDING = 1e-9;

const cmvOf = (h: Holding): number => (h.cmv.kind === 'value' ? h.cmv.v : 0);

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
 * The fund houses of a scope: `holdings` are its included holdings in review order, `capPct` the cap as a percent number and
 * `names` the house names of the whole review.
 */
export function computeAmc(holdings: readonly Holding[], capPct: number, names: ReadonlyMap<string, string>): AmcConcentration {
  if (!(capPct > 0 && capPct <= 100)) throw new RangeError('the fund-house cap is a percent number above 0, up to 100');
  const inBook = holdings.filter((h) => isMfBookProduct(h.product));
  const outside = holdings.filter((h) => !isMfBookProduct(h.product));
  const sum = (hs: readonly Holding[]): number => hs.reduce((s, h) => s + cmvOf(h), 0);
  const prov = (method: string, hs: readonly Holding[] = inBook): Provenance => ({ sources: sourcesOf(hs), method: `engine: ${method}` });
  const total = sum(inBook);
  const bookProv = prov('market value of the mutual-fund book: mutual funds, index funds, ETFs and funds of funds');
  const pctProv = prov('market value over the market value of the scope\'s mutual-fund book, not of its total value');
  const pct = (cr: number): Value<number> => (total > 0 ? present((cr / total) * 100, 'pct', pctProv)
    : missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope has no positive market value', pctProv));
  const above = (cr: number): boolean => total > 0 && (cr / total) * 100 > capPct + ROUNDING;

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
    cr: present(cr, 'cr', prov('sum of the market values of the house\'s mutual funds', hs)), pct: pct(cr), breach: above(cr),
  }));
  /* The house that could reach the highest share if every holding without a house were its own: the largest named one, or a
     house the scope does not name. Only positive values could add to it. */
  const largest = Math.max(0, ...[...groups.values()].map(sum));
  const couldAdd = none.reduce((s, h) => s + Math.max(0, cmvOf(h)), 0);
  return {
    book: inBook.length > 0 ? present(total, 'cr', bookProv) : missing(STATUS.NOT_APPLICABLE, 'the scope holds no mutual fund', bookProv),
    bookHoldings: inBook.length,
    capPct,
    houses,
    notGiven: none.length === 0 ? null : {
      holdingIds: none.map((h) => h.id),
      cr: present(sum(none), 'cr', prov('sum of the market values of the mutual funds with no fund house given', none)),
      pct: pct(sum(none)),
      capSafe: total > 0 && !above(largest + couldAdd),
    },
    breaches: houses.filter((x) => x.breach).map((x) => x.key),
    outsideBook: {
      holdings: outside.length,
      cmv: present(sum(outside), 'cr', prov('sum of the market values of the scope\'s holdings outside the mutual-fund book', outside)),
    },
  };
}
