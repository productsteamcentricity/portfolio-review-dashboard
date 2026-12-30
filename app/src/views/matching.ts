// The import report's matching section (parity row E-19; architecture §13.1 Preview; MOD-04's plan for test build 1):
// what each holding was matched to and how, so a match the analyst would not expect is visible before the review.
// Selection and labelling only; engine/match/resolve-holdings.ts decides.
//
//   - counts by how a holding resolved: the base file's ISIN, an AMFI code, the exact reference name, an owner-approved
//     alias, a name match (a proposal: the names differ), unmatched; and the non-fund classes, which have no fund data
//     by design (LP-16);
//   - "matched to": every holding whose match is an alias or a name match, with the reference name it took;
//   - unmatched: every fund, PMS, AIF, SIF or listed share that matched nothing, one line for one name whatever its rows and
//     accounts; CR-0075: with the nearest names of the app's lists (engine/match/near-names.ts), each to be confirmed by a click;
//   - to check: a holding matched past a word that no list knows, where the word spelt as the list has it names another fund;
//   - confirmed: the names the analyst confirmed, what the file writes and what the list writes, each to be taken back;
//   - warnings: each product-class rule the page did not apply (an unknown field or class; never applied loosely).
// Beside the downloads (CR-0075): each fund still unmatched, its share of the portfolio and what the deck has nothing to show of
// for it, read from the same results the deck prints (unmatchedInDeck); and each fund to check, whose figures in the deck are those of
// the fund the rule took (otherFundInDeck).
// Sentences never contain an en or em dash (D-029).

import type { Holding } from '../model/holding.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import type { Review } from '../model/review.ts';
import type { CostResult } from '../engine/cost.ts';
import { isN, RISK_METRICS, type MfaResult } from '../engine/mf-analysis.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { HoldingMatch, MatchReport, MatchRoute } from '../engine/match/resolve-holdings.ts';
import { nameId, type ConfirmedName, type ConfirmedNames, type NearName } from '../engine/match/near-names.ts';
import { formatIndian, plainText, plural } from './format.ts';

export const MATCHING_NO_DATA = 'The reference data is not in this page, so no holding is matched to a fund.';

export type MatchingCount = { id: string; label: string; value: number };
export type MatchedToRow = { holding: string; matchedTo: string; how: string };
/** CR-0075: one of the nearest names of the lists: its key (what a click confirms), and the word as each writes it. */
export type NearOfferVM = { key: string; name: string } & Differing;
/** What differs: the word of the file, the word it is a slip for, and who writes that one ("list", or the "approved alias" of a renamed scheme). */
export type Differing = { file: string; list: string; by: string };
const differing = (o: { from: string; to: string; alias: boolean }): Differing => ({ file: plainText(o.from), list: plainText(o.to), by: o.alias ? 'approved alias' : 'list' });
export type UnmatchedRow = {
  holding: string; kind: string;
  /** The fund it is matched to as the file writes it (a name to check); null: none. */
  matchedTo: string | null;
  /** The name's own id (nameId), for its click. */
  id: string;
  /** How many holdings of the file have the name. */
  count: number;
  /** The list the offers come from, in words. */
  list: string;
  offers: NearOfferVM[];
  /** What is said and not offered: the lists hold the other plan alone. */
  said: string | null;
};
export type ConfirmedRow = { id: string; holding: string; count: number; matchedTo: string | null } & Differing;
export type MatchingVM = {
  summary: string;
  counts: MatchingCount[];
  otherClasses: Array<{ label: string; count: number }>;
  matchedTo: MatchedToRow[];
  unmatched: UnmatchedRow[];
  /** CR-0075: the names matched to one fund that name another once their slip is mended. */
  check: UnmatchedRow[];
  /** CR-0075: the names the analyst confirmed, in the order of the clicks. */
  confirmed: ConfirmedRow[];
  note: string;
  /** Product-class rules not applied, one sentence each. */
  warnings: string[];
  /** Matching could not run: the sentence for the error card (CHAT-008 B1); null otherwise. */
  error: string | null;
};

export const MATCHING_FAILED = 'Matching to reference data failed, so no holding is matched and no figure from reference data is used.';

const ROUTE_TEXT: Readonly<Record<Exclude<MatchRoute, 'other'>, string>> = {
  MF: 'mutual fund', SIF: 'SIF', AIF: 'AIF', PMS: 'PMS', STOCK: 'listed share',
};

const LIST_TEXT: Readonly<Record<Exclude<MatchRoute, 'other'>, string>> = {
  MF: 'fund list', SIF: 'SIF list', AIF: 'AIF list', PMS: 'PMS list', STOCK: 'list of shares',
};
const saidOf = (n: NearName): string | null => (n.otherPlan === null ? null
  : `The file says "${plainText(n.otherPlan.from)}", the list "${plainText(n.otherPlan.to)}". The list has this fund in the ${n.otherPlan.plan} plan alone (${plainText(n.otherPlan.key)}), and the holding is the ${n.otherPlan.plan === 'Regular' ? 'Direct' : 'Regular'} plan, so it is not offered.`);

/** A holding matched by a name that differs from the list's, whose spelling, its slip mended, names another fund. */
const pointsElsewhere = (e: HoldingMatch, n: NearName | undefined): n is NearName => e.ref?.vendorKey !== undefined && e.ref.resolution.method === 'name-match'
  && e.ref.resolution.confidence !== 'exact' && n !== undefined && n.offers.length > 0;

/** `names`: the names the analyst confirmed (the store's); the holdings then carry the confirmed name, the row the file's. */
export function buildMatchingSection(report: MatchReport | null, holdings: readonly Holding[], names: ConfirmedNames = {}): MatchingVM {
  if (!report) return { summary: MATCHING_NO_DATA, counts: [], otherClasses: [], matchedTo: [], unmatched: [], check: [], confirmed: [], note: '', warnings: [], error: null };
  if (report.failed !== undefined) {
    return {
      summary: MATCHING_FAILED, counts: [], otherClasses: [], matchedTo: [], unmatched: [], check: [], confirmed: [], note: '', warnings: [],
      error: `${MATCHING_FAILED} The reason: ${plainText(report.failed)}`,
    };
  }
  const byId = new Map(holdings.map((h) => [h.id, h]));
  const near = new Map((report.near ?? []).map((n) => [n.id, n] as const));
  const clicked = Object.entries(names).map(([id, c]): { id: string; c: ConfirmedName; count: number; matchedTo: string | null } => ({ id, c, count: 0, matchedTo: null }));
  const byClick = new Map(clicked.flatMap((x) => x.c.holdingIds.map((h) => [h, x] as const)));
  let isin = 0, amfi = 0, exact = 0, alias = 0, name = 0, none = 0, confirmed = 0;
  const other = new Map<string, number>();
  const matchedTo: MatchedToRow[] = [];
  const unmatched: UnmatchedRow[] = [], check: UnmatchedRow[] = [];
  const rowOf = (e: HoldingMatch, holding: string, id: string, n: NearName | undefined): UnmatchedRow => {
    const route = e.route as Exclude<MatchRoute, 'other'>;
    return {
      holding, kind: ROUTE_TEXT[route], matchedTo: e.ref?.vendorKey === undefined ? null : plainText(e.ref.vendorKey), id, count: 1, list: LIST_TEXT[route], said: n ? saidOf(n) : null,
      offers: (n?.offers ?? []).map((o) => ({ key: o.key, name: plainText(o.key), ...differing(o) })),
    };
  };
  for (const e of report.entries) {
    const h = byId.get(e.holdingId);
    const holding = plainText(h ? h.instrumentName : '');
    if (e.route === 'other') {
      other.set(e.classLabel ?? 'Other', (other.get(e.classLabel ?? 'Other') ?? 0) + 1);
      continue;
    }
    const r = e.ref?.resolution;
    const key = e.ref?.vendorKey;
    const mine = byClick.get(e.holdingId);
    if (mine) { mine.count++; if (key !== undefined) mine.matchedTo = plainText(key); }
    if (!r || r.method === 'none' || key === undefined) {
      none++;
      const id = h ? nameId(h.instrumentName) : '', kind = ROUTE_TEXT[e.route], row = unmatched.find((u) => u.id === id && u.kind === kind);
      if (row) row.count++; else unmatched.push(rowOf(e, holding, id, near.get(id)));
      continue;
    }
    if (mine) confirmed++;
    else if (r.method === 'isin') isin++;
    else if (r.method === 'amfi') amfi++;
    else if (r.method === 'alias-pin') { alias++; matchedTo.push({ holding, matchedTo: plainText(key), how: 'approved alias (a renamed scheme, or another spelling of it)' }); }
    else if (r.method === 'name-match' && r.confidence !== 'exact') {
      name++;
      matchedTo.push({ holding, matchedTo: plainText(key), how: 'name match' });
      const n = h ? near.get(nameId(h.instrumentName)) : undefined;
      if (pointsElsewhere(e, n)) { const row = check.find((u) => u.id === n.id); if (row) row.count++; else check.push(rowOf(e, holding, n.id, n)); }
    }
    else exact++;
  }
  const matched = isin + amfi + exact + alias + name + confirmed;
  const otherTotal = [...other.values()].reduce((a, b) => a + b, 0);
  const summary = `${plural(matched, 'holding is', 'holdings are')} matched to reference data and ${plural(none, 'is', 'are')} unmatched`
    + (otherTotal > 0 ? `; ${plural(otherTotal, 'holding is', 'holdings are')} of a class with no fund data.` : '.');
  return {
    summary,
    counts: [
      { id: 'isin', label: 'Matched by the file\'s ISIN', value: isin },
      { id: 'amfi', label: 'Matched by AMFI scheme code', value: amfi },
      { id: 'exact', label: 'Matched by the exact reference name', value: exact },
      { id: 'alias', label: 'Matched by an approved alias (a renamed scheme, or another spelling of it)', value: alias },
      { id: 'name', label: 'Matched by name (the names differ: check below)', value: name },
      ...(clicked.length > 0 ? [{ id: 'confirmed', label: 'Confirmed by the analyst (a name misspelt in the file)', value: confirmed }] : []),
      { id: 'none', label: 'Unmatched (no figures from reference data)', value: none },
    ],
    otherClasses: [...other].map(([label, count]) => ({ label, count })),
    matchedTo,
    unmatched,
    check,
    confirmed: clicked.map((x) => ({ id: x.id, holding: plainText(x.c.file), ...differing(x.c), count: x.count, matchedTo: x.matchedTo })),
    note: 'A tie between two funds, or a match that leaves a distinctive word of either name unmatched, is not taken: such a holding is shown as unmatched rather than given another fund\'s figures.',
    error: null,
    warnings: (report.skippedRules ?? []).map((s) => `The product class rule "${plainText(s.label)}" was not applied: ${s.reason}. The holdings it would place are classed by the other rules, else as mutual funds.`),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Beside the downloads

/** Funds to look at before a download: `deck`, what the deck has, or has not, of each. */
export type FundsBeside = {
  title: string;
  /** How many funds, and their share of the portfolio together. */
  note: string;
  rows: Array<{ name: string; share: string; deck: string }>;
  /** Where a near name can still be confirmed; null when none is offered. */
  near: string | null;
};
export const UNMATCHED_TITLE = 'Funds not matched to the lists';
/** The heading of the import report's list too. */
export const OTHER_FUND_TITLE = 'Matched, but the spelling points to another fund';

/** The block of some funds of a review, one entry a name: the largest first. */
function besideOf(title: string, funds: ReadonlyMap<string, readonly Holding[]>, review: Pick<Review, 'totals'>, deck: (id: string, own: readonly Holding[]) => string, near: string | null): FundsBeside | null {
  if (funds.size === 0) return null;
  const total = review.totals.cmv.kind === 'value' ? review.totals.cmv.v : 0;
  const share = (v: number): string => (total > 0 ? `${formatIndian((v / total) * 100)}%` : 'NA');
  const rows = [...funds].map(([id, own]) => ({ id, own, cmv: own.reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0) })).sort((a, b) => b.cmv - a.cmv);
  return {
    title, near, note: `${plural(rows.length, 'fund', 'funds')}, ${share(rows.reduce((t, x) => t + x.cmv, 0))} of the portfolio`,
    rows: rows.map((x) => ({ name: plainText(x.own[0]!.instrumentName), share: share(x.cmv), deck: deck(x.id, x.own) })),
  };
}

/** The funds of a review that matched nothing, one entry a name. A share, a bond and any class without fund data is no fund of the lists. */
function unmatchedFunds(report: MatchReport | null, holdings: readonly Holding[]): Map<string, Holding[]> {
  const byId = new Map(holdings.map((h) => [h.id, h])), out = new Map<string, Holding[]>();
  for (const e of report?.entries ?? []) {
    const h = byId.get(e.holdingId);
    if (!h || h.inclusion.status !== 'included' || e.route === 'other' || e.route === 'STOCK' || e.ref?.vendorKey !== undefined) continue;
    const id = nameId(h.instrumentName);
    out.set(id, [...(out.get(id) ?? []), h]);
  }
  return out;
}
export const hasUnmatchedFunds = (report: MatchReport | null, holdings: readonly Holding[]): boolean => unmatchedFunds(report, holdings).size > 0;

/** What the deck prints of a fund: each result as the deck reads it; a result that is not there is said of no fund. */
export type DeckResults = { performance: PerformanceResult | null; ratios: MfaResult | null; lookthrough: ReviewLookthrough | null; cost: CostResult | null };

/** What the deck has nothing to show of for a fund. A fund the lists do not know can still have a figure under its own name, so each is
 * looked up. The holding's own XIRR and gain come from the files, not from the lists: the returns missing are the scheme's. */
function lacksOf(own: readonly Holding[], r: DeckResults): string[] {
  const ids = new Set<string>(own.map((h) => h.id)), names = new Set(own.map((h) => h.instrumentName));
  const rows = r.performance?.regular.flatMap((b) => b.groups.flatMap((g) => g.funds.filter((f) => f.holdingIds.some((id) => ids.has(id))))) ?? [];
  const rated = r.ratios?.present ? r.ratios.categories.flatMap((c) => c.funds.filter((f) => names.has(f.name))) : [];
  const inside = r.lookthrough?.holdings.filter((h) => ids.has(h.holdingId)) ?? [];
  const priced = r.cost?.schemes.filter((s) => names.has(s.name)) ?? [];
  return [
    ...(r.performance !== null && !rows.some((f) => Object.values(f.r).some((v) => v?.kind === 'value')) ? ['scheme returns'] : []),
    ...(rated.length > 0 && !rated.some((f) => RISK_METRICS.some((m) => isN(f.rd[m]))) ? ['risk ratios'] : []),
    ...(inside.some((h) => (h.expected.includes('equity') && h.equity === null) || (h.expected.includes('debt') && h.debt === null)) ? ['list of holdings'] : []),
    ...(priced.length > 0 && priced.every((s) => s.er === null) ? ['cost'] : []),
  ];
}

/** The quiet block beside the downloads: each fund still unmatched, largest first. Null when there is none. */
export function unmatchedInDeck(report: MatchReport | null, review: Pick<Review, 'holdings' | 'totals'>, results: DeckResults): FundsBeside | null {
  const funds = unmatchedFunds(report, review.holdings);
  const offered = (report?.near ?? []).filter((n) => n.offers.length > 0 && funds.has(n.id)).length;
  return besideOf(UNMATCHED_TITLE, funds, review, (_id, own) => {
    const l = lacksOf(own, results);
    return l.length === 0 ? 'every figure of it is in the deck, found under its own name' : `no ${l.length === 1 ? l[0]! : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]!}`} in the deck`;
  }, offered === 0 ? null : `The import report in section 1 offers a near name for ${offered === funds.size ? (funds.size === 1 ? 'it' : 'each of them') : `${offered} of them`}.`);
}

/** The same for each fund that the rule took, past a slip, for another one than its mended spelling names: the deck has the figures of the first. */
export function otherFundInDeck(report: MatchReport | null, review: Pick<Review, 'holdings' | 'totals'>): FundsBeside | null {
  const byId = new Map(review.holdings.map((h) => [h.id, h])), near = new Map((report?.near ?? []).map((n) => [n.id, n] as const));
  const funds = new Map<string, Holding[]>(), taken = new Map<string, string>();
  for (const e of report?.entries ?? []) {
    const h = byId.get(e.holdingId), id = h ? nameId(h.instrumentName) : '';
    if (!h || h.inclusion.status !== 'included' || !pointsElsewhere(e, near.get(id))) continue;
    funds.set(id, [...(funds.get(id) ?? []), h]);
    taken.set(id, plainText(e.ref!.vendorKey!));
  }
  return besideOf(OTHER_FUND_TITLE, funds, review, (id) => `the deck has the figures of ${taken.get(id)!}, and the spelling points to ${plainText(near.get(id)!.offers[0]!.key)}`,
    `The import report in section 1 offers the other ${funds.size === 1 ? 'fund' : 'funds'}.`);
}
