// Tax-loss harvesting per client (parity row E-43, harvest half; NB-M7a S4b; D-040 e, f, g; PD-03; PD-07; Q-52 and
// KI-130; TX-08, TX-15, TX-16, TX-23 of the live). A port of the live `taxBuildHarvest(byClass, positions, client, A)`,
// `taxAssumeFor`, `taxSumHarvests` and `taxApplyAssumptions` (index.html, the TAXATION section as merged by PR #36):
//   - per client, never pooled: set-off and the exemption belong to each person's own return (TX-08, D-040 f); the
//     family is the field-by-field sum of the clients' harvests, labelled "sum of separate computations";
//   - pools per I-21 class and term from the roll-up's per-position pools (holdings-rollup.ts byClass) at the row's
//     rate; a slab-rate pool (rate null) has no tax figure and is ranked at the client's slab rate;
//   - a noSetOff row (Crypto, PD-03, D-043, TX-23) is kept out of set-off: its gain is taxed in full before and after,
//     and its loss reduces no other gain;
//   - the Sec 198 long-term pools form two slots: the part above the unused exemption at the rate (12.5%) and the part
//     inside it at 0%, so losses reach the exempt part last (TX-16);
//   - long-term losses go to long-term slots only, short-term losses to any slot (Sec 70, 74); order: rank (rate)
//     highest first; at an equal rank a slab pool first, then non-Sec 198 before Sec 198, short term before long, then
//     by class name; never by the size of a holding;
//   - tax before and after = the pools' gross and left amounts at their rates, less the exemption used on the Sec 198
//     gains at their rate; the saving; used and unused losses; candidates (losing records not unsplit and not noSetOff);
//     the slab-sheltered amount and the unquantified (slab) pools.
// Two new-build rules (PLAN-03 P6, MOD-04):
//   - PD-07: no slab default. SLAB_DEFAULT_PCT_HARVEST (one named place; null) applies when the analyst has entered no
//     slab rate for the client's as-on year (TaxInputs.personYear). With no slab, the ranking of the slab pools is not
//     known: the set-off is worked at the lowest and the highest slab rate (0% and SLAB_MAX_PCT_HARVEST); when both give
//     the same figures they do not depend on the slab and are shown; otherwise the after-set-off figures are the dash
//     "slab rate not set" (taxAfter, saving, used and unused losses). The live default was 30%.
//   - Q-52 (KI-130): the annual exemption is applied only when the amount already used this year is known: the
//     analyst's entry (TaxInputs.exemptionUsed: an amount, or "unused-confirmed"), else the capital-gains statement's
//     person-year `exemption.applied` (a Value since contracts-4) of the as-on financial year for the person
//     whose only review client is this client. Otherwise the result is labelled "exemption not applied" and no exemption
//     enters the tax figures. The live assumed Rs 0 used.
// M7b financial review F-3: the client's holdings not split because they are unreconciled with the IRR file are left out
// of the pools as before, but now counted (`unreconciled`) and the figures marked PARTIAL with them, with a label.
// Delta review D-1: a client with no holding split and some unreconciled has no harvest worked (`notWorked`; its Values
// NOT AVAILABLE with the reason), and the family leaves it out with a count (missing when every client is left out).
// Round 3 M1 (Q-49; CHAT-012's Gate B of M7b): such a client's plain figures, used and unused losses, harvestable loss and
// Sec 198 rate are null, and so are the family's when no client is worked, never 0 (they read 0 before). Round 3 S-1: under the
// slab dash the used and unused totals stand (they do not depend on the order of set-off), in figures and plain alike.
// Round 3 M2 (Q-49; MOD-05): the pools' rates are the I-21 table's, which holds only the rates from 23 Jul 2024
// (classify.ts I21_RATES_FROM). As on an earlier date every rate-dependent figure (tax before, tax after, saving, the
// exemption's tax value, and the amounts the rate order of set-off decides) is NOT AVAILABLE, labelled "the rates before
// 23 Jul 2024 are not in the table"; no rate is invented. Round 3 B-1: the holding periods changed that day too, so the
// holdings of classes whose period may have differed are not split (lots.ts 'periodsNotInTable') and stay out of the
// pools, counted as PARTIAL; the gains, losses and used and unused totals stand only for the holdings still split.
// The exemption limit is the as-on year's threshold of table v1 (data/owner/tax-rules.json §10.2: Rs 1,25,000 from FY
// 2024-25); a year whose exemption is to be confirmed applies none ("exemption not applied").
// Money in rupees, unrounded (the live works in Crore: the same figures x 1e7). Pure.

import type { ClientId, HoldingId } from '../../model/ids.ts';
import type { DayNumber, Provenance, Value } from '../../model/value.ts';
import type { HarvestResult, TaxInputs } from '../../model/tax.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { TAX_RULES_V1, exemptionFor, financialYearOf } from './rules.ts';
import { i21RatesMissing } from './classify.ts';
import type { TaxRuleTable } from './rules.ts';
import type { ClassPool, ClientTaxSummary, HoldingsTaxRollup, UnreconciledKinds } from './holdings-rollup.ts';
import { addUnreconciledKinds, countUnreconciledKinds, unreconciledText } from './holdings-rollup.ts';
import type { PersonYearTaxLocal } from './types.ts';

/**
 * PD-07 (open with the owner): the slab rate (percent) used to rank slab-rate gains when the analyst has entered none.
 * null: no default; the slab pools stay unquantified and the ranking is worked at both ends (see the header). The live
 * default was 30. The one named place: either owner answer is a one-line change.
 */
export const SLAB_DEFAULT_PCT_HARVEST: number | null = null;
/** The highest slab rate before surcharge and cess (the live slabMaxPct): an entry above it is limited to it. */
export const SLAB_MAX_PCT_HARVEST = 30;
/** The label of a result whose exemption is not applied (Q-52). */
export const EXEMPTION_NOT_APPLIED = 'exemption not applied';
export const FAMILY_LABEL = 'sum of separate computations';
/**
 * The labels every harvest carries (Gate B of aa67a45 item 9 added the four after "indicative, not tax advice"): the
 * figures are tax before surcharge and cess, on the terms as on the as-on date, as if every gain were sold in the as-on
 * year, and leave out the year's realised gains and carried-forward losses.
 */
export const HARVEST_BASE_LABELS: readonly string[] = [
  'indicative, not tax advice', 'before surcharge and cess', 'terms as on the as-on date', 'all gains assumed sold in the as-on year',
  'realised gains and carried-forward losses left out', 'resident individual assumed',
  'per client: set-off and the exemption are never pooled across the family',
];
const SLAB_NOT_SET = 'slab rate not set';
const EPS = 1e-9;

// ---------------------------------------------------------------------------------------------------------------
// Types

export type HarvestTerm = 'LT' | 'ST';

/** One gain pool of a client: a class and term, its gross gain, what is left after set-off, and its rate. */
export type HarvestPool = {
  term: HarvestTerm;
  cls: string;
  clientId: ClientId | null;
  gross: number;
  /** Left after set-off; null under the dash "slab rate not set", and when the rates are not in the table (M2). */
  left: number | null;
  /** A fraction; null for the slab rate (no tax figure), and when the rates are not in the table (`rateMissing`, M2). */
  rate: number | null;
  /** The I-21 label of the rate; the `rateMissing` text in its place when the rates are not in the table (M2). */
  label: string;
  s198: boolean;
  noSetOff: boolean;
  /** Round 3 M2: why the pool has no rate as on the as-on date (before 23 Jul 2024), else null. */
  rateMissing: string | null;
};

export type HarvestCandidate = {
  holdingId: HoldingId;
  name: string;
  clientId: ClientId | null;
  cls: string;
  cmv: number;
  ltLoss: number;
  stLoss: number;
};

/** Where the amount of the exemption already used came from (Q-52; the contract's HarvestResult.exemption.source). */
export type ExemptionSource = NonNullable<HarvestResult['exemption']['source']>;

/**
 * The exemption of one client's harvest: the contract's (C4-4): the year's limit (table v1), missing when the year has
 * no threshold amount; the amount already used this year, missing when not known (Q-52); its source; and why the
 * exemption is not applied (null when applied). With the unused exemption applied in the figures.
 */
export type HarvestExemption = HarvestResult['exemption'] & {
  /** The unused exemption applied in the figures (0 when not applied). */
  available: number;
};

/**
 * The live harvest figures, rupees. Figures after set-off are null under the dash "slab rate not set"; the rate-dependent
 * ones (the taxes, the saving, and what the order of set-off decides) are null as on a date before 23 Jul 2024 (M2).
 */
export type HarvestFigures = {
  taxBefore: number | null;
  taxAfter: number | null;
  saving: number | null;
  ltGains: number;
  stGains: number;
  ltLosses: number;
  stLosses: number;
  ltUsed: number | null;
  stUsed: number | null;
  ltUnused: number | null;
  stUnused: number | null;
  unquantifiedPools: number;
  unquantifiedGain: number;
  slabSheltered: number | null;
  s198Gains: number;
  s198Left: number | null;
  exBefore: number | null;
  exAfter: number | null;
  exBeforeTax: number | null;
  exAfterTax: number | null;
  noSetOffGain: number;
  noSetOffLoss: number;
};

/**
 * The figures as a result carries them: null where not known (Q-49): the after-set-off figures under the dash "slab rate
 * not set", and every figure of a client with no harvest worked or of a family with none worked (round 3 M1).
 */
export type HarvestFigureValues = { [K in keyof HarvestFigures]: number | null };

/** The figures the family sum adds field by field (the live TAX_HARVEST_SUM). */
export const HARVEST_SUM_FIELDS: ReadonlyArray<keyof HarvestFigures> = ['taxBefore', 'taxAfter', 'saving', 'ltGains', 'stGains',
  'ltLosses', 'stLosses', 'ltUsed', 'stUsed', 'ltUnused', 'stUnused', 'unquantifiedPools', 'unquantifiedGain', 'slabSheltered',
  's198Gains', 's198Left', 'exBefore', 'exAfter', 'exBeforeTax', 'exAfterTax', 'noSetOffGain', 'noSetOffLoss'];

/**
 * One client's harvest: the contract's HarvestResult (model/tax.ts; contracts-4, C4-4) and the lines it does not carry.
 * Since contracts-4 the contract holds a null `clientId` (the holdings without a client label are one person, PD-44),
 * the nullable `usedLosses` and `unusedLosses` (round 3 M1: null where not known, never 0, all of them for a client with
 * no harvest worked; under the dash "slab rate not set" the used and unused totals stand, S-1), `notWorked` (D-1: when
 * set, the Values are NOT AVAILABLE with this reason, and the plain figures, losses and harvestable loss are null; round
 * 6: likewise when `noneKnown` is set),
 * `afterSetOffDash`, `ratesMissing` (round 3 M2: every rate-dependent figure is then NOT AVAILABLE with it),
 * `harvestableLoss` (DATA_DICTIONARY §6 `tax.harvestableLoss[p]`: the candidates' losses, null when no harvest is worked),
 * `gainUnknown` (split holdings whose gain is unknown, left out of the pools, PARTIAL), `unreconciled` (holdings not
 * split, unreconciled with the IRR file, left out of the pools, PARTIAL; M7b F-3) and `labels`.
 */
export type HarvestLocal = Omit<HarvestResult, 'exemption' | 'candidateDetail'> & {
  clientLabel: string | null;
  /** The as-on financial year (its start year). */
  fy: number;
  slab: { pct: number | null; source: 'analyst' | 'default' | 'not set'; limited: boolean };
  exemption: HarvestExemption;
  /**
   * The Sec 198 rate (the highest rate of the Sec 198 pools; 0 when none); null when no harvest is worked (M1) or the
   * rates are not in the table (M2).
   */
  exRate: number | null;
  /**
   * The figures; all null when no harvest is worked (round 3 M1); the tax before, tax after and saving null too when every
   * gain is at the slab rate (round 4 S-3), as their Values.
   */
  figures: HarvestFigureValues;
  pools: HarvestPool[];
  /** The contract's candidate detail, with the holding's name, client, class and value. */
  candidateDetail: HarvestCandidate[];
  /** Round 3 L2: the unreconciled holdings counted by unreconciled kind (named in the labels). */
  unreconciledKinds: UnreconciledKinds;
  /** The client's split holdings (a holding split at 1 Apr 2023 counted once). */
  split: number;
  /**
   * Round 4 S-3: why the tax figures are NOT AVAILABLE when every gain of the client is at the slab rate (the pools
   * named), else null.
   */
  allSlab: string | null;
  /**
   * Round 5 S-1b: why the tax figures are NOT AVAILABLE when holdings are split but none has a known gain (coverage 0),
   * else null.
   */
  noneKnown: string | null;
  /** CR-0069: the losses of the year already realised and what the gains here take of them; absent without one. */
  realisedLosses?: { lt: number; st: number; usedLt: number; usedSt: number };
};

/** The family: the clients' harvests added field by field, never one set-off pooled across the family. */
export type FamilyHarvest = {
  label: typeof FAMILY_LABEL;
  byClient: HarvestLocal[];
  /**
   * Null when any worked client's figure is null (the dash), and every one when no client's harvest is worked (M1); the
   * tax before, tax after and saving add the worked clients with a gain at a rate (a client whose every gain is at the
   * slab rate adds none) and are null when every worked client's gains are at the slab rate (contracts-4).
   */
  figures: HarvestFigureValues;
  taxBefore: Value<number>;
  taxAfter: Value<number>;
  saving: Value<number>;
  pools: HarvestPool[];
  candidates: HarvestCandidate[];
  /** The highest Sec 198 rate of the worked clients; null when none is worked (M1) or any has no rate (M2). */
  exRate: number | null;
  /** Round 3 M2: the label when a worked client's rates are not in the table (before 23 Jul 2024), else null. */
  ratesMissing: string | null;
  /** Clients whose exemption is not applied (Q-52). */
  exemptionNotApplied: number;
  gainUnknown: number;
  /** Holdings not split, unreconciled with the IRR file, over the clients (PARTIAL; M7b F-3). */
  unreconciled: number;
  /** Round 3 L2: those holdings counted by unreconciled kind, over the clients (named in the labels). */
  unreconciledKinds: UnreconciledKinds;
  /** D-1: clients with no harvest worked, left out of the sum (the family figures are missing when every client is). */
  clientsNotWorked: number;
};

/** The statement roll-up as the harvest reads it (rollup.ts RollupResult or RollupOutput). */
export type StatementYears = {
  years: ReadonlyArray<{ fy: number; persons: ReadonlyArray<Pick<PersonYearTaxLocal, 'clientId' | 'inReview' | 'personKey' | 'exemption'>> }>;
};

/**
 * CR-0069: the losses a client has already realised in a financial year and that its own realised gains have not taken (the
 * capital gains report after its set-off): rupees, long and short term.
 */
export type RealisedLoss = { clientId: ClientId; fy: number; lt: number; st: number };

export type HarvestContext = {
  /** The review's as-on date (the tax reference date); its financial year is the harvest's year. */
  asOn: DayNumber;
  /** The analyst's entries: the slab rate per client and year (personYear), the exemption already used (Q-52). */
  inputs?: Partial<Pick<TaxInputs, 'personYear' | 'exemptionUsed'>>;
  /** The capital-gains statement's person-year roll-up (rollup.ts), when a statement is loaded. */
  statement?: StatementYears | null;
  /** CR-0069: the losses of the year already realised, one entry a client and year. They stand whatever is sold now. */
  realisedLosses?: readonly RealisedLoss[];
  /** PD-07: overrides SLAB_DEFAULT_PCT_HARVEST (null: no default). */
  slabDefaultPct?: number | null;
  /** The rule table for the exemption limit (default table v1). */
  table?: TaxRuleTable;
};

// ---------------------------------------------------------------------------------------------------------------
// Inputs: the slab rate (PD-07) and the exemption already used (Q-52)

/**
 * The analyst's slab rate for a client and year: a client-id entry of TaxInputs.personYear (`personSource` null). An
 * entry keyed by a statement's person ("person:n", bound to a statement file; contracts-4 C4-2) is never a client's.
 */
function slabFor(clientId: ClientId | null, fy: number, ctx: HarvestContext): HarvestLocal['slab'] {
  const e = (ctx.inputs?.personYear ?? []).find((x) => x.personSource === null && x.clientId === clientId && x.fy === fy
    && x.slabPct !== null && Number.isFinite(x.slabPct));
  const def = ctx.slabDefaultPct === undefined ? SLAB_DEFAULT_PCT_HARVEST : ctx.slabDefaultPct;
  const raw = e ? e.slabPct! : def;
  if (raw === null) return { pct: null, source: 'not set', limited: false };
  const pct = Math.min(SLAB_MAX_PCT_HARVEST, Math.max(0, raw));
  return { pct, source: e ? 'analyst' : 'default', limited: pct !== raw };
}

/**
 * Q-52: the exemption already used by a client in a financial year. The analyst's entry first; else the statement's
 * person-year whose only review client is this client (rollup.ts PersonYearTaxLocal.clientId is that client, else
 * null), when exactly one such person-year exists and its `exemption.applied` is present and complete (round 6: a
 * PARTIAL one, with a lot not computed, is not known).
 */
export function exemptionUsedFor(clientId: ClientId | null, fy: number, ctx: HarvestContext): { used: number | null; source: ExemptionSource | null; reason: string | null } {
  if (clientId === null) return { used: null, source: null, reason: 'holdings without a client label: no person to read the exemption already used for' };
  const e = (ctx.inputs?.exemptionUsed ?? []).find((x) => x.clientId === clientId && x.fy === fy);
  if (e) {
    if (e.amount === 'unused-confirmed') return { used: 0, source: 'analyst-confirmed-unused', reason: null };
    if (Number.isFinite(e.amount) && e.amount >= 0) return { used: e.amount, source: 'analyst', reason: null };
  }
  const year = ctx.statement?.years.find((y) => y.fy === fy);
  if (!ctx.statement) return { used: null, source: null, reason: 'no capital-gains statement and no analyst entry for the exemption already used this year' };
  if (!year) return { used: null, source: null, reason: 'the capital-gains statement has no lots in this financial year and there is no analyst entry' };
  const hits = year.persons.filter((p) => p.inReview && p.clientId === clientId);
  if (hits.length === 0) return { used: null, source: null, reason: 'the capital-gains statement has no person for this client alone in this financial year and there is no analyst entry' };
  if (hits.length > 1) return { used: null, source: null, reason: 'the capital-gains statement gives more than one person for this client in this financial year' };
  const v = hits[0]!.exemption.applied;
  if (v.kind !== 'value') return { used: null, source: null, reason: `the statement's exemption used is not available: ${v.reason}` };
  // Round 6 (F-1 of the round 5 review): a PARTIAL figure (a lot of the person-year not computed) is a lower bound, not
  // the amount used, so it is not known (Q-52): never read as complete.
  if (v.coverage !== undefined) {
    return { used: null, source: null, reason: "the statement's exemption used is PARTIAL (a lot of the person-year is not computed), so the exemption already used is not known" };
  }
  return { used: v.v, source: 'statement', reason: null };
}

type Losses = { lt: number; st: number };
const NO_LOSS: Losses = { lt: 0, st: 0 };

/** CR-0069: a client's losses of the year already realised; NO_LOSS without an entry, for another year, and for the holdings
 * without a client label (no person to read them for). Never another client's. */
function realisedOf(clientId: ClientId | null, fy: number, ctx: HarvestContext): Losses {
  const own = clientId === null ? undefined : (ctx.realisedLosses ?? []).find((x) => x.clientId === clientId && x.fy === fy);
  const some = (v: number): number => (Number.isFinite(v) && v > EPS ? v : 0);
  return own && some(own.lt) + some(own.st) > 0 ? { lt: some(own.lt), st: some(own.st) } : NO_LOSS;
}

// ---------------------------------------------------------------------------------------------------------------
// The set-off (the live taxBuildHarvest body)

type Slot = { b: HarvestTerm; rank: number; slab: boolean; s198: boolean; key: string; pools: CorePool[]; amt: number };
type CorePool = { b: HarvestTerm; cls: string; gross: number; left: number; rate: number | null; label: string; s198: boolean; noSetOff: boolean };
type Core = {
  pools: CorePool[]; G: number; R: number; er: number; band: number; ltLoss: number; stLoss: number; usedLt: number; usedSt: number;
  nsoGain: number; nsoLoss: number;
};
/** The set-off of the holdings' losses and of `realised`, those of the year already realised: long-term losses first, on
 * long-term gains alone, then short-term ones on any, the highest rate first. `alone`: of `realised` without the holdings' own.
 * `usedLt` and `usedSt` count both. */
function core(byClass: readonly ClassPool[], slab: number, exAvail: number, realised: Losses = NO_LOSS, alone = false): Core {
  const pools: CorePool[] = [];
  let ltLoss = 0; let stLoss = 0; let nsoGain = 0; let nsoLoss = 0;
  for (const g of byClass) {
    const lt = g.rule?.lt; const st = g.rule?.st;
    const lr = lt && lt.rate !== null ? lt.rate : null;
    const sr = st && st.rate !== null ? st.rate : null;
    const nso = !!g.rule?.noSetOff;
    if (g.ltPos > EPS) pools.push({ b: 'LT', cls: g.cls, gross: g.ltPos, left: g.ltPos, rate: lr, label: lt?.label ?? '', s198: !!g.rule?.sec198, noSetOff: nso });
    if (g.stPos > EPS) pools.push({ b: 'ST', cls: g.cls, gross: g.stPos, left: g.stPos, rate: sr, label: st?.label ?? '', s198: false, noSetOff: nso });
    if (nso) { nsoGain += g.ltPos + g.stPos; nsoLoss += g.ltNeg + g.stNeg; continue; }
    ltLoss += g.ltNeg; stLoss += g.stNeg;
  }
  const byCls = (a: CorePool, b: CorePool): number => (a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : 0);
  const s198 = pools.filter((p) => p.b === 'LT' && p.s198).sort(byCls);
  const G = s198.reduce((s, p) => s + p.gross, 0);
  const er = s198.reduce((m, p) => Math.max(m, p.rate ?? 0), 0);
  const band = Math.min(G, exAvail);
  const slots: Slot[] = [];
  for (const p of pools) {
    if (!(p.b === 'LT' && p.s198) && !p.noSetOff) slots.push({ b: p.b, rank: p.rate ?? slab, slab: p.rate === null, s198: false, key: p.cls, pools: [p], amt: p.gross });
  }
  if (s198.length) {
    slots.push({ b: 'LT', rank: er, slab: false, s198: true, key: '', pools: s198, amt: G - band });
    slots.push({ b: 'LT', rank: 0, slab: false, s198: true, key: '', pools: s198, amt: band });
  }
  const order = (a: Slot, b: Slot): number => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    if (a.slab !== b.slab) return a.slab ? -1 : 1;
    if (a.s198 !== b.s198) return a.s198 ? 1 : -1;
    if (a.b !== b.b) return a.b === 'ST' ? -1 : 1;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  };
  const spend = (amount: number, eligible: Slot[]): number => {
    let rest = amount;
    for (const sl of eligible.sort(order)) {
      if (rest <= 1e-12 * 1e7 || sl.amt <= 1e-12 * 1e7) continue;
      const take = Math.min(sl.amt, rest);
      let r = take;
      sl.amt -= take; rest -= take;
      for (const p of sl.pools) { if (r <= 0) break; const q = Math.min(p.left, r); p.left -= q; r -= q; }
    }
    return amount - rest;
  };
  const usedLt = spend((alone ? 0 : ltLoss) + realised.lt, slots.filter((s) => s.b === 'LT'));
  const usedSt = spend((alone ? 0 : stLoss) + realised.st, slots);
  const R = s198.reduce((s, p) => s + p.left, 0);
  return { pools, G, R, er, band, ltLoss, stLoss, usedLt, usedSt, nsoGain, nsoLoss };
}

const taxOf = (pools: readonly CorePool[], key: 'gross' | 'left'): number => pools.reduce((s, p) => s + (p.rate !== null ? p[key] * p.rate : 0), 0);

/** Two set-offs agree (the slab rate does not change them). */
function sameOutcome(a: Core, b: Core): boolean {
  const tol = 1e-6;
  if (Math.abs(a.usedLt - b.usedLt) > tol || Math.abs(a.usedSt - b.usedSt) > tol) return false;
  return a.pools.every((p, i) => Math.abs(p.left - b.pools[i]!.left) <= tol);
}

// ---------------------------------------------------------------------------------------------------------------
// One client

/** One client's harvest, from that client's own classes and records (never pooled with another client). */
export function buildHarvest(client: ClientTaxSummary, ctx: HarvestContext, prov?: Provenance): HarvestLocal {
  const fy = financialYearOf(ctx.asOn);
  const slab = slabFor(client.clientId, fy, ctx);
  const table = ctx.table ?? TAX_RULES_V1;
  const ex = exemptionFor(table, fy);
  const limit = ex.status === 'ok' && ex.year.kind === 'threshold' && ex.year.amount !== null ? ex.year.amount : null;
  const known = exemptionUsedFor(client.clientId, fy, ctx);
  let reason = known.reason;
  if (limit === null) reason = ex.status === 'to-be-confirmed' ? 'the annual exemption of the year is to be confirmed' : 'the year has no annual exemption amount in the rule table';
  const used = known.used === null || limit === null ? null : Math.min(limit, Math.max(0, known.used));
  const applied = reason === null && used !== null && limit !== null;
  const exAvail = applied ? Math.max(0, limit! - used!) : 0;

  // PD-07: with no slab rate the set-off is worked at both ends; the figures stand only when both agree.
  const realised = realisedOf(client.clientId, fy, ctx);
  const work = (alone: boolean): { c: Core; dash: string | null } => {
    if (slab.pct !== null) return { c: core(client.byClass, slab.pct / 100, exAvail, realised, alone), dash: null };
    const lo = core(client.byClass, 0, exAvail, realised, alone);
    const hi = core(client.byClass, SLAB_MAX_PCT_HARVEST / 100, exAvail, realised, alone);
    return { c: lo, dash: lo.pools.some((p) => p.rate === null) && !sameOutcome(lo, hi) ? SLAB_NOT_SET : null };
  };
  const { c, dash } = work(false);
  // CR-0069: the losses already realised stand whatever is sold now, so the tax BEFORE harvesting is on the gains they leave. A
  // set-off of its own: spent first and alone they could take a long-term gain that only a holding's long-term loss can meet.
  const stand = realised === NO_LOSS ? null : work(true);
  const exB = Math.min(stand ? stand.c.R : c.G, exAvail); const exA = Math.min(c.R, exAvail);
  const before = (stand ? taxOf(stand.c.pools, 'left') : taxOf(c.pools, 'gross')) - exB * c.er;
  // of the losses used, those already realised are counted first in each term; the rest are the holdings'
  const fromLt = Math.min(realised.lt, c.usedLt), fromSt = Math.min(realised.st, c.usedSt);
  const after = taxOf(c.pools, 'left') - exA * c.er;
  const slabP = c.pools.filter((p) => p.rate === null);
  const d = <T>(x: T): T | null => (dash === null ? x : null);
  const b = <T>(x: T): T | null => ((stand?.dash ?? null) === null ? x : null);
  // Round 3 M2 (Q-49; MOD-05): the I-21 rates are those from 23 Jul 2024 only. As on an earlier date every figure that
  // needs a rate is null, with the label: the taxes and the saving, and the amounts the order of set-off decides (the
  // order ranks the pools by rate): what is left of the Sec 198 gains, the exemption used after, and the slab-sheltered
  // amount. The gains, the losses and the used and unused totals do not depend on the rates and stand.
  const ratesMissing = i21RatesMissing(ctx.asOn) ?? client.byClass.find((g) => g.ratesMissing)?.ratesMissing ?? null;
  const r = <T>(x: T): T | null => (ratesMissing === null ? x : null);
  const figures: HarvestFigures = {
    taxBefore: r(b(before)), taxAfter: r(d(after)), saving: r(b(d(before - after))),
    ltGains: c.pools.filter((p) => p.b === 'LT').reduce((s, p) => s + p.gross, 0),
    stGains: c.pools.filter((p) => p.b === 'ST').reduce((s, p) => s + p.gross, 0),
    // Round 3 S-1 (the financial review of 7c4d545): the used and unused totals do not depend on the order of set-off
    // (long-term losses meet long-term pools only, short-term losses any pool: used = the smaller of the loss and the
    // pools it may meet), so they stand under the slab dash too; only the amounts the order decides are the dash.
    ltLosses: c.ltLoss, stLosses: c.stLoss, ltUsed: c.usedLt - fromLt, stUsed: c.usedSt - fromSt,
    ltUnused: c.ltLoss - (c.usedLt - fromLt), stUnused: c.stLoss - (c.usedSt - fromSt),
    unquantifiedPools: slabP.length, unquantifiedGain: slabP.reduce((s, p) => s + p.gross, 0),
    slabSheltered: r(d(slabP.reduce((s, p) => s + (p.gross - p.left), 0))),
    s198Gains: c.G, s198Left: r(d(c.R)), exBefore: b(exB), exAfter: r(d(exA)), exBeforeTax: r(b(exB * c.er)), exAfterTax: r(d(exA * c.er)),
    noSetOffGain: c.nsoGain, noSetOffLoss: c.nsoLoss,
  };
  const facts = new Map(client.positions.map((r) => [r.holdingId, r.instrumentName]));
  const candidateDetail: HarvestCandidate[] = client.positions
    .filter((r) => r.notSplit === null && !(r.taxRule !== null && client.byClass.find((g) => g.cls === r.taxRule)?.rule?.noSetOff)
      && ((r.lt.gain !== null && r.lt.gain < 0) || (r.st.gain !== null && r.st.gain < 0)))
    .map((r) => ({
      holdingId: r.holdingId, name: facts.get(r.holdingId) ?? '', clientId: r.clientId, cls: r.taxRule ?? '', cmv: r.cmv,
      ltLoss: r.lt.gain !== null && r.lt.gain < 0 ? -r.lt.gain : 0, stLoss: r.st.gain !== null && r.st.gain < 0 ? -r.st.gain : 0,
    }))
    .sort((a, b) => (b.ltLoss + b.stLoss) - (a.ltLoss + a.stLoss));
  const gainUnknown = client.byClass.reduce((s, g) => s + g.gainUnknown, 0);
  // M7b financial review F-3: the client's holdings not split because the IRR file does not reconcile them are left out
  // of the pools too, so the figures are PARTIAL with them (never read as complete).
  const unreconciled = client.unreconciled.length;
  // Round 3 L2 (CHAT-012): the labels name each unreconciled kind by count.
  const kinds = countUnreconciledKinds(client.unreconciled);
  const unrecText = unreconciledText(kinds);
  const p: Provenance = prov ?? { sources: [], method: 'tax-loss harvest per client' };
  const leftOut = [gainUnknown > 0 ? `${gainUnknown} holding${gainUnknown === 1 ? '' : 's'} with an unknown gain` : null,
    unreconciled > 0 ? `${unreconciled} holding${unreconciled === 1 ? '' : 's'} not split (${unrecText})` : null].filter((x): x is string => x !== null);
  // Round 4 S-1 (Q-49; the financial review of 7c6c4e9): a slab-rate pool has no tax figure (PD-07: no slab arithmetic
  // here), so whenever one exists, slab rate entered or not, the tax before, tax after and saving leave its gain out:
  // they are PARTIAL, their coverage the share of the pools' gains at a rate, and a label names the pools.
  const slabText = slabPoolsText(slabP.length);
  const slabShare = slabP.length ? ratedShare(c.pools) : null;
  const partial = [leftOut.length ? `${leftOut.join(' and ')} left out of the pools` : null, slabText].filter((x): x is string => x !== null);
  const note = partial.length ? `; ${STATUS.PARTIAL}: ${partial.join('; ')}` : '';
  const coverages = [leftOut.length ? coverageOf(client, gainUnknown, unreconciled) : null, slabShare].filter((x): x is number => x !== null);
  // Round 4 S-3 (Q-49; the delta review of 0b95ff3; as M1 and D-1): when every gain is in slab-rate pools, the tax figures
  // cover none of them, so they are NOT AVAILABLE with the pools named, never Rs 0 at coverage 0.
  const allSlab = slabShare === 0 ? `${slabText}: ${slabNames(slabP)}; every gain is at the slab rate, which has no tax figure` : null;
  // M7b delta review D-1: a client with no holding split and some unreconciled with the IRR file has no harvest worked:
  // its figures are NOT AVAILABLE with the reason (as the unrealised figure), never Rs 0 at coverage 0.
  const split = splitHoldingsOf(client);
  const notWorked = split === 0 && unreconciled > 0
    ? `no holding of this client is split into long and short term (${unreconciled} holding${unreconciled === 1 ? '' : 's'} not split, ${unrecText}), so no harvest is worked`
    : null;
  // Round 3 M1 (Q-49): with no harvest worked, every plain figure is null (not known), never 0. contracts-4 (the note
  // carried from round 4's delta review of f6aec11): with every gain at the slab rate, the plain tax before, tax after and
  // saving follow their NOT AVAILABLE Values (null, never 0).
  const slabOnly = notWorked === null && ratesMissing === null ? allSlab : null;
  // Round 5 S-1b (Q-49; CHAT-012's Gate B of contracts-4): holdings are split but none has a known gain (each an unknown
  // gain, any unreconciled beside), so the tax figures cover nothing (coverage 0): NOT AVAILABLE with the reason, and the
  // plain tax before, tax after and saving null with them, never Rs 0 at coverage 0. (D-1's notWorked is no holding split.)
  // Round 7a S-1 (the round 6 review): whatever `ratesMissing` is (an as-on date before 23 Jul 2024 too), so the client's
  // plain figures are null as the family's are; the Values keep their reason order (ratesMissing before noneKnown, `val`).
  const noneKnown = notWorked === null && allSlab === null && leftOut.length > 0
    && coverageOf(client, gainUnknown, unreconciled) <= 0
    ? `${leftOut.join(' and ')} left out of the pools, and no split holding has a known gain` : null;
  // Round 6 (F-4 of the round 5 review): with no split holding of known gain the pools hold nothing known, so every plain
  // figure (the gains, the losses used and unused, the trio) is null, as with no harvest worked; never a sum of nothing (0).
  const shown: HarvestFigureValues = notWorked !== null || noneKnown !== null ? nullFigures()
    : slabOnly !== null ? { ...figures, taxBefore: null, taxAfter: null, saving: null } : figures;
  const val = (x: number | null, what: string): Value<number> => (notWorked !== null ? missing(STATUS.NOT_AVAILABLE, notWorked, p)
    : ratesMissing !== null ? missing(STATUS.NOT_AVAILABLE, `${ratesMissing}: the ${what} needs the tax rates as on the as-on date`, p)
    : allSlab !== null ? missing(STATUS.NOT_AVAILABLE, `${allSlab}: the ${what} is not available`, p)
    : noneKnown !== null ? missing(STATUS.NOT_AVAILABLE, `${noneKnown}: the ${what} is not available`, p)
    : x === null
    ? missing(STATUS.NOT_AVAILABLE, `${SLAB_NOT_SET}: the ${what} depends on the order of set-off against slab-rate gains`, p)
    // Round 4 S-1: with both gaps the smaller coverage (the conservative mark).
    : present(x, 'inr', { ...p, method: `${p.method}; ${what}${note}` }, coverages.length ? { coverage: Math.min(...coverages) } : undefined));
  const labels = [...HARVEST_BASE_LABELS];
  if (!applied) labels.push(EXEMPTION_NOT_APPLIED);
  else if (known.source === 'statement') labels.push('exemption already used read from the capital-gains statement; gains outside the statement are not included');
  if (slab.source === 'not set' && slabP.length > 0) labels.push(`${SLAB_NOT_SET}: slab-rate gains have no tax figure`);
  if (slab.source === 'default') labels.push('slab rate: the default');
  if (slab.limited) labels.push(`the slab entry is limited to ${SLAB_MAX_PCT_HARVEST}%`);
  if (dash !== null) labels.push(`${SLAB_NOT_SET}: the figures after set-off depend on the slab rate`);
  if (ratesMissing !== null) {
    labels.push(noneKnown !== null ? `${ratesMissing}: the tax before, the tax after and the saving are not available`
      : `${ratesMissing}: the tax before, the tax after and the saving are not available; the gains and losses shown are those of the holdings still split, whose holding periods did not change that day`);
  }
  if (c.nsoGain + c.nsoLoss > EPS) labels.push('crypto kept out of set-off');
  // Round 5 S-1b: with no split holding of known gain the figures are NOT AVAILABLE, and the labels say so.
  const leftMark = noneKnown !== null ? STATUS.NOT_AVAILABLE : STATUS.PARTIAL;
  if (gainUnknown > 0) labels.push(`${gainUnknown} holding${gainUnknown === 1 ? '' : 's'} with an unknown gain left out (${leftMark})`);
  if (notWorked !== null) labels.push(notWorked);
  else if (unreconciled > 0) labels.push(`${unreconciled} holding${unreconciled === 1 ? '' : 's'} not split (${unrecText}) left out (${leftMark})`);
  if (noneKnown !== null) labels.push(`${noneKnown}: the tax before, the tax after and the saving are not available`);
  // Round 4 S-1: the label names the slab-rate pools left out of the tax figures, whenever those figures are shown.
  if (slabText !== null && notWorked === null && ratesMissing === null) {
    // Round 4 S-3: with every gain at the slab rate the tax figures are NOT AVAILABLE, and the label says so.
    labels.push(`${slabText}: ${slabNames(slabP)} (${allSlab !== null ? STATUS.NOT_AVAILABLE : STATUS.PARTIAL})`);
  }
  const pools: HarvestPool[] = c.pools.map((x) => ({
    // M2: as on a date before 23 Jul 2024 the class's rate (and its label, which states the rate) is not in the table,
    // and what is left after set-off depends on the order the rates set.
    term: x.b, cls: x.cls, clientId: client.clientId, gross: x.gross, left: dash === null && ratesMissing === null ? x.left : null,
    rate: ratesMissing === null ? x.rate : null, label: ratesMissing ?? x.label,
    s198: x.s198, noSetOff: x.noSetOff, rateMissing: ratesMissing,
  }));
  return {
    clientId: client.clientId, clientLabel: client.clientLabel, fy, slabPct: slab.pct, slab,
    exemptionApplied: applied ? 'applied' : EXEMPTION_NOT_APPLIED,
    // C4-4: the limit and the amount already used as Values, missing with the reason where not known.
    exemption: {
      limit: limit !== null ? present(limit, 'inr', { ...p, method: `the annual exemption of the year (table v1, design section 10.2)` })
        : missing(STATUS.NOT_AVAILABLE, reason ?? 'the year has no annual exemption amount in the rule table', p),
      used: used !== null ? present(used, 'inr', { ...p, method: `the exemption already used this year (${known.source ?? 'none'})` })
        : usedMissing(limit, ex, known.reason, p),
      source: known.source, reason: applied ? null : reason, available: exAvail,
    },
    allSlab: slabOnly, noneKnown,
    exRate: notWorked !== null || ratesMissing !== null ? null : c.er, afterSetOffDash: dash, ratesMissing, figures: shown,
    taxBefore: val(figures.taxBefore, 'tax before harvesting'),
    taxAfter: val(figures.taxAfter, 'tax after harvesting'),
    saving: val(figures.saving, 'saving'),
    candidates: [...new Set(candidateDetail.map((x) => x.holdingId))],
    // Round 3 M1: the plain losses carry the figures' nulls (no harvest worked), never 0.
    usedLosses: { st: shown.stUsed, lt: shown.ltUsed },
    unusedLosses: { st: shown.stUnused, lt: shown.ltUnused },
    unquantifiedPools: slabP.map(poolName),
    pools, candidateDetail, gainUnknown, unreconciled, unreconciledKinds: kinds, split, notWorked,
    ...(stand ? { realisedLosses: { ...realised, usedLt: fromLt, usedSt: fromSt } } : {}),
    // Round 6 (F-4): null with no split holding of known gain too (no loss is known), never 0.
    harvestableLoss: notWorked !== null || noneKnown !== null ? null : candidateDetail.reduce((s, x) => s + x.ltLoss + x.stLoss, 0),
    labels,
  };
}

/**
 * The coverage of a PARTIAL harvest figure: the client's split holdings whose gain is known, over the split holdings and
 * the holdings not split because unreconciled with the IRR file (F-3; `unreconciled` 0 gives the round 2 share).
 */
function coverageOf(client: ClientTaxSummary, unknown: number, unreconciled = 0): number {
  const split = splitHoldingsOf(client);
  const base = split + unreconciled;
  return base > 0 ? Math.max(0, Math.min(1, (split - unknown) / base)) : 0;
}

/**
 * Round 5 L-1 (CHAT-012's Gate B of contracts-4): why the exemption already used is missing, in its own words. With a
 * limit, the reason it is not known (Q-52); in a year with no exemption amount, never the limit's reason: NOT
 * APPLICABLE in a year whose whole long-term gain is exempt (no threshold), NOT AVAILABLE while the year's exemption is
 * to be confirmed or the year is outside the rule table.
 */
function usedMissing(limit: number | null, ex: ReturnType<typeof exemptionFor>, knownReason: string | null, p: Provenance): Value<number> {
  if (limit !== null) return missing(STATUS.NOT_AVAILABLE, knownReason ?? 'the exemption already used this year is not known', p);
  if (ex.status === 'ok' && ex.year.kind === 'full') {
    return missing(STATUS.NOT_APPLICABLE, `no exemption is used in this year: the whole long-term gain is exempt under ${ex.year.section}, with no threshold`, p);
  }
  const why = ex.status === 'to-be-confirmed' ? 'the annual exemption of the year is to be confirmed'
    : ex.status === 'outside-table' ? 'the year is outside the rule table' : 'the year has no annual exemption amount in the rule table';
  return missing(STATUS.NOT_AVAILABLE, `the exemption already used is not applied: ${why}`, p);
}

/** Round 4 S-1: "slab-rate gains of N pools not in the tax figures", or null with no slab-rate pool. */
function slabPoolsText(n: number): string | null {
  return n > 0 ? `slab-rate gains of ${n} pool${n === 1 ? '' : 's'} not in the tax figures` : null;
}

/** A pool by class and term ("Commodity ETF, short term"). */
function poolName(x: { cls: string; b: HarvestTerm }): string {
  return `${x.cls}, ${x.b === 'LT' ? 'long term' : 'short term'}`;
}

/** Round 4 S-1, S-3: the slab-rate pools by name, joined. */
function slabNames(pools: ReadonlyArray<{ cls: string; b: HarvestTerm }>): string {
  return pools.map(poolName).join('; ');
}

/** Round 4 S-1: the share of the pools' gains (gross) in pools with a rate, 0 to 1; 1 when the pools hold no gain. */
function ratedShare(pools: ReadonlyArray<{ gross: number; rate: number | null }>): number {
  const all = pools.reduce((s, p) => s + p.gross, 0);
  const rated = pools.filter((p) => p.rate !== null).reduce((s, p) => s + p.gross, 0);
  return all > 0 ? Math.max(0, Math.min(1, rated / all)) : 1;
}

/** Every figure null (round 3 M1: no harvest worked, so nothing is known; never 0). */
function nullFigures(): HarvestFigureValues {
  const f = {} as HarvestFigureValues;
  for (const k of HARVEST_SUM_FIELDS) f[k] = null;
  return f;
}

/** The client's split holdings (a holding split at 1 Apr 2023 counted once; not-split records left out). */
function splitHoldingsOf(client: ClientTaxSummary): number {
  return client.positions.filter((r) => r.notSplit === null && r.splitPart !== 'pre-2023').length;
}

// ---------------------------------------------------------------------------------------------------------------
// The family

/** The family harvest: the clients' harvests added field by field (the live taxSumHarvests), labelled as such. */
export function sumHarvests(list: readonly HarvestLocal[], prov?: Provenance): FamilyHarvest {
  // D-1: a client with no harvest worked (no holding split) is left out of the sum and counted.
  const worked = list.filter((h) => h.notWorked === null);
  const notWorked = list.length - worked.length;
  const none = list.length > 0 && worked.length === 0;
  // Round 3 M1 (Q-49): when no client's harvest is worked, every family figure is null, never a sum of nothing (0).
  // contracts-4 (the note carried from round 4): a client whose every gain is at the slab rate has its plain tax before,
  // tax after and saving null (as its Values); its gains at a rate are none, so it adds 0 to the family's, as before; the
  // family's are null when every worked client's gains are at the slab rate (as the family's Values, below).
  const slabTrio = new Set<keyof HarvestFigures>(['taxBefore', 'taxAfter', 'saving']);
  const figures = {} as HarvestFigureValues;
  for (const k of HARVEST_SUM_FIELDS) {
    // Round 5 S-1b: a client with no split holding of known gain adds no tax figure either (its trio is null, as its Values).
    // Round 6 (F-4): nor any other figure (every plain figure of its is null); the family's figures are then PARTIAL by
    // the family coverage, and null when no worked client has a known gain (familyNoneKnown, below).
    const known = worked.filter((h) => h.noneKnown === null);
    const adds = slabTrio.has(k) ? known.filter((h) => h.allSlab === null) : known;
    figures[k] = none || adds.some((h) => h.figures[k] === null) ? null : adds.reduce((s, h) => s + (h.figures[k] ?? 0), 0);
  }
  const p: Provenance = prov ?? { sources: [], method: 'tax-loss harvest per client' };
  const fp: Provenance = { ...p, method: `${p.method}; family: ${FAMILY_LABEL}` };
  const dashed = worked.filter((h) => h.afterSetOffDash !== null).length;
  const gainUnknown = list.reduce((s, h) => s + h.gainUnknown, 0);
  const unreconciled = list.reduce((s, h) => s + h.unreconciled, 0);
  const kinds = list.reduce<UnreconciledKinds>((k, h) => addUnreconciledKinds(k, h.unreconciledKinds), {});
  const unrecText = unreconciledText(kinds);
  // F-3, D-1: holdings not split (unreconciled with the IRR file) make the family figure PARTIAL; its coverage is the
  // share of the family's holdings in the pools: split holdings with a known gain over split and unreconciled holdings.
  const familyNote = [notWorked > 0 ? `${notWorked} client${notWorked === 1 ? '' : 's'} with no holding split (no harvest worked)` : null,
    gainUnknown > 0 ? `${gainUnknown} holding${gainUnknown === 1 ? '' : 's'} with an unknown gain` : null,
    unreconciled > 0 ? `${unreconciled} holding${unreconciled === 1 ? '' : 's'} not split (${unrecText})` : null].filter((x): x is string => x !== null);
  const known = list.reduce((s, h) => s + Math.max(0, h.split - h.gainUnknown), 0);
  const base = list.reduce((s, h) => s + h.split + h.unreconciled, 0);
  const familyCoverage = base > 0 ? Math.min(1, known / base) : 0;
  // Round 4 S-1: the worked clients' slab-rate pools are left out of the family's tax figures too; their coverage is the
  // share of the worked clients' pool gains at a rate, and with the other gaps the smaller of the two.
  const slabPools = worked.reduce((s, h) => s + (h.figures.unquantifiedPools ?? 0), 0);
  const allGains = worked.reduce((s, h) => s + (h.figures.ltGains ?? 0) + (h.figures.stGains ?? 0), 0);
  const slabGains = worked.reduce((s, h) => s + (h.figures.unquantifiedGain ?? 0), 0);
  const familySlab = slabPoolsText(slabPools);
  const familySlabShare = familySlab === null ? null : allGains > 0 ? Math.max(0, Math.min(1, (allGains - slabGains) / allGains)) : 1;
  // contracts-4 (carried note): every gain of the worked clients at the slab rate: the plain tax figures follow the NOT
  // AVAILABLE Values below (null, never 0).
  if (familySlabShare === 0) for (const k of slabTrio) figures[k] = null;
  // Round 5 S-1b: no split holding of the family has a known gain (coverage 0): the family's tax figures are NOT
  // AVAILABLE, and the plain ones null, never Rs 0 at coverage 0.
  const familyNoneKnown = !none && familySlabShare !== 0 && familyNote.length > 0 && familyCoverage <= 0
    ? `${familyNote.join(' and ')} left out, and no split holding of the family has a known gain` : null;
  // Round 6 (F-4): every family figure, not the trio alone (the gains and losses of nothing known are not 0).
  if (familyNoneKnown !== null) for (const k of HARVEST_SUM_FIELDS) figures[k] = null;
  const familyPartial = [familyNote.length ? `${familyNote.join(' and ')} left out` : null, familySlab].filter((x): x is string => x !== null);
  const familyCov = Math.min(...[familyNote.length ? familyCoverage : null, familySlabShare].filter((x): x is number => x !== null));
  // Round 3 M2: a worked client whose rates are not in the table (as on a date before 23 Jul 2024) makes the family's
  // rate-dependent figures NOT AVAILABLE with its label.
  const ratesMissing = worked.find((h) => h.ratesMissing !== null)?.ratesMissing ?? null;
  const v = (x: number | null, what: string): Value<number> => (none
    ? missing(STATUS.NOT_AVAILABLE, `no holding of any client is split into long and short term (${unreconciled} holding${unreconciled === 1 ? '' : 's'} not split, ${unrecText}): the family ${what} is not available`, fp)
    : x === null && ratesMissing !== null
      ? missing(STATUS.NOT_AVAILABLE, `${ratesMissing}: the family ${what} is not available`, fp)
    // Round 4 S-3: every gain of the worked clients at the slab rate: not available, never Rs 0 at coverage 0.
    : familySlabShare === 0
      ? missing(STATUS.NOT_AVAILABLE, `${familySlab}: every gain of the worked clients is at the slab rate, which has no tax figure: the family ${what} is not available`, fp)
    : familyNoneKnown !== null
      ? missing(STATUS.NOT_AVAILABLE, `${familyNoneKnown}: the family ${what} is not available`, fp)
    : x === null
      ? missing(STATUS.NOT_AVAILABLE, `${SLAB_NOT_SET} for ${dashed} client${dashed === 1 ? '' : 's'}: the family ${what} is not available`, fp)
      : familyPartial.length === 0 ? present(x, 'inr', fp)
        // Round 3 L1 (CHAT-012): the coverage mark whatever is left out, an unknown gain alone included (as the client's);
        // round 4 S-1: slab-rate pools too.
        : present(x, 'inr', { ...fp, method: `${fp.method}; ${STATUS.PARTIAL}: ${familyPartial.join('; ')}` },
          { coverage: familyCov }));
  return {
    label: FAMILY_LABEL, byClient: [...list], figures,
    taxBefore: v(figures.taxBefore, 'tax before harvesting'), taxAfter: v(figures.taxAfter, 'tax after harvesting'), saving: v(figures.saving, 'saving'),
    pools: worked.flatMap((h) => h.pools),
    candidates: worked.flatMap((h) => h.candidateDetail).sort((a, b) => (b.ltLoss + b.stLoss) - (a.ltLoss + a.stLoss)),
    exRate: none || worked.some((h) => h.exRate === null) ? null : worked.reduce((m, h) => Math.max(m, h.exRate ?? 0), 0),
    ratesMissing,
    exemptionNotApplied: worked.filter((h) => h.exemptionApplied === EXEMPTION_NOT_APPLIED).length,
    gainUnknown, unreconciled, unreconciledKinds: kinds, clientsNotWorked: notWorked,
  };
}

/** Every client's harvest and the family sum (the live taxApplyAssumptions), on the holdings roll-ups. */
export function buildHarvests(rollup: Pick<HoldingsTaxRollup, 'clients' | 'prov'>, ctx: HarvestContext): { clients: HarvestLocal[]; family: FamilyHarvest } {
  const prov: Provenance = { ...rollup.prov, method: 'tax-loss harvest per client' };
  const clients = rollup.clients.map((c) => buildHarvest(c, ctx, prov));
  return { clients, family: sumHarvests(clients, prov) };
}
