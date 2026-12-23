// The merge of duplicate folios (E-02; D-041 point 2; KI-007, KI-113, KI-148): the arithmetic by which rows of one client,
// instrument, product and distributor become one holding. Moved here unchanged from ingest/base-file.ts (W-239), so that the
// new dashboard's reader and the current dashboard's insight adapter (insights/legacy-adapter.ts) import the one rule: a
// market value and an invested value summed only when every folio has one, the market-value-weighted XIRR, the earliest
// purchase date and the holding days that count to one date. Pure.

import type { DayNumber, MissingValue, Provenance, Value } from '../model/value.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from '../engine/value.ts';

/**
 * Sum of a field over every member, or missing when any member lacks it (KI-007, KI-113: never a partial sum).
 * `gap` is true when some members have the value and others do not: a merge gap (Holding.mergeGaps). When no member
 * has it the total is missing for the members' own reason, as for a single row (for units: a product priced in
 * rupees), and that is not a gap.
 */
export function sumAll<M>(members: M[], pick: (m: M) => Value<number>, unit: 'cr' | 'units', what: string,
  decision: string, prov: Provenance): { value: Value<number>; gap: boolean } {
  const vals = members.map(pick);
  const lacking = vals.filter((v): v is MissingValue => v.kind === 'missing');
  const first = lacking[0];
  if (first && lacking.length === vals.length) {
    return { value: missing(first.status, `every merged folio lacks ${what}: ${first.reason}`, prov), gap: false };
  }
  if (first) {
    return { value: missing(first.status, `a merged folio has no ${what} (${decision}): ${first.reason}`, prov), gap: true };
  }
  let s = 0;
  for (const v of vals) if (v.kind === 'value') s = s + v.v;
  return { value: present(s, unit, { ...prov, method: `sum of ${members.length} merged folios` }), gap: false };
}

/**
 * The legacy CMV-weighted XIRR of merged folios: weights over members that have the value and a non-zero market
 * value; when no member qualifies, the first member's value. Coverage records the market value without one.
 */
export function mergedXirr<M extends { cmv: Value<number> }>(members: M[], pick: (m: M) => Value<number>, total: number,
  prov: Provenance): Value<number> {
  let w = 0;
  let c = 0;
  for (const m of members) {
    const x = pick(m);
    if (x.kind === 'value' && m.cmv.kind === 'value' && m.cmv.v !== 0) { w += x.v * m.cmv.v; c += m.cmv.v; }
  }
  if (!(c > 0)) return pick(members[0]!);
  const coverage = total > 0 ? c / total : 1;
  const extra = coverage < 1 - 1e-12 && coverage >= 0 ? { coverage } : undefined;
  return present(w / c, 'pct', { ...prov, method: `market-value-weighted over ${members.length} merged folios` }, extra);
}

/** The merged holding days within a day of each other count to one date (D-041 point 2, the live page's tolerance). */
export const MERGED_DAYS_TOLERANCE = 1;

/**
 * The purchase date and holding days of merged folios (D-041 point 2, KI-141 on the live page, KI-148 here): the
 * earliest purchase date of the folios, whatever the row order (the first such folio on a tie). A folio's purchase
 * date plus its holding days is the date the file counts to. When every folio with holding days has a purchase date
 * and they count to one date (within a day), the holding days are the earliest folio's own figure, or, when it has
 * none, the days from its purchase date to the date the first such folio counts to. When no folio has a purchase
 * date, folios that all carry the same holding days keep that figure. Otherwise the holding days are blank, never one
 * folio's figure (`blank` true: the reader says so in a notice). No folio with holding days: blank, without a notice.
 */
export function mergedDateAndDays<M extends { purchaseDate: Value<DayNumber>; holdingDays: Value<number> }>(members: M[], prov: Provenance):
  { purchaseDate: Value<DayNumber>; holdingDays: Value<number>; blank: boolean } {
  const n = members.length;
  let earliest: { m: M; day: DayNumber } | null = null;
  for (const m of members) {
    if (m.purchaseDate.kind === 'value' && (earliest === null || m.purchaseDate.v < earliest.day)) earliest = { m, day: m.purchaseDate.v };
  }
  const purchaseDate: Value<DayNumber> = earliest === null ? members[0]!.purchaseDate
    : present(earliest.day, 'date', { ...prov, method: `the earliest purchase date of ${n} merged folios` });
  const withDays = members.filter((m) => m.holdingDays.kind === 'value');
  const daysOf = (m: M): number => (m.holdingDays.kind === 'value' ? m.holdingDays.v : Number.NaN);
  const blankDays = (why: string): Value<number> => missing(STATUS.INSUFFICIENT_EVIDENCE, `${why}`, prov);
  if (withDays.length === 0) {
    const first = members[0]!.holdingDays;
    const why = first.kind === 'missing' ? first.reason : 'blank';
    return { purchaseDate, holdingDays: missing(first.kind === 'missing' ? first.status : STATUS.NOT_AVAILABLE, `no merged folio has holding days: ${why}`, prov), blank: false };
  }
  if (earliest === null) {
    const same = withDays.length === n && withDays.every((m) => daysOf(m) === daysOf(withDays[0]!));
    if (same) {
      return { purchaseDate, holdingDays: present(daysOf(withDays[0]!), 'days', { ...prov, method: `the same holding days on ${n} merged folios without a purchase date` }), blank: false };
    }
    return { purchaseDate, holdingDays: blankDays('the merged folios have no purchase date and different holding days'), blank: true };
  }
  const counts = withDays.filter((m) => m.purchaseDate.kind === 'value')
    .map((m) => (m.purchaseDate.kind === 'value' ? m.purchaseDate.v : 0) + daysOf(m));
  if (counts.length === withDays.length && Math.max(...counts) - Math.min(...counts) <= MERGED_DAYS_TOLERANCE) {
    const own = earliest.m.holdingDays;
    const days = own.kind === 'value' ? own.v : counts[0]! - earliest.day;
    return {
      purchaseDate,
      holdingDays: present(days, 'days', { ...prov, method: own.kind === 'value'
        ? `the holding days of the earliest of ${n} merged folios, which count to one date`
        : `recomputed from the earliest purchase date of ${n} merged folios to the date they count to` }),
      blank: false,
    };
  }
  return { purchaseDate, holdingDays: blankDays('the holding days of the merged folios do not count to one date'), blank: true };
}
