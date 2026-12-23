// The two CIO pages in the workbook (CR-0020, W-205 round 3; the owner's order: "observations editable by the analyst
// without losing the supporting calculations; every observation traceable"): "Portfolio Observations" (page 1) and "Funds
// Doing the Same Job" (page 2), after the Observations sheet.
//
// One model: the sheet is written from the same view-models the screen and the deck read (views/cio-pages-vm.ts cioPage1VM,
// with the analyst's edits and the "in the deck" ticks of the store; cioPage2VM's page and the engine's page-2 data), so the
// text on screen, in the deck and here is the same PageText. Page 1: one row per item (section, the text as it prints, the
// engine's text beside an edit, in the deck, evidence class, the test's plain name and the holdings concerned), then the
// evidence panel's rows (W-205 round 5): each figure in plain words (insights/evidence-labels.ts) with its value a real number
// in its own cell, what it is read on, its source and the date its data is as of; then the funds and holdings behind it
// (value, share), the pairs (overlap) and each fund's contribution to a company's combined exposure. The internal ids sit in
// one hidden column, for traceability only. Page 2: its opening and lines, then its tables (funds with their readings,
// categories, closest pairs, companies held across funds) as real tables. No rank or score is ever written (D-026).
//
// DEFAULTS AWAITING THE OWNER (the Moderator's delegation): the sheet names; the long layout (an item row, then its figure
// rows) in place of one wide row per item; the base words of each figure; Crore for amounts (as the overview's unit).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { MAX_CELL_TEXT } from '../xml.ts';
import { cioPage1VM, cioPage2VM, cioPrintedText, CIO_SET_ASIDE, CIO_TAG, testNameOf, type CioItemVM, type CioRun, type CioState } from '../../../views/cio-pages-vm.ts';
import { lintText } from '../../pptx/text-lint.ts';
import type { InsightFinding } from '../../../insights/finding.ts';
import { scopeUploadItems, UPLOAD_NOTE_ROW, uploadNotes } from '../../upload-marks.ts';
import { scopeOf } from './equity-analytics.ts';
import type { LookthroughExport } from '../overview-workbook.ts';
import type { CioStage2Export } from './cio-stage2.ts';
import type { CioStage3Export } from './cio-stage3.ts';

/** What the workbook writes the two sheets from: the store's run and the analyst's edits and ticks, or why there is none. */
export type CioPagesExport = { scopeLabel: string; run: CioRun | null; state: CioState;
  /** W-211: the four supporting pages of the same run (views/cio-stage2-vm.ts); absent: their sheets are not written. */
  stage2?: CioStage2Export;
  /** W-232: the four stage-3 pages of the same scope (views/cio-stage3-vm.ts); absent: their sheets are not written. */
  stage3?: CioStage3Export };

/** Never written: a rank or a score of the MF Screener pack (D-026). */
const NO_RANK = /rank|score/i;

const WRAP: StyleSpec = { wrap: true };
const PCT: StyleSpec = { fmt: 'pct' };
const MONEY: StyleSpec = { fmt: 'money' };
const INT: StyleSpec = { fmt: 'int' };
const txt = (s: string | null | undefined): CellSpec => (s === null || s === undefined || s === '' ? null : strCell(s.length > MAX_CELL_TEXT ? s.slice(0, MAX_CELL_TEXT) : s));

export const CIO_P1_HEADERS = {
  item: 'Item', row: 'Row', section: 'Section', inDeck: 'In the Deck', text: 'Text as Printed', engine: 'Engine Text (when edited)',
  quality: 'Evidence Class', test: 'Test', holdings: 'Holdings Concerned', figure: 'Figure', value: 'Value', share: 'Share (%)', base: 'Read On',
  source: 'Source', asOf: 'Data as of', note: 'Note', ids: 'Internal ID',
} as const;
type P1Col = keyof typeof CIO_P1_HEADERS;
const P1_COLS: readonly P1Col[] = ['item', 'row', 'section', 'inDeck', 'text', 'engine', 'quality', 'test', 'holdings', 'figure', 'value', 'share', 'base', 'source', 'asOf', 'note', 'ids'];

type Row = Partial<Record<P1Col, CellSpec>>;
const HELD = 'amount held, at market value';

/** W-205 round 5: an item's figure rows (the evidence panel's figures, in plain words, each a number in its own cell) and the
 * rows behind it (funds and holdings with value and share, pairs with their overlap, each fund's contribution to a company). */
function evidenceRows(n: number, ev: CioItemVM['evidence'], fs: readonly InsightFinding[], name: (k: string) => string): Row[] {
  const out: Row[] = [];
  for (const c of ev.cells) {
    const value: CellSpec = typeof c.value === 'number'
      ? c.unit === 'pct' ? numCell(c.value, PCT) : c.unit === 'cr' ? numCell(c.value, MONEY) : c.unit === 'inr' ? numCell(Math.round(c.value), INT) : numCell(c.value)
      : strCell(c.value);
    out.push({ item: numCell(n), row: strCell('Figure'), test: txt(testNameOf(c.testId)), figure: txt(c.label), value, base: txt(c.base), source: txt(c.source), asOf: txt(c.asOf), ids: txt(`${c.testId} ${c.id}`) });
  }
  const all = fs.flatMap((f) => [f, ...(f.children ?? [])]);
  const seen = new Set<string>();
  const once = (k: string): boolean => (seen.has(k) ? false : (seen.add(k), true));
  for (const r of ev.fundCells) out.push({ item: numCell(n), row: strCell('Fund'), figure: txt(r.label), value: numCell(r.valueCr, MONEY), share: numCell(r.sharePct, PCT), base: strCell(HELD), source: strCell('holdings in the base file') });
  for (const f of all) for (const r of f.rows.holdings) if (once(`h:${r.id}`)) out.push({ item: numCell(n), row: strCell('Holding'), figure: txt(r.name), value: numCell(r.valueCr, MONEY), share: numCell(r.shareOfBookPct, PCT), base: strCell(HELD), source: strCell('holdings in the base file') });
  for (const f of all) for (const r of f.rows.pairs) if (once(`p:${r.a}|${r.b}`)) out.push({ item: numCell(n), row: strCell('Pair'), figure: txt(`${name(r.a)} and ${name(r.b)}`), value: numCell(r.pct, PCT), share: null, base: strCell('share of holdings two funds have in common'), source: strCell('fund holdings lists'), note: txt(`${r.commonCompanies} companies in common`) });
  for (const f of all) for (const c of f.rows.companies) {
    if (!once(`c:${c.key}`)) continue;
    for (const v of c.via) out.push({ item: numCell(n), row: strCell('Contribution'), figure: txt(`${c.label} through ${name(v.fund)}`), value: numCell(v.valueCr, MONEY), share: c.totalCr > 0 ? numCell((v.valueCr / c.totalCr) * 100, PCT) : null, base: strCell(`amount, of ${c.label}'s combined exposure`), source: strCell('fund holdings lists') });
  }
  return out;
}

export function cioPage1Sheet(x: CioPagesExport, upload: string | null = null): SheetSpec {
  const rows: Row[] = [{ row: strCell('Note'), text: strCell(`Scope: ${x.scopeLabel}`) }];
  if (upload) rows.push({ row: strCell(UPLOAD_NOTE_ROW), note: txt(upload) });
  const r = x.run;
  if (!r || 'why' in r) rows.push({ row: strCell('Note'), text: strCell(r && 'why' in r ? r.why : 'The CIO pages were not computed for this review.') });
  else {
    const vm = cioPage1VM(r, x.state);
    const byId = new Map<string, InsightFinding>();
    const add = (f: InsightFinding): void => { byId.set(f.id, f); for (const c of f.children ?? []) add(c); };
    for (const f of [...r.run.selection.ranked, ...r.run.selection.supporting, ...r.run.selection.toConfirm]) add(f);
    const folded = r.run.page1?.folded ?? [];
    const labels = new Map(r.facts.funds.map((f) => [f.key, f.label]));
    const name = (k: string): string => labels.get(k) ?? k;
    let n = 0;
    for (const s of vm?.sections ?? []) for (const it of s.items) {
      n++;
      const fs = it.findingIds.map((id) => byId.get(id)).filter((f): f is InsightFinding => f !== undefined);
      const withFolded = [...fs, ...fs.flatMap((f) => folded.filter((y) => y.into === f.id).map((y) => byId.get(y.findingId)).filter((g): g is InsightFinding => g !== undefined))];
      const holdings = [...new Set(withFolded.flatMap((f) => [...f.rows.holdings.map((h) => h.name), ...f.rows.funds.map((u) => u.label)]))];
      const parent = fs[0];
      const tests = [...new Set(withFolded.map((f) => f.testId))];
      // W-221 (review V-203 item 8): the text as printed is the deck's (cioPrintedText): a stale edit, or one the deck's text
      // check refuses, is set aside, the engine's text prints and the note says why; the analyst's words stay in the note
      const printed = cioPrintedText(it, (t) => lintText([{ text: t, context: 'text' }]).length === 0);
      rows.push({
        item: numCell(n), row: strCell('Item'), section: strCell(s.heading), inDeck: strCell(it.inDeck ? 'Yes' : 'No'),
        text: txt(printed.text), engine: printed.edited ? txt(it.generated) : null,
        note: printed.setAside && it.edit ? txt(`The analyst's edit is set aside, ${CIO_SET_ASIDE[printed.setAside]}; the engine's text prints. The edit: ${it.edit.text}`) : null,
        quality: parent && s.kind !== 'overall' && s.kind !== 'confirm' ? strCell(CIO_TAG[parent.evidenceClass] ?? 'high') : s.kind === 'confirm' ? strCell('to confirm') : null,
        test: txt(tests.map(testNameOf).join('; ')), holdings: txt(holdings.join('; ')), ids: txt(tests.join(' ')),
      });
      rows.push(...evidenceRows(n, it.evidence, withFolded, name));
    }
  }
  const H = CIO_P1_HEADERS;
  const WIDE: Partial<Record<P1Col, number>> = { text: 70, engine: 70, holdings: 40, figure: 44, base: 40, test: 30, source: 30, asOf: 26, note: 40 };
  return {
    name: SHEETS.cioPage1,
    columns: P1_COLS.map((k) => ({ header: H[k], key: k, width: WIDE[k] ?? 14, ...(k === 'text' || k === 'engine' || k === 'holdings' || k === 'note' ? { style: WRAP } : {}), ...(k === 'ids' ? { hidden: true } : {}) })),
    rows: rows.map((row) => P1_COLS.map((c) => row[c] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}

export const CIO_P2_HEADERS = { table: 'Table', a: 'Name', b: 'Second', c: 'Category or Reading', value: 'Value (Rs Crore)', share: 'Share (%)', pct: 'Overlap (%)', count: 'Count', text: 'Text', note: 'Note' } as const;
type P2Col = keyof typeof CIO_P2_HEADERS;
const P2_COLS: readonly P2Col[] = ['table', 'a', 'b', 'c', 'value', 'share', 'pct', 'count', 'text', 'note'];

export function cioPage2Sheet(x: CioPagesExport, upload: string | null = null): SheetSpec {
  const rows: Array<Partial<Record<P2Col, CellSpec>>> = [{ table: strCell('Note'), text: strCell(`Scope: ${x.scopeLabel}`) }];
  if (upload) rows.push({ table: strCell(UPLOAD_NOTE_ROW), note: txt(upload) });
  const r = x.run;
  if (!r || 'why' in r) rows.push({ table: strCell('Note'), text: strCell(r && 'why' in r ? r.why : 'The CIO pages were not computed for this review.') });
  else {
    const vm = cioPage2VM(r);
    const p = r.run.page2;
    if (!vm || vm.mode === 'line' || !p) rows.push({ table: strCell('Line'), text: txt(vm?.mode === 'line' ? vm.text : null) });
    else {
      const labels = new Map(r.facts.funds.map((f) => [f.key, f.label]));
      rows.push({ table: strCell('Opening'), text: txt(vm.opening) });
      for (const l of vm.lines) rows.push({ table: strCell('Line'), a: strCell(l.heading), text: txt(l.text) });
      // the funds with the readings column (the owner's labels; never a rank)
      for (const c of p.categories) for (const f of c.funds) {
        const reading = vm.funds.find((v) => v.key === f.key)?.reading ?? '';
        rows.push({ table: strCell('Funds'), a: strCell(f.label), b: txt(f.category ?? c.category), c: txt(NO_RANK.test(reading) ? '' : reading), value: numCell(f.valueCr, MONEY), share: numCell(f.shareOfBookPct, PCT) });
      }
      for (const c of p.categories) rows.push({ table: strCell('Categories'), a: strCell(c.category), value: numCell(c.valueCr, MONEY), share: numCell(c.shareOfEquityFundsPct, PCT), count: numCell(c.funds.length, INT) });
      for (const q of p.topPairs) rows.push({ table: strCell('Closest pairs'), a: strCell(labels.get(q.a) ?? q.a), b: strCell(labels.get(q.b) ?? q.b), pct: numCell(q.pct, PCT), count: numCell(q.commonCompanies, INT) });
      for (const c of p.commonCompanies) rows.push({ table: strCell('Companies held across funds'), a: strCell(c.label), value: numCell(c.totalCr, MONEY), count: numCell(c.via.length, INT) });
    }
  }
  const H = CIO_P2_HEADERS;
  return {
    name: SHEETS.cioPage2,
    columns: P2_COLS.map((k) => ({ header: H[k], key: k, width: k === 'text' ? 80 : k === 'a' || k === 'b' || k === 'note' ? 40 : 16, ...(k === 'text' || k === 'note' ? { style: WRAP } : {}) })),
    rows: rows.map((row) => P2_COLS.map((c) => row[c] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}

/** The Audit Log's line for the two pages: what the analyst changed (edits, items out of the deck) and how many items. */
export function cioAuditLine(x: CioPagesExport): { summary: string; detail: string } | null {
  const r = x.run;
  if (!r || 'why' in r) return null;
  const vm = cioPage1VM(r, x.state);
  if (!vm) return null;
  const items = vm.sections.flatMap((s) => s.items);
  const edited = items.filter((i) => i.edit !== null).length;
  const out = items.filter((i) => !i.inDeck).length;
  return { summary: `CIO pages written: page 1 ${items.length} items, ${edited} edited by the analyst, ${out} not in the deck; page 2 ${r.run.page2?.mode === 'page' ? 'tables' : 'one line'}`, detail: `scope=${x.scopeLabel}` };
}

/** The two sheets' upload line (W-74b, W-74c): the scope's holdings read from an uploaded statement, in the sheet's words; null
 * when none (the CIO pages read the look-through throughout, so no rule filter: DEFAULT AWAITING THE OWNER). */
export function cioUploadNote(lt: LookthroughExport | undefined, key: string, label: (id: string) => string): string | null {
  if (!lt) return null;
  const got = scopeOf(lt, key, 'CIO pages');
  if (!('scope' in got)) return null;
  const notes = uploadNotes('sheet', scopeUploadItems(got.scope, label));
  return notes.length === 0 ? null : notes.join(' ');
}
