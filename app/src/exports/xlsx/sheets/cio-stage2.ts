// W-211 (CR-0020 stage 2; D257): the four supporting CIO pages in the workbook, one sheet each ("Fund Quality and Risk",
// "Cost Efficiency", "Debt Portfolio", "PMS and AIF"), after the two CIO page sheets. One model with the screen and the deck:
// the sheet is written from views/cio-stage2-vm.ts with the store's edits and ticks. Rows, in order:
//   - an Item row per sentence (its part, in the deck, the text as printed, the engine's text beside an edit, evidence class,
//     the test's plain name), then its Figure rows (each figure of the shared evidence panel in plain words, the value a real
//     number in its own cell, what it is read on, its source and the date its data is as of);
//   - per evidence table, EVERY column (not only the seven on screen): a Table row (its title), a Header row (the column
//     headers with their units), a Bases row (what each column is read on), then each row with numbers as numbers (a share
//     as a percent number, Crore as Crore, basis points as basis points), a "not read" cell as its reason code "[a]", and a
//     Reason row per code;
//   - per chart, its data as a small table: a Chart row (title and axes), then one row per point (label, x, y).
// The internal ids sit in one hidden column, for traceability only. No rank or score is ever written (D-026).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { MAX_CELL_TEXT } from '../xml.ts';
import { testNameOf, type CioState } from '../../../views/cio-pages-vm.ts';
import { cioStage2PageVM, headerOf, reasonsAbout, S2_NO_SLIDE, STAGE2_IDS, type CioStage2, type S2ItemVM } from '../../../views/cio-stage2-vm.ts';
import type { Stage2PageId } from '../../../insights/pages-stage2.ts';
import type { Cell, Column, EvidenceTable } from '../../../insights/pages-stage2-tables.ts';

export type CioStage2Export = CioStage2 | { why: string; fault?: string } | null;
export const S2_SHEET: Readonly<Record<Stage2PageId, string>> = { quality: SHEETS.cioQuality, cost: SHEETS.cioCost, debt: SHEETS.cioDebt, alternates: SHEETS.cioAlternates };
/** The most table columns any page has (the sheet's value columns). */
const VALUE_COLS = 16;

const NO_RANK = /\brank|\bscore/i;
const WRAP: StyleSpec = { wrap: true };
const PCT: StyleSpec = { fmt: 'pct' };
const MONEY: StyleSpec = { fmt: 'money' };
/** W-240 (V-207 F8): a text with a rank or score word loses only the sentences (or the parts between semicolons) that carry
 * it, figures and all, never the rest of the cell; a cell left with nothing is empty. */
export const withoutRank = (s: string): string => (NO_RANK.test(s) ? s.split(/(?<=[.?!;])\s+/).filter((p) => !NO_RANK.test(p)).join(' ') : s);
export const txt = (s: string | null | undefined): CellSpec => { const v = s === null || s === undefined ? '' : withoutRank(s); return v === '' ? null : strCell(v.slice(0, MAX_CELL_TEXT)); };

export const S2_HEADERS = { row: 'Row', section: 'Section', inDeck: 'In the Deck', text: 'Text as Printed', engine: 'Engine Text (when edited)', quality: 'Evidence Class', test: 'Test' } as const;
type Fixed = keyof typeof S2_HEADERS;
const FIXED: readonly Fixed[] = ['row', 'section', 'inDeck', 'text', 'engine', 'quality', 'test'];
export type Row = { fixed: Partial<Record<Fixed, CellSpec>>; values?: CellSpec[]; ids?: string };

/** A cell whose figure is not read; the Reason rows under the table say why, by its columns or rows (CR-0086: no code). */
export const NOT_READ = 'Not read';
export function reasonRows(t: EvidenceTable): Row[] {
  const reasons = t.reasons ?? [];
  const nameOf = (c: Cell | undefined): string => (c && 't' in c ? c.t : '');
  const who = reasonsAbout(reasons.map((r) => r.code), t.columns.map((c) => c.header), t.rows.map((r) => ({
    name: t.columns.map((c) => nameOf(r.cells[c.key])).find((x) => x !== '') ?? '', codes: t.columns.map((c) => { const x = r.cells[c.key]; return x && 'gap' in x ? x.code ?? undefined : undefined; }) })));
  return reasons.map((r, i) => ({ fixed: { row: strCell('Reason'), text: txt(`${NOT_READ}, ${who[i]!.replace('marked cells', () => 'cells')}: ${r.text}`) } }));
}

/** A table cell as a real cell: a number in the unit of its header (a share as a percent number), a text, or "Not read". */
export function valueCell(c: Cell | undefined, col: Column): CellSpec {
  if (!c) return null;
  if ('gap' in c) return strCell(NOT_READ);
  if ('t' in c) return txt(c.t);
  // W-240 (V-207 F8): a share as a percent number, its unit read from the model (a fraction is marked so), never guessed from
  // its printed text
  if (col.unit === '%') return numCell(c.of === 'fraction' ? c.n * 100 : c.n, PCT);
  if (col.unit === 'Rs Cr') return numCell(c.n, MONEY);
  return numCell(c.n);
}

/** W-232: exported for the stage-3 sheets (an item of any kind with the fields read here). */
export function itemRows(it: Pick<S2ItemVM, 'inDeck' | 'text' | 'edit' | 'generated' | 'tag' | 'testIds'> & { kind: string; evidence: Pick<S2ItemVM['evidence'], 'cells'> }, heading: string): Row[] {
  const out: Row[] = [{
    fixed: { row: strCell('Item'), section: strCell(heading), inDeck: strCell(it.inDeck ? 'Yes' : 'No'), text: txt(it.text), engine: it.edit ? txt(it.generated) : null,
      quality: it.tag ? strCell(it.tag) : it.kind === 'confirm' ? strCell('to confirm') : null, test: txt(it.testIds.map(testNameOf).join('; ')) },
    ids: it.testIds.join(' '),
  }];
  for (const c of it.evidence.cells) {
    const v: CellSpec = typeof c.value === 'number' ? (c.unit === 'pct' ? numCell(c.value, PCT) : c.unit === 'cr' ? numCell(c.value, MONEY) : numCell(c.value)) : txt(c.value);
    out.push({ fixed: { row: strCell('Figure'), text: txt(c.label), test: txt(testNameOf(c.testId)) }, values: [v, txt(c.base), txt(c.source), txt(c.asOf)], ids: `${c.testId} ${c.id}` });
  }
  return out;
}

/** One page's sheet. */
export function cioStage2Sheet(x: CioStage2Export, st: CioState, page: Stage2PageId, scopeLabel: string): SheetSpec {
  const rows: Row[] = [{ fixed: { row: strCell('Note'), text: strCell(`Scope: ${scopeLabel}`) } }];
  if (!x || 'why' in x) rows.push({ fixed: { row: strCell('Note'), text: strCell(x ? x.why : 'The supporting CIO pages were not computed for this review.') } });
  else {
    const vm = cioStage2PageVM(x, page, st);
    rows.push({ fixed: { row: strCell('Note'), text: txt(vm.purpose) } });
    for (const s of vm.sections) for (const it of s.items) rows.push(...itemRows(S2_NO_SLIDE.includes(page) ? { ...it, inDeck: false } : it, s.heading));
    // W-226 (V-201 follow-up): the pointer to the tracking table, when an index-fund reading is left out or shortened
    if (vm.pointer) rows.push({ fixed: { row: strCell('Note'), text: txt(vm.pointer) } });
    for (const t of vm.fullTables) {
      const cols = t.columns;
      rows.push({ fixed: { row: strCell('Table'), text: txt(t.title) }, ids: t.id });
      rows.push({ fixed: { row: strCell('Header') }, values: cols.map((c) => strCell(headerOf(c))) });
      rows.push({ fixed: { row: strCell('Bases') }, values: cols.map((c) => txt(c.base)) });
      for (const r of t.rows) rows.push({ fixed: { row: strCell(r.kind === 'total' ? 'Total' : r.kind === 'line' ? 'Line' : 'Row') }, values: cols.map((c) => valueCell(r.cells[c.key], c)) });
      rows.push(...reasonRows(t));
    }
    for (const c of vm.chartData) {
      rows.push({ fixed: { row: strCell('Chart'), text: txt(`${c.title}: ${c.x.label} (${c.x.unit}) against ${c.y.label} (${c.y.unit})`) }, values: [strCell('Label'), strCell(c.kind === 'scatter' ? c.x.label : 'Series'), strCell(c.y.label)], ids: c.id });
      for (const s of c.series) for (const p of s.points) rows.push({ fixed: { row: strCell('Point') }, values: [txt(p.label), c.kind === 'scatter' && p.x !== undefined ? numCell(p.x) : txt(s.name), numCell(p.y)] });
      if (c.leftOut) rows.push({ fixed: { row: strCell('Note'), text: txt(`Left out of the chart: ${c.leftOut}.`) } });
    }
  }
  const H = S2_HEADERS;
  const WIDE: Partial<Record<Fixed, number>> = { text: 70, engine: 60, test: 30, section: 22 };
  return {
    name: S2_SHEET[page],
    columns: [
      ...FIXED.map((k) => ({ header: H[k], key: k, width: WIDE[k] ?? 12, ...(k === 'text' || k === 'engine' ? { style: WRAP } : {}) })),
      ...Array.from({ length: VALUE_COLS }, (_, i) => ({ header: `Column ${i + 1}`, key: `v${i + 1}`, width: 18 })),
      { header: 'Internal ID', key: 'ids', width: 14, hidden: true },
    ],
    rows: rows.map((r) => [...FIXED.map((k) => r.fixed[k] ?? null), ...Array.from({ length: VALUE_COLS }, (_, i) => r.values?.[i] ?? null), r.ids ? strCell(r.ids) : null]),
    freeze: { rows: 1, cols: 0 },
    filter: false,
  };
}

export const cioStage2Sheets = (x: CioStage2Export, st: CioState, scopeLabel: string): SheetSpec[] => STAGE2_IDS.map((p) => cioStage2Sheet(x, st, p, scopeLabel));

/** The Audit Log's line for the four pages: items, edits, items out of the deck, per page. */
export function cioStage2AuditLine(x: CioStage2Export, st: CioState, scopeLabel: string): { summary: string; detail: string } | null {
  // W-240: pages that could not be drawn are a line too, the fault in its detail (as the stage 3 pages' line)
  if (x && 'why' in x) return x.fault ? { summary: `CIO supporting pages not written: ${x.why}`, detail: `scope=${scopeLabel}; fault=${x.fault}` } : null;
  if (!x) return null;
  const parts = STAGE2_IDS.map((p) => {
    const vm = cioStage2PageVM(x, p, st);
    const items = vm.sections.flatMap((s) => s.items);
    return `${vm.title} ${items.length} items, ${items.filter((i) => i.edit !== null).length} edited, ${S2_NO_SLIDE.includes(p) ? 'no slide in the deck' : `${items.filter((i) => !i.inDeck).length} not in the deck`}`;
  });
  return { summary: `CIO supporting pages written: ${parts.join('; ')}`, detail: `scope=${scopeLabel}` };
}

export const CIO_STAGE2_READ_ME = 'Fund Quality and Risk, Cost Efficiency, Debt Portfolio and PMS and AIF: the four supporting CIO pages, as the CIO reading '
  + 'blocks of sections 4, 5 and 9 print them, the last three also as slides C-47 to C-49 (the analyst\'s edit in place of the engine\'s text, the engine\'s text beside it, '
  + 'and whether each item is in the deck), each item\'s figures in plain words, then every column of each evidence table with numbers as numbers, '
  + 'a header row with the units, a bases row, the reason behind each code, and the data of the page\'s chart.';
