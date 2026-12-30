// CR-0069 (W-297; U-72): the financial year of the capital gains report that section 7 shows. The review's own year first
// (the year its date falls in), when the report holds a sale in it; else the last year the report covers before it, and a
// line says so. The analyst picks another in place. Sales after the review's date are in no figure, so a year that starts
// after it is no choice. Pure.

import type { DayNumber } from '../model/value.ts';
import { financialYearOf } from '../ingest/capital-gains.ts';
import { reportYears, type ReportSale } from '../engine/tax/sales-check.ts';
import { formatDay, ymdToDay } from '../engine/dates.ts';

export type CgYear = {
  /** The start year, and the label ("FY 2025-26", "Tax year 2026-27"). */
  fy: number;
  label: string;
  /** True for the year of the review: the one whose exemption the harvest uses. */
  own: boolean;
  /** "Tax year 2026-27, to 30 Sep 2026" while the year of the review is not over; else the label. */
  period: string;
  /** The years to pick from, newest first. */
  options: Array<{ fy: number; label: string }>;
  /** Why another year than the review's is shown, before the analyst has picked one; else null. */
  note: string | null;
};

/** A financial year in words, by its start: "FY 2025-26", "Tax year 2026-27". */
export const taxYearLabel = (fy: number): string => financialYearOf(ymdToDay(fy, 4, 1)!).label;
const labelOf = taxYearLabel;

export function cgYearOf(sales: readonly Pick<ReportSale, 'fy' | 'fyLabel' | 'day'>[], asOnDay: DayNumber, picked: number | null): CgYear {
  const own = financialYearOf(asOnDay).start;
  const held = reportYears(sales.filter((s) => s.day <= asOnDay)).map((y) => y.fy);
  const years = [...new Set([own, ...held])].sort((a, b) => b - a);
  const first = held.includes(own) ? own : held[0] ?? own;
  const chosen = picked !== null && years.includes(picked);
  const fy = chosen ? picked : first;
  const over = ymdToDay(fy + 1, 3, 31)! <= asOnDay;
  return {
    fy, label: labelOf(fy), own: fy === own, period: over ? labelOf(fy) : `${labelOf(fy)}, to ${formatDay(asOnDay)}`,
    options: years.map((y) => ({ fy: y, label: labelOf(y) })),
    note: !chosen && fy !== own ? `The report holds no sale in ${labelOf(own)}, the year of this review: ${labelOf(fy)}, the last year it covers, is shown.` : null,
  };
}
