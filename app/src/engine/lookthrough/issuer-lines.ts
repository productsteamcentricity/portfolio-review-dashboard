// The lines of a debt look-through's issuer list that are no issuer, and the issuer of a bond held directly (CR-0040, items 4
// and 5). Pure. The current page has the same two rules (07_engine.js notAnIssuer and bondIssuer, tools/patches/2026-12-27-w264-*);
// tests/parity/debt-issuers.parity.test.ts reads every issuer name of data/refdata through both.
//
// The vendor gives a scheme's issuers and its rating labels in two lists, with nothing that joins them. The house rating map
// (data/owner/rating-map.json) places the LABELS. A line of the issuer list that is one of those labels in other words is read as
// that label: cash and repo, gold and silver, a derivative, the units of a fund. The map files none of them as
// paper of an issuer a limit covers, so none stands among the issuers or is read against the single-issuer limit. The value stays
// in the base, on a line beside the issuers.
//
// A word inside a company's name decides nothing (V-234 F1): "gold", "commodity" or "overnight" counts only in the name of the metal or
// the placement itself, or of a fund (engine/classify/line-words.ts).
//
// What a name alone cannot settle stays an issuer: a REIT or an InvIT (its units and its bonds have one name), the corporate debt
// market development fund, and government debt, Treasury Bills among it (an issuer, read against the single-issuer limit like any other: the owner's rulings of 27 Dec 2026).

import { endsAsCompany, metalOf } from '../classify/line-words.ts';
import { companyKey } from '../match/resolve-holdings.ts';
import { nameWords } from '../returns/own-index.ts';
import { parseIssuer } from '../../ingest/vendor/analytics.ts';
import { namesNoCompany } from './company.ts';

/** W-222 (D263): money-market placements that are not an issuer's paper, as the debt look-through writes them, word for
 * word ("&" as "and"). The look-through carries no instrument or asset class per line, so this short pinned list of
 * money-market TERMS (never a fund house's or a company's own name) adds what the cash and repo rule does not see: call
 * money, and the clearing corporation's line (CCIL, the counterparty of tri-party repo). Measured both ways over every debt
 * look-through name of data/refdata (tests/unit/insights/stage2-r7-fixes.test.ts). */
export const MONEY_MARKET_TERMS: readonly string[] = Object.freeze(['treps', 'tri party repo', 'cblo', 'ccil', 'clearing corporation of india', 'call money',
  'reverse repo', 'repo instruments', 'net receivables', 'net payables', 'net current asset', 'net current assets', 'cash and cash equivalent', 'cash and cash equivalents']);
const MM_RUNS = MONEY_MARKET_TERMS.map((t) => nameWords(t));
const hasRun = (hay: readonly string[], run: readonly string[]): boolean => {
  for (let i = 0; i + run.length <= hay.length; i++) if (run.every((w, j) => hay[i + j] === w)) return true;
  return false;
};
export const isMoneyMarketLine = (label: string): boolean => { const w = nameWords(label); return MM_RUNS.some((r) => hasRun(w, r)); };

/** Treasury Bills, by the words parseIssuer reads them by. */
const TREASURY_BILL = /treasury\s*bill|\bT-?bills?\b/i;
/** The source's own spelling is "Other Derivaties". */
const DERIVATIVE = /\bderivat/i;
/** A fund's own mark in its scheme name: the option in brackets, or an exchange traded fund. */
const FUND_UNITS = /\((?:g|idcw|growth)\)|\betfs?\b|\bbees\b/i;

/** Why a line is no issuer, and the label of the house rating map it stands for. */
export type NotAnIssuer = { what: string; mapLabel: 'Cash & Equivalent' | 'Gold' | 'Silver' | 'Derivatives' | 'Mutual Fund Units' };

/** "Other Assets": the source rates it "Cash & Equivalent" or "Mutual Fund Units", to the last decimal, in each of the 37 schemes that
 * have the line (November 2026); the map files neither as an issuer's paper. */
const OTHER_ASSETS = /^other\s+assets$/i;

/** The counterparty of tri-party repo: a company by name, a placement by what the line is. */
const CLEARING_HOUSE = /\bclearing\s+corporation\s+of\s+india\b/i;
const PLACEMENT: NotAnIssuer = { what: 'a money-market placement, not an issuer\'s paper', mapLabel: 'Cash & Equivalent' };

export function notAnIssuer(label: string): NotAnIssuer | null {
  if (namesNoCompany(label)) return { what: 'cash, repo or a line that names no issuer', mapLabel: 'Cash & Equivalent' };
  if (OTHER_ASSETS.test(label.trim())) return { what: 'the source\'s "Other Assets", which it rates as cash or as fund units', mapLabel: 'Cash & Equivalent' };
  if (CLEARING_HOUSE.test(label)) return PLACEMENT;
  if (endsAsCompany(label)) return null; // a company, whatever words its name has
  if (isMoneyMarketLine(label)) return PLACEMENT;
  if (TREASURY_BILL.test(label)) return null; // the owner ruled on 27 Dec 2026: government bonds and Treasury Bills count toward the single-issuer limit (KI-577)
  const metal = metalOf(label);
  if (metal) return { what: 'gold or silver', mapLabel: metal };
  if (DERIVATIVE.test(label)) return { what: 'derivatives', mapLabel: 'Derivatives' };
  if (FUND_UNITS.test(label)) return { what: 'units of a fund', mapLabel: 'Mutual Fund Units' };
  return null;
}

/** The words that name the paper and not who issued it, from the first of them to the end of a bond's name. */
const PAPER = /(?:^|[\s\-\u2013\u2014,]+)(?:(?:secured|unsecured|listed|unlisted|rated|redeemable|senior|subordinated|sub[\s-]?debt|taxable|tax[\s-]?free|zero[\s-]?coupon|perpetual|perp|non[\s-]?convertible|corporate|at-?1|tier[\s-]?(?:\d|i{1,2}))[\s-]+)*(?:ncds?|bonds?|debentures?)\b.*$/i;

/** The issuer of a bond held directly, from its name: the vendor rule for an instrument's issuer (parseIssuer: coupon, maturity and
 * series off, "GOI" and "SDL" read), then the words for the paper itself off. A name that says nothing else keeps the whole of it. */
export function bondIssuer(name: string): string {
  const issuer = parseIssuer(name);
  const t = issuer.replace(PAPER, '').replace(/[\s,\-\u2013\u2014]+(?:19|20)\d{2}\s*$/, '').trim();
  return t !== '' ? t : name.trim();
}

/** Two spellings of one issuer: the company key the equity side uses; a name that is all form words keeps itself. */
export const issuerKey = (label: string): string => companyKey(label) || label.trim().toLowerCase();
