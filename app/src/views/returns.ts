// The returns view-model (M3a wiring, NB-03; parity rows U-13, U-25, U-28, U-58, U-69, E-29, E-142; OD-4; D-029):
// per scope the headline (fund XIRR against benchmark XIRR, the flows and the period), the IRR tree, the contributors,
// laggards and drags with the method labelled (R-AN-10), and the reconciliation notes as plain sentences. Also the words
// of the IRR slot of section 1 and its import notes. Select, order and label only: every number is the engine's, and
// views/format.ts turns it into text; the " pp" suffix of a contribution is added here. A missing figure is the marker
// alone in its cell, with its reason in a note; text from the file passes through plainText (no en or em dash), and the
// tree's blank label (the dash) is shown alone, never inside a sentence. Pure: no browser global.

import type { Review } from '../model/review.ts';
import type { Value } from '../model/value.ts';
import type { MissingStatus } from '../model/status.ts';
import type { IrrLevel, ReturnsCoverage, ScopeReturns } from '../model/returns.ts';
import type { IrrSkipReason } from '../model/transactions.ts';
import type { Severity } from '../model/validation.ts';
import type { SourceFile, UploadStage } from '../model/source.ts';
import type { ClientId, HoldingId } from '../model/ids.ts';
import type { ReturnsDates, ReviewReturns, ReviewScopeReturns } from '../engine/returns/review-returns.ts';
import type { LoadedIrrFile } from '../ingest/load-irr.ts';
import type { Figure, Note } from './overview-vm.ts';
import type {
  IrrImportVM, IrrSlotVM, ReturnsContributionLine, ReturnsContributionRow, ReturnsList, ReturnsListId, ReturnsScopeVM, ReturnsTreeRow,
  ReturnsUnassigned, ReturnsVM,
} from './returns-vm.ts';
import type { Scope } from '../model/scope.ts';
import { BLANK_LABEL } from '../engine/returns/irr-tree.ts';
import { STATUS } from '../model/status.ts';
import { missing } from '../engine/value.ts';
import { computeScopeReturns } from '../engine/returns/scope.ts';
import { rowsOnOf } from '../engine/returns/holding-returns.ts';
import type { RowsKind } from '../engine/returns/rows-xirr.ts';
import { noteWords, rowNames, rowsKindNote } from './note-mark.ts';
import { rowsOnText } from './holdings.ts';
import { holdingInScope, scopeKeyOf, scopeLabelOf } from '../engine/scope.ts';
import { indexFundIds } from '../engine/returns/index-holding.ts';
import { trackersNamed } from '../engine/returns/own-index.ts';
import { excessByHolding, type PerformanceResult } from '../engine/returns/performance.ts';
import { formatDay } from '../engine/dates.ts';
import { STATUS_PHRASE, displayMoney, displayNumber, displayPct, formatIndian, plainText, plural, scaleMoney, unitHeader } from './format.ts';
import { NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from './notes.ts';
import { CLIENT_NEGATIVE_TOTAL_NOTE } from './holdings.ts';
import { deckScopeReason } from './lookthrough.ts';

/** The method label of the contributions (R-AN-10; E-29). */
export const CONTRIBUTION_METHOD_TEXT: Readonly<Record<ScopeReturns['contributions']['method'], string>> = {
  'allocation-x-xirr': 'allocation x XIRR (an approximation, not an attribution)',
};

/** How the XIRR figures are computed (MOD-04 condition 3; Q-60), on screen and in the Fund IRR sheet. */
export const XIRR_BASIS_TEXT = 'XIRR computed by the app (actual/365); an Excel XIRR check column comes later.';

/** MOD-04 condition 2: shown whenever an IRR file is loaded. */
export const IRR_ISSUES_NOTICE = 'The notes on this file do not stop any download.';

/** The D13 note: no reconcile rule is defined, so every scope counts as reconciled. */
export const RECONCILE_D13_TEXT = 'No reconcile rule is set yet, so the flows are taken as reconciled.';

/** The id of the D11 note naming the holdings without flows (they keep the base file's XIRR). */
export const HOLDINGS_WITHOUT_FLOWS_NOTE = 'holdings-without-flows';

/**
 * The D11 note as built: its text and the names it is built from, in the base file's order (W-135). The names travel
 * with the note so that a shorter form is built from them, never by splitting the text (a fund name may hold a comma).
 * `largestFirst` (W-141; D108 as revised by D111, the Moderator's decisions under the owner's delegation of 10 Dec 2026;
 * he can overturn them) holds the same names ordered by the holding's current market value, largest first, a holding
 * with no value figure last, ties in the base file's order: the order a shortened note names them in (C-24 only).
 */
export type HoldingsWithoutFlowsNote = Note & { names: readonly string[]; largestFirst: readonly string[]; noContribution?: true; contribution?: 'some' };

/**
 * How holdingsWithoutFlowsText builds a note: `order` names a shortened note's holdings; `deck` drops the "(D11)" id.
 * `noContribution` (W-152; the Moderator's decision D152, under the owner's delegation of 10 Dec 2026; he can overturn it):
 * at a scope whose total market value is at or below zero no contribution prints, so the clause "so its contribution uses
 * the base file's XIRR (D11)" is left out; the rest of the note stays. Set from Contributions.base, never from words.
 * W-154 (the Moderator's decision D178, under the owner's delegation of 10 Dec 2026; he can overturn it): the clause
 * prints only for a holding that has a contribution. `noContribution` is also set on a note none of whose holdings has
 * one; `contribution: 'some'` marks a note where only some have one (always two holdings or more, so always plural):
 * "so any contribution they have uses the base file's XIRR" (D185, which replaces D178's mixed words). Both are set from Contributions (its base and its
 * rows' holding ids), never from words.
 */
export type HoldingsWithoutFlowsForm = { order?: readonly string[]; deck?: boolean; countOnly?: boolean; noContribution?: boolean; contribution?: 'some' };

/** W-152: the id of the note naming the holdings whose join to a similar IRR name was refused (they keep the base file's XIRR). */
export const REFUSED_JOINS_NOTE = 'refused-joins';

/**
 * W-152: the refused-joins note as built. `names` holds one item per holding, "<holding> (similar name: <IRR name>)" or
 * "(similar names: A, B)", in the base file's order; `largestFirst` the same items by current market value (W-141's
 * order). `lines` and `d11Lines` (C-24 only) are the contributions lines holding a refused holding and a holding of the
 * D11 note: a printed line protects the note its holdings are in.
 */
export type RefusedJoinsNote = HoldingsWithoutFlowsNote & { lines: readonly string[]; d11Lines: readonly string[] };

/** The list part of a named note: every name, or the first `shown` of `form.order` and "and K other holdings". */
function namedList(lead: string, names: readonly string[], shown: number, form: HoldingsWithoutFlowsForm): string {
  const n = names.length;
  const k = Math.max(1, Math.floor(shown));
  const others = n - k;
  const list = k >= n ? names.join(', ')
    : `${(form.order ?? names).slice(0, k).join(', ')} and ${formatIndian(others, 0)} ${others === 1 ? 'other holding' : 'other holdings'}`;
  return form.countOnly === true ? `${lead}.` : `${lead}: ${list}.`;
}

/** The clause on the base file's XIRR of a D11 or refused-joins note; empty where no contribution prints (D152). */
function contributionClause(n: number, form: HoldingsWithoutFlowsForm): string {
  if (form.noContribution === true) return '';
  const verb = form.contribution === 'some' ? 'any contribution they have uses' : n === 1 ? 'its contribution uses' : 'their contributions use';
  // W-163 (the Moderator's decision D189 (2) U5, U8 under the owner's delegation of 10 Dec 2026; he can overturn it): a client
  // slide (`form.deck`) says "the portfolio file"
  return `, so ${verb} ${form.deck === true ? 'the portfolio file\'s XIRR' : 'the base file\'s XIRR'}`;
}

/**
 * W-152: the refused-joins note over `items` (see RefusedJoinsNote), in the words of the Moderator's decisions D147 and
 * D149 (under the owner's delegation of 10 Dec 2026; he can overturn them): it never says the two names are one fund.
 * `shown`, `form.order`, `form.countOnly` and `form.deck` work as for holdingsWithoutFlowsText (C-24: W-141, D114).
 */
export function refusedJoinsText(items: readonly string[], shown: number = items.length, form: HoldingsWithoutFlowsForm = {}): string {
  const n = items.length;
  // W-163 (D189 U5, U8): a client slide says "this portfolio" and "the transactions file"
  const lead = form.deck === true
    ? `${plural(n, 'holding of this portfolio is', 'holdings of this portfolio are')} not matched to the flows the transactions file holds under a similar name${contributionClause(n, form)}`
    : `${plural(n, 'holding of this scope is', 'holdings of this scope are')} not matched to the flows the IRR file holds under a similar name${contributionClause(n, form)}`;
  return namedList(lead, items, shown, form);
}

/**
 * The D11 note over `names` (the scope's holdings without flows, in the base file's order; N = names.length, the true
 * count). With `shown` below N (C-24 only: D89, then D104 and D108 as revised by D111, the Moderator's decisions under the
 * owner's delegation of 10 Dec 2026; he can overturn them) it names the first `shown` holdings of `form.order` (the
 * largest first; `names` when not given), then "and K other holdings" ("and 1 other holding"; K = N - shown), the form
 * of the Review Snapshot's shortened list (ruling 23, "N other funds") with this list's own noun; never fewer than one
 * name. With `shown` at or above N it is the full note in the base file's order. `form.deck` (D102, D111: no decision
 * id on a client slide) leaves out "(D11)"; without it the note is the screen's and the workbook's text unchanged.
 */
export function holdingsWithoutFlowsText(names: readonly string[], shown: number = names.length, form: HoldingsWithoutFlowsForm = {}): string {
  const n = names.length;
  // W-141b, D114 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it; it revises
  // D89's "never fewer than one name"): `form.countOnly` (C-24 only, when even one name does not fit beside the protected
  // sentences) gives the same sentence with its list of names left out, the count N kept.
  // W-163 (D189 U8): a client slide says "this portfolio"
  const lead = `${plural(n, form.deck === true ? 'holding of this portfolio has' : 'holding of this scope has', form.deck === true ? 'holdings of this portfolio have' : 'holdings of this scope have')} no flow in the transactions file${contributionClause(n, form)}`;
  return namedList(lead, names, shown, form);
}

/** The names a D11 note (or, W-152, a refused-joins note) was built from, or null for any other note (or a note without its names). */
export function holdingsWithoutFlowsNames(note: Note): readonly string[] | null {
  if (note.id !== HOLDINGS_WITHOUT_FLOWS_NOTE && note.id !== REFUSED_JOINS_NOTE) return null;
  const names = (note as Partial<HoldingsWithoutFlowsNote>).names;
  return Array.isArray(names) && names.every((x) => typeof x === 'string') ? names : null;
}

/** The names of a D11 note, largest current market value first (W-141); its names in file order when it has no such list. */
export function holdingsWithoutFlowsLargestFirst(note: Note): readonly string[] | null {
  const names = holdingsWithoutFlowsNames(note);
  if (names === null) return null;
  const order = (note as Partial<HoldingsWithoutFlowsNote>).largestFirst;
  return Array.isArray(order) && order.length === names.length && order.every((x) => typeof x === 'string') ? order : names;
}

/**
 * The order of a shortened D11 note (W-141; D108 as revised by D111): the holdings by current market value, descending
 * (a negative value after every positive one, by value), a holding with no value figure last, ties in the base file's
 * order (a stable sort).
 */
export function largestFirst<T>(items: readonly T[], value: (x: T) => Value<number> | undefined): T[] {
  const v = (x: T): number | null => {
    const c = value(x);
    return c !== undefined && c.kind === 'value' && Number.isFinite(c.v) ? c.v : null;
  };
  return items.map((x, i) => ({ x, i, v: v(x) }))
    .sort((a, b) => (a.v === null ? (b.v === null ? a.i - b.i : 1) : b.v === null ? -1 : b.v - a.v || a.i - b.i))
    .map((e) => e.x);
}

/**
 * The ids the notes of this view-model carry (D13, OD-4, E-142), which a client slide leaves out (D102; D111, the
 * Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the id and the space before it,
 * in the note's fixed wording (it comes before any name the note lists). The screen and the workbook keep them.
 */
const DECK_DROPPED_ID: Readonly<Record<string, string>> = {
  'reconcile-d13': '', 'irr-only-clients': '', redeemed: '', 'not-matched': '', 'invalid-benchmark': '', unassigned: '',
};

/** W-152: whether a D11 or refused-joins note leaves out its contribution clause (D152; set from Contributions.base). */
export function noContributionOf(note: Note): boolean {
  return (note as Partial<HoldingsWithoutFlowsNote>).noContribution === true;
}

/**
 * W-154: the contribution form of a D11 or refused-joins note, as the note carries it: `{ noContribution: true }` (D152;
 * D178: none of its holdings has a contribution), `{ contribution: 'some' }` (D178: only some have one), or `{}`.
 */
export function contributionFormOf(note: Note): Pick<HoldingsWithoutFlowsForm, 'noContribution' | 'contribution'> {
  if (noContributionOf(note)) return { noContribution: true };
  return (note as Partial<HoldingsWithoutFlowsNote>).contribution === 'some' ? { contribution: 'some' } : {};
}

/** A note's text as a client slide prints it: without the decision or parity id (D102; D111); the D11 note in full, without "(D11)". */
export function deckNoteText(note: Note): string {
  const names = holdingsWithoutFlowsNames(note);
  const contribution = contributionFormOf(note);
  if (names !== null && note.id === REFUSED_JOINS_NOTE) return refusedJoinsText(names, names.length, { deck: true, ...contribution });
  if (names !== null) return holdingsWithoutFlowsText(names, names.length, { deck: true, ...contribution });
  if (note.id === HOLDINGS_WITHOUT_FLOWS_NOTE) return note.text.replace('', '');
  // W-163 (D193): the names rule note's lead in the slide's words, by the note's id (the clients' names are kept as they are)
  if (note.id === BASE_CLIENTS_NOTE && note.text.startsWith(BASE_CLIENTS_LEAD)) return `${BASE_CLIENTS_LEAD_DECK}${note.text.slice(BASE_CLIENTS_LEAD.length)}`;
  // W-163 fix round (D193): a missing figure's note (reasonNote) carries the engine's reason in brackets: its deck form
  if (note.id.startsWith('missing-') && note.text.startsWith(SCREEN_MISSING_LEAD) && note.text.endsWith(').')) {
    const open = note.text.indexOf(' (', SCREEN_MISSING_LEAD.length);
    if (open > 0) return `${note.text.slice(0, open + 2)}${deckScopeReason(note.text.slice(open + 2, -2))}).`;
  }
  const id = DECK_DROPPED_ID[note.id];
  return id === undefined ? note.text : note.text.replace(id, '');
}

/**
 * W-115c: whether a client slide prints this note at all. The reconcile note (id 'reconcile-d13') is never printed on a deck
 * (D126 (3), the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it: no reconcile rule exists,
 * so a short form would read as a check that passed); the line on flows without a distributor is not printed when it counts no
 * flow (a deck form proposed by W-115c, awaiting the Moderator's wording, D126 (3)). Chosen by id and by the count, never by
 * matching words. The screen and the workbook keep both.
 */
export function printedOnDeck(note: Note, scope: Pick<ReturnsScopeVM, 'unassigned'>): boolean {
  if (note.id === 'reconcile-d13') return false;
  // W-186: the slide says the source in its own sentence (C-24 C24_SOURCE_BASE)
  if (note.id === BASE_XIRR_NOTE) return false;
  if (note.id === 'unassigned' && scope.unassigned !== null && scope.unassigned.flows === 0) return false;
  return true;
}

/** The contributors list's empty sentence when no line contributes positively (E-29). */
export const NO_CONTRIBUTOR_TEXT = 'No line contributes positively, so no line is called a contributor.';
/** The same sentence as a client slide prints it, with its basis (CR-0058). */
export const NO_CONTRIBUTOR_DECK_TEXT = 'No line has contributed positively since purchase (XIRR), so no line is called a contributor.';

/** The empty state of section 4. */
export const RETURNS_EMPTY = 'The returns of the family, each client and each distributor appear here once a transactions (IRR) file is accepted in section 1.';

/** CR-0036: the heads of the lists' last column; the laggards' by their one basis (CR-0072). */
export const CONTRIBUTION_HEAD = 'Contribution';
export const AGAINST_HEADS: Readonly<Record<ScopeReturns['contributions']['laggardBasis'], string>> = { xirr: 'XIRR less Benchmark', '3Y': '3Y Return less Benchmark' };
/** CR-0072: a line without a return against a benchmark on the laggards' basis. */
const NO_RETURN_AGAINST: typeof AGAINST_HEADS = { xirr: 'no return since purchase against a benchmark', '3Y': 'no 3Y return against a benchmark' };
/** CR-0072: why a contributor is among the laggards too, in its row there. */
export const BOTH_LISTS: typeof AGAINST_HEADS = {
  xirr: 'Also a contributor: its return is positive, but below its benchmark.',
  '3Y': 'Also a contributor since purchase; behind its category benchmark over 3 years.',
};
/** CR-0072: how a laggard is ranked whose folios have no one XIRR together. */
export const WEIGHTED_FOLIOS = "a fund whose row shows several XIRRs is ranked by its folios' own gaps, weighted by market value";
/** CR-0036: the id and text of the note on how the laggards are ranked. */
export const LAGGARDS_NOTE = 'laggards-basis';
export function laggardsText(c: Pick<ScopeReturns['contributions'], 'laggards' | 'laggardBasis' | 'notRanked' | 'parked' | 'indexFunds' | 'indexFofs'>, any: boolean): string {
  const by = c.laggardBasis === 'xirr' ? 'XIRR less benchmark XIRR, both since purchase' : "3Y return less the category benchmark's (less than half of the value ranked has an XIRR and a benchmark XIRR)";
  const out = [
    ...(c.parked > 0 ? [`${plural(c.parked, 'liquid or overnight fund is', 'liquid or overnight funds are')} not ranked`] : []),
    ...(c.indexFunds > 0 ? [`${trackersNamed(c.indexFunds, c.indexFofs ?? 0)} ${c.indexFunds === 1 ? 'is' : 'are'} not ranked, as the gap to ${c.indexFunds === 1 ? 'its' : 'their'} own index is cost and tracking difference`] : []),
    ...(c.notRanked > 0 ? [`${plural(c.notRanked, 'line has', 'lines have')} ${NO_RETURN_AGAINST[c.laggardBasis]}`] : []),
    ...(c.laggards.some((x) => x.weighted) ? [WEIGHTED_FOLIOS] : []),
  ];
  return `Laggards: ${any ? `ranked by ${by}, furthest behind first` : 'no line is behind its benchmark'}${out.length > 0 ? `; ${out.join('; ')}` : ''}.`;
}

/** The " pp" suffix of a contribution in percentage points. */
export const PP_SUFFIX = ' pp';

const LEVEL_DEPTH: Readonly<Record<IrrLevel, number>> = { portfolio: 0, client: 1, asset: 2, product: 3, instrument: 4 };
const LEVEL_TEXT: Readonly<Record<IrrLevel, string>> = {
  portfolio: 'Portfolio', client: 'Client', asset: 'Asset class', product: 'Product', instrument: 'Instrument',
};
const LIST_TITLE: Readonly<Record<ReturnsList['id'], string>> = { contributors: 'Contributors', laggards: 'Laggards', drags: 'Drags' };

/** A label for a cell: the blank label (the dash) alone, else plain text. */
function cellLabel(s: string): string {
  return s === BLANK_LABEL ? BLANK_LABEL : plainText(s);
}

/** A label inside a sentence: never the dash (D-029). */
function sentenceLabel(s: string): string {
  return s === BLANK_LABEL || plainText(s) === '' ? 'an instrument without a name' : plainText(s);
}

function withStop(s: string): string {
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

/** The notes of one scope, with one note per distinct reason of a missing figure. */
type NoteBook = { notes: Note[]; reasons: Map<string, string> };

/** How a missing-figure note opens on screen, where a missing figure is the dash alone. */
export const SCREEN_MISSING_LEAD = 'A dash marks a missing figure: ';
/** How the same note opens in the Fund IRR sheet, where a missing figure is a blank cell with its status (Gate B C4). */
export const SHEET_MISSING_LEAD = 'A missing figure is a blank cell with its status beside it: ';

/** A note's text as the Fund IRR sheet writes it: the missing-figure notes in the sheet's own words, the rest as on screen. */
export function sheetNoteText(n: Note): string {
  return n.id.startsWith('missing-') && n.text.startsWith(SCREEN_MISSING_LEAD) ? SHEET_MISSING_LEAD + n.text.slice(SCREEN_MISSING_LEAD.length) : noteWords(n.text);
}

function reasonNote(book: NoteBook, x: Value<number>): string[] {
  if (x.kind !== 'missing') return [];
  const text = `${SCREEN_MISSING_LEAD}${STATUS_PHRASE[x.status as MissingStatus]} (${plainText(x.reason)}).`;
  let id = book.reasons.get(text);
  if (id === undefined) {
    id = `missing-${book.reasons.size + 1}`;
    book.reasons.set(text, id);
  }
  return [id];
}

function pctFigure(book: NoteBook, key: string, x: Value<number>): Figure {
  return { key, value: x, shown: x, display: displayPct(x), notes: reasonNote(book, x) };
}

/** CR-0056: a line's XIRR: its one figure, marked where it is computed from the base file's rows (the kind of its note: annual or absolute), or the file's own
 *  figures of its rows when they differ (the value stays missing). */
function lineXirrFigure(book: NoteBook, key: string, row: { xirr: Value<number>; xirrText?: string; rowsKind?: RowsKind }): Figure {
  const f = pctFigure(book, key, row.xirr);
  if (row.rowsKind) return { ...f, display: { ...f.display, marker: row.rowsKind } };
  return row.xirrText === undefined ? f : { ...f, display: { ...displayPct(row.xirr), text: row.xirrText, footnoteStatus: null }, notes: [] };
}

/** A contribution in percentage points: "1.23 pp"; a missing one is the marker alone. */
export function ppFigure(key: string, x: Value<number>, notes: string[] = []): Figure {
  const d = displayNumber(x);
  return { key, value: x, shown: x, display: x.kind === 'missing' ? d : { ...d, text: `${d.text}${PP_SUFFIX}` }, notes };
}

function pickerLabel(s: ReviewScopeReturns): string {
  if (s.scope.kind === 'family') return 'Family';
  return `${s.scope.kind === 'client' ? 'Client' : 'Adviser'}: ${plainText(s.label)}`;
}

/**
 * The headline benchmark's coverage (R2), worded as the contributions' coverage: null when every instrument with fund
 * flows has benchmark flows (or the scope has none); otherwise how many are covered and how many are left out.
 */
export function benchCoverageText(c: ReturnsCoverage): string | null {
  if (c.excluded === 0) return null;
  const all = c.included + c.excluded;
  if (c.included === 0) {
    return `The benchmark XIRR covers no instrument: ${all === 1 ? 'the one instrument with fund flows has no benchmark flow' : `none of the ${all} instruments with fund flows has a benchmark flow`}.`;
  }
  // The money share itself, never a comparison it may not support (Gate B of 5bb0071, F2): left-out instruments can
  // hold no money paid in (share 1).
  const money = c.share >= 1 ? 'they hold none of the money paid in, so the benchmark covers all of it'
    : `the benchmark covers ${formatIndian(c.share * 100, 2)}% of the money paid in`;
  return `The benchmark XIRR covers ${c.included} of the ${all} instruments with fund flows; ${plural(c.excluded, 'instrument has', 'instruments have')} no benchmark flow and ${c.excluded === 1 ? 'is' : 'are'} left out; ${money}.`;
}

/** The role words of a contributions line (R4): "Contributor", "Laggard", "Drag" joined, the first capitalised. */
const ROLE_WORD: Readonly<Record<ReturnsListId, string>> = { contributors: 'contributor', laggards: 'laggard', drags: 'drag' };
function roleText(roles: readonly ReturnsListId[]): string {
  const t = roles.map((r) => ROLE_WORD[r]).join('; ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * The names rule note (PLAN-05; the owner's rule of 26 Nov 2026): the base file's clients with no fund row in the
 * transactions file (benchmark rows alone give no XIRR; Gate B of d6401f6, F9), named as the base file spells them; null
 * when every base-file client has fund rows. The same text on screen and in the Fund IRR sheet (one view-model).
 */
export function baseClientsWithoutRowsText(clients: ReviewReturns['baseClientsWithoutRows']): string | null {
  if (clients.length === 0) return null;
  return `${BASE_CLIENTS_LEAD} ${clients.map((c) => plainText(c.clientLabel)).join(', ')}; the two files are joined on the exact client name.`;
}
/** The id of the names rule note in a scope's notes (baseClientsWithoutRowsText). */
export const BASE_CLIENTS_NOTE = 'base-clients-without-rows';
/** The names rule note's lead as the screen and the workbook print it. */
export const BASE_CLIENTS_LEAD = 'Clients of the base file with no fund rows in the transactions file:';
/** W-163 (D193, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the same lead as a
 * client slide (the C-24 notes page) prints it, "the portfolio file" as the slide's face says. Chosen by the note's id. */
export const BASE_CLIENTS_LEAD_DECK = 'Clients of the portfolio file with no fund rows in the transactions file:';

/** The parts of a review the returns view-model reads; without a display unit, Crore (W-186). */
export type ReturnsReviewOf = Pick<Review, 'clients' | 'holdings'> & Partial<Pick<Review, 'displayUnit' | 'asOn' | 'rowsOn' | 'rowsOnImplied' | 'rowsShort'>>;

function scopeVM(s: ReviewScopeReturns, review: ReturnsReviewOf, namesText: string | null): ReturnsScopeVM {
  const unit = review.displayUnit ?? 'crore';
  const r = s.result;
  const key = s.key;
  const book: NoteBook = { notes: [], reasons: new Map() };
  const clientName = new Map<ClientId, string>(review.clients.map((c) => [c.id, plainText(c.displayLabel ?? c.label)]));
  const holdingName = new Map<HoldingId, string>(review.holdings.map((h) => [h.id, plainText(h.instrumentName)]));
  const holdingCmv = new Map<HoldingId, Value<number>>(review.holdings.map((h) => [h.id, h.cmv]));

  const period = r.fund.firstDay !== null && r.fund.lastDay !== null ? `${formatDay(r.fund.firstDay)} to ${formatDay(r.fund.lastDay)}` : null;
  const headline = {
    fund: pctFigure(book, `returns.${key}.fund`, r.fund.xirr),
    bench: pctFigure(book, `returns.${key}.bench`, r.bench.xirr),
    flows: r.fund.flows,
    flowsText: r.fund.flows === 0 ? 'No fund flow' : `${plural(r.fund.flows, 'fund flow', 'fund flows')}${period ? ` from ${period}` : ''}`,
    periodText: period,
    benchCoverageText: benchCoverageText(s.benchCoverage),
  };

  const tree: ReturnsTreeRow[] = r.tree.map((n, i) => ({
    key: n.key,
    level: n.level,
    depth: LEVEL_DEPTH[n.level],
    levelText: LEVEL_TEXT[n.level],
    label: cellLabel(n.label),
    fund: pctFigure(book, `returns.${key}.tree.${i}.fund`, n.fund.xirr),
    bench: pctFigure(book, `returns.${key}.tree.${i}.bench`, n.bench.xirr),
    benchmarkName: n.benchmarkName === null ? null : plainText(n.benchmarkName),
    redeemed: n.redeemed,
    redeemedText: n.heldElsewhere ? 'No current holding with this distributor' : n.redeemed ? 'Redeemed' : null,
    holdings: n.holdingIds.length,
  }));

  const c = r.contributions;
  // W-144b (the Moderator's decision D149, correcting D147 (3), under the owner's delegation of 10 Dec 2026): at a scope
  // total of 0 or below no line has a share, so ONE list says why in the scope's sentence (the decided words, reused),
  // the same sentence stands in for the coverage sentence, and no dash note is added for the rows' missing figures.
  const noShareText = c.base === 'positive' ? null
    : c.base === 'zero' ? ZERO_TOTAL_NOTE
      : s.scope.kind === 'client' ? CLIENT_NEGATIVE_TOTAL_NOTE : NEGATIVE_TOTAL_NOTE;
  const shareNote = (x: Value<number>): string[] => (noShareText === null ? reasonNote(book, x) : []);
  const rowByKey = new Map<string, ReturnsContributionRow>();
  const holdingsOf = (row: { holdingIds: readonly unknown[] }): { holdings?: number } => (row.holdingIds.length > 1 ? { holdings: row.holdingIds.length } : {}); // CR-0072
  // W-56c N1: the holdings without flows keep the base file's XIRR (D11); the line's source follows its holdings.
  const noFlow = new Set<string>(r.reconciliation.holdingsWithoutFlows as readonly string[]);
  c.rows.forEach((row, i) => {
    const base = row.holdingIds.filter((id) => noFlow.has(id as string)).length;
    const xirrSource = base === 0 ? 'irr' as const : base === row.holdingIds.length ? 'base' as const : 'mixed' as const;
    rowByKey.set(row.key, {
      xirrSource, ...holdingsOf(row),
      key: row.key,
      label: cellLabel(row.label),
      cmv: { key: `returns.${key}.contrib.${i}.cmv`, value: row.cmv, shown: scaleMoney(row.cmv, unit), display: displayMoney(row.cmv, unit), notes: [] }, // W-186 (W184-4)
      allocation: { key: `returns.${key}.contrib.${i}.allocation`, value: row.allocationPct, shown: row.allocationPct, display: displayPct(row.allocationPct), notes: shareNote(row.allocationPct) },
      xirr: lineXirrFigure(book, `returns.${key}.contrib.${i}.xirr`, row),
      contribution: ppFigure(`returns.${key}.contrib.${i}.contribution`, row.contributionPp, shareNote(row.contributionPp)),
    });
  });
  // CR-0072: a line that adds nothing, or takes away, is no contributor, however few the others are
  const contributors = c.contributors.filter((k) => c.rows.some((x) => x.key === k && x.contributionPp.kind === 'value' && Number(x.contributionPp.v.toFixed(2)) > 0));
  // CR-0036 (item 6): the laggards, ranked on their return against their benchmark; a line of theirs may have no XIRR
  const laggardRows = c.laggards.map((row, i): ReturnsContributionRow => {
    const k = `returns.${key}.laggards.${i}`;
    const src = row.holdingIds.filter((id) => noFlow.has(id as string)).length;
    const against = ppFigure(`${k}.against`, row.againstPp, []);
    const known = rowByKey.get(row.key);
    const base: ReturnsContributionRow = known ?? {
      xirrSource: src === 0 ? 'irr' : src === row.holdingIds.length ? 'base' : 'mixed', ...holdingsOf(row), key: row.key, label: cellLabel(row.label),
      cmv: { key: `${k}.cmv`, value: row.cmv, shown: scaleMoney(row.cmv, unit), display: displayMoney(row.cmv, unit), notes: [] },
      allocation: { key: `${k}.allocation`, value: row.allocationPct, shown: row.allocationPct, display: displayPct(row.allocationPct), notes: [] },
      xirr: lineXirrFigure(book, `${k}.xirr`, row),
      contribution: ppFigure(`${k}.contribution`, missing(STATUS.NOT_AVAILABLE, 'the line has no XIRR'), []),
    };
    return { ...base, against, ...(contributors.includes(row.key) ? { reason: BOTH_LISTS[c.laggardBasis] } : {}) };
  });
  const listOf = (id: ReturnsList['id'], keys: readonly string[], emptyText: string): ReturnsList => ({
    id, title: LIST_TITLE[id], lastHead: id === 'laggards' ? AGAINST_HEADS[c.laggardBasis] : CONTRIBUTION_HEAD, ...(id === 'laggards' ? { basis: c.laggardBasis } : {}), rows: keys.map((k) => rowByKey.get(k)).filter((x): x is ReturnsContributionRow => x !== undefined), emptyText,
  });
  const lists = noShareText !== null ? [listOf('contributors', [], noShareText)] : [
    listOf('contributors', contributors, c.rows.length > 0 ? NO_CONTRIBUTOR_TEXT : 'No line has an XIRR.'),
    { ...listOf('laggards', [], c.notRanked > 0 ? 'No ranked line is behind its benchmark.' : 'No line is behind its benchmark.'), rows: laggardRows },
    listOf('drags', c.drags, 'No line has a negative contribution.'),
  ];
  // R4: each line once, in the engine's order (largest contribution first), with every list it is in.
  const lines: ReturnsContributionLine[] = [];
  const laggardOf = new Map(laggardRows.map((x) => [x.key, x]));
  for (const k of [...c.rows.map((x) => x.key), ...laggardRows.map((x) => x.key).filter((x) => !rowByKey.has(x))]) {
    const roles = lists.filter((l) => l.rows.some((x) => x.key === k)).map((l) => l.id);
    if (roles.length > 0) lines.push({ ...(laggardOf.get(k) ?? rowByKey.get(k)!), roles, roleText: roleText(roles) });
  }
  const coverageText = noShareText !== null ? noShareText : `Contributions cover ${plural(c.coverage.included, 'holding', 'holdings')}; ${c.coverage.excluded === 0
    ? 'none is left out'
    : `${plural(c.coverage.excluded, 'holding is', 'holdings are')} left out (no XIRR, or no positive market value)`}.`;

  // CR-0039: the same count with its reason, for the slide of the ranked lines.
  const counted = new Set<string>(c.rows.flatMap((row) => row.holdingIds.map((id) => id as string)));
  const leftOut = c.coverage.excluded === 0 || noShareText !== null ? [] : review.holdings.filter((h) => holdingInScope(h, s.scope) && !counted.has(h.id));
  // a holding of no positive value is in neither list; one without an XIRR may still be a laggard (CR-0036)
  const valued = leftOut.filter((h) => h.cmv.kind === 'value' && h.cmv.v > 0).length;
  const leftOutText = (n: number, without: string): string[] => (n === 0 ? [] : [`${plural(n, 'holding', 'holdings')} without ${without} ${n === 1 ? 'is' : 'are'} not ranked.`]);
  const notRankedText = leftOut.length === 0 ? null
    : [...leftOutText(leftOut.length - valued, 'a positive market value'), ...leftOutText(valued, 'an XIRR').map((x) => `Contributors: ${x}`)].join(' ');
  // CR-0072: on the slide the count follows the sentence that names the laggards' basis (C-24), which stands where a line is ranked
  const lacking = c.laggards.length > 0 ? 'no such figure' : NO_RETURN_AGAINST[c.laggardBasis];
  const laggardsOut = noShareText !== null ? [] : [
    ...(c.parked > 0 ? [plural(c.parked, 'liquid or overnight fund', 'liquid or overnight funds')] : []),
    ...(c.indexFunds > 0 ? [trackersNamed(c.indexFunds, c.indexFofs ?? 0)] : []),
    ...(c.notRanked > 0 ? [plural(c.notRanked, `line with ${lacking}`, `lines with ${lacking}`)] : []),
  ];
  const laggardsNotRankedText = laggardsOut.length === 0 ? null
    : `Laggards: ${[laggardsOut.slice(0, -1).join(', '), ...laggardsOut.slice(-1)].filter((x) => x !== '').join(' and ')} ${c.parked + c.indexFunds + c.notRanked === 1 ? 'is' : 'are'} not ranked.`;

  let unassigned: ReturnsUnassigned | null = null;
  if (r.unassigned) {
    unassigned = {
      flows: r.unassigned.flows,
      instruments: r.unassigned.instruments,
      share: pctFigure(book, `returns.${key}.unassigned.share`, r.unassigned.sharePct),
      fund: pctFigure(book, `returns.${key}.unassigned.fund`, r.unassigned.fund.xirr),
      bench: pctFigure(book, `returns.${key}.unassigned.bench`, r.unassigned.bench.xirr),
    };
  }

  // Reconciliation notes (OD-4; E-142; D13), in a fixed order.
  const rec = r.reconciliation;
  const notes: Note[] = [];
  if (rec.reconciled) notes.push({ id: 'reconcile-d13', text: RECONCILE_D13_TEXT });
  else {
    notes.push({
      id: 'not-reconciled',
      text: `This scope does not reconcile to its holdings, so its own XIRR totals are missing (insufficient evidence): ${rec.reasons.map((x) => plainText(x)).join('; ')}. Each line of the contributors shows its holding's own XIRR.`,
    });
  }
  if (c.base === 'positive') notes.push({ id: LAGGARDS_NOTE, text: laggardsText(c, laggardRows.length > 0) });
  if (rec.irrOnlyClients.length > 0) {
    const n = rec.irrOnlyClients.length;
    notes.push({
      id: 'irr-only-clients',
      text: `${plural(n, 'client has', 'clients have')} flows in the transactions file and no holding in the base file, and ${n === 1 ? 'is' : 'are'} left out of every figure: ${rec.irrOnlyClients.map((x) => `${plainText(x.clientLabel)} (${plural(x.flows, 'flow', 'flows')})`).join(', ')}.`,
    });
  }
  // PLAN-05: the other side of the exact-name join, family-wide, on every scope as the note above.
  if (namesText !== null) notes.push({ id: BASE_CLIENTS_NOTE, text: namesText });
  const gone = ([false, true] as const).map((elsewhere) => rec.redeemed.filter((x) => (x.heldElsewhere ?? false) === elsewhere)).filter((l) => l.length > 0);
  if (gone.length > 0) {
    notes.push({
      id: 'redeemed',
      text: gone.map((l) => `${plural(l.length, 'instrument has', 'instruments have')} flows and no current holding${l[0]!.heldElsewhere ? ' with this distributor' : ''}; ${l.length === 1 ? 'it stays' : 'they stay'} in the since-inception figures: ${l.map((x) => `${sentenceLabel(x.instrumentName)} (${clientName.get(x.clientId) ?? 'a client'})`).join(', ')}.`).join(' '),
    });
  }
  if (rec.otherDistributors && rec.otherDistributors.length > 0) {
    const n = rec.otherDistributors.length; // CR-0080
    notes.push({
      id: 'other-distributors',
      text: `${plural(n, 'distributor has', 'distributors have')} flows of a fund still held and ${n === 1 ? 'holds' : 'hold'} none of it now; ${n === 1 ? 'its flows stay' : 'their flows stay'} in the fund's line and in the since-inception figures, and in no holding's own XIRR: ${rec.otherDistributors.map((x) => `${sentenceLabel(x.instrumentName)}, ${plainText(x.distributorLabel)} (${clientName.get(x.clientId) ?? 'a client'})`).join('; ')}.`,
    });
  }
  if (rec.reconciled && rec.notInView) {
    const n = rec.notInView.length; // CR-0089
    notes.push({
      id: 'not-in-view',
      text: `${plural(n, 'holding counts', 'holdings count')} as without transactions in this view's own totals, as the transactions file has those of ${n === 1 ? 'its fund' : 'their funds'} under another distributor, or under none: ${rec.notInView.map((id) => holdingName.get(id) ?? 'a holding').join(', ')}.`,
    });
  }
  if (rec.notMatched.length > 0) {
    // W-152 (D147, D149; the words of the live page's "not matched to a holding" in the OD-4 frame): an IRR name that is
    // a similar name of a refused holding of its client; "Redeemed" stays for a name with no candidate at all.
    const n = rec.notMatched.length;
    notes.push({
      id: 'not-matched',
      text: `${plural(n, 'instrument has', 'instruments have')} flows and ${n === 1 ? 'is' : 'are'} not matched to a holding; ${n === 1 ? 'it stays' : 'they stay'} in the since-inception figures: ${rec.notMatched.map((x) => `${sentenceLabel(x.instrumentName)} (${clientName.get(x.clientId) ?? 'a client'})`).join(', ')}.`,
    });
  }
  if (rec.invalidBenchmark.length > 0) {
    const n = rec.invalidBenchmark.length;
    notes.push({
      id: 'invalid-benchmark',
      text: `${plural(n, 'instrument is', 'instruments are')} left out of both the fund and the benchmark figures because ${n === 1 ? 'its' : 'their'} benchmark flows are not valid: ${rec.invalidBenchmark.map((x) => `${sentenceLabel(x.instrumentName)} (${clientName.get(x.clientId) ?? 'a client'}), ${plainText(x.reason)}`).join('; ')}.`,
    });
  }
  // W-152: a refused holding leaves the D11 note for the refused-joins note; D152: no contribution clause where none prints.
  // W-154 (D178): per note, holding by holding: a holding has a contribution when it is in a contributions row and the
  // scope's total is above zero. All of the note's holdings: the clause as before (no new key); none: no clause
  // (`noContribution`, D152's form); some: "any contribution they have uses" (D185; `contribution: 'some'`).
  const refusedNames = new Map<string, string[]>(rec.refusedJoins.map((x) => [x.holdingId as string, x.irrNames]));
  const contributing = new Set<string>(c.base === 'positive' ? c.rows.flatMap((row) => row.holdingIds.map((h) => h as string)) : []);
  const extraOf = (ids: readonly HoldingId[]): { noContribution?: true; contribution?: 'some' } => {
    const given = ids.filter((id) => contributing.has(id as string)).length;
    return given === ids.length ? {} : given === 0 ? { noContribution: true } : { contribution: 'some' };
  };
  const d11Ids = rec.holdingsWithoutFlows.filter((id) => !refusedNames.has(id as string));
  if (d11Ids.length > 0) {
    const names = d11Ids.map((id) => holdingName.get(id) ?? 'a holding');
    // W-141: the same names by current market value, largest first (a shortened note on C-24 names these first).
    const order = largestFirst(d11Ids.map((id, i) => ({ id, name: names[i] as string })), (x) => holdingCmv.get(x.id)).map((x) => x.name);
    const extra = extraOf(d11Ids);
    const note: HoldingsWithoutFlowsNote = { id: HOLDINGS_WITHOUT_FLOWS_NOTE, text: holdingsWithoutFlowsText(names, names.length, extra), names, largestFirst: order, ...extra };
    notes.push(note);
  }
  const refusedIds = rec.holdingsWithoutFlows.filter((id) => refusedNames.has(id as string));
  if (refusedIds.length > 0) {
    const items = refusedIds.map((id) => {
      const irr = (refusedNames.get(id as string) as string[]).map((x) => sentenceLabel(x));
      return `${holdingName.get(id) ?? 'a holding'} (${irr.length === 1 ? 'similar name' : 'similar names'}: ${irr.join(', ')})`;
    });
    const order = largestFirst(refusedIds.map((id, i) => ({ id, name: items[i] as string })), (x) => holdingCmv.get(x.id)).map((x) => x.name);
    const lineOf = (ids: readonly HoldingId[]): string[] => c.rows.filter((row) => row.holdingIds.some((h) => ids.includes(h))).map((row) => row.key);
    const extra = extraOf(refusedIds);
    const note: RefusedJoinsNote = {
      id: REFUSED_JOINS_NOTE, text: refusedJoinsText(items, items.length, extra), names: items, largestFirst: order, ...extra,
      lines: lineOf(refusedIds), d11Lines: lineOf(d11Ids),
    };
    notes.push(note);
  }
  if (r.unassigned && unassigned) {
    const share = unassigned.share.value;
    const shareText = share.kind === 'value' ? `${unassigned.share.display.text} of the family's money paid in` : `a share of the family's money paid in that is ${STATUS_PHRASE[share.status as MissingStatus]}`;
    notes.push({
      id: 'unassigned',
      text: `Flows without a distributor: ${plural(r.unassigned.flows, 'fund flow', 'fund flows')} over ${plural(r.unassigned.instruments, 'instrument', 'instruments')}, ${shareText}, reported on their own line and never spread across distributors.`,
    });
  }
  for (const [text, id] of book.reasons) notes.push({ id, text });

  return {
    key,
    kind: s.scope.kind,
    label: plainText(s.label),
    pickerLabel: pickerLabel(s),
    headline,
    tree,
    lists,
    lines,
    method: CONTRIBUTION_METHOD_TEXT[c.method],
    unitHeader: unitHeader(unit),
    coverageText,
    ...(notRankedText !== null ? { notRankedText } : {}), ...(laggardsNotRankedText !== null ? { laggardsNotRankedText } : {}),
    ...(c.base !== 'positive' ? { contributionBase: c.base } : {}),
    unassigned,
    reconciled: rec.reconciled,
    notes,
  };
}

/** The returns view-model of a review's returns. `source` is the IRR file's record, for the workbook's Source Register. */
export function buildReturnsVM(returns: ReviewReturns, review: ReturnsReviewOf, opts: { source?: SourceFile } = {}): ReturnsVM {
  return {
    scopes: returns.scopes.map((s) => scopeVM(s, review, baseClientsWithoutRowsText(returns.baseClientsWithoutRows))),
    basisText: XIRR_BASIS_TEXT,
    advisorText: returns.advisorScopes === 'no-distributor-column'
      ? 'The transactions (IRR) file has no DISTRIBUTOR column, so returns are not shown per adviser.'
      : null,
    ...datesWords(returns.dates),
    source: opts.source ?? null,
  };
}

/** W-186 (W184-4; D213 (5)): the id and sentence of the contributors drawn without a transactions file. */
export const BASE_XIRR_NOTE = 'base-file-xirr';
export const BASE_XIRR_TEXT = "No transactions (IRR) file is loaded: each line's XIRR is the base file's; where the rows of a line state different XIRRs, the XIRR computed from those rows, else each of them, never an average.";

/**
 * W-186 (D213 (5); W184-4): the contributors, laggards and drags WITHOUT a transactions file, as the live page draws them,
 * from the base file's XIRR of each holding (engine/returns/scope.ts computeScopeReturns with no IRR file): one scope for
 * the family, each client and each distributor of the review. No headline, tree or unassigned line (there are no flows);
 * every line's source is the base file, said by one note (BASE_XIRR_TEXT; the slide prints its own source sentence).
 */
export function buildBaseContributionsVM(review: ReturnsReviewOf & Pick<Review, 'distributors'>, performance: PerformanceResult | null = null): ReturnsVM {
  const excess = excessByHolding(performance), indexFunds = indexFundIds(performance);
  const entities = { clients: review.clients, distributors: review.distributors };
  const scopes: Scope[] = [{ kind: 'family' }, ...review.clients.map((c): Scope => ({ kind: 'client', clientIds: [c.id] })),
    ...review.distributors.map((d): Scope => ({ kind: 'advisor', distributorIds: [d.id] }))];
  return {
    scopes: scopes.map((scope) => {
      const s: ReviewScopeReturns = {
        scope, key: scopeKeyOf(scope), label: scopeLabelOf(scope, entities), result: computeScopeReturns(scope, null, review.holdings, { excess, indexFunds, rowsOn: rowsOnOf(review) }),
        benchCoverage: { share: 0, basis: 'flows-in', included: 0, excluded: 0 },
      };
      const vm = scopeVM(s, review, null);
      const base = (r: ReturnsContributionRow): ReturnsContributionRow => ({ ...r, xirrSource: 'base' });
      return {
        ...vm,
        lists: vm.lists.map((l) => ({ ...l, rows: l.rows.map(base) })),
        lines: vm.lines.map((l) => ({ ...l, xirrSource: 'base' as const })),
        notes: [{ id: BASE_XIRR_NOTE, text: BASE_XIRR_TEXT }, ...rowsNote(s.result.contributions, rowsOnText(review)), ...vm.notes.filter((n) => n.id !== 'reconcile-d13')],
      };
    }),
    basisText: BASE_XIRR_TEXT,
    advisorText: null,
    datesText: '',
    datesNotes: [],
    source: null,
  };
}

/** CR-0056: what the marks of the listed lines mean: the live page's sentences, with the lines by name (CR-0086). */
export const ROWS_NOTE = 'rows-xirr';
export function rowsNote(c: ScopeReturns['contributions'], on: string | null): Array<{ id: string; text: string }> {
  const listed = [...new Map([...[...c.contributors, ...c.drags].map((k) => c.rows.find((r) => r.key === k)), ...c.laggards].flatMap((r) => (r ? [[r.key, { name: plainText(r.label), kind: r.rowsKind }] as const] : []))).values()];
  return on === null ? [] : (['annual', 'absolute'] as const).filter((k) => listed.some((r) => r.kind === k)).map((k) => ({ id: `${ROWS_NOTE}-${k}`, text: rowsKindNote(k, on, rowNames(listed.filter((r) => r.kind === k), listed)) }));
}

const baseMemo = new WeakMap<object, { performance: PerformanceResult | null; vm: ReturnsVM }>();
/** W-186: the contributors' view-model of the screen and C-24: the returns' with a transactions file, else the base file's
 * (buildBaseContributionsVM, once per review). */
export function contributorsVMOf(returns: ReturnsVM | null, review: ReturnsReviewOf & Pick<Review, 'distributors'>, performance: PerformanceResult | null = null): ReturnsVM {
  if (returns) return returns;
  const known = baseMemo.get(review);
  if (known && known.performance === performance) return known.vm;
  const vm = buildBaseContributionsVM(review, performance);
  baseMemo.set(review, { performance, vm });
  return vm;
}

/**
 * The IRR file's last fund-flow date beside the review's as-on date (R3), with a plain note when they differ and the
 * count of fund flows dated after the as-on date. Words only: no figure changes.
 */
export function datesWords(d: ReturnsDates): { datesText: string; datesNotes: string[] } {
  const last = d.lastFlowDay === null ? 'none' : formatDay(d.lastFlowDay);
  const asOn = d.asOnDay === null ? 'not set' : formatDay(d.asOnDay);
  const notes: string[] = [];
  if (d.lastFlowDay !== null) {
    if (d.asOnDay === null) notes.push('The as-on date is not set, so the last fund flow is not compared with it.');
    else if (d.lastFlowDay !== d.asOnDay) {
      // Facts about the file only (Gate B of 5bb0071, B1): no claim about which figures a flow enters.
      notes.push(`The last fund flow of the review's clients (${last}) is not on the as-on date (${asOn}). The XIRRs use the flows as dated; the holdings and their allocation are as on the as-on date.`);
    }
    if (d.flowsAfterAsOn !== null && d.flowsAfterAsOn > 0) {
      notes.push(`${plural(d.flowsAfterAsOn, "fund flow of the review's clients is", "fund flows of the review's clients are")} dated after the as-on date (${asOn}). ${d.flowsAfterAsOn === 1 ? 'It is' : 'They are'} kept as dated.`);
    }
  }
  return { datesText: `Last fund flow of the review's clients in the transactions file: ${last}. As-on date of the review: ${asOn}.`, datesNotes: notes };
}

/** The scope a key names, else the family scope (the first). */
export function scopeOf(vm: ReturnsVM, key: string): ReturnsScopeVM | null {
  return vm.scopes.find((s) => s.key === key) ?? vm.scopes[0] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// The IRR slot of section 1

const SKIP_TEXT: Readonly<Record<IrrSkipReason, string>> = {
  'blank-row': 'Blank',
  'repeated-header': 'A repeated header',
  'no-client': 'Without a client',
  'no-amount': 'Without an amount',
  'invalid-amount': 'An amount that is not a number',
  'unreadable-date': 'A date that cannot be read',
};
const SKIP_ORDER: readonly IrrSkipReason[] = ['blank-row', 'repeated-header', 'no-client', 'no-amount', 'invalid-amount', 'unreadable-date'];
const SEVERITY_ORDER: readonly Severity[] = ['Blocking', 'High', 'Warning', 'Information'];
const SEVERITY_WORDS: Readonly<Record<Severity, readonly [string, string]>> = {
  Blocking: ['blocking issue', 'blocking issues'],
  High: ['high issue', 'high issues'],
  Warning: ['warning', 'warnings'],
  Information: ['information notice', 'information notices'],
};

/** The import notes of an IRR file read: flows, rows skipped by reason, unrecognised types, the reader's results. */
export function buildIrrImportVM(loaded: LoadedIrrFile): IrrImportVM {
  const irr = loaded.irr;
  const issues = SEVERITY_ORDER.flatMap((sev) => irr.issues.filter((i) => i.severity === sev)
    .map((i) => ({ id: i.id, severity: i.severity, message: plainText(i.message) })));
  const parts = SEVERITY_ORDER.map((sev) => {
    const n = irr.issues.filter((i) => i.severity === sev).length;
    return n === 0 ? null : plural(n, SEVERITY_WORDS[sev][0], SEVERITY_WORDS[sev][1]);
  }).filter((x): x is string => x !== null);
  return {
    fileName: plainText(loaded.source.fileName),
    flowsText: `${plural(irr.fund.length, 'fund flow', 'fund flows')} and ${plural(irr.bench.length, 'benchmark flow', 'benchmark flows')} read; ${plural(irr.skipped.length, 'row', 'rows')} skipped.`,
    skipped: SKIP_ORDER.filter((r) => irr.counts.skipped[r] > 0).map((r) => `${SKIP_TEXT[r]}: ${plural(irr.counts.skipped[r], 'row', 'rows')} skipped.`),
    unrecognised: irr.unrecognisedTypes.map((t) => `"${plainText(t.label)}": ${plural(t.rows, 'row', 'rows')}`),
    issues,
    issuesSummary: parts.length === 0 ? 'No issue' : parts.join(', '),
    notice: IRR_ISSUES_NOTICE,
  };
}

/** What the IRR slot reads of the store's IRR state. */
export type IrrSlotInput = {
  stage: UploadStage | null;
  loaded: LoadedIrrFile | null;
  error: { kind: string; message: string } | null;
};

/** A Blocking result of the reader (no fund sheet, no fund flow), as a refusal; null when there is none. */
export function irrRefusal(loaded: LoadedIrrFile): string | null {
  const b = loaded.irr.issues.find((i) => i.severity === 'Blocking' && i.status === 'open');
  if (!b) return null;
  const m = plainText(b.message);
  return `Refused: ${withStop(/^[A-Z][a-z ]/.test(m) ? m.charAt(0).toLowerCase() + m.slice(1) : m)}`;
}

/** True when the IRR file on screen may be accepted: a base file accepted, the file read, not refused, not yet accepted. */
export function canAcceptIrr(u: IrrSlotInput, baseAccepted: boolean): boolean {
  return baseAccepted && u.loaded !== null && u.error === null && u.stage !== 'review' && irrRefusal(u.loaded) === null;
}

/** The words and state of the IRR slot. */
export function irrSlotView(u: IrrSlotInput, baseAccepted: boolean): IrrSlotVM {
  const refusal = u.loaded !== null && u.error === null ? irrRefusal(u.loaded) : null;
  const accepted = u.stage === 'review' && u.loaded !== null && u.error === null;
  let tone: IrrSlotVM['tone'] = 'idle';
  let chip = 'No file';
  let acceptReason = 'Choose a transactions (IRR) file first.';
  if (!baseAccepted) {
    chip = 'Waiting for the base file';
    acceptReason = 'Accept a base file first: the transactions file is read against its holdings.';
  } else if (u.error && u.error.kind === 'review-failed') {
    tone = 'crit'; chip = 'Not read';
    acceptReason = 'The file could not be read: choose another transactions file.';
  } else if (u.error || refusal !== null) {
    tone = 'crit'; chip = 'Refused';
    acceptReason = 'The file was refused: choose another transactions file.';
  } else if (accepted) {
    tone = 'ok'; chip = 'Accepted';
    acceptReason = 'Accepted: section 4 shows the returns from this file.';
  } else if (u.loaded) {
    tone = 'warn'; chip = 'Read, waiting for Accept';
    acceptReason = 'Check the import notes, then accept the file to compute the returns.';
  }
  let stage: UploadStage | null = u.stage;
  if (u.stage === 'validate') stage = u.error !== null || refusal !== null ? 'validate' : 'preview';
  return {
    disabled: !baseAccepted,
    disabledReason: baseAccepted ? null : 'Accept a base file first: the transactions file is read against its holdings.',
    tone,
    chip,
    refusal,
    canAccept: canAcceptIrr(u, baseAccepted),
    acceptReason,
    stage,
  };
}

/** The headline figures of every scope, by key: the cross-output join with the Fund IRR sheet. */
export function returnsHeadlineFigures(vm: ReturnsVM): Figure[] {
  return vm.scopes.flatMap((s) => [s.headline.fund, s.headline.bench]);
}

