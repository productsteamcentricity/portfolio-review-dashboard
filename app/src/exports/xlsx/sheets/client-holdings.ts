// A client holdings sheet (architecture §14 sheet 11; parity row E-80; the legacy's per-client sheets,
// 08_exporters.js:1983-1990; M3b, NB-02): one per client, named after the client (KI-021, sheet-names.ts
// clientSheetNames), with the rows of section 5: asset classes, products and holdings, then the Grand Total.
// Every value is the engine's (engine/aggregate/holdings-sheet.ts, through the holdings view-model): money in the
// review's unit, percentages as percent numbers. A missing value is a blank cell with its status beside it, never a dash
// or a zero; a subtotal that counts only the holdings with an invested value says PARTIAL COVERAGE in its status
// column, so its total no longer reads as complete (KI-123 corrected), and the notes under the table give the counts
// (KI-006, KI-007), one blank row below the Grand Total, outside the filter (SheetSpec.tableRows).
// CR-0086: the notes on a row stand in words in its Note column, no symbol; and under the notes the small table "XIRR by category":
// Asset class | Category | Market value | XIRR | BMXIRR | XIRR Basis | Note, with notes of its own.
// Columns: Level | Instrument Name | Note | Distributor | Purchase Date | Invested Value | Invested Value Status |
// Current Market Value | Current Market Value Status | Unrealised Gain/Loss | Unrealised Gain/Loss Status | Allocation (%) |
// Allocation Status | XIRR (%) | XIRR Status | BMXIRR (%) | BMXIRR Status | XIRR Basis | Absolute Return (%) |
// Absolute Return Status.

import type { BuildContext } from '../overview-workbook.ts';
import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { HoldingsClientVM } from '../../../views/holdings.ts';
import { averagedSides, rowNoteWords } from '../../../views/holdings.ts';
import { noteWords } from '../../../views/note-mark.ts';
import type { HoldingsSheetRow } from '../../../engine/aggregate/holdings-sheet.ts';
import type { Value } from '../../../model/value.ts';
import { numCell, strCell, valueCells } from '../spec.ts';
import { fromCrore } from '../../../engine/units.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';

const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const DATE: StyleSpec = { fmt: 'date', align: 'right' };

const LEVEL_TEXT: Readonly<Record<HoldingsSheetRow['level'], string>> = { asset: 'Asset class', product: 'Product', item: 'Holding', grand: 'Grand Total' };
/** CR-0028: 'irr' on an asset or product row of several holdings is the XIRR of their pooled transactions (blank without the
 *  IRR file); on the Grand Total the client's figure from the IRR file ('IRR file'). */
const BASIS_TEXT: Readonly<Record<HoldingsSheetRow['xirrSource'], string>> = { holding: 'Base file', irr: 'Pooled transactions (IRR file)' };
const HOLDING_IRR_BASIS = 'IRR file';
/** CR-0085: a total row's averages. */
const AVERAGE_BASIS = 'Average by market value';
function basisText(r: HoldingsSheetRow): string {
  const own = r.holdingSource === 'irr-file' ? HOLDING_IRR_BASIS : BASIS_TEXT[r.xirrSource]; // W-186 (D213): a holding joined to its transactions
  if (r.xirrSource === 'irr' && r.xirr.kind === 'missing' && r.bmXirr.kind === 'missing') return ''; // no figure, no basis
  const sides = averagedSides(r);
  return sides === null ? own : sides === 'both' ? AVERAGE_BASIS : sides === 'XIRR' ? `XIRR: average; BMXIRR: ${own}` : `XIRR: ${own}; BMXIRR: average`;
}
/** Asset rows bold on grey, the Grand Total white bold on black (the overview's colour key). */
const ROW_STYLE: Readonly<Record<HoldingsSheetRow['level'], StyleSpec | undefined>> = {
  asset: { font: 'bold', fill: 'grey75' }, product: { font: 'bold' }, item: undefined, grand: { font: 'boldWhite', fill: 'ink' },
};

const opt = (s: string): CellSpec => (s === '' ? null : strCell(s));

export function clientHoldingsSheet(ctx: BuildContext, client: HoldingsClientVM, name: string): SheetSpec {
  const unit = ctx.input.vm.meta.unit;
  const money = (v: Value<number>): Value<number> => (v.kind === 'value' ? { ...v, v: fromCrore(v.v, unit) } : v);
  const rows: CellSpec[][] = [];
  const rowStyles: Array<StyleSpec | undefined> = [];
  client.sheet.rows.forEach((r, i) => {
    const vm = client.rows[i]!;
    const date: CellSpec = r.level === 'item' && r.purchaseDate && r.purchaseDate.kind === 'value' ? numCell(dayToExcelSerial(r.purchaseDate.v)) : null;
    rows.push([
      strCell(LEVEL_TEXT[r.level]), strCell(vm.name), opt(rowNoteWords(r, vm.markers)), opt(vm.distributor), date,
      ...valueCells(money(r.invested)),
      ...valueCells(money(r.cmv)),
      ...valueCells(money(r.gain)),
      ...valueCells(r.allocationPct),
      ...valueCells(r.xirr),
      ...valueCells(r.bmXirr),
      opt(basisText(r)),
      ...valueCells(r.absReturnPct),
    ]);
    rowStyles.push(ROW_STYLE[r.level]);
  });
  const tableRows = rows.length;
  const notes = [client.caption, ...client.notes];
  rows.push([]);
  rowStyles.push(undefined);
  for (const n of notes) {
    rows.push([strCell('Note'), strCell(noteWords(n))]);
    rowStyles.push(undefined);
  }
  const u = ctx.unitHeader;
  const line = (cells: CellSpec[], style?: StyleSpec): void => { rows.push(cells); rowStyles.push(style); };
  const cat = client.byCategory;
  line([]);
  line([strCell(cat.title)], { font: 'bold' });
  line([...cat.columns, 'XIRR Basis', 'Note'].map((h) => strCell(h)), { font: 'bold', fill: 'grey75' });
  client.sheet.categories.forEach(({ row }, i) => {
    const c = cat.rows[i]!, missing = (name: string, v: Value<number>): string => (v.kind === 'missing' ? `${name}: ${v.status}` : '');
    line([
      strCell(c.asset), strCell(c.category), valueCells(money(row.cmv), MONEY)[0], valueCells(row.xirr, PCT)[0], valueCells(row.bmXirr, PCT)[0], opt(basisText(row)),
      opt([rowNoteWords(row, c.kinds), missing('Market value', row.cmv), missing('XIRR', row.xirr), missing('BMXIRR', row.bmXirr)].filter((x) => x !== '').join('; ')),
    ]);
  });
  for (const n of cat.notes) line([strCell('Note'), strCell(noteWords(n))]);
  return {
    name,
    columns: [
      { header: 'Level', key: 'level', width: 12 },
      { header: 'Instrument Name', key: 'name', width: 46 },
      { header: 'Note', key: 'note', width: 34 },
      { header: 'Distributor', key: 'distributor', width: 22 },
      { header: 'Purchase Date', key: 'purchaseDate', width: 13, style: DATE },
      { header: `Invested Value ${u}`, key: 'invested', width: 16, style: MONEY },
      { header: 'Invested Value Status', key: 'investedStatus', width: 24 },
      { header: `Current Market Value ${u}`, key: 'cmv', width: 18, style: MONEY },
      { header: 'Current Market Value Status', key: 'cmvStatus', width: 24 },
      { header: `Unrealised Gain/Loss ${u}`, key: 'gain', width: 17, style: MONEY },
      { header: 'Unrealised Gain/Loss Status', key: 'gainStatus', width: 25 },
      { header: 'Allocation (%)', key: 'allocation', width: 13, style: PCT },
      { header: 'Allocation Status', key: 'allocationStatus', width: 24 },
      { header: 'XIRR (%)', key: 'xirr', width: 10, style: PCT },
      { header: 'XIRR Status', key: 'xirrStatus', width: 24 },
      { header: 'BMXIRR (%)', key: 'bmXirr', width: 10, style: PCT },
      { header: 'BMXIRR Status', key: 'bmXirrStatus', width: 24 },
      { header: 'XIRR Basis', key: 'xirrBasis', width: 24 },
      { header: 'Absolute Return (%)', key: 'absReturn', width: 13, style: PCT },
      { header: 'Absolute Return Status', key: 'absReturnStatus', width: 24 },
    ],
    rows,
    rowStyles,
    freeze: { rows: 1, cols: 2 },
    filter: true,
    tableRows,
    conditional: [{ kind: 'negative-red', columns: ['invested', 'cmv', 'gain', 'xirr', 'bmXirr', 'absReturn'] }],
  };
}
