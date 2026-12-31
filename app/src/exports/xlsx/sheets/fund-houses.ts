// Fund Houses (W-114; parity rows E-23, U-21; KI-424): the fund houses of section 2 for the FAMILY scope, as values. The
// Moderator's decision D8 under the owner's delegation of 10 Dec 2026 (he can overturn it): a values sheet fed by the same
// view-model as the screen (same figures, same labels, the cap sentence as on screen), not architecture §14's SUMIFS block.
//
// Every figure and every sentence is the screen's: views/amc.ts buildAmcVM on the engine's AmcConcentration of the family (the
// same function the screen's amcViewOf and slide C-11 call), in the overview's display unit, and the sentences views/amc.ts
// shares with ui/components/amc-table.tsx. No share, sum or rounding is made here: money is the figure's `shown` (the display
// unit), a share its `value` (unrounded, percent number). A missing figure is a blank cell, its status in Status and its reason
// in Note, never 0 and never a formula. A share the screen prints with more than two decimals (near the cap) gets a cell format
// with the same decimals (ticket check 9, amendment 4).
//
// Rows, in the screen's order (amendment 5): the scope row (as Overlap: "Scope: Family" and SCOPE_NOTE), the cap sentence, the
// owner's ruling, the exact-share rule (when the cap is tested), the table's caption, the houses largest first, "AMC not given",
// Total; then the book sentence, what lies outside the book, the heading and lines of the mutual-fund rows of negative value
// (listed, in no share), and the screen's numbered notes, one per row. No look-through: one Note row with the reason.
// Scope: W-118b2 (D19, D24: the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them): the
// scope picked on the page (scopeOf), the view-model built as the screen's amcViewOf builds it for that scope (the engine gives a
// client's or an adviser's book no cap, so the cap sentence is the screen's "tested on the family only" one); the family by default.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import type { Value } from '../../../model/value.ts';
import type { Figure } from '../../../views/overview-vm.ts';
import type { AmcRowVM, AmcVM } from '../../../views/overlap-vm.ts';
import { numCell, strCell, statusOf } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { pctFmtOf } from '../styles.ts';
import { FAMILY_SCOPE_KEY, SCOPE_NOTE, scopeNoteOf, scopeOf } from './equity-analytics.ts';
import type { LookthroughExport } from './equity-analytics.ts';
import { unitHeader } from '../../../views/format.ts';
import {
  AMC_EMPTY, AMC_EXCLUDED_TITLE, AMC_RULING, amcBookLine, amcCaption, amcExactRule, amcExcludedLine, amcLineText, amcOutsideLine, buildAmcVM,
  type AmcHolding,
} from '../../../views/amc.ts';
import { noteWords } from '../../../views/note-mark.ts';

/** The screen's column labels (amc-table.tsx), "(%)" on the share as the Overlap sheet's headers, then Status and Note. */
export function fundHousesHeaders(vm: AmcVM): { house: string; holdings: string; value: string; share: string; cap: string | null; status: string; note: string } {
  const tested = vm.cap.tested && vm.cap.text !== null;
  return {
    house: 'Fund house', holdings: 'Holdings', value: `Value ${unitHeader(vm.meta.unit)}`, share: 'Share of the book (%)',
    cap: tested ? `Against the ${vm.cap.text!} cap` : null, status: 'Status', note: 'Note',
  };
}

const INT: StyleSpec = { fmt: 'int', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };

type Col = 'house' | 'holdings' | 'value' | 'share' | 'cap' | 'status' | 'note';
type Row = Partial<Record<Col, CellSpec>>;

const reasonOf = (x: Value<number>): string | null => (x.kind === 'missing' ? `${x.reason.charAt(0).toUpperCase()}${x.reason.slice(1)}${x.reason.endsWith('.') ? '' : '.'}` : null);
/** The decimals of a share as the screen prints it ("20.004%": 3); two for a dash. */
const decimalsOf = (f: Figure): number => (f.value.kind === 'value' ? (/\.(\d+)%$/.exec(f.display.text)?.[1]?.length ?? 2) : 2);

function tableRow(r: AmcRowVM, tested: boolean): Row {
  const statuses = [...new Set([statusOf(r.cr.shown), statusOf(r.pct.value)].filter((s): s is string => s !== null))];
  const reasons = [...new Set([reasonOf(r.cr.shown), reasonOf(r.pct.value)].filter((s): s is string => s !== null))];
  return {
    house: strCell(r.name),
    holdings: numCell(r.holdingCount, INT),
    value: r.cr.shown.kind === 'value' ? numCell(r.cr.shown.v, NUM) : null,
    share: r.pct.value.kind === 'value' ? numCell(r.pct.value.v, { fmt: pctFmtOf(decimalsOf(r.pct)), align: 'right' }) : null,
    ...(tested && r.capText !== null ? { cap: strCell(r.capText) } : {}),
    ...(statuses.length ? { status: strCell(statuses.join('; ')) } : {}),
    ...(reasons.length ? { note: strCell(reasons.join(' ')) } : {}),
  };
}
const noteRow = (text: string, label = 'Note'): Row => ({ house: strCell(label), note: strCell(text) });

/** The rows of the sheet for a view-model, in the screen's order. */
export function fundHousesRows(vm: AmcVM, scopeLabel: string, scopeNote: string = SCOPE_NOTE): Row[] {
  const tested = vm.cap.tested && vm.cap.text !== null;
  const rows: Row[] = [noteRow(scopeNote, `Scope: ${scopeLabel}`), noteRow(vm.capSentence), noteRow(AMC_RULING)];
  if (tested) rows.push(noteRow(amcExactRule(vm.cap.text!)));
  if (vm.rows.length > 0) {
    rows.push(noteRow(amcCaption(scopeLabel)));
    for (const r of vm.rows) rows.push(tableRow(r, tested));
    if (vm.total) rows.push(tableRow(vm.total, tested));
  } else rows.push(noteRow(AMC_EMPTY));
  rows.push(noteRow(amcLineText(amcBookLine(vm))), noteRow(amcLineText(amcOutsideLine(vm))));
  if (vm.excluded.length > 0) {
    rows.push(noteRow(AMC_EXCLUDED_TITLE));
    for (const x of vm.excluded) rows.push(noteRow(amcLineText(amcExcludedLine(x, vm.meta.unit))));
  }
  for (const n of vm.notes) rows.push(noteRow(noteWords(n.text)));
  return rows;
}

function sheetOf(vm: AmcVM | null, rows: Row[], unit: DisplayUnit): SheetSpec {
  const h = vm ? fundHousesHeaders(vm) : { house: 'Fund house', holdings: 'Holdings', value: `Value ${unitHeader(unit)}`, share: 'Share of the book (%)', cap: null, status: 'Status', note: 'Note' };
  const cols: Array<{ key: Col; header: string; width: number; style?: StyleSpec }> = [
    { key: 'house', header: h.house, width: 40 },
    { key: 'holdings', header: h.holdings, width: 10, style: INT },
    { key: 'value', header: h.value, width: 14, style: NUM },
    { key: 'share', header: h.share, width: 14, style: { fmt: 'pct', align: 'right' } },
    ...(h.cap !== null ? [{ key: 'cap' as const, header: h.cap, width: 22 }] : []),
    { key: 'status', header: h.status, width: 30 },
    { key: 'note', header: h.note, width: 90 },
  ];
  return {
    name: SHEETS.fundHouses,
    columns: cols.map((c) => ({ header: c.header, key: c.key, width: c.width, ...(c.style ? { style: c.style } : {}) })),
    rows: rows.map((r) => cols.map((c) => r[c.key] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}

/** The family scope's view-model, as the screen builds it for the family (amcViewOf: buildAmcVM in the display unit). */
export function fundHousesVM(lt: LookthroughExport, holdings: readonly AmcHolding[], unit: DisplayUnit, scopeKey: string = FAMILY_SCOPE_KEY): { vm: AmcVM; scopeLabel: string; scopeNote: string } | { note: { name: string; status: string; why: string } } {
  const got = scopeOf(lt, scopeKey, 'Fund houses'); // W-118b2: the scope picked on the page
  if ('note' in got) return { note: { name: got.note.name, status: (got.note.status ?? [])[0] ?? '', why: (got.note.notes ?? []).join(' ') } };
  return { vm: buildAmcVM({ amc: got.scope.amc, holdings, unit }), scopeLabel: got.scope.basis.label, scopeNote: scopeNoteOf(got.scope) };
}

export function fundHousesSheet(lt: LookthroughExport, holdings: readonly AmcHolding[], unit: DisplayUnit, scopeKey: string = FAMILY_SCOPE_KEY): SheetSpec {
  const got = fundHousesVM(lt, holdings, unit, scopeKey);
  if ('note' in got) return sheetOf(null, [{ house: strCell(got.note.name), status: strCell(got.note.status), note: strCell(got.note.why) }], unit);
  return sheetOf(got.vm, fundHousesRows(got.vm, got.scopeLabel, got.scopeNote), unit);
}
