// CR-0069 (W-297; architecture §14 sheet 15; U-71, U-72): the sheet "Tax and Transactions", in a workbook made while a capital
// gains report is accepted. First the sales of the year shown on screen, one row each (investor, scheme and date), the
// differences first: what the check against the transactions (IRR) file says, both sides' units and amounts, the report's cost
// and gain, and the rows of each file. Under them the gains realised in the year for each investor, the exemption used and the
// indicative tax at the rates typed, how that tax is worked out, and what to confirm. The words are the screen's
// (views/sales-check-vm.ts, views/realised-vm.ts); the figures are the same ones as numbers, in rupees and in units. A figure
// that is not known is a blank cell with its reason beside it, never zero. The reader removes a PAN before anything is kept.
// Columns: Investor | Scheme | Sale Date | Result | Units, Report | Units, File | Units, Difference | Amount, Report (₹) |
// Amount, File (₹) | Amount, Difference (₹) | Amount, Difference (%) | Cost (₹) | Gain (₹) | Rows, Report | Rows, File | Note.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, statusOf, strCell } from '../spec.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import type { Figure } from '../../../views/overview-vm.ts';
import { whose, type RealisedRowVM, type RealisedVM } from '../../../views/realised-vm.ts';
import { SALES_LOAD, type SaleFiguresRow, type SalesCheckVM } from '../../../views/sales-check-vm.ts';

/** Its own constant, as REBALANCING_SHEET: the current dashboard's insights bundle carries sheet-names.ts and must stay as it is. */
export const TAX_TRANSACTIONS_SHEET = 'Tax and Transactions';
/** Why a workbook of an adviser's scope leaves the sheet out: the report names investors. */
export const LEFT_OUT_ADVISER = 'the capital gains report names investors, not advisers; make the workbook at family or client scope for it';
export type TaxTransactionsInput = { realised: RealisedVM; check: SalesCheckVM; sales: SaleFiguresRow[] } | { leftOut: string };

export const SIDES_NOTE = 'Report is the capital gains report and File the transactions (IRR) file; a difference is the report less the file, in percent of the larger amount.';
export const TAX_TRANSACTIONS_READ_ME = (period: string): string => `The sales of ${period} in the capital gains report, one row for each investor, scheme and date, checked against the transactions (IRR) `
  + 'file where one is loaded, the differences first; under them the gains realised in the year for each investor, the exemption used and the indicative tax. Units, and amounts in rupees.';

const DATE: StyleSpec = { fmt: 'date', align: 'right' };
const UNITS: StyleSpec = { fmt: 'units', align: 'right' };
const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const HEAD: StyleSpec = { font: 'boldWhite', fill: 'ink', align: 'left' };
const TOTAL: StyleSpec = { font: 'bold', fill: 'grey75' };
const BOLD: StyleSpec = { font: 'bold' };

const COLUMNS: SheetSpec['columns'] = [
  { header: 'Investor', key: 'investor', width: 28 }, { header: 'Scheme', key: 'scheme', width: 46 },
  { header: 'Sale Date', key: 'day', width: 13, style: DATE }, { header: 'Result', key: 'result', width: 34 },
  { header: 'Units, Report', key: 'unitsReport', width: 16, style: UNITS }, { header: 'Units, File', key: 'unitsFile', width: 16, style: UNITS },
  { header: 'Units, Difference', key: 'unitsDifference', width: 17, style: UNITS },
  { header: 'Amount, Report (\u20b9)', key: 'amountReport', width: 19, style: MONEY }, { header: 'Amount, File (\u20b9)', key: 'amountFile', width: 17, style: MONEY },
  { header: 'Amount, Difference (\u20b9)', key: 'amountDifference', width: 22, style: MONEY }, { header: 'Amount, Difference (%)', key: 'amountPct', width: 22, style: PCT },
  { header: 'Cost (\u20b9)', key: 'cost', width: 16, style: MONEY }, { header: 'Gain (\u20b9)', key: 'gain', width: 16, style: MONEY },
  { header: 'Rows, Report', key: 'rowsReport', width: 14 }, { header: 'Rows, File', key: 'rowsFile', width: 14 },
  { header: 'Note', key: 'note', width: 90 },
];
/** The headings of the two tables under the sales, in the same columns ("" for a column a table does not use). */
export const GAINS_HEADS = ['Investor', 'Rates Typed', '', 'Status', 'Short Term Gain', 'Short Term Loss', 'Long Term Gain', 'Long Term Loss', 'Net Gain', 'Exemption Used', 'Exemption Left', 'Tax', 'Surcharge', 'Cess', 'Total Tax', 'Note'] as const;
export const BUCKET_HEADS = ['Investor', 'Term and Rate', '', '', 'Gain', 'Losses Set Off', 'Exemption', 'Taxed', 'Tax'] as const;

const text = (s: string): CellSpec => (s === '' ? null : strCell(s));
/** A paragraph of the screen as its sentences, a row each: in one cell it would run far past the table. */
const sentences = (t: string): string[] => t.split('. ').map((s, i, all) => (i < all.length - 1 ? `${s}.` : s));
const rowsText = (rows: readonly number[] | undefined): CellSpec => (rows && rows.length ? strCell(rows.join(', ')) : null);

function saleCells(s: SaleFiguresRow): CellSpec[] {
  return [
    strCell(s.investor), strCell(s.scheme), numCell(dayToExcelSerial(s.day)), strCell(s.result),
    numCell(s.report?.units ?? null), numCell(s.file?.units ?? null), numCell(s.unitsDifference),
    numCell(s.report?.amount ?? null), numCell(s.file?.amount ?? null), numCell(s.amountDifference), numCell(s.amountDifferencePct),
    numCell(s.cost), numCell(s.gain), rowsText(s.report?.rows), rowsText(s.file?.rows), text(s.notes.join(' ')),
  ];
}

const REGIME = { old: 'old regime', new: 'new regime' } as const;
/** The rates the analyst typed for the investor: "Slab rate 30%; surcharge 15%; old regime". */
function ratesText(r: RealisedRowVM): string {
  const out = [
    ...(r.slab && r.slab.value !== null ? [`slab rate ${r.slab.value}%`] : []), ...(r.surchargeRate && r.surchargeRate.value !== null ? [`surcharge ${r.surchargeRate.value}%`] : []),
    ...(r.regime && r.regime.value !== null ? [REGIME[r.regime.value]] : []),
  ].join('; ');
  return out === '' ? (r.slab || r.surchargeRate ? 'None' : '') : `${out.charAt(0).toUpperCase()}${out.slice(1)}`;
}
/** What waits for a rate, in a sentence each. */
function rateNotes(r: RealisedRowVM): string[] {
  return [
    ...(r.slab && r.slab.value === null ? [`The tax and the exemption wait for the slab rate: ${r.slab.note}.`] : r.slab?.note ? [`The slab rate is ${r.slab.note}.`] : []),
    ...(r.surchargeRate && r.surchargeRate.value !== null && r.surchargeRate.note !== null ? [`The surcharge rate ${r.regime?.note ? 'waits for the tax regime' : `is ${r.surchargeRate.note}`}.`] : []),
  ];
}
type Sums = Pick<RealisedRowVM, 'investor' | 'shortGain' | 'shortLoss' | 'longGain' | 'longLoss' | 'net' | 'exemptionUsed' | 'tax' | 'surcharge' | 'cess' | 'total' | 'beforeSurcharge'> & { surchargeNotOf?: string[] };
const money = (f: Figure | null): CellSpec => numCell(f !== null && f.value.kind === 'value' ? f.value.v : null, MONEY);
function gainCells(r: Sums, rates: string, left: Figure | null, notes: readonly string[]): CellSpec[] {
  const figures = [r.shortGain, r.shortLoss, r.longGain, r.longLoss, r.net, r.exemptionUsed, left, r.tax, r.surcharge, r.cess, r.total];
  const part = figures.map((f) => (f !== null && f.value.kind === 'value' ? statusOf(f.value) : null)).filter((x): x is string => x !== null);
  const status = [...(r.beforeSurcharge && r.total.value.kind === 'value' ? [r.surchargeNotOf?.length ? `Tax before the surcharge of ${whose(r.surchargeNotOf)}` : 'Tax before surcharge'] : []), ...new Set(part)].join('; ');
  return [strCell(r.investor), text(rates), null, text(status), ...figures.map(money), text(notes.join(' '))];
}

/** The rows under the sales, and the style of those that have one. */
function gainsPart(vm: RealisedVM): Array<{ cells: CellSpec[]; style?: StyleSpec }> {
  const out: Array<{ cells: CellSpec[]; style?: StyleSpec }> = [];
  const line = (t: string, style?: StyleSpec): void => { out.push({ cells: [strCell(t, style)] }); };
  line(`${vm.title}, in rupees: ${vm.period}`, BOLD);
  line(vm.headline);
  if (vm.warning !== null) line(vm.warning);
  if (vm.rows.length + vm.outside.length > 0) {
    out.push({ cells: GAINS_HEADS.map(text), style: HEAD });
    for (const r of vm.rows) out.push({ cells: gainCells(r, ratesText(r), r.exemptionLeft, rateNotes(r)) });
    if (vm.total) out.push({ cells: gainCells(vm.total, '', null, []), style: TOTAL });
    for (const r of vm.outside) out.push({ cells: gainCells(r, '', r.exemptionLeft, ['Not an investor of this review: in no total.']) });
  }
  for (const t of vm.lines) line(t);
  if (vm.buckets.length > 0) {
    out.push({ cells: [] });
    line('How the tax is worked out, in rupees', BOLD);
    out.push({ cells: BUCKET_HEADS.map(text), style: HEAD });
    for (const b of vm.buckets) out.push({ cells: [strCell(b.investor), strCell(b.at), null, null, ...[b.gain, b.setOff, b.exemption, b.taxable, b.tax].map(money)] });
  }
  out.push({ cells: [] });
  if (vm.confirm.length > 0) line('To confirm', BOLD);
  for (const t of vm.confirm) line(t);
  if (vm.confirm.length > 0) out.push({ cells: [] });
  line('Notes', BOLD);
  for (const t of [vm.source, ...vm.notes]) line(t);
  return out;
}

export function taxTransactionsSheet({ realised, check, sales }: Exclude<TaxTransactionsInput, { leftOut: string }>): SheetSpec {
  const under: Array<{ cells: CellSpec[]; style?: StyleSpec }> = [
    { cells: [] }, { cells: [strCell(`${check.title}: ${check.period}`, BOLD)] },
    ...[check.headline, ...check.lines, ...(check.kind === 'check' ? [SIDES_NOTE, ...sentences(check.method)] : check.load ? [SALES_LOAD] : [])].map((t) => ({ cells: [strCell(t)] })),
    { cells: [] }, ...gainsPart(realised),
  ];
  return {
    name: TAX_TRANSACTIONS_SHEET, columns: COLUMNS,
    rows: [...sales.map(saleCells), ...under.map((r) => r.cells)],
    rowStyles: [...sales.map(() => undefined), ...under.map((r) => r.style)],
    freeze: { rows: 1, cols: 0 }, filter: sales.length > 0, tableRows: sales.length,
    conditional: [{ kind: 'negative-red', columns: ['unitsDifference', 'amountDifference', 'amountPct', 'gain'] }],
  };
}
