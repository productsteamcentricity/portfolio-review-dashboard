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
import { allocationCompareVM, holdSheetVM, draftRationale, pairRows, RB } from '../../../app/src/views/rebalancing-after.ts';
import { afterPlanScreenVM, rbDeckVMs } from '../../../app/src/views/rebalancing-after-screen.ts';
import { deckPlanOf, R_RB_INVALID, R_RB_SCOPE, RB_SLIDES } from '../../../app/src/views/deck-picker-vm.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { deckChange } from '../../../app/src/exports/pptx/deck-format.ts';
import { addRowInput } from '../../../app/src/views/worksheet-vm.ts';
import { rebalancingAnalytics } from '../../../app/src/views/rebalancing-analytics-vm.ts';
import { c27Heads, c27Rows, c28Rows, c29Rows, renderC27, renderWide, C28_TITLE, C27_TITLE, type ProposalVM } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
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
    // CR-0070 (D511): a sale with nothing typed yet is no refused row, and no file takes it
    const large = entry(p, 'Aditya Birla SL Large Cap Fund-Reg(G)');
    p.dispatch({ type: 'plan-row-add', row: addRowInput(large, large.clients[0]!.client as string, 'Partial Rebalance', { basis: 'amount', paise: 0 })! });
    assert.deepEqual(rbChecksOf(p.get()).map((f) => f.reason), ['not met: Aditya Birla SL Large Cap Fund-Reg(G) has no amount yet. Enter an amount or a percentage, or choose Retain.']);
    p.dispatch({ type: 'plan-row-remove', id: p.get().scenario.plan.rows.at(-1)!.id });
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
    const vm = afterPlanScreenVM(s.afterPlan!, s.review!, { thresholdPct: 0, selected: null });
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
    assert.deepEqual(rebalancingOf(resolveSelection(deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest, { scope: 'full' }).ids), ['C-54:pre', 'C-27', 'C-54:post', 'C-55', 'C-15:post', 'C-16:post', 'C-17:post'], 'by default: the owner\'s order (CR-0035)');
    tickEverySlide(store); // the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    cached = { store, w, slides: await inv(w.last.pptx!.bytes), ids: out.slideIds };
    return cached;
  };

  test('in the owner\'s order (CR-0035): proposal, analytics and overlap after the plan, then the toggles; the proposed funds in the Annexure', async () => {
    const { ids } = await rbDeck();
    assert.deepEqual(rebalancingOf(ids), ['C-54:pre', 'C-27', 'C-54:post', 'C-55', 'C-15:post', 'C-16:post', 'C-17:post', 'C-28', 'C-29', 'C-40', 'C-26']);
    assert.equal(ids.indexOf('C-23'), ids.indexOf('C-22') + 1);
    assert.equal(ids.filter((x) => x === 'C-07').length, 1, 'the Review Only snapshot');
  });

  test('C-27 and C-28 cell for cell equal to their view-models (header, every row, the total)', async () => {
    const { store, slides } = await rbDeck();
    const after = store.get().afterPlan!;
    // the inventory reads a cell's lines joined: compare without the line breaks
    const flat = (rows: string[][]): string[][] => rows.map((r) => r.map((c) => c.replace(/\n/g, () => '')));
    const c27 = titled(slides, C27_TITLE).flatMap((s) => tableText(s).slice(1));
    assert.deepEqual(tableText(titled(slides, C27_TITLE)[0]!)[0], c27Heads(after.worksheet));
    // CR-0043: a row with several proposed funds is drawn as one line to a fund, its other cells joined over them
    const reasons = rebalancingAnalytics(deckInputsOf(store.get(), 'compute')!, after, store.get().review!.displayUnit)!.reasons;
    const lines = proseCopy(c27Rows(after.worksheet, undefined, reasons)).flatMap((r) => (r.funds.length < 2 ? [r.cells] : r.funds.map((x, i) => r.cells.map((t, c) => (c === 4 ? x[0] : c === 5 ? x[1] : i === 0 ? t : '')))));
    assert.ok(lines.length > c27Rows(after.worksheet).length, 'the plan has a holding with two proposed funds');
    assert.deepEqual(flat(c27), flat(lines));
    // D209: amounts in two decimals as on the live slide (the screen's box keeps the stored digits)
    for (const r of c27) for (const t of r) assert.ok(!/\d\.\d{3,}/.test(t), t);
    // CR-0043: the rows of a holding sold whole carry the exit tint, in the cells about that holding only
    const drawn = titled(slides, C27_TITLE).flatMap((s) => s.tables[0]!.rows.slice(1));
    const tint = c27Rows(after.worksheet).flatMap((r) => [r.exit ? 3 : 0, ...r.funds.slice(1).map(() => 0)]);
    assert.ok(tint.includes(3) && tint.filter((x) => x === 0).length > 1);
    assert.deepEqual(drawn.map((r) => r.cells.filter((c) => c.fill === 'FDE9D9').length), tint);
    const v = rbDeckVMs(deckInputsOf(store.get())!, after);
    const sheet = titled(slides, C28_TITLE);
    assert.deepEqual(tableText(sheet[0]!)[0]!.map((t) => t.replace(/\n/g, () => ' ')), proseCopy([...RB.sheetHeads]));
    // continued pages repeat the open asset and product rows above their first row: compare the rows each page adds
    const printed = sheet.flatMap((s) => tableText(s).slice(1));
    const want = proseCopy(c28Rows(v.sheet)).map((r) => r.cells);
    // the changes of the shares as the brief writes a difference: under 1% in bps
    assert.deepEqual(c28Rows(v.sheet).map((r) => r.cells.slice(0, 8)), v.sheet.rows.map((r) => [r.client, r.label, r.inv, r.cmv, r.alloc, r.prop, r.reb, r.rebAlloc]));
    assert.deepEqual(c28Rows(v.sheet).map((r) => r.cells[8]), v.sheet.rows.map((r) => deckChange(r.dev)));
    for (const row of want) assert.ok(printed.some((x) => JSON.stringify(x) === JSON.stringify(row)), row[1]);
    assert.equal(printed.at(-1)![1], 'Grand Total');
  });

  test('C-29 and the post variants: the impact tables as the view-model, the post titles', async () => {
    const { store, slides } = await rbDeck();
    const v = rbDeckVMs(deckInputsOf(store.get())!, store.get().afterPlan!);
    const impact = titled(slides, `${RB.impactTitle}: Equity`);
    assert.equal(impact.length, 1, 'one slide');
    const cells = impact.flatMap((s) => s.tables.flatMap((t) => t.rows.slice(1).map((r) => r.cells.slice(0, 4).map((c) => c.text))));
    for (const t of v.impact.equity!) for (const r of c29Rows(t.rows, 10)) assert.ok(cells.some((c) => JSON.stringify(c) === JSON.stringify(r)), `${t.title}: ${r[0]}`);
    for (const t of v.impact.equity!) for (const r of c29Rows(t.rows, 99)) { const x = t.rows.find((y) => y.label === r[0])!; assert.deepEqual(r, [x.label, x.cur, x.post, deckChange(x.change)]); }
    assert.ok(titled(slides, 'Equity Analytics (Proposed)').length === 1);
    assert.ok(titled(slides, 'Overlap Matrix (Proposed)').length === 1);
    assert.ok(titled(slides, 'Performance: Proposed Funds').length >= 1);
  });

  test('long names, many rows and an empty plan: every row printed once, over as many pages as it needs', () => {
    const pptx = new lib.PptxGenJS() as unknown as PptxPresentation;
    pptx.defineLayout?.({ name: 'W', width: 13.333, height: 7.5 });
    const long = 'A synthetic fund with a very long name that wraps over several lines of its column '.repeat(3);
    const HEADS = ['Client', 'Fund', 'Amount', 'Share', 'Rationale'], COLW = [100, 334, 100, 100, 300];
    const rows = Array.from({ length: 70 }, (_, i) => ({ key: `r${i}`, cells: HEADS.map((_h, c) => ({ text: c === 1 ? `${i} ${long}` : `${i}.${c}` })) }));
    const r = renderWide(pptx, { id: 'C-27', title: C27_TITLE, label: 'x', heads: HEADS, colW: COLW, rows: [...rows, { key: 'grand', total: true, cells: HEADS.map(() => ({ text: 'T' })) }], lead: ['Synthetic.'], general: [], logo: null, measure: cambria, previewMarker: 'Preview build, not for client use' });
    assert.ok(r.pages > 5);
    for (const row of rows) assert.equal(r.figures.filter((f) => f.row === row.key && f.col === 1).length, 1, row.key);
    assert.equal(r.figures.filter((f) => f.row === 'grand' && f.col === 0).length, r.pages, 'the total closes every page');
    const empty = renderWide(pptx, { id: 'C-27', title: C27_TITLE, label: 'x', heads: HEADS, colW: COLW, rows: [], lead: [], general: [], logo: null, measure: cambria, previewMarker: null });
    assert.deepEqual([empty.pages, empty.figures.length], [1, 0]);
  });

  test('CR-0043: Portfolio Actions with forty holdings and long rationales: every holding once, the total on the last page only, nothing under the footnote', async () => {
    const vm = planned().get().afterPlan!.worksheet as ProposalVM;
    const one = vm.rows[0]!;
    const many = (n: number, words: number): ProposalVM => ({ ...vm, rows: Array.from({ length: n }, (_, i) => ({ ...one, key: `r${i}`, name: `Synthetic fund ${i} with a long name`, rationale: 'word '.repeat(words).trim() })) });
    const build = async (v: ProposalVM): Promise<{ r: ReturnType<typeof renderC27>; slides: Slide[] }> => {
      const pptx = new lib.PptxGenJS() as unknown as PptxPresentation;
      pptx.layout = 'LAYOUT_WIDE';
      const r = renderC27(pptx, v, { asOnText: '30 Sep 2026', logo: null, measure: cambria, previewMarker: null });
      return { r, slides: await inv((await pptx.write({ outputType: 'uint8array' })) as Uint8Array) };
    };
    const { r, slides } = await build(many(40, 60));
    assert.ok(r.pages > 1);
    assert.equal(slides.length, r.pages);
    for (let i = 0; i < 40; i++) assert.equal(r.figures.filter((f) => f.row === `r${i}` && f.col === 1).length, 1);
    assert.deepEqual([...new Set(r.figures.filter((f) => f.row === 'grand').map((f) => f.page))], [r.pages]);
    for (const s of slides) for (const x of s.shapes.filter((o) => o.name === 'C-27 table')) assert.ok(x.y + x.h <= 496, `${x.y + x.h}`);
    assert.ok(r.footnote.includes('Tax and exit load: not assessed.') && r.footnote.includes('Shaded: the whole holding is sold.'), r.footnote);
    // CR-0052: the rationale is the workbook's, whatever its length
    const long = await build(many(1, 3000));
    assert.equal(long.r.pages, 1);
    assert.ok(!long.r.figures.some((f) => /word word/.test(f.text)) && long.r.footnote.includes('The full rationale of each row is in the workbook.'));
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

  test('CR-0068: a holding whose Asset Name is blank or not recognised has one class name in both tables of the section, and the same share', () => {
    const p = familyA(undefined, 'family-a-odd-asset-labels');
    const e = entry(p, 'Aditya Birla SL Midcap Fund(G)');
    p.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Top-Up', { basis: 'amount', paise: 50_000_000 })! });
    const s = p.get(), odd = s.review!.holdings.filter((x) => x.inclusion.status === 'included' && x.assetClass === null);
    assert.deepEqual(odd.map((x) => x.assetLabel ?? '').sort(), ['', 'Gold'], 'the book names one class the page does not know, and none for another');
    const sheet = holdSheetVM(s.review!, s.afterPlan!.plan, s.afterPlan!.outcome).rows.filter((r) => r.level === 'asset');
    const table = allocationCompareVM(s.review!.assets, s.afterPlan!.assets).filter((r) => r.level === 'asset');
    const known = ['Equity', 'Debt', 'Hybrid', 'Commodity', 'REITs/InvITs', 'Not classified'];
    for (const r of [...sheet, ...table]) assert.ok(known.includes(r.label), r.label);
    const own = sheet.filter((r) => r.label === 'Not classified'), line = table.find((r) => r.label === 'Not classified')!;
    assert.ok(own.length > 0);
    assert.ok(Math.abs(own.reduce((t, r) => t + Number.parseFloat(r.alloc), 0) - Number(line.before)) < 0.011, `${own.map((r) => r.alloc).join()} against ${line.before}`);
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
