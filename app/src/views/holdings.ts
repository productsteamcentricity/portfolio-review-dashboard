// View-model of section 5's holdings (parity rows U-23, E-25; the live page's renderHoldings and CZHOLD columns,
// 11_app_ui.js:602-667). Selection, order and labels only: engine/aggregate/holdings-sheet.ts computes every figure.
//   - one table per client, highest CMV first, titled with the analyst's label, else the file's, else "Client not given";
//   - the columns of the live page: Instrument Name (always shown), Purchase Date, Distributor, Invested Value, Current
//     Market Value, Total Gain/Loss (in the review's unit), Allocation %, XIRR %, BMXIRR %, Absolute Return %;
//   - markers: ‡ where a holding has no invested value (KI-007), † where a row of several holdings is shown on part of
//     its value (CR-0028: its holdings with transactions hold 90% or more, under 100%; the figure carries "p"); each
//     marker's note is given once per client, the † note with each row's share;
//   - CR-0028 (KI-535): the asset, product and Grand Total rows are the sleeve rule's (engine/returns/sleeve-xirr.ts,
//     through engine/aggregate/holdings-sheet.ts), never a CMV-weighted average; a row with no figure is a dash, its
//     reason listed under the table; the caption is per client (KI-121) and follows the holdings' rows;
//   - section 5, the C-21 slide and the workbook's client sheets read the same flow index (the cross-output rule).
//     irrHookFrom (NB-03's adapter) is kept for its other readers and is no longer read by the sheets.
// Sentences never contain an en or em dash (D-029).

import type { Review } from '../model/review.ts';
import type { ClientHoldingsSheet, HoldingsSheetRow, IrrAggregateHook } from '../engine/aggregate/holdings-sheet.ts';
import type { CellDisplay } from './format.ts';
import type { Value } from '../model/value.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts';
import { STATUS } from '../model/status.ts';
import { missing } from '../engine/value.ts';
import { computeHoldingsSheets } from '../engine/aggregate/holdings-sheet.ts';
import { irrAggregateFor } from '../engine/returns/irr-aggregate.ts';
import { PARTIAL_MARKER } from '../config/formats.ts';
import { NOT_GIVEN } from '../engine/aggregate/entities.ts';
import { formatDay } from '../engine/dates.ts';
import { displayMoney, displayPct, plainText, plural, unitHeader } from './format.ts';
import { ZERO_TOTAL_NOTE } from './notes.ts';
import { sleevePct, type HoldingFlowIndex } from '../engine/returns/sleeve-xirr.ts';

export type HoldingsColumnId = 'name' | 'purchaseDate' | 'distributor' | 'invested' | 'cmv' | 'gain' | 'allocation' | 'xirr' | 'bmXirr' | 'absReturn';
export type HoldingsColumn = { id: HoldingsColumnId; label: string; locked: boolean; numeric: boolean };

export type HoldingsRowVM = {
  level: HoldingsSheetRow['level'];
  name: string;
  purchaseDate: string;
  distributor: string;
  cells: Record<Exclude<HoldingsColumnId, 'name' | 'purchaseDate' | 'distributor'>, CellDisplay>;
  /** '‡', '†' and '§' markers after the name. */
  markers: string[];
};

/** `sheet` is the engine's rows (Crore), for the workbook's client sheets (exports/xlsx/sheets/client-holdings.ts). */
export type HoldingsClientVM = { key: string; title: string; caption: string; rows: HoldingsRowVM[]; notes: string[]; sheet: ClientHoldingsSheet };
export type HoldingsVM = { columns: HoldingsColumn[]; clients: HoldingsClientVM[]; empty: string | null };

const DAGGER = String.fromCharCode(0x2020);
const DOUBLE_DAGGER = String.fromCharCode(0x2021);
const SECTION = String.fromCharCode(0x00a7);
/** The sentence of a client's total below zero, word for word as decided (D124 (3)). */
export const CLIENT_NEGATIVE_TOTAL_NOTE = "The client's total market value is below zero, so each share of it is not applicable.";

/**
 * The holdings sheet's IRR hook over the accepted IRR file's returns, or undefined (no file: the CMV-weighted path).
 * S1 of the follow-up's financial review: the adapter answers null for an asset or product label the IRR file does not
 * use under the client. When some of the line's holdings nevertheless have flows under that client (filed under another
 * asset or product label), the base file's figure would stand beside an IRR file that holds those flows, so the line is
 * a dash, NOT COMPARABLE, with that reason. A line none of whose holdings has a flow keeps the CMV-weighted path.
 * M1 of the Gate B of d93da80: "has a flow" is read from the file, not from the tree. A holding whose instrument has
 * flows but is left out of the IRR tree for an invalid benchmark (OD-4) is in no node, yet it is not without flows
 * (`reconciliation.holdingsWithoutFlows`); its line is a dash with that reason too, so a table that has rows from the
 * IRR file never shows the base file's figure for a line whose holdings have flows in that file.
 * Not covered: a client whose every instrument with flows is left out has no node at all, so the adapter answers null
 * for every line and the whole table is the base file's, under the caption that says so (an owner question).
 */
export function irrHookFrom(returns: ReviewReturns | null | undefined, opts: { deck?: boolean } = {}): IrrAggregateHook | undefined {
  if (!returns) return undefined;
  const family = returns.scopes.find((x) => x.scope.kind === 'family');
  return (clientId, scope) => {
    if (clientId === null) return null;
    const ids = [...scope.holdingIds];
    const r = irrAggregateFor(returns, clientId, { ...scope, holdingIds: ids }, opts);
    if (r !== null || scope.asset === undefined || !family) return r;
    const client = family.result.tree.find((n) => n.level === 'client' && n.clientId === clientId);
    if (!client) return null;
    const inTree = new Set<string>(client.holdingIds);
    const noFlow = new Set<string>(family.result.reconciliation.holdingsWithoutFlows);
    /* in the client's tree, so under another asset or product label; or with flows in the file and in no node */
    const elsewhere = ids.filter((id) => inTree.has(id)).length;
    const leftOut = ids.filter((id) => !inTree.has(id) && !noFlow.has(id)).length;
    if (elsewhere + leftOut === 0) return null;
    const verb = (n: number): string => (n === 1 ? 'has' : 'have');
    // W-163 (D189 U5): a client slide (`deck`) says "the transactions file" and "the portfolio file"
    const irrFile = opts.deck === true ? 'the transactions file' : 'the IRR file';
    const baseFile = opts.deck === true ? 'the portfolio file' : 'the base file';
    const other = `flows in ${irrFile} under another asset or product label`;
    const out = 'that are left out of the IRR tree for an invalid benchmark';
    const of = `of ${ids.length} on this line`;
    const what = leftOut === 0 ? `${plural(elsewhere, 'holding', 'holdings')} ${of} ${verb(elsewhere)} ${other}`
      : elsewhere === 0 ? `${plural(leftOut, 'holding', 'holdings')} ${of} ${verb(leftOut)} flows in ${irrFile} ${out}`
        : `${plural(elsewhere, 'holding', 'holdings')} ${of} ${verb(elsewhere)} ${other} and ${leftOut} ${verb(leftOut)} flows ${out}`;
    const m = missing(STATUS.NOT_COMPARABLE, `${what}, so the line's XIRR cannot be read from ${irrFile}, and ${baseFile}'s figure is not shown in its place.`);
    return { fund: m, bench: m, basis: 'irr-tree' };
  };
}

export function holdingsColumns(unit: Review['displayUnit']): HoldingsColumn[] {
  const u = unitHeader(unit);
  return [
    { id: 'name', label: 'Instrument Name', locked: true, numeric: false },
    { id: 'purchaseDate', label: 'Purchase Date', locked: false, numeric: false },
    { id: 'distributor', label: 'Distributor', locked: false, numeric: false },
    { id: 'invested', label: `Invested Value ${u}`, locked: false, numeric: true },
    { id: 'cmv', label: `Current Market Value ${u}`, locked: false, numeric: true },
    { id: 'gain', label: `Total Gain/Loss ${u}`, locked: false, numeric: true },
    { id: 'allocation', label: 'Allocation %', locked: false, numeric: true },
    { id: 'xirr', label: 'XIRR %', locked: false, numeric: true },
    { id: 'bmXirr', label: 'BMXIRR %', locked: false, numeric: true },
    { id: 'absReturn', label: 'Absolute Return %', locked: false, numeric: true },
  ];
}

/* S4: the dagger whenever the figure carries "p" (a share below 100%), so the "p" legend always has its note */
const short = (v: Value<number> | undefined): boolean => v !== undefined && v.kind === 'value' && v.v < 100;

function rowVM(r: HoldingsSheetRow, unit: Review['displayUnit'], mixed: boolean): HoldingsRowVM {
  const markers: string[] = [];
  if (r.level === 'item' && r.invested.kind !== 'value') markers.push(DOUBLE_DAGGER);
  if (r.level !== 'item' && (short(r.xirrCoveragePct) || short(r.bmXirrCoveragePct))) markers.push(DAGGER);
  if (mixed && fromIrr(r)) markers.push(SECTION);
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
      xirr: displayPct(r.xirr),
      bmXirr: displayPct(r.bmXirr),
      absReturn: displayPct(r.absReturnPct),
    },
    markers,
  };
}

/** W-186 (D213): a row whose XIRR and BMXIRR are the IRR file's: a subtotal from its aggregates, or a holding joined to its
 * transactions (engine/returns/holding-returns.ts). */
const fromIrr = (r: HoldingsSheetRow): boolean => (r.xirrSource === 'irr' && (r.xirr.kind === 'value' || r.bmXirr.kind === 'value')) || r.holdingSource === 'irr-file';

/**
 * W-56b F2: where each row's XIRR and BMXIRR come from, by row kind, as the screen and the C-21 slide say it (the caption).
 * A holding's row is the holding's own figure: the IRR file's when the holding is joined to its transactions (W-186, D213:
 * holdingSource 'irr-file'), else the base file's; the asset, product and Grand Total rows are the IRR file's ('irr') or
 * their holdings' figures weighted by market value ('cmv-weighted'). `base`, `irr` and `mixed` are the tables whose
 * holdings' rows are all the base file's; `all` and `rows` those with a holding's row from the IRR file (W-186). No
 * figure or source changes here: the words follow the sources.
 */
const SLEEVE_WORDS = 'a row of several holdings is the XIRR of the pooled transactions of its holdings that have them, shown when they hold at least 90% of its value';
const SLEEVE_WORDS_DECK = 'a row of several holdings is the XIRR of the pooled transactions of its holdings that have them, shown when they hold at least 90% of its value';
/* CR-0028 (KI-535): no row is a CMV-weighted average of its holdings' figures; `base` a table whose holdings' rows are all
   the base file's, `all` one whose holdings' rows are all the IRR file's, `rows` one that mixes the two */
export const XIRR_CAPTION = {
  base: `XIRR and BMXIRR: each holding's row is the base file's figure; ${SLEEVE_WORDS} (IRR file).`,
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
  base: `XIRR and benchmark XIRR (BMXIRR): each holding's row is the portfolio file's figure; ${SLEEVE_WORDS_DECK} (transactions file).`,
  all: `XIRR and benchmark XIRR (BMXIRR): each holding's row is from the transactions file for this client; ${SLEEVE_WORDS_DECK}.`,
  rows: `XIRR and benchmark XIRR (BMXIRR): the rows marked ${SECTION} are from the transactions file for this client; the other holdings' rows are the portfolio file's figures; ${SLEEVE_WORDS_DECK}.`,
} as const;

function clientVM(s: ClientHoldingsSheet, review: Review, index: number, deck = false): HoldingsClientVM {
  // W-163 (D189 U5): the words a client slide prints (`deck`); the screen and the workbook keep theirs
  const cap = deck ? XIRR_CAPTION_DECK : XIRR_CAPTION;
  const bm = deck ? 'benchmark XIRR' : 'BMXIRR';
  const analyst = s.clientId ? review.labels.clients[s.clientId] : undefined;
  const title = plainText(analyst ?? s.clientLabel ?? NOT_GIVEN.client.label);
  // W-186 (D213): a holding's row is the IRR file's when the holding is joined to its transactions. CR-0028: a row of
  // several holdings is always the sleeve rule's, so the caption follows the holdings' rows alone.
  const items = s.rows.filter((r) => r.level === 'item');
  const itemIrr = items.filter((r) => r.holdingSource === 'irr-file').length;
  const all = itemIrr > 0 && itemIrr === items.length;
  const mixed = itemIrr > 0 && !all;
  const caption = itemIrr === 0 ? cap.base : all ? cap.all : cap.rows;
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
    notes.push(`${DOUBLE_DAGGER} Invested value, gain/loss and absolute return count only the holdings that have an invested value: ${plural(noInvRows.length, 'holding', 'holdings')} without one (${shareText}).`);
  }
  /* CR-0028: the rows shown on part of their value, each with the share its holdings with transactions hold */
  {
    const parts: string[] = [];
    let a: HoldingsSheetRow | null = null;
    for (const r of s.rows) {
      if (r.level === 'asset') a = r;
      if (r.level === 'item' || !short(r.xirrCoveragePct)) continue;
      const p = plainText(r.level === 'product' && a ? `${a.label} / ${r.label}` : r.label);
      parts.push(`${p} on ${sleevePct((r.xirrCoveragePct as { v: number }).v / 100)} of its value`);
    }
    if (parts.length > 0) notes.push(`${DAGGER} XIRR and ${bm} of the holdings with transactions only: ${parts.join('; ')}.`);
  }
  void f;
  /* N2: a subtotal the IRR file cannot give is blank with its reason, per row; never the CMV-weighted figure instead.
     S3 (the follow-up's financial review): a CMV-weighted subtotal that is NOT COMPARABLE (market values of both signs,
     N3) is listed the same way; its other blanks are counted by the dagger note.
     A product row that holds exactly its asset row's holdings, with the same blanks, shares the asset row's note. */
  /* CR-0028 (rule 3: a blank and its reason): a row of several holdings with no figure is listed with the sleeve rule's
     reason, the rows of one reason together; a holding's blank from the IRR file (W-186, D213) is listed the same way */
  type Blank = { paths: string[]; text: string };
  const blanks: Blank[] = [];
  const add = (path: string, text: string): void => {
    const b = blanks.find((x) => x.text === text);
    if (b) b.paths.push(path); else blanks.push({ paths: [path], text });
  };
  let asset: HoldingsSheetRow | null = null;
  for (const r of s.rows) {
    if (r.level === 'asset') asset = r;
    if (r.level === 'item' && r.holdingSource !== 'irr-file') continue;
    if (r.level !== 'item' && r.xirrSource !== 'irr') continue;
    const fx = r.xirr.kind === 'missing' ? sentence(r.xirr.reason) : null;
    const bx = r.bmXirr.kind === 'missing' ? sentence(r.bmXirr.reason) : null;
    if (fx === null && bx === null) continue;
    const from = r.level === 'item' ? (deck ? ' from the transactions file' : ' from the IRR file') : '';
    const path = plainText(r.level === 'product' && asset ? `${asset.label} / ${r.label}` : r.label);
    if (fx !== null && fx === bx) add(path, `XIRR and ${bm}${from} are blank. ${fx}`);
    else {
      if (fx !== null) add(path, `XIRR${from} is blank. ${fx}`);
      if (bx !== null) add(path, `${bm}${from} is blank. ${bx}`);
    }
  }
  for (const b of blanks) notes.push(`${b.paths.join(', ')}: ${b.text}`);
  const rows = s.rows.map((r) => rowVM(r, review.displayUnit, mixed));
  if (rows.some((r) => Object.values(r.cells).some((c) => c.marker === PARTIAL_MARKER))) {
    /* the legend names the notes the table has (the ‡ note for invested values, the † note for XIRR and BMXIRR) */
    const named = [s.partial ? DAGGER : null, noInvRows.length > 0 ? DOUBLE_DAGGER : null].filter((x): x is string => x !== null);
    const which = named.length === 2 ? `the ${DAGGER} and ${DOUBLE_DAGGER} notes above give` : named.length === 1 ? `the ${named[0]} note above gives` : 'the notes above give';
    notes.push(`A figure marked ${PARTIAL_MARKER} counts only part of its row's holdings; ${which} the counts.`);
  }
  return { key: s.clientId ?? `no-client-${index}`, title, caption, rows, notes, sheet: s };
}

/** A reason as one sentence: capital first, a full stop at the end, no en or em dash. */
function sentence(reason: string): string {
  const t = plainText(reason);
  if (t === '') return 'No reason was given.';
  const c = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : c + '.';
}

/** CR-0028: `flows` is the accepted IRR file's holding flow index (ReviewReturns.holdingFlows), null or absent with none;
 *  `irr` is no longer read (kept so a caller's call compiles). */
export function buildHoldingsVM(review: Review, opts: { irr?: IrrAggregateHook; flows?: HoldingFlowIndex | null; deck?: boolean } = {}): HoldingsVM {
  const sheets = computeHoldingsSheets(review.holdings, { flows: opts.flows ?? null, deck: opts.deck === true });
  return {
    columns: holdingsColumns(review.displayUnit),
    clients: sheets.map((s, i) => clientVM(s, review, i, opts.deck === true)),
    empty: sheets.length === 0 ? 'No included holding: the holdings appear once a base file with market values is accepted.' : null,
  };
}
