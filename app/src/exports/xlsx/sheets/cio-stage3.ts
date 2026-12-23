// W-232 (CR-0020 stage 3): the four stage-3 CIO pages in the workbook, one sheet each ("Economic Look-through", "Liquidity and
// Cash Flow", "Discussion Points", "Data and Methodology"), after the four supporting page sheets. One model with the screen
// and the deck: each sheet is written from views/cio-stage3-vm.ts with the store's edits and ticks, in the rows of the stage-2
// sheets (cio-stage2.ts):
//   - an Item row per sentence (its part, in the deck, the text as printed, the engine's text beside an edit, evidence class,
//     the test's plain name), then, where the page data carries evidence, its Figure rows;
//   - on the discussion points sheet, an Item row per point too (its part "Points for the meeting, n" with its number, in the
//     deck, the text as printed, the engine's text beside an edit, its standing, the tests behind it), with its Figure rows;
//   - per evidence table, EVERY column: a Table row, a Header row with the units, a Bases row, then each row with numbers as
//     numbers (a share as a percent number, Crore as Crore), a "not read" cell as its reason code "[a]", and a Reason row per code;
//   - per chart, its data as a small table.
// The internal ids sit in one hidden column, for traceability only. No rank or score is ever written (D-026).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import type { CioState } from '../../../views/cio-pages-vm.ts';
import { headerOf } from '../../../views/cio-stage2-vm.ts';
import { cioStage3PageVM, isNotANumber, S3_POINTS_HEADING, STAGE3_IDS, type CioStage3, type S3ItemVM } from '../../../views/cio-stage3-vm.ts';
import type { Stage3PageId } from '../../../insights/pages-stage3.ts';
import { numCell } from '../spec.ts';
import { itemRows, S2_HEADERS, txt, valueCell, type Row } from './cio-stage2.ts';

export type CioStage3Export = CioStage3 | { why: string; fault?: string } | null;
export const S3_SHEET: Readonly<Record<Stage3PageId, string>> = { lookthrough: SHEETS.cioLookthrough, liquidity: SHEETS.cioLiquidity, points: SHEETS.cioPoints, methodology: SHEETS.cioMethodology };
/** The most table columns any stage-3 page has (the sheet's value columns). */
const VALUE_COLS = 10;
const WRAP: StyleSpec = { wrap: true };
type Fixed = keyof typeof S2_HEADERS;
const FIXED: readonly Fixed[] = ['row', 'section', 'inDeck', 'text', 'engine', 'quality', 'test'];

/** An item's rows; an item without evidence on the page has no Figure rows (its panel is never built). */
function rowsOf(it: S3ItemVM, heading: string): Row[] {
  const base = { inDeck: it.inDeck, text: it.text, edit: it.edit, generated: it.generated, tag: it.tag, testIds: it.testIds, kind: it.kind };
  const rows = itemRows({ ...base, evidence: it.hasEvidence ? it.evidence : { cells: [] } }, heading);
  if (it.n !== undefined) rows[0] = { ...rows[0]!, fixed: { ...rows[0]!.fixed, section: strCell(`${heading}, ${it.n}`) } };
  return rows;
}

/** One page's sheet. */
export function cioStage3Sheet(x: CioStage3Export, st: CioState, page: Stage3PageId, scopeLabel: string): SheetSpec {
  const rows: Row[] = [{ fixed: { row: strCell('Note'), text: strCell(`Scope: ${scopeLabel}`) } }];
  if (!x || 'why' in x) rows.push({ fixed: { row: strCell('Note'), text: strCell(x ? x.why : 'The stage 3 CIO pages were not computed for this review.') } });
  else {
    const vm = cioStage3PageVM(x, page, st);
    rows.push({ fixed: { row: strCell('Note'), text: txt(vm.purpose) } });
    for (const s of vm.sections) for (const it of s.items) rows.push(...rowsOf(it, s.heading));
    for (const it of vm.points) rows.push(...rowsOf(it, S3_POINTS_HEADING));
    for (const t of vm.fullTables) {
      const cols = t.columns;
      rows.push({ fixed: { row: strCell('Table'), text: txt(t.title) }, ids: t.id });
      rows.push({ fixed: { row: strCell('Header') }, values: cols.map((c) => strCell(headerOf(c))) });
      rows.push({ fixed: { row: strCell('Bases') }, values: cols.map((c) => txt(c.base)) });
      for (const r of t.rows) rows.push({ fixed: { row: strCell(r.kind === 'total' ? 'Total' : r.kind === 'line' ? 'Line' : 'Row') }, values: cols.map((c) => (isNotANumber(r.cells[c.key]) ? null : valueCell(r.cells[c.key], c))) });
      for (const r of t.reasons ?? []) rows.push({ fixed: { row: strCell('Reason'), text: txt(`[${r.code}] ${r.text}`) } });
    }
    for (const c of vm.chartData) {
      rows.push({ fixed: { row: strCell('Chart'), text: txt(`${c.title}: ${c.x.label} (${c.x.unit}) against ${c.y.label} (${c.y.unit})`) }, values: [strCell('Label'), strCell('Series'), strCell(c.y.label)], ids: c.id });
      for (const s of c.series) for (const p of s.points) rows.push({ fixed: { row: strCell('Point') }, values: [txt(p.label), txt(s.name), Number.isFinite(p.y) ? numCell(p.y) : null] });
      if (c.leftOut) rows.push({ fixed: { row: strCell('Note'), text: txt(`Left out of the chart: ${c.leftOut}.`) } });
    }
  }
  const WIDE: Partial<Record<Fixed, number>> = { text: 70, engine: 60, test: 30, section: 22 };
  return {
    name: S3_SHEET[page],
    columns: [
      ...FIXED.map((k) => ({ header: S2_HEADERS[k], key: k, width: WIDE[k] ?? 12, ...(k === 'text' || k === 'engine' ? { style: WRAP } : {}) })),
      ...Array.from({ length: VALUE_COLS }, (_, i) => ({ header: `Column ${i + 1}`, key: `v${i + 1}`, width: 18 })),
      { header: 'Internal ID', key: 'ids', width: 14, hidden: true },
    ],
    rows: rows.map((r): CellSpec[] => [...FIXED.map((k) => r.fixed[k] ?? null), ...Array.from({ length: VALUE_COLS }, (_, i) => r.values?.[i] ?? null), r.ids ? strCell(r.ids) : null]),
    freeze: { rows: 1, cols: 0 },
    filter: false,
  };
}

export const cioStage3Sheets = (x: CioStage3Export, st: CioState, scopeLabel: string): SheetSpec[] => STAGE3_IDS.map((p) => cioStage3Sheet(x, st, p, scopeLabel));

/** The Audit Log's line for the four pages: items (points included), edits, items out of the deck, per page. */
export function cioStage3AuditLine(x: CioStage3Export, st: CioState, scopeLabel: string): { summary: string; detail: string } | null {
  // W-238 (F10): pages that could not be drawn are a line too, the fault in its detail
  if (x && 'why' in x) return x.fault ? { summary: `CIO stage 3 pages not written: ${x.why}`, detail: `scope=${scopeLabel}; fault=${x.fault}` } : null;
  if (!x) return null;
  const parts = STAGE3_IDS.map((p) => {
    const vm = cioStage3PageVM(x, p, st);
    const items = [...vm.sections.flatMap((s) => s.items), ...vm.points];
    return `${vm.title} ${items.length} items, ${items.filter((i) => i.edit !== null).length} edited, ${items.filter((i) => !i.inDeck).length} not in the deck`;
  });
  return { summary: `CIO stage 3 pages written: ${parts.join('; ')}`, detail: `scope=${scopeLabel}` };
}

export const CIO_STAGE3_READ_ME = 'Economic Look-through, Liquidity and Cash Flow, Discussion Points and Data and Methodology: the four stage 3 CIO pages, as '
  + 'the CIO reading blocks of sections 3, 4, 5 and 9 and slides C-50 to C-53 print them (the analyst\'s edit in place of the engine\'s text, the engine\'s '
  + 'text beside it, and whether each item and each point is in the deck), the figures of the items and points that rest on a finding, then every column of '
  + 'each evidence table with numbers as numbers, a header row with the units, a bases row, the reason behind each code, and the data of the page\'s chart.';
