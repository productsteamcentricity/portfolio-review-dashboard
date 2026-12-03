// The person-year roll-up of statement lots (NB-M7a S3, parity rows E-155, E-153 roll-up half, E-141; design
// docs/new-build/capital-gains-upload.md §9.3 steps 2 to 8, §10.2 exemptions with TR-9 and TR-2, §10.6 set-off with
// TR-10 and TR-15, §10.7 cess and surcharge with TR-12, §11, §13.4 KA-9 to KA-13, KA-15, KA-18 to KA-22).
//
// Per tax person (ingest/capital-gains.ts taxPersonKey: the PAN ordinal "person:n", else the client id; a lot with no
// person is the person "no-person") and per financial year, never pooled (TR-15):
//   2. rate buckets (Bucket.rate a percent number, or 'slab'); a lot without a computable taxable gain enters no bucket
//      and the person-year is PARTIAL COVERAGE with the count and the economic gain left out;
//   3. set-off: long-term losses first, against long-term gains, highest rate first; then short-term losses against
//      the remaining gains of either term, highest-taxed first, slab included at the person's slab rate. s.112A and
//      Sec 198 gains inside the unused exemption rank at 0% and come last; among equal rates non-exempt gains first.
//      EQ-LT-1 losses are ignored. While the slab rate is not set and a short-term loss meets slab gains, the
//      after-set-off figures and the tax are the dash "slab rate not set". Leftover losses are reported by term;
//   4. the annual exemption after set-off, one per person (FY 2024-25: the 12.5% gains first, PD-16 item 6);
//   5. tax = taxable x rate; a slab bucket is left out (PARTIAL) while the slab rate is not set;
//   6. surcharge at the person's entry limited to the year's maximum and capped at 15% on the capped categories;
//      "before surcharge (rate not set)" and "(regime not set)"; cess on tax plus surcharge;
//   7. the statement's LTCG and STCG beside, with the count of lots that differ;
//   8. the alternatives: the anniversary lots long term (PD-16 item 2), FY 2024-25 the other exemption order, and
//      the NE-LT-1 year's-total figure (both legs for every lot, with set-off, the lower shown; PD-16 item 4).
// A year with an unanswered repeat event (CgImport.insufficientYears) is INSUFFICIENT EVIDENCE. Repeats excluded as
// "once" are not counted. The family sum is the "sum of separate computations" of the review's persons: PARTIAL when
// any person's figure is, no exemption field, an unmatched person never added.
//
// PD-07 (the slab rate) is open with the owner: the slab rate is the analyst's per person-year, and a default sits in
// the one named parameter SLAB_DEFAULT_PCT / opts.slabDefaultPct (null: no default). Either answer is a one-line change.
//
// The person key is bound to the statement file (contracts-4 C4-2): a PAN ordinal "person:n" belongs to the accepted
// statement's file id (`personSource`), a client id or "no-person" to none (null). A person-year entry applies only when
// its `personKey` and `personSource` equal the person's; the client-id entries (`personSource` null) are matched by the
// client ids of the person's review lots, as before. An entry bound to another file is never applied to anyone and is
// counted in one Warning `tax.person-inputs-stale` (counts only); that person then has no entry, so the slab rate is
// "not set" and the slab dash follows (PD-07).
//
// Pure: no globals, no network; the clock only through opts.now (audit entries). Money in rupees, unrounded (LD-42).
// Messages carry counts only: never a PAN, a folio or an amount (§11), and no en or em dash (D-029).

import type { CgImport, CgLot, CgRead } from '../../ingest/capital-gains.ts';
import { taxPersonKey } from '../../ingest/capital-gains.ts';
import type { Provenance, Value } from '../../model/value.ts';
import type { MissingStatus } from '../../model/status.ts';
import { STATUS } from '../../model/status.ts';
import type { AuditEntry } from '../../model/audit.ts';
import type { ClientId, SourceFileId } from '../../model/ids.ts';
import type { FamilyTaxYear, TaxInputs, Term } from '../../model/tax.ts';
import { missing, present } from '../value.ts';
import type { ExemptionLookup, RateLookup, Regime, TaxRule, TaxRuleTable } from './rules.ts';
import { TAX_RULES_V1, anniversaryOf, cessRateFor, exemptionFor, surchargeCapFor, surchargeMaxFor } from './rules.ts';
import { isStalePersonInput, personSourceOf } from './realised.ts';
import type {
  BucketLocal, BucketValues, EstimateLocal, FamilyTaxYearLocal, PersonYearInput, PersonYearInputSource, PersonYearTaxLocal,
  Refusal, RollupResult, TaxIssue, TaxLot,
} from './types.ts';

/**
 * PD-07 (open with the owner): the slab rate used when a person-year has no slab entry, a percent (30 means 30%).
 * null: no default, so slab-rate tax stays the dash until the analyst enters the slab. The one named place.
 */
export const SLAB_DEFAULT_PCT: number | null = null;

/** The person of a lot with no client label and no PAN (design §9.3: its own person, never in the family sum). */
export const NO_PERSON = 'no-person';

/**
 * The realised coverage of a person-year or a family sum (Gate B F-1; design §9.3 step 2, LD-34): the count of lots
 * whose economic gain is unknown (a blank or invalid Sell Amount or Invested Value, so `realisedCounted` is missing).
 * The contract's `realised` is then PARTIAL (coverage below 1, the count in its method), or missing when every lot's
 * gain is unknown; and `coverage.economicGainNotComputed` (a Value since contracts-4, C4-1) is missing (NOT AVAILABLE)
 * when any lot left out of the tax has an unknown gain, never 0.
 */
export type RealisedCoverageValues = {
  /** The lots whose economic gain is unknown (left out of `realised`, which is then PARTIAL or missing). */
  lotsGainUnknown: number;
};
/** A person-year as rollupPersonYears returns it: PersonYearTaxLocal with the realised coverage count in `values`. */
export type RollupPersonYear = PersonYearTaxLocal & { values: RealisedCoverageValues };
/** A family year as rollupPersonYears returns it: its persons, and the family sum's realised coverage count. */
export type RollupFamilyYear = Omit<FamilyTaxYearLocal, 'persons'> & {
  persons: RollupPersonYear[];
  familySumValues: RealisedCoverageValues;
};

/** C4-2: the Warning on person-year entries bound to another statement file (counts only). */
export const PERSON_INPUTS_STALE = 'tax.person-inputs-stale';
/** The roll-up's result (assignable to RollupResult). */
export type RollupOutput = Omit<RollupResult, 'years'> & { years: RollupFamilyYear[] };

export type RollupOptions = {
  /** The rule table (default: table v1, data/owner/tax-rules.json). */
  table?: TaxRuleTable;
  /** PD-07: overrides SLAB_DEFAULT_PCT (null: no default). */
  slabDefaultPct?: number | null;
  /** Clock for the audit entries (ISO 8601); defaults to the system clock. */
  now?: () => string;
};

const NA: MissingStatus = STATUS.NOT_AVAILABLE;
const NAPP: MissingStatus = STATUS.NOT_APPLICABLE;
const IE: MissingStatus = STATUS.INSUFFICIENT_EVIDENCE;
const EPS = 1e-9;
const SLAB_NOT_SET = 'slab rate not set';
const RATE_NOT_SET = 'before surcharge (rate not set)';
const REGIME_NOT_SET = 'before surcharge (regime not set)';
const EXEMPTION_OPEN = 'the annual exemption of the year is to be confirmed';
const IE_REASON = 'an unanswered repeated-rows question in this financial year (design section 6)';
const val = <T>(r: CgRead<T>): T | null => (r.kind === 'value' ? r.v : null);
/** A fraction as a percent number, clean of binary noise (0.15 gives 15, not 15.000000000000002). */
const pct = (frac: number): number => Math.round(frac * 1e8) / 1e6;

// ---------------------------------------------------------------------------------------------------------------
// Items: a lot as the set-off sees it

/** One computable lot in a rate bucket: its rule, rate (a fraction, or slab), term and taxable gain. */
type Item = {
  lotIndex: number;
  ruleId: string;
  rate: number | 'slab';
  term: Term;
  gain: number;
  exemptionGroup: 's112a' | 's198' | null;
  surchargeCategory: string | null;
  order: number;
};

function itemOf(table: TaxRuleTable, ruleIndex: ReadonlyMap<string, number>, lotIndex: number, ruleId: string,
  rate: number | 'slab', term: Term, gain: number): Item {
  const row: TaxRule | undefined = table.rules[ruleIndex.get(ruleId) ?? -1];
  const g = row?.exemptionGroup;
  return {
    lotIndex, ruleId, rate, term, gain, exemptionGroup: g === 's112a' || g === 's198' ? g : null,
    surchargeCategory: row?.surchargeCategory ?? null, order: ruleIndex.get(ruleId) ?? table.rules.length,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The core: steps 2 to 6 over a list of items

type Surcharge =
  | { kind: 'rate'; frac: number; limited: boolean }
  | { kind: 'before'; label: string }
  | { kind: 'missing'; reason: string };

type CoreCtx = {
  table: TaxRuleTable;
  fy: number;
  slabPct: number | null;
  exemption: ExemptionLookup;
  /** 'default' is PD-16 item 6 (FY 2024-25: the 12.5% gains first); 'other' the 10% gains first (the note). */
  order: 'default' | 'other';
  surcharge: Surcharge;
  cess: RateLookup;
};

/**
 * A bucket as the core computes it, its gain, set-off and taxable amount as plain numbers; the person-year turns them
 * into the contract's Values and adds its `values` (BucketValues).
 */
type CoreBucket = Omit<BucketLocal, 'values' | 'gain' | 'loss' | 'exemption' | 'setOff' | 'taxable'>
  & { gain: number; loss: number; exemption: number; setOff: number; taxable: number };

type Core = {
  buckets: CoreBucket[];
  unabsorbed: { st: number; lt: number };
  exemptionApplied: number;
  dash: string | null;
  /** A reason the tax cannot be computed for the year (the exemption, surcharge or cess still to be confirmed). */
  blocked: string | null;
  tax: number;
  surcharge: number | null;
  slabTaxableLeftOut: number;
  slabLotsLeftOut: number[];
};

type Slot = { b: number; amount: number; inside: boolean; used: number };

/** The annual exemption amount of the year for the ranking and step 4 (0 where there is no threshold). */
function exemptionAmount(ex: ExemptionLookup): number {
  return ex.status === 'ok' && ex.year.kind === 'threshold' && ex.year.amount !== null ? ex.year.amount : 0;
}

/** The exemption-group buckets in the order the exemption is applied (PD-16 item 6 default, or the other order). */
function exemptionOrder(buckets: readonly CoreBucket[], ctx: CoreCtx): number[] {
  const idx = buckets.map((b, i) => [b, i] as const).filter(([b]) => b.exemptionGroup !== null);
  const alloc = ctx.exemption.status === 'ok' ? ctx.exemption.year.allocationOrder : null;
  const pos = (id: string): number => { const k = alloc?.indexOf(id) ?? -1; return k < 0 ? Number.MAX_SAFE_INTEGER : k; };
  const rateOf = (b: CoreBucket): number => (typeof b.rate === 'number' ? b.rate : 0);
  idx.sort(([a, ia], [b, ib]) => ctx.order === 'default'
    ? (pos(a.ruleId) - pos(b.ruleId)) || (rateOf(b) - rateOf(a)) || (ia - ib)
    : (rateOf(a) - rateOf(b)) || (pos(a.ruleId) - pos(b.ruleId)) || (ia - ib));
  return idx.map(([, i]) => i);
}

function core(items: readonly Item[], ctx: CoreCtx): Core {
  // Step 2: buckets per rule and rate (NE-LT-1 has one per leg). Gross gains in the bucket, losses to the term's pool.
  const byKey = new Map<string, CoreBucket & { order: number; frac: number | null }>();
  for (const it of items) {
    const key = `${it.ruleId}|${it.rate}`;
    let b = byKey.get(key);
    if (!b) {
      b = {
        ruleId: it.ruleId, rate: it.rate === 'slab' ? 'slab' : pct(it.rate), gain: 0, setOff: 0, taxable: 0, term: it.term,
        loss: 0, exemption: 0, exemptionGroup: it.exemptionGroup, surchargeCategory: it.surchargeCategory, lots: [],
        tax: null, surcharge: null, order: it.order, frac: it.rate === 'slab' ? null : it.rate,
      };
      byKey.set(key, b);
    }
    if (it.gain >= 0) b.gain += it.gain;
    else b.loss += -it.gain;
    b.lots.push(it.lotIndex);
  }
  const all = [...byKey.values()].sort((a, b) => (a.order - b.order) || ((b.frac ?? -1) - (a.frac ?? -1)));
  const pool = { lt: 0, st: 0 };
  for (const b of all) pool[b.term === 'long' ? 'lt' : 'st'] += b.loss;

  // Slots for the ranking: an exemption-group bucket splits into its part above the unused exemption (its rate) and
  // its part inside (0%, last), the inside part filled in the exemption order (§9.3 step 3, TR-10 (4)).
  const E = exemptionAmount(ctx.exemption);
  const slots: Slot[] = [];
  const order = exemptionOrder(all, ctx);
  let room = E;
  const inside = new Map<number, number>();
  for (const i of order) { const x = Math.min(all[i]!.gain, room); inside.set(i, x); room -= x; }
  all.forEach((b, i) => {
    const ins = inside.get(i) ?? 0;
    slots.push({ b: i, amount: b.gain - ins, inside: false, used: 0 });
    if (b.exemptionGroup !== null) slots.push({ b: i, amount: ins, inside: true, used: 0 });
  });
  const rank = (s: Slot): number => {
    if (s.inside) return 0;
    const b = all[s.b]!;
    return b.frac === null ? (ctx.slabPct ?? 0) : pct(b.frac);
  };
  const cmp = (x: Slot, y: Slot): number => {
    const bx = all[x.b]!;
    const by = all[y.b]!;
    return (rank(y) - rank(x))
      || (Number(x.inside) - Number(y.inside))
      || (Number(bx.exemptionGroup !== null) - Number(by.exemptionGroup !== null))
      || (Number(by.frac === null) - Number(bx.frac === null))
      || (Number(bx.term === 'long') - Number(by.term === 'long'))
      || (x.b - y.b);
  };
  const spend = (candidates: Slot[], amount: number): number => {
    let left = amount;
    for (const s of [...candidates].sort(cmp)) {
      if (left <= EPS) break;
      const x = Math.min(s.amount - s.used, left);
      if (x <= 0) continue;
      s.used += x;
      left -= x;
    }
    return Math.max(left, 0);
  };

  const out: Core = {
    buckets: all, unabsorbed: { st: 0, lt: 0 }, exemptionApplied: 0, dash: null, blocked: null, tax: 0, surcharge: null,
    slabTaxableLeftOut: 0, slabLotsLeftOut: [],
  };
  // Step 3 (1): EQ-LT-1 losses never reach here (the exempt line). (2): long-term losses against long-term gains.
  const ltLeft = spend(slots.filter((s) => all[s.b]!.term === 'long'), pool.lt);
  // (3): short-term losses against the remaining gains of either term; the slab rank needs the slab rate.
  const slabMet = ctx.slabPct === null && pool.st > EPS && slots.some((s) => all[s.b]!.frac === null && s.amount - s.used > EPS);
  if (slabMet) {
    out.dash = SLAB_NOT_SET;
    for (const b of all) { b.setOff = 0; b.taxable = 0; b.tax = null; }
    return out;
  }
  const stLeft = spend(slots, pool.st);
  out.unabsorbed = { lt: ltLeft, st: stLeft };
  for (const s of slots) all[s.b]!.setOff += s.used;

  // Step 4: the annual exemption after set-off, one limit per person, in the exemption order.
  room = E;
  for (const i of order) {
    const b = all[i]!;
    const x = Math.min(Math.max(b.gain - b.setOff, 0), room);
    b.exemption = x;
    room -= x;
  }
  out.exemptionApplied = E - room;
  const groupGains = all.some((b) => b.exemptionGroup !== null && b.gain - b.setOff > EPS);
  if (groupGains && ctx.exemption.status !== 'ok') out.blocked = EXEMPTION_OPEN;

  // Step 5: tax per bucket; step 6: surcharge per bucket, capped on the capped categories.
  let sur: number | null = ctx.surcharge.kind === 'rate' ? 0 : null;
  for (const b of all) {
    b.taxable = b.gain - b.setOff - b.exemption;
    if (b.frac === null && ctx.slabPct === null) {
      b.tax = b.taxable > EPS ? null : 0;
      if (b.tax === null) { out.slabTaxableLeftOut += b.taxable; out.slabLotsLeftOut.push(...b.lots); }
    } else {
      b.tax = b.taxable * (b.frac === null ? ctx.slabPct! / 100 : b.frac);
    }
    if (b.tax !== null) out.tax += b.tax;
    if (ctx.surcharge.kind === 'rate' && b.tax !== null) {
      const cap = surchargeCapFor(ctx.table, ctx.fy, (b.surchargeCategory ?? 'slab') as Parameters<typeof surchargeCapFor>[2]);
      if (cap.status === 'to-be-confirmed' || cap.status === 'outside-table') { out.blocked ??= 'the surcharge cap of the year is to be confirmed'; continue; }
      const rate = cap.status === 'capped' ? Math.min(ctx.surcharge.frac, cap.cap) : ctx.surcharge.frac;
      b.surcharge = b.tax * rate;
      sur = (sur ?? 0) + b.surcharge;
    }
  }
  out.surcharge = sur;
  if (ctx.surcharge.kind === 'missing') out.blocked ??= ctx.surcharge.reason;
  if (ctx.cess.status !== 'ok') out.blocked ??= 'the cess of the year is to be confirmed';
  return out;
}

/**
 * The estimate of a core result (step 5 and 6): tax, surcharge, cess and total, with their labels. Round 5 S-1 (Q-49;
 * CHAT-012's Gate B of contracts-4): at coverage 0 (every lot left out of the tax: not computed, or in a slab bucket
 * while the slab rate is not set) the four figures are NOT AVAILABLE with `noneWhy`, never a present 0; a coverage
 * strictly between 0 and 1 stays PARTIAL.
 */
function estimateOf(c: Core, ctx: CoreCtx, prov: Provenance, coverage: number | null, noneWhy = ''): EstimateLocal {
  const extra = coverage !== null && coverage < 1 ? { coverage } : undefined;
  const m = (status: MissingStatus, reason: string): Value<number> => missing(status, reason, prov);
  if (c.dash !== null) {
    return { tax: m(NA, c.dash), surcharge: m(NA, c.dash), cess: m(NA, c.dash), total: m(NA, c.dash), beforeSurcharge: false, surchargeLabel: null };
  }
  if (c.blocked !== null) {
    return { tax: m(NA, c.blocked), surcharge: m(NA, c.blocked), cess: m(NA, c.blocked), total: m(NA, c.blocked), beforeSurcharge: false, surchargeLabel: null };
  }
  if (coverage !== null && coverage <= 0) {
    return { tax: m(NA, noneWhy), surcharge: m(NA, noneWhy), cess: m(NA, noneWhy), total: m(NA, noneWhy), beforeSurcharge: false, surchargeLabel: null };
  }
  const cessRate = ctx.cess.status === 'ok' ? ctx.cess.rate : 0;
  const before = ctx.surcharge.kind === 'before' ? ctx.surcharge.label : null;
  const sur = before === null ? (c.surcharge ?? 0) : 0;
  const cess = (c.tax + sur) * cessRate;
  return {
    tax: present(c.tax, 'inr', prov, extra),
    surcharge: before === null ? present(sur, 'inr', prov, extra) : m(NA, before),
    cess: present(cess, 'inr', prov, extra),
    total: present(c.tax + sur + cess, 'inr', prov, extra),
    beforeSurcharge: before !== null,
    surchargeLabel: before,
  };
}

/** The surcharge of a person-year (§9.3, §10.7, TR-12): the entry limited to the year's maximum, or before surcharge. */
function surchargeOf(table: TaxRuleTable, fy: number, entryPct: number | null, regime: Regime | null): Surcharge {
  const max = surchargeMaxFor(table, fy, regime);
  if (max.status === 'to-be-confirmed' || max.status === 'outside-table') return { kind: 'missing', reason: 'the surcharge of the year is to be confirmed' };
  // A year whose maximum is nil: the surcharge is 0 and nothing is asked.
  if (max.status === 'ok' && max.max === 0) return { kind: 'rate', frac: 0, limited: entryPct !== null && entryPct > 0 };
  if (entryPct === null) return { kind: 'before', label: RATE_NOT_SET };
  const frac = entryPct / 100;
  if (max.status === 'regime-not-set') {
    return frac > max.maxEitherRegime + EPS ? { kind: 'before', label: REGIME_NOT_SET } : { kind: 'rate', frac, limited: false };
  }
  return frac > max.max + EPS ? { kind: 'rate', frac: max.max, limited: true } : { kind: 'rate', frac, limited: false };
}

// ---------------------------------------------------------------------------------------------------------------
// Persons

type PersonInfo = { key: string; label: string; reviewClients: Set<ClientId>; first: number };

function personLabelOf(imp: CgImport, key: string, lot: CgLot | undefined): string {
  if (key === NO_PERSON) return 'no client label';
  const m = /^person:(\d+)$/.exec(key);
  if (m) {
    const n = Number(m[1]);
    const pp = imp.panPersons.find((p) => p.personNo === n);
    return pp && pp.labels.length > 0 ? `${pp.labels.join(', ')} (Person ${n})` : `Person ${n}`;
  }
  return imp.persons.find((p) => p.clientId === key)?.label ?? lot?.accountLabel ?? key;
}

type InputPick =
  | { kind: 'none' }
  | { kind: 'applied'; input: PersonYearInput; source: PersonYearInputSource }
  | { kind: 'refused'; refusal: Refusal };

/**
 * The analyst's person-year entry: by the person key and source (C4-2: TaxInputs.personYear `personKey` "person:n" or
 * the client id, and `personSource` the statement's file id for "person:n", null for a client id); else by the client
 * labels (`clientId`, `personSource` null) of the person's review clients that no other person of the year carries. A
 * PAN person can carry two review clients' labels (fin review S-1): their entries apply when they agree on the slab
 * rate, the surcharge rate and the regime (or only one is given), recorded with the labels they came from; when they
 * disagree none applies and the entry is refused, naming "Person n" and the labels, never the PAN. An entry bound to
 * another statement file is never applied (rollupPersonYears counts it in `tax.person-inputs-stale`).
 */
function personYearInputFor(inputs: TaxInputs, fy: number, fyLabel: string, p: PersonInfo, sourceId: SourceFileId,
  clientsInYear: ReadonlyMap<string, number>, labelOf: (c: ClientId) => string): InputPick {
  const own = personSourceOf(p.key, sourceId);
  // Stale or malformed entries are never candidates (C4-2): they are counted in tax.person-inputs-stale instead.
  const usable = inputs.personYear.filter((e) => !isStalePersonInput(e, sourceId));
  const exact = usable.find((e) => e.fy === fy && e.personKey === p.key && e.personSource === own);
  if (exact) return { kind: 'applied', input: exact, source: { by: 'person' } };
  const found: Array<[ClientId, PersonYearInput]> = [];
  for (const c of p.reviewClients) {
    if ((clientsInYear.get(c) ?? 0) !== 1) continue;
    const e = usable.find((x) => x.fy === fy && x.personSource === null && x.clientId === c);
    if (e) found.push([c, e]);
  }
  if (found.length === 0) return { kind: 'none' };
  const first = found[0]![1];
  const source: PersonYearInputSource = { by: 'label', clientIds: found.map(([c]) => c), labels: found.map(([c]) => labelOf(c)) };
  if (found.every(([, e]) => e.slabPct === first.slabPct && e.surchargePct === first.surchargePct && e.regime === first.regime)) {
    return { kind: 'applied', input: first, source };
  }
  const n = /^person:(\d+)$/.exec(p.key)?.[1];
  const who = n !== undefined ? `Person ${n}` : 'this person';
  return {
    kind: 'refused',
    refusal: {
      input: 'person-year', ref: `${p.key}|${fy}`,
      reason: `The slab rate, surcharge rate or regime entered for ${who} in ${fyLabel} under the client labels ${source.labels.map((l) => `"${l}"`).join(' and ')} disagree, so none is applied; enter them once under ${who}.`,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// One person-year

type PyCtx = {
  table: TaxRuleTable;
  ruleIndex: ReadonlyMap<string, number>;
  imp: CgImport;
  lotByIndex: ReadonlyMap<number, CgLot>;
  fy: number;
  person: PersonInfo;
  input: PersonYearInput | undefined;
  inputSource: PersonYearInputSource | null;
  slabDefaultPct: number | null;
  insufficient: boolean;
};

/** The reasons a lot's rule is not known (its class, key or listed flag), so it could be under any row (round 7a S-2). */
const RULE_UNKNOWN: ReadonlySet<string> = new Set(['tax-class-not-set', 'no-valid-key', 'listed-flag-missing']);

/**
 * Round 7a S-2 (the round 6 review): a lot not computed because its rule is not known may belong to the exempt line
 * when an exempt-rate row of the rule table could take it: the sale date inside that row's sale window, and, from the
 * row's own terms only, its tax class among the row's classes when known and its holding past the row's anniversary
 * when the purchase date is known. Outside every such row the lot cannot be exempt, so it marks nothing (no over-marking).
 */
function mayBeExempt(table: TaxRuleTable, g: TaxLot): boolean {
  if (g.notComputed === null || !RULE_UNKNOWN.has(g.notComputed)) return false;
  return table.rules.some((r) => r.rate === 'exempt'
    && g.saleDate >= r.saleFrom && (r.saleTo === null || g.saleDate <= r.saleTo)
    && (g.taxClass.kind !== 'value' || r.classes.includes(g.taxClass.v))
    && (r.term !== 'long' || r.holdingMonths === null || g.purchaseDate.kind !== 'value'
      || g.saleDate > anniversaryOf(g.purchaseDate.v, r.holdingMonths)));
}

function personYear(lots: readonly TaxLot[], x: PyCtx): RollupPersonYear {
  const { table, fy } = x;
  const prov: Provenance = { sources: [x.imp.sourceId], method: `indicative tax per person and financial year (design section 9.3, rule table ${table.version})` };
  const items: Item[] = [];
  const notComputed: TaxLot[] = [];
  let realised = 0;
  /** Lots whose counted economic gain is unknown (Gate B F-1): left out of `realised`, which is then PARTIAL. */
  let realisedUnknown = 0;
  let exempt = 0;
  let exemptLossIgnored = 0;
  let nonTaxable = 0;
  // Round 6 (F-2 of the round 5 review): the non-taxable transfers and the exempt-rule lots, and those of them whose
  // part of the line is unknown (a non-taxable transfer's unknown gain; an exempt-rule lot not computed or of unknown
  // gain): the line is then PARTIAL, or NOT AVAILABLE when every such lot is unknown, never a present 0.
  let ntLots = 0;
  let ntUnknown = 0;
  let exLots = 0;
  let exUnknown = 0;
  // Round 7a S-2 (the round 6 review): lots of unknown rule that may be exempt, left out of the exempt line, which is then
  // PARTIAL (NOT AVAILABLE with none known); and the lots of the exempt rule not computed, which cannot meet a loss or use
  // the annual exemption (N-1).
  let exMaybe = 0;
  const exemptNotComputed = new Set<TaxLot>();
  const exemptRule = (g: TaxLot): boolean => g.exempt
    || (g.ruleId !== null && table.rules[x.ruleIndex.get(g.ruleId) ?? -1]?.rate === 'exempt');
  for (const g of lots) {
    if (g.realisedCounted.kind === 'value') realised += g.realisedCounted.v;
    else realisedUnknown++;
    if (g.lotClass === 'non-taxable-transfer') ntLots++;
    if (g.nonTaxable === null) ntUnknown++;
    else nonTaxable += g.nonTaxable;
    const exRule = g.lotClass !== 'non-taxable-transfer' && exemptRule(g);
    const maybe = !exRule && g.lotClass !== 'non-taxable-transfer' && mayBeExempt(table, g);
    if (exRule || maybe) exLots++;
    if (maybe) exMaybe++;
    if (g.notComputed !== null || g.taxableGain.kind === 'missing') {
      if (exRule || maybe) exUnknown++;
      if (exRule) exemptNotComputed.add(g);
      notComputed.push(g);
      continue;
    }
    if (g.lotClass === 'non-taxable-transfer') continue;
    if (g.exempt) {
      if (g.realised.kind !== 'value') { exUnknown++; continue; }
      const r = g.realised.v;
      exempt += r;
      if (r < 0) exemptLossIgnored += -r;
      continue;
    }
    if (g.ruleId === null || g.rate === null || g.rate === 'exempt') { notComputed.push(g); continue; }
    const term: Term = g.term.kind === 'value' ? g.term.v : 'short';
    items.push(itemOf(table, x.ruleIndex, g.lotIndex, g.ruleId, g.rate, term, g.taxableGain.v));
  }

  const slabEntry = x.input?.slabPct ?? null;
  const slabPct = slabEntry ?? x.slabDefaultPct;
  const slabSource: PersonYearTaxLocal['slab']['source'] = slabEntry !== null ? 'analyst' : slabPct !== null ? 'default' : 'not set';
  const surcharge = surchargeOf(table, fy, x.input?.surchargePct ?? null, x.input?.regime ?? null);
  const exemption = exemptionFor(table, fy);
  const ctx: CoreCtx = { table, fy, slabPct, exemption, order: 'default', surcharge, cess: cessRateFor(table, fy) };
  const main = core(items, ctx);

  // Coverage (step 2): the lots left out of the tax (no computable gain, or in a slab bucket while the slab is not set).
  const partial = notComputed.length > 0 || main.slabTaxableLeftOut > EPS;
  // Round 5 S-1: the reason when no lot is in the tax (coverage 0), counts only.
  const noneWhy = (slabLots: number): string => {
    const parts = [notComputed.length > 0 ? `${plural(notComputed.length, 'lot', 'lots')} not computed` : null,
      slabLots > 0 ? `${plural(slabLots, 'lot', 'lots')} in a slab bucket, ${SLAB_NOT_SET}` : null].filter((s): s is string => s !== null);
    // Round 7a F-5: lots are in the tax, but none of them holds a taxable gain (only losses or exempt lots).
    if (notComputed.length + slabLots < lots.length) {
      return `no taxable gain of this person-year is in the tax (${parts.join('; ')}; the lots in the tax hold no taxable gain), so the tax is not available`;
    }
    return `no lot of this person-year has a computed tax (${parts.join('; ')}), so the tax is not available`;
  };
  // Round 7a F-5 (the round 5 financial review): a gain left out of the tax (a slab bucket's taxable amount with no slab
  // rate, or a lot not computed whose economic gain is positive or unknown, other than an exempt-rule lot or a
  // non-taxable transfer) while no bucket in the tax holds a gain: the tax covers no taxable gain, so it is NOT AVAILABLE
  // (coverage 0), never Rs 0 at the share of lots that are losses or exempt.
  const gainLeftOut = (r: Core): boolean => r.slabTaxableLeftOut > EPS || notComputed.some((g) => !exemptNotComputed.has(g)
    && g.lotClass !== 'non-taxable-transfer' && (g.realised.kind !== 'value' || g.realised.v > EPS));
  const coverageOf = (r: Core): number | null => {
    if (!(notComputed.length > 0 || r.slabTaxableLeftOut > EPS)) return null;
    // Round 7b (FU-1 of the round 7a review): the bucket's taxable amount after set-off and the exemption, not its gross
    // gain: a gain the exemption covers in full bears no tax, so the tax would cover no taxable gain.
    if (gainLeftOut(r) && !r.buckets.some((b) => b.tax !== null && b.taxable > EPS)) return 0;
    return Math.min(lots.length === 0 ? 1 : 1 - (notComputed.length + r.slabLotsLeftOut.length) / lots.length, 1 - 1e-9);
  };
  const estimate = estimateOf(main, ctx, prov, coverageOf(main), noneWhy(main.slabLotsLeftOut.length));

  // Step 8: the alternatives.
  const run = (alt: Item[], c: CoreCtx = ctx): EstimateLocal => {
    const r = core(alt, c);
    return estimateOf(r, c, prov, coverageOf(r), noneWhy(r.slabLotsLeftOut.length));
  };
  const byLot = new Map(lots.map((g) => [g.lotIndex, g]));
  let anniversary: EstimateLocal | null = null;
  // A lot whose long-term figure is the dash (anniversaryLongTermDetail with a missing gain, fin review S-6) makes the
  // alternative the dash with that reason.
  const annLots = items.filter((it) => byLot.get(it.lotIndex)?.anniversaryLongTermDetail != null);
  if (annLots.length > 0) {
    let notComputable: string | null = null;
    const alt: Item[] = [];
    for (const it of items) {
      const g = byLot.get(it.lotIndex)!;
      const d = g.anniversaryLongTermDetail;
      if (d === null) { alt.push(it); continue; }
      if (d.rate === 'exempt') continue;
      // A long-term row to be confirmed (EQ-FOF-2) reaches here as a missing gain "rule to be confirmed" (Gate B
      // F-2): the alternative is the dash, never the lot kept at its short-term figure.
      if (d.taxableGain.kind === 'missing') { notComputable = d.taxableGain.reason.replace(/^the long-term figure is not computed: /, ''); break; }
      if (d.rate === null) { notComputable = 'rule to be confirmed (no long-term rate)'; break; }
      alt.push(itemOf(table, x.ruleIndex, it.lotIndex, d.ruleId, d.rate, 'long', d.taxableGain.v));
    }
    const why = `the long-term figure of an anniversary lot is not computed: ${notComputable ?? ''}`;
    anniversary = notComputable === null ? run(alt) : {
      tax: missing(NA, why, prov), surcharge: missing(NA, why, prov),
      cess: missing(NA, why, prov), total: missing(NA, why, prov), beforeSurcharge: false, surchargeLabel: null,
    };
  }
  let otherOrder: EstimateLocal | null = null;
  const shared = exemption.status === 'ok' && exemption.year.sharedRates !== null && exemption.year.sharedRates !== undefined;
  const groupRates = new Set(items.filter((it) => it.exemptionGroup !== null && it.gain > 0).map((it) => it.rate));
  if (shared && groupRates.size > 1) otherOrder = run(items, { ...ctx, order: 'other' });
  let oldLaw: (EstimateLocal & { leg: 'indexed20' | 'actual10' }) | null = null;
  let oldLawLegs: { indexed20: EstimateLocal; actual10: EstimateLocal } | null = null;
  const legLots = items.filter((it) => byLot.get(it.lotIndex)?.legDetail != null);
  if (legLots.length > 0) {
    const onLeg = (leg: 'indexed20' | 'actual10'): Item[] => items.map((it) => {
      const g = byLot.get(it.lotIndex)!;
      if (g.legDetail === null) return it;
      const row = table.rules[x.ruleIndex.get(it.ruleId) ?? -1];
      const rate = row?.legs?.[leg === 'indexed20' ? 0 : 1]?.rate ?? (leg === 'indexed20' ? 0.2 : 0.1);
      return itemOf(table, x.ruleIndex, it.lotIndex, it.ruleId, rate, it.term, g.legDetail[leg].gain);
    });
    const i20 = run(onLeg('indexed20'));
    const a10 = run(onLeg('actual10'));
    oldLawLegs = { indexed20: i20, actual10: a10 };
    if (i20.tax.kind === 'value' && a10.tax.kind === 'value') {
      oldLaw = a10.tax.v < i20.tax.v - EPS ? { ...a10, leg: 'actual10' } : { ...i20, leg: 'indexed20' };
    } else {
      const why = i20.tax.kind === 'missing' ? i20.tax.reason : a10.tax.kind === 'missing' ? a10.tax.reason : '';
      oldLaw = { ...i20, tax: missing(NA, why, prov), total: missing(NA, why, prov), leg: 'indexed20' };
    }
  }

  // Step 7: the statement's split beside.
  let lt: number | null = null;
  let st: number | null = null;
  let termDiffers = 0;
  let gainDiffers = 0;
  let differing = 0;
  for (const g of lots) {
    const cl = x.lotByIndex.get(g.lotIndex);
    if (cl) {
      const l = val(cl.statement.ltcg);
      const s = val(cl.statement.stcg);
      if (l !== null) lt = (lt ?? 0) + l;
      if (s !== null) st = (st ?? 0) + s;
    }
    const t = g.flags.includes('term-differs');
    const d = g.flags.includes('gain-differs');
    if (t) termDiffers++;
    if (d) gainDiffers++;
    if (t || d) differing++;
  }
  const splitProv: Provenance = { sources: [x.imp.sourceId], method: "the statement's own LTCG and STCG of the year, summed (design section 9.3 step 7)" };

  // INSUFFICIENT EVIDENCE: the year's realised and taxable totals and every tax figure wait for the repeats answers
  // (design §6; fin review S-3).
  const ieV = (): Value<number> => missing(IE, IE_REASON, prov);
  const ie = (r: Value<number> | null): Value<number> | null => (r === null ? null : x.insufficient ? ieV() : r);
  const ieEst = <E extends EstimateLocal>(e: E): E => (x.insufficient
    ? { ...e, tax: ieV(), surcharge: ieV(), cess: ieV(), total: ieV() } : e);
  const ieEstOrNull = <E extends EstimateLocal>(e: E | null): E | null => (e === null ? null : ieEst(e));
  const est: EstimateLocal = ieEst(estimate);

  // The after-set-off figures as Values (fin review S-2, S-3): INSUFFICIENT EVIDENCE first, then the slab dash, then
  // the exemption of the year still to be confirmed where exemption-group gains remain.
  const exemptionOpen = exemption.status !== 'ok';
  const groupLeft = (b: CoreBucket): boolean => b.exemptionGroup !== null && b.gain - b.setOff > EPS;
  const after = (n: number, why: string | null = null): Value<number> => (x.insufficient ? ieV()
    : main.dash !== null ? missing(NA, main.dash, prov) : why !== null ? missing(NA, why, prov) : present(n, 'inr', prov));
  // Round 5 S-2 (CHAT-012's Gate B of contracts-4): a figure known before set-off (a bucket's gain, the exempt and
  // non-taxable lines) is missing only in an INSUFFICIENT EVIDENCE year, else present; a plain figure is null there.
  // Round 6 (F-1 of the round 5 review): the set-off and the exemption are worked over the computed lots only, so a lot
  // not computed (it could meet a loss or use the exemption) makes the exemption applied and the unabsorbed losses
  // PARTIAL with the count; with no lot computed they are NOT AVAILABLE, never Rs 0 at coverage 0.
  // Round 7a N-1 (the round 6 review): a lot of the exempt rule not computed cannot meet a loss or use the annual
  // exemption, so it is not counted here (it marks the exempt line instead).
  const setOffOut = notComputed.filter((g) => !exemptNotComputed.has(g)).length;
  const setOffWhy = `${plural(setOffOut, 'lot', 'lots')} of this person-year not computed, left out of the set-off and the exemption`;
  const afterAll = (n: number, why: string | null = null): Value<number> => {
    const a = after(n, why);
    if (a.kind === 'missing' || setOffOut === 0) return a;
    if (notComputed.length >= lots.length) return missing(NA, `no lot of this person-year is computed (${setOffWhy})`, prov);
    return present(n, 'inr', { ...prov, method: `${prov.method}; PARTIAL: ${setOffWhy}` },
      { coverage: Math.min(1 - setOffOut / lots.length, 1 - 1e-9) });
  };
  const known = (n: number): Value<number> => (x.insufficient ? ieV() : present(n, 'inr', prov));
  // Round 6 (F-2): the exempt and non-taxable lines over the lots whose part is known; PARTIAL with the count of those
  // unknown, NOT AVAILABLE when every such lot is unknown.
  const lineOf = (n: number, unknown: number, of: number, what: string, maybe = 0): Value<number> => {
    if (x.insufficient || unknown === 0) return known(n);
    // Round 7a S-2: the lots of unknown rule sold inside an exempt rule's sale window are named.
    const why = `${plural(unknown, 'lot', 'lots')} of the ${what} with an unknown gain or not computed${maybe > 0
      ? ` (${maybe} of them of unknown rule, sold inside the sale window of an exempt rule)` : ''}`;
    if (unknown >= of) return missing(NA, why, prov);
    return present(n, 'inr', { ...prov, method: `${prov.method}; PARTIAL: ${why}, left out` },
      { coverage: Math.min(1 - unknown / of, 1 - 1e-9) });
  };
  const plain = (n: number | null): number | null => (x.insufficient ? null : n);
  const bucketValues = (b: CoreBucket): Pick<BucketLocal, 'gain' | 'loss' | 'exemption' | 'tax' | 'surcharge' | 'setOff' | 'taxable' | 'values'> => {
    const exWhy = exemptionOpen && groupLeft(b) ? EXEMPTION_OPEN : null;
    const taxable = after(b.taxable, exWhy);
    const tax: Value<number> = taxable.kind === 'missing' ? taxable
      : b.tax === null ? missing(NA, SLAB_NOT_SET, prov) : present(b.tax, 'inr', prov);
    const surWhy = surcharge.kind === 'before' ? surcharge.label : surcharge.kind === 'missing' ? surcharge.reason
      : main.blocked ?? 'the surcharge cap of the year is to be confirmed';
    const sur: Value<number> = tax.kind === 'missing' ? tax
      : b.surcharge !== null ? present(b.surcharge, 'inr', prov) : missing(NA, surWhy, prov);
    return {
      gain: known(b.gain), loss: plain(b.loss), exemption: plain(b.exemption), tax: plain(b.tax), surcharge: plain(b.surcharge),
      setOff: after(b.setOff), taxable, values: { exemption: after(b.exemption, exWhy), tax, surcharge: sur },
    };
  };
  // The realised total and the economic gain left out of the tax (Gate B F-1): a lot whose gain is unknown (a blank or
  // invalid Sell Amount or Invested Value) makes the realised total PARTIAL, with the count, or missing when every lot's
  // gain is unknown; and makes the gain left out missing, never 0.
  const unknownWhy = (n: number): string => `${plural(n, 'lot has', 'lots have')} an unknown economic gain (Sell Amount or Invested Value blank or invalid)`;
  const realisedValue: Value<number> = realisedUnknown === 0 ? present(realised, 'inr', prov)
    : realisedUnknown >= lots.length ? missing(NA, unknownWhy(realisedUnknown), prov)
      : present(realised, 'inr', { ...prov, method: `${prov.method}; PARTIAL: ${unknownWhy(realisedUnknown)}, left out` },
        { coverage: Math.min(1 - realisedUnknown / lots.length, 1 - 1e-9) });
  const leftOutUnknown = notComputed.filter((g) => g.realised.kind === 'missing').length;
  const leftOutProv: Provenance = { ...prov, method: 'the economic gain (realised) of the lots left out of the tax, summed (design section 9.3 step 2)' };
  const economicGainNotComputed: Value<number> = x.insufficient ? ieV()
    : leftOutUnknown > 0 ? missing(NA, `${unknownWhy(leftOutUnknown)} among the lots left out of the tax`, leftOutProv)
      : present(notComputed.reduce((s, g) => s + (g.realised.kind === 'value' ? g.realised.v : 0), 0), 'inr', leftOutProv);
  const values: RollupPersonYear['values'] = { lotsGainUnknown: realisedUnknown };

  const labels = ['resident individual assumed', 'indicative, not tax advice'];
  if (main.exemptionApplied > EPS) labels.push('the annual exemption is shared with listed shares, other equity-oriented units and business trust units outside this statement, so part of it may already be used');
  if (shared && exemption.status === 'ok' && exemption.year.orderSetByAct === false) labels.push('order not set by the Act');
  if (main.dash !== null) labels.push(main.dash);
  else if (main.slabTaxableLeftOut > EPS) labels.push(`${SLAB_NOT_SET}: the slab buckets are left out`);
  if (est.surchargeLabel !== null) labels.push(est.surchargeLabel);
  if (surcharge.kind === 'rate' && surcharge.limited) labels.push("the surcharge entry is limited to the year's maximum");
  labels.push('brought-forward losses are not in the statement and are not applied');

  const reviewClients = [...x.person.reviewClients];
  return {
    clientId: reviewClients.length === 1 ? reviewClients[0]! : null,
    personKey: x.person.key,
    personLabel: x.person.label,
    personSource: personSourceOf(x.person.key, x.imp.sourceId),
    fy,
    inReview: x.person.reviewClients.size > 0,
    // INSUFFICIENT EVIDENCE in a year with an unanswered repeated-rows question; PARTIAL or missing when a lot's gain is
    // unknown (values.lotsGainUnknown above 0).
    realised: x.insufficient ? ieV() : realisedValue,
    // Missing in an INSUFFICIENT EVIDENCE year (round 5 S-2); PARTIAL, or NOT AVAILABLE, when a lot's part of the line is
    // unknown (round 6, lineOf).
    // Round 7a S-2: a lot of unknown rule that may be exempt (mayBeExempt) counts as an unknown part.
    exempt: lineOf(exempt, exUnknown, exLots, 'exempt line', exMaybe),
    nonTaxable: lineOf(nonTaxable, ntUnknown, ntLots, 'non-taxable transfers'),
    exemption: {
      limit: exemption.status === 'ok'
        ? (exemption.year.kind === 'threshold' && exemption.year.amount !== null
          ? present(exemption.year.amount, 'inr', { sources: [], method: `${exemption.year.section} annual exemption of the year (design section 10.2)` })
          : missing(NAPP, `whole long-term gain exempt under ${exemption.year.section}, no threshold`))
        : missing(NA, EXEMPTION_OPEN),
      // Missing under afterSetOffDash or INSUFFICIENT EVIDENCE, and while the year's exemption is to be confirmed and
      // exemption-group gains remain.
      // Round 6: PARTIAL with a lot not computed, NOT AVAILABLE with none computed (afterAll).
      applied: afterAll(main.exemptionApplied, exemptionOpen && main.buckets.some(groupLeft) ? EXEMPTION_OPEN : null),
    },
    // Missing under afterSetOffDash or INSUFFICIENT EVIDENCE; PARTIAL or NOT AVAILABLE as `exemption.applied` (round 6).
    unabsorbed: { st: afterAll(main.unabsorbed.st), lt: afterAll(main.unabsorbed.lt) },
    // Each bucket's setOff and taxable likewise; its gain, and every plain figure, only in an INSUFFICIENT EVIDENCE year.
    buckets: main.buckets.map((b) => {
      const { order: _o, frac: _f, gain: _g, setOff: _s, taxable: _t, ...rest } = b as CoreBucket & { order?: number; frac?: number | null };
      return { ...rest, ...bucketValues(b) };
    }),
    estimate: est,
    alternatives: {
      anniversaryLongTerm: ie(anniversary?.tax ?? null),
      fy2425OtherOrder: ie(otherOrder?.tax ?? null),
      oldLawYearTotal: ie(oldLaw?.tax ?? null),
    },
    // Round 7a F-3 (the round 5 financial review, ruling 1 option a): the sum over the rows counted depends on the
    // repeated-rows answer, so in an INSUFFICIENT EVIDENCE year it is missing as every other figure of that year.
    statementSplit: {
      lt: x.insufficient ? ieV() : lt === null ? missing(NA, 'no LTCG cell stated on these lots', splitProv) : present(lt, 'inr', splitProv),
      st: x.insufficient ? ieV() : st === null ? missing(NA, 'no STCG cell stated on these lots', splitProv) : present(st, 'inr', splitProv),
      lotsDiffering: differing,
    },
    coverage: {
      lotsNotComputed: notComputed.length,
      // Missing when a gain left out is unknown (never its known part alone), or in an INSUFFICIENT EVIDENCE year.
      economicGainNotComputed,
      partial,
    },
    insufficientEvidence: x.insufficient,
    afterSetOffDash: main.dash,
    slab: { pct: slabPct, source: slabSource },
    surchargeApplied: surcharge.kind === 'rate' ? pct(surcharge.frac) : null,
    slabTaxableLeftOut: plain(main.slabTaxableLeftOut),
    exemptLossIgnored: plain(exemptLossIgnored),
    lots: lots.map((g) => g.lotIndex),
    statementDiffers: { term: termDiffers, gain: gainDiffers },
    values,
    inputSource: x.input === undefined ? null : x.inputSource,
    alternativesDetail: {
      anniversaryLongTerm: ieEstOrNull(anniversary), fy2425OtherOrder: ieEstOrNull(otherOrder), oldLawYearTotal: ieEstOrNull(oldLaw),
      oldLawLegs: oldLawLegs === null ? null : { indexed20: ieEst(oldLawLegs.indexed20), actual10: ieEst(oldLawLegs.actual10) },
    },
    labels,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The family sum

function sumValues(values: ReadonlyArray<Value<number>>, weights: readonly number[], prov: Provenance, what: string): Value<number> {
  if (values.length === 0) return missing(NAPP, 'no client of the review has lots in this financial year', prov);
  const ie = values.find((v) => v.kind === 'missing' && v.status === IE);
  if (ie) return missing(IE, (ie as { reason: string }).reason, prov);
  let sum = 0;
  let any = false;
  let covered = 0;
  let total = 0;
  values.forEach((v, i) => {
    const w = weights[i] ?? 1;
    total += w;
    if (v.kind === 'value') { sum += v.v; any = true; covered += w * (v.coverage ?? 1); }
  });
  if (!any) {
    const first = values.find((v) => v.kind === 'missing') as { status: MissingStatus; reason: string };
    return missing(first.status, first.reason, prov);
  }
  const coverage = total === 0 ? 1 : covered / total;
  return present(sum, 'inr', { ...prov, method: `${what}: the sum of separate computations` }, coverage < 1 - EPS ? { coverage } : undefined);
}

/**
 * The family sum: the persons' figures added up (sumValues), labelled as such. Its `realised` and `unabsorbed` are the
 * sums of the persons' Values (fin review S-2, S-3): PARTIAL when any person's is (sumValues carries the coverage), and
 * missing in an INSUFFICIENT EVIDENCE year; its `coverage.economicGainNotComputed` is missing when any person's is (an
 * unknown part is never added as 0; Gate B F-1). Its `exempt` and `nonTaxable` are missing in an INSUFFICIENT EVIDENCE
 * year (`insufficient`), else the sum of the persons' Values (PARTIAL or missing as theirs, round 6), 0 over no person
 * (round 5 S-2).
 */
function familySumOf(fy: number, persons: readonly PersonYearTaxLocal[], prov: Provenance, insufficient: boolean): FamilyTaxYear['familySum'] {
  const w = persons.map((p) => Math.max(p.lots.length, 1));
  const est = (k: 'tax' | 'surcharge' | 'cess' | 'total'): Value<number> => sumValues(persons.map((p) => p.estimate[k]), w, prov, `family ${k}`);
  const alt = (k: 'anniversaryLongTerm' | 'fy2425OtherOrder' | 'oldLawYearTotal'): Value<number> | null => {
    if (!persons.some((p) => p.alternatives[k] !== null)) return null;
    return sumValues(persons.map((p) => p.alternatives[k] ?? p.estimate.tax), w, prov, `family ${k}`);
  };
  const sum = (pick: (p: PersonYearTaxLocal) => Value<number>, what: string): Value<number> => sumValues(persons.map(pick), w, prov, what);
  const line = (pick: (p: PersonYearTaxLocal) => Value<number>, what: string): Value<number> => (insufficient ? missing(IE, IE_REASON, prov)
    : persons.length === 0 ? present(0, 'inr', prov) : sum(pick, what));
  const gains = persons.map((p) => p.coverage.economicGainNotComputed);
  const gainMissing = gains.find((g) => g.kind === 'missing' && g.status === IE) ?? gains.find((g) => g.kind === 'missing');
  const gainProv: Provenance = { ...prov, method: 'family economic gain left out of the tax: the sum of separate computations' };
  return {
    fy,
    realised: sum((p) => p.realised, 'family realised'),
    exempt: line((p) => p.exempt, 'family exempt'),
    nonTaxable: line((p) => p.nonTaxable, 'family non-taxable'),
    unabsorbed: { st: sum((p) => p.unabsorbed.st, 'family unabsorbed short-term loss'), lt: sum((p) => p.unabsorbed.lt, 'family unabsorbed long-term loss') },
    estimate: {
      tax: est('tax'), surcharge: est('surcharge'), cess: est('cess'), total: est('total'),
      beforeSurcharge: persons.some((p) => p.estimate.beforeSurcharge),
    },
    alternatives: { anniversaryLongTerm: alt('anniversaryLongTerm'), fy2425OtherOrder: alt('fy2425OtherOrder'), oldLawYearTotal: alt('oldLawYearTotal') },
    statementSplit: {
      lt: sumValues(persons.map((p) => p.statementSplit.lt), w, prov, 'family LTCG as stated'),
      st: sumValues(persons.map((p) => p.statementSplit.st), w, prov, 'family STCG as stated'),
      lotsDiffering: persons.reduce((s, p) => s + p.statementSplit.lotsDiffering, 0),
    },
    coverage: {
      lotsNotComputed: persons.reduce((s, p) => s + p.coverage.lotsNotComputed, 0),
      economicGainNotComputed: persons.length === 0 ? missing(NAPP, 'no client of the review has lots in this financial year', gainProv)
        : gainMissing !== undefined && gainMissing.kind === 'missing'
        ? missing(gainMissing.status, gainMissing.reason, gainProv)
        : present(gains.reduce((s, g) => s + (g.kind === 'value' ? g.v : 0), 0), 'inr', gainProv),
      partial: persons.some((p) => p.coverage.partial || p.afterSetOffDash !== null),
    },
    label: 'sum of separate computations',
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The roll-up over a statement

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * Every person-year of a statement: the realised lots (realiseLots) rolled up per tax person and financial year, with
 * the family sum of the review's persons.
 */
export function rollupPersonYears(gains: readonly TaxLot[], imp: CgImport, inputs: TaxInputs, opts: RollupOptions = {}): RollupOutput {
  const table = opts.table ?? TAX_RULES_V1;
  const now = opts.now ?? ((): string => new Date().toISOString());
  const slabDefaultPct = opts.slabDefaultPct === undefined ? SLAB_DEFAULT_PCT : opts.slabDefaultPct;
  const ruleIndex = new Map(table.rules.map((r, i) => [r.id, i]));
  const lotByIndex = new Map(imp.lots.map((l) => [l.index, l]));
  const insufficient = new Set(imp.insufficientYears);

  // Persons and the lots counted (repeats excluded as "once" are left out).
  const persons = new Map<string, PersonInfo>();
  const byYear = new Map<number, Map<string, TaxLot[]>>();
  const yearLabel = new Map<number, string>();
  const counted = gains.filter((g) => !g.excludedAsRepeat);
  for (const g of counted) {
    const cl = lotByIndex.get(g.lotIndex);
    const key = taxPersonKey(cl?.taxPerson ?? null) ?? NO_PERSON;
    let p = persons.get(key);
    if (!p) { p = { key, label: personLabelOf(imp, key, cl), reviewClients: new Set(), first: g.lotIndex }; persons.set(key, p); }
    if (cl?.inReview && cl.clientId !== null) p.reviewClients.add(cl.clientId);
    const y = byYear.get(g.financialYear) ?? new Map<string, TaxLot[]>();
    const list = y.get(key) ?? [];
    list.push(g);
    y.set(key, list);
    byYear.set(g.financialYear, y);
    if (!yearLabel.has(g.financialYear)) yearLabel.set(g.financialYear, g.financialYearLabel);
  }

  const audit: AuditEntry[] = [];
  const entry = (summary: string, detail: AuditEntry['detail']): void => {
    audit.push({ id: `audit:tax-rollup:${audit.length + 1}`, at: now(), kind: 'validation-decision', sourceId: imp.sourceId, summary, detail });
  };

  const years: RollupFamilyYear[] = [];
  const refusals: Refusal[] = [];
  const labelOf = (c: ClientId): string => imp.persons.find((p) => p.clientId === c)?.label ?? c;
  for (const fy of [...byYear.keys()].sort((a, b) => a - b)) {
    const y = byYear.get(fy)!;
    const keys = [...y.keys()].sort((a, b) => persons.get(a)!.first - persons.get(b)!.first);
    const clientsInYear = new Map<string, number>();
    for (const k of keys) for (const c of persons.get(k)!.reviewClients) clientsInYear.set(c, (clientsInYear.get(c) ?? 0) + 1);
    const isInsufficient = insufficient.has(yearLabel.get(fy)!);
    const pys = keys.map((k) => {
      const person = persons.get(k)!;
      const pick = personYearInputFor(inputs, fy, yearLabel.get(fy)!, person, imp.sourceId, clientsInYear, labelOf);
      if (pick.kind === 'refused') refusals.push(pick.refusal);
      const input = pick.kind === 'applied' ? pick.input : undefined;
      const inputSource = pick.kind === 'applied' ? pick.source : null;
      const py = personYear(y.get(k)!, {
        table, ruleIndex, imp, lotByIndex, fy, person, input, inputSource, slabDefaultPct, insufficient: isInsufficient,
      });
      if (input !== undefined) {
        entry('An analyst entry for a person and financial year was applied: slab rate, surcharge rate or regime (design section 9.3).', {
          person: k, fy, slabSet: input.slabPct !== null, surchargeSet: input.surchargePct !== null, regime: input.regime,
          surchargeLimited: py.labels.includes("the surcharge entry is limited to the year's maximum"),
          surchargeHeld: py.estimate.surchargeLabel === REGIME_NOT_SET,
          enteredUnder: inputSource === null || inputSource.by === 'person' ? 'person key' : `client label: ${inputSource.labels.join(', ')}`,
        });
      }
      if (py.slab.source === 'default') {
        entry('The default slab rate (PD-07, slabDefaultPct) was applied to a person-year without a slab entry.', { person: k, fy, slabPct: py.slab.pct });
      }
      return py;
    });
    const inFamily = pys.filter((p) => p.inReview);
    const prov: Provenance = { sources: [imp.sourceId], method: 'family view: the review clients computed separately and added up' };
    years.push({
      fy, rulesVersion: table.version, persons: pys, insufficientEvidence: isInsufficient,
      familyPersons: inFamily.map((p) => p.personKey), familySum: familySumOf(fy, inFamily, prov, isInsufficient),
      familySumValues: { lotsGainUnknown: inFamily.reduce((s, p) => s + p.values.lotsGainUnknown, 0) },
    });
  }

  // clients-unmatched, the roll-up part (§11): raised beside the reader's own result (which needs the review), on the
  // persons computed separately and left out of the family sum, and on lots that a PAN joins to a review person.
  const issues: TaxIssue[] = [];
  const readerRaised = imp.issues.some((i) => i.ruleId === 'capital-gains.clients-unmatched');
  if (readerRaised) {
    const out = [...persons.values()].filter((p) => p.reviewClients.size === 0);
    const outYears = years.reduce((s, y) => s + y.persons.filter((p) => !p.inReview).length, 0);
    const joined = counted.filter((g) => {
      const cl = lotByIndex.get(g.lotIndex);
      return cl !== undefined && !cl.inReview && (persons.get(taxPersonKey(cl.taxPerson) ?? NO_PERSON)?.reviewClients.size ?? 0) > 0;
    });
    if (out.length > 0 || joined.length > 0) {
      const outLots = counted.filter((g) => {
        const cl = lotByIndex.get(g.lotIndex);
        return out.some((p) => p.key === (taxPersonKey(cl?.taxPerson ?? null) ?? NO_PERSON));
      });
      const noneInReview = ![...persons.values()].some((p) => p.reviewClients.size > 0);
      const parts: string[] = [];
      if (out.length > 0) {
        parts.push(`${plural(out.length, 'person not in the review is', 'persons not in the review are')} computed separately in ${plural(outYears, 'person-year', 'person-years')}, listed under clients not in the review and never added to the family sum.`);
      }
      if (joined.length > 0) {
        parts.push(`${plural(joined.length, 'lot under a client label not in the review shares', 'lots under client labels not in the review share')} a PAN with a client of the review and ${joined.length === 1 ? 'is' : 'are'} computed with that person (PD-16 item 3).`);
      }
      const severity = noneInReview ? 'High' : 'Warning';
      issues.push({
        id: 'capital-gains.clients-unmatched:rollup:1', ruleId: 'capital-gains.clients-unmatched',
        scope: { kind: 'rows', sourceId: imp.sourceId, rows: [...outLots, ...joined].map((g) => g.at) },
        message: parts.join(' '), severity, blocksPublication: false, resolution: 'none', status: 'open', decision: 'D-036',
        count: out.length > 0 ? out.length : joined.length,
      });
    }
  }
  // C4-2: person-year entries bound to another statement file are never applied to anyone (counts only).
  const stale = inputs.personYear.filter((e) => isStalePersonInput(e, imp.sourceId)).length;
  if (stale > 0) {
    const one = stale === 1;
    issues.push({
      id: `${PERSON_INPUTS_STALE}:1`, ruleId: PERSON_INPUTS_STALE, scope: { kind: 'file', sourceId: imp.sourceId },
      message: `${plural(stale, 'person-year entry was', 'person-year entries were')} entered for another capital-gains statement file (a re-uploaded or reordered statement numbers its persons afresh), so ${one ? 'it is' : 'they are'} not applied to any person: the slab rate of ${one ? 'its person' : 'their persons'} is not set until the analyst enters it again for this file.`,
      severity: 'Warning', blocksPublication: false, resolution: 'none', status: 'open', decision: 'PD-16', count: stale,
    });
  }
  return { years, issues, refusals, audit };
}
