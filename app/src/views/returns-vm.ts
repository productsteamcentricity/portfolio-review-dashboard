// View-model of the returns (M3a wiring, NB-03; parity rows U-25, U-28, U-58, U-69, E-29, E-142): the one source of
// every returns figure on screen (section 4) and in the workbook's Fund IRR sheet (cross-output rule, architecture §6.1
// rule 1). Types only. Built by views/returns.ts buildReturnsVM; select, order and label, no arithmetic.

import type { IrrLevel } from '../model/returns.ts';
import type { ScopeKind } from '../model/scope.ts';
import type { SourceFile, UploadStage } from '../model/source.ts';
import type { Severity } from '../model/validation.ts';
import type { Figure, Note } from './overview-vm.ts';

/** The headline of a scope: its fund XIRR against its benchmark XIRR, with the flows they come from. */
export type ReturnsHeadline = {
  /** Key `returns.<scopeKey>.fund`. */
  fund: Figure;
  /** Key `returns.<scopeKey>.bench`. */
  bench: Figure;
  /** How many fund flows the fund XIRR comes from. */
  flows: number;
  /** "12 fund flows from 1 Apr 2023 to 31 Mar 2025", or "No fund flow". */
  flowsText: string;
  /** "1 Apr 2023 to 31 Mar 2025"; null without a flow. */
  periodText: string | null;
  /**
   * The benchmark XIRR's coverage when partial (R2): "The benchmark XIRR covers 2 of the 3 instruments with fund flows;
   * ..."; null when every instrument with fund flows has benchmark flows.
   */
  benchCoverageText: string | null;
};

/** One row of the IRR tree (portfolio > client > asset > product > instrument). */
export type ReturnsTreeRow = {
  key: string;
  level: IrrLevel;
  /** 0 for the portfolio, 4 for an instrument. */
  depth: number;
  /** "Portfolio", "Client", "Asset class", "Product", "Instrument". */
  levelText: string;
  /** As shown: plain text, or the blank label (the dash) alone. Client data. */
  label: string;
  fund: Figure;
  bench: Figure;
  /** The benchmark's name, "Blended" for several; null when the node's benchmark flows name none. */
  benchmarkName: string | null;
  redeemed: boolean;
  /** "Redeemed" for an instrument with flows and no current holding (OD-4), "No current holding with this distributor" where the client holds it elsewhere (CR-0089); null otherwise. */
  redeemedText: string | null;
  /** How many current holdings the node joins to. */
  holdings: number;
};

/** One line of contributors, laggards or drags (E-29). */
export type ReturnsContributionRow = {
  key: string;
  label: string;
  /** W-186 (W184-4): the line's market value in the review's unit, as the live slide's Market Value column; left out by
   * view-models made by hand. */
  cmv?: Figure;
  /** Share of the scope's market value, percent ("12.34%"). */
  allocation: Figure;
  /** The line's XIRR, percent. */
  xirr: Figure;
  /** Allocation x XIRR in percentage points; its display ends in " pp" ("1.23 pp"). */
  contribution: Figure;
  /** CR-0036: a laggard's return less its benchmark's in percentage points ("-1.23 pp"), on the list's one basis (CR-0072); on the laggards' rows only. */
  against?: Figure;
  /** CR-0072: on a laggard that is a contributor too: why it is in both lists. */
  reason?: string;
  /** CR-0072: how many holdings the line brings together, where they are several (a fund's folios and plans). */
  holdings?: number;
  /**
   * W-56c N1: where the line's XIRR comes from (engine/returns/scope.ts step 6, D11): 'irr' when every holding of the line
   * has flows in the transactions file (their transaction XIRR), 'base' when none has (the base file's XIRR), 'mixed' when
   * the line holds both. Left out by view-models made by hand.
   */
  xirrSource?: 'irr' | 'base' | 'mixed';
};

export type ReturnsListId = 'contributors' | 'laggards' | 'drags';
export type ReturnsList = {
  id: ReturnsListId;
  title: string;
  rows: ReturnsContributionRow[];
  /** CR-0036: the head of the last column: the contribution, or a laggard's return against its benchmark. */
  lastHead: string;
  /** CR-0072: the laggards' one basis: XIRR less benchmark XIRR since purchase, or the 3Y return less the category benchmark's. */
  basis?: 'xirr' | '3Y';
  /** The sentence shown when the list has no line. */
  emptyText: string;
};

/**
 * One line of the contributions, once, with every list it is in (R4): the Fund IRR sheet writes these, so no line is
 * written twice and a sum of the Contribution (pp) column counts each line once.
 */
export type ReturnsContributionLine = ReturnsContributionRow & {
  roles: ReturnsListId[];
  /** "Contributor", "Laggard", "Laggard; drag", "Contributor; drag". */
  roleText: string;
};

/** The unassigned line (E-142): flows without a distributor, on their own line with their share. */
export type ReturnsUnassigned = {
  flows: number;
  instruments: number;
  /** Key `returns.<scopeKey>.unassigned.share`: the share of the family's money paid in. */
  share: Figure;
  fund: Figure;
  bench: Figure;
};

export type ReturnsScopeVM = {
  /** The scope key (I-45), the value the scope picker sends. */
  key: string;
  kind: ScopeKind;
  /** "Family", the client's display label or the distributor's label. Client data. */
  label: string;
  /** The picker's text: "Family", "Client: <label>", "Adviser: <label>". */
  pickerLabel: string;
  headline: ReturnsHeadline;
  tree: ReturnsTreeRow[];
  lists: ReturnsList[];
  /** The lines of the lists, each once, largest contribution first (R4). */
  lines: ReturnsContributionLine[];
  /** "allocation x XIRR (an approximation, not an attribution)". */
  method: string;
  /** W-186: the unit header of the lines' market value ("(Cr.)" or "(L)"); left out by view-models made by hand. */
  unitHeader?: '(Cr.)' | '(L)';
  /** "Contributions cover 5 holdings; 1 holding is left out (no XIRR, or no positive market value)." */
  coverageText: string;
  /** CR-0039: the holdings coverageText counts as left out, as a slide says it: "Contributors: 2 holdings without an XIRR are not
   * ranked."; absent when none is left out or no line is ranked. */
  notRankedText?: string;
  /** CR-0039: the lines the laggards' ranking leaves out (CR-0036), as a slide says it: "Laggards: 1 liquid or overnight fund and 2
   * index funds or ETFs are not ranked."; absent when none is. "No such figure" in it is the one of the slide's sentence on the basis (CR-0072). */
  laggardsNotRankedText?: string;
  /** W-152 (D152): the engine's Contributions.base where no contribution prints ('zero' or 'negative'); absent at a positive total. */
  contributionBase?: 'zero' | 'negative';
  unassigned: ReturnsUnassigned | null;
  reconciled: boolean;
  /** Reconciliation and missing-value notes, plain sentences without an en or em dash (D-029). */
  notes: Note[];
};

export type ReturnsVM = {
  scopes: ReturnsScopeVM[];
  /** "XIRR computed by the app (actual/365); an Excel XIRR check column comes later (Q-60)." */
  basisText: string;
  /** Why the adviser scopes are not listed; null when they are. */
  advisorText: string | null;
  /** "Last fund flow in the transactions file: 31 Mar 2025. As-on date of the review: 30 Sep 2026." (R3) */
  datesText: string;
  /** When the two dates differ, and how many fund flows are dated after the as-on date (R3); empty when equal. */
  datesNotes: string[];
  /** The IRR file's source register record (the workbook's Source Register lists it); null when not given. */
  source: SourceFile | null;
};

/** What the IRR slot shows of the file read (its import notes). Client data stays on screen only. */
export type IrrImportVM = {
  fileName: string;
  /** "7 fund flows and 5 benchmark flows read; 0 rows skipped." */
  flowsText: string;
  /** One sentence per skip reason with rows. */
  skipped: string[];
  /** Unrecognised transaction types as written, with their row counts. */
  unrecognised: string[];
  /** The reader's results, Blocking first, then Warning, then Information. */
  issues: Array<{ id: string; severity: Severity; message: string }>;
  /** "2 warnings, 3 information"; "No issue" when none. */
  issuesSummary: string;
  /** MOD-04 condition 2: always shown while an IRR file is loaded. */
  notice: string;
};

/** The words and state of the IRR slot. */
export type IrrSlotVM = {
  /** True until a base file is accepted. */
  disabled: boolean;
  /** Why the slot is disabled; null when it is not. */
  disabledReason: string | null;
  tone: 'ok' | 'warn' | 'crit' | 'idle';
  chip: string;
  /** A Blocking result of the reader (no fund sheet, no fund flow); null otherwise. */
  refusal: string | null;
  canAccept: boolean;
  acceptReason: string;
  stage: UploadStage | null;
};
