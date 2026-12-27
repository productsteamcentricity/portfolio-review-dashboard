// CR-0040 (review V-234, F1): what a name may say about a line, and what it may not. Pure. A look-through line and a base-file
// holding carry a name, and a word in a company's name is no class: "Multi Commodity Exchange Of India Ltd." is a company and
// "Sky Gold and Diamonds Ltd." another. The current page has the same tests (07_engine.js, tools/patches/2026-12-27-w264-2);
// tests/parity/debt-issuers.parity.test.ts reads every name of data/refdata through both.
//
// Metal is the metal itself ("Gold 995", "Silver Mini") or a fund that says it holds it ("HDFC Gold ETF"); overnight money is the
// placement itself or such a fund. Neither word counts in a name that ends as a company, or that says it is a bond, a debenture, a
// deposit or commercial paper, or a share. A name that ends as a company is never cash either, but for a house that clears repo.

/** A name that ends as a company: Ltd, Limited, Pvt and their spellings, with or without a remark after it. */
const COMPANY_FORM = /\b(?:l\.?t\.?d|limited|pvt|private|p\.?l\.?c|llp|inc|corp|corporation|co)\b[.\s]*(?:(?:[-\u2013\u2014]\s*)?\([^)]*\)[.\s]*)?$/i;
/** The words for a company's paper or its shares. */
const PAPER_WORD = /\b(?:debentures?|bonds?|ncds?|mlds?|cps?|cds?|commercial\s*papers?|certificates?\s*of\s*deposits?|equity|equities|shares?|sub[\s-]?debt)\b/i;
const FUND_WORD = /\((?:g|idcw|growth)\)|\betfs?\b|\bbees\b|\bexchange\s*traded\b|\bfunds?\b|\bfofs?\b|\bschemes?\b/i;
const SOVEREIGN_GOLD = /\bsovereign\s*gold\b|\bsgbs?\b/i;
/** A gold bond by its name alone: the state's name or none before "gold bond", and only a coupon, a series and dates beside it. */
const GOLD_BOND_NAME = /^[\d.%\s]*(?:(?:rbi|goi|gov(?:ernmen)?t\.?(?:\s+of\s+india)?|reserve\s+bank\s+of\s+india)\s+)?[\d.%\s]*gold\s*bonds?(?:[\s\-,()/]+(?:series|srs?\.?|tranche|scheme|issue|of|due|maturing|rbi|goi|[ivxl]+|\d[\d.%]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\d*))*[\s).]*$/i;
const METAL = /\b(gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)\b/i;
const METAL_ITSELF = /^(?:physical\s+)?(?:gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)(?:[\s\-,.()/&]+(?:and|gold|silver|physical|bullion|metals?|mini|micro|petal|guinea|futures?|bars?|coins?|spot|mcx|kgs?|gms?|grams?|\d+(?:kgs?|gms?|g)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\d*))*[\s).]*$/i;
const OVERNIGHT_ITSELF = /^overnight(?:[\s\-,.()/&]+(?:and|money|market|placements?|deposits?|lending|call|investments?|rates?|index|swaps?|\d+))*[\s).]*$/i;

/** A sovereign gold bond, by a holding's name, its product or a line's name: the one rule, on both dashboards. */
export const isSovereignGold = (s: string | null | undefined): boolean => SOVEREIGN_GOLD.test(s ?? '') || GOLD_BOND_NAME.test(s ?? '');

export const endsAsCompany = (name: string): boolean => COMPANY_FORM.test(name.trim());
/** The line is a company, or a company's bond, paper or share, by its own words. */
export const saysCompanyOrPaper = (name: string): boolean => endsAsCompany(name) || (PAPER_WORD.test(name) && !FUND_WORD.test(name));

/** The metal a line is, by its name: null when it is none, or only has the word in it. */
export function metalOf(name: string): 'Gold' | 'Silver' | null {
  const s = name.trim();
  if (!isSovereignGold(s) && (saysCompanyOrPaper(s) || !(METAL_ITSELF.test(s) || (METAL.test(s) && FUND_WORD.test(s))))) return null;
  return /silver/i.test(s) ? 'Silver' : 'Gold';
}

/** Repo by name. A company of that name clears it, so its line is the placement; no other cash word counts in a company's name. */
const REPO = /\btreps\b|\btri.?party\s*repo\b|\bcblo\b|\bccil\b|\brepo\b/i;
const overnightMoney = (s: string): boolean => OVERNIGHT_ITSELF.test(s) || (FUND_WORD.test(s) && !saysCompanyOrPaper(s));

/** Whether a line is cash by its name, with the reader's own cash words (each reader keeps the list it had). */
export function cashLine(name: string, words: RegExp): boolean {
  const s = name.trim();
  if (endsAsCompany(s)) return REPO.test(s);
  const t = overnightMoney(s) ? s : s.replace(/overnight/gi, ' ').trim();
  return words.test(t) || /^cash\b/i.test(t) || /\brepo\b/i.test(t);
}

/** The name of a holding as far as it may say metal: blank for a company's bond, paper or share, by its name or by its product. */
export function nameForMetal(name: string | null | undefined, product?: string | null): string {
  const n = String(name ?? ''), p = String(product ?? '');
  if (isSovereignGold(n) || isSovereignGold(p)) return n;
  return saysCompanyOrPaper(n) || (PAPER_WORD.test(p) && !FUND_WORD.test(p) && !FUND_WORD.test(n)) ? '' : n;
}
