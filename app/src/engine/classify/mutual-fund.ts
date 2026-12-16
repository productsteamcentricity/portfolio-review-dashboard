// Is this holding a mutual fund? ONE reader for the fund-house book (engine/aggregate/amc.ts), fund quality and the
// Quants block (engine/returns/quants.ts), the weighted returns (engine/returns/performance.ts) and the tax class
// (engine/tax/classify.ts). W-165, KI-513: the owner's ruling of 16 Dec 2026 ("Mutual Fund or type of Mutual Fund or
// short hands of the same should be considered as Mutual Fund and SIP is a type of investment strategy") as the
// Moderator's D195 builds it. It reads a HOLDING (its product text, its name and its match), never a text alone, and
// gives the reason for its answer.
//
// The order (D195), each step from the existing tables (data/refdata/PRODUCT_CLASS_RULES.json through
// engine/match/product-class.ts, the share test of engine/classify/direct-equity.ts, and tables/product-words.json):
//   0. today's test (the live page's KI-099 product test: mutual fund, index fund, ETF, fund of funds) still counts, so
//      no holding that is a mutual fund today drops out ("Mutual Fund SIF", "Mutual Fund (GIFT City)" and "ETF Shares"
//      stay in the book as D128 (1) has them);
//   1. a blank product is not a mutual fund (unchanged: the base-file reader already writes "Mutual Funds" for it);
//   2. a product that names another kind is never one, whatever else it says: a rule of the shared table (GIFT City,
//      offshore, bonds, deposits, REITs and InvITs, unlisted shares, P2P), PMS, AIF or SIF, a share held directly, a
//      sovereign gold bond, a market-linked debenture or structured product, and the kinds of `mutualFund.otherKinds`
//      (hedge, venture capital, provident, pension, insurance);
//   3. the words of a mutual fund (`shorthands`: MF, MFs, M.F.), a type that is one by itself (ELSS, FMP, ETF, FoF,
//      index fund) or a SEBI type with "fund" or "scheme" ("Liquid Fund", "Dynamic Bond Fund");
//   4. a way of buying (SIP, STP, SWP), a bare "Fund" or "Scheme", a fund with no known type ("Infrastructure Fund") or a
//      type with no fund word ("Liquid"; W-167): the holding decides, by its match in the mutual fund data (exact or
//      pinned only: a proposed name match is a similarity guess, D195 (4); a matched fund counts whatever its name says,
//      pension or retirement included), else, for a way of buying only, by a fund word in its name that names no other kind;
//   5. anything else is not a mutual fund, with its reason.
// The matcher asks this reader too (engine/match/resolve-holdings.ts isShareHolding, W-167): a product that is a share
// only through "SIP" goes to the mutual fund data when this reader, given the holding's match there, says a fund.

import type { Holding } from '../../model/holding.ts';
import { holdingClass, parseProductClassRules, type ProductClassRule } from '../match/product-class.ts';
import { readDirectEquity } from './direct-equity.ts';
import words from './tables/product-words.json' with { type: 'json' };
import rawRules from '../../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };

/** The shared product-class rules (read only), parsed once. */
const SHARED_RULES: readonly ProductClassRule[] = parseProductClassRules(rawRules);

/** The live page's KI-099 / TX-19 product test (the AMC tab's `_isMFbook`), kept as step 0. */
export const MF_BOOK_PRODUCT = /mutual\s*funds?\b|index\s*funds?\b|\betfs?\b|fund\s*of\s*funds?|\bfofs?\b/;

export type MutualFundHow =
  | 'book-word' | 'blank' | 'other-kind' | 'shorthand' | 'type' | 'matched' | 'name-fund-word' | 'way-of-buying' | 'no-fund-word';

export type MutualFundReading = {
  isMf: boolean;
  how: MutualFundHow;
  reason: string;
  /** Step 3: the product text names a SEBI type (or ELSS, FMP...): the tax reads the product as the category when the
   * file gives none (D195 (5)). False for step 0, so a book recognised today is read as today. */
  productNamesType: boolean;
};

/** The holding fields the reader reads. */
export type MutualFundHolding = Pick<Holding, 'product' | 'instrumentName'> & { instrument?: Holding['instrument'] };

const MF = words.mutualFund;

/** Lower case; a dotted shorthand ("M.F.", "m.f") without its dots; "&" as "and". */
function norm(s: string): string {
  return s.toLowerCase().replace(/&/g, ' and ').replace(/(?<![a-z0-9])[a-z](?:\.[a-z])+\.?(?![a-z0-9])/g, (m) => m.replace(/\./g, ''));
}

/** Whole-word test of a word list (spaces and hyphens inside a word match any run of spaces or hyphens). */
function has(text: string, list: readonly string[]): boolean {
  const alt = list.map((w) => w.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '[\\s-]*')).join('|');
  return new RegExp(`(^|[^a-z0-9])(${alt})(?![a-z0-9])`).test(text);
}

/** Step 2: the other kind a text names, or null. `asName` reads an instrument name: PMS, AIF and SIF as whole words only. */
function otherKind(text: string, rules: readonly ProductClassRule[], asName = false): string | null {
  const t = norm(text);
  if (asName) {
    const m = /(^|[^a-z0-9])(pms|aif|sif)(?![a-z0-9])/.exec(t);
    if (m) return m[2] === 'aif' ? 'an AIF' : `a ${m[2]!.toUpperCase()}`;
  } else {
    const hc = holdingClass(text, rules, '');
    if (hc.kind === 'other') return `${hc.label} (the shared product table)`;
    if (hc.productClass !== 'MF') return hc.productClass === 'AIF' ? 'an AIF' : `a ${hc.productClass}`;
    if (readDirectEquity(text).directEquity) return 'a share held directly';
    /* "Stock SIP": the share test reads no share where a SIP word is present (N-4), so it is read again without the ways of
       buying; the bare word "Equity" that is left ("Equity SIP") is a fund type as well as a share, so the holding decides */
    const rest = withoutWaysOfBuying(t);
    if (rest !== t.trim() && !/^equit(y|ies)$/.test(rest) && readDirectEquity(rest).directEquity) return 'a share held directly';
  }
  if (has(t, words.sovereignGold.words)) return 'a sovereign gold bond';
  for (const u of words.unlabelledTypes) if (has(t, u.words)) return u.label.toLowerCase();
  for (const k of MF.otherKinds) if (has(t, k.words)) return k.label;
  return null;
}

/** Whether a text names a way of buying (SIP, STP, SWP) as a whole word. */
export function namesWayOfBuying(text: string): boolean {
  return has(norm(text), [...words.sipWords.words, ...MF.waysOfBuying]);
}

/** A text without its ways of buying (SIP, STP, SWP), normalised and trimmed. */
export function withoutWaysOfBuying(text: string): string {
  return norm(text).replace(new RegExp(`(^|[^a-z0-9])(${[...words.sipWords.words, ...MF.waysOfBuying].join('|')})(?![a-z0-9])`, 'g'), '$1 ').trim();
}

/** Whether a label holds a word no list explains ("venture" in "Venture Debt Fund", "monetisation" in "Gold Monetisation
 * Scheme"): its type word alone then does not make it a mutual fund. Longest words first, so "dynamic bond" goes whole. */
function hasUnknownWord(t: string): boolean {
  const known = [...MF.types, ...MF.typesAlone, ...MF.fundNouns, ...MF.shorthands, ...MF.labelWords, ...words.sipWords.words, ...MF.waysOfBuying]
    .sort((a, b) => b.length - a.length).map((w) => w.replace(/[\s-]+/g, '[\\s-]*')).join('|');
  return /[a-z]/.test(t.replace(/'s\b/g, '').replace(new RegExp(`(?<![a-z0-9])(${known})(?![a-z0-9])`, 'g'), ' '));
}

const MF_FUND_WORDS = [...words.fundWords.mutualFund, ...words.fundWords.etf];
const CONFIRMED = new Set(['exact', 'pinned']);

/** Step 4: the holding decides: its match, and for a way of buying else its name. `nameCounts` is false for a label that
 * leaves the kind of fund open ("Real Estate Fund", "Debt"): an unmatched AIF has "Fund" in its name too. */
function byHolding(h: MutualFundHolding, what: string, rules: readonly ProductClassRule[], nameCounts: boolean): MutualFundReading {
  const ref = h.instrument ?? null;
  if (ref && ref.vendorKey && CONFIRMED.has(ref.resolution.confidence)) {
    if (ref.productClass === 'MF') return { isMf: true, how: 'matched', reason: `${what}; the holding is matched in the mutual fund data`, productNamesType: false };
    return { isMf: false, how: 'way-of-buying', reason: `${what}; the holding is matched in the ${ref.productClass === 'EQUITY' ? 'share' : ref.productClass} data, not the mutual fund data`, productNamesType: false };
  }
  const name = String(h.instrumentName ?? '');
  const nameKind = otherKind(name, rules, true);
  if (nameKind !== null) return { isMf: false, how: 'way-of-buying', reason: `${what}; the instrument name names ${nameKind}`, productNamesType: false };
  if (nameCounts && has(norm(name), MF_FUND_WORDS)) return { isMf: true, how: 'name-fund-word', reason: `${what}; the instrument name says a fund`, productNamesType: false };
  return { isMf: false, how: 'way-of-buying', reason: `${what}; the holding is not matched in the mutual fund data${nameCounts ? ' and its name gives no fund word' : ''}`, productNamesType: false };
}

/** Whether a holding is a mutual fund, with the reason (the order in the header). `rules`: the shared product table. */
export function readMutualFund(h: MutualFundHolding, rules: readonly ProductClassRule[] = SHARED_RULES): MutualFundReading {
  const raw = String(h.product ?? '');
  const p = raw.toLowerCase();
  const q = `"${raw.trim()}"`;
  if (MF_BOOK_PRODUCT.test(p)) return { isMf: true, how: 'book-word', reason: `the product ${q} names a mutual fund, an index fund, an ETF or a fund of funds`, productNamesType: false };
  if (p.trim() === '') return { isMf: false, how: 'blank', reason: 'the product is blank', productNamesType: false };
  const kind = otherKind(raw, rules);
  if (kind !== null) return { isMf: false, how: 'other-kind', reason: `the product ${q} names another kind of holding: ${kind}`, productNamesType: false };
  const t = norm(raw);
  const typed = has(t, MF.typesAlone) || (has(t, MF.types) && has(t, MF.fundNouns) && !hasUnknownWord(t));
  if (has(t, MF.shorthands)) return { isMf: true, how: 'shorthand', reason: `the product ${q} is a shorthand of mutual fund`, productNamesType: typed || has(t, MF.types) };
  if (typed) return { isMf: true, how: 'type', reason: `the product ${q} names a type of mutual fund`, productNamesType: true };
  if (has(t, words.sipWords.words) || has(t, MF.waysOfBuying)) return byHolding(h, `the product ${q} is a way of buying, not a product`, rules, true);
  const bare = t.replace(/[^a-z0-9]+/g, ' ').trim();
  if (MF.fundNouns.includes(bare)) return byHolding(h, `the product ${q} names no kind of fund`, rules, false);
  /* W-167: "Infrastructure Fund" (a fund, no known type) and "Liquid" (a type, no fund word) are decided by the holding
     too, by the same match rule */
  if (has(t, MF.fundNouns)) return byHolding(h, `the product ${q} names a fund but no type of mutual fund`, rules, false);
  if (has(t, MF.types)) return byHolding(h, `the product ${q} names a type of mutual fund but no fund`, rules, false);
  return { isMf: false, how: 'no-fund-word', reason: `the product ${q} names no mutual fund`, productNamesType: false };
}

/** Whether a holding bought by a SIP, STP or SWP is matched, exact or pinned, in the share data: a share, whatever its label. */
export function isShareByWayOfBuying(h: MutualFundHolding): boolean {
  const ref = h.instrument ?? null;
  return namesWayOfBuying(String(h.product ?? '')) && ref !== null && ref.productClass === 'EQUITY' && !!ref.vendorKey && CONFIRMED.has(ref.resolution.confidence);
}

/** readMutualFund(h).isMf. */
export function isMutualFundHolding(h: MutualFundHolding): boolean {
  return readMutualFund(h).isMf;
}
