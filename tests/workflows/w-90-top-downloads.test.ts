// covers: U-45 U-46 U-47 U-68 U-56 KI-394 M9a (ticket W90: the downloads in the top bar)
// The owner's item 13 (7 Dec 2026, "Top bar, always visible"): the slide and workbook downloads and the deck picker are drawn
// in the Downloads panel under the review bar (ui/components/downloads-panel.tsx), on every section, and no longer in
// section 2. Five hand-worked states through the real store and the real components (drawn in Node with their hooks; the
// browser check is tests/browser/top-downloads.cdp.mjs): no base file; a base file accepted with every check passed; a High
// check open; a file being prepared; a file refused because an input changed meanwhile. What is allowed and every sentence
// of refusal are the store's and are unchanged; this file proves the panel shows them. Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../helpers/sheetjs.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import type { Wiring } from '../../app/src/ui/wiring.ts';
import { createStore, EXPORT_STALE, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { TAB_BOOK, tabFiles } from '../helpers/tax-tab-book.ts';
import { dateCell, fundRow } from '../fixtures/make-irr-files.ts';
import { NO_TRANSACTIONS_NOTE } from '../../app/src/views/deck-picker-vm.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const ENTRY = path.join(REPO, 'tests', 'helpers', 'downloads-panel-entry.tsx');
const AS_ON = ymdToDay(2026, 9, 30);
const BLOCKED = 'Exports are blocked until these are resolved:';

type VNode = { type: unknown; key?: unknown; props: Record<string, unknown> & { children?: unknown } };
type Fake = { __h: unknown[]; props: unknown; setState: () => void };
type Panel = { options: Record<string, unknown>; DownloadsPanel: unknown; DownloadsContent: unknown; DOWNLOADS_REGION: { id: string; n: null; title: string } };

/**
 * Draws a tree as Preact would on its first and later passes, without a DOM: each function component is called with its
 * hook state kept by its place in the tree (preact/hooks reads the component through options.__r, as on a real render);
 * a class (the error boundary) is constructed once and its render called. Effects never run (the panel's components have
 * none). The result holds host elements only, with their props (handlers included) and drawn children.
 */
function drawer(panel: Panel) {
  const hooks = new Map<string, Fake>();
  const classes = new Map<string, { props: unknown; state: unknown; render(): unknown; componentDidCatch(e: unknown): void; setState(u: unknown): void }>();
  const beginRender = panel.options['__r'] as (v: { __c: Fake }) => void;
  const expand = (n: unknown, at: string): unknown => {
    if (n === null || n === undefined || typeof n === 'boolean' || typeof n === 'string' || typeof n === 'number') return n;
    if (Array.isArray(n)) return n.map((c, i) => expand(c, `${at}.${i}`));
    const v = n as VNode;
    if (typeof v.type === 'function') {
      const fn = v.type as ((p: unknown) => unknown) & { prototype?: { render?: unknown }; name: string };
      const here = `${at}/${fn.name}${v.key !== undefined && v.key !== null ? `#${String(v.key)}` : ''}`;
      if (fn.prototype && typeof fn.prototype.render === 'function') {
        let inst = classes.get(here);
        if (!inst) {
          inst = new (fn as unknown as new (p: unknown) => NonNullable<typeof inst>)(v.props);
          const b = inst;
          b.setState = (u: unknown) => { b.state = { ...(b.state as object), ...(u as object) }; };
          classes.set(here, inst);
        }
        inst.props = v.props;
        try {
          return expand(inst.render(), here);
        } catch (err) {
          inst.componentDidCatch(err);
          return expand(inst.render(), here);
        }
      }
      let fake = hooks.get(here);
      if (!fake) {
        fake = { __h: [], props: v.props, setState: () => undefined };
        hooks.set(here, fake);
      }
      beginRender({ __c: fake });
      return expand(fn(v.props), here);
    }
    return { type: v.type, props: { ...v.props, children: expand(v.props.children, `${at}/${String(v.type)}`) } };
  };
  return (node: unknown) => expand(node, '');
}

/** Every host element of a drawn tree. */
function elements(tree: unknown): VNode[] {
  const out: VNode[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n && typeof n === 'object' && 'props' in n) {
      out.push(n as VNode);
      walk((n as VNode).props.children);
    }
  };
  walk(tree);
  return out;
}

type View = { text: string; byId: Map<string, string>; el: (id: string) => VNode | undefined; ids: string[] };
async function view(store: Store, draw: (n: unknown) => unknown): Promise<View> {
  const panel = (await loadTsx(ENTRY)) as unknown as Panel;
  const tree = draw(h(panel.DownloadsPanel as never, { store, state: store.get(), open: true, onEscape: () => undefined }));
  const all = elements(tree);
  const r = render(tree);
  return { text: r.text, byId: r.byId, el: (id) => all.find((e) => e.props['id'] === id), ids: all.map((e) => e.props['id']).filter((x): x is string => typeof x === 'string') };
}
const newDrawer = async () => drawer((await loadTsx(ENTRY)) as unknown as Panel);

/** A store with a base file accepted (as the analyst does it in section 1), optionally the catalogue acknowledged. */
function reviewed(id: string, o: { ack?: boolean; wiring?: Wiring; bytes?: Uint8Array } = {}): Store {
  const store = createStore({ wiring: o.wiring ?? nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  const f: { bytes: Uint8Array; answers?: object } = o.bytes ? { bytes: o.bytes } : fixtureById(id);
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (o.ack !== false) acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return store;
}

/** A wiring whose slide and workbook downloads wait for `hold`'s release and ask stillCurrent before saving (as ui/wiring.ts). */
function heldWiring() {
  const inner = nodeWiring();
  let gate: Promise<void> = Promise.resolve();
  const saved: string[] = [];
  const wiring: Wiring = {
    ...inner,
    exportDeck: async (review, vm, logo, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return null;
      saved.push('slide');
      return inner.exportDeck(review, vm, logo);
    },
    exportWorkbook: async (review, vm, returns, extra, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return null;
      saved.push('workbook');
      return inner.exportWorkbook(review, vm, returns, extra);
    },
  };
  const hold = () => {
    let release: () => void = () => undefined;
    gate = new Promise<void>((r) => { release = r; });
    return release;
  };
  return { wiring, saved, hold };
}
const exportsOf = (store: Store) => store.get().exportLog.filter((e) => e.kind === 'export').length;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const DOWNLOAD_IDS = (v: View) => v.ids.filter((id) => id === 'download-deck' || id === 'download-workbook' || id.startsWith('deck-download-'));

describe('ticket W90: the Downloads panel, five hand-worked states', () => {
  test('1. no base file: both downloads not available, the reason "No accepted review."; no picker; a click calls nothing', async () => {
    let calls = 0;
    const inner = nodeWiring();
    const store = createStore({ wiring: { ...inner, exportDeck: async (...a) => { calls++; return inner.exportDeck(...a); }, exportWorkbook: async (...a) => { calls++; return inner.exportWorkbook(...a); } }, prefs: memoryPrefs().prefs, logos: [] });
    const v = await view(store, await newDrawer());
    assert.equal(v.el('download-deck')?.props['aria-disabled'], 'true');
    assert.equal(v.el('download-workbook')?.props['aria-disabled'], 'true');
    assert.equal(v.byId.get('downloads-gate'), `${BLOCKED} No accepted review.`);
    assert.equal(v.el('deck-picker'), undefined, 'no picker without a review');
    assert.equal(v.el('group-presentation'), undefined);
    assert.equal(v.el('group-downloads-heading') !== undefined, true);
    assert.doesNotMatch(v.byId.get('group-downloads') ?? '', /PREVIEW|Files:/, 'no group note and no file name without a review');
    (v.el('download-deck')!.props['onClick'] as () => void)();
    (v.el('download-workbook')!.props['onClick'] as () => void)();
    await tick();
    assert.equal(calls, 0);
    assert.equal(store.get().busy, null);
  });

  test('2. family-a accepted, every check passed: every download available; the file names; the same panel on every section', async () => {
    const store = reviewed('family-a');
    const v = await view(store, await newDrawer());
    assert.equal(v.el('download-deck')?.props['aria-disabled'], undefined);
    assert.equal(v.el('download-workbook')?.props['aria-disabled'], undefined);
    assert.equal(v.byId.get('downloads-gate'), 'Files: Family_Asset_Allocation_2026-09-30_PREVIEW.pptx and Family_Portfolio_Overview_2026-09-30_PREVIEW.xlsx.');
    assert.equal(v.el('deck-download-full')?.props['aria-disabled'], undefined);
    assert.match(v.byId.get('deck-detail-full') ?? '', /File: Family_Portfolio_Review_2026-09-30_PREVIEW\.pptx/);
    // The panel reads the store only, never the section: opening another section changes nothing in it.
    for (const sectionId of ['uploads', 'overview', 'observations', 'analytics', 'holdings']) {
      store.dispatch({ type: 'section-shown', sectionId });
      assert.equal((await view(store, await newDrawer())).text, v.text, sectionId);
    }
  });

  test('CR-0072: no transactions file: one quiet line says what one would add, and no download waits for it; with one accepted the line goes', async () => {
    // the book of section 7's tests, its transactions with their closing values on the as-on date
    const closing = TAB_BOOK.book.map((r) => fundRow(r.client, r.name, '', r.asset, dateCell(2026, 9, 30), null, 'Closing', null, r.mv, r.dist));
    const { base, irr } = tabFiles({ ...TAB_BOOK, flows: [...TAB_BOOK.flows, ...closing] }), store = reviewed('tab-book', { bytes: base });
    /** Whether each client's Grand Total on Portfolio Holdings prints a return: the portfolio's own, of all its transactions together. */
    const whole = (): boolean[] => buildHoldingsVM(store.get().review!, { returns: store.get().irr.returns, deck: true }).clients.map((c) => { const x = c.rows.find((r) => r.level === 'grand')!.cells.xirr; return /\d%$/.test(x.text) && x.marker !== 'average'; });
    const v = await view(store, await newDrawer());
    assert.deepEqual(whole(), [false, false]);
    assert.equal(v.byId.get('deck-no-transactions'), NO_TRANSACTIONS_NOTE);
    assert.equal(v.el('deck-no-transactions')?.props['class'], 'muted');
    assert.equal(v.el('deck-download-full')?.props['aria-disabled'], undefined);
    assert.ok(!(v.byId.get('deck-gate') ?? '').includes('transactions'));
    store.dispatch({ type: 'irr-picked', fileName: 'tab-irr.xlsx', bytes: irr });
    assert.ok((await view(store, await newDrawer())).el('deck-no-transactions'), 'read, not yet accepted: the deck is still made without it');
    store.dispatch({ type: 'irr-accept' });
    assert.notEqual(store.get().irr.returns, null);
    const w = await view(store, await newDrawer());
    assert.equal(w.el('deck-no-transactions'), undefined);
    // what the line promises is what the deck then gains: the portfolio's return, and slides that were out of it for want of the file
    assert.deepEqual(whole(), [true, true]);
    for (const id of ['C-34', 'C-36']) assert.deepEqual([v, w].map((x) => x.el(`deck-pick-${id}`)?.props['disabled']), [true, false], id);
  });

  test('3. a High check open (syn-standard, not acknowledged): every download not available, both gates list the reason; a click does nothing', async () => {
    let calls = 0;
    const inner = nodeWiring();
    const wiring: Wiring = { ...inner, exportDeck: async (...a) => { calls++; return inner.exportDeck(...a); }, exportWorkbook: async (...a) => { calls++; return inner.exportWorkbook(...a); }, exportFrameDeck: async (...a) => { calls++; return inner.exportFrameDeck!(...a); } };
    const store = reviewed('syn-standard', { ack: false, wiring });
    const v = await view(store, await newDrawer());
    const ids = DOWNLOAD_IDS(v);
    assert.ok(ids.length >= 3, ids.join());
    for (const id of ids) assert.equal(v.el(id)?.props['aria-disabled'], 'true', id);
    assert.match(v.byId.get('downloads-gate') ?? '', /^Exports are blocked until these are resolved: .*above the 5% limit/);
    assert.match(v.byId.get('deck-gate') ?? '', /Exports are blocked until these are resolved: .*above the 5% limit/);
    for (const id of ids) (v.el(id)!.props['onClick'] as () => void)();
    await tick();
    assert.equal(calls, 0);
    assert.equal(store.get().busy, null);
  });

  test('4. a workbook being prepared: its button busy with its busy label, every other download not available; the audit has one entry at the end', async () => {
    const held = heldWiring();
    const store = reviewed('family-a', { wiring: held.wiring });
    const draw = await newDrawer();
    const log = exportsOf(store);
    const release = held.hold();
    ((await view(store, draw)).el('download-workbook')!.props['onClick'] as () => void)();
    assert.equal(store.get().busy, 'xlsx');
    const v = await view(store, draw);
    assert.equal(v.el('download-workbook')?.props['aria-busy'], 'true');
    assert.equal(v.byId.get('download-workbook'), 'Preparing the workbook');
    for (const id of DOWNLOAD_IDS(v)) assert.equal(v.el(id)?.props['aria-disabled'], 'true', id);
    release();
    for (let i = 0; i < 50 && store.get().busy !== null; i++) await tick();
    assert.equal(store.get().busy, null);
    assert.deepEqual(held.saved, ['workbook']);
    assert.equal(exportsOf(store), log + 1);
    const after = await view(store, draw);
    assert.equal(after.byId.get('download-workbook'), 'Download the workbook (Excel)');
    assert.equal(after.el('download-workbook')?.props['aria-disabled'], undefined);
  });

  test('5. refused because the label changed meanwhile: nothing saved, no audit entry, the EXPORT_STALE line (role alert) stays in the panel', async () => {
    for (const [button, text, kind] of [['download-workbook', EXPORT_STALE.workbook, 'workbook'], ['download-deck', EXPORT_STALE.slide, 'slide']] as const) {
      const held = heldWiring();
      const store = reviewed('family-a', { wiring: held.wiring });
      const draw = await newDrawer();
      const log = exportsOf(store);
      const release = held.hold();
      ((await view(store, draw)).el(button)!.props['onClick'] as () => void)();
      store.dispatch({ type: 'family-label', label: 'Another Synthetic Label' });
      release();
      for (let i = 0; i < 50 && store.get().busy !== null; i++) await tick();
      await tick();
      assert.deepEqual(held.saved, [], kind);
      assert.equal(exportsOf(store), log, `${kind}: no audit entry`);
      const v = await view(store, draw);
      const alert = elements(draw(h(((await loadTsx(ENTRY)) as unknown as Panel).DownloadsPanel as never, { store, state: store.get(), open: false, onEscape: () => undefined })))
        .find((e) => e.props['role'] === 'alert' && e.props['class'] === 'field-error');
      assert.ok(alert, `${kind}: the problem line, role alert, also while the panel is closed (hidden, still mounted)`);
      assert.equal(render(alert).text, text);
      assert.match(v.text, new RegExp(text.replace(/[.:]/g, '\\$&')));
      // A new accepted review (a new base file) draws the downloads afresh: the last family's refusal is not kept (amendment 7).
      store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: fixtureById('family-a').bytes });
      for (const [k, val] of Object.entries(fixtureById('family-a').answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: val as never });
      store.dispatch({ type: 'accept' });
      assert.doesNotMatch((await view(store, draw)).text, new RegExp(text.replace(/[.:]/g, '\\$&')), `${kind}: cleared by a new review`);
    }
  });
});

describe('ticket W90: the panel itself', () => {
  test('closed it stays mounted and hidden; open it is a labelled region that can take focus; the error boundary names the panel', async () => {
    const store = reviewed('family-a');
    const panel = (await loadTsx(ENTRY)) as unknown as Panel;
    const draw = await newDrawer();
    const closed = elements(draw(h(panel.DownloadsPanel as never, { store, state: store.get(), open: false, onEscape: () => undefined })));
    const root = closed.find((e) => e.props['id'] === 'downloads-panel')!;
    assert.equal(root.props['hidden'], true);
    assert.equal(root.props['role'], 'region');
    assert.equal(root.props['aria-label'], 'Downloads');
    assert.equal(root.props['tabIndex'], -1);
    assert.ok(closed.some((e) => e.props['id'] === 'download-deck'), 'the ids exist while closed');
    let escaped = 0;
    const open = elements(draw(h(panel.DownloadsPanel as never, { store, state: store.get(), open: true, onEscape: () => { escaped++; } })));
    const openRoot = open.find((e) => e.props['id'] === 'downloads-panel')!;
    assert.equal(openRoot.props['hidden'], false);
    (openRoot.props['onKeyDown'] as (e: { key: string }) => void)({ key: 'Tab' });
    (openRoot.props['onKeyDown'] as (e: { key: string }) => void)({ key: 'Escape' });
    assert.equal(escaped, 1);
    assert.deepEqual({ ...panel.DOWNLOADS_REGION }, { id: 'downloads', n: null, title: 'Downloads panel' });
  });

  test('a throw inside the panel shows the card naming the panel and blocks the downloads with that reason', async () => {
    const store = reviewed('family-a');
    const panel = (await loadTsx(ENTRY)) as unknown as Panel;
    const draw = await newDrawer();
    draw(h(panel.DownloadsPanel as never, { store, state: { ...store.get(), vm: { ...store.get().vm!, meta: null } }, open: true, onEscape: () => undefined }));
    const errors = store.get().sectionErrors;
    assert.equal(errors.length, 1);
    assert.equal(errors[0]!.sectionId, 'downloads');
    const v = render(draw(h(panel.DownloadsPanel as never, { store, state: { ...store.get(), vm: { ...store.get().vm!, meta: null } }, open: true, onEscape: () => undefined })));
    assert.match(v.text, /The Downloads panel could not be shown/);
    assert.ok(!v.byId.has('download-deck'), 'the card replaces the downloads');
  });

  test('section 2 no longer draws the downloads or the picker; the review bar has the Downloads button', () => {
    const s2 = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'sections', 's2-overview.tsx'), 'utf8');
    assert.doesNotMatch(s2, /<Downloads\b|<DeckPicker\b|group-downloads|group-presentation/);
    assert.match(s2, /<NotClassifiedNotice review=\{review\} \/>\s*<\/>/, 'the notice is the last group of section 2');
    const bar = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'components', 'review-bar.tsx'), 'utf8');
    assert.match(bar, /id="top-downloads"/);
    assert.match(bar, /aria-controls="downloads-panel"/);
    assert.match(bar, /aria-expanded=\{downloads\.open \? 'true' : 'false'\}/);
    const app = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'App.tsx'), 'utf8');
    assert.equal((app.match(/<DownloadsPanel\b/g) ?? []).length, 1, 'one panel, so one instance of each id');
    assert.doesNotMatch(app, /document\.addEventListener\('keydown'/, 'Escape is handled on the button and the panel only');
  });
});
