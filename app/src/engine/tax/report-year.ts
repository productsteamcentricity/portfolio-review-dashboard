// CR-0069 (W-297): one financial year of the capital gains report per tax person, as section 7, the workbook and the deck
// show it: the gains and the losses already realised by term, the annual exemption they have used and what is left of it,
// and the tax on them. Every figure is the tax engine's (review-tax.ts `statement`: realised.ts places each row in a term,
// rollup.ts sets losses off, applies the exemption and works the tax); here the rows of a person are only added up by term,
// and the persons of the review for the family. The term is the law's as the rule table gives it, not the report's split.
//
// A gain is the report's Sell Amount less its Invested Value. A merger of schemes is no sale for tax and is in no line here.
// While a question about repeated rows of the year is open every figure is INSUFFICIENT EVIDENCE; a row whose gain is not
// known makes its line PARTIAL; a row whose term is not known is in the net figure only, and counted (`noTerm`). No rate is
// assumed: without the slab rate or the surcharge rate the engine's figures say so. Rupees, unrounded. Pure.

import { taxPersonKey, type CgImport } from '../../ingest/capital-gains.ts';
import type { ClientId } from '../../model/ids.ts';
import type { FyStart } from '../../model/tax.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import type { ReviewTaxStatement } from './review-tax.ts';
import { NO_PERSON, type RollupPersonYear } from './rollup.ts';
import { surchargeCapFor, TAX_RULES_V1, type SurchargeCategory, type TaxRuleTable } from './rules.ts';
import type { TaxLot } from './types.ts';

/** The gains and the losses of one term, apart; a loss is a number below 0. */
export type TermSplit = { gain: Value<number>; loss: Value<number> };
/** The tax of a person-year. `beforeSurcharge`: the total leaves the surcharge out, as no rate of it is entered. */
export type YearTax = { tax: Value<number>; surcharge: Value<number>; cess: Value<number>; total: Value<number>; beforeSurcharge: boolean };

export type ReportYearPerson = {
  /** The tax person of the report (rollup.ts `personKey`). */
  key: string;
  /** The investors of the review the person is (more than one when two names share a PAN); none outside the review. */
  clients: ClientId[];
  label: string;
  inReview: boolean;
  short: TermSplit;
  long: TermSplit;
  /** The rows whose term is not known: how many, and their gain (in `py.realised`, in no line by term). */
  noTerm: { rows: number; gain: Value<number> };
  /** The year's exemption less what these gains have used of it. */
  exemptionLeft: Value<number>;
  /** The engine's estimate; on a tax of nil the surcharge is nil and no rate is asked for. */
  tax: YearTax;
  /** The engine's record of the year: realised, exemption, buckets, unabsorbed losses, the report's own split, coverage. */
  py: RollupPersonYear;
};

export type ReportYearSum = {
  persons: number;
  short: TermSplit; long: TermSplit; realised: Value<number>;
  exemptionUsed: Value<number>;
  tax: YearTax;
};

/** What the engine marked on the rows of the review's persons (realised.ts): a class taken by default, a row left out of
 * the tax ("no-tax:" and its reason), a sale inside a lock-in; with the rows and their schemes. */
export type YearMark = { id: string; rows: number; schemes: string[] };

export type ReportYear = {
  fy: FyStart;
  /** The persons in the order of their rows: those of the review first. */
  persons: ReportYearPerson[];
  /** The persons of the review added up, each worked alone; null without one. */
  family: ReportYearSum | null;
  marks: YearMark[];
  /** True while a question about repeated rows of the year is open. */
  insufficient: boolean;
};

const PROV = { sources: [], method: 'the rows of the capital gains report added up by term (engine/tax/report-year.ts)' };
const REPEATS = 'rows of the report are written more than once and the question about them is not answered';
export const NO_SURCHARGE_RATE = 'no surcharge rate is entered';

type Part = { sum: number; known: number; unknown: number };
const part = (): Part => ({ sum: 0, known: 0, unknown: 0 });
const add = (p: Part, v: Value<number>): void => { if (v.kind === 'value') { p.sum += v.v; p.known++; } else p.unknown++; };
function valueOf(p: Part, insufficient: boolean): Value<number> {
  if (insufficient) return missing(STATUS.INSUFFICIENT_EVIDENCE, REPEATS, PROV);
  if (p.unknown === 0) return present(p.sum, 'inr', PROV);
  if (p.known === 0) return missing(STATUS.NOT_AVAILABLE, 'the gain of these rows is not known', PROV);
  return present(p.sum, 'inr', PROV, { coverage: p.known / (p.known + p.unknown) });
}

/** Values added up: one not known makes the sum PARTIAL, all of them missing; a year waiting for an answer is waiting. */
function addUp(values: readonly Value<number>[]): Value<number> {
  const wait = values.find((v) => v.kind === 'missing' && v.status === STATUS.INSUFFICIENT_EVIDENCE);
  if (wait) return wait;
  const known = values.flatMap((v) => (v.kind === 'value' ? [v] : []));
  if (known.length === 0) return values[0] ?? missing(STATUS.NOT_APPLICABLE, 'no investor of the review', PROV);
  const covered = known.reduce((a, v) => a + (v.coverage ?? 1), 0) / values.length;
  return present(known.reduce((a, v) => a + v.v, 0), 'inr', PROV, covered < 1 ? { coverage: covered } : undefined);
}

const nil = (v: Value<number>): boolean => v.kind === 'value' && v.coverage === undefined && v.v === 0;

/** A person's gains of the year after its own set-off and before the exemption, rupees: what the year's income holds of them, and so
 * what a surcharge band is read at (D508). Long-term losses meet long-term gains alone, then short-term ones any gain: the total does
 * not depend on the order of the gains, so it is known while the slab rate is not. A row without a known gain and a gain outside the
 * tax are not in it. Null while a question about repeated rows is open. */
export function gainsAfterSetOff(py: Pick<RollupPersonYear, 'buckets' | 'insufficientEvidence'>): number | null {
  if (py.insufficientEvidence) return null;
  const by = { long: { gain: 0, loss: 0 }, short: { gain: 0, loss: 0 } };
  for (const b of py.buckets) {
    if (b.gain.kind !== 'value') return null;
    const t = by[b.term === 'long' ? 'long' : 'short'];
    t.gain += b.gain.v; t.loss += b.loss ?? 0;
  }
  const long = Math.max(by.long.gain - by.long.loss, 0);
  return Math.max(long + by.short.gain - by.short.loss, 0);
}

/** A person's tax of the year before surcharge and cess, rupees, by what the law does with the surcharge on it: `capped`, held to the
 * cap for capital gains, and `open`, not held (a gain at the slab rate). */
export type TaxBySurcharge = { capped: number; open: number };
/** The tax of the year so split, for what a higher band adds to it; null where it is not known WHOLE: a question about repeated rows,
 * a gain at a slab rate not entered, a row the tax leaves out, or a rule of the year still to be confirmed. */
export function taxBySurcharge(py: Pick<RollupPersonYear, 'buckets' | 'estimate' | 'fy'>, table: TaxRuleTable = TAX_RULES_V1): TaxBySurcharge | null {
  const whole = py.estimate.tax;
  if (whole.kind !== 'value' || whole.coverage !== undefined) return null;
  const out: TaxBySurcharge = { capped: 0, open: 0 };
  for (const b of py.buckets) {
    const cap = surchargeCapFor(table, py.fy, (b.surchargeCategory ?? 'slab') as SurchargeCategory).status;
    if (b.tax === null || (cap !== 'capped' && cap !== 'not-capped')) return null;
    out[cap === 'capped' ? 'capped' : 'open'] += b.tax;
  }
  return out;
}

/** A person's gains of the year at the slab rate, rupees, after set-off: those no cap on the surcharge holds, and the only ones the bands above
 * the cap are read at (rules.ts SURCHARGE_BANDS; D549). 0 where the tax on them is nil (a slab rate of 0 entered: no band adds to it). Null
 * where they are not known WHOLE: a question about repeated rows, a row the tax leaves out, a loss that can meet other gains too and waits for the slab rate. */
export function slabRateGain(py: Pick<RollupPersonYear, 'buckets' | 'fy' | 'insufficientEvidence' | 'coverage'>, table: TaxRuleTable = TAX_RULES_V1): number | null {
  if (py.insufficientEvidence || py.coverage.lotsNotComputed > 0) return null;
  const capOf = (b: RollupPersonYear['buckets'][number]) => surchargeCapFor(table, py.fy, (b.surchargeCategory ?? 'slab') as SurchargeCategory).status;
  const gaining = py.buckets.filter((b) => b.gain.kind !== 'value' || b.gain.v > 0);
  // every gain of the year is at the slab rate: a loss can meet no other, so what it leaves is known without the rate
  if (gaining.length > 0 && gaining.every((b) => capOf(b) === 'not-capped' && b.tax === null && b.term === 'short')) return gainsAfterSetOff(py);
  let sum = 0, taxed = false;
  for (const b of py.buckets) {
    const cap = capOf(b);
    if (cap === 'capped') continue;
    if (cap !== 'not-capped' || b.taxable.kind !== 'value' || b.taxable.coverage !== undefined) return null;
    sum += b.taxable.v;
    taxed ||= b.tax === null || b.tax > 0;
  }
  return taxed ? sum : 0;
}

/** The review's investors behind each tax person of the report, over all its rows (as the roll-up joins them, by PAN). */
function clientsOf(imp: CgImport): Map<string, ClientId[]> {
  const out = new Map<string, ClientId[]>();
  for (const l of imp.lots) {
    if (!l.inReview || l.clientId === null) continue;
    const key = taxPersonKey(l.taxPerson) ?? NO_PERSON;
    const list = out.get(key) ?? [];
    if (!list.includes(l.clientId)) list.push(l.clientId);
    out.set(key, list);
  }
  return out;
}

function personOf(py: RollupPersonYear, lots: ReadonlyMap<number, TaxLot>, clients: ReadonlyMap<string, ClientId[]>): ReportYearPerson {
  const wait = py.insufficientEvidence;
  const sums = { sg: part(), sl: part(), lg: part(), ll: part(), none: part() };
  for (const i of py.lots) {
    const g = lots.get(i);
    if (!g) continue;
    const v = g.realisedCounted;
    // a merger's gain is on the engine's own line, but for the part it still counts (units a fund house reset, by answer)
    if (g.lotClass === 'non-taxable-transfer') { if (v.kind === 'value' && v.v !== 0) add(sums.none, v); continue; }
    if (g.term.kind !== 'value') { add(sums.none, v); continue; }
    const long = g.term.v === 'long';
    if (v.kind === 'value') add(v.v < 0 ? (long ? sums.ll : sums.sl) : (long ? sums.lg : sums.sg), v);
    // a gain not known could be either: both lines of the term are PARTIAL
    else { add(long ? sums.lg : sums.sg, v); add(long ? sums.ll : sums.sl, v); }
  }
  const limit = py.exemption.limit, used = py.exemption.applied, e = py.estimate;
  return {
    key: py.personKey, clients: py.inReview ? clients.get(py.personKey) ?? [] : [], label: py.personLabel, inReview: py.inReview,
    short: { gain: valueOf(sums.sg, wait), loss: valueOf(sums.sl, wait) }, long: { gain: valueOf(sums.lg, wait), loss: valueOf(sums.ll, wait) },
    noTerm: { rows: sums.none.known + sums.none.unknown, gain: valueOf(sums.none, wait) },
    exemptionLeft: limit.kind === 'missing' ? limit : used.kind === 'missing' ? used
      : present(Math.max(0, limit.v - used.v), 'inr', PROV, used.coverage === undefined ? undefined : { coverage: used.coverage }),
    tax: nil(e.tax) ? { tax: e.tax, surcharge: present(0, 'inr', PROV), cess: e.cess, total: e.total, beforeSurcharge: false }
      : { tax: e.tax, surcharge: e.surcharge, cess: e.cess, total: e.total, beforeSurcharge: e.beforeSurcharge },
    py,
  };
}

function marksOf(persons: readonly ReportYearPerson[], lots: ReadonlyMap<number, TaxLot>): YearMark[] {
  const out = new Map<string, YearMark>();
  for (const i of persons.flatMap((p) => p.py.lots)) {
    const g = lots.get(i);
    if (!g) continue;
    for (const id of new Set([...g.flags, ...(g.notComputed === null ? [] : [`no-tax:${g.notComputedDetail ?? g.notComputed}`])])) {
      const m = out.get(id) ?? { id, rows: 0, schemes: [] };
      m.rows++;
      if (!m.schemes.includes(g.schemeLabel)) m.schemes.push(g.schemeLabel);
      out.set(id, m);
    }
  }
  return [...out.values()];
}

/** The review's investors with a sale of the report in the year, up to the review's date. */
export function clientsOfYear(statement: Pick<ReviewTaxStatement, 'years'>, imp: CgImport, fy: FyStart): Set<ClientId> {
  const clients = clientsOf(imp);
  const y = statement.years.find((x) => x.fy === fy);
  return new Set((y?.persons ?? []).flatMap((p) => (p.inReview ? clients.get(p.personKey) ?? [] : [])));
}

/**
 * The year of the report, or null when no sale of the report up to the review's date falls in it. `client`: one investor of
 * the review only (null: the rows that name nobody), whose sum `family` then is.
 */
export function reportYearOf(statement: Pick<ReviewTaxStatement, 'years' | 'realised'>, imp: CgImport, fy: FyStart, client?: ClientId | null): ReportYear | null {
  const y = statement.years.find((x) => x.fy === fy);
  if (!y) return null;
  const lots = new Map(statement.realised.gains.map((g) => [g.lotIndex, g]));
  const clients = clientsOf(imp);
  const persons = y.persons.map((p) => personOf(p, lots, clients))
    .filter((p) => (client === undefined ? true : client === null ? p.key === NO_PERSON : p.clients.includes(client)))
    .sort((a, b) => Number(b.inReview) - Number(a.inReview));
  if (persons.length === 0) return null;
  const own = persons.filter((p) => p.inReview);
  const sum = (pick: (p: ReportYearPerson) => Value<number>): Value<number> => addUp(own.map(pick));
  // of the totals that are known: one that waits for the slab rate leaves nothing out of the sum
  const before = own.some((p) => p.tax.beforeSurcharge && p.tax.total.kind === 'value');
  return {
    fy, persons, insufficient: y.insufficientEvidence, marks: marksOf(own, lots),
    family: own.length === 0 ? null : {
      persons: own.length,
      short: { gain: sum((p) => p.short.gain), loss: sum((p) => p.short.loss) }, long: { gain: sum((p) => p.long.gain), loss: sum((p) => p.long.loss) },
      realised: sum((p) => p.py.realised), exemptionUsed: sum((p) => p.py.exemption.applied),
      tax: {
        tax: sum((p) => p.tax.tax), cess: sum((p) => p.tax.cess), total: sum((p) => p.tax.total), beforeSurcharge: before,
        // a sum of the surcharges entered only would read as the whole
        surcharge: before ? missing(STATUS.NOT_AVAILABLE, NO_SURCHARGE_RATE, PROV) : sum((p) => p.tax.surcharge),
      },
    },
  };
}
