// View-models of the equity and debt look-through of one scope (plan M4b, piece V1; contract I-33; parity rows E-33 to
// E-39, E-115, E-116, E-134): the one source of every figure the equity and debt screens, their slides and sheets print.
// Types only. Nothing on the page imports them yet.

import type { HoldingId } from '../model/ids.ts';
import type { LookthroughBasis, LookthroughDimension, LookthroughExclusionCode, LookthroughLineKind, LookthroughProvider } from '../model/lookthrough.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { ExclusionKind } from '../engine/lookthrough/figures.ts';
import type { Figure, Note } from './overview-vm.ts';

export type { Figure, Note };

/**
 * A fact about a row the screen must not hide; the view passes the true value and never decides how it is drawn:
 *   - 'negative': the value is below 0 (a hedge, net current assets below 0 in a debt mix, a negative rest);
 *   - 'net-below-zero': net equity below 0 (legs larger than the shares held, as for some arbitrage schemes);
 *   - 'excess': the row counts hybrid records whose two stated weights add up to more than 100 (KI-342);
 *   - 'default': the figure rests on a default not yet confirmed by the owner.
 */
export type RowFlag = 'negative' | 'net-below-zero' | 'excess' | 'default';

/** One line of a table: Crore and the share of the table's basis. */
export type LtRow = {
  /** Unique within the view-model. */
  key: string;
  label: string;
  /** 'of-which': a part of the line above it (`ofWhich`). */
  kind: LookthroughLineKind | 'total' | 'allocation' | 'of-which';
  cr: Figure;
  pct: Figure;
  /** The length of the share bar, 0 to 100: 0 for a negative or missing share (a negative line has no bar). */
  bar: number;
  flags: RowFlag[];
  /** CR-0076 (D506): a part of this line, printed small under it and in no sum: the cash of the arbitrage funds under Debt and cash. */
  ofWhich?: LtRow;
};

/**
 * CR-0076 (D490): what the analytics say of the scope's arbitrage funds. `note`: the rule, once and small, where a fund is counted by it
 * (its hedged shares and its cash are the line "Cash & Equivalents"); `asHeld`: the funds whose record does not allow the split, counted
 * as they are held, each with why. Null for none.
 */
export type LtArbitrage = { note: string | null; asHeld: string | null };

/** A series as a table: the lines shown (fold applied), the total of the unrounded lines, the note of the fold. */
export type LtTable = {
  dimension: LookthroughDimension;
  basis: LookthroughBasis;
  rows: LtRow[];
  total: LtRow | null;
  /** "3 issuers under 2% together: 3.00%" (AC-07); null when nothing is folded (AC-08). */
  foldNote: string | null;
  /** W-32 (AC-07, "the table keeps full detail"): the components the fold took, each with its own figures, for a list below the
   * fold note; empty when nothing is folded, and for the equity series (their top-N folds can take hundreds of lines). */
  foldedRows: LtRow[];
};

export type LtCoverage = {
  by: 'market-value' | 'holdings';
  share: Figure;
  /** "100.00% of 3.50 Crore" by market value; "1 of 2 holdings" by number (never "% of value"). */
  text: string;
  /** W-33: the debt block's holdings left out by design that are outside the base of `text` (the gold bond), as a sentence;
   * null when there is none, and always null for the equity block. */
  outside: string | null;
};

export type LtContributor = {
  holdingId: HoldingId; label: string; provider: LookthroughProvider; asOnText: string | null; cr: Figure; pct: Figure;
  /** W-63b F1: set only for a holding whose record is the analyst's uploaded statement (the engine's provider 'soa-upload'):
   * "uploaded statement, date not stated" (or its date), printed where the holding's date is shown. */
  uploadMark?: string;
};
export type LtExclusion = { holdingId: HoldingId; label: string; code: LookthroughExclusionCode; kind: ExclusionKind; reason: string; cmv: Figure };

/** The parts both screens share. */
export type LtBlockVM = {
  exposure: Figure;
  coverage: LtCoverage;
  /** Largest first; their Crore add up to the exposure. */
  contributors: LtContributor[];
  contributorsTotal: Figure;
  /** W-32 (review V-23 F9): what the contributors' Share column is a share of, for its head. */
  contributorsShareOf: string;
  /** Grouped by `exclusionKind`, largest market value first in each. */
  exclusions: { byDesign: LtExclusion[]; noData: LtExclusion[] };
};

export type EquityVM = LtBlockVM & {
  unit: DisplayUnit;
  /** Gross, hedged and net: Crore, and share of the scope's market value. */
  effective: LtRow[];
  /** W-29b (review F1): the engine's reason for each dash of `effective`, as printed notes (which holding, why); empty when none. */
  why: string[];
  /** W-29b (review F3): the heading's date line: the equity analytics' recorded date, and that the other data record none. */
  asOn: string;
  /** W-63b F1: why a holding reads "uploaded statement, date not stated"; only when one does. W-81: or why it reads the date the
   * analyst typed for the statement (uploadDatesText). W-95: or the base file's latest Valuation Date or the review's as-on date. */
  uploadNote?: string;
  /** W-81: the "Data dates" sentence of the holdings block when a holding reads a date the analyst typed for the uploaded
   * statement (LT_DATES_TEXT_TYPED; W-95: LT_DATES_TEXT_UPLOAD when a date was not typed); absent otherwise, and the screen
   * prints its own LT_DATES_TEXT. */
  datesNote?: string;
  /** The id of the note that names the basis of the market-cap, sector and company shares (gross equity) against the
   * allocation's (net equity), so a screen can print it; also on each of those tables' total row. */
  basisNote: string;
  /** W-29b (review B2): what the market cap, sector and company shares are shares of (for each table's caption), and the
   * sentence beside them worded from the coverage; below whole coverage their figures carry the partial mark. */
  mix: { shareOf: string; text: string };
  /** CR-0076: absent when the scope has no arbitrage fund with a record; the words of `mix` and `contributorsShareOf` follow it. */
  arbitrage?: LtArbitrage;
  /** CR-0076 (D527, D530): the same view of the shares alone, without the cash of arbitrage funds (engine/lookthrough/block.ts sharesOf);
   * only where that cash is in the tables below. A sentence that judges a size, a sector or a company reads this one (onShares), and says
   * "of the shares held"; the tables keep the cash as a line of their own. */
  shares?: EquityVM;
  marketCap: LtTable;
  sectors: LtTable;
  /** The three largest sectors together: the engine's `sectorTop3` (W-39): the source's catch-all lines never ranked (the
   * owner's ruling of 4 Dec 2026, "Never rank it"); the line of shares whose sector is not given and lines of 0 or below never
   * ranked (the owner's ruling of 4 Dec 2026, "Yes, never rank those either"). */
  topThreeSectors: Figure;
  /** W-32 (review V-23 F4): the words before `topThreeSectors`, from the number of sectors ranked ("Top three sectors together",
   * "The two sectors together", "The one sector"), never "three" when there are fewer. W-42: they name the sectors added, and
   * say when fewer than three are ranked. */
  topThreeLabel: string;
  /** W-39 (review V-34b FU2): the sector lines left out of the ranking of the largest (the engine's `sectorTop3.notRanked`: the
   * source's catch-all lines, the line of shares whose sector is not given, lines of 0 or below), each with its share and, W-42,
   * also when folded into the table's "Other sectors" row; with the standing of each kind (the owner's ruling; only a company line that names no
   * company is a default not yet confirmed by the owner); null when none. */
  sectorsNotRanked: string | null;
  /** W-39: the same for the company table (the engine's `top10.notRanked`: lines that name no company, lines of 0 or below);
   * W-42: it names the figure that leaves them out (the top 10 companies of the observations), which this screen does not show. */
  companiesNotRanked: string | null;
  /** W-115b (the Moderator's decision D126 (4) under the owner's delegation of 10 Dec 2026; he can overturn it): the sector lines
   * left out of the ranking, each "<label> <share> (<kind>)", without the table's places, for the Review Snapshot's short line.
   * Present only for the client deck (LookthroughViewOptions.deck); absent on the screen and in the workbook. */
  sectorsNotRankedParts?: readonly string[];
  /** W-107b (decision D4, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the
   * engine's top 10 company share itself (equity.ts topOf, `top10`: the ranked company lines, at most ten, over the gross
   * equity exposure, its coverage mark included), for the Review Snapshot's note only; no screen element prints it. `count` is
   * the engine's `top10.n` (the lines ranked). `notes` are the figure's own status and "Why a dash" notes, built in a context
   * of their own, so none of them enters `notes` below (which the equity screen, C-15 and the Equity Analytics sheet print). */
  topTen: { figure: Figure; count: number; notes: Note[] };
  companies: LtTable;
  /** The market-cap class of each company row, by row key. */
  companyMarketCap: Record<string, string>;
  /** W-32 (review V-23 F5): `label` says what `total` counts: each company line of each holding, as the live page (E-35, kept
   * as is), so a scheme two clients hold counts twice; the note on `total` says so. */
  positions: { label: string; total: Figure; unique: Figure; byName: Figure };
  notes: Note[];
};

/** CR-0076 (D527, D530): the view a sentence on a size, a sector or a company reads: the shares alone where the tables hold the cash of
 * arbitrage funds, else the view itself. */
export const onShares = (vm: EquityVM): EquityVM => vm.shares ?? vm;

/** W-32: a value-weighted average of the debt screen (yield, duration) with what it is measured on. */
export type LtDebtAverage = {
  /** The figure's name with its basis (CR-0036). */
  label: string;
  figure: Figure;
  /** W-33: the market value the weights rest on (the engine's DebtAverage.base). */
  base: Figure;
  /** "2 of 2 funds" (the engine's counts). */
  text: string;
  /** The basis of the weights, what is in it and, when it is partial, the share of the value it covers. */
  basis: string;
};

/** W-32 (part 1 f): a line of the reconciliation of the debt exposure with the allocation's Debt and cash line, Crore only. */
export type LtCrLine = { key: string; label: string; cr: Figure };

export type DebtVM = LtBlockVM & {
  unit: DisplayUnit;
  /** CR-0076: as EquityVM.arbitrage: here the debt papers and the debt funds of an arbitrage fund, without its cash. */
  arbitrage?: LtArbitrage;
  /** The three buckets, then the two lines beside them, the unmapped labels and what the source gives no rating for; total. */
  buckets: LtTable;
  /** Each bucket as a share of the credit exposure (the three sum to 100), for a chart of the buckets alone. */
  bucketsOfCredit: LtRow[];
  inDefault: LtRow;
  ratingGroups: LtTable;
  ratings: LtTable;
  sectors: LtTable;
  issuers: LtTable;
  /** CR-0040 (item 4): what the issuer shares are of ("the debt looked through", with the bonds held directly named where there are
   * any); `directBonds` is the sentence on them, null for none. */
  issuersOf: string;
  directBonds: string | null;
  ytm: LtDebtAverage;
  modifiedDuration: LtDebtAverage;
  /** W-32: the heading's date line: the debt and hybrid analytics record no date (never the equity date); yield and duration
   * carry the MF Monitor's own date, or say it records none. */
  asOn: string;
  /** W-32 (part 1 f): the debt exposure and the allocation's Debt and cash line, both printed, and the lines between them (the
   * floor of arbitrage schemes, the equity the arbitrage flag hedges, the cash of arbitrage funds (CR-0076), any rest), each the
   * engine's figure; the sentence says why they differ. `lines` holds only the parts that are not 0; `same` is true when the two figures are one. */
  vsAllocation: { lines: LtCrLine[]; text: string; same: boolean; rounding: string | null };
  notes: Note[];
};

/**
 * The scope's market value split by look-through: net equity, debt and cash (with the equity the arbitrage flag hedges, the
 * owner's ruling of 3 Dec 2026), other derivatives, not looked through and the excess of unruled records add up to the total;
 * gross equity, short futures, sold options and, when an arbitrage scheme is floored, net equity before the floor stand beside
 * it and are never added to debt. The line of debt and cash names the cash of the arbitrage funds in it (`ofWhich`, CR-0076).
 */
export type AllocationVM = {
  unit: DisplayUnit;
  rows: LtRow[];
  total: LtRow;
  beside: LtRow[];
  /** W-29b (review B1): every holding behind the "Not looked through" line, whatever sleeve it was filed under. */
  leftOut: LtLeftOutVM;
  notes: Note[];
};

/** A holding behind the "Not looked through" line: its part of the line and the engine's reasons (W-29b, review B1). */
export type LtLeftOut = { holdingId: HoldingId; label: string; kind: ExclusionKind; reasons: string[]; cr: Figure; pct: Figure };

/**
 * The holdings behind the "Not looked through" line of the split (W-29b, review B1), grouped by `exclusionKind`, largest part
 * first; the holdings together, the part of looked-through records their weights do not explain, and the line itself, all
 * the engine's figures (`leftOut` + `unexplained` = the line), so a screen reconciles them without adding.
 */
export type LtLeftOutVM = {
  byDesign: LtLeftOut[];
  noData: LtLeftOut[];
  /** The holdings listed, together; null when none is. */
  leftOutTotal: LtRow | null;
  /** The part of looked-through records their weights do not explain, with the records named; null when it is 0. */
  unexplained: { row: LtRow; names: string } | null;
  /** The "Not looked through" line of the split, as a row of this list. */
  line: LtRow;
  /** "No holding is left out.": only when the line is 0 and no holding is listed; otherwise null. */
  none: string | null;
};
