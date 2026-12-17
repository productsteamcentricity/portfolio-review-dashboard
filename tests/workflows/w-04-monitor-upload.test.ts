// covers: W-4 U-08 U-09 U-10 E-06 E-07 OD-11 KI-076 M2.3
// Workflow W-4 (the analyst uploads a newer MF, Direct and SIF Monitor than the embedded month), end to end through the
// real store and the page's wiring in Node, with the view-model section 1 renders (ui/monitor-slot.ts). Monitors are the
// repository's synthetic ones (tests/fixtures/make-monitors.ts), dated from the embedded as-on dates read here with
// asOnOf on the committed VINTAGE block. Known answers: the data dates are the file's own cells shifted by hand from the
// embedded date (thirty days later, thirty days earlier); the scheme names are the fixture's literals.
// W-4's rows in docs/new-build/08-regression-test-plan.md: parsed by the shared parser; wrong slot refused; data date
// shown; warning when not newer; reset to embedded.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { asOnOf } from '../../app/src/data/refdata.ts';
import { dayToYmd, formatDay } from '../../app/src/engine/dates.ts';
import { parseMfMonitor } from '../../app/src/ingest/vendor/mf-monitor.ts';
import { parseSifMonitor } from '../../app/src/ingest/vendor/sif-monitor.ts';
import type { MonitorUploadKind } from '../../app/src/ingest/load-monitor.ts';
import { createStore, type AppState } from '../../app/src/ui/store.ts';
import { monitorSlotView, MONITOR_KINDS as ALL_KINDS } from '../../app/src/ui/monitor-slot.ts';
/** The three dated monitors (W-190: the PMS/AIF performance slot states no date and has its own tests). */
const MONITOR_KINDS = ALL_KINDS.filter((k): k is Exclude<MonitorUploadKind, 'pms-aif'> => k !== 'pms-aif');
import { FILE_BLOCK_TEXT, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { directMonitor, regularMonitor, sifMonitor, type Workbook } from '../fixtures/make-monitors.ts';

const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function toBytes(w: Workbook): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const n of w.names) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(w.sheets[n] ?? [], { cellDates: true }), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true }));
}

const BLOCK = { 'mf-regular': 'MF_PERF', 'mf-direct': 'MF_PERF_DIRECT', sif: 'SIF_PERF' } as const;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number): string => String(n).padStart(2, '0');

/** The embedded as-on day of a slot's block (the page's own VINTAGE record). */
function embeddedDay(kind: MonitorUploadKind): number {
  const v = asOnOf(BLOCK[kind], FILE_BLOCK_TEXT);
  assert.equal(v.kind, 'value', `${BLOCK[kind]} carries an as-on date`);
  return (v as { v: number }).v;
}
/** A workbook dated `shift` days from the embedded as-on, the date written as that vendor writes it. */
function dated(kind: MonitorUploadKind, shift: number): { wb: Workbook; text: string } {
  const { y, m, d } = dayToYmd(embeddedDay(kind) + shift);
  if (kind === 'mf-regular') return { wb: regularMonitor(`${y}-${MON[m - 1]}-${pad(d)}`), text: formatDay(embeddedDay(kind) + shift) };
  if (kind === 'mf-direct') return { wb: directMonitor(`${pad(d)}-${MON[m - 1]}-${y}`), text: formatDay(embeddedDay(kind) + shift) };
  return { wb: sifMonitor(`${d} ${MON[m - 1]} ${y}`), text: formatDay(embeddedDay(kind) + shift) };
}

const BASE = (() => {
  const wb = X.utils['book_new']!();
  X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!([
    ['Client Name', 'Instrument Name', 'Asset Name', 'Product Name', 'Category Name', 'AMC', 'Current Market Value (Cr.)'],
    ['Sample Client A', 'Alpha Flexi Cap Fund - Regular Plan - Growth', 'Equity', 'Mutual Funds', 'Flexi Cap Fund', 'Alpha Mutual Fund', 1],
    ['Sample Client A', 'HDFC Flexi Cap Fund - Regular Plan - Growth', 'Equity', 'Mutual Funds', 'Flexi Cap Fund', 'HDFC Mutual Fund', 2],
  ]), 'Base File');
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
})();

const newStore = () => createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
const embeddedText = (kind: MonitorUploadKind): string => formatDay(embeddedDay(kind));
const view = (s: AppState, kind: MonitorUploadKind) => monitorSlotView(kind, s.monitors[kind], embeddedText(kind));
const fundKeys = (s: AppState): string[] => (s.performance?.regular.find((b) => b.key === 'Equity MF')?.groups ?? []).flatMap((g) => g.funds.map((f) => f.key ?? '')).filter((k) => k !== '');
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe('W-4: upload a newer MF, Direct and SIF Monitor than the embedded month', () => {
  test('the three uploads are read by the shared parser and each shows its data date', () => {
    const store = newStore();
    for (const kind of MONITOR_KINDS) store.dispatch({ type: 'monitor-picked', kind, fileName: `${kind}.xlsx`, bytes: toBytes(dated(kind, 30).wb) });
    const s = store.get();
    const reg = dated('mf-regular', 30).wb, dir = dated('mf-direct', 30).wb, sif = dated('sif', 30).wb;
    const wantReg = parseMfMonitor(reg.names, (n) => reg.sheets[n]);
    const wantDir = parseMfMonitor(dir.names, (n) => dir.sheets[n], s.monitors['mf-regular']!.loaded!.blocks.MF_PERF);
    const wantSif = parseSifMonitor(sif.names, (n) => sif.sheets[n]);
    assert.deepEqual(plain(s.monitors['mf-regular']!.loaded!.blocks.MF_PERF), plain(wantReg.schemes));
    assert.deepEqual(plain(s.monitors['mf-regular']!.loaded!.blocks.BENCH_RET), plain(wantReg.benchmarks));
    assert.deepEqual(plain(s.monitors['mf-direct']!.loaded!.blocks.MF_PERF_DIRECT), plain(wantDir.schemes));
    assert.deepEqual(plain(s.monitors.sif!.loaded!.blocks.SIF_PERF), plain(wantSif.schemes));
    for (const kind of MONITOR_KINDS) {
      const vm = view(s, kind);
      assert.equal(vm.chip, 'In use', kind);
      assert.equal(vm.tone, 'ok');
      assert.ok(vm.status.includes(`data date ${dated(kind, 30).text}`), vm.status);
      assert.ok(vm.status.startsWith(vm.title), 'the sentence names the slot');
    }
  });

  test('a file of the wrong kind is refused in every wrong slot; the embedded data stays in use', () => {
    const files: Record<Exclude<MonitorUploadKind, 'pms-aif'>, Workbook> = { 'mf-regular': dated('mf-regular', 30).wb, 'mf-direct': dated('mf-direct', 30).wb, sif: dated('sif', 30).wb };
    for (const slot of MONITOR_KINDS) {
      for (const file of MONITOR_KINDS) {
        if (slot === file) continue;
        const store = newStore();
        store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: BASE });
        const before = store.get();
        store.dispatch({ type: 'monitor-picked', kind: slot, fileName: 'wrong.xlsx', bytes: toBytes(files[file]) });
        const s = store.get();
        assert.equal(s.monitors[slot]?.error?.reason, 'wrong-slot', `${file} in ${slot}`);
        assert.equal(s.monitors[slot]?.loaded, null);
        const vm = view(s, slot);
        assert.equal(vm.chip, 'Refused');
        assert.match(vm.status, /^[^.]+: wrong\.xlsx refused: this looks like /);
        assert.ok(vm.status.includes(embeddedText(slot)), 'the embedded data is named as the one in use');
        assert.deepEqual(s.upload.loaded, before.upload.loaded, 'nothing else changed');
      }
    }
  });

  test('a file dated before the embedded data warns and stays in use; one dated after does not', () => {
    const store = newStore();
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'old.xlsx', bytes: toBytes(dated('mf-regular', -30).wb) });
    const old = view(store.get(), 'mf-regular');
    assert.equal(old.chip, 'Not newer');
    assert.equal(old.tone, 'warn');
    assert.ok(old.status.includes(dated('mf-regular', -30).text) && old.status.includes(embeddedText('mf-regular')), old.status);
    assert.ok(store.get().monitors['mf-regular']!.loaded, 'the file is kept in use');
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'new.xlsx', bytes: toBytes(dated('mf-regular', 30).wb) });
    assert.equal(view(store.get(), 'mf-regular').chip, 'In use');
  });

  test('matching and performance use the upload, and go back to the embedded data after Remove', () => {
    const store = newStore();
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: BASE });
    store.dispatch({ type: 'accept' });
    assert.deepEqual(fundKeys(store.get()), ['HDFC Flexi Cap Fund(G)'], 'embedded data: only the second fund is known');
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: toBytes(dated('mf-regular', 30).wb) });
    assert.deepEqual(fundKeys(store.get()), ['Alpha Flexi Cap Fund-Reg(G)'], 'the upload stands in whole');
    store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' });
    assert.deepEqual(fundKeys(store.get()), ['HDFC Flexi Cap Fund(G)'], 'embedded data again');
    assert.equal(view(store.get(), 'mf-regular').chip, 'Embedded data');
    assert.equal(store.get().monitors['mf-regular'], undefined);
  });

  test('the help sentence is true: a Direct issue picked before the Regular one keeps its unnamed sheet unmapped', () => {
    const sheetOf = (s: AppState): string | undefined => s.monitors['mf-direct']!.loaded!.blocks.MF_PERF_DIRECT?.['Alpha Flexi Cap Fund(G)-Direct Plan']?.sheet;
    const first = newStore();
    first.dispatch({ type: 'monitor-picked', kind: 'mf-direct', fileName: 'd.xlsx', bytes: toBytes(dated('mf-direct', 30).wb) });
    first.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'r.xlsx', bytes: toBytes(dated('mf-regular', 30).wb) });
    assert.equal(sheetOf(first.get()), 'Sheet43', 'picked before the Regular issue: no category');
    const second = newStore();
    second.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'r.xlsx', bytes: toBytes(dated('mf-regular', 30).wb) });
    second.dispatch({ type: 'monitor-picked', kind: 'mf-direct', fileName: 'd.xlsx', bytes: toBytes(dated('mf-direct', 30).wb) });
    assert.equal(sheetOf(second.get()), 'Flexi Cap Fund', 'picked after: the category of its Regular twin');
  });
});
