// View-models of the overlap screen (U-26, E-40) and of the fund-house table (U-21, E-23): the one source of every figure
// they print, for section 4, section 2, the slides and the sheets that follow (M4c). Types only; the builders are
// views/overlap.ts and views/amc.ts, which select, order, label and format and never add, subtract or divide.
//
// A Figure is the one of the overview (views/overview-vm.ts): the engine's value unrounded, the same in the display unit,
// the one display and the ids of the notes it needs.

import type { HoldingId } from '../model/ids.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { MissingStatus } from '../model/status.ts';
import type { Figure, Note } from './overview-vm.ts';

export type { Figure, Note } from './overview-vm.ts';

// ---------------------------------------------------------------------------------------------------------------
// Overlap

/** The heat of a cell, as a class id for the renderer (a CSS class, never an inline colour). `self` is the diagonal; `none` a
 * pair with no company in common (by the count); `no-figure` a pair the engine gives no figure for (not in the legend). */
export type HeatBand = 'self' | 'none' | 'no-figure' | 'low' | 'medium' | 'high' | 'very-high';

export type HeatLegendEntry = { band: HeatBand; label: string };

/** The dimensions of the quick-select chips (U-26). */
export type ChipDimension = 'assetClass' | 'product' | 'category' | 'client' | 'distributor';

/** A fund of the matrix, as its column header and its row label. */
export type OverlapFundVM = {
  /** The engine's fund index. */
  index: number;
  /** The number shown on the column header: the index plus one. */
  number: number;
  /** The fund's label: the engine's (OverlapFund.label, its first holding's name). */
  label: string;
  holdingCount: number;
  cmv: Figure;
  /** Distinct companies the fund holds, and the share of the whole fund the source lists in them. */
  companies: Figure;
  /** The count in words: "1 company", "5 companies" (W-37). */
  companiesText: string;
  listedPct: Figure;
  /** Less than LISTED_IN_PART_BELOW_PCT of the fund is in companies its source names (the rest is debt, cash or holdings not
   * named): KI-030. Carries the note 'listed-in-part'. */
  listedInPart: boolean;
  /** W-37 (review V-28 F2): the mark printed beside such a fund, true for a hybrid as for an equity fund: "68.86% in named
   * companies"; null when the fund is not marked. */
  listedMark: string | null;
  selected: boolean;
};

export type OverlapCellVM = {
  key: string;
  kind: 'self' | 'pair';
  /** The fund indexes of the row and the column. */
  row: number;
  col: number;
  /** The figure of a pair; null on the diagonal, which is 100 by definition (`text`). */
  figure: Figure | null;
  /** The text printed: the figure's display, or "100.00%" on the diagonal. */
  text: string;
  heat: HeatBand;
  commonCompanies: number | null;
  /** W-37 (reviews V-27 F5, V-28 F6): the companies in common in words ("1 company in common", "No company in common"), for the
   * cell's title and screen-reader text; null on the diagonal. */
  commonText: string | null;
  /** The cell prints 0.00%: `commonText` is then printed in it too, so that a pair at 0.00% with a company in common is told
   * apart from one with none by text, not by colour alone. */
  commonShown: boolean;
};

/** One line of "pairs at or above x%". */
export type OverlapPairRowVM = {
  key: string;
  a: number;
  b: number;
  labelA: string;
  labelB: string;
  figure: Figure;
  heat: HeatBand;
  commonCompanies: number;
};

/** A quick-select chip: a value of one dimension and the funds that have it among their holdings (a union over their holdings). */
export type OverlapChipVM = {
  id: string;
  dimension: ChipDimension;
  label: string;
  /** Fund indexes, ascending. */
  fundIndexes: number[];
  /** How many of them are selected now. */
  selectedCount: number;
};

/** A fund held without a company list: not in the matrix, never at 0%, in no percentage on this screen. */
export type OverlapNotCoveredVM = {
  key: string;
  holdingId: HoldingId;
  label: string;
  cmv: Figure;
  /** The engine's reason, as given. */
  reason: string;
};

export type OverlapVM = {
  /** `thresholdText`: the threshold as every sentence and label prints it ("45.00%"; W-37, review V-27 F4). */
  meta: { unit: DisplayUnit; thresholdPct: number; thresholdText: string };
  /** W-37 (review V-28 F4): the data date of the company lists, as recorded; the funds whose list records none are said so,
   * and no other date is lent to them. */
  asOn: string;
  /** W-98 (KI-402): the one sentence on how a hybrid fund is measured (the owner's words, views/overlap.ts). */
  measureNote: string;
  /** W-85, W-98 (KI-402): "This applies to: n. label; ..." naming the hybrid funds among the funds
   * ticked (views/overlap.ts hybridFundsNote); null when fewer than two funds are ticked or none of them is hybrid. */
  hybridNote: string | null;
  /** W-85: the engine indexes of the funds `hybridNote` names, in index order (empty when it is null). */
  hybridFundIndexes: number[];
  /** CR-0036: the hybrid funds with a company list that are not ticked (they are left out of the comparison until ticked). */
  hybridsNotTicked?: number;
  /** All funds of the matrix, in index order. */
  funds: OverlapFundVM[];
  /** The funds picked: a row and a column each, in index order; cells[r][c] pairs selected funds r and c. */
  matrix: { fundIndexes: number[]; cells: OverlapCellVM[][] };
  /** The pairs among the selected funds at or above the threshold, largest first: the first PAIRS_LIST_MAX of them only
   * (W-37, review V-27 F1); `counts.pairsShown` is all of them, `counts.pairsListed` these. */
  pairs: OverlapPairRowVM[];
  /** "Showing n of m pairs at or above x%, largest first." and, when the list is cut, why; null without a pair at or above. */
  pairsListText: string | null;
  counts: {
    funds: number;
    selected: number;
    /** Pairs among the selected funds, whatever their overlap, and those at or above the threshold. */
    pairsAmongSelected: number;
    pairsShown: number;
    /** The pair rows drawn: at most PAIRS_LIST_MAX. */
    pairsListed: number;
    notCovered: number;
  };
  chips: OverlapChipVM[];
  legend: HeatLegendEntry[];
  notCovered: OverlapNotCoveredVM[];
  /** CR-0076: the sentence that arbitrage funds are left out (views/overlap.ts OVERLAP_ARBITRAGE_NOTE); absent when none is held. */
  arbitrageNote?: string;
  /** Why there is no pair to show, as a sentence; null when there is one. Not a 0%. */
  unavailable: { status: MissingStatus; text: string } | null;
  notes: Note[];
};

// ---------------------------------------------------------------------------------------------------------------
// Fund houses

export type AmcRowVM = {
  key: string;
  kind: 'house' | 'not-given' | 'total';
  /** The house name; "AMC not given" on the line of the funds with no house. */
  name: string;
  holdingCount: number;
  cr: Figure;
  /** Share of the scope's mutual-fund book. */
  pct: Figure;
  /** 'above' the cap strictly, 'within' it, or null when the scope has no cap test (never "within" for "not tested"). */
  capStatus: 'above' | 'within' | null;
  /** Words for the status: "Above the cap", "Within the cap"; null without a cap test. */
  capText: string | null;
};

export type AmcExcludedVM = { key: string; holdingId: HoldingId; label: string; cmv: Figure; reason: string };

export type AmcVM = {
  meta: { unit: DisplayUnit };
  /** The cap and whether it is tested: only for the family (OD-1). */
  cap: { tested: boolean; pct: number | null; text: string | null };
  /** The mutual-fund book: the base of every share here. */
  book: Figure;
  bookHoldings: number;
  /** Houses largest first, then the line of the funds with no house given when there is one. */
  rows: AmcRowVM[];
  /** The share total of `rows` (the engine's AmcConcentration.pctTotal, unrounded) with the book, and the rounding note when
   * the printed shares do not add up to it; null without a row (W-23). */
  total: AmcRowVM | null;
  /** The houses above the cap, by name, largest first; null without a cap test, never an empty list for "not tested". */
  breachNames: string[] | null;
  /** One sentence on the cap: the houses above it, none, or that it is not tested for this scope. */
  capSentence: string;
  /** Mutual-fund rows of negative value, left out of the book and of every share. */
  excluded: AmcExcludedVM[];
  outsideBook: { holdingCount: number; cmv: Figure };
  notes: Note[];
};
