// covers: U-04 U-11 U-13 U-60 U-71 E-01 E-05 D-036
// CR-0069 (V-262): the name of a client's file often carries the investor's PAN. It is removed before the page keeps the name
// (app/src/ui/store.ts withCleanName, app/src/ingest/capital-gains.ts cleanFileName), so that it can stand nowhere: not on
// the screen (the slots, the review bar, the import reports, the source register), not in the workbook and not in a deck. The
// real store, readers and exporters on synthetic files; the PAN-shaped token is put together here and stands in no file.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, reviewBar, type AppState, type Store } from '../../../app/src/ui/store.ts';
import { loadBaseFile, isLoaded } from '../../../app/src/ingest/load-base.ts';
import { loadIrrFile, isLoadedIrr } from '../../../app/src/ingest/load-irr.ts';
import { buildSourceRegister } from '../../../app/src/views/source-register.ts';
import { buildImportReport } from '../../../app/src/views/import-report.ts';
import { buildIrrImportVM } from '../../../app/src/views/returns.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { unzip } from '../../helpers/unzip.ts';
import { AS_ON, tabFiles } from '../../helpers/tax-tab-book.ts';

const xlsx = loadSheetJS();
const files = tabFiles();
const token = ['ABCPE', '1234', 'F'].join('');
const holds = (t: string): boolean => t.toUpperCase().includes(token);
const now = (): string => '2026-10-01T00:00:00.000Z';

/** Where a text with the token stands in a value: every object, list, map and set of it, once. */
function found(x: unknown, at = 'state', seen = new Set<object>()): string[] {
  if (typeof x === 'string') return holds(x) ? [at] : [];
  if (x === null || typeof x !== 'object' || ArrayBuffer.isView(x) || seen.has(x)) return [];
  seen.add(x);
  if (x instanceof Map) return [...x].flatMap(([k, v]) => [...found(k, `${at}(key)`, seen), ...found(v, `${at}.${String(k)}`, seen)]);
  if (x instanceof Set) return [...x].flatMap((v) => found(v, `${at}[]`, seen));
  return Object.entries(x).flatMap(([k, v]) => [...(holds(k) ? [`${at}.${k}(key)`] : []), ...found(v, `${at}.${k}`, seen)]);
}
/** The parts of a workbook or a deck that hold it; a part packed inside another is opened too. */
function partsWith(bytes: Uint8Array, at = ''): string[] {
  const dec = new TextDecoder();
  return [...unzip(bytes).files].flatMap(([name, data]) => (/\.(xlsx|pptx|docx)$/i.test(name) ? partsWith(data, `${name}/`) : holds(name) || holds(dec.decode(data)) ? [`${at}${name}`] : []));
}

const wiring = nodeWiring();
const store: Store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
store.dispatch({ type: 'file-picked', fileName: `Base_${token}_Sep.xlsx`, bytes: files.base });
store.dispatch({ type: 'accept' });
store.dispatch({ type: 'as-on', day: AS_ON });
store.dispatch({ type: 'irr-picked', fileName: `IRR ${token.toLowerCase()}.xlsx`, bytes: files.irr });
store.dispatch({ type: 'irr-accept' });
const BASE = 'Base_[PAN removed]_Sep.xlsx', IRR = 'IRR [PAN removed].xlsx';

describe('a PAN in the name of the base file or of the transactions file', () => {
  test('is in neither slot, nor in the review bar, the import reports and the source records', () => {
    const s = store.get();
    assert.deepEqual([s.upload.stage, s.irr.stage], ['review', 'review']);
    assert.deepEqual([s.upload.fileName, s.irr.fileName, reviewBar(s).fileName], [BASE, IRR, BASE]);
    const base = s.upload.loaded!, irr = s.irr.loaded!;
    assert.deepEqual([buildImportReport(base.source, base.base, s.match).fileName, buildIrrImportVM(irr).fileName], [BASE, IRR]);
    assert.deepEqual(buildSourceRegister([...s.review!.sources, irr.source]).rows.map((r) => r.fileName), [BASE, IRR]);
  });
  test('nor anywhere else in what the page holds, also after the file is read again for an answer', () => {
    assert.deepEqual(found(store.get()), []);
    const other: Store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    other.dispatch({ type: 'file-picked', fileName: `${token}.xlsx`, bytes: files.base });
    other.dispatch({ type: 'answer', field: 'xirr', choice: 'percent' });
    assert.deepEqual([other.get().upload.fileName, other.get().upload.loaded!.source.fileName, found(other.get())], ['[PAN removed].xlsx', '[PAN removed].xlsx', []]);
  });
  test('nor in any part of the workbook: the Read Me and the Source Register name the two files without it', async () => {
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const { bytes, fileName } = wiring.last.xlsx!;
    assert.deepEqual([partsWith(bytes), holds(fileName)], [[], false]);
    const wb = readXlsx(bytes);
    const readMe = new Map(sheetTable(sheetByName(wb, 'Read Me and Controls')).map((r) => [String(r[0]), r[1]]));
    assert.deepEqual([readMe.get('Base file'), readMe.get('Transactions (IRR) file')], [BASE, IRR]);
    const register = sheetTable(sheetByName(wb, 'Source Register')).flat();
    assert.ok(register.includes(BASE) && register.includes(IRR));
  });
  test('nor in any part of a deck', async () => {
    await store.exportDeck();
    const { bytes, fileName } = wiring.last.pptx!;
    assert.deepEqual([partsWith(bytes), holds(fileName)], [[], false]);
    assert.deepEqual(found(store.get()), [], 'and the record of the two files made holds none');
  });
});

describe('a file that is refused or cannot be read, and the other files of a client', () => {
  const fresh = (): Store => {
    const s: Store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    s.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: files.base });
    s.dispatch({ type: 'accept' });
    return s;
  };
  test('the base file and the transactions file', () => {
    const s = fresh();
    s.dispatch({ type: 'irr-unreadable', fileName: `${token} flows.xlsx`, size: 3 });
    assert.equal(s.get().irr.fileName, '[PAN removed] flows.xlsx');
    s.dispatch({ type: 'irr-picked', fileName: `${token} flows.xlsx`, bytes: new Uint8Array([1, 2, 3]) });
    assert.equal(s.get().irr.fileName, '[PAN removed] flows.xlsx');
    s.dispatch({ type: 'file-unreadable', fileName: `${token}.xlsx`, size: 3 });
    assert.deepEqual([s.get().upload.fileName, found(s.get())], ['[PAN removed].xlsx', []]);
  });
  test('a statement and a bonds file of the client: in the slot and in the notice of a pick that came too late', () => {
    const s = fresh();
    s.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: `Statement-${token}.xlsx`, size: 3, why: 'unreadable' });
    s.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: `Bonds-${token}.xlsx`, bytes: new Uint8Array(0) });
    assert.deepEqual([s.get().clientUploads.soa!.fileName, s.get().clientUploads.bonds!.fileName], ['Statement-[PAN removed].xlsx', 'Bonds-[PAN removed].xlsx']);
    s.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: `Late-${token}.xlsx`, size: 3, why: 'unreadable', at: `${s.get().inputKey}:earlier` });
    assert.match(s.get().clientUploads.notice!.text, /^Late-\[PAN removed\]\.xlsx was not read/);
    assert.deepEqual(found(s.get()), []);
  });
  test('a monitor is a vendor\u2019s file, not a client\u2019s: its name stays, also where it looks like such a number', () => {
    const s = fresh();
    s.dispatch({ type: 'monitor-unreadable', kind: 'mf-regular', fileName: 'Index2026a.xlsx', size: 3 });
    assert.equal(s.get().monitors['mf-regular']!.fileName, 'Index2026a.xlsx');
  });
});

describe('the loaders themselves', () => {
  test('give a source record without it; any other name as it is', () => {
    const base = (name: string): string => { const r = loadBaseFile(files.base, name, xlsx, { now }); assert.ok(isLoaded(r)); return r.source.fileName; };
    const irr = (name: string): string => { const r = loadIrrFile(files.irr, name, xlsx, { now }); assert.ok(isLoadedIrr(r)); return r.source.fileName; };
    for (const nameOf of [base, irr]) assert.deepEqual([nameOf(`${token}(1).xlsx`), nameOf('Review 30 Sep 2026.xlsx')], ['[PAN removed](1).xlsx', 'Review 30 Sep 2026.xlsx']);
  });
});
