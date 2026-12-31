// covers: U-71 U-06 E-141 E-156 KI-001 KI-089 D-036
// CR-0069 (W-297): the capital gains report in the page's state (app/src/ui/cg-state.ts through the real store and the real
// reader) and its slot in section 1, drawn with its hooks: read only after a base file is accepted, the four stages, accept,
// replace, remove, a file that cannot be read, an answer about repeated rows (the same file read again), the year, and the
// report cleared with its family (KI-001). It holds back no download, and no browser storage is written. Synthetic files.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStore, exportGateOf, type Store } from '../../../app/src/ui/store.ts';
import { acceptedCg, cgReviewContext } from '../../../app/src/ui/cg-state.ts';
import { CG_WAITING, cgSlotView } from '../../../app/src/views/cg-slot.ts';
import { reportRecordOf } from '../../../app/src/ui/cg-views.ts';
import { isLoadedCg, loadCgFile } from '../../../app/src/ingest/load-cg.ts';
import { loadSheetJS, REPO, writeXlsx } from '../../helpers/sheetjs.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { AS_ON, tabFiles } from '../../helpers/tax-tab-book.ts';
import { cgFixtures, CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';

const files = new Map(cgFixtures(loadSheetJS()).map((f) => [f.id, f.bytes]));
const BOOK = tabFiles().base; // clients Sample Client A and Sample Client B, as the synthetic reports'
const pick = (store: Store, id: string): void => store.dispatch({ type: 'cg-picked', fileName: `${id}.xlsx`, bytes: files.get(id)! });
function open(): { store: Store; raw: Map<string, string> } {
  const prefs = memoryPrefs();
  return { store: createStore({ wiring: nodeWiring(), prefs: prefs.prefs, logos: [] }), raw: prefs.raw };
}
function accepted(): { store: Store; raw: Map<string, string> } {
  const o = open();
  o.store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOOK });
  o.store.dispatch({ type: 'accept' });
  o.store.dispatch({ type: 'as-on', day: AS_ON });
  return o;
}

describe('a PAN in the name of the report\u2019s own file (V-262)', () => {
  const token = ['ABCDE', '1234', 'F'].join(''); // assembled here: no such text stands in the repository
  test('is removed before the name is kept: in the state, in the source record and for a file that cannot be read', () => {
    const { store } = accepted();
    store.dispatch({ type: 'cg-picked', fileName: `Gains_${token}_2026.xlsx`, bytes: files.get('cg-statement')! });
    store.dispatch({ type: 'cg-accept' });
    const s = store.get();
    assert.deepEqual([s.cg.stage, s.cg.fileName, reportRecordOf(s).sources[0]!.fileName], ['review', 'Gains_[PAN removed]_2026.xlsx', 'Gains_[PAN removed]_2026.xlsx']);
    assert.ok(!JSON.stringify([s.cg, reportRecordOf(s)]).includes(token));
    store.dispatch({ type: 'cg-unreadable', fileName: `${token.toLowerCase()}.xlsx`, size: 10 });
    assert.equal(store.get().cg.fileName, '[PAN removed].xlsx');
  });
  test('and by the loader itself', () => {
    const r = loadCgFile(files.get('cg-statement')!, `Gains ${token}.xlsx`, loadSheetJS(), { now: () => '2026-10-01T00:00:00.000Z' });
    assert.ok(isLoadedCg(r));
    assert.equal(r.source.fileName, 'Gains [PAN removed].xlsx');
  });
});

describe('the report in the store', () => {
  test('nothing is read before a base file is accepted', () => {
    const { store } = open();
    pick(store, 'cg-statement');
    assert.deepEqual([store.get().cg.fileName, store.get().cg.loaded], [null, null]);
    store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOOK });
    pick(store, 'cg-statement');
    assert.equal(store.get().cg.loaded, null, 'picked but not accepted: still waiting');
  });
  test('pick, read, accept: joined to the review\'s investors; in use only once accepted; no download held back, nothing stored', () => {
    const { store, raw } = accepted();
    const gate = exportGateOf(store.get());
    const kept = [...raw.keys()];
    pick(store, 'cg-statement');
    const s = store.get();
    assert.deepEqual([s.cg.stage, s.cg.fileName, s.cg.error], ['validate', 'cg-statement.xlsx', null]);
    assert.equal(s.cg.loaded!.cg.lots.length, 25);
    assert.deepEqual(s.cg.loaded!.cg.persons.map((p) => [p.label, p.inReview, p.clientId]), s.review!.clients.map((c) => [c.label, true, c.id]));
    assert.equal(acceptedCg(s), null, 'read is not accepted');
    store.dispatch({ type: 'cg-accept' });
    assert.equal(store.get().cg.stage, 'review');
    assert.equal(acceptedCg(store.get()), store.get().cg.loaded);
    assert.deepEqual(exportGateOf(store.get()), gate, 'the gate is as before');
    assert.deepEqual([...raw.keys()], kept, 'nothing written to the browser\'s storage');
    const before = store.get();
    store.dispatch({ type: 'cg-accept' });
    assert.equal(store.get(), before, 'a second accept changes nothing');
  });
  test('replace, remove, a file the browser cannot read, a file that is not a workbook', () => {
    const { store } = accepted();
    pick(store, 'cg-statement');
    store.dispatch({ type: 'cg-accept' });
    store.dispatch({ type: 'cg-year', year: 2025 });
    const key = store.get().cg.inputKey;
    pick(store, 'cg-statement-pan-persons');
    assert.deepEqual([store.get().cg.stage, store.get().cg.inputKey, store.get().cg.year], ['validate', key + 1, null], 'a new report waits for Accept again');
    store.dispatch({ type: 'cg-remove' });
    assert.deepEqual([store.get().cg.stage, store.get().cg.loaded, store.get().cg.fileName, store.get().cg.inputKey], [null, null, null, key + 2]);
    store.dispatch({ type: 'cg-unreadable', fileName: 'gone.xlsx', size: 10 });
    assert.equal(store.get().cg.error?.kind, 'unreadable');
    store.dispatch({ type: 'cg-picked', fileName: 'notes.xlsx', bytes: new Uint8Array([1, 2, 3, 4]) });
    // read as a sheet of text without a header: refused in the slot's words, never accepted
    const slot = cgSlotView(store.get().cg, true);
    assert.deepEqual([slot.chip, slot.canAccept], ['Refused', false], JSON.stringify(store.get().cg.error));
    store.dispatch({ type: 'cg-accept' });
    assert.equal(acceptedCg(store.get()), null, 'nothing to accept');
  });
  test('a blank file is called blank: the template as it is, a workbook without a filled cell, a file of no length (V-262)', () => {
    const { store } = accepted();
    const said = (bytes: Uint8Array): string | null => { store.dispatch({ type: 'cg-picked', fileName: 'blank.xlsx', bytes }); return cgSlotView(store.get().cg, true).refusal; };
    const xlsx = loadSheetJS();
    const empty = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(empty, xlsx.utils.aoa_to_sheet([['', '  '], []]), 'Sheet1');
    const none = 'Refused: the file is blank: no sheet has a filled cell.';
    assert.deepEqual([said(files.get('cg-template-blank')!), said(writeXlsx(xlsx, empty)), said(new Uint8Array(0))],
      ['Refused: the file is blank: the sheet "Capital Gains" has its column headings and no row under them.', none, none]);
    // a file with something in it keeps its own reason
    assert.match(said(files.get('cg-statement-not-template')!) ?? '', /^Refused: no sheet has the required columns of a capital gains report/);
  });
  test('a report with no header, or with no sale, is read but can never be accepted', () => {
    const { store } = accepted();
    for (const id of ['cg-statement-not-template', 'cg-template-blank', 'cg-statement-duplicate-column']) {
      pick(store, id);
      store.dispatch({ type: 'cg-accept' });
      assert.equal(store.get().cg.stage, 'validate', id);
      assert.equal(acceptedCg(store.get()), null, id);
    }
  });
  test('an answer about repeated rows reads the same file again: one sale, then every sale; the report stays accepted', () => {
    const { store } = accepted();
    pick(store, 'cg-statement');
    store.dispatch({ type: 'cg-accept' });
    const first = store.get().cg.loaded!;
    const [one] = first.cg.events;
    store.dispatch({ type: 'cg-repeat', eventId: one!.id, answer: 'once' });
    let s = store.get().cg;
    assert.deepEqual([s.stage, s.loaded!.source.id === first.source.id, s.loaded!.cg.questions.length], ['review', true, 4]);
    assert.equal(s.loaded!.cg.events.find((e) => e.id === one!.id)!.answer, 'once');
    store.dispatch({ type: 'cg-repeat', eventId: null, answer: 'as-stated' });
    s = store.get().cg;
    assert.deepEqual([s.loaded!.cg.questions.length, s.loaded!.cg.events.map((e) => e.answer)], [0, Array(5).fill('as-stated')]);
    store.dispatch({ type: 'cg-repeat', eventId: one!.id, answer: 'once' });
    assert.deepEqual(store.get().cg.loaded!.cg.events.map((e) => e.answer), ['once', 'as-stated', 'as-stated', 'as-stated', 'as-stated'], 'one sale answered on its own afterwards');
    const before = store.get();
    store.dispatch({ type: 'cg-repeat', eventId: 'no-such-sale', answer: 'once' });
    assert.equal(store.get(), before);
  });
  test('KI-001: another base file, an unreadable one and Remove of the base file each clear the report', () => {
    for (const act of [
      (s: Store) => s.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: BOOK }),
      (s: Store) => s.dispatch({ type: 'file-unreadable', fileName: 'next.xlsx', size: 3 }),
      (s: Store) => s.dispatch({ type: 'remove' }),
    ]) {
      const { store } = accepted();
      pick(store, 'cg-statement');
      store.dispatch({ type: 'cg-accept' });
      act(store);
      assert.deepEqual([store.get().cg.loaded, store.get().cg.fileName, store.get().cg.stage], [null, null, null]);
    }
  });
  test('the review the report is read against: each investor by the file\'s name and the analyst\'s; the family\'s name only when typed', () => {
    const { store } = accepted();
    assert.equal(cgReviewContext(store.get()).familyLabel, null);
    store.dispatch({ type: 'family-label', label: 'Family A' });
    const b = store.get().review!.clients.find((c) => c.label === CLIENT_B)!;
    store.dispatch({ type: 'client-label', clientId: b.id, label: 'Other Client Z' });
    const ctx = cgReviewContext(store.get());
    assert.equal(ctx.familyLabel, 'Family A');
    assert.deepEqual(ctx.clients.map((c) => [c.label, c.displayLabel ?? null]), [[CLIENT_A, ctx.clients[0]!.displayLabel ?? null], [CLIENT_B, 'Other Client Z']]);
    // the name given under Review inputs joins the report's "Other Client Z" to that investor
    pick(store, 'cg-statement-bad-cells');
    const lot = store.get().cg.loaded!.cg.lots.find((l) => l.accountLabel === 'Other Client Z')!;
    assert.deepEqual([lot.clientId, lot.inReview], [b.id, true]);
  });
  test('the blank template is saved through the wiring, before any file', () => {
    let saved = 0;
    const store = createStore({ wiring: { ...nodeWiring(), downloadCgTemplate: () => { saved++; } }, prefs: memoryPrefs().prefs, logos: [] });
    store.downloadCgTemplate();
    assert.equal(saved, 1);
    createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).downloadCgTemplate(); // a wiring without one: nothing
  });
});

describe('the slot in section 1, drawn', async () => {
  type VNode = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
  const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'cg-slot-entry.tsx'))) as { options: Record<string, unknown>; h: (...a: unknown[]) => unknown; CgSlot: unknown };
  const begin = mod.options['__r'] as (v: unknown) => void;
  const draw = (store: Store): VNode[] => {
    const out: VNode[] = [];
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n === null || typeof n !== 'object') return;
      const v = n as VNode;
      if (typeof v.type === 'function') { begin({ __c: { __h: [], props: v.props, setState: () => undefined } }); walk((v.type as (p: unknown) => unknown)(v.props)); return; }
      out.push(v);
      walk(v.props.children);
    };
    walk(mod.h(mod.CgSlot, { state: store.get(), store }));
    return out;
  };
  const textOf = (n: unknown): string => (Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' ? textOf((n as VNode).props.children) : n == null || typeof n === 'boolean' ? '' : String(n));
  const byId = (els: VNode[], id: string): VNode => { const e = els.find((x) => x.props['id'] === id); assert.ok(e, id); return e; };

  test('before a base file: disabled, with the reason tied to the input; the template can be downloaded', () => {
    const els = draw(open().store);
    const input = byId(els, 'cg-file-input');
    assert.deepEqual([input.props['type'], input.props['disabled'], input.props['aria-describedby']], ['file', true, 'cg-file-disabled cg-file-status']);
    assert.equal(textOf(byId(els, 'cg-file-disabled')), CG_WAITING);
    assert.ok(els.some((e) => e.type === 'label' && e.props['for'] === 'cg-file-input' && textOf(e) === 'Capital gains report (optional)'));
    assert.equal(textOf(byId(els, 'download-cg-template')), 'Download the blank template');
    assert.equal(byId(els, 'download-cg-template').props['disabled'], undefined);
    assert.equal(byId(els, 'remove-cg-file').props['disabled'], true);
    assert.equal(byId(els, 'accept-cg-file').props['aria-disabled'], 'true');
  });
  test('read, then accepted, then removed, with the slot\'s own buttons; the state is said in a status line', () => {
    const { store } = accepted();
    pick(store, 'cg-statement');
    let els = draw(store);
    assert.equal(byId(els, 'cg-file-status').props['role'], 'status');
    assert.match(textOf(byId(els, 'cg-file-status')), /^cg-statement\.xlsx, /);
    assert.match(textOf(byId(els, 'cg-import-notes')), /^Read: 11 sales in 25 rows, for 2 investors/);
    assert.equal(byId(els, 'accept-cg-file').props['aria-disabled'], undefined);
    assert.equal(byId(els, 'accept-cg-file').props['aria-describedby'], 'accept-cg-reason');
    assert.ok(!els.some((e) => e.props['id'] === 'cg-to-tax'), 'section 7 shows nothing of it yet');
    (byId(els, 'accept-cg-file').props['onClick'] as () => void)();
    assert.equal(store.get().cg.stage, 'review');
    els = draw(store);
    assert.match(textOf(byId(els, 'accept-cg-reason')), /^Accepted: section 7 shows/);
    const to = byId(els, 'cg-to-tax'); // V-262, F15: beside the line that names section 7, the way there
    assert.deepEqual([to.type, to.props['href'], textOf(to)], ['a', '#taxation', 'Go to section 7 (Taxation)']);
    (byId(els, 'remove-cg-file').props['onClick'] as () => void)();
    assert.equal(store.get().cg.loaded, null);
    assert.ok(!draw(store).some((e) => e.props['id'] === 'cg-import-notes' || e.props['id'] === 'cg-to-tax'));
  });
  test('a refused report says why and shows nothing of it', () => {
    const { store } = accepted();
    pick(store, 'cg-statement-not-template');
    const els = draw(store);
    assert.match(textOf(byId(els, 'cg-file-status')), /Refused: /);
    assert.ok(!els.some((e) => e.props['id'] === 'cg-import-notes'));
    assert.ok(els.some((e) => e.props['class'] === 'upload-slot is-error'));
  });
});
