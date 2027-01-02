// covers: E-70 C-34 C-35 C-36 C-37 C-38
// W-176: the Taxation slides, one test each: every table cell equal to the tab's view-model (views/tax-vm.ts), native
// tables (no picture), inside the content area; long names and many rows run onto further slides; without an IRR file no
// Taxation slide is offered, each with the tab's own sentence as the reason.

import { proseCopy } from '../../../app/src/exports/pptx/prose.ts'; // the slide's words (D-029)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckPlanOf, TAX_SLIDES } from '../../../app/src/views/deck-picker-vm.ts';
import { buildTaxVM, clientKeyOf, NO_TAX, TAX_ADVISER, TAX_NO_IRR, type TaxChoice, type TaxVM } from '../../../app/src/views/tax-vm.ts';
import { renderC34, renderC36, renderC38 } from '../../../app/src/exports/pptx/components/C-34-taxation.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { displayText } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide, type Table } from '../../helpers/slide-inventory.ts';
import { assertContentArea, deckOf } from './sheet-deck.ts';
import { flow, hold, tabStore, TAB_BOOK, type TabBook } from '../../helpers/tax-tab-book.ts';
import { REST_BOOK, REST_FUND } from '../../helpers/plan-tax-book.ts';
import type { Figure } from '../../../app/src/views/overview-vm.ts';
import { ASSERTED, ASSERTED_W115B, ASSERTED_W115D, ASSERTED_W163, scanDeck } from '../../helpers/deck-engine-text-scan.ts';

const lib = loadPptxGenJS();
const NOW = (): string => '2026-12-17T00:00:00.000Z';
type On = Extract<TaxVM, { kind: 'tax' }>;
const store = tabStore();
const keys = store.get().review!.clients.map((c) => clientKeyOf(c.id));
const entered: TaxChoice = { slab: Object.fromEntries(keys.map((k) => [k, 30])), used: Object.fromEntries(keys.map((k) => [k, 0])) };
store.dispatch({ type: 'tax-choice', choice: entered });
const vm = buildTaxVM(store.get().review, store.get().irr.loaded!.irr, null, entered) as On;
const ft = (f: Figure): string => displayText(f.display);
const body = (t: Table): string[][] => t.rows.slice(1).map((r) => r.cells.map((c) => c.text));
const tablesOf = (slides: Slide[], id: string): Table[] => slides.flatMap((s) => s.tables.filter((t) => t.name.startsWith(`${id} `)));

describe('the Taxation slides of the full deck, cell for cell (W-176)', async () => {
  const out = await buildScreenDeck({ ...deckInputsOf(store.get())!, irrReturns: null }, { scope: 'section', sectionId: 'taxation' }, { logo: null, now: NOW }, lib);
  assert.equal(out.kind, 'deck');
  const inv = await slideInventory((out as { bytes: Uint8Array }).bytes, lib.JSZip);
  const slides = inv.slides;
  test('the five slides, in the live deck\'s order, each a native table inside the content area', () => {
    assert.deepEqual((out as { slideIds: string[] }).slideIds.filter((x) => x.startsWith('C-3')), ['C-34', 'C-35', 'C-36', 'C-37', 'C-38']);
    for (const s of slides) {
      assert.ok(!/<p:pic\b/.test(s.xml) || s.shapes.every((o) => !o.name.startsWith('C-3')), `slide ${s.index}: no picture of a table`);
      if (s.tables.some((t) => /^C-3[4-8] /.test(t.name))) assertContentArea(s);
    }
  });
  test('no engine word and no retired word on any Taxation slide or notes page (W-163: portfolio file, transactions file)', async () => {
    const forms = [...ASSERTED, ...ASSERTED_W115B, ...ASSERTED_W115D, ...ASSERTED_W163].map((f) => f.id);
    const r = await scanDeck((out as { bytes: Uint8Array }).bytes, vm.holdings.map((h) => h.name));
    assert.deepEqual(r.hits.filter((h) => forms.includes(h.form)).map((h) => `${h.part}: ${h.match}`), []);
  });
  test('C-34: the class rows and the three tiles are the view-model\'s', () => {
    const t = tablesOf(slides, 'C-34');
    assert.deepEqual(t.flatMap(body), proseCopy(vm.classes).map((c) => [c.cls, c.ltAfter, c.ltRate, c.stRate, 'figure' in c.lt ? ft(c.lt.figure) : c.lt.text, 'figure' in c.st ? ft(c.st.figure) : c.st.text, ft(c.gl), ft(c.cmv)]));
    const s = slides.find((x) => x.tables.some((y) => y.name.startsWith('C-34 ')))!;
    assert.equal(s.shapes.find((o) => o.name === 'C-34 ltcg value')!.text, ft(vm.kpis.lt));
    assert.equal(s.shapes.find((o) => o.name === 'C-34 total value')!.text, ft(vm.kpis.gl));
    // D526: the gain of what is still held, by its one name, here and on the tile of section 7
    for (const said of [s.shapes.find((o) => o.name === 'C-34 total label')!.text, vm.kpiLabels.gl]) assert.ok(said.startsWith(`Unrealised Gain/Loss ${vm.unitHead} `), said);
  });
  test('C-35: product, asset class and the grand total', () => {
    const t = tablesOf(slides, 'C-35');
    const row = (r: On['grand'], label = r.label) => [label, String(r.n), ft(r.cmv), ft(r.lt), ft(r.st), ft(r.unclass), ...(vm.fundColumn ? [ft(r.fund)] : []), ft(r.gl)];
    assert.deepEqual(t.flatMap(body), [...vm.products.map((r) => row(r)), ...vm.assets.map((r) => row(r)), row(vm.grand, 'All products, all asset classes')]);
  });
  test('C-36: a banner per class, its holdings, the grand total last', () => {
    const rows = tablesOf(slides, 'C-36').flatMap(body);
    const want: string[][] = [];
    for (const c of vm.classes) {
      if (!c.holdings.length) continue;
      want.push([`${c.cls}: ${c.n} holding${c.n === 1 ? '' : 's'}`, '', '', '', '', '', 'text' in c.lt ? c.lt.text : ft(c.ltCmv), 'figure' in c.lt ? ft(c.lt.figure) : c.lt.text, '', 'text' in c.st ? c.st.text : ft(c.stCmv), 'figure' in c.st ? ft(c.st.figure) : c.st.text, String(c.lots)]);
      for (const h of c.holdings) {
        const s = h.split;
        want.push([h.name, h.client, h.units, h.first, h.latest, ...('why' in s ? Array(6).fill(s.short) : [s.ltUnits, ft(s.ltCmv), ft(s.ltGain), s.stUnits, ft(s.stCmv), ft(s.stGain)]), String(h.lots)]);
      }
    }
    const T = vm.classTotal;
    want.push([`GRAND TOTAL: ${T.nPos} holdings`, '', '', '', '', '', ft(T.ltCmv), ft(T.lt), '', ft(T.stCmv), ft(T.st), String(T.lots)]);
    assert.deepEqual(rows, proseCopy(want));
  });
  test('C-37: the tiles and the pools added up by class and head, as the live deck', () => {
    const h = vm.harvest as Exclude<On['harvest'], null | { why: string }>;
    const rows = tablesOf(slides, 'C-37').flatMap(body);
    const cell = (x: { figure: Figure } | { text: string }): string => ('figure' in x ? ft(x.figure) : x.text);
    assert.deepEqual(rows.slice(0, h.deckPools.length), proseCopy(h.deckPools).map((p) => [p.cls, p.term, p.rate, ft(p.gross), cell(p.used), ft(p.left), cell(p.tax)]));
    const s = slides.find((x) => x.tables.some((y) => y.name.startsWith('C-37 ')))!;
    assert.equal(s.shapes.find((o) => o.name === 'C-37 before value')!.text, ft(h.kpis.before));
    assert.equal(s.shapes.find((o) => o.name === 'C-37 saving value')!.text, ft(h.kpis.saving));
  });
  test('C-38: the holdings at a loss, largest first, and their total', () => {
    const h = vm.harvest as Exclude<On['harvest'], null | { why: string }>;
    const rows = tablesOf(slides, 'C-38').flatMap(body);
    assert.deepEqual(rows.slice(0, -1), proseCopy(h.candidates).map((c) => [c.name, c.client, c.cls, ft(c.cmv), c.lt ? ft(c.lt) : '—', c.st ? ft(c.st) : '—', ft(c.total)]));
    assert.equal(rows.at(-1)![0], `GRAND TOTAL: ${h.candidates.length} holdings`);
  });
});

describe('long names, many rows and no input (W-176)', () => {
  test('sixty holdings with long names run C-36 and C-38 onto further slides, every row printed once, inside the area', async () => {
    const big: TabBook = { book: [...TAB_BOOK.book], flows: [...TAB_BOOK.flows] };
    for (let i = 0; i < 60; i++) {
      const name = `Sample Extraordinarily Long Named Diversified Opportunities Fund Series ${i + 1} - Regular Plan - Growth Option`;
      big.book.push(hold('Sample Client B', name, 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 100, 10000, 9000 + i));
      big.flows.push(flow('Sample Client B', name, [2025, 1, 10], 'Purchase', 100, -10000));
    }
    const st = tabStore(big);
    const v = buildTaxVM(st.get().review, st.get().irr.loaded!.irr, null, entered) as On;
    const h = v.harvest as Exclude<On['harvest'], null | { why: string }>;
    const { inv, result } = await deckOf((p) => ({ d: renderC36(p, v, cambria, { logo: null, previewMarker: 'Preview build, not for client use' }), l: renderC38(p, v, h, cambria, { logo: null, previewMarker: 'Preview build, not for client use' }) }));
    assert.ok(result.d.pages > 1 && result.l.pages > 1, `${result.d.pages} and ${result.l.pages} pages`);
    for (const s of inv.slides) assertContentArea(s);
    const names = inv.slides.flatMap((s) => s.tables.flatMap((t) => body(t).map((r) => r[0]!)));
    for (const x of v.holdings) {
      const want = v.holdings.filter((y) => y.name === x.name).length + h.candidates.filter((c) => c.name === x.name).length;
      assert.equal(names.filter((n) => n === x.name).length, want, `${x.name.slice(0, 40)}: once on C-36, and once on C-38 when at a loss`);
    }
    assert.ok(h.candidates.length >= 62, `${h.candidates.length} holdings at a loss`);
  });
  test('one class only: C-34 draws one slide with its single row', async () => {
    const one: TabBook = { book: [TAB_BOOK.book[0]!], flows: [TAB_BOOK.flows[0]!] };
    const st = tabStore(one);
    const v = buildTaxVM(st.get().review, st.get().irr.loaded!.irr, null, entered) as On;
    const { inv, result } = await deckOf((p) => renderC34(p, v, cambria, { logo: null, previewMarker: 'Preview build, not for client use' }));
    assert.equal(result.pages, 1);
    assert.equal(body(inv.slides[0]!.tables[0]!).length, 1);
  });
  test('no IRR file: every Taxation slide is absent with the tab\'s own sentence', () => {
    const st = tabStore();
    st.dispatch({ type: 'irr-remove' });
    const plan = deckPlanOf(deckInputsOf(st.get())!);
    for (const id of TAX_SLIDES) {
      const sl = plan.manifest.slides.find((x) => x.id === id)!;
      assert.equal(sl.dataPresent, false, id);
      assert.equal(sl.reason, TAX_NO_IRR.replace(/\.$/, ''));
    }
  });
});

describe('the Taxation slides with nothing typed, the IRR date and one scope (W-176 fix round: D204, V-180 (3), (4))', async () => {
  const st = tabStore();
  assert.equal(st.get().tax, NO_TAX);
  const out = await buildScreenDeck({ ...deckInputsOf(st.get())!, irrReturns: null }, { scope: 'section', sectionId: 'taxation' }, { logo: null, now: NOW }, lib);
  assert.equal(out.kind, 'deck');
  const inv = await slideInventory((out as { bytes: Uint8Array }).bytes, lib.JSZip);
  const text = inv.slides.map((x) => `${x.shapes.map((o) => o.text).join(' ')} ${x.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))).join(' ')} ${x.notes}`).join(' ');
  test('D204: the defaults are said as defaults; no slide says above or enter, and no internal code', () => {
    assert.match(text, /slab rate 30% \(assumed\)/);
    assert.match(text, /already used this tax year ₹0 \(assumed\)/);
    assert.doesNotMatch(text, /\babove\b(?! ₹)|\benter\b|\((?:Q|PD|KI|OD)-\d+\)|covers 0\.00/i);
    assert.deepEqual((out as { slideIds: string[] }).slideIds.filter((x) => x.startsWith('C-3')), ['C-34', 'C-35', 'C-36', 'C-37', 'C-38']);
  });
  test('V-180 (3): C-34 carries the tag of the IRR file\'s last date, as the live deck', () => {
    assert.match(text, /IRR sheet to 1 Jun 2026/);
  });
  test('V-180 (4): an adviser scope has no Taxation slide, with the sentence the tab shows', () => {
    // the sample book names no adviser, so the scope is set on the state as the picker would set it
    const plan = deckPlanOf(deckInputsOf({ ...tabStore().get(), scopeKey: 'advisor:x' })!);
    for (const id of TAX_SLIDES) assert.equal(plan.manifest.slides.find((x) => x.id === id)!.reason, TAX_ADVISER, id);
  });
});

describe('CR-0074: one purchase without a price, its units the rest of the units on file', () => {
  test('C-36 says it in one sentence and gives the units of both terms', async () => {
    const s = tabStore(REST_BOOK), out = await buildScreenDeck({ ...deckInputsOf(s.get())!, irrReturns: null }, { scope: 'section', sectionId: 'taxation' }, { logo: null, now: NOW }, lib);
    assert.equal(out.kind, 'deck');
    const slides = (await slideInventory((out as { bytes: Uint8Array }).bytes, lib.JSZip)).slides, own = slides.find((x) => x.tables.some((t) => t.name.startsWith('C-36 ')))!;
    const said = own.shapes.flatMap((o) => o.text.split(/(?<=\.)\s+|\n/)).filter((x) => /rest of the units on file/.test(x));
    assert.deepEqual(said, ['One purchase of 1 holding has no price on file: its units are worked out as the rest of the units on file, taking the transactions file as complete.']);
    // by hand (tests/helpers/plan-tax-book.ts): 10,000 units long term and 10,000 short term; columns Units, LTCG units, STCG units
    const row = tablesOf(slides, 'C-36').flatMap(body).find((r) => r[0] === REST_FUND)!;
    assert.deepEqual([row[2], row[5], row[8]], ['20,000', '10,000', '10,000']);
  });
});
