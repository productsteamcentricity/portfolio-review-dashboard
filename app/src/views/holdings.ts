// View-model of section 5's holdings (parity rows U-23, E-25; the live page's renderHoldings and CZHOLD columns,
// 11_app_ui.js:602-667). Selection, order and labels only: engine/aggregate/holdings-sheet.ts computes every figure.
//   - one table per client, highest CMV first, titled with the analyst's label, else the file's, else "Client not given";
//   - the columns of the live page: Instrument Name (always shown), Purchase Date, Distributor, Invested Value, Current
//     Market Value, Unrealised Gain/Loss (in the review's unit), Allocation %, XIRR %, BMXIRR %, Absolute Return %;
//   - CR-0072: the gain is of the units still held (OD-18) and named so; where a row prints a file's own XIRR, which also counts
//     units sold earlier, the caption says it (UNITS_SOLD), as the two can differ in sign;
//   - CR-0086 (the owner, 31 Dec 2026): one mark, "*" (views/note-mark.ts), once after a name or a figure; the notes say in words which
//     rows they are about: a holding with no invested value (KI-007); a row of several holdings shown on part of its value (CR-0028: its
//     holdings with transactions hold 90% or more, under 100%), the Grand Total included, with each row's share; the rows from the IRR
//     file in a table that mixes the two sources; the figures computed from the base file's rows (CR-0056); the averages;
//   - CR-0087: the rows of one fund whose transactions cannot be told apart show the fund's figures: marked, the note names the fund; and the
//     transactions that no row carries are said once under the table, in the current page's words (outsideNotes);
//   - CR-0086: under each client's table the same rule by category of the base file (`byCategory`), with notes of its own;
//   - CR-0028 (KI-535): the asset and product rows are the sleeve rule's (engine/returns/sleeve-xirr.ts,
//     through engine/aggregate/holdings-sheet.ts); a row with no figure reads NA, its reason listed under the table;
//   - CR-0085 (the owner, 31 Dec 2026): where the transactions give one of these rows no figure it is the XIRR of its holdings averaged
//     by market value, marked and explained, with its share where it stands on part of the value;
//   - the Grand Total follows the same rule over the client's holdings (CR-0036, the owner's brief of 26 Dec 2026, in place of his
//     ruling of 23 Dec); the caption is per client (KI-121) and follows the holdings' rows;
//   - section 5, the C-21 slide and the workbook's client sheets read the same accepted IRR file's
//     returns, handed over whole (`returns`), so the rows and the Grand Total never read two files (the cross-output rule).
// Sentences never contain an en or em dash (D-029).

import type { Review } from '../model/review.ts';
import type { ClientHoldingsSheet, HoldingsSheetRow } from '../engine/aggregate/holdings-sheet.ts';
import type { CellDisplay } from './format.ts';
import type { Value } from '../model/value.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from '../engine/value.ts';
import { computeHoldingsSheets } from '../engine/aggregate/holdings-sheet.ts';
import { PARTIAL_MARKER } from '../config/formats.ts';
import { NOT_GIVEN } from '../engine/aggregate/entities.ts';
import { formatDay } from '../engine/dates.ts';
import { displayMoney, displayPct, plainText, plural, unitHeader } from './format.ts';
import { ZERO_TOTAL_NOTE } from './notes.ts';
import { sharedFlowHoldings, sleevePct, type HoldingFlowIndex, type OutsideFlows } from '../engine/returns/sleeve-xirr.ts';
import { rowsOnOf } from '../engine/returns/holding-returns.ts';
import type { RowsKind } from '../engine/returns/rows-xirr.ts';
import { noted, PARTIAL_NOTE, rowNames, rowsKindNote } from './note-mark.ts';

export type HoldingsColumnId = 'name' | 'purchaseDate' | 'distributor' | 'invested' | 'cmv' | 'gain' | 'allocation' | 'xirr' | 'bmXirr' | 'absReturn';
export type HoldingsColumn = { id: HoldingsColumnId; label: string; locked: boolean; numeric: boolean };

/** The kinds of note a row's name can have (views/note-mark.ts): the name prints one mark for them all. */
export type RowNoteKind = 'no-invested' | 'part' | 'irr-file' | 'shared' | RowsKind;

export type HoldingsRowVM = {
  level: HoldingsSheetRow['level'];
  name: string;
  purchaseDate: string;
  distributor: string;
  cells: Record<Exclude<HoldingsColumnId, 'name' | 'purchaseDate' | 'distributor'>, CellDisplay>;
  /** The notes on the row, by kind; none: the name has no mark. */
  markers: RowNoteKind[];
  /** CR-0072, a holding's row: its fund (HoldingsSheetRow.fund), so that the slide keeps a fund's rows on one page. */
  fund?: string;
};

/** `sheet` is the engine's rows (Crore), for the workbook's client sheets (exports/xlsx/sheets/client-holdings.ts). */
export type HoldingsClientVM = { key: string; title: string; caption: string; rows: HoldingsRowVM[]; notes: string[];
  /** CR-0087, a slide's: the note on the transactions in no row (one of `notes`), then the same in fewer words. */
  outside?: string[]; byCategory: CategoryTableVM; sheet: ClientHoldingsSheet };
/** CR-0086: "XIRR by category": a line for each category of the base file; `kinds`: the notes on the name (the figures have their own). */
export type CategoryRowVM = { asset: string; category: string; kinds: RowNoteKind[]; cells: Record<'cmv' | 'xirr' | 'bmXirr', CellDisplay> };
export type CategoryTableVM = { title: string; columns: string[]; rows: CategoryRowVM[]; notes: string[] };
export const CATEGORY_TITLE = 'XIRR by category';
export type HoldingsVM = { columns: HoldingsColumn[]; clients: HoldingsClientVM[]; empty: string | null };

/* These three, XIRR_CAPTION and XIRR_CAPTION_DECK print nowhere (CR-0086): they are part of the current dashboard's insights bundle, whose
   bytes this file must not change (scripts/build-insights-legacy.mjs --check), and go when that bundle is next built. */
export const DAGGER = String.fromCharCode(0x2020);
const DOUBLE_DAGGER = String.fromCharCode(0x2021);
const SECTION = String.fromCharCode(0x00a7);
/** The sentence of a client's total below zero, word for word as decided (D124 (3)). */
export const CLIENT_NEGATIVE_TOTAL_NOTE = "The client's total market value is below zero, so each share of it is not applicable.";

export function holdingsColumns(unit: Review['displayUnit']): HoldingsColumn[] {
  const u = unitHeader(unit);
  return [
    { id: 'name', label: 'Instrument Name', locked: true, numeric: false },
    { id: 'purchaseDate', label: 'Purchase Date', locked: false, numeric: false },
    { id: 'distributor', label: 'Distributor', locked: false, numeric: false },
    { id: 'invested', label: `Invested Value ${u}`, locked: false, numeric: true },
    { id: 'cmv', label: `Current Market Value ${u}`, locked: false, numeric: true },
    { id: 'gain', label: `Unrealised Gain/Loss ${u}`, locked: false, numeric: true },
    { id: 'allocation', label: 'Allocation %', locked: false, numeric: true },
    { id: 'xirr', label: 'XIRR %', locked: false, numeric: true },
    { id: 'bmXirr', label: 'BMXIRR %', locked: false, numeric: true },
    { id: 'absReturn', label: 'Absolute Return %', locked: false, numeric: true },
  ];
}

/* S4: a share below 100% always has its note */
const short = (v: Value<number> | undefined): boolean => v !== undefined && v.kind === 'value' && v.v < 100;

/** CR-0036: what a row of several holdings shows for an XIRR its transactions cannot give. The note that names the row gives the
 * reason, so the cell asks for no sentence on a dash (its status is on the value, as in the workbook). */
export const NA_XIRR = 'NA';
/** CR-0085: the kind of an XIRR that is an average by market value (CellDisplay.marker). */
export const AVERAGE_KIND = 'average';
/** How the note on the averages that stand on part of their value opens. */
export const AVERAGE_PART_LEAD = '* An average counts only what has a figure';
/** Which of a row's two sides is an average (a side with no figure counts as the other): the workbook's words. */
export function averagedSides(r: HoldingsSheetRow): 'both' | 'XIRR' | 'BMXIRR' | null {
  if (!r.xirrAverage && !r.bmXirrAverage) return null;
  const x = r.xirrAverage || r.xirr.kind === 'missing';
  const b = r.bmXirrAverage || r.bmXirr.kind === 'missing';
  return x && b ? 'both' : r.xirrAverage ? 'XIRR' : 'BMXIRR';
}
/** CR-0086: the notes on a row, in the workbook's Note column: words, no mark. */
const NOTE_WORDS: Readonly<Record<RowNoteKind, string>> = {
  'no-invested': 'No invested value', part: 'XIRR of its holdings with transactions only', 'irr-file': "From the IRR file's transactions", shared: 'XIRR of transactions shared with its other rows',
  annual: "XIRR (annualised) computed from the base file's purchase rows", absolute: 'Absolute return, held under one year',
};
export function rowNoteWords(r: HoldingsSheetRow, markers: readonly RowNoteKind[]): string {
  const sides = averagedSides(r);
  const onPart = (r.xirrAverage && short(r.xirrCoveragePct)) || (r.bmXirrAverage && short(r.bmXirrCoveragePct));
  return [...markers.map((m) => NOTE_WORDS[m]), ...(sides === null ? [] : [`${sides === 'both' ? 'Average' : `${sides} is an average`} weighted by market value${onPart ? ', on part of its value' : ''}`])].join('; ');
}
/** An average's share as its note prints it: any share above zero shows, so "under 1%"; never 100% for a part. */
const averagePct = (v: Value<number>): string => { const p = (v as { v: number }).v; return p < 1 ? 'under 1%' : `${Math.min(99, Math.floor(p + 1e-9))}%`; };
const rateCell = (level: HoldingsSheetRow['level'], v: Value<number>, average: true | undefined): CellDisplay => {
  const d = displayPct(v);
  if (average) return { ...d, marker: AVERAGE_KIND, footnoteStatus: null };
  return level !== 'item' && v.kind === 'missing' ? { ...d, text: NA_XIRR, footnoteStatus: null } : d;
};

function rowVM(r: HoldingsSheetRow, unit: Review['displayUnit'], mixed: boolean, rowsKind: RowsKind | null, shared = false): HoldingsRowVM {
  const markers: RowNoteKind[] = [];
  if (r.level === 'item' && r.invested.kind !== 'value') markers.push('no-invested');
  if (r.level !== 'item' && ((!r.xirrAverage && short(r.xirrCoveragePct)) || (!r.bmXirrAverage && short(r.bmXirrCoveragePct)))) markers.push('part');
  if (mixed && fromIrr(r)) markers.push('irr-file');
  if (shared) markers.push('shared'); // CR-0087
  if (rowsKind) markers.push(rowsKind); // CR-0056
  return {
    level: r.level,
    name: plainText(r.label),
    purchaseDate: r.purchaseDate && r.purchaseDate.kind === 'value' ? formatDay(r.purchaseDate.v) : '',
    distributor: r.level === 'item' ? plainText(r.distributor ?? NOT_GIVEN.distributor.label) : '',
    cells: {
      invested: displayMoney(r.invested, unit),
      cmv: displayMoney(r.cmv, unit),
      gain: displayMoney(r.gain, unit),
      allocation: displayPct(r.allocationPct),
      xirr: rateCell(r.level, r.xirr, r.xirrAverage),
      bmXirr: rateCell(r.level, r.bmXirr, r.bmXirrAverage),
      absReturn: displayPct(r.absReturnPct),
    },
    markers,
    ...(r.fund !== undefined ? { fund: r.fund } : {}),
  };
}

/** W-186 (D213): a row whose XIRR and BMXIRR are the IRR file's: a subtotal from its aggregates, or a holding joined to its
 * transactions (engine/returns/holding-returns.ts). */
const fromIrr = (r: HoldingsSheetRow): boolean => (r.xirrSource === 'irr' && ((r.xirr.kind === 'value' && !r.xirrAverage) || (r.bmXirr.kind === 'value' && !r.bmXirrAverage))) || r.holdingSource === 'irr-file';

/**
 * W-56b F2: where each row's XIRR and BMXIRR come from, by row kind, as the screen and the C-21 slide say it (the caption).
 * A holding's row is the holding's own figure: the IRR file's when the holding is joined to its transactions (W-186, D213:
 * holdingSource 'irr-file'), else the base file's; every row of several holdings, the Grand Total included, is the sleeve
 * rule's (CR-0036), or an average (CR-0085). No figure or source changes here: the words follow the sources.
 */
const SLEEVE_WORDS = 'a row of several holdings, the Grand Total included, pools their transactions, at 90% cover or more, and is NA below that';
/* the slide's shorter form: its footnote must leave room for the marker notes (C-21) */
const SLEEVE_WORDS_DECK = 'rows of several holdings pool their transactions (90% cover, else NA)';
/* CR-0028, CR-0036: `base` a table whose holdings' rows are all the base file's, `all` one whose holdings' rows are all the
   IRR file's, `rows` one that mixes the two */
export const XIRR_CAPTION = {
  base: `XIRR and BMXIRR: each holding's row is the base file's figure; ${SLEEVE_WORDS}.`,
  /** W-186 (D213): every holding's row from the IRR file. */
  all: `XIRR and BMXIRR: each holding's row is from the IRR file's transactions for this client; ${SLEEVE_WORDS}.`,
  /** W-186 (D213): some holding's row from the IRR file, and the table is not wholly from it. */
  rows: `XIRR and BMXIRR: the rows marked ${SECTION} are from the IRR file's transactions for this client; the other holdings' rows are the base file's figures; ${SLEEVE_WORDS}.`,
} as const;
/**
 * W-163 (the Moderator's decision D189 (2) U5 under the owner's delegation of 10 Dec 2026; he can overturn it): the caption as
 * the C-21 slide prints it: "benchmark XIRR (BMXIRR)" where it first names the column, "portfolio file" for the base file,
 * "transactions file" for the IRR file (D191 (1): "the transactions file" for "the IRR file's transactions"). The column header stays "BMXIRR %"; the screen and the workbook keep XIRR_CAPTION.
 */
export const XIRR_CAPTION_DECK = {
  /* no transactions file: the reason is the same for every such row, so the caption gives it once (two lines on the slide) */
  none: `XIRR and benchmark XIRR (BMXIRR): each holding's row is the portfolio file's figure; a row of several holdings is ${NA_XIRR}, as no transactions file is loaded.`,
  base: `XIRR and benchmark XIRR (BMXIRR): each holding's row is the portfolio file's figure; ${SLEEVE_WORDS_DECK}.`,
  all: `XIRR and benchmark XIRR (BMXIRR): each holding's row is from the transactions file for this client; ${SLEEVE_WORDS_DECK}.`,
  rows: `XIRR and benchmark XIRR (BMXIRR): the rows marked ${SECTION} are from the transactions file for this client; the other holdings' rows are the portfolio file's figures; ${SLEEVE_WORDS_DECK}.`,
} as const;

/** CR-0085, CR-0086: the caption a table prints, on the screen and in the workbook. Which rows are the IRR file's in a table of both
 * sources (`rows`), and which are averages, their notes say by name. */
const SEVERAL = 'a row of several holdings, the Grand Total included,';
const captions = () => ({
  base: `XIRR and BMXIRR: each holding's row is the base file's figure; ${SEVERAL} is their average weighted by market value.`,
  all: `XIRR and BMXIRR: each holding's row is from the IRR file's transactions for this client; ${SEVERAL} pools their transactions, at 90% cover or more, and is an average weighted by market value below that.`,
  rows: `XIRR and BMXIRR: a holding's row is from the IRR file's transactions for this client where it is matched to them, else the base file's figure; ${SEVERAL} pools their transactions, at 90% cover or more, and is an average weighted by market value below that.`,
});
/** The slide's (W-163, D189: "benchmark XIRR" at the first mention, "portfolio file", "transactions file"); `short`: in fewer words, saying the same. */
const DECK_LEAD = 'XIRR and benchmark XIRR (BMXIRR): ';
const DECK_POOLS = 'rows of several holdings pool their transactions (90% cover, else their average weighted by market value)';
const deckCaptions = () => ({
  base: { full: `${DECK_LEAD}each holding's row is the portfolio file's figure; a row of several holdings, the Grand Total included, is their average weighted by market value.`, short: `${DECK_LEAD}each holding's from the portfolio file; a row of several holdings is their average weighted by market value.` },
  all: { full: `${DECK_LEAD}each holding's row is from the transactions file for this client; ${DECK_POOLS}.`, short: `${DECK_LEAD}each holding's from the transactions file; ${DECK_POOLS}.` },
  rows: { full: `${DECK_LEAD}a holding's row is from the transactions file for this client where it is matched to it, else the portfolio file's figure; ${DECK_POOLS}.`, short: `${DECK_LEAD}a holding's from the transactions file where matched, else the portfolio file; ${DECK_POOLS}.` },
});
export type CaptionKind = 'base' | 'all' | 'rows';
export const xirrCaption = (kind: CaptionKind, deck = false): string => (deck ? deckCaptions()[kind].full : captions()[kind]);
/** A slide's caption in fewer words; `leanCaption` leaves what an average is to the note of its mark. */
export const shortCaption = (caption: string): string => Object.values(deckCaptions()).find((c) => c.full === caption)?.short ?? caption;
export const leanCaption = (caption: string): string => shortCaption(caption).replace('; a row of several holdings is their average weighted by market value', () => '').replace(', else their average weighted by market value)', () => ')');
/** CR-0072: why a gain and a yearly return in one row can have opposite signs. Said where a row prints an XIRR as a file gives it (the
 * base file's figure, or its transactions'); one computed from the purchase rows is of the units still held, like the gain. */
export const UNITS_SOLD = "The file's XIRR also counts units sold earlier, so it can differ in sign from the unrealised gain.";
/** The slide's note on an absolute return where the note on an XIRR computed from the rows stands before it. */
export const absoluteNoteDeck = (who: string): string => noted(`Absolute return (held under one year), and its benchmark the same way, from the same rows and date: ${who}.`);

/** CR-0056: the date an XIRR computed from the file's rows runs to, in the live page's words; null when there is none. */
export function rowsOnText(review: { rowsOn?: number; rowsOnImplied?: true | 'several'; asOn?: Value<number> }, deck = false): string | null {
  const on = rowsOnOf(review).day;
  const file = `the ${deck ? 'portfolio' : 'base'} file`;
  return on === null ? null : `${formatDay(on)}${review.rowsOnImplied === 'several' ? ` (${file}'s rows imply more than one valuation date)` : review.rowsOnImplied ? `, the valuation date implied by ${file}` : ''}`;
}

/** CR-0087: the sentence on a client's transactions in no row, in the current page's words (its irrNote), with its amounts; for a slide (`deck`) also
 * in fewer words, twice: what and how much, and how much. */
function outsideNotes(o: OutsideFlows, unit: Review['displayUnit'], deck: boolean): string[] {
  const money = (cr: number): string => `₹${displayMoney(present(cr, 'cr', { sources: ['IRR'], method: 'sum of transactions' }), unit).text} ${unit === 'lakh' ? 'L' : 'Cr'}`;
  const sums = (x: { in: number; out: number }): string => `${money(x.in)} invested, ${money(x.out)} redeemed or closing value`;
  const { instruments: i, distributors: d } = o;
  const both = (inst: string, dist: string): string => [i.n > 0 ? `${plural(i.n, 'instrument', 'instruments')} ${inst} (${sums(i)})` : '', d.n > 0 ? `${dist} (${sums(d)})` : ''].filter((x) => x !== '').join('; ');
  const of = plural(d.n, 'distributor', 'distributors');
  const full = `Transaction-based ${deck ? 'XIRR and benchmark XIRR' : 'XIRR/BMXIRR'}: ${both(`not held or not matched to a holding ${i.n === 1 ? 'is' : 'are'} in no row`, `the transactions of ${of} of a held fund that no row carries are in no row`)}.`;
  return deck ? [full, `In no row: ${both('not held or not matched', `${of} of a held fund`)}.`, `Transactions in no row: ${sums({ in: i.in + d.in, out: i.out + d.out })}.`] : [full];
}

function clientVM(s: ClientHoldingsSheet, review: Review, index: number, deck = false, flows: HoldingFlowIndex | null = null): HoldingsClientVM {
  // W-163 (D189 U5): the words a client slide prints (`deck`); the screen and the workbook keep theirs
  const bm = deck ? 'benchmark XIRR' : 'BMXIRR';
  const analyst = s.clientId ? review.labels.clients[s.clientId] : undefined;
  const title = plainText(analyst ?? s.clientLabel ?? NOT_GIVEN.client.label);
  // W-186 (D213): a holding's row is the IRR file's when the holding is joined to its transactions. CR-0028: an asset
  // or product row is always the sleeve rule's, so the caption follows the holdings' rows and the Grand Total's source.
  const items = s.rows.filter((r) => r.level === 'item');
  const itemIrr = items.filter((r) => r.holdingSource === 'irr-file').length;
  const all = itemIrr > 0 && itemIrr === items.length;
  const mixed = itemIrr > 0 && !all;
  const kindOf = new Map(review.holdings.flatMap((h): Array<[string, RowsKind]> => (h.fromRows?.kind ? [[h.id, h.fromRows.kind]] : [])));
  /* a row of one holding is that holding's own figure, mark and all */
  const kindAt = (r: HoldingsSheetRow): RowsKind | null => (r.holdingIds.length === 1 ? kindOf.get(r.holdingIds[0]!) ?? null : null);
  const source = xirrCaption(itemIrr === 0 ? 'base' : all ? 'all' : 'rows', deck);
  const caption = items.some((r) => r.xirr.kind === 'value' && kindAt(r) === null) ? `${source} ${UNITS_SOLD}` : source; // CR-0072
  /* a share below 100% never reads 100.00% (S4) */
  const f = (v: number): string => { const x = (Math.round(v * 100) / 100).toFixed(2); return v < 100 && x === '100.00' ? '99.99' : x; };
  const notes: string[] = [];
  /* W-144: a client's total below zero: every share of it is a dash (pctOf), and this sentence says why (the Moderator's
     decision D124 (3) / D128 (4) under the owner's delegation of 10 Dec 2026). W-153: a client total of 0 (to the paisa,
     moneyTotal) takes the existing zero sentence (the Moderator's decisions D153 (6) and D154 under the same delegation). */
  if (s.cmv.kind === 'value' && s.cmv.v < 0) notes.push(CLIENT_NEGATIVE_TOTAL_NOTE);
  else if (s.cmv.kind === 'value' && s.cmv.v === 0) notes.push(ZERO_TOTAL_NOTE);
  const noInvRows = s.rows.filter((r) => r.level === 'item' && r.invested.kind !== 'value');
  if (noInvRows.length > 0) {
    /* N5: the legacy's share of the client's CMV held by those holdings (07_engine.js:1284) */
    const cmvOf = (v: Value<number>): number => (v.kind === 'value' ? v.v : 0);
    const total = cmvOf(s.cmv);
    const part = noInvRows.reduce((a, r) => a + cmvOf(r.cmv), 0);
    /* L1 of the Gate B of d93da80: the figure is a share only when no market value of the client is negative and the
       total is above 0 (else it can pass 100% or fall below 0, so none is given); a share above 0 never reads 0.00% */
    const items = s.rows.filter((r) => r.level === 'item');
    const negative = items.some((r) => r.cmv.kind === 'value' && r.cmv.v < 0);
    /* when the holdings that do have an invested value hold no market value (or there is none), the share is the
       whole, exactly (the two sums run in different orders, so their ratio can fall a hair below 100 and would read
       99.99%) */
    const whole = items.every((r) => r.invested.kind !== 'value' || cmvOf(r.cmv) === 0);
    const share = whole ? 100 : part / total * 100;
    const shareText = negative ? 'their share of CMV is not given, as a market value is negative'
      : total <= 0 ? 'their share of CMV is not given, as the CMV is 0'
        : part > 0 && share < 0.005 ? 'under 0.01% of CMV'
          : `${f(share)}% of CMV`;
    notes.push(noted(`Invested value, gain/loss and absolute return count only the holdings that have an invested value: ${plural(noInvRows.length, 'holding', 'holdings')} without one (${shareText}).`));
  }
  const lines = linesOf(s.rows);
  notes.push(...partNotes(lines, bm), ...averageNotes(lines, s.rows, 'Total rows', itemIrr > 0, deck), ...blankNotes(lines, bm, deck));
  /* CR-0056: the live page's sentences (its covNote) */
  const onText = rowsOnText(review, deck);
  const listed = s.rows.filter((r) => r.part?.n === 1).length;
  if (listed > 0) notes.push(`${plural(listed, 'holding is', 'holdings are')} listed row by row as in the ${deck ? 'portfolio' : 'base'} file, each row with its own XIRR and ${bm}: ${listed === 1 ? 'its' : 'their'} rows state different ones, and one figure cannot be computed from their purchase dates and values to ${onText ?? 'the portfolio date'}.`);
  const sharing = sharedFlowHoldings([...new Set(items.flatMap((r) => r.holdingIds as string[]))], flows);
  const sharesAt = (r: HoldingsSheetRow): boolean => r.level === 'item' && r.holdingIds.some((id) => sharing.has(id)) && (r.xirr.kind === 'value' || r.bmXirr.kind === 'value');
  const rows = s.rows.map((r) => rowVM(r, review.displayUnit, mixed, kindAt(r), sharesAt(r)));
  notes.push(...sourceNotes(rows.map((r, i) => ({ name: r.level === 'product' ? lines[i]!.path : r.name, total: r.level !== 'item', markers: r.markers })), onText, deck));
  const sharedRows = rows.filter((r) => r.markers.includes('shared'));
  if (sharedRows.length > 0) {
    const funds = new Set(review.holdings.filter((h) => sharing.has(h.id)).map((h) => h.product)), what = funds.size === 1 && funds.has('Mutual Funds') ? 'fund' : 'instrument';
    notes.push(noted(`XIRR and ${bm} of the whole ${what} on each of its rows, as their transactions cannot be told apart: ${[...new Set(sharedRows.map((r) => r.name))].join(', ')}.`));
  }
  const outside = s.clientId ? flows?.outside?.[s.clientId] : undefined;
  const told = outside ? outsideNotes(outside, review.displayUnit, deck) : [];
  notes.push(...told.slice(0, 1));
  if (rows.some((r) => Object.values(r.cells).some((c) => c.marker === PARTIAL_MARKER)) && noInvRows.length === 0 && !rows.some((r) => r.markers.includes('part'))) notes.push(PARTIAL_NOTE);
  /* CR-0086: the same rule by category; a client slide has no such table */
  const cats = deck ? [] : s.categories.map((c): Line => ({ r: c.row, path: plainText(`${c.assetLabel} / ${c.row.label}`) }));
  const catRows = cats.map((c) => rowVM(c.r, review.displayUnit, mixed, kindAt(c.r)));
  const byCategory: CategoryTableVM = {
    title: CATEGORY_TITLE, columns: ['Asset class', 'Category', `Market Value ${unitHeader(review.displayUnit)}`, 'XIRR %', 'BMXIRR %'],
    rows: catRows.map((r, i) => ({ asset: plainText(s.categories[i]!.assetLabel), category: r.name, kinds: r.markers, cells: { cmv: r.cells.cmv, xirr: r.cells.xirr, bmXirr: r.cells.bmXirr } })),
    notes: [...partNotes(cats, bm), ...averageNotes(cats, s.rows, 'Categories of several holdings', itemIrr > 0, deck), ...blankNotes(cats, bm, deck),
      ...sourceNotes(catRows.map((r, i) => ({ name: cats[i]!.path, total: false, markers: r.markers })), onText, deck).map((n) => n.replace(': every holding', () => ': every category'))],
  };
  return { key: s.clientId ?? `no-client-${index}`, title, caption, rows, notes, ...(deck && told.length > 0 ? { outside: told } : {}), byCategory, sheet: s };
}

/** A row and how a note names it: a product with its asset class. */
type Line = { r: HoldingsSheetRow; path: string };
function linesOf(rows: readonly HoldingsSheetRow[]): Line[] {
  let asset: HoldingsSheetRow | null = null;
  return rows.map((r) => {
    if (r.level === 'asset') asset = r;
    return { r, path: plainText(r.level === 'product' && asset ? `${asset.label} / ${r.label}` : r.label) };
  });
}

/** CR-0028: the rows shown on part of their value, each with the share its holdings with transactions hold. */
function partNotes(lines: readonly Line[], bm: string): string[] {
  const parts: string[] = [];
  for (const { r, path } of lines) {
    if (r.level === 'item') continue;
    const xp = !r.xirrAverage && short(r.xirrCoveragePct) ? sleevePct((r.xirrCoveragePct as { v: number }).v / 100, true) : null;
    const bp = !r.bmXirrAverage && short(r.bmXirrCoveragePct) ? sleevePct((r.bmXirrCoveragePct as { v: number }).v / 100, true) : null;
    /* round 2: the benchmark side named apart only when its share differs from the XIRR's */
    /* CR-0085: beside an averaged benchmark side the share is the XIRR's alone */
    if (xp !== null) parts.push(`${path}${r.bmXirrAverage ? ' XIRR' : ''} on ${xp} of its value${bp !== null && bp !== xp ? ` (${bm} on ${bp})` : ''}`);
    else if (bp !== null) parts.push(`${path} ${bm} on ${bp} of its value`);
  }
  return parts.length > 0 ? [noted(`XIRR and ${bm} of the holdings with transactions only: ${parts.join('; ')}.`)] : [];
}

/** CR-0028 (rule 3: a blank and its reason): a row of several holdings with no figure is listed with the sleeve rule's reason, the rows of
 * one reason together; a holding's blank from the IRR file (W-186, D213) is listed the same way. */
function blankNotes(lines: readonly Line[], bm: string, deck: boolean): string[] {
  const blanks: Array<{ paths: string[]; text: string }> = [];
  const add = (path: string, text: string): void => {
    const b = blanks.find((x) => x.text === text);
    if (b) b.paths.push(path); else blanks.push({ paths: [path], text });
  };
  for (const { r, path } of lines) {
    if (r.level === 'item' && r.holdingSource !== 'irr-file') continue;
    if (r.level !== 'item' && r.xirrSource !== 'irr') continue;
    const why = (v: Value<number>): string | null => (v.kind === 'missing' ? sentence(v.reason) : null);
    const fx = why(r.xirr);
    const bx = why(r.bmXirr);
    if (fx === null && bx === null) continue;
    const from = r.level === 'item' ? (deck ? ' from the transactions file' : ' from the IRR file') : '';
    const gone = r.level === 'item' ? 'blank' : NA_XIRR;
    if (fx !== null && fx === bx) add(path, `XIRR and ${bm}${from} are ${gone}. ${fx}`);
    else {
      if (fx !== null) add(path, `XIRR${from} is ${gone}. ${fx}`);
      if (bx !== null) add(path, `${bm}${from} is ${gone}. ${bx}`);
    }
  }
  return blanks.map((b) => `${b.paths.join(', ')}: ${b.text}`);
}

/** CR-0086: the notes on where a marked name's figures come from, the rows by name, the holdings first: from the IRR file in a table of both
 * sources; computed from the base file's rows (CR-0056, the live page's sentences), an XIRR or an absolute return. */
function sourceNotes(rows: ReadonlyArray<{ name: string; total: boolean; markers: readonly RowNoteKind[] }>, onText: string | null, deck: boolean): string[] {
  const items = rows.filter((r) => !r.total);
  const who = (kind: RowNoteKind): string | null => {
    const mine = items.filter((r) => r.markers.includes(kind)), totals = rows.filter((r) => r.total && r.markers.includes(kind));
    if (mine.length + totals.length === 0) return null;
    return [mine.length > 0 ? rowNames(mine, items) : '', totals.length > 0 ? `the total ${totals.length === 1 ? 'row' : 'rows'} ${totals.map((r) => r.name).join(', ')}` : ''].filter((x) => x !== '').join('; ');
  };
  const irr = who('irr-file');
  const out = irr === null ? [] : [noted(`From the ${deck ? 'transactions file' : "IRR file's transactions for this client"}: ${irr}.`)];
  /* CR-0072: the slide's foot has two lines, so a second note points at the first for the rows and the date */
  (['annual', 'absolute'] as const).map((k) => ({ k, of: who(k) })).filter((x): x is { k: RowsKind; of: string } => onText !== null && x.of !== null).forEach(({ k, of }, i) => {
    out.push(deck && i > 0 ? absoluteNoteDeck(of) : deck ? rowsKindNote(k, onText!, of).replace('base file', () => 'portfolio file') : rowsKindNote(k, onText!, of));
  });
  return out;
}

/**
 * CR-0085: the notes of a table whose total rows show averages: which rows, and of what; for a client with transactions, why those rows are
 * not calculated from them; and the share of the value an average stands on where that is not the whole.
 */
function averageNotes(lines: readonly Line[], items: readonly HoldingsSheetRow[], what: string, withFlows: boolean, deck: boolean): string[] {
  const bm = deck ? 'benchmark XIRR' : 'BMXIRR';
  const file = deck ? 'portfolio' : 'base';
  const shares: string[] = [];
  const signed: string[] = [];
  const who: string[] = [];
  const whys = new Map<string, string[]>();
  const because = (why: string, path: string): void => { const l = whys.get(why); if (l) l.push(path); else whys.set(why, [path]); };
  const below = new Set(items.filter((r) => r.level === 'item' && r.cmv.kind === 'value' && r.cmv.v < 0).flatMap((r) => r.holdingIds as string[]));
  for (const { r, path } of lines) {
    if (r.level === 'item' || (!r.xirrAverage && !r.bmXirrAverage)) continue;
    const sides = averagedSides(r);
    who.push(sides === 'both' ? path : `${path} (${sides === 'XIRR' ? 'XIRR' : bm} only)`);
    const x = r.xirrAverage && short(r.xirrCoveragePct) ? averagePct(r.xirrCoveragePct!) : null;
    const b = r.bmXirrAverage && short(r.bmXirrCoveragePct) ? averagePct(r.bmXirrCoveragePct!) : null;
    /* a share of a value that a negative market value reduces says nothing: the row is named without one */
    if ((x !== null || b !== null) && r.holdingIds.some((id) => below.has(id))) signed.push(path);
    else if (x !== null) shares.push(`${path} on ${x}${r.bmXirrAverage && b !== x ? ` (${bm} on ${b ?? '100%'})` : ''}`);
    else if (b !== null) shares.push(`${path} ${bm} on ${b}`);
    if (r.xirrAverageWhy !== undefined) because(r.xirrAverageWhy, path);
    if (r.bmXirrAverageWhy !== undefined && r.bmXirrAverageWhy !== r.xirrAverageWhy) because(r.bmXirrAverageWhy, `${path} (${bm}${r.xirrAverage ? '' : ' only'})`);
  }
  if (who.length === 0) return [];
  const out = [noted(withFlows
    ? `${who.join(', ')}: XIRR and ${bm} are averages weighted by market value, from the XIRR of each holding: its transactions' where the report has them, else the ${file} file's XIRR; a holding whose transactions give none is left out; ${bm} the same way.`
    : `${what}: XIRR and ${bm} are averages of the ${file} file's figures, weighted by market value.`)];
  if (withFlows && whys.size > 0) out.push(`Not calculated from transactions for ${[...whys].map(([why, paths]) => `${paths.join(', ')}: ${plainText(why)}`).join('; ')}.`);
  if (shares.length > 0) out.push(`${AVERAGE_PART_LEAD}: ${shares.join('; ')} of its value.`);
  if (signed.length > 0) out.push(`${AVERAGE_PART_LEAD} and a market value above zero: ${signed.join(', ')} (no share is given, as a market value is negative).`);
  return out;
}

/** A reason as one sentence: capital first, a full stop at the end, no en or em dash. */
function sentence(reason: string): string {
  const t = plainText(reason);
  if (t === '') return 'No reason was given.';
  const c = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : c + '.';
}

/** CR-0028: `returns` is the accepted IRR file's returns, null or absent with none: its holding flow index for the
 *  rows of several holdings. */
export function buildHoldingsVM(review: Review, opts: { returns?: ReviewReturns | null; deck?: boolean } = {}): HoldingsVM {
  const deck = opts.deck === true;
  const sheets = computeHoldingsSheets(review.holdings, { flows: opts.returns?.holdingFlows ?? null, deck });
  return {
    columns: holdingsColumns(review.displayUnit),
    clients: sheets.map((s, i) => clientVM(s, review, i, deck, opts.returns?.holdingFlows ?? null)),
    empty: sheets.length === 0 ? 'No included holding: the holdings appear once a base file with market values is accepted.' : null,
  };
}
