// The tax of a review in one pure call (M7b, the tax seam, NB-03; PLAN-07 sections 1 and 5, MOD-05's notice PD-68;
// parity rows E-41 to E-43 holdings, lots and harvest, E-141 realised gains and their source, E-155 the statement's
// person-year tax; contracts I-37 model/tax.ts, I-21 data/refdata/TAX_RULES.json, table v1 data/owner/tax-rules.json;
// Q-49, Q-52, D-040 a). It wires today's engine and adds no arithmetic: every figure comes from the module named in the
// step, called the way its own tests call it. The pattern is engine/returns/review-returns.ts (M3a).
//
// Steps (the plan's order; step 5 runs before step 3, since the harvest reads the statement's exemption already used):
//   1. computeTaxLots (lots.ts): the FIFO lots of every holding to the as-on day, from the IRR file's fund flows;
//   2. rollupHoldings (holdings-rollup.ts): by class, product, asset, client and family;
//   3. buildHarvests (harvest.ts): per client and the family sum; the exemption already used (Q-52, exemptionUsedFor) is
//      the analyst's entry, else the statement's person-year `exemption.applied` of the as-on financial year,
//      else not applied and labelled "exemption not applied" (PLAN-07 section 5, as round 2 built it). Financial review
//      F-1: the statement's figure is offered only for a client whose as-on-year realised figure (realisedForYear) is the
//      statement's, known and complete; a PARTIAL figure (the IRR file shows sales the statement leaves out, or a lot's
//      gain is unknown) or a missing one is not known, so the exemption is not applied, with a label (`statementForHarvest`);
//   4. deriveRealisedGains (realised-irr.ts): realised gains derived from the IRR file (the base file's holdings given,
//      so the term and the review's clients are known);
//   5. realiseLots (realised.ts) and rollupPersonYears (rollup.ts): the statement's lots and person-year tax;
//   6. reconcileRealised (reconcile.ts): the statement against the derived gains, per scheme and financial year;
//   7. realisedForYear (reconcile.ts) for each financial year shown: the statement where it covers a client's year,
//      else the derived figure labelled "derived from transactions" (never both inside one client-year);
//   8. repeatEvidence (repeat-evidence.ts): the units evidence for each repeated sale event of the statement.
// Missing inputs (Q-49: never a figure from a missing input). A part that needs an input is a labelled missing value
// (`TaxPart`, a MissingValue naming the input) when the input is absent:
//   - no IRR file: computeTaxLots runs on no flow, so every holding is unreconciled 'noLots' (its CMV and gain
//     unclassified, the class shown); the unrealised long and short gains (here and in the roll-up's legacy figures,
//     F-2), the harvest and the derived gains are missing; an IRR file that reconciles only some holdings makes the
//     unrealised split and the harvest PARTIAL with the count left out (F-3, holdings-rollup.ts and harvest.ts);
//   - no statement: the person-year tax and the repeat evidence are missing; `realisedFY` is the derived figure, labelled;
//   - neither: the holdings' classes only; every other part is missing, `realisedFY` included.
// Financial years shown (PLAN-07 section 5): those with a sale in either input (a statement lot or a derived lot, gap
// lots included), up to the as-on financial year. Issues: every step's ValidationResults, de-duplicated by rule and scope
// (the first kept), ordered by severity then rule, and numbered `${ruleId}:${n}` so each id is unique in the list. The
// readers' own issues stay with their uploads, except one seam Warning (financial review N-2, counts only):
// `tax.statement-after-as-on` when statement lots are sold after the as-on date; it takes the place of the lot engine's
// `capital-gains.after-as-on-date` in the list, so one Warning is raised (delta review N-6). Round 7b, the owner's ruling
// of 3 Dec 2026 on N-2 ("Leave out, list in a note"): such lots are left out of every figure (the statement's lots,
// person-years, realised figures, reconciliation and harvest), as the IRR side leaves its later trades out, and listed
// in `statement.afterAsOn` (which rows, how many, their total as stated). A sale ON the as-on date counts. Pure: no global, no I/O,
// and the clock only through `opts.now` (the audit entries of the statement steps).
//
// contracts-4 (I-37, C4-1 to C4-7): every holding record has its contract TaxPosition, a gain not known (KI-007, a record
// not split, a fund-level holding) a labelled missing Value, never 0 (F-2); the harvest is the contract's HarvestResult
// per client (the family sum stays engine-local, harvest.ts FamilyHarvest); `realisedFY` holds the contract's
// RealisedForYear per client and for the family ('mixed' across sources); the person-years carry the person key, label
// and source, and the person-year entries of another statement file apply to no one (C4-2; the harvest reads only the
// client-id entries). TaxInputs.switchAnswers (C4-6) is applied (round 7b fix, B-1) only to the merger candidates in
// the export's merger pattern (realised-irr.ts `applySwitchAnswers`); every other merger candidate stays a gap without a
// statement that shows the merger.
//
// TODO(I-41): this output becomes Review.tax and this function is called from computeReview

import type { Holding } from '../../model/holding.ts';
import type { IrrFileImport } from '../../model/transactions.ts';
import type { FyStart, TaxInputs, TaxPosition } from '../../model/tax.ts';
import type { ClientId, SourceFileId } from '../../model/ids.ts';
import type { DayNumber, MissingValue, Provenance, Value } from '../../model/value.ts';
import type { RowRef } from '../../model/source.ts';
import type { AuditEntry } from '../../model/audit.ts';
import type { ValidationResult } from '../../model/validation.ts';
import { SEVERITIES } from '../../model/validation.ts';
import { STATUS } from '../../model/status.ts';
import type { CgImport, CgLot } from '../../ingest/capital-gains.ts';
import { financialYearOf as fyLabelled } from '../../ingest/capital-gains.ts';
import { missing, present } from '../value.ts';
import type { ClassifyContext } from './classify.ts';
import { computeTaxLots, toTaxPosition } from './lots.ts';
import type { TaxLotsResult, TaxPositionRecord } from './lots.ts';
import { rollupHoldings } from './holdings-rollup.ts';
import type { HoldingsTaxRollup } from './holdings-rollup.ts';
import { buildHarvests } from './harvest.ts';
import type { FamilyHarvest, HarvestLocal, RealisedLoss } from './harvest.ts';
import { deriveRealisedGains } from './realised-irr.ts';
import type { DerivedRealised } from './realised-irr.ts';
import { realiseLots } from './realised.ts';
import { rollupPersonYears } from './rollup.ts';
import type { RollupFamilyYear } from './rollup.ts';
import { realisedForYear, reconcileRealised } from './reconcile.ts';
import type { HeldScheme, RealisedFY, RealisedReconciliation, StatementSide } from './reconcile.ts';
import { repeatEvidence } from './repeat-evidence.ts';
import type { RepeatEvidence } from './repeat-evidence.ts';
import { financialYearOf } from './rules.ts';
import type { RealiseResult, Refusal } from './types.ts';

/** A part of the result that needs an input: its figures, or a missing value naming the input that is absent (Q-49). */
export type TaxPart<T> = { kind: 'value'; v: T } | MissingValue;

/** What the seam reads. */
export type ReviewTaxInput = {
  /** The review's holdings (Review.holdings). */
  holdings: readonly Holding[];
  /** The review's as-on day, the tax reference date (D-040 a). A review without one has no tax view. */
  asOnDay: DayNumber;
  /** The accepted IRR file (its fund flows), or null. */
  irr: IrrFileImport | null;
  /** The accepted capital-gains statement, read with the review's clients, or null. */
  statement: CgImport | null;
  /**
   * The analyst's answers (I-37 TaxInputs; realised.ts emptyTaxInputs() when none). With or without a statement: the
   * slab rate and the exemption already used also serve the harvest (Q-52: the analyst's entry comes first).
   */
  inputs: TaxInputs;
  /** CR-0069: the losses of the as-on year already realised, for the harvest (harvest.ts HarvestContext.realisedLosses). */
  realisedLosses?: readonly RealisedLoss[];
  /** CR-0069 (F16): the schemes of the IRR file that the statement holds in the as-on year under another name: F-1 does not count them as left out. */
  heldSchemes?: readonly HeldScheme[];
  /** Reference-data facts for the classification of one holding (lots.ts, realised-irr.ts). */
  classifyContext?: (h: Holding) => Omit<ClassifyContext, 'refDay'>;
};

export type ReviewTaxOptions = {
  /** The clock for the audit entries of the statement steps (ISO 8601): the seam never reads the system clock. */
  now: () => string;
};

/** Which inputs the result stands on, and the as-on day. */
export type ReviewTaxBasis = {
  asOnDay: DayNumber;
  /** The as-on financial year (its start year) and its label ("Tax year 2026-27"). */
  fy: FyStart;
  fyLabel: string;
  holdings: number;
  /** The source register ids of the inputs present; null when absent. */
  irr: SourceFileId | null;
  statement: SourceFileId | null;
  /** The analyst's entries, by kind. */
  inputs: { personYear: number; scheme: number; mergerAnswers: number; lotMarks: number; exemptionUsed: number };
  /** The inputs absent, in words (each part missing for them names it too). */
  absent: string[];
  /** The financial years `realisedFY` shows (start years, ascending). */
  years: FyStart[];
};

/** The holdings side (E-41 to E-43). */
export type ReviewTaxHoldings = {
  /** The FIFO lot records of every holding with a market value, and the counts (lots.ts). */
  lots: TaxLotsResult;
  /** Each record (positions, then unreconciled, then unmapped) with its contract TaxPosition (contracts-4, C4-3). */
  positions: Array<{ record: TaxPositionRecord; position: TaxPosition }>;
  /** By class, product, asset, client and family (holdings-rollup.ts). */
  rollup: HoldingsTaxRollup;
  /** DATA_DICTIONARY section 6 `tax.unrealised.{st,lt}`: missing without an IRR file. */
  unrealised: { st: Value<number>; lt: Value<number> };
};

/** The harvest: per client, and the family sum of separate computations (harvest.ts). */
export type ReviewTaxHarvest = { clients: HarvestLocal[]; family: FamilyHarvest };

/** The statement side (E-155): its lots, and the person-year tax with the family years. */
export type ReviewTaxStatement = {
  realised: RealiseResult;
  years: RollupFamilyYear[];
  /** The roll-up's issues (the lots' issues are in `realised.issues`). */
  issues: ValidationResult[];
  /** The analyst's inputs not applied, with the reason named (realiseLots, then rollupPersonYears). */
  refusals: Refusal[];
  audit: AuditEntry[];
  /** Round 7b (N-2, the owner's ruling "Leave out, list in a note"): the statement lots sold after the as-on date, left out. */
  afterAsOn: StatementAfterAsOn;
};

/** One statement lot sold after the as-on date, left out of every figure (round 7b, N-2). */
export type AfterAsOnLot = {
  lotIndex: number;
  /** The statement row it was read from. */
  at: RowRef;
  saleDate: DayNumber;
  fyLabel: string;
  /** The statement's own realised gain of the row, as stated; missing when the cell is blank. */
  statedGain: Value<number>;
  /** The row's Sell Amount, as stated; missing when blank. */
  statedSaleValue: Value<number>;
};

/**
 * The note on the statement lots sold after the as-on date (round 7b, N-2): which rows, how many, and their totals as
 * stated. A total is PARTIAL (coverage = rows with the cell / rows) when a row's cell is blank, NOT AVAILABLE when every
 * row's is, and absent (null) when no lot is left out. Round 7b fix (F-2): a repeated row the analyst answered "once"
 * is not listed or summed; while a repeated-rows question about the listed rows is unanswered (`repeatsUnanswered`, the
 * number of such questions), every row is listed and summed as stated and the totals say they may count repeated rows twice.
 * Round 7c (Gate B follow-up 2): that caution is also the field `totalsCaution` (null when there is none), so a screen
 * can show it beside the totals or mark them PARTIAL; the totals' values are unchanged.
 */
export type StatementAfterAsOn = {
  count: number;
  lots: AfterAsOnLot[];
  statedGainTotal: Value<number> | null;
  statedSaleValueTotal: Value<number> | null;
  repeatsUnanswered: number;
  /** Round 7c: the caution on both totals while a repeated-rows question about the listed rows is unanswered; else null. */
  totalsCaution: string | null;
};

/** The tax of a review: written so that it can become `Review.tax` unchanged (I-41). */
export type ReviewTax = {
  basis: ReviewTaxBasis;
  holdings: ReviewTaxHoldings;
  harvest: TaxPart<ReviewTaxHarvest>;
  statement: TaxPart<ReviewTaxStatement>;
  /** The lots derived from the IRR file and their scheme-years (E-141). */
  derived: TaxPart<DerivedRealised>;
  reconciliation: TaxPart<RealisedReconciliation>;
  /** `tax.realisedFY` for each financial year shown: per client, and the family sum. */
  realisedFY: TaxPart<RealisedFY[]>;
  repeatEvidence: TaxPart<RepeatEvidence[]>;
  /** Every step's issues, de-duplicated by rule and scope, ordered by severity then rule. */
  issues: ValidationResult[];
};

export const NO_IRR = 'no IRR file accepted';
export const NO_STATEMENT = 'no capital-gains statement accepted';
export const MISSING_TEXT = {
  unrealised: `${NO_IRR}: no holding is split into long and short term`,
  harvest: `${NO_IRR}: no holding is split into long and short term, so no harvest is worked`,
  derived: `${NO_IRR}: no realised gain is derived from transactions`,
  statement: `${NO_STATEMENT}: no person-year tax`,
  reconciliation: (irr: boolean, statement: boolean): string => `${[irr ? null : NO_IRR, statement ? null : NO_STATEMENT].filter((x) => x !== null).join(' and ')}: nothing to reconcile`,
  realisedFY: `${NO_IRR} and ${NO_STATEMENT}: no realised gain`,
  repeatEvidence: `${NO_STATEMENT}: no repeated sale event to check`,
} as const;

const value = <T>(v: T): TaxPart<T> => ({ kind: 'value', v });

/** The issues of the steps, the first of each rule and scope kept, ordered by severity then rule, numbered per rule. */
export function mergeIssues(lists: ReadonlyArray<readonly ValidationResult[]>): ValidationResult[] {
  const seen = new Set<string>();
  const kept: ValidationResult[] = [];
  for (const list of lists) {
    for (const i of list) {
      // A rule id holds no space, so the space ends it.
      const k = `${i.ruleId} ${JSON.stringify(i.scope)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      kept.push(i);
    }
  }
  const rank = (i: ValidationResult): number => SEVERITIES.indexOf(i.severity);
  const ordered = kept.map((i, n) => ({ i, n }))
    .sort((a, b) => rank(a.i) - rank(b.i) || (a.i.ruleId < b.i.ruleId ? -1 : a.i.ruleId > b.i.ruleId ? 1 : 0) || a.n - b.n)
    .map((x) => x.i);
  const perRule = new Map<string, number>();
  return ordered.map((i) => {
    const n = (perRule.get(i.ruleId) ?? 0) + 1;
    perRule.set(i.ruleId, n);
    return { ...i, id: `${i.ruleId}:${n}` };
  });
}

/** The financial years with a sale in either input, up to the as-on year, ascending (PLAN-07 section 5). */
export function yearsShown(derived: DerivedRealised | null, realised: RealiseResult | null, asOnFy: FyStart): FyStart[] {
  const ys = new Set<FyStart>();
  for (const l of derived?.lots ?? []) ys.add(l.financialYear);
  for (const g of realised?.gains ?? []) ys.add(g.financialYear);
  return [...ys].filter((y) => y <= asOnFy).sort((a, b) => a - b);
}

/** The lot engine's rule for a statement lot sold after the as-on date; the seam's own Warning replaces it in `issues`. */
export const AFTER_AS_ON_RULE = 'capital-gains.after-as-on-date';

/** F-1: why the statement's exemption already used is withheld from the harvest (Q-52). */
export const WITHHELD_REASON = 'the as-on year\'s realised figure of this client is PARTIAL or not known (the IRR file shows sales the capital-gains statement leaves out, a statement lot has an unknown gain, or the year is INSUFFICIENT EVIDENCE), so the exemption already used is not known';
/**
 * Round 7a (N-2 of the round 6 review): why the statement's exemption already used is withheld when the as-on year's
 * realised figure is complete but the exemption applied is PARTIAL (a lot of the person-year not computed, round 6).
 */
export const WITHHELD_PARTIAL_REASON = "the statement's exemption used is PARTIAL (a lot of the person-year is not computed), so the exemption already used is not known";
/** Round 7b (FU-3 of the round 7a review): why a statement exemption applied that is itself not available is withheld. */
export const withheldMissingReason = (reason: string): string => `the statement's exemption used is not available (${reason}), so the exemption already used is not known`;
/** F-1: the label of a harvest whose statement exemption was withheld (round 7a: a PARTIAL exemption applied too). */
export const EXEMPTION_WITHHELD = 'exemption not applied: the as-on year\'s realised figure or the statement\'s exemption used is PARTIAL or not known, so the exemption already used is not known';

/**
 * F-1 (Q-52): the statement's person-years as the harvest reads them. In the as-on year, a review person's
 * `exemption.applied` stays only when that client's as-on-year realised figure (realisedForYear) is the statement's,
 * present and complete (no coverage mark); otherwise it becomes a missing value with WITHHELD_REASON, so the harvest
 * applies no exemption for the client (unless the analyst entered one). No figure is changed or added.
 */
export function statementForHarvest(years: readonly RollupFamilyYear[], asOnFy: FyStart, asOnRealised: RealisedFY | null):
  { years: RollupFamilyYear[]; withheld: ClientId[] } {
  const withheld: ClientId[] = [];
  const out = years.map((y) => (y.fy !== asOnFy ? y : {
    ...y,
    persons: y.persons.map((p) => {
      if (!p.inReview || p.clientId === null) return p;
      // Round 7b (FU-3 of the round 7a review): an exemption applied that is already missing (NOT AVAILABLE, or
      // INSUFFICIENT EVIDENCE) is withheld and listed too, its status kept and its own reason named, so the harvest's
      // label says so; before, such a client got no exemption and no label.
      const applied = p.exemption.applied;
      if (applied.kind === 'missing') {
        withheld.push(p.clientId);
        return { ...p, exemption: { ...p.exemption, applied: missing(applied.status, withheldMissingReason(applied.reason)) } };
      }
      const c = asOnRealised?.clients.find((x) => x.clientId === p.clientId);
      const realisedComplete = c !== undefined && c.source === 'statement' && c.total.kind === 'value' && c.total.coverage === undefined;
      // Round 7a (N-2 of the round 6 review): a PARTIAL exemption applied is withheld and listed too (the harvest already
      // refused it, exemptionUsedFor, but the list missed the client).
      if (realisedComplete && applied.coverage === undefined) return p;
      withheld.push(p.clientId);
      return { ...p, exemption: { ...p.exemption, applied: missing(STATUS.NOT_AVAILABLE, realisedComplete ? WITHHELD_PARTIAL_REASON : WITHHELD_REASON) } };
    }),
  }));
  return { years: out, withheld };
}

/**
 * Financial review N-2 (a label, counts only). Round 7b, the owner's ruling of 3 Dec 2026 ("Leave out, list in a
 * note"): statement lots sold after the as-on date are left out of every figure, as the IRR side leaves its later trades
 * out, and listed in the statement's note (`afterAsOn`).
 */
export function afterAsOnIssue(realised: Pick<RealiseResult, 'gains'>, asOnDay: DayNumber, sourceId: SourceFileId): ValidationResult[] {
  const n = realised.gains.filter((g) => g.saleDate > asOnDay).length;
  if (n === 0) return [];
  const one = n === 1;
  return [{
    id: 'tax.statement-after-as-on:1', ruleId: 'tax.statement-after-as-on', scope: { kind: 'file', sourceId },
    message: `${n} ${one ? 'lot' : 'lots'} of the capital-gains statement ${one ? 'is' : 'are'} sold after the review's as-on date: ${one ? 'it is' : 'they are'} left out of every figure, as sales in the IRR file after the as-on date are, and listed in a note.`,
    severity: 'Warning', blocksPublication: false, resolution: 'none', status: 'open', decision: 'E-141', count: n,
  }];
}

const AFTER_AS_ON_PROV: Provenance = { sources: [], method: "the capital-gains statement's own cells of the lots sold after the as-on date, summed as stated" };

/** The total of a stated cell over the lots left out: PARTIAL when a row's cell is blank, NOT AVAILABLE when all are. */
function statedTotal(xs: readonly Value<number>[], prov: Provenance): Value<number> | null {
  if (xs.length === 0) return null;
  const known = xs.filter((x): x is Extract<Value<number>, { kind: 'value' }> => x.kind === 'value');
  if (known.length === 0) return missing(STATUS.NOT_AVAILABLE, `the statement leaves this cell blank on every lot sold after the as-on date (${xs.length})`, prov);
  const sum = known.reduce((a, x) => a + x.v, 0);
  return known.length === xs.length ? present(sum, 'inr', prov) : present(sum, 'inr', prov, { coverage: known.length / xs.length });
}

/**
 * Round 7b fix (the Gate B review of 8a423cf, B-2): the financial years INSUFFICIENT EVIDENCE for an unanswered
 * repeated-rows question, counting only the questions with a row sold on or before the as-on date. A question whose rows
 * are all sold after it concerns only rows N-2 leaves out of every figure, so it no longer marks any year; the question
 * itself stays open with the reader (and in the note, `repeatsUnanswered`).
 */
export function insufficientYearsOnOrBefore(imp: CgImport, asOnDay: DayNumber): string[] {
  const byIndex = new Map(imp.lots.map((l) => [l.index, l]));
  const open = imp.events.filter((e) => e.answer === null && e.lots.some((i) => { const l = byIndex.get(i); return l === undefined || l.saleDate <= asOnDay; }));
  return [...new Set(open.map((e) => e.financialYear.label))].sort();
}

/**
 * Round 7b (N-2, the owner's ruling of 3 Dec 2026, "Leave out, list in a note"): the statement's realised lots split at
 * the as-on date. A lot sold ON the as-on date is kept; a lot sold after it is left out of the result used for every
 * figure, and listed in the note with its row and its stated realised gain and Sell Amount. `imp` is the import as every
 * figure reads it: its `insufficientYears` built only from repeated-rows questions with a row on or before the as-on date
 * (round 7b fix, B-2: left-out rows are left out of that question too).
 */
export function splitAfterAsOn(realised: RealiseResult, imp: CgImport, asOnDay: DayNumber): { kept: RealiseResult; note: StatementAfterAsOn; imp: CgImport } {
  const late = realised.gains.filter((g) => g.saleDate > asOnDay);
  if (late.length === 0) return { kept: realised, note: { count: 0, lots: [], statedGainTotal: null, statedSaleValueTotal: null, repeatsUnanswered: 0, totalsCaution: null }, imp };
  // Round 7b fix (F-2): the note follows the repeated-rows answer: a row excluded as a repeat ("once") is not listed.
  const listed = late.filter((g) => !g.excludedAsRepeat);
  const listedIdx = new Set(listed.map((g) => g.lotIndex));
  const repeatsUnanswered = imp.events.filter((e) => e.answer === null && e.lots.some((i) => listedIdx.has(i))).length;
  const unanswered = repeatsUnanswered === 1 ? 'a repeated-rows question about these rows is' : `${repeatsUnanswered} repeated-rows questions about these rows are`;
  const prov: Provenance = repeatsUnanswered === 0 ? { ...AFTER_AS_ON_PROV, sources: [imp.sourceId] } : {
    sources: [imp.sourceId],
    method: `${AFTER_AS_ON_PROV.method}; ${unanswered} unanswered, so this total may count repeated rows twice`,
  };
  const totalsCaution = repeatsUnanswered === 0 ? null : `${unanswered} unanswered, so these totals may count repeated rows twice`;
  const byIndex = new Map(imp.lots.map((l) => [l.index, l]));
  const cell = (c: CgLot['saleValue'] | undefined, what: string): Value<number> => (c?.kind === 'value'
    ? present(c.v, 'inr', prov) : missing(STATUS.NOT_AVAILABLE, `the statement leaves ${what} blank on this lot`, prov));
  const lots = listed.map((g): AfterAsOnLot => {
    const l = byIndex.get(g.lotIndex);
    return {
      lotIndex: g.lotIndex, at: l?.at ?? { sourceId: imp.sourceId, sheet: '', row: -1 }, saleDate: g.saleDate, fyLabel: g.financialYearLabel,
      statedGain: cell(l?.statement.realised, 'the realised gain'), statedSaleValue: cell(l?.saleValue, 'the Sell Amount'),
    };
  });
  return {
    kept: { ...realised, gains: realised.gains.filter((g) => g.saleDate <= asOnDay) },
    imp: { ...imp, insufficientYears: insufficientYearsOnOrBefore(imp, asOnDay) },
    note: {
      count: lots.length, lots,
      statedGainTotal: statedTotal(lots.map((x) => x.statedGain), prov),
      statedSaleValueTotal: statedTotal(lots.map((x) => x.statedSaleValue), prov),
      repeatsUnanswered,
      totalsCaution,
    },
  };
}

/** The tax of a review over the accepted IRR file and capital-gains statement, either or both absent. Pure. */
export function reviewTax(input: ReviewTaxInput, opts: ReviewTaxOptions): ReviewTax {
  const { holdings, asOnDay, irr, statement, inputs, classifyContext } = input;
  const fy = financialYearOf(asOnDay);
  const na = (reason: string): MissingValue => missing(STATUS.NOT_AVAILABLE, reason);

  // 1, 2. The holdings: FIFO lots (no flow without an IRR file) and their roll-ups.
  const lots = computeTaxLots(holdings, irr ? irr.fund : [], { asOn: asOnDay, classifyContext });
  const rollup = rollupHoldings(lots, holdings);
  const records = [...lots.positions, ...lots.unreconciled, ...lots.unmapped];
  const holdingById = new Map(holdings.map((h) => [h.id, h]));

  // 5. The statement side (before the harvest, which reads its exemption already used).
  let side: StatementSide | null = null;
  let stmt: ReviewTaxStatement | null = null;
  let lateAll: RealiseResult | null = null;
  if (statement) {
    // Round 7b (N-2): the lots sold after the as-on date are left out here, before every figure, and listed in the note.
    const all = realiseLots(statement, inputs, { asOnDay, now: opts.now });
    // Round 7b fix (B-2): `imp` reads INSUFFICIENT EVIDENCE only from repeated-rows questions with a row on or before it.
    const { kept: realised, note, imp } = splitAfterAsOn(all, statement, asOnDay);
    lateAll = all;
    const roll = rollupPersonYears(realised.gains, imp, inputs, { now: opts.now });
    side = { imp, realised };
    stmt = {
      realised, years: roll.years, issues: roll.issues, refusals: [...realised.refusals, ...roll.refusals], audit: [...realised.audit, ...roll.audit],
      afterAsOn: note,
    };
  }

  // 4. The realised gains derived from the IRR file (before the harvest, for F-1's as-on-year figure).
  const derived = irr ? deriveRealisedGains(irr.fund, { holdings, asOn: asOnDay, classifyContext, sourceId: irr.sourceId, switchAnswers: inputs.switchAnswers }) : null;

  // 7. The realised figure of each year shown.
  const years = yearsShown(derived, stmt?.realised ?? null, fy);
  const fyFigures = derived || side ? years.map((y) => realisedForYear(y, derived, side, y === fy ? input.heldSchemes : undefined)) : null;

  // 3. The harvest (Q-52: the analyst's entry, else the statement's person-year of the as-on year where the as-on year's
  // realised figure is known and complete (F-1), else not applied).
  let harvest: TaxPart<ReviewTaxHarvest> = na(MISSING_TEXT.harvest);
  if (irr) {
    const offered = stmt ? statementForHarvest(stmt.years, fy, fyFigures?.find((y) => y.fy === fy) ?? null) : null;
    const h = buildHarvests(rollup, {
      asOn: asOnDay,
      inputs: { personYear: inputs.personYear, exemptionUsed: inputs.exemptionUsed },
      statement: offered ? { years: offered.years } : null,
      ...(input.realisedLosses ? { realisedLosses: input.realisedLosses } : {}),
    });
    // The label of a client whose statement figure was withheld and who has no analyst entry (labels only, no figure).
    for (const c of h.clients) if (c.clientId !== null && c.exemption.source === null && offered?.withheld.includes(c.clientId)) c.labels.push(EXEMPTION_WITHHELD);
    harvest = value(h);
  }

  // 6. The reconciliation; 8. the repeat evidence.
  const reconciliation = derived && side ? reconcileRealised(derived, side) : null;
  const realisedFY = fyFigures ? value(fyFigures) : na(MISSING_TEXT.realisedFY);
  const evidence = statement ? value(repeatEvidence(statement, irr, holdings, asOnDay)) : missing(STATUS.NOT_APPLICABLE, MISSING_TEXT.repeatEvidence);
  const late = statement && lateAll ? afterAsOnIssue(lateAll, asOnDay, statement.sourceId) : [];

  const absent = [irr ? null : NO_IRR, statement ? null : NO_STATEMENT].filter((x): x is string => x !== null);
  return {
    basis: {
      asOnDay, fy, fyLabel: fyLabelled(asOnDay).label, holdings: holdings.length,
      irr: irr ? irr.sourceId : null, statement: statement ? statement.sourceId : null,
      inputs: {
        personYear: inputs.personYear.length, scheme: inputs.scheme.length, mergerAnswers: inputs.mergerAnswers.length,
        lotMarks: inputs.lotMarks.length, exemptionUsed: inputs.exemptionUsed.length,
      },
      absent, years,
    },
    holdings: {
      lots,
      // F-2 and C4-3: the contract form of every record, a gain not known a labelled missing Value (never 0).
      positions: records.map((record) => ({
        record, position: toTaxPosition(record, { facts: holdingById.get(record.holdingId) ?? null, prov: { ...rollup.prov, method: 'FIFO tax lots of the holding to the as-on date' } }),
      })),
      rollup,
      unrealised: irr ? rollup.legacy.unrealised : { st: na(MISSING_TEXT.unrealised), lt: na(MISSING_TEXT.unrealised) },
    },
    harvest,
    statement: stmt ? value(stmt) : na(MISSING_TEXT.statement),
    derived: derived ? value(derived) : na(MISSING_TEXT.derived),
    reconciliation: reconciliation ? value(reconciliation) : na(MISSING_TEXT.reconciliation(irr !== null, statement !== null)),
    realisedFY,
    repeatEvidence: evidence,
    // Delta review N-6: one Warning for statement sales after the as-on date: the seam's (it also names the IRR side),
    // in place of the lot engine's `capital-gains.after-as-on-date` (that issue and the lot flags stay in `statement`).
    issues: mergeIssues([
      (stmt?.realised.issues ?? []).filter((i) => late.length === 0 || i.ruleId !== AFTER_AS_ON_RULE),
      stmt?.issues ?? [], derived?.issues ?? [], reconciliation?.issues ?? [], late,
    ]),
  };
}
