// Portfolio Quants, reduced (C-20a; parity row E-132; ticket C-20a with the binding amendments of ticket check 24
// and check 25 W-149 amendment 5). The Moderator's decisions D131 (Set 47), D134 (Set 50) and D135 (Set 51), each under
// the owner's delegation of 10 Dec 2026 (he can overturn them), say what it shows: the number of funds, the weighted 3Y
// and 5Y returns, and one row per category with funds, share of the mutual fund book and 1Y / 3Y / 5Y returns; no score,
// rank, risk ratio, rolling return or index-overlap figure anywhere (D131 (1)).
//
// Pure. ONE object for the screen (section 5) and, later, the slide (C-20b): every figure is the engine's
// (engine/returns/quants.ts portfolioQuants over section 3's own selection, observations-vm.ts scopeHoldingsOf), turned into
// text by views/format.ts only. The view counts, compares printed texts and picks sentences; it computes no figure.
//
// Absent (amendment 1: built here, so the screen prints them first; C-20b's picker reads them), in this order:
//   P1 performance not computed (RETURNS_NOT_COMPUTED); no look-through at all (R_LT_NONE, amendment 2) or none for this
//   scope (R_LT_SCOPE, P4); P2 no fund, or a book not above 0 (R_NO_MF); P3 the book's total not known (R_BOOK_TOTAL);
//   P5 no fund has a 1Y, 3Y or 5Y return (D134 (Q1) words).

import type { Holding } from '../model/holding.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { PortfolioQuants, QuantsFund, QuantsRow } from '../model/returns.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import { STATUS } from '../model/status.ts';
import { present } from '../engine/value.ts';
import { coverageNote, coveragePct, portfolioQuants } from '../engine/returns/quants.ts';
import { formatDay } from '../engine/dates.ts';
import { displayCount, displayNumber, displayPct, displayRounded, plainText, type CellDisplay } from './format.ts';
import { PARTIAL_MARKER } from '../config/formats.ts';
import { withMark } from './note-mark.ts';
import { RETURNS_NOT_COMPUTED, scopeHoldingsOf } from './observations-vm.ts';
import { R_LT_NONE, R_LT_SCOPE } from './deck-picker-vm.ts';
import { R_BOOK_TOTAL, R_NO_MF } from '../exports/pptx/deck-reasons.ts';
import { WEIGHTED_RETURN_LABEL } from '../engine/returns/portfolio-returns.ts';
import { ROUNDING_SENTENCE } from './amc.ts';
import { dateText } from './performance.ts';
import { isIncluded } from '../engine/aggregate/totals.ts';
import { isMutualFundHolding } from '../engine/classify/mutual-fund.ts';

const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

/** D134 (Q1), the Moderator's decision: a scope whose funds have no 1Y, 3Y or 5Y return has no block (P5). */
export const R_NO_RETURN = 'No fund of this scope has a 1Y, 3Y or 5Y return in the return data used';
/** S4, D131 (3): the metrics that have no data are not drawn; one sentence says so. */
export const RISK_SENTENCE = 'Risk ratios are not shown in this review.';
/** S5, only where a dash of "no fund of the row has the figure" prints (amendment 6). */
export const DASH_SENTENCE = 'A dash marks a return that no fund of the row has.';
/** The same where a fund with no market value does have a return (D203): no figure is weighted over it, so a dash can stand beside it. */
export const DASH_VALUED_SENTENCE = 'A dash marks a return that no fund of the row with a market value has.';
/** D135 (4) (amendment 6): a dash of a category whose funds have no market value (the engine's NOT APPLICABLE). */
export const DASH_NO_VALUE_SENTENCE = 'A dash also marks a category whose funds have no market value.';
export const PART_SENTENCE = '* A marked return is weighted over a part of its row only: funds without that return are left out.';
/** Prints nowhere (CR-0086: S6 is PART_SENTENCE): a part of the current dashboard's insights bundle, whose bytes stay. */
export const P_SENTENCE = `A figure marked ${PARTIAL_MARKER} is weighted over part of its row only: funds without that return are left out.`;
/** The engine's label of the row of funds with no category (quants.ts), moved last here (amendment 8). */
export const CATEGORY_NOT_KNOWN = 'Category not known';
/** Ticket check 24 table "SENTENCES": the screen note (the ticket's "top of section 4" was incomplete). */
export const SCOPE_NOTE = 'The scope is chosen in the scope picker at the top of section 3 or 4.';

/** Ticket check 24 table "SENTENCES" (D131 (4): the labels as the ticket writes them, subject to the check for truth): a
 * weighted return of the funds held now, never a realised return (portfolio-returns.ts). D164 (3)(e): the name section 5's
 * weighted table, its notes and the workbook give it (WEIGHTED_RETURN_LABEL), with the tenor first. */
export const TILE_LABEL = { funds: 'Funds', r3y: `3Y ${WEIGHTED_RETURN_LABEL}`, r5y: `5Y ${WEIGHTED_RETURN_LABEL}` } as const;
/** P1's words (the picker's and the deck's). */
export const P1_REASON = cap(RETURNS_NOT_COMPUTED);
/** D164 (3)(d): the screen's line for P1, so the block does not repeat the line of the Performance group above it. */
export const P1_SCREEN_LINE = 'Portfolio quants are worked out from the performance tables, so none are shown';
/** D202, reworded by D203 (the Moderator's words under the owner's delegation; he can overturn them): the scope's mutual fund
 * holdings of negative market value, which the book leaves out one by one (inMfBook): the same fund can be counted through
 * another holding of it, so the sentence speaks of holdings. */
export function negativeHoldingsSentence(n: number): string {
  return n === 1 ? '1 mutual fund holding has a negative market value, so it is not counted or weighted here.'
    : `${n} mutual fund holdings have a negative market value, so they are not counted or weighted here.`;
}
export const TABLE_COLS = ['Category', 'Funds', 'Share of book (%)', '1Y (%)', '3Y (%)', '5Y (%)'] as const;

export type QuantsTileId = keyof typeof TILE_LABEL;
export type QuantsTile = { id: QuantsTileId; label: string; display: CellDisplay };
/** One table row: the category (or "Total") and its five cells in TABLE_COLS order after the first. */
export type QuantsTableRow = { kind: 'category' | 'total'; name: string; cells: CellDisplay[] };
export type QuantsSentenceId = 'S1' | 'S2' | 'S3' | 'negative' | 'rounding' | 'S4' | 'S5' | 'S5-no-value' | 'S6' | 'S7';
export type QuantsSentence = { id: QuantsSentenceId; text: string };

export type QuantsVM =
  | { present: false; scopeKey: string; scopeLabel: string; reason: string }
  | {
    present: true; scopeKey: string; scopeLabel: string;
    /** "Funds" always; a weighted tile that has no figure is NOT drawn (D135 (5)). */
    tiles: QuantsTile[];
    cols: readonly string[];
    /** Categories in the engine's order, "Category not known" last, then "Total". */
    rows: QuantsTableRow[];
    /** S1 to S7 and the added ones, each only where it is true of this book. */
    sentences: QuantsSentence[];
    /** The screen's technical lines (D102 keeps them on screen): each dash's and p's engine reason, each unknown category's. */
    reasons: string[];
    /** The engine's result, for the slide (C-20b) and the tests. */
    quants: PortfolioQuants;
  };

export type QuantsInput = {
  performance: PerformanceResult | null;
  holdings: readonly Holding[];
  lookthrough: ReviewLookthrough | null;
  scopeKey: string;
  /** The scope picker's label (views/scope-options.ts): "Family", "Client: <name>", "Adviser: <name>". */
  scopeLabel: string;
};

const TENORS = [['1Y', 'r1y'], ['3Y', 'r3y'], ['5Y', 'r5y']] as const;
const hasReturn = (f: QuantsFund): boolean => f.r['1Y'].kind === 'value' || f.r['3Y'].kind === 'value' || f.r['5Y'].kind === 'value';

/** "a 3Y return", "a 3Y or 5Y return". */
function tenorList(ts: readonly string[]): string {
  return ts.length === 1 ? `a ${ts[0]} return` : `a ${ts.slice(0, -1).join(', ')} or ${ts[ts.length - 1]} return`;
}

/** S1 (D135 (3), amendments 4 and 5; D164 (3)(a)(b)): dates only from funds of positive value with a return; `plan` is
 * the plan the figures are READ AT (W-108d), used to pick the data a date belongs to, never printed as the plan held. A
 * return with no readable date prints the reason section 5's table title gives (performance.ts dateText), never no date.
 * Null only for more dates than one per plan's data (no decided words). */
function dateSentence(funds: readonly QuantsFund[]): string | null {
  const byData = { regular: new Set<DayNumber>(), direct: new Set<DayNumber>() };
  const undated = new Set<string>();
  for (const f of funds) {
    if (!hasReturn(f) || !(f.valueCr.kind === 'value' && f.valueCr.v > 0)) continue;
    if (f.asOn.kind === 'missing') undated.add(dateText(f.asOn));
    else byData[f.plan === 'direct' ? 'direct' : 'regular'].add(f.asOn.v);
  }
  const all = new Set([...byData.regular, ...byData.direct]);
  const tail = 'weighted by market value over the funds that have each return.';
  if (undated.size > 0) {
    const dated = [...all].sort((a, b) => a - b).map((d) => `as on ${formatDay(d)} and `).join('');
    return `Returns ${dated}with no readable date (${[...undated].join('; ')}), ${tail}`;
  }
  if (all.size === 1) return `Returns as on ${formatDay([...all][0]!)}, ${tail}`;
  if (byData.regular.size === 1 && byData.direct.size === 1) {
    return `Returns from the Regular-plan data as on ${formatDay([...byData.regular][0]!)} and from the Direct-plan data as on ${formatDay([...byData.direct][0]!)}, ${tail}`;
  }
  return null; // more dates than one per plan's data: no decided words (reported to the Moderator)
}

export function buildQuantsVM(inp: QuantsInput): QuantsVM {
  const { scopeKey, scopeLabel } = inp;
  const absent = (reason: string): QuantsVM => ({ present: false, scopeKey, scopeLabel, reason });
  if (inp.performance === null) return absent(P1_REASON);
  if (inp.lookthrough === null) return absent(R_LT_NONE);
  const scope = inp.lookthrough.scopes.find((s) => s.basis.key === scopeKey);
  if (!scope) return absent(R_LT_SCOPE);
  const held = scopeHoldingsOf(scope, inp.holdings);
  const q = portfolioQuants(held, inp.performance, { scope: scope.basis.key, risk: null, perfCoversMore: true });
  const t = q.total;
  if (t.funds === 0) return absent(cap(R_NO_MF));
  if (t.valueCr.kind === 'missing') return absent(cap(R_BOOK_TOTAL));
  if (!(t.valueCr.v > 0)) return absent(cap(R_NO_MF));
  if (TENORS.every(([, m]) => t.metrics[m].kind === 'missing')) return absent(R_NO_RETURN);

  const tiles: QuantsTile[] = [{ id: 'funds', label: TILE_LABEL.funds, display: displayCount(present(t.funds, 'count', { sources: [], method: 'the number of funds of the scope (Portfolio Quants)' })) }];
  for (const m of ['r3y', 'r5y'] as const) if (t.metrics[m].kind === 'value') tiles.push({ id: m, label: TILE_LABEL[m], display: displayPct(t.metrics[m]) });

  /* amendment 8: the engine keeps first-seen order; the funds with no category go last */
  const known = q.rows.filter((r) => !(r.category === CATEGORY_NOT_KNOWN && q.funds.some((f) => f.category === null)));
  const ordered: Array<[QuantsRow, 'category' | 'total', string]> = [
    ...known.map((r) => [r, 'category', r.category ?? CATEGORY_NOT_KNOWN] as [QuantsRow, 'category', string]),
    ...q.rows.filter((r) => !known.includes(r)).map((r) => [r, 'category', CATEGORY_NOT_KNOWN] as [QuantsRow, 'category', string]),
    [t, 'total', 'Total'],
  ];
  const reasons: string[] = [];
  let dashNoFund = false, dashNoValue = false, partial = false;
  const rows: QuantsTableRow[] = ordered.map(([r, kind, name]) => {
    const label = plainText(name);
    const cells: CellDisplay[] = [displayCount(present(r.funds, 'count', { sources: [], method: 'the number of funds of the row' })), displayNumber(r.sharePct)];
    for (const [tenor, m] of TENORS) {
      const v = r.metrics[m];
      cells.push(displayNumber(v));
      if (v.kind === 'missing') {
        /* the book is known here (P3 is absent), so a NOT AVAILABLE dash can only be "no fund of the row has the figure"
           (quants.ts weighted); NOT APPLICABLE is a row whose funds have no market value */
        if (v.status === STATUS.NOT_APPLICABLE) dashNoValue = true;
        else dashNoFund = true;
        reasons.push(`${label}, ${tenor}: ${plainText(v.reason)}.`);
      } else if (v.coverage !== undefined && v.coverage < 1) {
        partial = true;
        reasons.push(`${label}, ${tenor}: ${coverageNote(v)}.`);
      }
    }
    return { kind, name: label, cells };
  });
  for (const f of q.funds) if (f.category === null && f.categoryWhy !== undefined) reasons.push(`${CATEGORY_NOT_KNOWN}, ${plainText(f.name)}: ${plainText(f.categoryWhy)}.`);

  const sentences: QuantsSentence[] = [];
  const s1 = dateSentence(q.funds);
  if (s1 !== null) sentences.push({ id: 'S1', text: s1 });
  /* S2: the Total's coverage per tenor (coveragePct, the engine's); a tenor no fund has is named (D135 (5)) */
  const zeroValueReturn = q.funds.some((f) => hasReturn(f) && !(f.valueCr.kind === 'value' && f.valueCr.v > 0)); // D203
  const shares = TENORS.map(([tenor, m]) => ({ tenor, pct: coveragePct(t.metrics[m]) }));
  const shown = shares.filter((s) => s.pct.kind === 'value').map((s) => `${s.tenor} ${displayPct(s.pct).text}`);
  const none = shares.filter((s) => s.pct.kind === 'missing').map((s) => s.tenor);
  if (!(none.length === 0 && shares.every((s) => displayPct(s.pct).text === '100.00%'))) {
    sentences.push({ id: 'S2', text: `Share of the mutual fund book with a return: ${shown.join(', ')}${none.length ? `; no fund ${zeroValueReturn ? 'with a market value ' : ''}has ${tenorList(none)}` : ''}.` });
  }
  const n = q.funds.filter((f) => !hasReturn(f)).length;
  const N = t.funds;
  if (n > 0 && n < N) {
    sentences.push({ id: 'S3', text: n === 1
      ? `1 of the ${N} funds has no 1Y, 3Y or 5Y return in the return data used, so it is left out of the weighted returns.`
      : `${n} of the ${N} funds have no 1Y, 3Y or 5Y return in the return data used, so they are left out of the weighted returns.` });
  }
  const negative = held.filter((h) => isIncluded(h) && isMutualFundHolding(h) && h.cmv.kind === 'value' && h.cmv.v < 0).length;
  if (negative > 0) sentences.push({ id: 'negative', text: negativeHoldingsSentence(negative) });
  /* D135 (4) (amendment 7): the printed row shares against the printed Total, as views/amc.ts compares them */
  let printed = 0;
  for (const [r, kind] of ordered) if (kind === 'category') printed += r.sharePct.kind === 'value' ? displayRounded(r.sharePct.v) : NaN;
  if (t.sharePct.kind === 'value' && displayRounded(printed) !== displayRounded(t.sharePct.v)) sentences.push({ id: 'rounding', text: ROUNDING_SENTENCE });
  sentences.push({ id: 'S4', text: RISK_SENTENCE });
  if (dashNoFund) sentences.push({ id: 'S5', text: zeroValueReturn ? DASH_VALUED_SENTENCE : DASH_SENTENCE });
  if (dashNoValue) sentences.push({ id: 'S5-no-value', text: DASH_NO_VALUE_SENTENCE });
  if (partial) sentences.push({ id: 'S6', text: PART_SENTENCE });
  sentences.push({ id: 'S7', text: `${scopeLabel}.` });

  return { present: true, scopeKey, scopeLabel, tiles, cols: TABLE_COLS, rows, sentences, reasons, quants: q };
}

/** The text a cell prints, with the mark of its note ("6.12" or "7.75*"), for the slide and the tests. */
export const cellText = (d: CellDisplay): string => withMark(d.text, d.marker);
/** A value's printed text through displayPct with its mark, as section 5's weighted table prints it. */
export const pctText = (v: Value<number>): string => cellText(displayPct(v));
