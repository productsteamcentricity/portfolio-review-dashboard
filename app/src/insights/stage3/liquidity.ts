// Stage 3, page 12 "Liquidity and cash flow", the part that needs no input from the client (W-215; the owner's Part H
// section 16 page 12; FRAMEWORK test entry E3: six buckets, "a large listed line is not liquid in a day"). Every holding is
// placed in one bucket by how soon it can become cash under its own terms, from what the files carry: the product class,
// the category and the name (ELSS, interval, fixed-maturity and close-ended schemes; perpetual and dated bonds), the
// purchase date (an ELSS lock-in runs three years from each purchase) and, where the base file has a Liquidity column, its
// label. Nothing is said about the client's needs (that needs the client's input). What cannot be placed is its own row
// with its reason, never put in a bucket by a guess.
//
// Not held by either dashboard, so never used: exit-load terms (an open-ended fund inside a load period is still redeemed
// within days, at a cost: it stays in its bucket with the gap named), an AIF's term, a SIF's redemption frequency, a
// deposit's maturity, trading volumes (a listed line is placed by its settlement, and the caveat says a large line may take
// longer).
//
// CIO-E3: one finding when the money with no stated exit, or locked or maturing more than STAGE3_DEFAULTS.e3LockedYears years
// after the review, is at least e3LockedMinShare of the portfolio. When the unplaced money could carry the share over the
// floor, the test is not evaluated rather than silent (no comfort from partial coverage).

import type { CioTest, CioTestId, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact, PortfolioFacts } from '../facts.ts';
import { draft } from '../draft.ts';
import { absent, bookOf, clean, derived, shareSeverity, val } from '../shared.ts';
import { isFundOfFundsName } from '../../engine/lookthrough/index-proxy.ts';
import { maturityYearOf } from '../tests/cio-f3.ts';
import { STAGE3_DEFAULTS } from './defaults.ts';

export type LiquidityBucket = 'week' | 'market' | 'month' | 'lock-running' | 'to-date' | 'no-stated-exit' | 'not-placed';
export const BUCKETS: readonly LiquidityBucket[] = ['week', 'market', 'month', 'lock-running', 'to-date', 'no-stated-exit', 'not-placed'];
export const BUCKET_LABEL: Readonly<Record<LiquidityBucket, string>> = {
  week: 'Within a week: open-ended fund, redeemed at its NAV',
  market: 'Within a week: sold on the exchange',
  month: 'Within a month: a PMS portfolio sold on the market',
  'lock-running': 'Lock-in running, until a date',
  'to-date': 'Held to its maturity date',
  'no-stated-exit': 'No stated exit',
  'not-placed': 'Not placed',
};
/** The current dashboard's two liquidity classes (engine/classify/liquidity.ts) each bucket falls under. */
export const BUCKET_CLASS: Readonly<Record<LiquidityBucket, 'Open Ended' | 'Close Ended' | null>> = {
  week: 'Open Ended', market: 'Open Ended', month: 'Open Ended', 'lock-running': 'Open Ended', 'to-date': 'Close Ended', 'no-stated-exit': 'Close Ended', 'not-placed': null,
};

export type Placement = {
  id: string; name: string; cr: number; bucket: LiquidityBucket;
  /** When the lock or the term ends: an ISO day, or a year ('2031') when only the year is known; null otherwise. */
  endsOn: string | null;
  /** The rule that placed it, or why it is not placed. */
  rule: string;
  /** Gap codes (defaults.ts GAP_INPUTS) this placement carries. */
  caveats: string[];
};

export type LiquidityData = {
  bookCr: number;
  placements: Placement[];
  buckets: Array<{ bucket: LiquidityBucket; cr: number; share: number; holdings: number; earliestEnd: string | null; latestEnd: string | null }>;
  /** Money placed (every bucket but 'not-placed'), and its share of the positive market value. */
  placedCr: number; coverage: number;
  /** No stated exit, plus locks and maturities more than e3LockedYears after the review. */
  lockedCr: number; lockedShare: number; lockedIds: string[];
  /** Holdings with no positive value: not in any bucket, listed. */
  noValue: Array<{ id: string; name: string; reason: string }>;
};

export type LiquidityInput = {
  /** The base file's Liquidity labels by holding id, when the file has the column (the label wins over the rules where it
   * says closed). Without it, the rules alone (the current dashboard's rule labels are compared, never followed). */
  fileLabels?: Readonly<Record<string, string>>;
};

// W-225 (V-206 items 1, 2 and 9; D265): a holding is placed only on positive evidence of its terms; in doubt it goes to the
// less liquid bucket the evidence supports, or to "not placed" with its reason, never to "within a week" by default. Each
// name rule is measured both ways over the scheme names of data/refdata (the W-225 report).
/** ELSS under its current and its older names (Tax Saver, Taxshield, Tax Relief 96, Tax Plan, Long Term Equity, ...). */
export const ELSS = /\belss\b|tax[\s-]*(?:saver|savings?|shield|relief|plan|advantage|gain)\b|\blong[\s-]*term[\s-]*(?:equity|adv(?:antage)?)\b|\bindex\s+tax\b|kar\s*bachat/i;
/** Closed-ended forms: close(d)-ended, interval, FMP, fixed maturity / horizon / term, capital protection oriented, dual
 * advantage, a numbered or lettered "Series" ("Series 2", "Series A") and a term in days ("1125 Days", "1140D"). W-227
 * (V-206 recheck F2): the lettered series and the "NNNND" term measured both ways over the scheme names of data/refdata;
 * the term needs two digits or more, so the one-day rate funds ("Nifty 1D Rate") are left alone. W-229 (V-206 recheck at
 * 2943c7f1): "Sr" with a number or a roman numeral ("Multiple Yield Fund Sr 13", "Sr XXX") is the abbreviation of a series,
 * measured both ways over the scheme names of data/refdata (a roman numeral needs a space, so "Sri ..." is left alone). */
export const CLOSED = /close[ds]?[\s-]*end|\binterval\b|\bfmp\b|fixed[\s-]+(?:maturity|horizon|term)|capital[\s-]+protect|dual[\s-]+advantage|\bseries[\s-]*(?:[ivxlc]+|\d+|[a-z])\b|\bsr\.?(?:[\s-]+[ivxlc]+|[\s-]*\d+)\b|\b\d+\s*days?\b|\b\d{2,}\s*d\b/i;
/** Retirement and children's schemes by their name (the category "Solution Oriented" alone is read in solutionOf). */
export const SOLUTION_NAME = /retirement|pension|child(?:ren)?['\u2019]?s?\b|child\s*care|bal\s*bhavishya|young\s+citizen/i;
const NO_LOCK = /no[\s-]*lock[\s-]*in/i;
const GOLD_BOND = /sovereign\s+gold|\bsgb\b/i;
const UNLISTED = /\bunlisted\b|pre[\s-]?ipo/i;
const DEPOSIT = /deposit|\bfd\b/i;
const CAT3 = /cat(?:egory)?\s*[-.]?\s*(?:iii|3)\b/i;
const CAT12 = /cat(?:egory)?\s*[-.]?\s*(?:i{1,2}|[12])\b/i;

/** The same day `years` later (29 February goes to 28 February). */
export function addYears(iso: string, years: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  const ny = y + years;
  const leap = (ny % 4 === 0 && ny % 100 !== 0) || ny % 400 === 0;
  const day = m === 2 && d === 29 && !leap ? 28 : d;
  return `${ny}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const purchaseOf = (facts: PortfolioFacts, id: string): string | null => {
  const p = facts.detail?.holdings[id]?.returns.purchaseDate;
  return p && p.kind === 'value' ? p.v : null;
};

type Placed = Omit<Placement, 'id' | 'name' | 'cr'>;
const notPlaced = (rule: string, caveats: string[] = []): Placed => ({ bucket: 'not-placed', endsOn: null, rule, caveats: ['liquidity-not-placed', ...caveats] });

/** A lock-in that runs `years` from each purchase: dated from the first purchase while it runs; past it, or with no purchase
 * date, not placed (units bought later may still be locked, and the file gives no lot dates). */
function lockFromPurchase(facts: PortfolioFacts, h: HoldingFact, years: number, what: string, extra: string[] = []): Placed {
  const bought = purchaseOf(facts, h.id);
  if (!bought) return notPlaced(`${what} with no purchase date: its lock-in cannot be dated`, extra);
  const ends = addYears(bought, years);
  if (ends > facts.asOf) return { bucket: 'lock-running', endsOn: ends, rule: `${what}: locked in for ${years} years from the first purchase (${bought}); units bought later are locked longer`, caveats: ['lock-in-lots-unseen', ...extra] };
  return notPlaced(`${what} past the lock-in of its first purchase: units bought later may still be locked, and the file gives no lot dates`, ['lock-in-lots-unseen', ...extra]);
}

/** A closed-ended form: held to the maturity year its name gives, else not placed (no date on file). */
function closedOf(facts: PortfolioFacts, h: HoldingFact, what: string): Placed {
  const m = maturityYearOf(h.name, Number(facts.asOf.slice(0, 4)));
  if ('year' in m) return { bucket: 'to-date', endsOn: String(m.year), rule: `${what} maturing in ${m.year} (the year read from its name)`, caveats: [] };
  return notPlaced(`${what}: locked until its maturity, and no maturity date is on file (${m.why})`);
}

/** A share is listed only on positive evidence: here, the look-through's match of the company (the facts carry no exchange
 * code or price source of their own). W-227 (V-206 recheck F1): a match whose market-cap class is "Others" is no such
 * evidence (the stock reference list holds unlisted companies under that class), so that share is not placed. W-229 (V-206
 * recheck at 2943c7f1): a match with NO market-cap class is no such evidence either (in doubt, the less liquid side). */
function shareListing(facts: PortfolioFacts, id: string): 'listed' | 'no-match' | 'others' | 'no-class' {
  const c = facts.detail?.holdings[id]?.company;
  if (!c || c.kind !== 'value') return 'no-match';
  if (c.v.marketCap === null || c.v.marketCap.trim() === '') return 'no-class';
  return /^others?$/i.test(c.v.marketCap.trim()) ? 'others' : 'listed';
}

/** W-227 (V-206 recheck F2): a mutual fund is placed by its terms only when it is matched to the reference data. Both
 * adapters key an unmatched fund by its name ("name:..."), and a line with no fund has no key. */
export const fundMatched = (h: HoldingFact): boolean => h.fundKey !== null && !h.fundKey.startsWith('name:');

function placeOne(facts: PortfolioFacts, h: HoldingFact, input: LiquidityInput): Placed {
  const d = STAGE3_DEFAULTS;
  const text = `${h.name} ${h.category ?? ''}`;
  if (h.product.kind === 'missing') return notPlaced('the product class is not known');
  const p = h.product.v;
  const fileLabel = input.fileLabels?.[h.id] ?? null;
  const fileClosed = fileLabel !== null && /close/i.test(fileLabel);
  const open = (bucket: 'week' | 'market' | 'month', rule: string, caveats: string[] = []): Placed =>
    (fileClosed ? { bucket: 'no-stated-exit', endsOn: null, rule: `the base file's Liquidity column marks it "${fileLabel}"`, caveats: [] } : { bucket, endsOn: null, rule, caveats });
  if (p === 'EQUITY') {
    if (UNLISTED.test(text)) return { bucket: 'no-stated-exit', endsOn: null, rule: 'an unlisted share: no exchange to sell on', caveats: [] };
    const listing = shareListing(facts, h.id);
    if (listing === 'no-match') return notPlaced('a share with no evidence of a listing on file (no match in the look-through; the facts carry no exchange code or price source)');
    if (listing === 'no-class') return notPlaced('a share matched in the stock reference list with no market-cap class: no evidence of a listing on file');
    if (listing === 'others') return notPlaced('a share matched in the stock reference list only under the market-cap class "Others", which holds unlisted companies too: no evidence of a listing on file');
    return open('market', 'a listed share (matched by the look-through): sold on the exchange and settled within days (a large line may take longer: volumes are not on file; a lock-in on the share is not on file)');
  }
  if (p === 'ETF' || (/\betfs?\b/i.test(h.name) && !isFundOfFundsName(h.name))) {
    return open('market', 'an exchange-traded fund: sold on the exchange (a large line may take longer: volumes are not on file)');
  }
  if (p === 'PMS') return open('month', `a PMS: its shares are sold on the market and the proceeds paid out (the payout terms are not on file; a PMS may charge an exit load in its first years, its terms are not on file)`, ['pms-exit-load-not-on-file']);
  if (p === 'AIF') {
    if (CAT3.test(text)) return notPlaced('a Category III AIF may be open-ended or closed-ended: its redemption terms are not on file');
    if (CAT12.test(text)) return { bucket: 'no-stated-exit', endsOn: null, rule: 'a Category I or II AIF (closed-ended by its category): its term is not on file', caveats: [] };
    return notPlaced('an AIF whose category is not on file: its redemption terms are not known');
  }
  if (p === 'SIF') {
    if (CLOSED.test(text)) return closedOf(facts, h, 'an interval or closed-ended SIF');
    return notPlaced('a SIF may redeem daily or at intervals: its redemption frequency is not on file');
  }
  if (p === 'BOND') {
    if (GOLD_BOND.test(h.name) || h.assetClass === 'Commodity') return notPlaced('a sovereign gold bond: its redemption windows are not on file');
    const m = maturityYearOf(h.name, Number(facts.asOf.slice(0, 4)));
    if ('year' in m) return { bucket: 'to-date', endsOn: String(m.year), rule: `a bond held to its maturity, ${m.year} (the year read from its name; a listed bond may be sold before, volumes are not on file)`, caveats: [] };
    if (m.perpetual) return { bucket: 'no-stated-exit', endsOn: null, rule: 'a perpetual bond: no maturity', caveats: [] };
    return notPlaced(`a bond whose maturity is not read: ${m.why}`);
  }
  if (p === 'MF') {
    if (!fundMatched(h)) return notPlaced('a mutual fund matched to no reference data: its terms (open-ended or closed-ended, any lock-in) are not on file');
    if (CLOSED.test(h.name)) return closedOf(facts, h, 'a closed-ended, interval or fixed-maturity scheme (by its name)');
    if (ELSS.test(text)) return lockFromPurchase(facts, h, d.elssLockYears, 'an ELSS fund');
    const solutionName = SOLUTION_NAME.test(h.name);
    if (solutionName || /children|retirement/i.test(h.category ?? '')) {
      if (NO_LOCK.test(h.name)) return notPlaced('a children\'s or retirement scheme whose name says "no lock-in": its exit terms are not on file');
      return lockFromPurchase(facts, h, d.solutionLockYears, 'a children\'s or retirement scheme (locked for five years or until the age the scheme names, whichever is earlier: the age is not on file, so the five years are the latest end)', ['lock-in-age-unseen']);
    }
    if (/solution/i.test(h.category ?? '') && !isFundOfFundsName(h.name)) return notPlaced('the category says "Solution Oriented" and the name does not say whether it is a locked-in retirement or children\'s scheme');
    if (CLOSED.test(h.category ?? '')) return closedOf(facts, h, 'a closed-ended scheme (by its category)');
    return open('week', 'an open-ended fund: redeemed at its NAV within days (exit-load terms are not on file: a load may apply)', ['exit-load-not-on-file']);
  }
  if (UNLISTED.test(text)) return { bucket: 'no-stated-exit', endsOn: null, rule: 'an unlisted holding: no exchange to sell on', caveats: [] };
  if (DEPOSIT.test(text)) return notPlaced('a deposit: its maturity date is not on file');
  return notPlaced(`no liquidity rule for this product (${p})`);
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** A lock or term counts as long when it ends more than e3LockedYears after the review (a year alone: the year less the
 * review's year above N). */
export function beyondYears(endsOn: string, asOf: string, years: number): boolean {
  if (/^\d{4}$/.test(endsOn)) return Number(endsOn) - Number(asOf.slice(0, 4)) > years;
  return endsOn > addYears(asOf, years);
}

export function liquidityOf(facts: PortfolioFacts, input: LiquidityInput = {}): { data: LiquidityData } | { missing: ReturnType<typeof absent>[] } {
  const book = bookOf(facts);
  if ('missing' in book) return { missing: [book.missing] };
  const placements: Placement[] = [];
  const noValue: LiquidityData['noValue'] = [];
  for (const h of facts.holdings) {
    const cr = val(h.valueCr);
    if (cr === null || !(cr > 0)) { noValue.push({ id: h.id, name: h.name, reason: cr === null ? 'no market value' : 'market value is zero or below' }); continue; }
    placements.push({ id: h.id, name: h.name, cr, ...placeOne(facts, h, input) });
  }
  placements.sort((a, b) => BUCKETS.indexOf(a.bucket) - BUCKETS.indexOf(b.bucket) || b.cr - a.cr || byText(a.id, b.id));
  const positive = placements.reduce((t, x) => t + x.cr, 0);
  const buckets = BUCKETS.map((bucket) => {
    const xs = placements.filter((x) => x.bucket === bucket);
    const ends = xs.map((x) => x.endsOn).filter((e): e is string => e !== null).sort();
    const cr = clean(xs.reduce((t, x) => t + x.cr, 0));
    return { bucket, cr, share: book.cr > 0 ? clean(cr / book.cr) : 0, holdings: xs.length, earliestEnd: ends[0] ?? null, latestEnd: ends[ends.length - 1] ?? null };
  }).filter((b) => b.holdings > 0);
  const placedCr = clean(placements.filter((x) => x.bucket !== 'not-placed').reduce((t, x) => t + x.cr, 0));
  const d = STAGE3_DEFAULTS;
  const locked = placements.filter((x) => x.bucket === 'no-stated-exit' || ((x.bucket === 'to-date' || x.bucket === 'lock-running') && x.endsOn !== null && beyondYears(x.endsOn, facts.asOf, d.e3LockedYears)));
  const lockedCr = clean(locked.reduce((t, x) => t + x.cr, 0));
  return { data: {
    bookCr: book.cr, placements, buckets, placedCr, coverage: positive > 0 ? clean(placedCr / positive) : 0,
    lockedCr, lockedShare: clean(lockedCr / book.cr), lockedIds: locked.map((x) => x.id), noValue,
  } };
}

/** The current liquidity section (the Open Ended and Close Ended lines of the review: label, its holdings, its value) set
 * beside the buckets: each line's rupees by bucket, and every holding whose bucket falls under the other class, with the
 * rule that placed it. */
export type LiquidityReconcile = {
  lines: Array<{ label: string; sectionCr: number; mineCr: number; byBucket: Partial<Record<LiquidityBucket, number>> }>;
  differs: Array<{ id: string; name: string; cr: number; section: string; bucket: LiquidityBucket; rule: string }>;
};
export function reconcileLiquidity(data: LiquidityData, lines: ReadonlyArray<{ label: string; holdingIds: readonly string[]; cr: number }>): LiquidityReconcile {
  const by = new Map(data.placements.map((p) => [p.id, p]));
  const out: LiquidityReconcile = { lines: [], differs: [] };
  for (const l of lines) {
    const byBucket: Partial<Record<LiquidityBucket, number>> = {};
    let mine = 0;
    for (const id of l.holdingIds) {
      const p = by.get(id);
      if (!p) continue;
      mine += p.cr;
      byBucket[p.bucket] = clean((byBucket[p.bucket] ?? 0) + p.cr);
      const cls = BUCKET_CLASS[p.bucket];
      if (cls !== l.label) out.differs.push({ id, name: p.name, cr: p.cr, section: l.label, bucket: p.bucket, rule: p.rule });
    }
    out.lines.push({ label: l.label, sectionCr: l.cr, mineCr: clean(mine), byBucket });
  }
  out.differs.sort((a, b) => b.cr - a.cr || byText(a.id, b.id));
  return out;
}

export type E3Figures = {
  lockedCr: number; lockedShare: number; floorShare: number; years: number;
  buckets: LiquidityData['buckets']; placedCr: number; coverage: number; notPlacedCr: number;
  locked: Array<{ id: string; name: string; cr: number; bucket: LiquidityBucket; endsOn: string | null }>;
  caveats: Array<{ code: string; subjects: string[]; effect: 'noted' | 'excluded' | 'downgraded' }>;
};

/** The gap codes the placements carry, with the holdings each concerns. */
export function liquidityCaveats(data: LiquidityData): E3Figures['caveats'] {
  const codes = new Map<string, string[]>();
  for (const p of data.placements) for (const c of p.caveats) codes.set(c, [...(codes.get(c) ?? []), p.id]);
  return [...codes.entries()].sort((a, b) => byText(a[0], b[0])).map(([code, subjects]) => ({ code, subjects: subjects.sort(), effect: code === 'liquidity-not-placed' ? 'excluded' as const : 'noted' as const }));
}

/** A liquidity test needs the input of a holding page: the stage-3 entry passes it (run.ts). */
export function cioE3(input: LiquidityInput = {}): CioTest {
  return {
    id: 'CIO-E3' as CioTestId, version: 1, section: 'risk', family: 'allocation',
    evaluate(facts) {
      const r = liquidityOf(facts, input);
      if ('missing' in r) return { kind: 'missing', missing: r.missing };
      const x = r.data;
      const d = STAGE3_DEFAULTS;
      const notPlacedCr = clean(x.buckets.find((b) => b.bucket === 'not-placed')?.cr ?? 0);
      if (x.lockedShare < d.e3LockedMinShare) {
        if ((x.lockedCr + notPlacedCr) / x.bookCr >= d.e3LockedMinShare) {
          return { kind: 'missing', missing: [absent('liquidity terms', `${clean(notPlacedCr)} Cr is not placed in a bucket (its terms are not on file) and could carry the locked share over ${d.e3LockedMinShare * 100}%`)] };
        }
        return { kind: 'silent', reason: `the money with no stated exit or locked beyond ${d.e3LockedYears} years is under ${d.e3LockedMinShare * 100}% of the portfolio, the money not placed included` };
      }
      const cls = evidenceClassOf({ coverage: x.coverage, asOfs: [facts.asOf], reviewAsOf: facts.asOf });
      const by = new Map(x.placements.map((p) => [p.id, p]));
      const figures: E3Figures = {
        lockedCr: x.lockedCr, lockedShare: x.lockedShare, floorShare: d.e3LockedMinShare, years: d.e3LockedYears, buckets: x.buckets, placedCr: x.placedCr,
        coverage: x.coverage, notPlacedCr, locked: x.lockedIds.map((id) => { const p = by.get(id)!; return { id, name: p.name, cr: p.cr, bucket: p.bucket, endsOn: p.endsOn }; }),
        caveats: liquidityCaveats(x),
      };
      const f: DraftFinding = draft({
        subjects: ['book:liquidity'], valueCr: x.lockedCr, bookCr: x.bookCr, severity: shareSeverity(x.lockedShare), material: true, cls, coverage: x.coverage, figures,
        evidence: [derived(facts, 'e3.lockedCr', x.lockedCr, 'cr', x.coverage), derived(facts, 'e3.lockedShare', x.lockedShare, 'ratio'), derived(facts, 'e3.notPlacedCr', notPlacedCr, 'cr')],
      });
      return { kind: 'findings', findings: [f] };
    },
  };
}
