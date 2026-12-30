// covers: AC-20
// CR-0065: the Rebalancing Holding Sheet (C-28) draws its names in the SECOND column, 14 pt in under a class and 21 pt in for a
// holding. The fit rule counted an indent in the first column only and was told of none, so a name that filled its column was planned
// on one line and drawn on two: the table grew over its own footnote ("Amounts in ..."), seen at 16 and 17 rows. The fit is now told
// of the column. And a line could fill its cell: at 14 pt the head "% Allocation after the plan" was planned on three lines with
// nothing to spare and drawn on four, a line over the footnote again; and at 11 pt LibreOffice drew a name of 240 pt that had
// 0.75 pt to spare on two lines. The sheet now keeps room at the end of EVERY line (FitTableSpec.lineSlack): the fit's
// slack, or 0.6% of the line where that is more. Here: 14 to 20 rows, the longest name of every length from 20 to 60 characters.
// Every cell, counted with that room free, needs no more height than its row was planned with, so the table as it is drawn (a row
// grows to its tallest cell) ends inside the content area and the footnote under it is free. Invented names and figures.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOf } from './sheet-deck.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { layoutFindings, tableHeight } from '../../acceptance/deck-acceptance-checks.ts';
import { C28_ID, C28_NAME, c28Renderer } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { CONTENT_AREA, FIT } from '../../../app/src/exports/pptx/fit.ts';
import { RB, type HoldSheetVM, type SheetRowVM } from '../../../app/src/views/rebalancing-after.ts';
import type { DeckSlide } from '../../../app/src/exports/pptx/deck-manifest.ts';
import type { Table } from '../../helpers/slide-inventory.ts';

const WORDS = ['Sample', 'Banking', 'and', 'Financial', 'Services', 'Opportunities', 'Fund', 'of', 'Emerging', 'Businesses', 'Regular', 'Growth'];
/** A made-up name of exactly `n` characters, of whole words and the start of one more. */
const nameOf = (n: number): string => { let s = ''; for (let i = 0; s.length < n; i++) s += `${s === '' ? '' : ' '}${WORDS[i % WORDS.length]}`; return s.slice(0, n).trimEnd(); };
const NAMES = ['Sample Large Cap Fund', 'Sample Flexi Cap Fund-Reg(G)', 'Sample Corporate Bond Fund', 'Sample Liquid Fund-Reg(G)', 'Sample Mid Cap Fund', 'Sample Value Fund-Reg(G)', 'Sample Gilt Fund'];
/** A sheet of `n` rows: two classes with a product under each, the holdings, the grand total; `longest` is the name of one holding. */
function sheet(n: number, longest: string): HoldSheetVM {
  const fig = (i: number, k: number): string => (((i * 7 + k * 13) % 90) + 2.35).toFixed(2);
  const row = (level: SheetRowVM['level'], client: string, label: string, i: number, action: SheetRowVM['action'] = null): SheetRowVM => ({
    level, client, label, inv: fig(i, 1), cmv: fig(i, 2), alloc: `${fig(i, 3)}%`, prop: action === 'Exit' ? `-${fig(i, 4)}` : '0.00', reb: fig(i, 5), rebAlloc: `${fig(i, 6)}%`,
    dev: `${i % 3 === 0 ? '-' : '+'}${fig(i, 7)}%`, propNegative: action === 'Exit', devNegative: i % 3 === 0, action,
  });
  const items = n - 5, first = Math.ceil(items / 2);
  const holding = (i: number): SheetRowVM => row('item', '', i === 1 ? longest : NAMES[i % NAMES.length]!, i, i % 5 === 2 ? 'Exit' : i % 5 === 4 ? 'Top-Up' : null);
  const rows = [
    row('asset', 'Sample Member One', 'Equity', 1), row('product', '', 'Mutual Funds', 2), ...Array.from({ length: first }, (_x, i) => holding(i)),
    row('asset', 'Sample Member One', 'Debt', 3), row('product', '', 'Mutual Funds', 4), ...Array.from({ length: items - first }, (_x, i) => holding(first + i)),
    row('grand', '', 'Grand Total', 5),
  ];
  assert.equal(rows.length, n);
  return { unit: 'lakh', heads: RB.sheetHeads, rows, note: 'A made-up note of the plan.', warn: false, notes: [] };
}
const SLIDE = { id: C28_ID } as DeckSlide;
const drawn = (vm: HoldSheetVM) => deckOf((p) => c28Renderer(vm, cambria)(p, SLIDE, { logo: null, previewMarker: null }));
/** The widest line a cell holds when every line leaves room at its end: the fit's slack, or its share of the line where that is more
 * (a hundredth of a point is given back for the rounding of the widths as the file holds them). */
const room = (box: number): number => Math.min(box - FIT.slack, box / (1 + FIT.slackShare)) + 0.01;
/** The height a cell's text needs in its own box, with the margins it is written with. A line counts as fitting only where it leaves
 * that room: a line that fills its cell is drawn one line lower. */
function need(t: Table, r: number, c: number): number {
  const cell = t.rows[r]!.cells[c]!, size = Math.max(0, ...cell.runs.map((u) => u.size ?? 0));
  if (cell.text === '' || size === 0) return 0;
  const lines = cell.text.split('\n').reduce((k, line) => k + Math.max(1, cambria.lines(line, size, cell.runs.every((u) => u.bold), room(t.colW[c]! - cell.margins[1] - cell.margins[3]))), 0);
  return lines * size * FIT.leading + cell.margins[0] + cell.margins[2];
}

for (let n = 14; n <= 20; n++) {
  test(`${n} rows: no cell needs more than its row with room free at the end of every line, the table ends inside the content area, whatever the length of the longest name`, async () => {
    for (let chars = 20; chars <= 60; chars++) {
      const what = `${n} rows, a name of ${chars} characters`;
      const { inv, result } = await drawn(sheet(n, nameOf(chars)));
      assert.equal(result.pages, 1, what);
      const s = inv.slides[0]!, t = s.tables.find((x) => x.name === C28_NAME)!;
      assert.equal(t.rows.length, n + 1, what);
      // the names stand indented in the second column: 14 pt under a class, 21 pt for a holding
      assert.deepEqual([...new Set(t.rows.slice(1).map((r) => r.cells[1]!.margins[3]))].sort((a, b) => a - b), [FIT.margin[3], 14, 21], what);
      t.rows.forEach((r, i) => r.cells.forEach((_c, c) => assert.ok(need(t, i, c) <= r.h + 0.01, `${what}: row ${i}, column ${c} needs ${need(t, i, c).toFixed(1)} pt of ${r.h.toFixed(1)}`)));
      assert.ok(t.y + tableHeight(t) <= CONTENT_AREA.y + CONTENT_AREA.h + 0.01, `${what}: the table ends at ${(t.y + tableHeight(t)).toFixed(1)}`);
      assert.deepEqual(layoutFindings(s, C28_ID).filter((f) => f.check === 'cover' || f.check === 'area').map((f) => f.detail), [], what);
      assert.ok(/^Amounts in /.test(s.shapes.find((o) => o.name === 'chrome footnote')!.text), what);
    }
  });
}
