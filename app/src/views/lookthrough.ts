// The equity, debt and allocation view-models of one look-through scope (views/lookthrough-vm.ts; plan M4b, piece V1).
//
// This module selects, orders, labels and formats (views/format.ts). It never adds, subtracts or divides: every number is a
// Value the engine computed (engine/lookthrough/*, figures.ts for the totals and the top three), passed on unrounded. The one
// comparison it makes is between printed texts, to say when printed lines do not add up to their printed total.
// Negative lines, net equity below 0 and records counted above their value are passed through as they are, with a flag on
// the row: how a screen draws them is the owner's to say.

import type { Value } from '../model/value.ts';
import type { MissingStatus } from '../model/status.ts';
import type { HoldingId } from '../model/ids.ts';
import type { DayNumber } from '../model/value.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { LookthroughProvider } from '../model/lookthrough.ts';
import type {
  EquityAmount, EquityTopShare, LookthroughAllocation, LookthroughBlock, LookthroughLine, LookthroughSeries, NotRankedWhy, ScopeLookthrough, RatingBucketLine,
} from '../model/lookthrough.ts';
import type {
  AllocationVM, DebtVM, EquityVM, Figure, LtArbitrage, LtBlockVM, LtContributor, LtCoverage, LtCrLine, LtDebtAverage, LtExclusion, LtLeftOut, LtLeftOutVM, LtRow, LtTable, Note, RowFlag,
} from './lookthrough-vm.ts';
import { STATUS } from '../model/status.ts';
import { formatDay } from '../engine/dates.ts';
import { uploadDateFromOf, type UploadDateFrom } from '../engine/lookthrough/client-uploads.ts'; // W-95: the source of a statement's date
import { debtToAllocation, exclusionKind, seriesTotal } from '../engine/lookthrough/figures.ts';
import { arbitrageCashLine } from '../engine/lookthrough/block.ts';
import { neverRankedLead, NO_COMPANY_LISTED, ONLY_ARBITRAGE_LOOKED_THROUGH, ONLY_ARBITRAGE_SHARES } from '../engine/lookthrough/equity.ts';
import { FUND_WEIGHT_REASON } from '../engine/overlap.ts';
import { displayCount, displayMoney, displayNumber, displayPct, displayRounded, plainText, plural, scaleMoney, STATUS_PHRASE, unitName } from './format.ts';
import { statusNoteId } from './notes.ts';

export type LookthroughViewOptions = {
  unit: DisplayUnit;
  /** The holding's name as the review shows it; the record's own name when absent. */
  holdingLabel?: (id: HoldingId) => string;
  /** W-32: the MF Monitor's own date (the embedded block's, or the uploaded file's), for the yield and the duration; absent
   * or missing: the screen says the date is not recorded, and never lends them another date. */
  mfAsOn?: Value<DayNumber>;
  /** W-115b: set only for the client deck (exports/pptx/screen-deck.ts screenLookthroughOptions): each note that carries a working
   * mark, an owner reference or a parity row prints its deck form (the constants of LT_DECK beside the screen's). ABSENT = the
   * screen and the workbook, unchanged. */
  deck?: true;
};

/**
 * W-115b: the client deck's forms of the look-through notes (the Moderator's decisions D102, D103 E11, D111, D27 e, D27 f SETTLED
 * and D122 (10) under the owner's delegation of 10 Dec 2026; he can overturn each; the owner's ruling 24 of 10 Dec 2026 took the
 * working marks off the deck). The method each states is unchanged; only the mark, the ruling's date and the parity row go.
 * `null` = not printed on a deck.
 */
export const LT_DECK = {
  /** D111 and the ticket's WFM-2: "as the live page does" goes too (the client has never seen the live page). */
  positions: 'Stock positions count each company line of each holding: a scheme two clients hold counts twice, and so does a company in two schemes. Different companies counts each company once.',
  /** D27e: not printed on a deck. */
  q46: null,
  /** D27f SETTLED: the slide labels the row "Other ... under 2%" and prints its note; not printed, no new sentence. */
  q47: null,
  /** D103 E11: the catch-all sector line without the ruling's date. */
  notRankedRuled: 'The source\'s catch-all sector lines ("Others", "Miscellaneous") are never ranked.',
  notRankedRuledMore: {
    'not-given': 'The line for shares whose sector the source does not give is never ranked.',
    'not-positive': 'Lines of 0 or below are never ranked.',
  },
  hybridCash: 'A hybrid scheme\'s debt and cash is net of the negative cash rows the vendor lists for it, where it lists them.',
  /** The ticket's AFTER 6 with D113's words (C-15 only; "in the table" is true there: its company table). */
  companiesLead: 'Left out of the share of the 10 largest companies, though',
  ytmMeaning: 'Yield to maturity is the funds\' portfolio yield as the MF Monitor gives it, not a return of the holdings.',
} as const;

/** Notes in plain words; never an en or em dash (D-029). */
export const LT_NOTES = {
  rounding: 'Lines may not add up to the total because of rounding.',
  negativeRest: 'A negative last line means the source\'s weights add up to more than the exposure; the rest is netted over the holdings.',
  q46: 'Ratings are shown in three credit buckets, with the lines beside them.',
  q47: 'Lines under 2% of the debt exposure are folded into one.',
  q50: 'Hedged equity is the short futures and sold options the vendor lists, else the whole equity of an arbitrage scheme.',
  whole: 'An equity scheme counts whole, its cash included.',
  grossBeside: 'Gross equity, short futures and sold options are shown beside the allocation and are not added to debt.',
  /** B4: the series of the equity screen and the allocation have different bases (not changed; with the owner). */
  basisGross: 'Market-cap, sector and company shares are of gross equity, the shares held; the allocation uses net equity.',
  /** The owner's rulings of 3 Dec 2026 (the floor) and 4 Dec 2026 ("Yes, all arbitrage funds": every arbitrage scheme, the
   * amount off that scheme's debt and cash; W-42), stated as what is done. W-52: the owner's ruling of 4 Dec 2026 ("Category or
   * name (Recommended)") settles which schemes count as arbitrage (by category or by name): no default mark, a plain statement. */
  floor: 'Net equity of every arbitrage scheme, identified by its category or by its name, is taken as 0 when it is negative, and the amount this adds is taken off that scheme\'s own debt and cash.',
  /** W-29 (review F3): "Hedged" for a floored scheme is gross less the net after the floor, not the vendor's legs. */
  hedgedFloor: 'For an arbitrage scheme taken at 0, Hedged is its gross equity less the net after the floor; the short legs the vendor lists are gross less the net before the floor, so they are larger by the floor.',
  /** W-29 (review F1): the debt look-through is the vendor's debt sleeve, unreduced; the allocation's debt line is not. */
  debtVsAllocation: 'The debt look-through shows the debt and cash the source lists for each scheme, before the floor of arbitrage schemes; the allocation\'s Debt and cash line differs from it: lower by the floor of arbitrage schemes, higher by the equity of arbitrage schemes hedged by the arbitrage flag (by category or by name).',
  /** W-32 (review V-23 F5): what "Stock positions" counts: the live page's count, kept as is (E-35, "Total vs distinct companies"). */
  positions: 'Stock positions count each company line of each holding, as the live page does (parity row E-35, kept as is): a scheme two clients hold counts twice, and so does a company in two schemes. Different companies counts each company once.',
} as const;

/**
 * CR-0076 (D490, D506; the owner's words of 30 Dec 2026): the words of a scope with an arbitrage fund counted in its two parts, its hedged
 * shares and its cash as cash and the rest as debt (engine/lookthrough/arbitrage.ts). `note` is said once, small, under the equity split.
 * `mix` to `positions` stand for the words of the same name above, which are not true of a base that holds the cash of such a fund. A
 * scope without one prints none of them.
 */
export const LT_ARBITRAGE = {
  note: 'Arbitrage funds: their hedged shares and cash are shown as cash; the rest is in debt.',
  ofWhich: 'of which cash in arbitrage funds',
  /** The same amount beside the equity, in the workbook. */
  cashRow: 'Cash in arbitrage funds (their hedged shares and their cash)',
  mix: 'shares of the gross equity looked through and the cash of arbitrage funds',
  contributors: 'Share of the gross equity looked through and the cash of arbitrage funds',
  basisGross: 'Market-cap, sector and company shares are of the gross equity, the shares held, and the cash of arbitrage funds; the allocation uses net equity.',
  q50: 'Hedged equity is the short futures and sold options the vendor lists. Arbitrage funds are in none of these figures: they have no net equity.',
  q50Beside: 'Hedged equity is the short futures and sold options the vendor lists, else the whole equity of an arbitrage scheme counted as held. The other arbitrage funds are in none of these figures: they have no net equity.',
  positions: 'The shares of arbitrage funds are not counted: they are shown as cash.',
  average: 'An arbitrage fund counts in this average with its debt and its cash together.',
  added: 'Added: cash in arbitrage funds (their hedged shares and their cash)',
} as const;

/** W-32 (review V-23 F5): the words before the count of stock positions. */
export const LT_POSITIONS_LABEL = 'Stock positions, counted holding by holding (a scheme two clients hold counts twice)';
/** W-32 (review V-23 F9): what the Share column of "Holdings included" is a share of. */
export const LT_CONTRIBUTORS_SHARE_OF = { equity: 'Share of the gross equity looked through', debt: 'Share of the debt looked through' } as const;
/** W-32 (review V-23 F4): the words before the top sectors together, by the number of sectors ranked. W-39 (review V-34b FU2):
 * `ranked` is the engine's count of the sector lines added (sectorTop3.n, at most three), `notRanked` the number of sector lines
 * the engine left out of the ranking (sectorTop3.notRanked), so a scope whose only lines are catch-alls does not read as one
 * with no sector line. W-42 (review V-36 F1, F2): the label names the sectors added (`names`, the engine's keys' labels), so it
 * is never read as the first rows of the table; with fewer than three it says so, and says "ranked" when lines were left out. */
export function topThreeLabel(ranked: number, notRanked = 0, names: readonly string[] = [], deck = false): string {
  /* W-33 (review V-25 follow-up 3): worded from the count, also with none */
  /* W-37 (review V-28 F5): no colon of its own, so the screen's ": <figure>" after it is the only one */
  /* W-163 (D189 U8): on a client slide (`deck`) "portfolio" for "scope" */
  const sc = deck ? 'portfolio' : 'scope';
  if (ranked <= 0) return notRanked > 0 ? 'Top sectors (no sector line is ranked)' : `Top sectors (the ${sc} has no sector line)`;
  const list = names.length === 0 ? '' : names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
  const named = (count: string): string => (list === '' ? count : `${list}; ${count}`);
  if (ranked === 1) return `The one sector (${named(notRanked > 0 ? `only one sector line of the ${sc} is ranked` : `the ${sc} has one`)})`;
  if (ranked === 2) return `The two sectors together (${named(notRanked > 0 ? `only two sector lines of the ${sc} are ranked` : `the ${sc} has two`)})`;
  return list === '' ? 'Top three sectors together' : `Top three sectors together (${list})`;
}

type Kind = 'money' | 'pct' | 'count' | 'ratio' | 'years';
type Ctx = {
  unit: DisplayUnit; label: (id: HoldingId, sourceKey: string | null) => string; notes: Map<string, string>;
  /** W-29b (review F1): the note id of each engine reason for a missing figure, and the holdings of negative value named. */
  why: Map<string, string>;
  negative: string | null;
  /** W-115b: the client deck's forms (LookthroughViewOptions.deck). */
  deck: boolean;
};

/** W-29b (review F1): the engine's reason for a dash, as a note beside the status note; the negative-value reason names the
 * holdings of negative value (which row, why). */
const NEGATIVE_REASON = 'a holding of the scope has a negative market value';
/**
 * W-163 (the Moderator's decision D189 (2) U8 under the owner's delegation of 10 Dec 2026; he can overturn it): the engine's
 * reasons for a dash that say "scope", as a client slide prints them ("portfolio"), compared exactly (D112). Any other reason
 * prints as the engine words it; the screen and the workbook keep every reason.
 */
export const LT_DECK_REASONS: Readonly<Record<string, string>> = {
  'no pure debt or hybrid mutual fund of the scope has a yield to maturity': 'no pure debt or hybrid mutual fund of the portfolio has a yield to maturity',
  'no pure debt or hybrid mutual fund of the scope has a modified duration': 'no pure debt or hybrid mutual fund of the portfolio has a modified duration',
  'no pure debt or hybrid mutual fund of the scope has the figure': 'no pure debt or hybrid mutual fund of the portfolio has the figure',
  'the scope holds no pure debt or hybrid mutual fund': 'the portfolio holds no pure debt or hybrid mutual fund',
  'no debt scheme of the scope has an issuer coverage': 'no debt scheme of the portfolio has an issuer coverage',
  'the scope has no debt look-through': 'the portfolio has no debt look-through',
  'no holding of the scope has a sector split': 'no holding of the portfolio has a sector split',
  'the scope has no market value': 'the portfolio has no market value',
  'a holding of the scope has a negative market value, so the market value is not a base for a share': 'a holding of the portfolio has a negative market value, so the market value is not a base for a share',
  'the scope has no debt exposure with look-through data': 'the portfolio has no debt exposure with look-through data',
  'the scope has no credit exposure': 'the portfolio has no credit exposure',
  'the scope has no included holding': 'the portfolio has no included holding',
  'no holding of the scope belongs to the equity look-through': 'no holding of the portfolio belongs to the equity look-through',
  'no holding of the scope belongs to the debt look-through': 'no holding of the portfolio belongs to the debt look-through',
  'no holding of the scope has equity look-through data': 'no holding of the portfolio has equity look-through data',
  'no holding of the scope has debt look-through data': 'no holding of the portfolio has debt look-through data',
  'no holding of the scope that belongs to the equity look-through has data': 'no holding of the portfolio that belongs to the equity look-through has data',
  // W-163 fix round (the Moderator's decision D193 under the same delegation): every other engine reason with "scope" that can
  // reach a slide (V-171b F2); the walk of the engine's words (tests/exports/pptx/w-163-plain-words.test.ts) fails on a new one
  'a hybrid record of the scope counts its two sleeves above its value': 'the equity and debt of a hybrid fund in the portfolio add up to more than its value',
  'the mutual-fund book of the scope has no positive market value': 'the mutual-fund book of the portfolio has no positive market value',
  'the mutual-fund book of the scope names no fund house': 'the mutual-fund book of the portfolio names no fund house',
  'the scope holds no mutual fund': 'the portfolio holds no mutual fund',
  'the scope holds no mutual fund of zero or positive value; its rows of negative value are listed as excluded': 'the portfolio holds no mutual fund of zero or positive value; its rows of negative value are listed as excluded',
  'fewer than two funds of the scope have a company list': 'fewer than two funds of the portfolio have a company list',
  'the scope holds fewer than two funds with equity': 'the portfolio holds fewer than two funds with equity',
  "the scope's total market value was not given to the overlap engine": "the portfolio's total market value was not given to the overlap engine",
  "the scope's total market value is not a finite number": "the portfolio's total market value is not a finite number",
  "the scope's total market value is 0": "the portfolio's total market value is 0",
  "the scope's total market value is negative": "the portfolio's total market value is negative",
  "its market value is above the scope's total market value (a holding of the scope has a negative market value)": "its market value is above the portfolio's total market value (a holding of the portfolio has a negative market value)",
  'the flows of this scope do not reconcile to its holdings': 'the flows of this portfolio do not reconcile to its holdings',
  [NO_COMPANY_LISTED]: NO_COMPANY_LISTED.replace('of the scope', 'of the portfolio'),
};
/** W-163 fix round (D193): the engine's reasons built on a fixed lead (a name list or a reason follows it): [engine lead, deck
 * lead], the engine's own exported leads. What follows the lead is put through deckScopeReason again (a nested reason). */
export const LT_DECK_LEADS: ReadonlyArray<readonly [string, string]> = [
  ...['sector lines', 'company lines'].map((l) => [neverRankedLead(l), neverRankedLead(l).replace("the scope's", "the portfolio's")] as const),
  ["the scope's total market value is not available: ", "the portfolio's total market value is not available: "],
  // engine/lookthrough/index-proxy.ts: "the scope's equity look-through lists no company, so there is nothing to compare with <index>"
  ["the scope's equity look-through ", "the portfolio's equity look-through "],
];
/**
 * W-163 fix round (the Moderator's decision D193 under the owner's delegation of 10 Dec 2026; he can overturn it): an engine
 * reason as a client slide prints it, "portfolio" for "scope": the exact list (LT_DECK_REASONS), the fixed leads
 * (LT_DECK_LEADS) and the missing fund weight's two fixed parts (engine/overlap.ts FUND_WEIGHT_REASON, the fund's name kept as
 * it is). Never a search for the word: a holding's own name is never changed. Any other reason as the engine words it. The
 * screen and the workbook keep every reason.
 */
export function deckScopeReason(reason: string): string {
  const exact = LT_DECK_REASONS[reason];
  if (exact !== undefined) return exact;
  // CR-0076: here and not in the list, which the current page's bundle carries
  if (reason === ONLY_ARBITRAGE_SHARES || reason === ONLY_ARBITRAGE_LOOKED_THROUGH) return reason.replace('of the scope', 'of the portfolio');
  for (const [engine, deck] of LT_DECK_LEADS) if (reason.startsWith(engine)) return `${deck}${deckScopeReason(reason.slice(engine.length))}`;
  const { head, mid } = FUND_WEIGHT_REASON;
  const at = reason.startsWith(head) ? reason.indexOf(mid, head.length) : -1;
  if (at > head.length) return `${reason.slice(0, at)}${mid.replace('the scope', 'the portfolio')}${deckScopeReason(reason.slice(at + mid.length))}`;
  return reason;
}
function whyNote(ctx: Ctx, reason: string): string {
  let id = ctx.why.get(reason);
  if (id === undefined) {
    id = `lt-why-${ctx.why.size + 1}`;
    ctx.why.set(reason, id);
    const which = reason.startsWith(NEGATIVE_REASON) && ctx.negative ? `. Of negative value: ${ctx.negative}` : '';
    const r = ctx.deck ? deckScopeReason(reason) : reason;
    note(ctx, id, `Why a dash: ${r.charAt(0).toUpperCase()}${r.slice(1)}${which}.`);
  }
  return id;
}

function statusText(status: MissingStatus): string {
  if (status === STATUS.PARTIAL) return 'p marks a figure with partial coverage.';
  if (status === STATUS.STALE) return 's marks a figure from stale data.';
  return `A dash marks a figure that is missing: ${STATUS_PHRASE[status]}.`;
}

function note(ctx: Ctx, id: string, text: string): string {
  if (!ctx.notes.has(id)) ctx.notes.set(id, plainText(text));
  return id;
}

function fig(ctx: Ctx, key: string, x: Value<number>, kind: Kind, extra: readonly string[] = []): Figure {
  /* a ratio is shown as a percent: a change of display unit, as Crore to Lakh */
  const shown = kind === 'money' ? scaleMoney(x, ctx.unit) : kind === 'ratio' && x.kind === 'value' ? { ...x, v: x.v * 100, unit: 'pct' as const } : x;
  const display = kind === 'money' ? displayMoney(x, ctx.unit) : kind === 'pct' || kind === 'ratio' ? displayPct(shown)
    : kind === 'count' ? displayCount(x) : displayNumber(x);
  const notes: string[] = [];
  if (x.kind === 'missing') notes.push(note(ctx, statusNoteId(x.status), statusText(x.status)), whyNote(ctx, x.reason));
  else if (x.stale) notes.push(note(ctx, statusNoteId(STATUS.STALE), statusText(STATUS.STALE)));
  else if (x.coverage !== undefined && x.coverage < 1) notes.push(note(ctx, statusNoteId(STATUS.PARTIAL), statusText(STATUS.PARTIAL)));
  for (const e of extra) if (!notes.includes(e)) notes.push(e);
  return { key, value: x, shown, display, notes };
}

const isNegative = (x: Value<number>): boolean => x.kind === 'value' && x.v < 0;
/** The share bar: 0 for a negative or missing share, at most 100. DEFAULT AWAITING THE OWNER (W-08 owner question 1, option a):
 * negative shares remain after the rulings of 3 Dec 2026 (other derivatives, net below 0 of a scheme that is not arbitrage, a
 * debt line the cash line cannot absorb), so the rule is still needed. The value and the 'negative' flag are always kept. */
export const BAR_MIN = 0;
export const BAR_MAX = 100;
const bar = (x: Value<number>): number => (x.kind === 'value' && x.v > BAR_MIN ? Math.min(x.v, BAR_MAX) : BAR_MIN);

function row(ctx: Ctx, key: string, label: string, kind: LtRow['kind'], cr: Value<number>, pct: Value<number>, flags: RowFlag[] = [], extra: readonly string[] = []): LtRow {
  const f = new Set<RowFlag>(flags);
  if (isNegative(pct) || isNegative(cr)) f.add('negative');
  return { key, label: plainText(label), kind, cr: fig(ctx, `${key}.cr`, cr, 'money', extra), pct: fig(ctx, `${key}.pct`, pct, 'pct', extra), bar: bar(pct), flags: [...f] };
}

/** A total row of printed lines: the sum of the unrounded lines (figures.ts seriesTotal), with the rounding note when the
 * printed lines do not add up to the printed total. */
function totalRow(ctx: Ctx, key: string, lines: readonly LookthroughLine[], cr: Value<number>, extra: readonly string[] = [], cov: number | null = null): LtRow {
  const total = covered(seriesTotal(lines), cov);
  const notes = [...extra];
  if (total.kind === 'value' && lines.every((l) => l.pct.kind === 'value')) {
    let printed = 0;
    for (const l of lines) printed += displayRounded((l.pct as { v: number }).v);
    if (displayRounded(printed) !== displayRounded(total.v)) notes.push(note(ctx, 'lt-rounding', LT_NOTES.rounding));
  }
  return row(ctx, key, 'Total', 'total', cr, total, [], notes);
}

/** W-29b (review B2): the block's coverage carried on a value, so it prints the partial mark "p" with its note when the block
 * covers less than the whole (a share of the part looked through, not of the whole). Not a computation: the value is kept. */
const covered = (x: Value<number>, cov: number | null): Value<number> => (cov !== null && cov < 1 && x.kind === 'value' ? { ...x, coverage: cov } : x);

function table(ctx: Ctx, key: string, s: LookthroughSeries, exposure: Value<number>, what: string, extra: readonly string[] = [], totalNotes = false, cov: number | null = null): LtTable {
  const rows = s.shown.map((l) => {
    const notes = l.kind === 'not-itemised' && isNegative(l.pct) ? [note(ctx, 'lt-negative-rest', LT_NOTES.negativeRest)] : [];
    return row(ctx, `${key}.${l.key}`, l.label, l.kind, covered(l.cr, cov), covered(l.pct, cov), [], notes);
  });
  const foldedLine = s.shown.find((l) => l.kind === 'folded');
  const foldNote = s.folded && foldedLine
    ? `${plainText(foldedLine.label)}: ${plural(s.folded.count, what, what === 'company' ? 'companies' : `${what}s`)}${s.folded.count === 1 ? '' : ' together'}, ${displayPct(s.folded.pct).text}.` : null;
  return {
    dimension: s.dimension, basis: s.basis, rows,
    total: rows.length > 0 ? totalRow(ctx, `${key}.total`, s.shown, covered(exposure, cov), s.rule.kind === 'under' || totalNotes ? extra : [], cov) : null,
    foldNote,
    /* W-32 (AC-07): the full detail of a debt fold, each folded component with its own figures (keys unique: ".folded.") */
    foldedRows: s.rule.kind === 'under' && s.folded
      ? s.lines.filter((l) => s.folded!.keys.includes(l.key)).map((l) => row(ctx, `${key}.folded.${l.key}`, l.label, l.kind, covered(l.cr, cov), covered(l.pct, cov)))
      : [],
  };
}

function block(ctx: Ctx, sleeve: 'equity' | 'debt', b: LookthroughBlock): LtBlockVM {
  const k = `lt.${sleeve}`;
  const c = b.coverage;
  const share = fig(ctx, `${k}.coverage.share`, c.share, 'ratio');
  const text = c.share.kind === 'missing' ? plainText(`${c.share.reason.charAt(0).toUpperCase()}${c.share.reason.slice(1)}`)
    : c.by === 'holdings' ? `${c.included} of ${plural(c.included + c.excluded, 'holding', 'holdings')}`
      : `${share.display.text} of ${displayMoney(c.eligibleCr, ctx.unit).text} ${unitName(ctx.unit)}`;
  const contributors: LtContributor[] = b.contributors.map((x, i) => ({
    holdingId: x.holdingId, label: ctx.label(x.holdingId, x.sourceKey), provider: x.provider,
    asOnText: x.asOn.kind === 'value' ? formatDay(x.asOn.v) : null,
    cr: fig(ctx, `${k}.contributors.${i}.cr`, x.cr, 'money'), pct: fig(ctx, `${k}.contributors.${i}.pct`, x.pct, 'pct'),
    // W-63b F1: the engine's provider says the record is the uploaded statement; its date is the engine's (missing: not stated)
    ...(isUploadProvider(x.provider) ? { uploadMark: uploadMarkOf(x.provider, x.asOn)! } : {}), // W-188: the bonds file too
  }));
  const exclusions: LtExclusion[] = b.exclusions.map((x, i) => ({
    holdingId: x.holdingId, label: ctx.label(x.holdingId, null), code: x.code, kind: exclusionKind(x.code, x.cmv), reason: x.reason,
    cmv: fig(ctx, `${k}.exclusions.${i}.cmv`, x.cmv, 'money'),
  }));
  return {
    exposure: fig(ctx, `${k}.exposure`, b.exposure, 'money'),
    coverage: { by: c.by, share, text, outside: sleeve === 'debt' ? outsideBase(ctx, exclusions) : null },
    contributors,
    contributorsTotal: fig(ctx, `${k}.contributors.total`, b.exposure, 'money'),
    contributorsShareOf: LT_CONTRIBUTORS_SHARE_OF[sleeve],
    exclusions: { byDesign: exclusions.filter((x) => x.kind === 'by-design'), noData: exclusions.filter((x) => x.kind === 'no-data') },
  };
}

/** W-33 (review V-26 F6): the holdings outside the coverage base: a commodity (the gold bond the base file calls Debt) is left
 * out by design and the engine never counts it among the holdings that belong to the block (provider.ts: no expected sleeve). */
function outsideBase(ctx: Ctx, exclusions: readonly LtExclusion[]): string | null {
  const out = exclusions.filter((x) => x.code === 'commodity');
  if (out.length === 0) return null;
  const list = out.map((x) => `${x.label}, ${x.cmv.display.text} ${unitName(ctx.unit)}`).join('; ');
  return `Left out by design and outside this base: ${list}.`;
}

/** The one "net below zero" note, on the engine's one definition (LookthroughAllocation.netBelowZero). */
function netBelowZeroNote(ctx: Ctx, ids: readonly HoldingId[]): string[] {
  return ids.length === 0 ? [] : [note(ctx, 'lt-net-below-zero', `${plural(ids.length, 'holding that is not an arbitrage scheme has', 'holdings that are not arbitrage schemes have')} short legs larger than the shares held, so net equity below 0, as the vendor gives it.`)];
}
function floorNote(ctx: Ctx, ids: readonly HoldingId[]): string[] {
  return ids.length === 0 ? [] : [note(ctx, 'lt-arbitrage-floor', LT_NOTES.floor)];
}

/** CR-0076: what a block says of the scope's arbitrage funds; undefined for nothing. The engine names the funds and the reasons
 * (arbitrage.ts); the rule is said where the equity look-through has its line of cash. */
function arbitrageOf(ctx: Ctx, scope: ScopeLookthrough): LtArbitrage | undefined {
  const held = scope.arbitrage?.notSplit ?? [];
  const note = arbitrageCashLine(scope.equity) !== null ? LT_ARBITRAGE.note : null;
  const asHeld = held.length > 0 ? `Arbitrage funds counted as held: ${held.map((x) => `${ctx.label(x.holdingId, null)} (${x.reason})`).join('; ')}.` : null;
  return note === null && asHeld === null ? undefined : { note, asHeld };
}
/** The note of the hedged equity (Q-50) by the scope's arbitrage funds. */
const hedgedNote = (a: LtArbitrage | undefined): string => (!a?.note ? LT_NOTES.q50 : a.asHeld === null ? LT_ARBITRAGE.q50 : LT_ARBITRAGE.q50Beside);

function context(o: LookthroughViewOptions, scope?: ScopeLookthrough): Ctx {
  const ctx: Ctx = {
    unit: o.unit, notes: new Map(), why: new Map(), negative: null, deck: o.deck === true,
    label: (id, sourceKey) => plainText(o.holdingLabel?.(id) ?? sourceKey ?? 'Holding without a name'),
  };
  /* W-29b (review F1): the holdings of negative value, as the engine lists them behind "Not looked through" */
  const neg = (scope?.allocation?.notLookedThroughBy?.leftOut.holdings ?? []).filter((x) => isNegative(x.cr));
  if (neg.length > 0) ctx.negative = neg.map((x) => `${ctx.label(x.holdingId, null)}, ${displayMoney(x.cr, o.unit).text} ${unitName(o.unit)}`).join('; ');
  return ctx;
}

/** W-63b F1: the mark of a holding read from the client statement uploaded in section 1, and the sentence that explains it. */
export const LT_UPLOAD_MARK = 'uploaded statement';
/** W-63c N1: the date cell of such a holding when it has no date (W-95: none typed, no Valuation Date in the base file and no
 * as-on date of the review); the slot of section 1 quotes this same constant. */
export const LT_UPLOAD_CELL_NO_DATE = `${LT_UPLOAD_MARK}, date not stated`;
/** W-95 (the owner's ruling of 10 Dec 2026, "Latest Valuation Date (Recommended)", whose option prints "uploaded statement,
 * 30 Sep 2026 (valuation date in the base file)"): the suffix of a mark whose date is the base file's latest Valuation Date. */
export const LT_UPLOAD_SUFFIX_VALUATION = ' (valuation date in the base file)';
/** W-95: the suffix of a mark whose date is the review's as-on date (no date typed, no Valuation Date in the base file). The
 * words are the ticket check's option (c) print; their use for this fall-back is a default. */
export const LT_UPLOAD_SUFFIX_AS_ON = ' (review as-on date)';
const SUFFIX_OF: Readonly<Record<UploadDateFrom, string>> = { typed: '', valuation: LT_UPLOAD_SUFFIX_VALUATION, 'as-on': LT_UPLOAD_SUFFIX_AS_ON };
/** W-188 (D215): the providers whose records are the analyst's uploads: the statement and the bonds file. Both carry the same
 * mark, "uploaded statement", on screen, sheets and slides. */
export const isUploadProvider = (p: LookthroughProvider): boolean => p === 'soa-upload' || p === 'bonds-upload';
/** W-74: the mark of a record whose provider is the uploaded statement (the engine's 'soa-upload'), as section 4 prints it,
 * for the exports (the workbook, the decks) to print the same words; undefined for any other provider. W-95: the source of the
 * date is the engine's (the method of the holding's date, uploadDateFromOf): a typed date prints as before; the base file's
 * latest Valuation Date and the review's as-on date carry their suffix. */
export function uploadMarkOf(provider: LookthroughProvider, asOn: Value<DayNumber>): string | undefined {
  if (!isUploadProvider(provider)) return undefined;
  return asOn.kind === 'value' ? `${LT_UPLOAD_MARK}, ${formatDay(asOn.v)}${SUFFIX_OF[uploadDateFromOf(asOn) ?? 'typed']}` : LT_UPLOAD_CELL_NO_DATE;
}
/** W-95: the source of a mark's date, for the sentences that explain a set of marks: the mark is uploadMarkOf's, built from the
 * engine's source, and its suffix is that source's (an exact suffix, never a date read back); null for "date not stated". */
export function uploadMarkSource(mark: string): UploadDateFrom | null {
  if (mark === LT_UPLOAD_CELL_NO_DATE) return null;
  return mark.endsWith(LT_UPLOAD_SUFFIX_VALUATION) ? 'valuation' : mark.endsWith(LT_UPLOAD_SUFFIX_AS_ON) ? 'as-on' : 'typed';
}
/** No mark carries a date (W-95: none typed, no Valuation Date in the base file, no as-on date of the review). */
export const LT_UPLOAD_DATES_TEXT = 'A holding marked "uploaded statement" is read from the client statement uploaded in section 1, which states no date, so it reads "date not stated": the analyst typed no date for it, the base file gives no Valuation Date and the review has no as-on date.';
/** W-81: the owner's ruling of 7 Dec 2026 ("Analyst types the date"): the date typed in the statement's slot is printed beside
 * the figures read from it. THE WORDING of this sentence is a default awaiting the owner. Every holding marked carries a typed
 * date. */
export const LT_UPLOAD_DATES_TEXT_TYPED = 'A holding marked "uploaded statement" is read from the client statement uploaded in section 1; the date beside it is the date the analyst typed for that statement, as the file states none.';
/** W-95: every marked holding carries the base file's latest Valuation Date (the owner's rulings of 8 and 10 Dec 2026). Wording a
 * default. */
export const LT_UPLOAD_DATES_TEXT_VALUATION = `A holding marked "uploaded statement" is read from the client statement uploaded in section 1; the date beside it, marked "${LT_UPLOAD_SUFFIX_VALUATION.trim()}", is the latest Valuation Date in the base file, as the statement states none and the analyst typed none.`;
/** W-95: every marked holding carries the review's as-on date (none typed, no Valuation Date in the base file). Wording a
 * default. */
export const LT_UPLOAD_DATES_TEXT_AS_ON = `A holding marked "uploaded statement" is read from the client statement uploaded in section 1; the date beside it, marked "${LT_UPLOAD_SUFFIX_AS_ON.trim()}", is the review's as-on date, as the statement states none, the analyst typed none and the base file gives no Valuation Date.`;
/** W-81, W-95: the marked holdings carry dates of more than one source (a state the one statement slot of section 1 does not
 * produce today; said truly should it arise): the rule, true of each mark. Wording a default. */
export const LT_UPLOAD_DATES_TEXT_SOME = `A holding marked "uploaded statement" is read from a client statement uploaded in section 1, which states no date; the date beside it is the date the analyst typed for that statement; where none was typed, the latest Valuation Date in the base file, marked "${LT_UPLOAD_SUFFIX_VALUATION.trim()}", else the review's as-on date, marked "${LT_UPLOAD_SUFFIX_AS_ON.trim()}"; and "date not stated" where there is none of these.`;
/** W-115d1a (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; he can overturn them;
 * ticket item A6): the deck forms of the five dates sentences above, for the slides only (exports/upload-marks.ts chooses them
 * by where the line prints): the same facts without the pointer to the screen's section the client never sees. The screen and
 * the workbook's sheets keep the forms above. */
export const LT_UPLOAD_DATES_TEXT_DECK = 'A holding marked "uploaded statement" is read from an uploaded client statement, which states no date, so it reads "date not stated": the analyst typed no date for it, the base file gives no Valuation Date and the review has no as-on date.';
export const LT_UPLOAD_DATES_TEXT_TYPED_DECK = 'A holding marked "uploaded statement" is read from an uploaded client statement; the date beside it is the date the analyst typed for that statement, as the file states none.';
export const LT_UPLOAD_DATES_TEXT_VALUATION_DECK = `A holding marked "uploaded statement" is read from an uploaded client statement; the date beside it, marked "${LT_UPLOAD_SUFFIX_VALUATION.trim()}", is the latest Valuation Date in the base file, as the statement states none and the analyst typed none.`;
export const LT_UPLOAD_DATES_TEXT_AS_ON_DECK = `A holding marked "uploaded statement" is read from an uploaded client statement; the date beside it, marked "${LT_UPLOAD_SUFFIX_AS_ON.trim()}", is the review's as-on date, as the statement states none, the analyst typed none and the base file gives no Valuation Date.`;
export const LT_UPLOAD_DATES_TEXT_SOME_DECK = `A holding marked "uploaded statement" is read from an uploaded client statement, which states no date; the date beside it is the date the analyst typed for that statement; where none was typed, the latest Valuation Date in the base file, marked "${LT_UPLOAD_SUFFIX_VALUATION.trim()}", else the review's as-on date, marked "${LT_UPLOAD_SUFFIX_AS_ON.trim()}"; and "date not stated" where there is none of these.`;
/** W-115d1a: each screen form with its deck form (exports/upload-marks.ts looks the deck form up by the screen form uploadDatesText
 * returns: an exact key of this table, never a match of words). */
export const LT_UPLOAD_DATES_TEXT_DECK_OF: ReadonlyMap<string, string> = new Map([
  [LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_DECK], [LT_UPLOAD_DATES_TEXT_TYPED, LT_UPLOAD_DATES_TEXT_TYPED_DECK],
  [LT_UPLOAD_DATES_TEXT_VALUATION, LT_UPLOAD_DATES_TEXT_VALUATION_DECK], [LT_UPLOAD_DATES_TEXT_AS_ON, LT_UPLOAD_DATES_TEXT_AS_ON_DECK],
  [LT_UPLOAD_DATES_TEXT_SOME, LT_UPLOAD_DATES_TEXT_SOME_DECK],
]);
/** W-81: whether a mark carries a date (one test for every caller: a contributor's uploadMark, an export item's mark). */
export const markIsDated = (mark: string): boolean => mark !== LT_UPLOAD_CELL_NO_DATE;
const DATES_TEXT_ONE: Readonly<Record<UploadDateFrom | 'none', string>> = {
  none: LT_UPLOAD_DATES_TEXT, typed: LT_UPLOAD_DATES_TEXT_TYPED, valuation: LT_UPLOAD_DATES_TEXT_VALUATION, 'as-on': LT_UPLOAD_DATES_TEXT_AS_ON,
};
/** W-81, W-95: section 4's dates sentence for a set of marks: all of one source (none dated, typed, the base file's Valuation
 * Date, the review's as-on date), that source's sentence; more than one source, the sentence that gives the rule. Undefined
 * without a mark. */
export function uploadDatesText(marks: readonly string[]): string | undefined {
  if (marks.length === 0) return undefined;
  const sources = new Set(marks.map((m) => uploadMarkSource(m) ?? 'none'));
  return sources.size === 1 ? DATES_TEXT_ONE[[...sources][0]!] : LT_UPLOAD_DATES_TEXT_SOME;
}
/** W-81: the "Data dates" sentence of section 4's holdings block when a holding reads a date typed for the uploaded statement
 * (the screen's LT_DATES_TEXT says only the equity analytics record one, untrue then). Wording a default awaiting the owner. */
export const LT_DATES_TEXT_TYPED = 'Data dates: the equity analytics record one, and a holding read from the client statement uploaded in section 1 shows the date the analyst typed for that statement. The hybrid and debt analytics and the stock reference record none, so their holdings show "not recorded"; no other date stands in for theirs.';
/** W-95: the "Data dates" sentence when a holding read from the uploaded statement carries a date the analyst did not type (the
 * base file's latest Valuation Date or the review's as-on date): true of every dated mark. Wording a default. */
export const LT_DATES_TEXT_UPLOAD = 'Data dates: the equity analytics record one, and a holding read from the client statement uploaded in section 1 shows the date beside its mark: the date the analyst typed for that statement, else the latest Valuation Date in the base file, else the review\'s as-on date. The hybrid and debt analytics and the stock reference record none, so their holdings show "not recorded"; no other date stands in for theirs.';

/** W-114 (W-106 review F1): the providers whose contributors' dates the equity heading below names (the equity analytics and
 * the uploaded statement); a date of any other provider is never named there. The workbook's Equity Analytics sheet dates its
 * Market cap and Sector rows from this same set (exports/xlsx/sheets/equity-analytics.ts commonAsOn), so its As On cell can
 * never print a date the heading beside it does not state. */
export const LT_DATED_PROVIDERS: ReadonlySet<LookthroughProvider> = new Set<LookthroughProvider>(['equity-vendor', 'soa-upload']);

/** W-29b (review F3): the one recorded date, in the heading of the equity look-through: the equity analytics' own (the date of
 * each contributor read from them), never lent to the hybrid or debt analytics or the stock reference, which record none.
 * W-81: a holding read from the uploaded statement with the date the analyst typed adds that date, said as typed; without one
 * the heading is exactly as before (wording a default awaiting the owner). W-95: a date the analyst did not type is said as what
 * it is (the base file's latest Valuation Date, the review's as-on date), from the source of the mark's date. */
function asOnHeading(contributors: readonly LtContributor[]): string {
  // W-114 (W-106 review F1): only the providers of LT_DATED_PROVIDERS are dated here; the workbook's As On reads the same set
  const named = contributors.filter((c) => LT_DATED_PROVIDERS.has(c.provider) && c.asOnText !== null);
  const dates = [...new Set(named.filter((c) => c.provider === 'equity-vendor').map((c) => c.asOnText!))];
  const others = 'the hybrid and debt analytics and the stock reference record no date';
  // W-95: by the source of each mark's date, in the order typed, the base file's Valuation Date, the review's as-on date
  const ups: string[] = [];
  for (const [from, words] of [['typed', 'the date the analyst typed'], ['valuation', 'the latest Valuation Date in the base file'], ['as-on', 'the review\'s as-on date']] as const) {
    const ds = [...new Set(named.filter((c) => c.provider === 'soa-upload' && c.uploadMark !== undefined && uploadMarkSource(c.uploadMark) === from).map((c) => c.asOnText!))];
    if (ds.length > 0) ups.push(`the uploaded client statement as on ${ds.join(', ')}, ${words}`);
  }
  if (ups.length === 0) {
    return dates.length > 0 ? `Equity analytics as on ${dates.join(', ')}; ${others}`
      : `No holding here is read from the equity analytics, the only data with a recorded date; ${others}`;
  }
  const up = ups.join('; ');
  return dates.length > 0 ? `Equity analytics as on ${dates.join(', ')}; ${up}; ${others}`
    : `No holding here is read from the equity analytics; ${up}; ${others}`;
}
/** W-81: the upload sentences of the equity view: none without a marked holding; the dates sentence of the marks; and, when a
 * mark carries a typed date, the "Data dates" sentence that says so (absent otherwise, so the view is as before). */
function uploadNotesOf(contributors: readonly LtContributor[]): { uploadNote?: string; datesNote?: string } {
  const marks = contributors.flatMap((c) => (c.uploadMark === undefined ? [] : [c.uploadMark]));
  const uploadNote = uploadDatesText(marks);
  if (uploadNote === undefined) return {};
  // W-95: the typed sentence only when every dated mark is typed; else the one true of every source
  const dated = marks.filter(markIsDated);
  if (dated.length === 0) return { uploadNote };
  return { uploadNote, datesNote: dated.every((m) => uploadMarkSource(m) === 'typed') ? LT_DATES_TEXT_TYPED : LT_DATES_TEXT_UPLOAD };
}
const notesOf = (ctx: Ctx): Note[] => [...ctx.notes].map(([id, text]) => ({ id, text }));

/** One series as a table with its notes, for a slide or a sheet that shows a single series. */
export function lookthroughTable(s: LookthroughSeries, exposure: Value<number>, o: LookthroughViewOptions, what: string): { table: LtTable; notes: Note[] } {
  const ctx = context(o);
  const t = table(ctx, `lt.${s.dimension}`, s, exposure, what);
  return { table: t, notes: notesOf(ctx) };
}

/** W-29b (review B2): what the market cap, sector and company shares are shares of. */
export const LT_MIX_SHARE_OF = 'shares of the gross equity looked through';

/** The sentence beside the mix tables, worded from the engine's coverage (`by`): whole, or the part, by value or by number. `cash`: the
 * cash of arbitrage funds is in the base (CR-0076). */
function mixText(c: LtCoverage, cov: number | null, deck = false, cash = false): string {
  const and = cash ? ' and the cash of arbitrage funds' : '';
  if (c.share.value.kind === 'missing') return `No share: ${c.text.charAt(0).toLowerCase()}${c.text.slice(1)}.`;
  const how = c.by === 'holdings' ? `${c.text} by number of holdings (a holding has a negative value)` : `${c.text} by market value`;
  if (cov !== null && cov >= 1) return `Shares of the gross equity looked through${and}; every holding that belongs to the equity look-through is in it: coverage ${how}.`;
  /* W-163 (D189 U8): on a client slide "portfolio" for "scope" */
  return `Shares of the gross equity that could be looked through${and}, not of the ${deck ? 'portfolio' : 'scope'}'s whole equity: coverage ${how}. p marks these shares.`;
}

/** W-42 (item 2): what each kind of line left out of the ranking is, and its standing: the owner's ruling of 4 Dec 2026 ("Never
 * rank it") for the source's catch-all sector lines and ("Yes, never rank those either") for not-given and zero-or-negative lines;
 * a default not yet confirmed by the owner only for a company line that names no company. */
const NOT_RANKED_WORDS: Record<'sector' | 'company', Record<NotRankedWhy, { one: string; many: string; ruled: boolean }>> = {
  sector: {
    'catch-all': { one: 'a catch-all line of the source', many: 'catch-all lines of the source', ruled: true },
    'not-given': { one: 'shares whose sector the source does not give', many: 'shares whose sector the source does not give', ruled: true },
    'not-positive': { one: 'a line of 0 or below', many: 'lines of 0 or below', ruled: true },
  },
  company: {
    'catch-all': { one: 'a line that names no company', many: 'lines that name no company', ruled: false },
    'not-given': { one: 'a line that names no company', many: 'lines that name no company', ruled: false },
    'not-positive': { one: 'a line of 0 or below', many: 'lines of 0 or below', ruled: true },
  },
};
/** W-42: the standing of each kind, said once after the lines. */
export const LT_NOT_RANKED_RULED = 'The source\'s catch-all sector lines ("Others", "Miscellaneous") are never ranked.';
/** W-52: the owner's ruling of 4 Dec 2026 ("Yes, never rank those either"): the line for shares whose sector is not given and
 * lines of 0 or below stay in the table and the total and are never ranked; said by the ruling, no default mark. */
export const LT_NOT_RANKED_RULED_MORE: Record<'not-given' | 'not-positive', string> = {
  'not-given': 'The line for shares whose sector the source does not give is never ranked.',
  'not-positive': 'Lines of 0 or below are never ranked.',
};
const DEFAULT_WORDS: Record<NotRankedWhy, string> = {
  'catch-all': 'lines that name no company', 'not-given': 'the line for shares whose sector the source does not give', 'not-positive': 'lines of 0 or below',
};

/**
 * W-39 (review V-34b FU2): the sentence beside a table that names the lines of its series left out of the ranking of the largest,
 * each with its share; null when there is none. W-42 (review V-35): the lines are the engine's (`top.notRanked`, equity.ts topOf),
 * never classified here again; every such line of the series is named, also one folded into the table's "Other ..." row (item 8),
 * and it says where it is. Sectors: the ranking is the top three on this screen. Companies (review V-36 F4): this screen shows no
 * ranking of companies, so the sentence names the figure that leaves them out, the top 10 companies of the observations. The
 * standing of each kind is said: the owner's ruling, except the company line that names no company, a default.
 */
/** W-115b (D126 (4)): the lines left out of the ranking, each "<label> <share> (<kind>)", without where the table places them. */
function notRankedParts(s: LookthroughSeries, top: EquityTopShare, what: 'sector' | 'company'): string[] {
  const byKey = new Map(s.lines.map((l) => [l.key, l] as const));
  const left = top.notRanked.filter((x) => byKey.has(x.key));
  const words = NOT_RANKED_WORDS[what];
  const parts: string[] = [];
  for (const why of ['catch-all', 'not-given', 'not-positive'] as NotRankedWhy[]) {
    const ls = left.filter((x) => x.why === why).map((x) => byKey.get(x.key)!);
    if (ls.length > 0) parts.push(`${ls.map((l) => `${plainText(l.label)} ${displayPct(l.pct).text}`).join('; ')} (${ls.length === 1 ? words[why].one : words[why].many})`);
  }
  return parts;
}

function notRankedText(s: LookthroughSeries, top: EquityTopShare, what: 'sector' | 'company', deck = false): string | null {
  const byKey = new Map(s.lines.map((l) => [l.key, l] as const));
  const left = top.notRanked.filter((x) => byKey.has(x.key));
  if (left.length === 0) return null;
  const foldedRow = s.shown.find((l) => l.kind === 'folded');
  const folded = new Set(s.folded?.keys ?? []);
  const anyFolded = foldedRow !== undefined && left.some((x) => folded.has(x.key));
  const words = NOT_RANKED_WORDS[what];
  const order: NotRankedWhy[] = ['catch-all', 'not-given', 'not-positive'];
  const parts: string[] = [];
  for (const why of order) {
    const ls = left.filter((x) => x.why === why).map((x) => byKey.get(x.key)!);
    if (ls.length === 0) continue;
    const named = ls.map((l) => `${plainText(l.label)} ${displayPct(l.pct).text}${anyFolded && folded.has(l.key) ? `, inside the row ${plainText(foldedRow!.label)}` : ''}`);
    parts.push(`${named.join('; ')} (${ls.length === 1 ? words[why].one : words[why].many})`);
  }
  const where = anyFolded ? `in the total and in the table, as a row of its own or inside the row ${plainText(foldedRow!.label)}` : 'in the table and in the total';
  // W-115b: on the client deck the company lead has no screen pointer (AFTER 6, D113's words) and the standing sentences have no
  // ruling's date and no working mark (D103 E11; the ticket's R14: only the ruled sentences stay)
  const lead = what === 'sector'
    ? `Not counted among the largest sectors (the top sectors together above), though ${where}`
    : deck ? `${LT_DECK.companiesLead} ${where}`
      : `Left out of the top 10 companies figure the observations use (this screen lists the company lines in its table and shows no top 10 companies figure), though ${where}`;
  const kinds = [...new Set(left.map((x) => x.why))];
  const ruled = kinds.filter((k) => words[k].ruled);
  const defaults = kinds.filter((k) => !words[k].ruled).map((k) => DEFAULT_WORDS[k]);
  const ruledText = (k: NotRankedWhy): string => (deck
    ? (k === 'catch-all' ? LT_DECK.notRankedRuled : LT_DECK.notRankedRuledMore[k as 'not-given' | 'not-positive'])
    : (k === 'catch-all' ? LT_NOT_RANKED_RULED : LT_NOT_RANKED_RULED_MORE[k as 'not-given' | 'not-positive']));
  const standing = [
    ...ruled.map(ruledText),
    defaults.length > 0 && !deck ? `The ranking leaves out ${defaults.join(' and ')}.` : '',
  ].filter((x) => x !== '').join(' ');
  return `${lead}: ${parts.join('; ')}.${standing === '' ? '' : ` ${standing}`}`;
}

/** W-107b (decision D4, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; ticket check 9
 * amendment 7): the engine's top 10 company share as a figure, in a context of its OWN (context(o, scope), so a reason naming a
 * holding of negative value keeps its tail): a missing figure's status and "Why a dash" notes stay in `notes` here and never
 * enter the equity view-model's notes. */
function topTenOf(scope: ScopeLookthrough, o: LookthroughViewOptions): EquityVM['topTen'] {
  const ctx = context(o, scope);
  const t = scope.equity.top10;
  const figure = fig(ctx, 'lt.equity.top10', t.pct, 'pct');
  return { figure, count: t.n, notes: notesOf(ctx) };
}

/** CR-0076: the same scope with the shares alone as its equity look-through; null where its equity has no cash of arbitrage funds. */
function scopeOnShares({ arbitrage, ...scope }: ScopeLookthrough): ScopeLookthrough | null {
  return arbitrage?.sharesAlone ? { ...scope, equity: arbitrage.sharesAlone } : null;
}

/** The equity look-through of one scope. */
export function equityVM(scope: ScopeLookthrough, o: LookthroughViewOptions): EquityVM {
  const alone = scopeOnShares(scope);
  const ctx = context(o, scope);
  const e = scope.equity;
  const base = block(ctx, 'equity', e);
  const arbitrage = arbitrageOf(ctx, scope), cash = !!arbitrage?.note; // CR-0076
  const whole = note(ctx, 'lt-default-whole', LT_NOTES.whole);
  const q50 = note(ctx, 'lt-default-q50', hedgedNote(arbitrage));
  const eff = (id: string, label: string, a: EquityAmount, flags: RowFlag[], extra: string[]): LtRow =>
    row(ctx, `lt.equity.effective.${id}`, label, 'component', a.cr, a.pctOfCmv, flags, extra);
  const net = e.effective.net;
  const a = scope.allocation;
  const netFlags: RowFlag[] = ['default', ...(a.netBelowZero.length > 0 ? ['net-below-zero' as const] : [])];
  const netNotes = [whole, q50, ...netBelowZeroNote(ctx, a.netBelowZero), ...floorNote(ctx, a.arbitrageFloor.holdingIds)];
  const basis = note(ctx, 'lt-basis-gross', cash ? LT_ARBITRAGE.basisGross : LT_NOTES.basisGross);
  const floored = a.arbitrageFloor.holdingIds.length > 0;
  const hedgedFloor = floored ? [note(ctx, 'lt-hedged-floor', LT_NOTES.hedgedFloor)] : [];
  /* W-29b (review B2): the mix tables are shares of the equity looked through; below whole coverage they carry the p mark */
  const cov = e.coverage.share.kind === 'value' ? e.coverage.share.v : null;
  const effective = [
    eff('gross', 'Effective equity, gross', e.effective.gross, ['default'], [whole]),
    eff('hedged', 'Hedged', e.effective.hedged, ['default'], [whole, q50, ...hedgedFloor]),
    eff('net', 'Effective equity, net', net, netFlags, netNotes),
    ...(floored ? [eff('netUnfloored', 'Effective equity, net before the floor of arbitrage schemes', e.effective.netUnfloored, ['default'], [whole, q50, floorNote(ctx, a.arbitrageFloor.holdingIds)[0]!, ...hedgedFloor])] : []),
  ];
  /* W-29b (review F1): the engine's reasons for the dashes of the headline, to print beside it */
  const whyIds = [...new Set(effective.flatMap((r) => [...r.cr.notes, ...r.pct.notes]).filter((id) => id.startsWith('lt-why-')))];
  const positions = ctx.deck ? LT_DECK.positions : LT_NOTES.positions;
  return {
    unit: o.unit,
    ...base,
    ...(cash ? { contributorsShareOf: LT_ARBITRAGE.contributors } : {}),
    effective,
    why: whyIds.map((id) => ctx.notes.get(id)!),
    asOn: asOnHeading(base.contributors),
    ...uploadNotesOf(base.contributors), // W-63b F1; W-81: the sentence follows the marks (a typed date or none)
    basisNote: basis,
    mix: { shareOf: cash ? LT_ARBITRAGE.mix : LT_MIX_SHARE_OF, text: mixText(base.coverage, cov, ctx.deck, cash) },
    ...(arbitrage ? { arbitrage } : {}),
    ...(alone ? { shares: equityVM(alone, o) } : {}),
    marketCap: table(ctx, 'lt.equity.marketCap', e.marketCap, e.exposure, 'class', [basis], true, cov),
    sectors: table(ctx, 'lt.equity.sectors', e.sectors, e.exposure, 'sector', [basis], true, cov),
    /* W-39 (review V-34b FU2): the engine's observation figure itself (equity.ts topOf: catch-all lines and lines of 0 or below
       in the base, never ranked; its coverage mark included), so the screen equals it to the last digit */
    topThreeSectors: fig(ctx, 'lt.equity.sectors.top3', e.sectorTop3.pct, 'pct'),
    /* W-42 (review V-35, V-36 F1, F2): the engine's count, keys and lines left out (equity.ts topOf), never the rule again */
    topThreeLabel: topThreeLabel(e.sectorTop3.n, e.sectorTop3.notRanked.length,
      e.sectorTop3.keys.map((k) => plainText(e.sectors.lines.find((l) => l.key === k)?.label ?? k)), ctx.deck),
    sectorsNotRanked: notRankedText(e.sectors, e.sectorTop3, 'sector', ctx.deck),
    companiesNotRanked: notRankedText(e.companies, e.top10, 'company', ctx.deck),
    ...(ctx.deck ? { sectorsNotRankedParts: notRankedParts(e.sectors, e.sectorTop3, 'sector') } : {}),
    topTen: topTenOf(scope, o),
    companies: table(ctx, 'lt.equity.companies', e.companies, e.exposure, 'company', [basis], true, cov),
    /* W-29: by row key, as EquityVM.companyMarketCap says (the engine keys it by company), so a screen looks it up directly */
    companyMarketCap: Object.fromEntries(e.companies.shown.filter((l) => l.kind === 'component' && e.companyMarketCap[l.key] !== undefined)
      .map((l) => [`lt.equity.companies.${l.key}`, e.companyMarketCap[l.key]!])),
    positions: {
      label: LT_POSITIONS_LABEL,
      total: fig(ctx, 'lt.equity.positions.total', e.positions.total, 'count', [note(ctx, 'lt-positions', cash ? `${positions} ${LT_ARBITRAGE.positions}` : positions)]),
      unique: fig(ctx, 'lt.equity.positions.unique', e.positions.unique, 'count'),
      byName: fig(ctx, 'lt.equity.positions.byName', e.positions.byName, 'count'),
    },
    notes: notesOf(ctx),
  };
}

/** The debt look-through of one scope. */
export function debtVM(scope: ScopeLookthrough, o: LookthroughViewOptions): DebtVM {
  const ctx = context(o, scope);
  const d = scope.debt;
  const base = block(ctx, 'debt', d);
  const arbitrage = arbitrageOf(ctx, scope), split = new Set((scope.arbitrage?.funds ?? []).map((f) => f.holdingId)); // CR-0076
  const bk = d.buckets;
  // W-115b: on the client deck neither note is printed (D27e; D27f SETTLED)
  const q46 = bk.map.approved === null && !ctx.deck ? [note(ctx, 'lt-default-q46', LT_NOTES.q46)] : [];
  const q47 = ctx.deck ? [] : [note(ctx, 'lt-default-q47', LT_NOTES.q47)];
  /* W-29 (review F1): the debt exposure is the vendor's sleeve; the allocation's line differs by the floor and the flag */
  const al = scope.allocation;
  /* W-33 (review V-26 F5): the old note lt-debt-vs-allocation is not printed here any more: the reconcile table and its
     sentence (vsAllocation) say the same, with the negative cash netting */
  const flags: RowFlag[] = bk.map.approved === null ? ['default'] : [];
  const asLine = (l: RatingBucketLine): LookthroughLine => ({ key: l.id, label: l.label, kind: 'component', cr: l.cr, pct: l.pct });
  const lines: LookthroughLine[] = [...bk.buckets.map(asLine), ...bk.beside.map(asLine)];
  if (bk.unmapped) lines.push({ key: 'unmapped', label: 'Rating label not in the map', kind: 'component', cr: bk.unmapped.cr, pct: bk.unmapped.pct });
  if (bk.notRated) lines.push({ key: 'not-rated', label: 'No rating line in the source', kind: 'not-itemised', cr: bk.notRated.cr, pct: bk.notRated.pct });
  const rows = d.exposure.kind === 'value' ? lines.map((l) => row(ctx, `lt.debt.buckets.${l.key}`, l.label, l.kind, l.cr, l.pct, flags, q46)) : [];
  /* W-32: the owner's rulings of 3 Dec 2026 on a hybrid scheme's debt and cash, said where a hybrid record adds to the debt. CR-0076: an
     arbitrage fund counted in its two parts adds no cash */
  const hybridCash = base.contributors.some((c) => c.provider === 'hybrid-vendor' && !split.has(c.holdingId)) ? [note(ctx, 'lt-debt-hybrid-cash', ctx.deck ? LT_DECK.hybridCash : LT_DEBT_RECONCILE.hybridCash)] : [];
  /* W-32: each weighted figure states its coverage and the basis of its weights; a partial figure carries the p mark (fig) */
  const avg = (id: string, a: DebtLookthrough['ytm'], kind: Kind): LtDebtAverage => {
    /* W-33 (review V-26 F1): a fund with the figure that the debt look-through leaves out makes the figure partial too: the
       engine's looked-through share is carried on the value (the lower of the two), never computed here */
    const lt = a.outside.lookedThrough;
    const ltPart = lt.kind === 'value' && lt.v < 1;
    const own = a.value.kind === 'value' ? a.value.coverage : undefined;
    const value: Value<number> = ltPart && a.value.kind === 'value' ? { ...a.value, coverage: own === undefined ? lt.v : Math.min(own, lt.v) } : a.value;
    const figure = fig(ctx, `lt.debt.${id}`, value, kind);
    /* CR-0017: how many funds of each kind the figure covers */
    const hybrids = a.hybridIncluded + a.hybridExcluded;
    const text = `${a.included} of ${plural(a.included + a.excluded, 'pure debt fund', 'pure debt funds')}${hybrids > 0 ? ` and ${a.hybridIncluded} of ${plural(hybrids, 'hybrid fund', 'hybrid funds')}` : ''}`;
    const n = a.included + a.hybridIncluded;
    const verb = n === 1 ? 'has' : 'have';
    const weights = hybrids > 0 ? 'the market value of those pure debt funds and the debt share of those hybrid funds' : 'the market value of those funds';
    const part = a.value.kind === 'value' && own !== undefined && own < 1
      ? `; ${n === 1 ? 'it holds' : 'they hold'} ${fig(ctx, `lt.debt.${id}.coverage`, { kind: 'value', v: own, unit: 'ratio', prov: a.value.prov }, 'ratio').display.text} of ${weights}, so the figure is partial (p)` : '';
    const baseFig = fig(ctx, `lt.debt.${id}.base`, a.base, 'money');
    const rest = a.base.kind !== 'value' ? '' : hybrids > 0 ? ` It rests on ${baseFig.display.text} ${unitName(ctx.unit)}: ${weights}.`
      : ` It rests on ${baseFig.display.text} ${unitName(ctx.unit)} of market value of those funds, not on the debt looked through.`;
    const baseWords = a.base.kind === 'value' ? `that ${baseFig.display.text} ${unitName(ctx.unit)}` : weights;
    const out = ltPart
      /* W-37 (review V-28 F5): "of it" named, so that it cannot be read as the yield */
      ? ` Of ${baseWords}, ${fig(ctx, `lt.debt.${id}.outside`, a.outside.cr, 'money').display.text} ${unitName(ctx.unit)} is in funds the debt look-through leaves out (${a.outside.holdingIds.map((h) => ctx.label(h, null)).join('; ')}): ${fig(ctx, `lt.debt.${id}.lookedThrough`, lt, 'ratio').display.text} of ${baseWords} is looked through, so the figure is partial (p).`
      : '';
    return { figure, label: debtAverageLabel(id === 'ytm' ? 'Yield to maturity' : 'Modified duration', a.hybridIncluded > 0), text, base: baseFig, basis: `${ctx.deck ? LT_DEBT_AVERAGE_BASIS_DECK : LT_DEBT_AVERAGE_BASIS} ${text} ${verb} the figure${part}.${rest}${out}${arbitrage?.note && a.hybridIncluded > 0 ? ` ${LT_ARBITRAGE.average}` : ''}` };
  };
  /* CR-0040 (item 4) */
  const direct = d.issuerBase.directBonds;
  const hasDirect = direct.holdingIds.length > 0;
  /* CR-0068: why one issuer can show two shares: the ratings and the issuer types are of the debt looked through alone */
  const bonds = `${plural(direct.holdingIds.length, 'bond', 'bonds')} held directly (${displayMoney(direct.cr, ctx.unit).text} ${unitName(ctx.unit)}) that ${direct.holdingIds.length === 1 ? 'has' : 'have'} no rating or issuer type on file.`;
  return {
    unit: o.unit,
    ...base,
    ...(arbitrage ? { arbitrage } : {}),
    exposure: { ...base.exposure, notes: [...base.exposure.notes, ...hybridCash] },
    buckets: { dimension: 'rating-group', basis: 'debt-exposure', rows, total: rows.length > 0 ? totalRow(ctx, 'lt.debt.buckets.total', lines, d.exposure, q46) : null, foldNote: null, foldedRows: [] },
    bucketsOfCredit: d.exposure.kind === 'value' ? bk.buckets.map((l) => row(ctx, `lt.debt.bucketsOfCredit.${l.id}`, l.label, 'component', l.cr, l.pctOfCredit, flags, q46)) : [],
    inDefault: row(ctx, 'lt.debt.inDefault', inDefaultLabel(bk), 'component', bk.inDefault.cr, bk.inDefault.pct),
    ratingGroups: table(ctx, 'lt.debt.ratingGroups', d.ratingGroups, d.exposure, 'group'),
    ratings: table(ctx, 'lt.debt.ratings', d.ratings, d.exposure, 'rating', q47),
    sectors: table(ctx, 'lt.debt.sectors', d.sectors, d.exposure, 'sector', q47),
    issuers: table(ctx, 'lt.debt.issuers', d.issuers, d.issuerBase.exposure, 'issuer', q47),
    issuersOf: hasDirect ? 'the debt looked through and the bonds held directly' : 'the debt looked through',
    directBonds: hasDirect ? `The issuer shares are of ${d.ratings.shown.length > 0 ? 'a larger total, with ' : ''}${bonds}` : null,
    ytm: avg('ytm', d.ytm, 'pct'),
    modifiedDuration: avg('modifiedDuration', d.modifiedDuration, 'years'),
    asOn: debtAsOn(o.mfAsOn),
    vsAllocation: vsAllocationOf(ctx, d.exposure, al),
    notes: notesOf(ctx),
  };
}

/** W-33 (review V-26 F7): the in-default line names the bucket or buckets it sits in (the engine's places, the map's labels). */
function inDefaultLabel(bk: ScopeLookthrough['debt']['buckets']): string {
  const names = bk.inDefault.places.map((id) => [...bk.buckets, ...bk.beside].find((l) => l.id === id)?.label ?? id);
  return names.length === 0 ? 'Of which in default' : `Of which in default, inside ${names.length === 1 ? 'the bucket' : 'the buckets'} ${names.join(' and ')}`;
}

/** W-33 (review V-26 F2): what the yield is. The wording is a DEFAULT AWAITING THE OWNER (marked on screen). */
export const LT_DEBT_YTM_MEANING = 'Yield to maturity is the funds\' portfolio yield as the MF Monitor gives it, not a return of the holdings.';

/** CR-0036 (item 12): the two averages are named with their basis wherever they print: the debt funds, and the debt part of the
 * hybrid funds where a hybrid fund counts in them. */
export const debtAverageLabel = (name: 'Yield to maturity' | 'Modified duration', hybrids: boolean): string =>
  `${name}${name === 'Modified duration' ? ' in years' : ''} (${hybrids ? 'debt funds and the debt part of hybrid funds' : 'debt funds'})`;

/** W-32: the basis of the weights of the yield and the duration (engine/lookthrough/debt.ts debtAverages). */
export const LT_DEBT_AVERAGE_BASIS = 'Weighted by debt exposure over the scope\'s pure debt mutual funds, at their market value, and its hybrid mutual funds, at their debt share (shares held against futures, bonds and other holdings are not in it):';
/** W-163 (D189 U8): the same basis as a client slide prints it. */
export const LT_DEBT_AVERAGE_BASIS_DECK = 'Weighted by debt exposure over the portfolio\'s pure debt mutual funds, at their market value, and its hybrid mutual funds, at their debt share (shares held against futures, bonds and other holdings are not in it):';
/** W-32: the debt block records no date of its own; the yield and the duration carry the MF Monitor's. */
export const LT_DEBT_NO_DATE = 'The debt and hybrid analytics record no date of their own, and no other date stands in for theirs';
function debtAsOn(mf: Value<DayNumber> | undefined): string {
  const yd = mf && mf.kind === 'value' ? `yield and duration are from the MF Monitor as on ${formatDay(mf.v)}`
    : `yield and duration are from the MF Monitor, which records no date here${mf && mf.kind === 'missing' ? ` (${plainText(mf.reason)})` : ''}`;
  return `${LT_DEBT_NO_DATE}; ${yd}`;
}

/** W-32 (part 1 f): the sentences of the reconciliation of the debt exposure with the allocation's Debt and cash line. */
export const LT_DEBT_RECONCILE = {
  same: 'The debt look-through and the allocation\'s Debt and cash line are the same figure here.',
  differ: 'Both figures are shown. The debt look-through is the debt and cash the source lists for each scheme (net of negative cash where the vendor\'s rows give it); the allocation\'s Debt and cash line is that, less the floor of arbitrage schemes and with the equity of arbitrage schemes hedged by the arbitrage flag (by category or by name) added. The lines between them are the engine\'s figures and add up from one to the other.',
  hybridCash: 'A hybrid scheme\'s debt and cash is net of the negative cash rows the vendor lists for it, where it lists them.',
  flag: 'The equity of an arbitrage scheme whose vendor rows list no futures legs counts inside debt and cash: it is taken as hedged whole, net equity 0.',
} as const;

/** CR-0076: the sentence where the debt look-through leaves the cash of arbitrage funds out; `held`: a fund counted as held is beside them,
 * with the floor or the flag of the rulings of 3 and 4 Dec 2026. */
const reconcileWithCash = (held: boolean): string => 'Both figures are shown. The debt look-through is the debt and cash the source lists for each scheme (net of negative cash where the vendor\'s rows give it), an arbitrage fund without its cash; '
  + `the allocation's Debt and cash line is that with the cash of arbitrage funds added (their hedged shares and their cash)${held ? ', less the floor of arbitrage schemes and with the equity of arbitrage schemes hedged by the arbitrage flag (by category or by name) added' : ''}. `
  + 'The lines between them are the engine\'s figures and add up from one to the other.';

function vsAllocationOf(ctx: Ctx, exposure: Value<number>, al: LookthroughAllocation): DebtVM['vsAllocation'] {
  const r = debtToAllocation(exposure, al);
  const k = 'lt.debt.vsAllocation';
  const nonZero = (x: Value<number>): boolean => x.kind === 'missing' || x.v !== 0;
  const between: LtCrLine[] = [];
  if (nonZero(r.floor)) between.push({ key: `${k}.floor`, label: 'Taken off: the floor of arbitrage schemes at net equity 0', cr: fig(ctx, `${k}.floor.cr`, r.floor, 'money', floorNote(ctx, al.arbitrageFloor.holdingIds)) });
  if (nonZero(r.flag)) between.push({ key: `${k}.flag`, label: 'Added: equity of arbitrage schemes hedged by the arbitrage flag (by category or by name), no futures legs listed', cr: fig(ctx, `${k}.flag.cr`, r.flag, 'money', [note(ctx, 'lt-debt-flag', LT_DEBT_RECONCILE.flag)]) });
  const cash = r.cash !== undefined && nonZero(r.cash) ? r.cash : null; // CR-0076
  if (cash) between.push({ key: `${k}.cash`, label: LT_ARBITRAGE.added, cr: fig(ctx, `${k}.cash.cr`, cash, 'money') });
  if (nonZero(r.other)) between.push({ key: `${k}.other`, label: 'Added: debt and cash of holdings outside the debt look-through (a value of zero or below)', cr: fig(ctx, `${k}.other.cr`, r.other, 'money') });
  const same = between.length === 0;
  /* W-33 (review V-26 F3): the lines are rounded one by one; when the printed lines do not add up to the printed line (a
     comparison of printed texts, as totalRow makes), the rounding note is said */
  const printed = (x: Value<number>): number => {
    const v = scaleMoney(x, ctx.unit);
    return v.kind === 'value' ? displayRounded(v.v) : Number.NaN;
  };
  let sum = printed(r.exposure);
  if (nonZero(r.floor)) sum -= printed(r.floor);
  if (nonZero(r.flag)) sum += printed(r.flag);
  if (cash) sum += printed(cash);
  if (nonZero(r.other)) sum += printed(r.other);
  const lineP = printed(r.line);
  const rounding = Number.isFinite(sum) && Number.isFinite(lineP) && displayRounded(sum) !== lineP;
  const lineNotes = rounding ? [note(ctx, 'lt-rounding', LT_NOTES.rounding)] : [];
  return {
    rounding: rounding ? LT_NOTES.rounding : null,
    lines: [
      { key: `${k}.exposure`, label: `Debt look-through: the debt and cash the source lists${cash ? ', without the cash of arbitrage funds' : ''}`, cr: fig(ctx, `${k}.exposure.cr`, r.exposure, 'money') },
      ...between,
      { key: `${k}.line`, label: 'Debt and cash in the market value split (the allocation)', cr: fig(ctx, `${k}.line.cr`, r.line, 'money', lineNotes) },
    ],
    text: same ? LT_DEBT_RECONCILE.same : cash ? reconcileWithCash(nonZero(r.floor) || nonZero(r.flag)) : LT_DEBT_RECONCILE.differ,
    same,
  };
}
type DebtLookthrough = ScopeLookthrough['debt'];

/** The scope's market value split by look-through, net equity in the sum and gross beside it. */
export function allocationVM(scope: ScopeLookthrough, o: LookthroughViewOptions): AllocationVM {
  const ctx = context(o, scope);
  const a = scope.allocation;
  const names = (ids: readonly HoldingId[]): string => ids.map((id) => ctx.label(id, null)).join('; ');
  const arbitrage = arbitrageOf(ctx, scope); // CR-0076
  const q50 = note(ctx, 'lt-default-q50', hedgedNote(arbitrage));
  const excessNotes: string[] = [];
  const excessFlags: RowFlag[] = [];
  if (a.excess.holdingIds.length > 0) {
    excessFlags.push('excess');
    const n = plural(a.excess.holdingIds.length, 'hybrid record counts', 'hybrid records count');
    excessNotes.push(a.excess.treatment === 'withheld'
      ? note(ctx, 'lt-excess-withheld', `${n} equity and debt above the value held: the shares are withheld until a rule for it is set.`)
      : note(ctx, 'lt-excess-flagged', `${n} equity and debt above the value held: ${names(a.excess.holdingIds)}.`));
  }
  const netNotes = [q50, ...netBelowZeroNote(ctx, a.netBelowZero), ...floorNote(ctx, a.arbitrageFloor.holdingIds)];
  const netFlags: RowFlag[] = ['default', ...excessFlags];
  if (a.netBelowZero.length > 0) netFlags.push('net-below-zero');
  /* the owner's ruling of 3 Dec 2026: the equity the arbitrage flag hedges is shown "As debt and cash", inside the debt line */
  const debtNotes = a.flagHedged.holdingIds.length > 0
    ? [note(ctx, 'lt-flag-as-debt', `Debt and cash includes ${displayMoney(a.flagHedged.cr, ctx.unit).text} ${unitName(ctx.unit)} of equity of ${plural(a.flagHedged.holdingIds.length, 'arbitrage scheme', 'arbitrage schemes')} hedged by the arbitrage flag (by category or by name), no legs listed, shown as debt and cash.`)]
    : [];
  const r = (id: string, label: string, x: EquityAmount, flags: RowFlag[] = [], extra: string[] = []): LtRow =>
    row(ctx, `lt.allocation.${id}`, label, 'allocation', x.cr, x.pctOfCmv, [...flags, ...excessFlags.filter((f) => !flags.includes(f))], [...extra, ...excessNotes]);
  /* CR-0076 (D506): the line itself is as it was; what the owner's rule calls cash is named under it, and is in no sum of the lines */
  const ofWhich: LtRow | null = a.arbitrageCash && !(a.arbitrageCash.cr.kind === 'value' && a.arbitrageCash.cr.v === 0) ? { ...r('arbitrageCash', LT_ARBITRAGE.ofWhich, a.arbitrageCash), kind: 'of-which' } : null;
  const rows = [
    r('netEquity', 'Equity, net', a.netEquity, netFlags, netNotes),
    /* W-42, W-52: the floor's offset and which schemes count as arbitrage are the owner's rulings of 4 Dec 2026; the line rests on a default only for the flag (Q-50) */
    { ...r('debt', 'Debt and cash', a.debt, a.flagHedged.holdingIds.length > 0 ? ['default'] : [], [...debtNotes, ...floorNote(ctx, a.arbitrageFloor.holdingIds)]), ...(ofWhich ? { ofWhich } : {}) },
    r('otherDerivatives', 'Other derivatives (swaps and others)', a.otherDerivatives),
    r('notLookedThrough', 'Not looked through', a.notLookedThrough),
    ...(a.excess.holdingIds.length > 0 ? [r('excess', 'Counted above the value held', a.excess)] : []),
  ];
  const lines: LookthroughLine[] = rows.map((x) => ({ key: x.key, label: x.label, kind: 'component', cr: x.cr.value, pct: x.pct.value }));
  const gross = note(ctx, 'lt-gross-beside', LT_NOTES.grossBeside);
  const total = r('total', 'Total', a.total);
  if (a.total.pctOfCmv.kind === 'value' && lines.every((l) => l.pct.kind === 'value')) {
    let printed = 0;
    for (const l of lines) printed += displayRounded((l.pct as { v: number }).v);
    if (displayRounded(printed) !== displayRounded(a.total.pctOfCmv.v)) {
      const id = note(ctx, 'lt-rounding', LT_NOTES.rounding);
      total.pct.notes.push(id);
    }
  }
  return {
    unit: o.unit,
    rows,
    total: { ...total, kind: 'total' },
    beside: [
      r('grossEquity', 'Equity, gross', a.grossEquity, ['default'], [gross]),
      r('shortFutures', 'Short futures', a.shortFutures, [], [gross]),
      r('soldOptions', 'Sold options', a.soldOptions, [], [gross]),
      ...(a.arbitrageFloor.holdingIds.length > 0 ? [r('netEquityUnfloored', 'Equity, net before the floor of arbitrage schemes', a.netEquityUnfloored, ['default'], [gross, ...floorNote(ctx, a.arbitrageFloor.holdingIds)])] : []),
    ],
    leftOut: leftOutVM(ctx, a),
    notes: notesOf(ctx),
  };
}

/** The sentence when nothing is behind the "Not looked through" line (W-29b, review B1). */
export const LT_NONE_LEFT_OUT = 'No holding is left out.';

/** W-29b (review B1): every holding behind the "Not looked through" line, by design or for want of data, whatever sleeve the
 * engine filed its exclusion under (a gold bond the base file calls Debt is under debt), with the engine's reasons; the
 * holdings together, the unexplained rest and the line itself, each the engine's figure. */
function leftOutVM(ctx: Ctx, a: LookthroughAllocation): LtLeftOutVM {
  const by = a.notLookedThroughBy;
  const items: LtLeftOut[] = by.leftOut.holdings.map((x, i) => ({
    holdingId: x.holdingId, label: ctx.label(x.holdingId, null),
    kind: x.exclusions.every((e) => exclusionKind(e.code, e.cmv) === 'by-design') ? 'by-design' : 'no-data',
    reasons: x.exclusions.map((e) => e.reason),
    cr: fig(ctx, `lt.allocation.leftOut.${i}.cr`, x.cr, 'money'), pct: fig(ctx, `lt.allocation.leftOut.${i}.pct`, x.pctOfCmv, 'pct'),
  }));
  /* the engine names a record in `unexplained` only for a part above floating-point noise (figures.ts NOISE_CR) */
  const nothingElse = by.unexplained.holdingIds.length === 0;
  return {
    byDesign: items.filter((x) => x.kind === 'by-design'),
    noData: items.filter((x) => x.kind === 'no-data'),
    leftOutTotal: items.length > 0 ? row(ctx, 'lt.allocation.leftOut.total', 'Holdings left out, together', 'total', by.leftOut.cr, by.leftOut.pctOfCmv) : null,
    unexplained: nothingElse ? null : {
      row: row(ctx, 'lt.allocation.leftOut.unexplained', 'Part of looked-through records their weights do not explain', 'component', by.unexplained.cr, by.unexplained.pctOfCmv),
      names: by.unexplained.holdingIds.map((id) => ctx.label(id, null)).join('; '),
    },
    line: row(ctx, 'lt.allocation.leftOut.line', 'Not looked through', 'total', a.notLookedThrough.cr, a.notLookedThrough.pctOfCmv),
    none: items.length === 0 && nothingElse ? LT_NONE_LEFT_OUT : null,
  };
}
