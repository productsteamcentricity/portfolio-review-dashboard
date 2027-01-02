// W-191 (W184-3): the Proposed Funds sheet of a With Rebalancing workbook (the current dashboard's proposed-funds block of its
// Performance sheet, 08_exporters.js "PROPOSED FUNDS"), from the view-model slide C-23 draws (views/rebalancing-after-screen.ts
// proposedDeckVM): one row per group, fund and benchmark of each table, in the tables' order, each fund with the reference record
// it is matched to, whether the family holds it already and the money proposed; then the proposed funds with no performance
// record and why. Every figure is the view-model's text written as a number (percents as numbers in the percent format, money in
// the review's unit); a figure the view-model prints as a dash is a blank cell with its status in the Status column. No sheet
// when the plan proposes no fund (the caller passes none). A marked fund has its mark after its name, as on the screen, for the note that
// begins with it; the mark of a figure is not printed, so its note stands without one (CR-0077).
// Columns: Table | Group | Row | Name | Matched To | Already Held | Proposed Amount | Inception | AUM (Cr.) | 1M | 3M | 6M | 1Y |
// 2Y | 3Y | 5Y | 10Y | SI | Large | Mid | Small | Others | YTM | Avg Mat (yrs) | Mod Dur (yrs) | Status.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import type { Tenor } from '../../../engine/returns/performance.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import type { CellDisplay } from '../../../views/format.ts';
import { unitHeader } from '../../../views/format.ts';
import type { PerformanceRowVM } from '../../../views/performance.ts';
import { MCAP_HEADS } from '../../../views/performance.ts';
import { RB, type ProposedPerfVM } from '../../../views/rebalancing-after.ts';
import { noted, noteWords, withMark } from '../../../views/note-mark.ts';

export const PROPOSED_FUNDS_SHEET = SHEETS.proposedFunds;
export type ProposedFundsSheetInput = { proposed: ProposedPerfVM; unit: DisplayUnit };

const TENORS: readonly Tenor[] = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '10Y', 'SI'];
/** The scheme's facts after the returns, under the view-model's own heads (views/performance.ts). */
const FACTS = [...MCAP_HEADS, 'YTM', 'Avg Mat (yrs)', 'Mod Dur (yrs)'] as const;
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const FACT_STYLE: Readonly<Record<(typeof FACTS)[number], StyleSpec>> = { Large: PCT, Mid: PCT, Small: PCT, Others: PCT, YTM: PCT, 'Avg Mat (yrs)': NUM, 'Mod Dur (yrs)': NUM };
const ROW_KIND: Readonly<Record<PerformanceRowVM['kind'], string>> = { group: 'Group', fund: 'Fund', bench: 'Benchmark' };

/** The number a view-model text prints ("1,234.50", "-2.10%", "0.33 Crore"); null for a dash or no text. */
function numberOf(text: string): number | null {
  const m = /^-?[\d,]+(\.\d+)?/.exec(text.trim());
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}
const figure = (d: CellDisplay | undefined, style: StyleSpec): CellSpec => {
  const n = d ? numberOf(d.text) : null;
  return n === null ? null : numCell(n, style);
};

/** The sheet's heads, in the column order above. */
export function proposedFundsHeads(unit: DisplayUnit): string[] {
  return ['Table', 'Group', 'Row', 'Name', 'Matched To', 'Already Held', `Proposed Amount ${unitHeader(unit)}`, 'Inception', 'AUM (Cr.)', ...TENORS, ...FACTS, 'Status'];
}

/** The sheet's rows, each as long as the heads. */
export function proposedFundsRows(input: ProposedFundsSheetInput): CellSpec[][] {
  const { proposed } = input;
  const width = proposedFundsHeads(input.unit).length;
  const rows: CellSpec[][] = [];
  for (const b of proposed.vm?.buckets ?? []) {
    let group = '';
    for (const r of b.rows) {
      if (r.kind === 'group') { group = r.name; continue; }
      const row: CellSpec[] = new Array<CellSpec>(width).fill(null);
      row[0] = strCell(b.title); row[1] = group ? strCell(group) : null; row[2] = strCell(ROW_KIND[r.kind]); row[3] = strCell(r.kind === 'fund' ? withMark(r.name, r.marker) : r.name);
      const dashes: CellDisplay[] = [];
      const take = (d: CellDisplay | undefined): CellDisplay | undefined => { if (d && d.footnoteStatus !== null && numberOf(d.text) === null) dashes.push(d); return d; };
      b.cols.forEach((c) => { row[9 + TENORS.indexOf(c)] = figure(take(r.cells[c]), PCT); });
      if (r.kind === 'fund') {
        const a = proposed.amounts.get(r.name);
        row[4] = a?.matchedTo ? strCell(a.matchedTo) : null;
        row[5] = a ? strCell(a.existing ? 'Yes' : 'No') : null;
        row[6] = a ? figure({ text: a.text, marker: null, footnoteStatus: null, negative: false }, NUM) : null;
        b.leadHeads.forEach((h, i) => {
          const d = take(r.lead[i]);
          if (h === 'Inception') row[7] = d && d.footnoteStatus === null ? strCell(d.text) : null;
          else row[8] = figure(d, NUM);
        });
        b.tailHeads.forEach((h, i) => {
          const k = FACTS.indexOf(h as (typeof FACTS)[number]);
          if (k >= 0) row[9 + TENORS.length + k] = figure(take(r.tail[i]), FACT_STYLE[FACTS[k]!]);
        });
      }
      const statuses = [...new Set(dashes.map((d) => d.footnoteStatus as string))];
      row[width - 1] = statuses.length ? strCell(statuses.join('; ')) : null;
      rows.push(row);
    }
  }
  // CR-0079: the funds with no data, then those with returns on file whose kind no table carries
  for (const g of [
    { title: 'No performance data', why: RB.proposedNoData, list: proposed.noData.filter((u) => !u.onFile) },
    { title: RB.noTable, why: RB.proposedNoTable, list: proposed.noData.filter((u) => u.onFile) },
  ]) {
    if (g.list.length === 0) continue;
    if (rows.length > 0) rows.push([]);
    rows.push([strCell(`${g.title} (${g.list.length})`), strCell(g.why)]);
    for (const u of g.list) {
      const row: CellSpec[] = new Array<CellSpec>(width).fill(null);
      row[2] = strCell(g.title); row[3] = strCell(u.name);
      row[6] = figure({ text: u.text, marker: null, footnoteStatus: null, negative: false }, NUM);
      row[width - 1] = u.from ? strCell(`Proposed against ${u.from}`) : null;
      rows.push(row);
    }
  }
  const notes = [...(proposed.vm?.notes ?? []), ...(proposed.vm?.buckets ?? []).flatMap((b) => b.notes.map((n) => (n === noteWords(n) ? `${b.title}: ${n}` : noted(`${b.title}: ${noteWords(n)}`))))];
  if (notes.length > 0) { rows.push([]); for (const n of notes) rows.push([strCell('Note'), strCell(n)]); }
  return rows;
}

export function proposedFundsSheet(input: ProposedFundsSheetInput): SheetSpec {
  const heads = proposedFundsHeads(input.unit);
  const widths = [34, 26, 11, 50, 40, 9, 14, 12, 12, ...TENORS.map(() => 9), ...FACTS.map(() => 10), 30];
  return {
    name: PROPOSED_FUNDS_SHEET,
    columns: heads.map((header, i) => ({ header, key: `c${i}`, width: widths[i] ?? 10 })),
    rows: proposedFundsRows(input).map((r) => heads.map((_h, i) => r[i] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: false,
  };
}
