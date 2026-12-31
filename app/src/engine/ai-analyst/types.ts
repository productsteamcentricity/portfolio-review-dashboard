// The Centricity AI Analyst's inputs and outputs (parity rows E-46, E-47, E-48; the live page's aiaCompute, 07_engine.js).
// Types only. Money is Crore, as the review holds it; the screen and the files show it in the review's unit (OD-35).

import type { HoldingId } from '../../model/ids.ts';
import type { DisplayUnit } from '../../model/review.ts';
import type { UnitWorth } from '../../model/scenario.ts';

/** One included holding, as the live engine reads a base-file row (model.holdings). */
export type FolioRate = { x: number | null; b: number | null };
export type AiaHolding = {
  id: HoldingId;
  name: string;
  client: string;
  /** The vendor key the holding matched (the live perfKey); null when unmatched. */
  perfKey: string | null;
  cmvCr: number;
  invCr: number | null;
  glCr: number;
  xirrFrac: number | null;
  bmxirrFrac: number | null;
  /** The folios' own figures, as fractions, when the holding has no one XIRR (Holding.folioRates). */
  folioRates?: ReadonlyArray<FolioRate>;
  amcDisplay: string;
  /** The house key (engine/match/amc.ts amcKey); '' when no AMC is given. */
  amcKey: string;
  /** In the mutual-fund book (engine/aggregate/amc.ts inMfBook): only these move a house's figures (KI-061, OD-1). */
  mfBook: boolean;
  product: string;
  asset: string;
  category: string;
  /** The live productClass(h): MF, PMS, AIF, SIF or another class's label. Never crossed by a destination. */
  pcls: string;
};

/** A Centricity rank, read from the MF Screener data pack the analyst loaded (D-026), never embedded. */
export type AiaRank = { cat?: string; rank?: number; of?: number; score?: number; status?: string };

export type AiaRefs = {
  /** Vendor key -> rank; empty when no pack is loaded. */
  FUND_RANKS: Readonly<Record<string, AiaRank>>;
  FUND_RANKS_META: { cycle: string; listed: number; ranked: number } | null;
  MF_PERF: Readonly<Record<string, { sheet?: string; /** a benchmark row of the return tables, not a fund */ bm?: boolean; aum?: number; inception?: string | null; r?: Record<string, number | null> } | undefined>>;
  MF_RISK: Readonly<Record<string, Record<string, unknown> | undefined>>;
  FUND_MGR: Readonly<Record<string, { stints?: Array<{ m: string; from: string; to?: string; cur?: boolean }>; inc?: string } | undefined>>;
  FUND_MGR_META: { asOf?: string } | null;
  /** The data dates the methodology names ("15 Aug 2026"); '' when not known. */
  /** F2: `risk` is the risk ratios' own date (DATA_DATES.risk), also the five-year gate's date (section 5). */
  vintages: { ranks: string; fmgr: string; performance: string; analytics: string; risk: string };
};

/** The family's overlap matrix: funds by their holdings, the common weight of each pair (percent), null where none. `leftOut`: the
 * arbitrage funds, which are in no overlap by rule (CR-0076); absent when none is held. */
export type AiaOverlap = { eligible: boolean; funds: string[]; fundHoldings: HoldingId[][]; matrix: (number | null)[][]; leftOut?: HoldingId[] };

/** A fund house of the mutual-fund book: its share of the book (percent) and its value (Crore). */
export type AiaAmcRow = { key: string; amc: string; pct: number; cmv: number };

/** W-182: one lot record of the Taxation section as the Tax signal reads it (the live model.taxation position); Crore. */
export type AiaTaxPos = {
  holdingId: string;
  /** The second record of a holding split at 1 Apr 2023 (the live splitPart: the holding is counted once). */
  splitPart: boolean;
  /** The live names of the not-split kinds. */
  notSplit: 'fundLevel' | 'passThrough' | 'pms' | null;
  usual: boolean; catAssumed: boolean; catRuled: boolean;
  gfLots: number;
  ltCmv: number; stCmv: number; lockedCmv: number;
  ltGain: number | null; stGain: number | null;
  cls: string;
};
export type AiaTax = { positions: AiaTaxPos[]; unmapped: { holdingId: string; reason: string | null }[]; unreconciled: { holdingId: string }[] };

export type AiaInput = {
  holdings: AiaHolding[];
  /** The included holdings' market value, Crore. */
  totalCMV: number;
  /** OD-1: the mutual-fund book's market value, the base of every fund-house share and of the cap. */
  mfBook: number;
  overlap: AiaOverlap | null;
  amc: { rows: AiaAmcRow[]; notGivenNote: string | null };
  /** W-182: the family's lot records of the Taxation section (null: no IRR file accepted), for the Tax signal. */
  tax: AiaTax | null;
  unit: DisplayUnit;
  /** True when an MF Screener data pack is loaded (D-026). */
  packLoaded: boolean;
  /** CR-0036 (item 8): by position key (the reference key, else the name), the XIRR and benchmark XIRR (fractions) of the
   * pooled transactions of a position of several holdings; null where the sleeve rule gives none. */
  pooled?: Record<string, { fund: number | null; bench: number | null }>;
  /** W-186 (D213): true when a holding's XIRR and BMXIRR are the IRR file's (holding-returns.ts); absent otherwise. */
  xirrFromIrr?: boolean;
  /** D514: what of a cut comes to no unit in the plan the draft becomes (apply.ts aiaNoUnitOf), and what one unit is worth: the cut itself or, with `fund`, that
   * one of its destinations; null: all of it is traded. Absent: units are not asked for, as on the live page. */
  noUnit?: (cut: AiaCut) => UnitWorth | null;
};

export type Verdict = 'green' | 'amber' | 'red' | 'na';
export type SignalId = 'score' | 'perf' | 'risk' | 'overlap' | 'mgr' | 'weight' | 'tax' | 'impact';
export type Signal = { id: SignalId; label: string; verdict: Verdict; weight: number; evidence: Record<string, unknown>; text: string };

export type AiaDesc = {
  key: string; cat?: string; rank?: number; of?: number; score?: number; status?: string;
  r3Y?: number; r3YPeer?: number; r5Y?: number; r5YPeer?: number; aum?: number;
  sharpe?: number; sharpePeer?: number; alpha?: number; alphaPeer?: number; sd?: number; sdPeer?: number;
};

export type AiaDestination = {
  kind: 'Top-Up' | 'New Addition';
  name: string;
  amount: number;
  why: string;
  amc: string;
  amcKey: string;
  amcFrom: string;
  quality: number;
  cat: string;
  rank?: number;
  of?: number;
  heldCmv: number;
  desc: AiaDesc | null;
  capped?: boolean;
  /** What its caps, 10% of the portfolio and 20% of the mutual-fund book for its house, leave it after the whole draft, in Crore (apply.ts). */
  room?: number;
  /** Top-Up: the held position's holdings; New Addition: none (the MF_PERF key is `name`). */
  holdingIds: HoldingId[];
};

export type RationaleClause = { kind: 'recommendation' | 'reason' | 'constraint' | 'destination' | 'improvement'; text: string; id?: string; label?: string; verdict?: Verdict };

export type AiaAction = 'Exit' | 'Partial Rebalance' | 'Retain';

export type AiaMember = { id: HoldingId; name: string; client: string; cmv: number; plan: string; xirr: number | null };

export type AiaRec = {
  name: string; client: string; amc: string; product: string; category: string; asset: string; perfKey: string | null; pcls: string;
  merged: boolean; plans: string[]; members: AiaMember[];
  inv: number | null; gl: number; cmv: number; wt: number; composite: number | null;
  assessed: number; of: number; conviction: number;
  action: AiaAction; release: number; unfunded: number; releasePct: number; targetWt: number | null;
  degraded: string | null; signals: Signal[]; destinations: AiaDestination[]; rationale: RationaleClause[];
  amcCapped?: boolean;
  /** D514: the holding's own cut, or the purchases beside it, that come to no unit. */
  noUnits?: AiaNoUnit[];
};

/** A cut of the draft, as the plan row it becomes reads it. */
export type AiaCut = Pick<AiaRec, 'action' | 'members' | 'release' | 'destinations'>;
/** D514: a sale or a purchase left out of the draft because it comes to no unit: the fund, the money (Crore) and what one unit is worth. */
export type AiaNoUnit = { side: 'sale' | 'purchase'; name: string; cr: number; unit: UnitWorth };

export type AiaNotAssessed = {
  name: string; client: string; product: string; amc: string; cmv: number; wt: number; merged: boolean; plans: string[];
  assessed: number; of: number; missing: string[]; reason: string; holdingIds: HoldingId[];
};

export type AiaSummary = {
  holdings: number; baseRows: number; merged: number; assessed: number; notAssessed: number;
  released: number; deployed: number; unfunded: number; sources: number; destinations: number; exits: number;
  overlapBefore: number | null; overlapAfter: number | null; amcBefore: number | null; amcAfter: number | null;
  amcBeforeWho: string; amcAfterWho: string; fundsBefore: number; fundsAfter: number;
};

export type AiaResult = {
  ok: boolean;
  reason?: string;
  recs: AiaRec[];
  notAssessed: AiaNotAssessed[];
  caveats: string[];
  weights: Readonly<Record<SignalId, number>>;
  amcCap: number;
  band: [number, number];
  vintages: AiaRefs['vintages'];
  ranksMeta?: AiaRefs['FUND_RANKS_META'];
  merged?: number;
  summary?: AiaSummary;
  /** OD-19: the threshold below which an amount is treated as nothing, Crore (a share of the portfolio). */
  eps?: number;
  packLoaded: boolean;
  /** W-186 (D213): as AiaInput's; absent when every holding's XIRR is the base file's. */
  xirrFromIrr?: true;
};
