// Realised gains derived from the IRR file's fund flows (NB-M7a S5; parity rows E-141 engine half and E-42; architecture
// §6.7: "else IRR redemptions matched FIFO ('derived from transactions')"; DATA_DICTIONARY §5.5 `RealisedGain.source`;
// design docs/new-build/capital-gains-upload.md §8; AC-18 "without one, gains labelled 'derived from transactions'";
// OD-2, OD-16; Q-49).
//
// Per client and instrument (the key lots.ts uses: the IRR client id and the normalised instrument name), the trades in
// day order (file order within a day) run through one FIFO ledger of UNITS, reusing the S4a ledger step (lots.ts
// `consumeFifo`, `tradePriceOf`, `isTradeFlow`):
//   - a purchase (direction 'in', OD-16) with a price is a lot of |amount| / price units at that price; one without a
//     price is a lot whose units are not known;
//   - a transfer in, stock in or demerger in, and a bonus row, is a lot whose cost and date are not known (Gate B of
//     aa67a45, B1 and B2): the row is dated and valued by the transfer or allotment, not by the original purchase, and how
//     the IRR export writes such rows is not confirmed (owner question), so it is never costed at its amount;
//   - a sale (direction 'out': redemption, SWP, switch out, STP out) with a price sells |amount| / price
//     units, oldest lots first; each lot it reaches gives one derived lot: the purchase date, the cost (units taken x
//     the buy price, which is the buy row's amount share), the sale value share (|amount| x units taken / units sold),
//     realised = sale share minus cost, the financial year of the sale (ingest/capital-gains.ts `financialYearOf`) and
//     the term by the law at the SALE date (R2 B-2): the joined holding's I-21 class (classify.ts `classifyHolding` at
//     the sale date) mapped to the dated tax-rule table v1 key (`V1_OF_I21`: tax class by the fund type's dated
//     default, listed flag, sub-type) and the row of `rules.ts ruleFor` for the purchase and sale dates (strictly after
//     the anniversary, OD-2). The term is not known when no holding joins, when the class is not a mutual-fund unit
//     table v1 covers (shares, bonds, AIF, REIT, SGB, crypto, PMS and the like: never a guess), or when table v1 gives
//     the fund type no class for the lot's dates;
//   - untyped and unrecognised rows (OD-16) and valuation rows move no lot; they are counted (the type labels named);
//   - a trade dated after `asOn`, when given, is left out and counted (D-040 a).
// Never a guessed figure (Q-49): a gap gives a derived lot whose cost and realised gain are missing, with the gap named:
//   - 'sale-without-price': a sale without a price (its units are not known);
//   - 'purchase-without-price': the sale reaches a purchase without a price (its units are not known);
//   - 'units-beyond-held': the sale sells more units than the earlier purchases hold (beyond UNITS_TOLERANCE);
//   - 'transfer-row': a transfer out (a change of folio or account, or a gift, is not a sale, s.47(iii)), or any sale
//     after a transfer in, stock in or demerger in entered the ledger (B1; delta review N-1: the transferred units'
//     original acquisition date is not known, so the FIFO order is not known);
//   - 'bonus-row': the sale reaches a bonus lot (bonus units have nil cost by law; the export's row is not confirmed, B2);
//   - 'sale-without-amount': a sale row whose amount is 0 (it moves no units we can count, so later sales would take
//     the wrong lots);
//   - 'after-earlier-gap': a sale after any other gap in the same instrument, since which units remain is
//     then not known (an oversell included, R2 B-1: the missing purchases' units would be sold first under FIFO);
//   - 'merger-candidate' (round 2c, MOD-05's merger condition): the switch out of a merger candidate (lots.ts
//     `mergerCandidates`: within one client and day, the switch outs that empty scheme A, or leave A not known after its
//     last trade, paired by the day's sums with the switch ins to exactly one other scheme B; one row or several,
//     financial review V1, V2), with no sale value; and every sale of B after the candidate's switch in,
//     whose cost and date then carry over from A (a merger is not a sale, s.47(xviii)) and are not in the IRR file. It
//     takes precedence over the other gaps of the row. The lots the ordinary-switch rule gives for the row are kept on the
//     gap lot (`asSwitch`), never counted: reconcile.ts uses them only where the statement shows the merger, so its
//     existing merger handling is unchanged. Without a statement no gain is computed on a candidate.
//     Round 7b (Q-T5, the owner's answer of 3 Dec 2026, "Yes to all three": the export writes a merger on the same day,
//     one row per folio, price and amount always filled): a one-into-one candidate whose rows meet all three
//     (`mergerExportPattern`) and the conditions of `computableMergers` is computed as a merger: its switch out is not a
//     sale (no lot), and the source's FIFO lots carry over into the scheme switched into with their purchase dates and
//     total cost (lots.ts and the design: a merger is not a sale, cost and date carry over), the units rescaled to the
//     units switched in. A later sale of that scheme is then an ordinary FIFO sale on the carried lots, its term from the
//     carried purchase date. A pattern meeting one or two of the three, many into one, a chain, and the other cases listed
//     at `computableMergers` stay 'merger-candidate' gaps as before.
//     Round 7b fix (the Gate B review of 8a423cf, B-1): the owner's answer says how the export WRITES a merger, not that
//     every switch written that way is one; an ordinary full switch of one fund into another on one day is written the
//     same way. So a candidate whose rows meet all three is computed ONLY by the analyst's answer for it
//     (TaxInputs.switchAnswers, contracts-4 C4-6, keyed by `switchCandidateKey`): "merger" as above (when the conditions
//     of `computableMergers` hold), "switch" as ordinary switches (the candidate's rows leave the merger maps). Without an
//     answer it stays a 'merger-candidate' gap whose reason says the rows match the export's merger pattern and cannot be
//     told from an ordinary switch, so the dashboard has not chosen (Warning `tax.derived-merger-or-switch`). An answer
//     for a candidate outside the pattern is recorded, not applied; an answer matching no candidate is reported
//     (`tax.switch-answer-unmatched`), never applied elsewhere. `switchQuestions` lists the pattern candidates.
//     Round 8a (the owner's merger-or-switch rule of 4 Dec 2026): when the caller gives the scheme facts
//     (DeriveOptions.schemeFactsOf: fund house, category, scheme identity, plan and option by scheme key, from the scheme
//     reference data), `decideMergerOrSwitch` decides each pattern candidate (cases a to e) and the decision is applied
//     as an answer would be (a merger still only under the conditions of `computableMergers`); a candidate it cannot
//     decide (case f) keeps the analyst's answer as above, and without one stays not computed with the reason naming
//     what is missing. Round 8b (the owner's rulings of 4 Dec 2026): the many-fund kinds the caller flags are the owner's
//     (SchemeFacts.manyFund; the engine keeps no category list); a plan or option change within one fund house is a
//     switch also when the scheme changes with it (case b); a valid analyst's answer the other way to the rule's decision
//     overrides it, case by case, logged (`tax.switch-answer-overrode-rule`, the candidate named). Default awaiting the
//     owner, marked on the decision: the answer applied on case f. The takeover mark of case e is the existing answer
//     "merger" on a candidate between two fund houses. Without the lookup nothing changes.
// TR-21 (bonus stripping, s.94(8); Gate B of 5c9ae0a F2): a computed loss is flagged 'stripping-candidate' when some bonus
// row's date b of the instrument has b minus 3 months <= purchase <= b < sale <= b plus 9 months (calendar months, clamped
// to the month end as rules.ts `anniversaryOf`). The IRR file has no record date, so the bonus row's date stands for it.
// Output: the engine-local DerivedLot (the contract's RealisedGain with `source: 'derived from transactions'` and the
// lines the contract does not hold), and per scheme and financial year the totals. Derived lots carry no tax
// computation in S5: the tax class, rule and taxable gain are missing (notComputed 'derived-not-taxed', contracts-4
// C4-5). A derived lot has lotIndex -1 (lotMarks apply to statement lots only), eventId and tagAssetText null, and
// inReview true when its client has a holding in the base file (true when no holdings are given; C4-7).
// Money in rupees, unrounded (LD-42). Pure. Messages carry counts and type labels only: never a client, folio or amount.

import type { Holding } from '../../model/holding.ts';
import type { Transaction, TransactionKind } from '../../model/transactions.ts';
import type { RealisedGain, TaxClass, TaxInputs, Term } from '../../model/tax.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../model/ids.ts';
import type { RowRef } from '../../model/source.ts';
import type { DayNumber, Provenance, Value } from '../../model/value.ts';
import type { ValidationResult } from '../../model/validation.ts';
import { STATUS } from '../../model/status.ts';
import { financialYearOf } from '../../ingest/capital-gains.ts';
import { keyOf, normaliseLabel } from '../ids.ts';
import { missing, present } from '../value.ts';
import type { HoldingJoin } from '../returns/irr-tree.ts';
import { matcherJoin } from '../returns/scope.ts';
import { dayToYmd, formatDay, ymdToDay } from '../dates.ts';
import { BONUS_KINDS, TRANSFER_IN_KINDS, UNITS_TOLERANCE, consumeFifo, isTradeFlow, mergerCandidates, tradePriceOf } from './lots.ts';
import type { MergerCandidates, SwitchChain } from './lots.ts';
import { PLAN_CONSOLIDATION_FROM } from './lot-class.ts';
import { schemeKeyOf } from './tax-class.ts';
import { INST, TAX_RULES_I21, classifyHolding, i21ByInst, isListedEtf } from './classify.ts';
import type { ClassifyContext, I21Row } from './classify.ts';
import { TAX_RULES_V1, anniversaryOf, ruleFor } from './rules.ts';
import type { DayWindow, SubType, TaxRuleTable } from './rules.ts';

/** Units sold beyond the units held up to this many are rounding (lots.ts; re-exported here, where S5 introduced it). */
export { UNITS_TOLERANCE };

export const DERIVED_SOURCE = 'derived from transactions' as const;

/** Why a derived lot's cost and realised gain are not computed (the contract's RealisedGain.gap, C4-5). */
export type DerivedGap = NonNullable<RealisedGain['gap']>;

export const DERIVED_GAPS: readonly DerivedGap[] = ['sale-without-price', 'purchase-without-price', 'units-beyond-held', 'transfer-row', 'bonus-row',
  'sale-without-amount', 'after-earlier-gap', 'merger-candidate'];

const GAP_TEXT: Readonly<Record<DerivedGap, string>> = {
  'sale-without-price': 'a sale without a price: the units it sold are not known',
  'purchase-without-price': 'the sale reaches a purchase without a price: the units of that purchase are not known',
  'units-beyond-held': 'the sale sells more units than the earlier purchases in the IRR file hold',
  'transfer-row': 'a transfer out of a folio or account, or a gift, is not a sale, and a transfer in, stock in or demerger in is dated and valued by the transfer: what cost and date carry over, and so the order later sales take units in, is not known',
  'bonus-row': 'the sale reaches bonus units: bonus units have nil cost by law, and how the IRR file writes a bonus row is not confirmed',
  'sale-without-amount': 'a sale row with an amount of 0: the units it sold are not known',
  'after-earlier-gap': 'an earlier gap in this scheme leaves the units remaining not known',
  'merger-candidate': 'a switch pair that looks like a scheme merger (the whole of one scheme switched into one other scheme on the same day for the same amount) moved these units, and the IRR file does not say whether it was a merger: a merger is not a sale (s.47(xviii)) and cost and date carry over, so no gain is computed until the analyst confirms it',
};

/**
 * Round 7b fix (B-1): the reason on the lots of a candidate in the export's merger pattern without the analyst's answer.
 */
export const MERGER_OR_SWITCH_TEXT = 'these rows match the pattern the IRR export uses for a merger (one day, one row per folio, price and amount filled: the owner\'s answer to Q-T5), but an ordinary switch of a whole holding into one other scheme is written the same way, so they cannot be told from an ordinary switch; the dashboard has not chosen, and no gain is computed until the analyst answers "merger" (cost and purchase dates carry over) or "switch" (the switch out is a sale)';

/** Round 7b fix (F-1): the reason on the units of a same-day chain's scheme not computed because of the day's row order. */
export const CHAIN_ORDER_TEXT = "the scheme switched into switches out more units on the day of a same-day chain of switches than it held before that day, so the figure depends on the order of that day's rows, which the IRR file does not give: the more cautious order is used (the day's switch outs before its switch ins), and the units beyond those held before the day are not computed";

/** TR-21 (s.94(8)): units bought within this many months before the record date... */
export const STRIPPING_MONTHS_BEFORE = 3;
/** ...and sold within this many months after it. */
export const STRIPPING_MONTHS_AFTER = 9;

/** The day N calendar months before a day, clamped to the month end (rules.ts `anniversaryOf` run backwards). */
export function monthsBefore(day: DayNumber, months: number): DayNumber {
  const { y, m, d } = dayToYmd(day);
  const index = y * 12 + (m - 1) - months;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  const firstOfNext = month === 12 ? ymdToDay(year + 1, 1, 1) : ymdToDay(year, month + 1, 1);
  if (firstOfNext === null) throw new Error(`monthsBefore: year ${year} is out of range`);
  return ymdToDay(year, month, Math.min(d, dayToYmd(firstOfNext - 1).d))!;
}

/**
 * The s.94(8) window of TR-21 (Gate B of 5c9ae0a, F2): b minus 3 months <= purchase <= b < sale <= b plus 9 months, with
 * b the bonus record date; the IRR file has no record date, so the bonus row's date stands for b.
 */
export function inStrippingWindow(purchaseDay: DayNumber, bonusDay: DayNumber, saleDay: DayNumber): boolean {
  return monthsBefore(bonusDay, STRIPPING_MONTHS_BEFORE) <= purchaseDay && purchaseDay <= bonusDay
    && bonusDay < saleDay && saleDay <= anniversaryOf(bonusDay, STRIPPING_MONTHS_AFTER);
}

// ---------------------------------------------------------------------------------------------------------------
// The term of a derived lot by the law at its sale date (R2 B-2)

/** Units bought from this day can be Specified (s.50AA, now s.76); for units bought before it the two rows coincide. */
const SPECIFIED_FROM: DayNumber = ymdToDay(2023, 4, 1)!;
/** TR-18 (table v1 keyValidity): the 90/90 ETF fund of funds is equity-oriented for sales from this day, other before. */
const FOF_9090_EQUITY_FROM: DayNumber = ymdToDay(2018, 4, 1)!;

/**
 * How an I-21 class (a mutual-fund row) reads as a table v1 key: the fund type of table v1 `fundTypes` whose dated
 * step-2 default gives the tax class at the lot's dates (null: the 90/90 rule of TR-18), the listed flag ('etf': the
 * joined holdings are all listed ETFs, classify.ts `isListedEtf`) and the sub-type. `neverEquity`: a fund type with no
 * default that is never equity-oriented, so units bought before SPECIFIED_FROM take the other non-equity rows (the
 * Specified rows are the same lines for them). The rows follow the I-21 agreement test (tests/unit/tax/rules.test.ts).
 * Classes not listed here (shares, bonds, AIF, REIT, InvIT, SGB, G-Secs, MLD, crypto, PMS, SIF, foreign shares) are
 * outside table v1: their term is not known.
 */
export type V1ClassOf = { fundType: string | null; listed: boolean | 'etf'; subType: SubType; neverEquity?: true };

const DEBT_PRE_2023 = 'Debt MF bought before 1 Apr 2023';
const CONSERVATIVE_PRE_2023 = 'Hybrid MF (conservative) bought before 1 Apr 2023';

export const V1_OF_I21: Readonly<Record<string, V1ClassOf>> = {
  [INST.equityMf]: { fundType: 'domestic-equity', listed: false, subType: 'none' },
  [INST.equityEtf]: { fundType: 'domestic-equity', listed: true, subType: 'none' },
  [INST.elss]: { fundType: 'domestic-equity', listed: false, subType: 'elss' },
  [INST.hybridEquity]: { fundType: 'aggressive-hybrid', listed: false, subType: 'none' },
  [INST.etfFof9090]: { fundType: null, listed: false, subType: 'etf-fof-90-90' },
  [INST.debtMf]: { fundType: 'debt-funds', listed: 'etf', subType: 'none' },
  [DEBT_PRE_2023]: { fundType: 'debt-funds', listed: 'etf', subType: 'none' },
  [INST.hybridSpecified]: { fundType: 'conservative-hybrid', listed: false, subType: 'none' },
  [CONSERVATIVE_PRE_2023]: { fundType: 'conservative-hybrid', listed: false, subType: 'none' },
  [INST.hybridGeneral]: { fundType: 'balanced-hybrid', listed: false, subType: 'none' },
  [INST.fofGeneral]: { fundType: 'fof-active-equity', listed: false, subType: 'none', neverEquity: true },
  [INST.global]: { fundType: 'international-fof', listed: false, subType: 'none' },
  [INST.intlEtf]: { fundType: 'international-etf', listed: true, subType: 'none' },
  [INST.commodityEtf]: { fundType: 'gold-silver-etf', listed: true, subType: 'none' },
  [INST.commodityMf]: { fundType: 'gold-silver-fof', listed: false, subType: 'none' },
};

const inDays = (d: DayNumber, w: DayWindow): boolean => (w.from === null || d >= w.from) && (w.to === null || d <= w.to);

/** The table v1 key of a lot of an I-21 class at its purchase and sale dates, or why there is none. */
export function v1KeyOf(inst: string, listedEtf: boolean, purchaseDay: DayNumber, saleDay: DayNumber, table: TaxRuleTable = TAX_RULES_V1):
  { key: { taxClass: TaxClass; listed: boolean; subType: SubType } } | { why: string } {
  const m = V1_OF_I21[inst];
  if (m === undefined) return { why: `the dated tax-rule table v1 covers mutual-fund units only, and the class "${inst}" is not one` };
  const listed = m.listed === 'etf' ? listedEtf : m.listed;
  if (m.fundType === null) {
    return { key: { taxClass: saleDay < FOF_9090_EQUITY_FROM ? 'other-non-equity' : 'equity-oriented', listed, subType: m.subType } };
  }
  const ft = table.fundTypes.get(m.fundType);
  if (ft === undefined) return { why: `table v1 has no fund type "${m.fundType}"` };
  const windows = ft.stepTwoDefault ?? [];
  const w = windows.find((x) => inDays(saleDay, x.sale) && (x.purchaseFrom === null || purchaseDay >= x.purchaseFrom));
  if (w) return { key: { taxClass: w.taxClass, listed, subType: w.subType ?? m.subType } };
  if (!windows.length && m.neverEquity && purchaseDay < SPECIFIED_FROM) return { key: { taxClass: 'other-non-equity', listed, subType: m.subType } };
  return { why: `table v1 gives the fund type "${ft.label}" no class for these dates (the class depends on what the scheme held)` };
}

/** One derived lot: the contract's RealisedGain (source 'derived from transactions') and the lines it does not hold. */
export type DerivedLot = RealisedGain & {
  source: typeof DERIVED_SOURCE;
  /** The client and instrument key (lots.ts: client id and normalised instrument name). */
  instrumentKey: string;
  instrumentName: string | null;
  clientLabel: string;
  /** The sale's kind (OD-16 out kinds). */
  saleKind: TransactionKind;
  /** The row is a sale: not a transfer out and not a row with an amount of 0 (reconcile.ts item 8, delta review N-5). */
  saleRow: boolean;
  /** The purchase row the lot came from; null for a gap lot that reached no purchase. */
  buyAt: RowRef | null;
  buyKind: TransactionKind | null;
  /** The joined holdings' one I-21 class at the sale date; null when no holding joins or they have no one class. */
  i21: string | null;
  /** The table v1 row (rules.ts ruleFor) whose holding period gave the term at the sale date; null when not known. */
  termRule: string | null;
  financialYearLabel: string;
  /**
   * Round 2c: on a 'merger-candidate' gap lot, its role (the candidate's switch out, or a sale of the scheme switched
   * into, on or after the candidate's switch in, until its units come back to 0), the candidate's day, and the partner
   * schemes' instrument keys (for a switch out, scheme B; for a successor, its source scheme A, or every source of a
   * many-into-one merger: financial review V3, Gate B of 4001f8f B1); null otherwise.
   */
  mergerCandidate: { role: 'switch-out' | 'successor'; day: DayNumber; partnerKeys: readonly string[] } | null;
  /**
   * Round 2c: on a 'merger-candidate' gap lot, the lots the ordinary-switch rule gives for the row (as before round 2c).
   * Never counted in a figure: reconcile.ts uses them only where the statement shows the merger. Null otherwise.
   */
  asSwitch: DerivedLot[] | null;
};

/** The derived totals of one client's instrument in one financial year (rupees). */
export type DerivedSchemeYear = {
  clientId: ClientId;
  clientLabel: string;
  instrumentKey: string;
  instrumentName: string | null;
  fy: number;
  fyLabel: string;
  lots: number;
  /** Lots with a gap, by gap. */
  gapLots: number;
  gaps: Partial<Record<DerivedGap, number>>;
  /** The sale value of the computed lots, and of every lot whose sale value is known. */
  saleValueComputed: number;
  /** Realised over the computed lots; PARTIAL COVERAGE (coverage below 1) with gap lots; missing when every lot has one. */
  realised: Value<number>;
  realisedComputed: number;
  st: number;
  lt: number;
  /** Realised of computed lots whose term is not known (no joined holding, a class outside table v1, no class at the dates). */
  unknownTerm: number;
  holdingIds: HoldingId[];
};

export type DerivedCounts = {
  flows: number;
  /** Trades (direction in or out) used. */
  trades: number;
  sales: number;
  purchases: number;
  valuation: number;
  /** OD-16: untyped rows, and each unrecognised type label with its rows; counted, not used. */
  untyped: number;
  unrecognised: Array<{ label: string; rows: number }>;
  /** Trades after `asOn`, left out. */
  later: number;
  salesWithoutPrice: number;
  purchasesWithoutPrice: number;
  /** Instruments with sales whose term is not known (no joined holding, or no one class). */
  instrumentsTermUnknown: number;
  /** Instruments with sales whose class is not a mutual-fund unit table v1 covers: their term is not known (R2 B-2). */
  instrumentsOutsideTable: number;
  /** Switch pairs that look like a scheme merger (round 2c, lots.ts `mergerCandidates`), computed ones included. */
  mergerCandidates: number;
  /** Round 7b (Q-T5): of them, the one-into-one candidates computed as a merger (cost and dates carried over). */
  mergersComputed: number;
  /** Round 7b fix (B-1): of them, the source schemes of pattern candidates the analyst answered "switch" (computed as switches). */
  switchesAnswered: number;
  /** Round 7b fix (B-1): of them, the source schemes of pattern candidates without an answer (not computed). */
  mergerOrSwitchOpen: number;
  /** Round 7b fix (B-1): answers whose key matches no candidate (never applied), and answers matched but not applied. */
  switchAnswersUnmatched: number;
  switchAnswersNotApplied: number;
  /** Round 8a (present only with the scheme facts lookup): of mergersComputed, those the owner's rule decided (a, c). */
  mergersByRule?: number;
  /** Round 8a (only with the lookup): the source schemes of candidates the rule decided a switch (b, d, e unmarked). */
  switchesByRule?: number;
  /**
   * Round 8b (only with the lookup; replaces round 8a's switchAnswersOverruled): valid answers the other way to the rule's
   * decision on cases a to d, applied (the owner's ruling "The analyst's answer wins").
   */
  switchAnswersOverrodeRule?: number;
  /**
   * Round 8a fix F-3 (only with the lookup): the source schemes of candidates the rule decided a merger that the carry
   * conditions built (round 7b) do not allow: not computed, each lot saying why.
   */
  mergersByRuleNotCarried?: number;
};

/**
 * Round 7b fix (B-1): a merger candidate whose rows meet all three facts of the export's merger pattern, the question
 * the analyst answers with TaxInputs.switchAnswers ("merger" or "switch"). `applied`: the answer decided the figures.
 */
export type SwitchQuestion = {
  candidateKey: string; clientId: ClientId; day: DayNumber; schemeNames: string[]; answer: 'merger' | 'switch' | null; applied: boolean;
  /**
   * Round 8a: the owner's merger-or-switch rule's decision on the candidate; present only when the scheme facts lookup
   * (DeriveOptions.schemeFactsOf) is given. `applied` is then true when the decision (the rule's, or the analyst's
   * answer where it overrode the rule or on case f) decided the figures.
   */
  rule?: MergerRuleDecision;
};

/**
 * Round 8a: the facts of one scheme the owner's merger-or-switch rule reads, from the scheme reference data, given by the
 * caller (DeriveOptions.schemeFactsOf); the engine never reads reference data itself. `schemeId`: the identity of the
 * scheme apart from its plan and option (the same for its regular and direct plans and for every option); `plan` and
 * `option` as the reference data writes them (for example "Regular" / "Direct", "Growth" / "IDCW"). Null: not known.
 * Labels compare after spaces are collapsed and case is ignored (engine/ids.ts normaliseLabel), nothing else.
 * `category`: the caller MUST take both sides' categories from ONE vocabulary (one field of one reference file); two
 * categories that differ beyond case and spaces are read as two categories (a default awaiting the owner, marked
 * 'category-as-written' on the decision), with no equivalence table.
 */
export type SchemeFacts = {
  fundHouse: string | null; category: string | null; schemeId: string | null; plan: string | null; option: string | null;
  /**
   * Round 8a fix (B-1): the caller's fact "this scheme is of a kind where one fund house runs several funds" (the owner,
   * on such kinds: "Treat these as a switch"); null (or absent) when not known. The engine keeps no list of category
   * labels. Which kinds the caller is to flag is the owner's ruling of 4 Dec 2026 ("Add solution-oriented too"): sector
   * and thematic funds, index funds, ETFs, funds of funds, gold funds, silver funds, international or global funds, and
   * solution-oriented funds (retirement and children's funds).
   */
  manyFund?: boolean | null;
};

/** Round 8a: the case of the owner's rule that decided a candidate (see `decideMergerOrSwitch`). */
export type MergerRuleCase = 'a' | 'b' | 'c' | 'd' | 'e' | 'f';
export type MergerRuleSide = { schemeName: string; fundHouse: string | null; category: string | null };
/**
 * Round 8a: the rule's decision on one candidate. `defaultsUsed` names each default awaiting the owner it relied on:
 * 'category-as-written' (two categories that differ beyond case and spaces were read as two categories),
 * 'answer-on-undecided' (on case f the analyst's answer was applied, as round 7b). Round 8b: the many-fund kinds and the
 * analyst's override are the owner's rulings, no longer defaults ('many-fund-fact' and 'answer-overruled' are gone).
 */
export type MergerRuleDecision = {
  /** What the rule decided (round 8b: kept as the rule decided it when the analyst's answer overrode it). */
  decision: 'merger' | 'switch' | 'not-computed';
  ruleCase: MergerRuleCase;
  sources: MergerRuleSide[];
  into: MergerRuleSide;
  /** The analyst's answer decided it: the takeover mark of case e, an answer on case f, or an override (round 8b). */
  analystMarkUsed: boolean;
  /**
   * Round 8b (replaces round 8a's answerOverruled; the owner's ruling "The analyst's answer wins"): a valid answer the
   * other way to the rule's decision on cases a to d was given and decides the figures instead of `decision`.
   */
  answerOverrode: boolean;
  /** For a candidate not decided (case f, or case e with conflicting marks): what is missing; null otherwise. */
  reason: string | null;
  defaultsUsed: MergerRuleDefault[];
};
export type MergerRuleDefault = 'category-as-written' | 'answer-on-undecided';

/**
 * Round 8a: the owner's merger-or-switch rule of 4 Dec 2026 on a candidate in the export's merger pattern, in this order,
 * for each source scheme against the scheme switched into:
 *   a. the same scheme (schemeId) of the same fund house, the same plan and option, under two names (a name change): MERGER;
 *   b. the same fund house, another plan or option (regular to direct, IDCW to growth), of the same scheme or (round 8b,
 *      the owner's ruling "Treat it as a switch (Recommended)") of another scheme, whatever the category and the
 *      many-fund fact: SWITCH (one scheme identity under two fund houses: f);
 *   c. the same fund house, another scheme, exactly the same category, neither scheme of a many-fund kind (both
 *      `manyFund` false), the same plan and the same option: MERGER;
 *   d. the same fund house and either scheme of a many-fund kind (`manyFund` true), or the same house and another
 *      category: SWITCH;
 *   e. two fund houses: MERGER only with the analyst's takeover mark (the answer "merger" on the candidate), else SWITCH;
 *   f. what the facts cannot classify (no facts; scheme identity, plan or option, fund house or category not known for
 *      either side; the many-fund fact not given for either side where neither is true; sources of a many-into-one
 *      candidate that differ in case): NOT COMPUTED, the reason naming it.
 * `answer`: the analyst's one usable answer on the candidate, or null; `answersUnusable`: answers were given but none is
 * usable (two different, or a value other than "merger" or "switch"), which on case e leaves the mark not known and on
 * cases a to d overrides nothing (the rule decides). Round 8b: a usable answer the other way on cases a to d overrides
 * the rule (`answerOverrode`); on case f it applies as round 7b.
 */
export function decideMergerOrSwitch(
  sources: ReadonlyArray<{ schemeName: string; facts: SchemeFacts | null }>,
  into: { schemeName: string; facts: SchemeFacts | null },
  answer: 'merger' | 'switch' | null,
  answersUnusable = false,
): MergerRuleDecision {
  const side = (s: { schemeName: string; facts: SchemeFacts | null }): MergerRuleSide =>
    ({ schemeName: s.schemeName, fundHouse: s.facts?.fundHouse ?? null, category: s.facts?.category ?? null });
  const known = (x: string | null | undefined): x is string => x !== null && x !== undefined && normaliseLabel(x) !== '';
  type One = { decision: 'merger' | 'switch' | 'not-computed'; ruleCase: MergerRuleCase; reason: string | null; defaults: MergerRuleDefault[] };
  const one = (s: { schemeName: string; facts: SchemeFacts | null }): One => {
    const f = (reason: string): One => ({ decision: 'not-computed', ruleCase: 'f', reason, defaults: [] });
    for (const x of [s, into]) if (x.facts === null) return f(`no scheme facts for "${x.schemeName}"`);
    const a = s.facts!; const b = into.facts!;
    for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.schemeId)) return f(`scheme identity not known for "${x.schemeName}"`);
    if (normaliseLabel(a.schemeId) === normaliseLabel(b.schemeId)) {
      // Round 8a fix (F-1): cases a and b need the same fund house too; one identity under two houses is never a merger.
      for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.fundHouse)) return f(`fund house not known for "${x.schemeName}"`);
      if (normaliseLabel(a.fundHouse) !== normaliseLabel(b.fundHouse)) {
        return f(`the scheme identity of "${s.schemeName}" and "${into.schemeName}" is the same but they are of two fund houses ("${a.fundHouse}", "${b.fundHouse}")`);
      }
      for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.plan) || !known(fx.option)) return f(`plan or option not known for "${x.schemeName}"`);
      const same = normaliseLabel(a.plan) === normaliseLabel(b.plan) && normaliseLabel(a.option) === normaliseLabel(b.option);
      return { decision: same ? 'merger' : 'switch', ruleCase: same ? 'a' : 'b', reason: null, defaults: [] };
    }
    for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.fundHouse)) return f(`fund house not known for "${x.schemeName}"`);
    if (normaliseLabel(a.fundHouse) !== normaliseLabel(b.fundHouse)) {
      if (answersUnusable) return { decision: 'not-computed', ruleCase: 'e', reason: 'two fund houses, and the analyst\'s takeover mark is not usable (two different answers, or a value other than "merger" or "switch")', defaults: [] };
      return { decision: answer === 'merger' ? 'merger' : 'switch', ruleCase: 'e', reason: null, defaults: [] };
    }
    // Round 8b (the owner's ruling "Treat it as a switch (Recommended)"): a plan or option change is always a sale and a
    // new purchase, also when the scheme changes with it: whatever the category and the many-fund fact. Plan or option
    // not known on either side falls through (case c below needs both, else f).
    if (known(a.plan) && known(a.option) && known(b.plan) && known(b.option)
      && (normaliseLabel(a.plan) !== normaliseLabel(b.plan) || normaliseLabel(a.option) !== normaliseLabel(b.option))) {
      return { decision: 'switch', ruleCase: 'b', reason: null, defaults: [] };
    }
    for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.category)) return f(`category not known for "${x.schemeName}"`);
    // Round 8a fix (F-2): a category written otherwise (beyond case and spaces) is another category, a default awaiting
    // the owner: no equivalence table; the caller takes both sides' categories from one vocabulary.
    if (normaliseLabel(a.category) !== normaliseLabel(b.category)) return { decision: 'switch', ruleCase: 'd', reason: null, defaults: ['category-as-written'] };
    // Round 8a fix (B-1): the caller's many-fund fact, never a category label: either side true is a switch; neither
    // true and either not given is not computed; both false goes on to case c. Round 8b: the kinds flagged are the
    // owner's ruling, so no default mark.
    if (a.manyFund === true || b.manyFund === true) return { decision: 'switch', ruleCase: 'd', reason: null, defaults: [] };
    for (const [x, fx] of [[s, a], [into, b]] as const) if (fx.manyFund !== false) return f(`many-fund fact not given for "${x.schemeName}"`);
    // Case c needs the same plan and the same option, both known (a change was decided above as case b).
    for (const [x, fx] of [[s, a], [into, b]] as const) if (!known(fx.plan) || !known(fx.option)) return f(`plan or option not known for "${x.schemeName}"`);
    return { decision: 'merger', ruleCase: 'c', reason: null, defaults: [] };
  };
  const each = sources.map(one);
  let r: One;
  const undecided = each.find((x) => x.decision === 'not-computed');
  if (undecided) r = undecided;
  else if (each.length === 0) r = { decision: 'not-computed', ruleCase: 'f', reason: 'no source scheme', defaults: [] };
  else if (each.some((x) => x.ruleCase !== each[0]!.ruleCase || x.decision !== each[0]!.decision)) {
    r = { decision: 'not-computed', ruleCase: 'f', reason: `the sources of this many-into-one candidate differ in case (${each.map((x) => x.ruleCase).join(', ')})`, defaults: [] };
  } else r = { ...each[0]!, defaults: [...new Set(each.flatMap((x) => x.defaults))] };
  const defaultsUsed: MergerRuleDecision['defaultsUsed'] = [...r.defaults];
  let decision = r.decision;
  let analystMarkUsed = false;
  let answerOverrode = false;
  if (r.ruleCase === 'f') {
    // A default awaiting the owner: on a candidate the rule cannot decide, the analyst's answer applies as in round 7b.
    if (answer !== null) { decision = answer; analystMarkUsed = true; defaultsUsed.push('answer-on-undecided'); }
  } else if (r.ruleCase === 'e') {
    analystMarkUsed = r.decision === 'merger';
  } else if (answer !== null && answer !== r.decision) {
    // Round 8b (the owner's ruling "The analyst's answer wins"): a valid answer the other way overrides the rule; the
    // decision keeps what the rule decided. Unusable answers override nothing (the rule decides; counted as not applied).
    answerOverrode = true;
    analystMarkUsed = true;
  }
  return { decision, ruleCase: r.ruleCase, sources: sources.map(side), into: side(into), analystMarkUsed, answerOverrode, reason: r.reason, defaultsUsed };
}

/**
 * Round 7b fix (B-1): the key of a merger candidate for TaxInputs.switchAnswers (contracts-4 C4-6): the client id, the
 * day, and the sorted, de-duplicated normalised names of every scheme in the candidate (its source schemes and the scheme
 * switched into). It holds no amount and no folio; an answer matches only the whole key.
 */
export function switchCandidateKey(clientId: ClientId, day: DayNumber, schemeNames: ReadonlyArray<string | null>): string {
  return keyOf([clientId, String(day), ...[...new Set(schemeNames.map((n) => normaliseLabel(n)))].sort()]);
}

/** One merger candidate: the switch ins of one scheme on one day and the switch outs of its source schemes that day. */
type CandidateGroup = {
  key: string; clientId: ClientId; succKey: string; day: DayNumber; ins: Transaction[]; outs: Transaction[]; sources: Set<string>; names: string[];
};

function candidateGroups(used: readonly Transaction[], merger: MergerCandidates): CandidateGroup[] {
  const byKey = (t: Transaction): string => derivedInstrumentKey(t.clientId, t.instrumentName);
  const cands = new Map<string, CandidateGroup>();
  for (const [t, from] of merger.ins) {
    const k = keyOf([byKey(t), String(t.day)]);
    const c = cands.get(k) ?? { key: '', clientId: t.clientId, succKey: byKey(t), day: t.day, ins: [], outs: [], sources: new Set<string>(), names: [] };
    c.ins.push(t);
    for (const f of from) c.sources.add(f);
    cands.set(k, c);
  }
  const out = [...cands.values()];
  for (const c of out) {
    c.outs = used.filter((r) => merger.outs.has(r) && r.day === c.day && c.sources.has(byKey(r)) && merger.outs.get(r) === c.succKey);
    c.names = [...new Set([...c.ins, ...c.outs].map((r) => r.instrumentName ?? ''))];
    c.key = switchCandidateKey(c.clientId, c.day, c.names);
  }
  return out;
}

const meetsPattern = (rows: readonly Transaction[]): boolean => {
  const p = mergerExportPattern(rows);
  return p.sameDay && p.onePerFolio && p.filled;
};

/**
 * Round 7b fix (B-1): the analyst's answers applied to the merger candidates. A candidate whose rows meet the export's
 * merger pattern and is answered "switch" leaves the merger maps (its rows are then ordinary switches); one answered
 * "merger" is returned in `mergerKeys` for `computableMergers`; one without an answer has its rows in `open` (a gap whose
 * reason names the pattern). Two different answers for one key apply neither, and so does an answer value other than
 * "merger" or "switch" (round 7c; counted under `notApplied`). Candidates outside the pattern are as before.
 */
export function applySwitchAnswers(used: readonly Transaction[], merger: MergerCandidates, answers: TaxInputs['switchAnswers'],
  rule?: { schemeFactsOf: (schemeKey: string) => SchemeFacts | null }): {
  merger: MergerCandidates; mergerKeys: Set<string>; open: Set<Transaction>; questions: SwitchQuestion[];
  switchesAnswered: number; openPairs: number; unmatched: number; notApplied: number;
  /** Round 8a (with the rule only): the reason on the rows of a candidate the rule could not decide. */
  openWhy: Map<Transaction, string>;
  /** Round 8a: the decision each question's figures follow (the answer, or the rule's); keyed by candidate key. */
  effective: Map<string, 'merger' | 'switch' | null>;
  /** Round 8a: the candidates the rule itself decided a merger (cases a and c). */
  ruleMergerKeys: Set<string>;
  /** Round 8a fix (F-3): of each such candidate, its rows, its switch pairs and its case. */
  ruleMergers: Map<string, { rows: Transaction[]; pairs: number; ruleCase: MergerRuleCase }>;
  /** Round 8b: the candidates an answer "merger" overrode the rule's switch on: their rows, the rule's case. */
  overrideMergers: Map<string, { rows: Transaction[]; ruleCase: MergerRuleCase }>;
  switchesByRule: number;
  /** Round 8b: the questions whose answer overrode the rule (the owner's ruling "The analyst's answer wins"). */
  overrode: SwitchQuestion[];
  /** Round 8b: of `notApplied`, the unusable answers on candidates the rule decided (cases a to e): the rule applies. */
  notAppliedRuleDecides: number;
} {
  const given = new Map<string, Set<'merger' | 'switch'>>();
  for (const a of answers) { const s = given.get(a.candidateKey) ?? new Set(); s.add(a.answer); given.set(a.candidateKey, s); }
  const outs = new Map(merger.outs);
  const ins = new Map(merger.ins);
  const mergerKeys = new Set<string>();
  const open = new Set<Transaction>();
  const questions: SwitchQuestion[] = [];
  const seen = new Set<string>();
  let switchesAnswered = 0; let openPairs = 0; let notApplied = 0;
  const openWhy = new Map<Transaction, string>();
  const effective = new Map<string, 'merger' | 'switch' | null>();
  const ruleMergerKeys = new Set<string>();
  const ruleMergers = new Map<string, { rows: Transaction[]; pairs: number; ruleCase: MergerRuleCase }>();
  const overrideMergers = new Map<string, { rows: Transaction[]; ruleCase: MergerRuleCase }>();
  let switchesByRule = 0; let notAppliedRuleDecides = 0;
  const overrode: SwitchQuestion[] = [];
  const byKey = (t: Transaction): string => derivedInstrumentKey(t.clientId, t.instrumentName);
  for (const c of candidateGroups(used, merger)) {
    seen.add(c.key);
    const g = given.get(c.key);
    // Round 7c (Gate B follow-up 1): a value other than "merger" or "switch" (a misspelling such as "Switch") is never
    // applied; with it the key has no usable answer and is counted under switch-answer-not-applied below.
    const valid = g !== undefined && [...g].every((a) => a === 'merger' || a === 'switch');
    const answer = g && valid && g.size === 1 ? [...g][0]! : null;
    if (!meetsPattern([...c.outs, ...c.ins])) { if (g) notApplied++; continue; }
    // Round 8a: with the scheme facts lookup, the owner's merger-or-switch rule decides the candidate (cases a to e); on
    // case f (and case e with unusable marks) the analyst's answer applies as in round 7b.
    let decided: MergerRuleDecision | undefined;
    if (rule !== undefined) {
      const fact = (name: string | null): SchemeFacts | null => rule.schemeFactsOf(schemeKeyOf(name ?? ''));
      const srcNames = new Map<string, string>();
      for (const r of c.outs) if (!srcNames.has(byKey(r))) srcNames.set(byKey(r), r.instrumentName ?? '');
      const srcs = [...c.sources].map((k) => srcNames.get(k) ?? '').map((n) => ({ schemeName: n, facts: fact(n) }));
      const intoName = c.ins[0]?.instrumentName ?? '';
      decided = decideMergerOrSwitch(srcs, { schemeName: intoName, facts: fact(intoName) }, answer, g !== undefined && answer === null);
    }
    const byRule = decided !== undefined && decided.decision !== 'not-computed' && !decided.analystMarkUsed;
    // Round 8b: an answer that overrode the rule decides the figures (the decision keeps the rule's).
    const eff: 'merger' | 'switch' | null = decided === undefined || decided.answerOverrode ? answer : decided.decision === 'not-computed' ? null : decided.decision;
    if (g && answer === null) { notApplied++; if (eff !== null) notAppliedRuleDecides++; }
    effective.set(c.key, eff);
    const q: SwitchQuestion = { candidateKey: c.key, clientId: c.clientId, day: c.day, schemeNames: c.names, answer, applied: eff === 'switch' };
    if (decided !== undefined) q.rule = decided;
    questions.push(q);
    if (decided?.answerOverrode) overrode.push(q);
    if (eff === 'switch') {
      for (const r of [...c.outs, ...c.ins]) { outs.delete(r); ins.delete(r); }
      if (byRule) switchesByRule += c.sources.size; else switchesAnswered += c.sources.size;
    } else if (eff === 'merger') {
      mergerKeys.add(c.key);
      if (byRule) { ruleMergerKeys.add(c.key); ruleMergers.set(c.key, { rows: [...c.outs, ...c.ins], pairs: c.sources.size, ruleCase: decided!.ruleCase }); }
      if (decided?.answerOverrode) overrideMergers.set(c.key, { rows: [...c.outs, ...c.ins], ruleCase: decided.ruleCase });
    }
    else {
      for (const r of [...c.outs, ...c.ins]) {
        open.add(r);
        if (decided?.reason) openWhy.set(r, `${MERGER_OR_SWITCH_TEXT}; the owner's merger-or-switch rule cannot decide it: ${decided.reason}`);
      }
      openPairs += c.sources.size;
    }
  }
  const unmatched = [...given.keys()].filter((k) => !seen.has(k)).length;
  return { merger: { ...merger, outs, ins }, mergerKeys, open, questions, switchesAnswered, openPairs: openPairs, unmatched, notApplied, openWhy, effective, ruleMergerKeys, ruleMergers, overrideMergers, switchesByRule, overrode, notAppliedRuleDecides };
}

/**
 * Round 7b (Q-T5): the three facts of the owner's answer on how the IRR export writes a merger, read on the rows of one
 * candidate (its switch outs and switch ins):
 *   - sameDay: every row is dated the same day;
 *   - onePerFolio: every row names a folio, and no folio has two rows of the same scheme and direction;
 *   - filled: every row carries a price above 0 (lots.ts `tradePriceOf`) and an amount above 0.
 */
export type MergerExportPattern = { sameDay: boolean; onePerFolio: boolean; filled: boolean };

export function mergerExportPattern(rows: readonly Transaction[]): MergerExportPattern {
  const days = new Set(rows.map((r) => r.day));
  const seen = new Set<string>();
  let onePerFolio = true;
  for (const r of rows) {
    const f = r.folio === null ? '' : r.folio.trim();
    const k = keyOf([derivedInstrumentKey(r.clientId, r.instrumentName), r.direction, f]);
    if (f === '' || seen.has(k)) onePerFolio = false;
    seen.add(k);
  }
  return {
    sameDay: rows.length > 0 && days.size === 1, onePerFolio,
    filled: rows.length > 0 && rows.every((r) => tradePriceOf(r) !== null && Math.abs(r.amountRupees) > EPS),
  };
}

/** Round 7b (Q-T5): one merger candidate computed as a merger, its carry-over filled while the source is worked. */
type MergerCarry = {
  /** The candidate's key (`switchCandidateKey`). */
  key: string;
  sourceKey: string; succKey: string; day: DayNumber; outRows: Transaction[]; inRows: Transaction[];
  /** The source's I-21 class at the merger day; null until the source is worked or when not known. */
  inst: string | null;
  carried: Array<{ u: number; px: number; day: DayNumber; at: RowRef; kind: TransactionKind }>;
  outUnits: number; outDone: number;
  /**
   * The gap lots the source's switch outs would give today, made and pushed if the merger cannot be computed after all
   * (round 8a fix F-3: made then, so a merger the rule decided carries the reason it is not carried).
   */
  fallback: Array<() => DerivedLot>;
  state: 'pending' | 'failed' | 'pushed';
};

/**
 * Round 7b (Q-T5): the merger candidates computed as a merger. A candidate qualifies when its rows meet all three facts
 * of `mergerExportPattern` and, from the documents (TR-5 and the design's merger table), only in the case where the
 * carry-over is not in doubt:
 *   - one into one: the switch ins of scheme B that day come from exactly one source scheme A, and A's switch outs that
 *     day all go to B (many into one, and a chain where B is itself switched out that day, stay gaps);
 *   - the day on or after PLAN_CONSOLIDATION_FROM (lot-class.ts, TR-5 (b)): from then a scheme merger and a plan
 *     consolidation are both not a transfer, so the IRR file need not say which (earlier days stay gaps);
 *   - B held no units before that day, known from its priced trades (the carried lots then start B's ledger);
 *   - checked while the ledgers run: A's FIFO lots before the switch out are all known (no gap) and A and B are of one
 *     I-21 class at that day (a merger between classes may be taxable: design, merger answers 2 and 3).
 * Any other candidate stays a 'merger-candidate' gap as before. Round 7b fix (B-1): only the candidates in
 * `answeredMerger` (the keys the analyst answered "merger", `applySwitchAnswers`) are considered at all.
 */
export function computableMergers(used: readonly Transaction[], merger: MergerCandidates, gateFrom: DayNumber, answeredMerger: ReadonlySet<string>,
  /** Round 8a fix (F-3): filled, when given, with the reason a candidate in `answeredMerger` is not carried, by its key. */
  whyNot?: Map<string, string>): Map<Transaction, MergerCarry> {
  const byKey = (t: Transaction): string => derivedInstrumentKey(t.clientId, t.instrumentName);
  const out = new Map<Transaction, MergerCarry>();
  for (const c of candidateGroups(used, merger)) {
    // Round 7b fix (B-1): only a candidate the analyst answered "merger" (TaxInputs.switchAnswers).
    if (!answeredMerger.has(c.key)) continue;
    const no = (why: string): void => { whyNot?.set(c.key, why); };
    if (c.sources.size !== 1) { no('the carry-over is built for one scheme into one, not for many schemes into one'); continue; }
    if (c.day < gateFrom) { no('the carry-over is built only for a day on or after the date from which a scheme merger and a plan consolidation are both not a transfer (TR-5 (b))'); continue; }
    const sourceKey = [...c.sources][0]!;
    const outs = used.filter((r) => merger.outs.has(r) && r.day === c.day && byKey(r) === sourceKey);
    if (outs.length === 0 || outs.some((r) => merger.outs.get(r) !== c.succKey)) { no('the source\'s switch outs that day do not all go to the scheme switched into'); continue; }
    if (used.some((r) => r.direction === 'out' && r.day === c.day && byKey(r) === c.succKey)) { no('the scheme switched into is itself switched out the same day'); continue; }
    const p = mergerExportPattern([...outs, ...c.ins]);
    if (!(p.sameDay && p.onePerFolio && p.filled)) { no('the source\'s rows do not meet the export\'s merger pattern'); continue; }
    let held: number | null = 0;
    for (const r of used) {
      if (byKey(r) !== c.succKey || r.day >= c.day || held === null) continue;
      const px = tradePriceOf(r);
      const amt = Math.abs(r.amountRupees);
      held = px === null || amt <= EPS ? null : held + (r.direction === 'in' ? amt / px : -amt / px);
    }
    if (held === null || Math.abs(held) > UNITS_TOLERANCE) { no(held === null ? 'the units the scheme switched into held before that day are not known' : 'the scheme switched into held units before that day'); continue; }
    const carry: MergerCarry = {
      key: c.key, sourceKey, succKey: c.succKey, day: c.day, outRows: outs, inRows: c.ins, inst: null, carried: [], outUnits: 0, outDone: 0, fallback: [], state: 'pending',
    };
    for (const r of [...outs, ...c.ins]) out.set(r, carry);
  }
  return out;
}

/** One client's instrument as the derivation saw it (all instruments with trades, sold or not). */
export type DerivedInstrument = {
  clientId: ClientId;
  clientLabel: string;
  instrumentKey: string;
  instrumentName: string | null;
  holdingIds: HoldingId[];
  i21: string | null;
};

export type DerivedRealised = {
  source: typeof DERIVED_SOURCE;
  lots: DerivedLot[];
  schemeYears: DerivedSchemeYear[];
  instruments: DerivedInstrument[];
  counts: DerivedCounts;
  issues: ValidationResult[];
  /**
   * The clients of the base file's holdings (the review's clients, OD-4; as engine/returns/scope.ts), for
   * reconcile.ts realisedForYear, which leaves IRR clients outside them out of the family figure (R2 S-5). Null when no
   * holdings were given: the review's clients are then not known and nothing is left out.
   */
  baseClients: ClientId[] | null;
  /** Round 7b fix (B-1): the merger candidates in the export's merger pattern, each with the analyst's answer if any. */
  switchQuestions: SwitchQuestion[];
};

export type DeriveOptions = {
  /** The base file's holdings, for the term (classification) and the review's clients; without them every term is not known. */
  holdings?: readonly Holding[];
  /** The holdings join; defaults to the returns' join (engine/returns/scope.ts matcherJoin), as lots.ts. */
  join?: HoldingJoin;
  /** Trades after this day are left out and counted (D-040 a); absent: none left out. */
  asOn?: DayNumber;
  /** Reference-data facts for the classification of one holding (as lots.ts). */
  classifyContext?: (h: Holding) => Omit<ClassifyContext, 'refDay'>;
  /** The I-21 table; defaults to data/refdata/TAX_RULES.json. */
  table?: readonly I21Row[];
  /** The dated tax-rule table for the term at the sale date; defaults to table v1 (data/owner/tax-rules.json). */
  rules?: TaxRuleTable;
  /** The IRR file's source id, for the validation results' scope (default: the first flow's). */
  sourceId?: SourceFileId;
  /** Round 7b fix (B-1): the analyst's answers to the merger candidates (TaxInputs.switchAnswers); none by default. */
  switchAnswers?: TaxInputs['switchAnswers'];
  /**
   * Round 8a: the scheme facts (fund house, category, scheme identity, plan and option) of a scheme by its key
   * (tax-class.ts schemeKeyOf of the IRR file's instrument name), from the scheme reference data, given by the caller.
   * With it the owner's merger-or-switch rule (`decideMergerOrSwitch`) decides each candidate in the export's merger
   * pattern; without it (today's callers) every result is as before. Return null when the scheme is not known.
   */
  schemeFactsOf?: (schemeKey: string) => SchemeFacts | null;
};

const EPS = 1e-9;

/**
 * A lot of the ledger. `known`: its units and cost are known (a priced purchase). Otherwise `why` names what is not known:
 * 'price' (a purchase without a price), 'transfer' (a transfer in, stock in or demerger in: cost and date not known),
 * 'bonus' (a bonus row: never costed at its amount). A lot not known stops FIFO: a sale reaching it is a gap.
 */
type LedgerLot = { u: number; known: boolean; why: 'price' | 'transfer' | 'bonus' | null; px: number | null; day: DayNumber; at: RowRef; kind: TransactionKind };

const REACHED_GAP: Readonly<Record<'price' | 'transfer' | 'bonus', DerivedGap>> = {
  price: 'purchase-without-price', transfer: 'transfer-row', bonus: 'bonus-row',
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The instrument key of lots.ts: the client id and the normalised instrument name. */
export function derivedInstrumentKey(clientId: ClientId, instrumentName: string | null): string {
  return keyOf([clientId, normaliseLabel(instrumentName)]);
}

/** Realised gains derived from the IRR fund flows by FIFO on the units ledger (see the header). */
export function deriveRealisedGains(fund: readonly Transaction[], opts: DeriveOptions = {}): DerivedRealised {
  const holdings = opts.holdings ?? [];
  const join = opts.join ?? matcherJoin(holdings, fund);
  const byInst = i21ByInst(opts.table ?? TAX_RULES_I21);
  const holdingById = new Map(holdings.map((h) => [h.id, h]));
  // C4-7: a derived lot is of the review when its client has a holding in the base file (all are, with no holdings given).
  const reviewClientIds = opts.holdings ? new Set(holdings.map((h) => h.clientId)) : null;
  const counts: DerivedCounts = {
    flows: fund.length, trades: 0, sales: 0, purchases: 0, valuation: 0, untyped: 0, unrecognised: [], later: 0,
    salesWithoutPrice: 0, purchasesWithoutPrice: 0, instrumentsTermUnknown: 0, instrumentsOutsideTable: 0, mergerCandidates: 0,
    mergersComputed: 0, switchesAnswered: 0, mergerOrSwitchOpen: 0, switchAnswersUnmatched: 0, switchAnswersNotApplied: 0,
  };
  const rules = opts.rules ?? TAX_RULES_V1;
  const sourceId = opts.sourceId ?? fund[0]?.at.sourceId ?? null;

  // 1. Trades in day order (file order within a day), grouped by client and instrument; the rest counted.
  const sorted = fund.map((t, i) => ({ t, i })).sort((a, b) => a.t.day - b.t.day || a.i - b.i).map((x) => x.t);
  const groups = new Map<string, Transaction[]>();
  const used: Transaction[] = [];
  for (const t of sorted) {
    if (t.direction === 'valuation') { counts.valuation++; continue; }
    if (t.kind === 'untyped') { counts.untyped++; continue; }
    if (t.kind === 'unrecognised') {
      const label = t.typeLabel ?? '';
      const e = counts.unrecognised.find((x) => x.label === label);
      if (e) e.rows++; else counts.unrecognised.push({ label, rows: 1 });
      continue;
    }
    if (!isTradeFlow(t)) continue;
    if (opts.asOn !== undefined && t.day > opts.asOn) { counts.later++; continue; }
    counts.trades++;
    if (t.direction === 'in') counts.purchases++; else counts.sales++;
    used.push(t);
    const k = derivedInstrumentKey(t.clientId, t.instrumentName);
    const l = groups.get(k);
    if (l) l.push(t); else groups.set(k, [t]);
  }
  // Round 2c (MOD-05's merger condition; Q-49): the switch pairs that look like a scheme merger.
  const found = mergerCandidates(used);
  counts.mergerCandidates = found.pairs;
  // Round 7b fix (B-1): the analyst's answers (TaxInputs.switchAnswers, contracts-4 C4-6) to the candidates whose rows
  // meet the export's merger pattern (Q-T5): "switch" takes the candidate out of the merger maps (ordinary switches);
  // "merger" makes it a merger computed when the conditions of `computableMergers` hold; unanswered, a gap that names the
  // pattern. Every other candidate stays a 'merger-candidate' gap without a statement, as before.
  // Round 8a: with the scheme facts lookup, the owner's merger-or-switch rule decides the candidates in the pattern.
  const withRule = opts.schemeFactsOf !== undefined;
  const sw = applySwitchAnswers(used, found, opts.switchAnswers ?? [], withRule
    ? { schemeFactsOf: opts.schemeFactsOf! } : undefined);
  if (withRule) {
    counts.mergersByRule = 0;
    counts.switchesByRule = sw.switchesByRule;
    counts.switchAnswersOverrodeRule = sw.overrode.length;
  }
  const merger = sw.merger;
  counts.switchesAnswered = sw.switchesAnswered;
  counts.mergerOrSwitchOpen = sw.openPairs;
  counts.switchAnswersUnmatched = sw.unmatched;
  const notCarried = new Map<string, string>();
  const carries = computableMergers(used, merger, PLAN_CONSOLIDATION_FROM, sw.mergerKeys, notCarried);
  // Round 8a fix (F-3): a merger the rule decided that the carry conditions built (round 7b) do not allow stays not
  // computed as before, its lots saying the rule decided a merger and why it is not carried.
  const ruleWhy = new Map<Transaction, string>();
  const ruleNotCarried = (key: string, because: string): void => {
    const tail = `not carried because ${because}. The cost and purchase dates are carried over only where the conditions built hold, so no gain is computed on these units`;
    // Round 8b: an answer "merger" that overrode the rule's switch, not carried, says so the same way.
    const o = sw.overrideMergers.get(key);
    if (o !== undefined) {
      const text = `the analyst answered "merger", overriding the owner's merger-or-switch rule (which decides a switch, case ${o.ruleCase}); ${tail}`;
      for (const r of o.rows) ruleWhy.set(r, text);
      return;
    }
    const m = sw.ruleMergers.get(key);
    if (m === undefined) return;
    const text = `the owner's merger-or-switch rule decides a merger (case ${m.ruleCase}); ${tail}`;
    for (const r of m.rows) ruleWhy.set(r, text);
  };
  for (const [k, because] of notCarried) ruleNotCarried(k, because);
  const failCarry = (cm: MergerCarry, because: string): void => { cm.state = 'failed'; ruleNotCarried(cm.key, because); };
  // Round 7b fix (F-1 of the Gate B review of 8a423cf): a same-day chain (B1d) whose figure depends on the order of the
  // day's rows: the scheme switched into switches out more units that day than it held before the day (or its units
  // before the day are not known). The IRR file gives no time of day, so the more cautious order is used whatever the
  // file's row order: that day's switch outs of the scheme before its switch ins (units beyond those held before the day
  // are then not computed). Chains whose figure does not depend on the order keep the file's row order.
  const orderChains: SwitchChain[] = [];
  const orderRows = new Set<Transaction>();
  for (const c of merger.chains) {
    let held: number | null = 0;
    let outUnits: number | null = 0;
    const dayOuts: Transaction[] = [];
    for (const r of used) {
      if (derivedInstrumentKey(r.clientId, r.instrumentName) !== c.into || r.day > c.day) continue;
      const px = tradePriceOf(r);
      const u = px !== null && Math.abs(r.amountRupees) > EPS ? Math.abs(r.amountRupees) / px : null;
      if (r.day < c.day) held = held === null || u === null ? null : held + (r.direction === 'in' ? u : -u);
      else if (r.direction === 'out') { dayOuts.push(r); outUnits = outUnits === null || u === null ? null : outUnits + u; }
    }
    if (held !== null && outUnits !== null && outUnits <= held + UNITS_TOLERANCE) continue;
    orderChains.push(c);
    for (const r of dayOuts) orderRows.add(r);
    const g = groups.get(c.into);
    if (g === undefined) continue;
    const idx = g.map((t, i) => (t.day === c.day ? i : -1)).filter((i) => i >= 0);
    const rows = idx.map((i) => g[i]!);
    const reordered = [...rows.filter((t) => t.direction === 'out'), ...rows.filter((t) => t.direction !== 'out')];
    idx.forEach((i, n) => { g[i] = reordered[n]!; });
  }
  // The sources of the mergers computed are worked before the schemes switched into (a cycle keeps the file order; the
  // scheme reached first then finds its carry not ready and stays a gap).
  const groupOrder: Array<[string, Transaction[]]> = [];
  {
    const deps = new Map<string, Set<string>>();
    for (const c of carries.values()) { const d = deps.get(c.succKey) ?? new Set<string>(); d.add(c.sourceKey); deps.set(c.succKey, d); }
    const done = new Set<string>();
    const entries = [...groups.entries()];
    while (groupOrder.length < entries.length) {
      let moved = false;
      for (const e of entries) {
        if (done.has(e[0]) || ![...(deps.get(e[0]) ?? [])].every((d) => done.has(d) || !groups.has(d))) continue;
        groupOrder.push(e); done.add(e[0]); moved = true;
      }
      if (!moved) { for (const e of entries) if (!done.has(e[0])) { groupOrder.push(e); done.add(e[0]); } }
    }
  }

  // 2. The ledger of each instrument.
  const lots: DerivedLot[] = [];
  const instruments: DerivedInstrument[] = [];
  for (const [key, trades] of groupOrder) {
    const first = trades[0]!;
    const holdingIds = join(first.clientId, first.instrumentName).filter((id) => holdingById.has(id));
    const joined = holdingIds.map((id) => holdingById.get(id)!);
    /** The I-21 row for a sale day: the joined holdings' one class at that day, or null. */
    const ruleAt = (saleDay: DayNumber): { rule: I21Row; etf: boolean } | null => {
      if (!joined.length) return null;
      const insts = new Set(joined.map((h) => classifyHolding(h, { ...(opts.classifyContext ? opts.classifyContext(h) : {}), refDay: saleDay }).inst));
      if (insts.size !== 1) return null;
      const inst = [...insts][0]!;
      const rule = inst !== null ? byInst.get(inst) ?? null : null;
      return rule ? { rule, etf: joined.every((h) => isListedEtf(h)) } : null;
    };
    const firstSale = trades.find((t) => t.direction === 'out');
    const instRule = firstSale ? ruleAt(firstSale.day) : joined.length ? ruleAt(first.day) : null;
    instruments.push({
      clientId: first.clientId, clientLabel: first.clientLabel, instrumentKey: key, instrumentName: first.instrumentName,
      holdingIds, i21: instRule?.rule.inst ?? null,
    });
    if (firstSale && (instRule === null)) counts.instrumentsTermUnknown++;
    else if (firstSale && V1_OF_I21[instRule!.rule.inst] === undefined) counts.instrumentsOutsideTable++;

    const ledger: LedgerLot[] = [];
    let broken = false;
    // Delta review N-1: once a transfer in, stock in or demerger in enters the ledger, the transferred units' original
    // acquisition date is not known, so the FIFO order is not known: every later sale is 'transfer-row'.
    let afterTransferIn = false;
    // Delta review N-3, F2 (TR-21): the dates of the instrument's bonus rows, each standing for a record date.
    const bonusDays = trades.filter((t) => t.direction === 'in' && BONUS_KINDS.has(t.kind)).map((t) => t.day);
    // Round 2c: the day of a merger candidate's switch in to this instrument and its source schemes' keys (financial
    // review V3; Gate B of 4001f8f B1), from the switch in until the instrument's units come back to 0 (null otherwise).
    let successor: { day: DayNumber; partnerKeys: readonly string[] } | null = null;
    /** Round 7b fix (B-1): the successor's candidate is in the export's merger pattern, unanswered. */
    let successorOpen = false;
    /** Round 8a: the reason the owner's rule could not decide the successor's candidate (with the lookup only). */
    let successorWhy: string | undefined;
    /** Units of the instrument after the trades so far; null once a trade's units are not known (Gate B of 4001f8f). */
    let heldUnits: number | null = 0;
    for (const t of trades) {
      const amt = Math.abs(t.amountRupees);
      const px = tradePriceOf(t);
      const rowUnits = px !== null && amt > EPS ? amt / px : null;
      heldUnits = heldUnits === null || rowUnits === null ? null : t.direction === 'in' ? heldUnits + rowUnits : heldUnits - rowUnits;
      if (t.direction === 'in') {
        const cm = carries.get(t);
        if (cm !== undefined) {
          // Round 7b (Q-T5): the switch in of a merger computed: the source's lots carry over (once, on the day's first
          // switch-in row), their purchase dates and total cost kept, their units rescaled to the units switched in.
          const ri = ruleAt(t.day);
          const ready = cm.state === 'pushed' || (cm.state === 'pending' && cm.outDone === cm.outRows.length && cm.carried.length > 0
            && cm.inst !== null && ri !== null && ri.rule.inst === cm.inst);
          if (ready) {
            if (cm.state === 'pending') {
              const inUnits = cm.inRows.reduce((a, r) => a + Math.abs(r.amountRupees) / tradePriceOf(r)!, 0);
              const ratio = inUnits / cm.outUnits;
              for (const c of cm.carried) ledger.push({ u: c.u * ratio, known: true, why: null, px: c.px / ratio, day: c.day, at: c.at, kind: c.kind });
              cm.state = 'pushed';
              counts.mergersComputed++;
              if (sw.ruleMergerKeys.has(cm.key)) counts.mergersByRule = (counts.mergersByRule ?? 0) + 1;
            }
            continue;
          }
          if (cm.state === 'pending') {
            failCarry(cm, cm.outDone !== cm.outRows.length || cm.carried.length === 0
              ? 'the source\'s switch outs were not all worked before the switch in'
              : ri === null ? 'the tax class of the scheme switched into at that day is not known'
              : 'the two schemes are not of one tax class at that day');
            lots.push(...cm.fallback.map((mk) => mk()));
            cm.fallback = [];
          }
        }
        const from = merger.ins.get(t);
        if (from !== undefined) { successor = { day: t.day, partnerKeys: from }; successorOpen = sw.open.has(t); successorWhy = sw.openWhy.get(t) ?? ruleWhy.get(t); }
        // B1, B2 (Gate B of aa67a45; Q-49): a transfer in, stock in, demerger in or bonus row is a lot not known, never
        // costed at its amount or dated by the row, until the owner rules how the IRR export writes such rows.
        const why = TRANSFER_IN_KINDS.has(t.kind) ? 'transfer' as const : BONUS_KINDS.has(t.kind) ? 'bonus' as const : px === null ? 'price' as const : null;
        if (px === null) counts.purchasesWithoutPrice++;
        if (why === 'transfer') afterTransferIn = true;
        ledger.push({ u: px === null ? 0 : amt / px, known: why === null, why, px: why === null ? px : null, day: t.day, at: t.at, kind: t.kind });
        continue;
      }
      if (px === null) counts.salesWithoutPrice++;
      const fy = financialYearOf(t.day);
      const prov: Provenance = { sources: [t.at.sourceId], method: 'realised gain derived from the IRR file by FIFO on the units ledger (architecture section 6.7)' };
      const ra = ruleAt(t.day);
      const base = (o: {
        units: number | null; sale: number | null; buy: LedgerLot | null; cost: number | null; gap: DerivedGap | null; why?: string;
      }): DerivedLot => {
        const gapWhy = o.gap !== null ? `not computed: ${o.why ?? GAP_TEXT[o.gap]}` : null;
        const buy = o.buy;
        let term: Value<Term>;
        let termRule: string | null = null;
        if (buy === null || !buy.known) term = missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'no purchase date');
        else if (ra === null) term = missing(STATUS.NOT_AVAILABLE, 'term not known: the scheme joins no holding of the base file with one tax class', prov);
        else {
          // R2 B-2: the law at the sale date (table v1), never today's I-21 holding periods for a past sale.
          const k = v1KeyOf(ra.rule.inst, ra.etf, buy.day, t.day, rules);
          const rr = 'key' in k ? ruleFor(rules, { ...k.key, purchaseDay: buy.day, saleDay: t.day }) : null;
          if (rr === null) term = missing(STATUS.NOT_AVAILABLE, `term not known: ${(k as { why: string }).why}`, prov);
          else if (rr.kind === 'none') term = missing(STATUS.NOT_AVAILABLE, `term not known: ${rr.detail}`, prov);
          else {
            termRule = rr.rule.id;
            const how = rr.deemedShort ? 'deemed short term' : `long strictly after ${rr.holdingMonths} months (OD-2)`;
            term = present(rr.term, 'label', { ...prov, method: `term by the dated tax-rule table v1 row ${rr.rule.id} at the sale date (${how}); I-21 class "${ra.rule.inst}"` });
          }
        }
        const realised: Value<number> = o.cost !== null && o.sale !== null && o.gap === null
          ? present(o.sale - o.cost, 'inr', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'cost not known', prov);
        // The purchase date is known for a purchase row; a transfer in or bonus lot is dated by the row, not the purchase.
        const buyDated = buy !== null && (buy.why === null || buy.why === 'price');
        const noTax = missing(STATUS.NOT_AVAILABLE, 'tax not computed on a lot derived from transactions (S5)');
        const flags = o.gap !== null ? ['tax.derived-gaps'] : [];
        // TR-21 (design section 10.4; delta review N-3; F2): a loss on units bought within 3 months before a bonus row and
        // sold within 9 months after it (s.94(8)) is a bonus-stripping candidate, computed normally; the bonus row's date
        // stands for the record date, which the IRR file does not give.
        if (o.gap === null && realised.kind === 'value' && realised.v < 0 && buy !== null && buy.known
          && bonusDays.some((b) => inStrippingWindow(buy.day, b, t.day))) flags.push('stripping-candidate');
        return {
          source: DERIVED_SOURCE, at: t.at, scheme: t.instrument, schemeLabel: t.instrumentName ?? '', folio: t.folio,
          tagAsset: null, category: t.categoryLabel, statementAsset: null, clientId: t.clientId, accountId: null,
          distributorId: t.distributorId, accountLabel: t.accountLabel, accountNote: null, saleDate: t.day,
          units: o.units !== null ? present(o.units, 'units', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'units not known', prov),
          saleValue: o.sale !== null ? present(o.sale, 'inr', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'no sale value', prov),
          salePrice: px !== null ? present(px, 'inr-per-unit', prov) : missing(STATUS.NOT_AVAILABLE, 'the sale carries no price', prov),
          salePriceDerived: false,
          purchasePrice: buy !== null && buy.px !== null ? present(buy.px, 'inr-per-unit', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'no purchase price', prov),
          purchasePriceDerived: false,
          purchaseValue: o.cost !== null && o.gap === null ? present(o.cost, 'inr', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'cost not known', prov),
          purchaseDate: buyDated ? present(buy!.day, 'date', prov) : missing(STATUS.NOT_AVAILABLE, gapWhy ?? 'no purchase', prov),
          realised, financialYear: fy.start, financialYearLabel: fy.label,
          taxClass: noTax, listed: noTax, subType: 'none', lotClass: 'standard', term, ruleId: null, costForTax: noTax,
          costBasis: 'none', taxableGain: noTax, notComputed: 'derived-not-taxed', legs: null, anniversaryLongTerm: null,
          duplicateOf: null, excludedAsRepeat: false, statement: null, flags, tagAssetText: null, lotIndex: -1, eventId: null,
          inReview: reviewClientIds === null || reviewClientIds.has(t.clientId),
          instrumentKey: key, instrumentName: t.instrumentName, clientLabel: t.clientLabel, saleKind: t.kind,
          saleRow: t.kind !== 'transfer-out' && amt > EPS,
          buyAt: buy?.at ?? null, buyKind: buy?.kind ?? null, i21: ra?.rule.inst ?? null, termRule, gap: o.gap,
          mergerCandidate: null, asSwitch: null,
        };
      };
      const start = lots.length;
      /** Round 7b (Q-T5): the FIFO lots this row took, when every unit it sold was known (for a merger computed). */
      let fifo: Array<{ u: number; px: number; day: DayNumber; at: RowRef; kind: TransactionKind }> | null = null;
      sale: {
        if (afterTransferIn) {
          // Delta review N-1 (Q-49): the sale's lots and their order are not known after a transfer in.
          lots.push(base({ units: px !== null ? amt / px : null, sale: t.kind === 'transfer-out' || amt <= EPS ? null : amt, buy: null, cost: null, gap: 'transfer-row' }));
          broken = true;
          break sale;
        }
        if (broken) {
          lots.push(base({ units: px !== null ? amt / px : null, sale: t.kind === 'transfer-out' || amt <= EPS ? null : amt, buy: null, cost: null, gap: 'after-earlier-gap' }));
          break sale;
        }
        if (t.kind === 'transfer-out') {
          // B1 (Gate B of aa67a45; Q-49): a transfer out is not a sale; what leaves and what carries over is not known.
          lots.push(base({ units: px !== null ? amt / px : null, sale: null, buy: null, cost: null, gap: 'transfer-row' }));
          broken = true;
          break sale;
        }
        if (amt <= EPS) {
          // Item 7 (Gate B of aa67a45): a sale row with an amount of 0 moves no units we can count.
          lots.push(base({ units: null, sale: null, buy: null, cost: null, gap: 'sale-without-amount' }));
          broken = true;
          break sale;
        }
        if (px === null) {
          lots.push(base({ units: null, sale: amt, buy: null, cost: null, gap: 'sale-without-price' }));
          broken = true;
          break sale;
        }
        const saleUnits = amt / px;
        const firstUnknown = ledger.findIndex((x) => !x.known && x.u >= 0);
        const known = firstUnknown < 0 ? ledger.slice() : ledger.slice(0, firstUnknown);
        const { takes, short } = consumeFifo(known, saleUnits);
        const gapped = short > UNITS_TOLERANCE || (short > 0 && takes.length === 0);
        // Within the tolerance the residue is rounding: the sale value is shared over the units taken.
        const denom = gapped ? saleUnits : saleUnits - short;
        for (const tk of takes) {
          const b = known[tk.index]!;
          lots.push(base({ units: tk.take, sale: amt * tk.take / denom, buy: b, cost: tk.take * b.px!, gap: null }));
        }
        if (!gapped) fifo = takes.map((tk) => { const b = known[tk.index]!; return { u: tk.take, px: b.px!, day: b.day, at: b.at, kind: b.kind }; });
        if (gapped) {
          const reached = firstUnknown >= 0 ? ledger[firstUnknown]! : null;
          lots.push(base({
            units: short, sale: amt * short / saleUnits, buy: reached, cost: null, gap: reached ? REACHED_GAP[reached.why ?? 'price'] : 'units-beyond-held',
            why: reached === null && orderRows.has(t) ? CHAIN_ORDER_TEXT : undefined,
          }));
          // Any gap breaks the ledger (R2 B-1): an oversell shows purchases (or a bonus or split) missing from the file,
          // and FIFO would sell their remaining units before any later purchase, so no later sale's cost is known.
          broken = true;
        }
        // Lots used up leave the ledger (a lot without known units stays until a gap breaks the ledger).
        for (let i = ledger.length - 1; i >= 0; i--) if (ledger[i]!.known && ledger[i]!.u <= EPS) ledger.splice(i, 1);
      }
      // Round 2c (MOD-05's merger condition; Q-49): the switch out of a merger candidate, or a sale of the scheme switched
      // into after the candidate's switch in, is one 'merger-candidate' gap lot. The ledger above ran as before, so the
      // lots it gave for the row (the ordinary-switch reading) are kept on the gap lot, never counted (`asSwitch`).
      const out = merger.outs.get(t);
      const cmOut = carries.get(t);
      if (cmOut !== undefined && cmOut.state === 'pending') {
        // Round 7b (Q-T5): the switch out of a merger computed is not a sale: no lot; its FIFO lots carry over. Its gap
        // lot as today is kept aside, pushed if the merger cannot be computed after all (then every row reads as today).
        const asSwitch = lots.splice(start);
        const gap = (): DerivedLot => {
          const g = base({ units: px !== null && amt > EPS ? amt / px : null, sale: null, buy: null, cost: null, gap: 'merger-candidate', why: ruleWhy.get(t) });
          return { ...g, mergerCandidate: { role: 'switch-out' as const, day: t.day, partnerKeys: [out ?? cmOut.succKey] }, asSwitch };
        };
        const inst = ruleAt(t.day)?.rule.inst ?? null;
        if (fifo !== null && fifo.length > 0 && inst !== null && (cmOut.inst === null || cmOut.inst === inst)) {
          cmOut.inst = inst;
          cmOut.carried.push(...fifo);
          cmOut.outUnits += fifo.reduce((a, x) => a + x.u, 0);
          cmOut.outDone++;
          cmOut.fallback.push(gap);
          continue;
        }
        failCarry(cmOut, fifo === null || fifo.length === 0
          ? `the units of "${t.instrumentName ?? ''}" switched out are not all of known cost and date`
          : inst === null ? `the tax class of "${t.instrumentName ?? ''}" at that day is not known`
          : `the switch outs of "${t.instrumentName ?? ''}" that day are not of one tax class`);
        lots.push(...cmOut.fallback.map((mk) => mk()), gap());
        cmOut.fallback = [];
        continue;
      }
      const marker = out !== undefined ? { role: 'switch-out' as const, day: t.day, partnerKeys: [out] }
        : successor !== null ? { role: 'successor' as const, ...successor } : null;
      if (marker !== null) {
        const asSwitch = lots.splice(start);
        const gapSale = marker.role === 'switch-out' || t.kind === 'transfer-out' || amt <= EPS ? null : amt;
        const undecided = marker.role === 'switch-out' ? sw.open.has(t) : successorOpen;
        const undecidedWhy = (marker.role === 'switch-out' ? sw.openWhy.get(t) : successorWhy) ?? MERGER_OR_SWITCH_TEXT;
        // Round 8a fix (F-3): a merger the rule decided but not carried says so (its reason; undefined otherwise).
        const notCarriedWhy = marker.role === 'switch-out' ? ruleWhy.get(t) : successorWhy;
        const g = base({ units: px !== null && amt > EPS ? amt / px : null, sale: gapSale, buy: null, cost: null, gap: 'merger-candidate', why: undecided ? undecidedWhy : notCarriedWhy });
        lots.push({ ...g, mergerCandidate: marker, asSwitch });
      }
      // Gate B of 4001f8f: once the instrument's units are known to be back to 0, the merged units have all been sold, so
      // a later fresh purchase and sale is an ordinary trade again.
      // Round 2c L2 (round 3 item 7): the units left in the ledger within UNITS_TOLERANCE are rounding, cleared at the reset,
      // so no dust lot of the merged units is computed against a later sale.
      if (successor !== null && heldUnits !== null && Math.abs(heldUnits) <= UNITS_TOLERANCE) { successor = null; successorOpen = false; successorWhy = undefined; ledger.length = 0; }
    }
  }

  // 3. Per scheme and financial year.
  const sy = new Map<string, DerivedSchemeYear & { _lots: DerivedLot[] }>();
  const instByKey = new Map(instruments.map((x) => [x.instrumentKey, x]));
  for (const l of lots) {
    const k = keyOf([l.instrumentKey, String(l.financialYear)]);
    let e = sy.get(k);
    if (!e) {
      e = {
        clientId: l.clientId!, clientLabel: l.clientLabel, instrumentKey: l.instrumentKey, instrumentName: l.instrumentName,
        fy: l.financialYear, fyLabel: l.financialYearLabel, lots: 0, gapLots: 0, gaps: {}, saleValueComputed: 0,
        realised: missing(STATUS.NOT_AVAILABLE, 'no lot'), realisedComputed: 0, st: 0, lt: 0, unknownTerm: 0,
        holdingIds: instByKey.get(l.instrumentKey)?.holdingIds ?? [], _lots: [],
      };
      sy.set(k, e);
    }
    e._lots.push(l);
  }
  const schemeYears: DerivedSchemeYear[] = [];
  for (const e of sy.values()) {
    const { _lots, ...row } = e;
    for (const l of _lots) {
      row.lots++;
      if (l.gap !== null) { row.gapLots++; row.gaps[l.gap] = (row.gaps[l.gap] ?? 0) + 1; continue; }
      const r = (l.realised as { v: number }).v;
      row.realisedComputed += r;
      row.saleValueComputed += (l.saleValue as { v: number }).v;
      if (l.term.kind === 'value') { if (l.term.v === 'long') row.lt += r; else row.st += r; } else row.unknownTerm += r;
    }
    row.realised = derivedTotal(row.realisedComputed, row.lots, row.gapLots, sourceOf(_lots));
    schemeYears.push(row);
  }
  schemeYears.sort((a, b) => a.fy - b.fy || (a.clientId < b.clientId ? -1 : a.clientId > b.clientId ? 1 : 0)
    || normaliseLabel(a.instrumentName).localeCompare(normaliseLabel(b.instrumentName)));

  const baseClients = opts.holdings ? [...new Set(holdings.map((h) => h.clientId).filter((c): c is ClientId => c !== null))] : null;
  // Round 7b fix (B-1): an answer "merger" applies when its carry was pushed; otherwise it is recorded, not applied.
  const pushed = new Set([...carries.values()].filter((c) => c.state === 'pushed').map((c) => c.key));
  if (withRule) counts.mergersByRuleNotCarried = [...sw.ruleMergers].filter(([k]) => !pushed.has(k)).reduce((a, [, m]) => a + m.pairs, 0);
  // Round 8a: with the rule, a merger the rule decided applies (and is `applied`) on the same condition.
  const effOf = (q: SwitchQuestion): 'merger' | 'switch' | null => sw.effective.get(q.candidateKey) ?? null;
  const switchQuestions = sw.questions.map((q) => (effOf(q) === 'merger' ? { ...q, applied: pushed.has(q.candidateKey) } : q));
  counts.switchAnswersNotApplied = sw.notApplied + switchQuestions.filter((q) => q.answer === 'merger' && effOf(q) === 'merger' && !q.applied).length;
  const overrode = switchQuestions.filter((q) => q.rule?.answerOverrode);
  return { source: DERIVED_SOURCE, lots, schemeYears, instruments, counts, issues: deriveIssues(lots, counts, sourceId, merger.chains.filter((c) => !orderChains.includes(c)), orderChains, overrode, sw.notAppliedRuleDecides), baseClients, switchQuestions };
}

function sourceOf(lots: readonly DerivedLot[]): string[] {
  return [...new Set(lots.map((l) => l.at.sourceId))];
}

/** A derived total over lots: PARTIAL COVERAGE (coverage below 1) with gap lots, missing when every lot has one. */
export function derivedTotal(computed: number, lots: number, gapLots: number, sources: string[]): Value<number> {
  const prov: Provenance = { sources, method: 'realised gains derived from transactions, summed' };
  if (gapLots === 0) return present(computed, 'inr', prov);
  const why = `${plural(gapLots, 'derived lot is', 'derived lots are')} not computed (a gap in the IRR file), left out`;
  if (gapLots >= lots) return missing(STATUS.NOT_AVAILABLE, why, prov);
  return present(computed, 'inr', { ...prov, method: `${prov.method}; PARTIAL: ${why}` }, { coverage: Math.min(1 - gapLots / lots, 1 - 1e-9) });
}

function deriveIssues(lots: readonly DerivedLot[], counts: DerivedCounts, sourceId: SourceFileId | null, chains: readonly SwitchChain[] = [], orderChains: readonly SwitchChain[] = [],
  overrode: readonly SwitchQuestion[] = [], notAppliedRuleDecides = 0): ValidationResult[] {
  const out: ValidationResult[] = [];
  if (sourceId === null) return out;
  const add = (rule: string, severity: ValidationResult['severity'], message: string, count: number): void => {
    out.push({
      id: `tax.${rule}:${out.length + 1}`, ruleId: `tax.${rule}`, scope: { kind: 'file', sourceId }, message, severity,
      blocksPublication: false, resolution: 'none', status: 'open', decision: 'E-141', count,
    });
  };
  const gaps = lots.filter((l) => l.gap !== null);
  if (gaps.length) {
    const by = DERIVED_GAPS.map((g) => [g, gaps.filter((l) => l.gap === g).length] as const).filter(([, n]) => n > 0)
      .map(([g, n]) => `${n} ${GAP_TEXT[g]}`);
    add('derived-gaps', 'Warning',
      `${plural(gaps.length, 'realised lot derived from the IRR file is', 'realised lots derived from the IRR file are')} not computed and no figure is estimated for ${gaps.length === 1 ? 'it' : 'them'}: ${by.join('; ')}. The scheme and year totals they belong to are PARTIAL COVERAGE.`,
      gaps.length);
  }
  if (chains.length) {
    // Round 7b (B1d, the owner's ruling "Compute, with a warning"): each same-day chain named, computed as ordinary
    // switches; the order within the day is the file's row order, a default awaiting the owner.
    const named = chains.map((c) => `on ${formatDay(c.day)}, ${c.sourceNames.map((n) => `"${n}"`).join(' and ')} switched into "${c.intoName}", which was itself switched out in part the same day`);
    add('derived-switch-chain', 'Warning',
      `${plural(chains.length, 'same-day chain of switches is', 'same-day chains of switches are')} computed as ordinary switches, not as a merger (the owner's ruling on B1d): ${named.join('; ')}. The IRR file gives no time of day, so the order of the day's rows cannot be established from the data: the file's row order is used (a default awaiting the owner), and the scheme switched into sells its units first in, first out in that order.`,
      chains.length);
  }
  if (orderChains.length) {
    // Round 7b fix (F-1): the chains whose figure depends on the order of the day's rows, each named with the order used.
    const named = orderChains.map((c) => `on ${formatDay(c.day)}, ${c.sourceNames.map((n) => `"${n}"`).join(' and ')} switched into "${c.intoName}", which was itself switched out in part the same day; the switch outs of "${c.intoName}" are taken before its switch ins`);
    add('derived-switch-chain-order', 'Warning',
      `${plural(orderChains.length, 'same-day chain of switches is', 'same-day chains of switches are')} computed as ordinary switches, not as a merger (the owner's ruling on B1d), and the figure depends on the order of that day's rows: the scheme switched into switches out more units that day than it held before the day (or those units are not known). The IRR file gives no time of day, so the order cannot be established from the data; whatever the file's row order, the more cautious order is used (a default awaiting the owner): ${named.join('; ')}. Its units beyond those held before the day are not computed, so the year is PARTIAL COVERAGE.`,
      orderChains.length);
  }
  if (counts.mergersComputed - (counts.mergersByRule ?? 0) > 0) {
    // Round 7b (Q-T5), fix B-1: the mergers computed by the analyst's answer, in counts only (round 8a: those the
    // owner's rule decided are reported below).
    const n = counts.mergersComputed - (counts.mergersByRule ?? 0);
    add('derived-mergers-computed', 'Warning',
      `${plural(n, 'switch pair that looks', 'switch pairs that look')} like a scheme merger ${n === 1 ? 'is' : 'are'} computed as a merger, as the analyst answered. A merger is not a sale (s.47(xviii)): no gain on the switch out, and the cost and purchase dates carry over to the scheme switched into.`,
      n);
  }
  if (counts.mergersByRule) {
    // Round 8a: the mergers the owner's merger-or-switch rule decided (a name change, or one fund house and exactly the
    // same category), in counts only.
    const n = counts.mergersByRule;
    add('derived-mergers-by-rule', 'Warning',
      `${plural(n, 'switch pair that looks', 'switch pairs that look')} like a scheme merger ${n === 1 ? 'is' : 'are'} computed as a merger by the owner's merger-or-switch rule (a name change of one scheme, or one fund house and exactly the same category, neither scheme flagged as of a kind where one fund house runs several funds). A merger is not a sale (s.47(xviii)): no gain on the switch out, and the cost and purchase dates carry over to the scheme switched into.`,
      n);
  }
  if (counts.switchesByRule) {
    const n = counts.switchesByRule;
    add('derived-switches-by-rule', 'Information',
      `${plural(n, 'switch pair that looks', 'switch pairs that look')} like a scheme merger ${n === 1 ? 'is' : 'are'} computed as ordinary switches by the owner's merger-or-switch rule (another plan or option within one fund house, of the same scheme or another, another category of one fund house or a scheme flagged as of a kind where one fund house runs several funds, or two fund houses not marked a takeover by the analyst (no mark, or the answer "switch")): the switch out is a sale.`,
      n);
  }
  if (overrode.length) {
    // Round 8b (the owner's ruling "The analyst's answer wins"; replaces round 8a's tax.switch-answer-overruled): the
    // analyst's answer the other way to the rule's decision is applied, and logged here, each candidate named by its day
    // and schemes with the way the rule had decided.
    const n = overrode.length;
    const named = overrode.map((q) => {
      const d = q.rule!;
      return `on ${formatDay(q.day)}, ${d.sources.map((s) => `"${s.schemeName}"`).join(' and ')} into "${d.into.schemeName}": the analyst answered "${q.answer}"; the rule had decided ${d.decision === 'merger' ? 'a merger' : 'a switch'} (case ${d.ruleCase})`;
    });
    add('switch-answer-overrode-rule', 'Warning',
      `${plural(n, 'answer to a merger question overrides', 'answers to merger questions override')} the owner's merger-or-switch rule and ${n === 1 ? 'is' : 'are'} applied (the owner's ruling: the analyst's answer wins); an answer "merger" is computed only where the cost and dates can be carried over, otherwise its lots say why: ${named.join('; ')}.`,
      n);
  }
  if (counts.switchesAnswered) {
    const n = counts.switchesAnswered;
    add('derived-switches-answered', 'Information',
      `${plural(n, 'switch pair that looks', 'switch pairs that look')} like a scheme merger ${n === 1 ? 'is' : 'are'} computed as ordinary switches, as the analyst answered: the switch out is a sale.`,
      n);
  }
  if (counts.mergerOrSwitchOpen) {
    // Round 7b fix (B-1): the candidates in the export's merger pattern without an answer, in counts only.
    const n = counts.mergerOrSwitchOpen;
    add('derived-merger-or-switch', 'Warning',
      `${plural(n, 'switch pair matches', 'switch pairs match')} the pattern the IRR export uses for a merger (one day, one row per folio, price and amount filled: the owner's answer to Q-T5), but an ordinary switch of a whole holding into one other scheme is written the same way, so ${n === 1 ? 'it cannot' : 'they cannot'} be told from an ordinary switch and the dashboard has not chosen. No gain is computed on the units ${n === 1 ? 'it' : 'they'} moved until the analyst answers "merger" or "switch"; the years concerned are not complete.`,
      n);
  }
  if (counts.switchAnswersUnmatched) {
    const n = counts.switchAnswersUnmatched;
    add('switch-answer-unmatched', 'Warning',
      `${plural(n, 'answer to a merger question matches', 'answers to merger questions match')} no switch pair in the current files; ${n === 1 ? 'it is' : 'they are'} not applied anywhere. Remove ${n === 1 ? 'it' : 'them'} or answer again.`,
      n);
  }
  if (counts.switchAnswersNotApplied) {
    const n = counts.switchAnswersNotApplied;
    add('switch-answer-not-applied', 'Warning',
      `${plural(n, 'answer to a merger question is', 'answers to merger questions are')} recorded but not applied (two different answers for one switch pair, an answer value other than "merger" or "switch", a switch pair outside the export's merger pattern, or a merger whose cost and dates cannot be carried over from the file); ${notAppliedRuleDecides > 0
        // Round 8b: an unusable answer overrides nothing; where the owner's rule decided the pair, the rule's decision applies.
        ? `where the owner's merger-or-switch rule decides the switch pair (${notAppliedRuleDecides} of them), the rule's decision applies; otherwise the switch pair stays not computed.`
        : `${n === 1 ? 'its' : 'their'} switch pair stays not computed.`}`,
      n);
  }
  if (counts.mergersByRuleNotCarried) {
    // Round 8a fix (F-3): the rule decided a merger, but the carry conditions built (round 7b) do not allow it.
    const n = counts.mergersByRuleNotCarried;
    add('derived-mergers-by-rule-not-carried', 'Warning',
      `${plural(n, 'switch pair that looks', 'switch pairs that look')} like a scheme merger ${n === 1 ? 'is' : 'are'} decided a merger by the owner's merger-or-switch rule but not computed: the cost and purchase dates are carried over only where the conditions built hold (one scheme into one, the day, the scheme switched into not held before, the source's units of known cost and date, one tax class), and here they do not; each lot says why. No gain is computed on the units moved; the years concerned are not complete.`,
      n);
  }
  const otherCandidates = counts.mergerCandidates - counts.mergersComputed - counts.switchesAnswered - (counts.switchesByRule ?? 0) - counts.mergerOrSwitchOpen
    - (counts.mergersByRuleNotCarried ?? 0);
  if (otherCandidates > 0) {
    // Round 2c (MOD-05's merger condition): the question to the analyst, in counts only.
    const n = otherCandidates;
    add('derived-merger-candidates', 'Warning',
      `${plural(n, 'switch pair looks', 'switch pairs look')} like a scheme merger; a merger is not a sale (s.47(xviii)) and cost and date carry over; confirm ${n === 1 ? 'it' : 'each'} with the analyst. No gain is computed on ${n === 1 ? 'it' : 'them'} without a capital-gains statement.`,
      n);
  }
  const strip = lots.filter((l) => l.flags.includes('stripping-candidate')).length;
  if (strip) {
    // TR-21 (delta review N-3; F2): the statement side's Warning, for the lots derived from the IRR file.
    add('stripping-candidate', 'Warning',
      `${plural(strip, 'loss derived from the IRR file', 'losses derived from the IRR file')}, on units bought within 3 months before a bonus row and sold within 9 months after it (s.94(8)), may fall under bonus stripping; without record-date data ${strip === 1 ? 'it is' : 'they are'} computed normally, and the bonus row's date stands for the record date.`,
      strip);
  }
  if (counts.untyped || counts.unrecognised.length) {
    const named = counts.unrecognised.map((u) => `"${u.label}" (${plural(u.rows, 'row', 'rows')})`);
    const parts = [counts.untyped ? plural(counts.untyped, 'row without a type', 'rows without a type') : null,
      named.length ? `rows of unrecognised types ${named.join(', ')}` : null].filter((x): x is string => x !== null);
    add('derived-unused-rows', 'Information', `Rows of the IRR file not used for the realised gains derived from transactions (OD-16): ${parts.join('; ')}.`,
      counts.untyped + counts.unrecognised.reduce((s, u) => s + u.rows, 0));
  }
  if (counts.instrumentsTermUnknown) {
    add('derived-term-unknown', 'Information',
      `${plural(counts.instrumentsTermUnknown, 'scheme with sales joins', 'schemes with sales join')} no holding of the base file with one tax class, so the term of the realised gains derived for ${counts.instrumentsTermUnknown === 1 ? 'it' : 'them'} is not known.`,
      counts.instrumentsTermUnknown);
  }
  if (counts.instrumentsOutsideTable) {
    add('derived-term-outside-table', 'Information',
      `${plural(counts.instrumentsOutsideTable, 'scheme with sales is', 'schemes with sales are')} of a class the dated tax-rule table v1 does not cover (not a mutual-fund unit), so the term of the realised gains derived for ${counts.instrumentsOutsideTable === 1 ? 'it' : 'them'} is not known.`,
      counts.instrumentsOutsideTable);
  }
  return out;
}
