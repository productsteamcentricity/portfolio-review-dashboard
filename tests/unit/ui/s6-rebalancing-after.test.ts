// covers: U-35 BR-3.6 BR-5.4
// W-177: section 6 after a plan, the With Rebalancing mode, its slides and its workbook sheet, on family-a with one plan built
// through the worksheet's functions (tests/helpers/rebalancing-plan.ts), the real store and the real wiring. The figures of the
// holding sheet are compared with the live page in tests/parity/rebalancing.parity.test.ts; here: the hand-worked figures, the
// controls (the mode and its checks), each slide cell for cell against its view-model (also with long names, many rows and an
// empty plan), and the sheet. Synthetic data only; the files are read as zip and XML, never opened in Office.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { tickEverySlide } from '../../helpers/every-slide.ts';
import { deckInputsOf, rbChecksOf, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { familyA, planned, entry } from '../../helpers/rebalancing-plan.ts';
import { proseCopy } from '../../../app/src/exports/pptx/prose.ts'; // the slide's words (D-029)
import { holdSheetVM, draftRationale, pairRows, RB } from '../../../app/src/views/rebalancing-after.ts';
import { afterPlanScreenVM, rbDeckVMs } from '../../../app/src/views/rebalancing-after-screen.ts';
import { deckPlanOf, R_RB_INVALID, R_RB_SCOPE, RB_SLIDES } from '../../../app/src/views/deck-picker-vm.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { addRowInput } from '../../../app/src/views/worksheet-vm.ts';
import { c27Rows, c28Rows, renderWide, C27_HEADS, C27_COLW, C28_TITLE, C27_TITLE } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { rebalancingRows, REBALANCING_SHEET, REBALANCING_HEADERS } from '../../../app/src/exports/xlsx/sheets/rebalancing.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';

const lib = loadPptxGenJS();
const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, lib.JSZip)).slides;
const titled = (slides: Slide[], title: string): Slide[] => slides.filter((s) => s.shapes.some((o) => o.name === 'chrome title' && o.text.startsWith(title.toUpperCase())));
const tableText = (s: Slide): string[][] => s.tables[0]!.rows.map((r) => r.cells.map((c) => c.text));

describe('W-177 A: the holding sheet, hand-worked', () => {
  test('the Exit of Multi Asset (0.5427 Crore) to Flexicap (60%) and Dynamic Term (40%); the Partial and the Top-Up of Client B', () => {
    const s = planned().get();
    const after = s.afterPlan!;
    const sheet = holdSheetVM(s.review!, after.plan, after.outcome);
    const item = (label: string) => sheet.rows.find((r) => r.level === 'item' && r.label === label)!;
    // the portfolio: the 13 included holdings of the file add up to 8.7443 Crore
    assert.equal(after.outcome.totals.portfolio, 8_744_300_000);
    // Multi Asset leaves: -0.5427, 0.00 after; its 0.5427 / 8.7443 = 6.2063% of the portfolio goes to 0.00%
    assert.deepEqual([item('360 ONE Multi Asset Allocation Fund-Reg(G)').prop, item('360 ONE Multi Asset Allocation Fund-Reg(G)').reb, item('360 ONE Multi Asset Allocation Fund-Reg(G)').alloc, item('360 ONE Multi Asset Allocation Fund-Reg(G)').dev], ['-0.54', '0.00', '6.21%', '-6.21%']);
    // Flexicap receives 60% of 0.5427 = 0.32562: 0.6509 + 0.32562 = 0.97652, of 8.7943 after (8.7443 + 0.05 fresh) = 11.1040%
    assert.deepEqual([item('360 ONE Flexicap Fund-Reg(G)').prop, item('360 ONE Flexicap Fund-Reg(G)').reb, item('360 ONE Flexicap Fund-Reg(G)').rebAlloc, item('360 ONE Flexicap Fund-Reg(G)').action], ['0.33', '0.98', '11.10%', 'Top-Up']);
    // Small Cap: 25% of 0.7230 = 0.18075 leaves (Partial Rebalance); Liquid receives it: 0.8317 + 0.18075 = 1.01245
    assert.deepEqual([item('Aditya Birla SL Small Cap Fund(G)').prop, item('Aditya Birla SL Small Cap Fund(G)').action], ['-0.18', 'Partial Rebalance']);
    assert.equal(item('360 ONE Liquid Fund-Reg(G)').reb, '1.01');
    // the grand total: 8.74 now, 8.79 after (the 0.05 Crore Top-Up is fresh money), +0.05 proposed
    const g = sheet.rows.at(-1)!;
    assert.deepEqual([g.cmv, g.prop, g.reb, g.alloc, g.rebAlloc, g.dev], ['8.74', '0.05', '8.79', '100.00%', '100.00%', '0.00%']);
    assert.equal(sheet.note, 'More is being invested (0.05 Crore) than is being released. The plan needs a funding source.');
  });

  test('the drafted rationale of a fund held by two clients (live rbDraftFor: the fund\'s whole holding)', () => {
    const store = familyA();
    const review = store.get().review!;
    const hs = review.holdings.filter((x) => x.instrumentName === 'Aditya Birla SL Large Cap Fund-Reg(G)');
    // (1.2553 + 0.3262) / 8.7443 = 18.0861%: above the 10% comfort level; XIRR 14 vs 12.5 on both, so no widest-gap clause
    assert.equal(draftRationale(hs, review, null), "Holds 18.09% of the total portfolio, above the 10% single-instrument comfort level; Sample Client A's client-level XIRR of 14.00% against benchmark XIRR of 12.50%.");
    assert.equal(draftRationale([], review, null), '');
  });
});

describe('W-177 B: the With Rebalancing mode', () => {
  test('refused with no plan; offered with a valid plan; kept with an invalid one, the files then saying why; back to Review Only changes no figure', async () => {
    const w0 = nodeWiring();
    const store = familyA(w0);
    assert.equal(rbChecksOf(store.get()).length, 3, 'no plan: the three checks');
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    assert.equal(store.get().observations.mode, 'RO', 'refused');
    await store.exportFrameDeck({ kind: 'full' });
    const roBefore = w0.last.pptx!.bytes;

    const w = nodeWiring();
    const p = planned(w);
    assert.deepEqual(rbChecksOf(p.get()), []);
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    assert.equal(p.get().observations.mode, 'RB');
    // an Exit with no proposed fund leaves money unallocated without the tick: the mode is kept, the plan leaves the files
    const e = entry(p, 'Alchemy Leaders of Tomorrow');
    p.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Exit', null)! });
    const failing = rbChecksOf(p.get());
    assert.deepEqual(failing.map((f) => f.check), ['every released amount has a destination or an explicit "cash" line']);
    assert.equal(p.get().observations.mode, 'RB');
    const plan = deckPlanOf(deckInputsOf(p.get())!);
    for (const id of RB_SLIDES) assert.match(plan.manifest.slides.find((x) => x.id === id)!.reason!, new RegExp(`^${R_RB_INVALID}`), id);
    // the tick makes it valid again
    p.dispatch({ type: 'plan-cash', on: true });
    assert.deepEqual(rbChecksOf(p.get()), []);
    // back to Review Only: the deck is the Review Only deck of the same review, byte for byte (no plan slide, no figure moved)
    p.dispatch({ type: 'review-mode', mode: 'RO' });
    await p.exportFrameDeck({ kind: 'full' });
    assert.equal(Buffer.from(w.last.pptx!.bytes).equals(Buffer.from(roBefore)), true, 'the Review Only deck');
  });

  test('a client scope leaves the plan out of the deck with its reason (the plan is the family\'s)', () => {
    const p = planned();
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    const key = p.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!.basis.key;
    p.dispatch({ type: 'scope-picked', key });
    const plan = deckPlanOf(deckInputsOf(p.get())!);
    for (const id of RB_SLIDES) assert.equal(plan.manifest.slides.find((x) => x.id === id)!.reason, R_RB_SCOPE, id);
  });

  test('the screen below the plan table: every part drawn with its own ids', async () => {
    const p = planned();
    const s = p.get();
    const { RebalancingAfter } = await loadTsx('app/src/ui/components/rebalancing-after.tsx') as { RebalancingAfter: unknown };
    const vm = afterPlanScreenVM(s.afterPlan!, s.review!, { thresholdPct: 0 });
    assert.equal(vm.kind, 'after');
    const r = render(h(RebalancingAfter as never, { vm }));
    for (const id of ['rb-sheet', 'rb-sheet-note', 'rb-alloc-asset', 'rb-alloc-house', 'rb-post-mcap', 'rb-overlap', 'rb-impact-mcap', 'rb-impact-sectors', 'rb-impact-stocks']) assert.ok(r.byId.has(id), id);
    assert.ok(r.byId.get('rb-sheet')!.includes('Market Value after the plan') && r.byId.get('rb-sheet')!.includes('Change in % allocation'));
    assert.ok(!r.text.includes('Deviation') && !r.text.includes('Actioanables'));
  });
});

describe('W-177 C: the slides of a With Rebalancing deck', () => {
  let cached: { store: Store; w: NodeWiring; slides: Slide[]; ids: string[] } | null = null;
  const rebalancingOf = (ids: readonly string[]): string[] => ids.slice(ids.indexOf('C-03:rebalancing') + 1, ids.indexOf('C-03:annexure'));
  const rbDeck = async () => {
    if (cached) return cached;
    const w = nodeWiring();
    const store = planned(w);
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    assert.deepEqual(rebalancingOf(resolveSelection(deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest, { scope: 'full' }).ids), ['C-27', 'C-15:post', 'C-16:post', 'C-17:post'], 'by default: the owner\'s order (CR-0035)');
    tickEverySlide(store); // the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    cached = { store, w, slides: await inv(w.last.pptx!.bytes), ids: out.slideIds };
    return cached;
  };

  test('in the owner\'s order (CR-0035): proposal, analytics and overlap after the plan, then the toggles; the proposed funds in the Annexure', async () => {
    const { ids } = await rbDeck();
    assert.deepEqual(rebalancingOf(ids), ['C-27', 'C-15:post', 'C-16:post', 'C-17:post', 'C-28', 'C-29', 'C-40', 'C-26']);
    assert.equal(ids.indexOf('C-23'), ids.indexOf('C-22') + 1);
    assert.equal(ids.filter((x) => x === 'C-07').length, 1, 'the Review Only snapshot');
  });

  test('C-27 and C-28 cell for cell equal to their view-models (header, every row, the total)', async () => {
    const { store, slides } = await rbDeck();
    const after = store.get().afterPlan!;
    // the inventory reads a cell's lines joined: compare without the line breaks
    const flat = (rows: string[][]): string[][] => rows.map((r) => r.map((c) => c.replace(/\n/g, '')));
    const c27 = titled(slides, C27_TITLE).flatMap((s) => tableText(s).slice(1));
    assert.deepEqual(tableText(titled(slides, C27_TITLE)[0]!)[0], [...C27_HEADS]);
    assert.deepEqual(c27, flat(proseCopy(c27Rows(after.worksheet)).map((r) => r.cells.map((c) => c.text))));
    // D209: amounts in two decimals as on the live slide (the screen's box keeps the stored digits)
    for (const r of c27) for (const t of r.slice(0, 7)) assert.ok(!/\d\.\d{3,}/.test(t), t);
    assert.equal(C27_COLW.reduce((a, b) => a + b, 0), 934);
    const v = rbDeckVMs(deckInputsOf(store.get())!, after);
    const sheet = titled(slides, C28_TITLE);
    assert.deepEqual(tableText(sheet[0]!)[0], proseCopy([...RB.sheetHeads]));
    // continued pages repeat the open asset and product rows above their first row: compare the rows each page adds
    const printed = sheet.flatMap((s) => tableText(s).slice(1));
    const want = proseCopy(c28Rows(v.sheet)).map((r) => r.cells.map((c) => c.text));
    for (const row of want) assert.ok(printed.some((x) => JSON.stringify(x) === JSON.stringify(row)), row[1]);
    assert.equal(printed.at(-1)![1], 'Grand Total');
  });

  test('C-29 and the post variants: the impact tables as the view-model, the post titles', async () => {
    const { store, slides } = await rbDeck();
    const v = rbDeckVMs(deckInputsOf(store.get())!, store.get().afterPlan!);
    const impact = titled(slides, `${RB.impactTitle}: Equity`);
    assert.ok(impact.length >= 1);
    const cells = impact.flatMap((s) => s.tables.flatMap((t) => t.rows.slice(1).map((r) => r.cells.slice(0, 4).map((c) => c.text))));
    for (const t of v.impact.equity!) for (const r of t.rows.slice(0, 14)) assert.ok(cells.some((c) => JSON.stringify(c) === JSON.stringify([r.label, r.cur, r.post, r.change])), `${t.title}: ${r.label}`);
    assert.ok(titled(slides, 'Equity Analytics (Proposed)').length === 1);
    assert.ok(titled(slides, 'Overlap Matrix (Proposed)').length === 1);
    assert.ok(titled(slides, 'Performance: Proposed Funds').length >= 1);
  });

  test('long names, many rows and an empty plan: every row printed once, over as many pages as it needs', () => {
    const pptx = new lib.PptxGenJS() as unknown as PptxPresentation;
    pptx.defineLayout?.({ name: 'W', width: 13.333, height: 7.5 });
    const long = 'A synthetic fund with a very long name that wraps over several lines of its column '.repeat(3);
    const rows = Array.from({ length: 70 }, (_, i) => ({ key: `r${i}`, cells: C27_HEADS.map((_h, c) => ({ text: c === 1 ? `${i} ${long}` : `${i}.${c}` })) }));
    const r = renderWide(pptx, { id: 'C-27', title: C27_TITLE, label: 'x', heads: C27_HEADS, colW: C27_COLW, rows: [...rows, { key: 'grand', total: true, cells: C27_HEADS.map(() => ({ text: 'T' })) }], lead: ['Synthetic.'], general: [], logo: null, measure: cambria, previewMarker: 'Preview build, not for client use' });
    assert.ok(r.pages > 5);
    for (const row of rows) assert.equal(r.figures.filter((f) => f.row === row.key && f.col === 1).length, 1, row.key);
    assert.equal(r.figures.filter((f) => f.row === 'grand' && f.col === 0).length, r.pages, 'the total closes every page');
    const empty = renderWide(pptx, { id: 'C-27', title: C27_TITLE, label: 'x', heads: C27_HEADS, colW: C27_COLW, rows: [], lead: [], general: [], logo: null, measure: cambria, previewMarker: null });
    assert.deepEqual([empty.pages, empty.figures.length], [1, 0]);
  });
});

describe('W-177 D: the Portfolio Rebalancing sheet', () => {
  test('in a With Rebalancing workbook only, cell for cell the worksheet\'s rows; a Review Only workbook has none', async () => {
    const w = nodeWiring();
    const p = planned(w);
    await p.exportWorkbook();
    assert.ok(!readXlsx(w.last.xlsx!.bytes).sheets.some((s) => s.name === REBALANCING_SHEET), 'Review Only');
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    await p.exportWorkbook();
    const table = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), REBALANCING_SHEET));
    assert.deepEqual(table[0], [...REBALANCING_HEADERS]);
    const want = rebalancingRows({ kind: 'plan', vm: p.get().afterPlan!.worksheet, asOnText: p.get().vm!.meta.asOnText });
    const cellOf = (c: unknown): unknown => (c === null ? null : (c as { v: unknown }).v);
    want.forEach((row, i) => {
      const got = (table[i + 1] ?? []).slice(0, 9);
      const exp = REBALANCING_HEADERS.map((_h, j) => cellOf(row[j] ?? null));
      assert.deepEqual(got.map((x) => (x === undefined ? null : x)), exp, `row ${i + 2}`);
    });
    // the Exit's two proposed funds: the first on the row, the second on a continuation row (the live template's form)
    assert.equal(table[1]![4], 'Exit');
    assert.deepEqual([table[2]![0] ?? null, table[2]![5]], [null, '360 ONE Dynamic Term Fund-Reg(G)']);
  });
});

describe('W-177 V-183 fixes', () => {
  test('(1) CR-0018: a PMS row of another date gives its date and no benchmark comparison (live rbDraft, 17 Dec patch)', () => {
    const s = familyA().get();
    const hs = s.review!.holdings.filter((x) => x.instrumentName === '2Point2 Capital - Long term Value');
    const d = draftRationale(hs, s.review!, s.performance);
    assert.match(d, /; 1Y 5\.00%, 3Y 15\.10%, and 5Y 16\.00% \(as on 31 Jul 2026\); /);
    assert.ok(!/Nifty|TRI at/.test(d), d);
  });

  test('(2) a With Rebalancing workbook of a client scope has no plan rows: the sheet says why', async () => {
    const w = nodeWiring();
    const p = planned(w);
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    const key = p.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!.basis.key;
    p.dispatch({ type: 'scope-picked', key });
    await p.exportWorkbook();
    const table = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), REBALANCING_SHEET));
    assert.equal(table.length, 2, 'the header and the one line');
    assert.equal(table[1]![0], "The plan is not in this workbook: the rebalancing plan is the family's; it is in a workbook of the family scope only");
    assert.ok(!table.flat().some((c) => typeof c === 'string' && /Sample Client|Fund-Reg|Fund\(G\)/.test(c)), 'no client, no fund of the plan');
  });

  test('(3) OD-8: a holding with no market value is not in the holding sheet, not even at 0.00', () => {
    const p = familyA(undefined, 'family-a-na-cmv');
    const e = entry(p, 'Aditya Birla SL Midcap Fund(G)');
    p.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Top-Up', { basis: 'amount', paise: 50_000_000 })! });
    const s = p.get();
    const excluded = s.review!.holdings.filter((x) => x.inclusion.status !== 'included').map((x) => x.instrumentName);
    assert.equal(excluded.length, 2);
    const sheet = holdSheetVM(s.review!, s.afterPlan!.plan, s.afterPlan!.outcome);
    for (const name of excluded) assert.ok(!sheet.rows.some((r) => r.label === name), name);
    assert.ok(!sheet.rows.some((r) => r.level !== 'grand' && r.cmv === '0.00' && r.reb === '0.00'), 'no row at 0.00 before and after');
  });
});

describe('W-177: a line that leaves a top list (Rebalancing Impact)', () => {
  test('shows its own share on each side, taken out of the Other row, and each column still adds up', () => {
    const line = (label: string, v: number, kind = 'component') => ({ key: label, label, kind, cr: { kind: 'value', v }, pct: { kind: 'value', v } });
    const tab = (rows: ReturnType<typeof line>[]) => ({ rows: rows.map((l) => ({ key: l.key, label: l.label, kind: l.kind, pct: { value: l.pct } })) }) as never;
    const all = (rows: ReturnType<typeof line>[]) => ({ lines: rows }) as never;
    const cur = [line('Alpha Ltd', 40), line('Beta Ltd', 35), line('Gamma Ltd', 15), line('Delta Ltd', 10)];
    const post = [line('Gamma Ltd', 45), line('Alpha Ltd', 30), line('Beta Ltd', 20), line('Delta Ltd', 5)];
    const top = (x: typeof cur) => [...x.slice(0, 2), line('Other companies', x[2]!.pct.v + x[3]!.pct.v, 'folded')];
    const rows = pairRows(tab(top(cur)), tab(top(post)), { a: all(cur), b: all(post) });
    assert.deepEqual(rows.map((r) => [r.label, r.cur, r.post, r.change]), [
      ['Gamma Ltd', '15.00', '45.00', '+30.00'], ['Alpha Ltd', '40.00', '30.00', '-10.00'], ['Beta Ltd', '35.00', '20.00', '-15.00'], ['Other companies', '10.00', '5.00', '-5.00']]);
    for (const k of ['cur', 'post'] as const) assert.equal(rows.reduce((s, r) => s + Number(r[k]), 0), 100);
  });
});
