// covers: CR-0020 D-029 CIO-B4 CIO-B7 E-35 E-39 insights stage 3 discussion points
// W-238: round 3 of the stage 3 CIO screens, the review's follow-ups F1 to F10, through the real store (the page's reference
// data served as the built page embeds it) on the synthetic parity books family-a and sweep-1, the representative book rep-1
// and a book with fund houses at the edge of the cap (tests/fixtures/w238-cap-edge-book.ts, its arithmetic in its note).
// Known answers:
//   F1  the row of a point on several houses keeps its exact total (family-a: Rs 6.29 Cr, Rs 3.09 Cr beyond the cap, page 1's
//       figure), never the sum of its printed lines (Rs 6.30 Cr, Rs 3.10 Cr); the table then says the house amounts are
//       rounded and the total exact; on the cap-edge book the lines add (3.40 + 1.15 + 0.01 = 4.56) and no note is printed;
//   F2  each house's amount in the unit of the houses' total: Crore with two decimals (family-a client: Rs 0.38 Cr, never
//       Rs 37.5 lakh; rep-1: Rs 0.50 Cr; cap-edge: Rs 0.01 Cr);
//   F3  the table's first view carries each house's share of the mutual fund money (family-a: 51.6% and 46.7%) and that base
//       in rupees (Rs 6.40 Cr), as the sentences state them;
//   F4  a house above the cap by less than one printed decimal prints the decimals that show it above: SBI 20.01%, in the
//       sentence and in the table;
//   F5  with no equity looked through, every share of the equity on the look-through page is "not read" with its reason, the
//       companies table's too;
//   F6  the reason prints once after "Not read:" on the slide;
//   F7  sweep-1 family: the two points on one client's debt holdings each name the client (Sample Client A, Sample Client B);
//   F8  rep-1 family: the laggard points give their reason (the funds read Persistent underperformer, both named; the largest
//       equity fund and a Persistent underperformer); the second form of CIO-X1 asks about the funds at or above the median;
//   F9  no "floor", "fold", "sleeve", "shape", finding id or data id on any of the four pages of any scope;
//   F10 no blank cell in any table of the screen or the slide (a dash); the fault behind "could not be drawn" is under the note
//       on screen and in the Audit Log line; the table's rows are numbered as the list (the cap-edge book: an unworded point
//       ahead of none, then numbered with a dash and its reason, never its rank 6), and the slide keeps the rows of the points
//       ticked by their number.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { h } from 'preact';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { cioStage3OfState, cioStateOf } = await import('../../../app/src/ui/store.ts');
const { cioStage3PageVM, s3DeckPage, s3Texts, STAGE3_IDS } = await import('../../../app/src/views/cio-stage3-vm.ts');
const { cioStage3AuditLine } = await import('../../../app/src/exports/xlsx/sheets/cio-stage3.ts');
const { lookThroughEvidence, NO_EQUITY_BASE, ROUNDING_NOTE, UNNUMBERED } = await import('../../../app/src/insights/pages-stage3-tables.ts');
const { pointText } = await import('../../../app/src/insights/language/bank/stage3-points.ts');
const { sharePctBeside } = await import('../../../app/src/insights/language/format.ts');
const { runStage3Insights } = await import('../../../app/src/insights/stage3/run.ts');
const { renderC46 } = await import('../../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../../app/src/exports/pptx/measure.ts');
const { deckOf, MARKER } = await import('../../exports/pptx/sheet-deck.ts');
const { storeOf } = await import('../../helpers/stage2-books.ts');
const ba = await import('../../parity/cio-before-after.ts');
const { REP_CASES } = await import('../../fixtures/cio-representative-books.ts');
const { capEdgeBook } = await import('../../fixtures/w238-cap-edge-book.ts');
const { bookLT } = await import('../../fixtures/stage3-books.ts');
const { bookBytes } = await import('../../fixtures/make-books.ts');
const { loadSheetJS } = await import('../../helpers/sheetjs.ts');
const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
type Store = import('../../../app/src/ui/store.ts').Store;
type Bundle = import('../../../app/src/views/cio-stage3-vm.ts').CioStage3;
type PageVM = import('../../../app/src/views/cio-stage3-vm.ts').S3PageVM;

// the page's reference data, given to the store as the page reads it (process-wide memos of other test helpers aside)
const { refdataBlock } = await import('../../helpers/legacy-engine.ts');
const { buildStockIndex } = await import('../../../app/src/engine/lookthrough/company.ts');
const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS = { erTable: refdataBlock('MF_ER_TABLE') as never, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>, ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never) };
const s3Of = (store: Store): Bundle => { const x = cioStage3OfState(store.get(), REFS); assert.ok(x && !('why' in x), 'the stage 3 pages are drawn'); return x as Bundle; };
const repStore = (id: string): Store => { const c = REP_CASES.map((mk) => mk()).find((x) => x.id === id)!; return ba.storeOf(c, bookBytes(loadSheetJS(), c.book)); };
const capStore = (): Store => { const c = capEdgeBook(); return ba.storeOf(c, bookBytes(loadSheetJS(), c.book)); };
const atScope = (store: Store, prefix: string): Store => { store.dispatch({ type: 'scope-picked', key: store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith(prefix))!.basis.key }); return store; };
const vmOf = (store: Store, id: (typeof STAGE3_IDS)[number] = 'points'): PageVM => cioStage3PageVM(s3Of(store), id, cioStateOf(store.get()));
const tableOf = (vm: PageVM, id: string) => vm.tables.find((t) => t.id === id)!;
/** A points table row's on-screen cells by column key, for the row whose subject is `subject`. */
const rowOf = (vm: PageVM, subject: string) => {
  const t = tableOf(vm, 'points.list');
  const r = t.rows.find((x) => x.cells[t.keys.indexOf('subject')]!.text === subject);
  assert.ok(r, `${subject}: ${t.rows.map((x) => x.cells[1]!.text).join(' | ')}`);
  return Object.fromEntries(t.keys.map((k, i) => [k, r.cells[i]!.text]));
};
const housePoint = (vm: PageVM): string => vm.points.find((p) => /houses each manage/.test(p.text))!.text;

const FA = s3Of(storeOf('family-a'));
const faVm = cioStage3PageVM(FA, 'points');

test('F1: the row keeps the exact total; the lines do not add to it as printed, so the table says they are rounded', () => {
  const row = rowOf(faVm, 'Aditya Birla Sun Life and 360 ONE, together');
  assert.equal(row.size, 'Rs 6.29 Cr'); assert.equal(row.beyond, '3.73');
  const lines = [rowOf(faVm, 'Aditya Birla Sun Life'), rowOf(faVm, '360 ONE')];
  assert.deepEqual(lines.map((l) => [l.size, l.beyond]), [['Rs 3.31 Cr', '2.03'], ['Rs 2.99 Cr', '1.71']]);
  assert.match(tableOf(faVm, 'points.list').title, new RegExp(`; ${ROUNDING_NOTE}$`));
  // the sentence gives the houses' total together and the houses one by one, never the sum of the printed lines
  assert.match(housePoint(faVm), /Rs 3\.73 Cr beyond it for the houses together\?/);
  assert.doesNotMatch(housePoint(faVm), /Rs 3\.74 Cr|Rs 6\.30 Cr/);
  // on the cap-edge book the printed lines add to the row: no note
  const cap = vmOf(capStore());
  assert.equal(rowOf(cap, 'Axis, HDFC and SBI, together').beyond, '4.56');
  assert.ok(!tableOf(cap, 'points.list').title.includes(ROUNDING_NOTE));
});

test('F2: each house prints its amount in the unit of the houses\' total', () => {
  assert.match(housePoint(vmOf(atScope(storeOf('family-a'), 'client:'))), /Rs 2\.00 Cr beyond it for the houses together\? 360 ONE manages 61\.2% of the mutual fund money, Rs 1\.45 Cr beyond the limit\. Aditya Birla Sun Life manages 35\.7% of the mutual fund money, Rs 0\.55 Cr beyond the limit\.$/);
  assert.match(housePoint(vmOf(repStore('rep-1'))), /HDFC manages 25\.8% of the mutual fund money, Rs 3\.80 Cr beyond the limit\. ICICI Prudential manages 20\.5% of the mutual fund money, Rs 0\.30 Cr beyond the limit\.$/);
  const cap = housePoint(vmOf(capStore()));
  assert.match(cap, /SBI manages 20\.01% of the mutual fund money, Rs 0\.01 Cr beyond the limit\.$/);
  for (const t of [housePoint(faVm), cap]) assert.doesNotMatch(t, /lakh|Rs [\d,]+(?! Cr)\b(?!\.)/, t);
});

test('F3: the first view of the table shows each house\'s share of the mutual fund money and that base in rupees', () => {
  const t = tableOf(faVm, 'points.list');
  for (const k of ['base', 'share']) assert.ok(t.keys.indexOf(k) < t.visible, `${k} on screen`);
  assert.equal(t.head[t.keys.indexOf('base')], 'Base');
  assert.equal(t.head[t.keys.indexOf('share')], 'Share of the base (%)');
  const a = rowOf(faVm, 'Aditya Birla Sun Life'); const b = rowOf(faVm, '360 ONE');
  assert.deepEqual([a.share, b.share], ['51.6%', '46.7%']);
  for (const r of [a, b, rowOf(faVm, 'Aditya Birla Sun Life and 360 ONE, together')]) assert.equal(r.base, 'the mutual fund money, Rs 6.40 Cr');
  // the sentence's shares are the table's
  for (const s of ['51.6%', '46.7%']) assert.ok(housePoint(faVm).includes(`${s} of the mutual fund money`));
  // a point on the portfolio keeps its base and its share of it
  assert.deepEqual([rowOf(faVm, 'equity and debt').base, rowOf(faVm, 'equity and debt').share], ['the portfolio', '15.1%']);
});

test('F4: a share above the cap by less than one printed decimal shows the decimals that put it above', () => {
  assert.equal(sharePctBeside(25.01, 25), '25.01%');
  assert.equal(sharePctBeside(25.004, 25), '25.0040%'); // KI-550 (CR-0033): judged above at four decimals, so printed above
  assert.equal(sharePctBeside(24.96, 25), '24.96%');
  assert.equal(sharePctBeside(28.4, 25), '28.4%');
  assert.equal(sharePctBeside(25, 25), '25.0%');
  assert.equal(sharePctBeside(25.01, undefined), '25.0%');
  const cap = vmOf(capStore());
  assert.equal(rowOf(cap, 'SBI').share, '20.01%');
  assert.doesNotMatch(housePoint(cap), /SBI manages 25\.0% /);
});

test('F5: with no equity looked through, every share of the equity on the page is not read, the companies\' too', () => {
  const lt = runStage3Insights(bookLT(), {}).lookThrough;
  assert.ok(!('missing' in lt));
  const ev = lookThroughEvidence({ ...lt, equityBase: { ...lt.equityBase, cr: 0 } }, new Map());
  for (const id of ['lookthrough.companies', 'lookthrough.sectors']) {
    const t = ev.tables.find((x) => x.id === id)!;
    const cells = t.rows.map((r) => r.cells.equity).filter((c) => c !== undefined);
    assert.ok(cells.length > 0 && cells.every((c) => 'gap' in c && c.gap === NO_EQUITY_BASE), `${id}: ${JSON.stringify(cells)}`);
  }
});

test('F6: "Not read" prints once before the reason on the slide', async () => {
  assert.doesNotMatch(NO_EQUITY_BASE, /^not read/i);
  // the slide of a page whose sectors table carries the reason (a zero equity base), as the screen's view-model has it
  const lt = runStage3Insights(bookLT(), {}).lookThrough;
  assert.ok(!('missing' in lt));
  const vm = cioStage3PageVM(FA, 'lookthrough');
  const t = tableOf(vm, 'lookthrough.sectors');
  // CR-0086: a slide prints a reason only where a cell it shows is marked with it, so the column's cells carry its key
  const at = t.names.indexOf('Share of equity');
  assert.ok(at > 0 && at < t.visible, 'the column is on the slide');
  const rows = t.rows.map((r) => ({ ...r, cells: r.cells.map((c, k) => (k === at ? { text: '–', num: true, code: 'a' } : c)) }));
  const page = { id: 'lookthrough' as const, title: vm.title, sections: [{ kind: 'info', heading: 'For information', items: [{ text: 'Of the equity, none is looked through.', edited: false }] }], setAside: [], pointer: null, charts: [],
    tables: [{ ...t, rows, notes: [{ code: 'a', who: 'column Share of equity', text: 'No equity is looked through, so a share of the equity has no base' }] }] };
  const { inv } = await deckOf((pp) => renderC46(pp, 'C-50', page as never, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' }));
  const texts = inv.slides.flatMap((sl) => [...sl.shapes.map((o) => o.text ?? ''), ...sl.tables.flatMap((x) => x.rows.flatMap((row) => row.cells.map((c) => c.text)))]);
  const note = texts.find((x) => /no equity is looked through/i.test(x));
  assert.ok(note, 'the reason is on the slide');
  assert.equal(note, '* Not read, column Share of equity: No equity is looked through, so a share of the equity has no base.');
});

test('F7: two points on clients\' debt holdings each name the client whose money it is', () => {
  const pts = vmOf(storeOf('sweep-1')).points.map((p) => p.text).filter((x) => /higher than the yields of the debt/.test(x));
  assert.equal(pts.length, 2, pts.join('\n'));
  assert.ok(pts.some((x) => x.includes('for five holdings of Sample Client A, Rs 5.15 Cr')), pts.join('\n'));
  assert.ok(pts.some((x) => x.includes('for three holdings of Sample Client B, Rs 1.38 Cr')), pts.join('\n'));
  // no two points of a scope read alike, on both parity books
  for (const id of ['family-a', 'sweep-1']) {
    const store = storeOf(id);
    for (const key of store.get().lookthrough.result!.scopes.map((s) => s.basis.key)) {
      store.dispatch({ type: 'scope-picked', key });
      const ts = vmOf(store).points.map((p) => p.text);
      assert.equal(new Set(ts).size, ts.length, `${id} ${key}`);
    }
  }
});

test('F8: the laggard points give their reason from the finding\'s own figures', () => {
  const store = repStore('rep-1');
  const ts = vmOf(store).points.map((p) => p.text);
  // CR-0036 (item 4): with each category's own benchmark a third fund trails, so CIO-D1 is material and gives the reason
  assert.ok(ts.includes('What explains the three equity funds, Rs 11.00 Cr, trailing their benchmarks over more than one period, by up to 344 basis points a year?'), ts.join('\n'));
  assert.ok(ts.some((x) => /^Is the Rs 4\.50 Cr in HDFC Large Cap, the largest equity fund and a Persistent underperformer, 6\.8% of the portfolio, the position the family intends\?$/.test(x)), ts.join('\n'));
  assert.ok(!ts.some((x) => /and 1 other line, 12\.1% of the portfolio/.test(x)));
  // the second form of CIO-X1 (the better readings in the smaller funds): the funds at or above the median, by name
  const b = s3Of(store);
  const p = b.pages.find((x) => x.id === 'points')!;
  const x1 = [...b.byId.values()].find((f) => f.testId === 'CIO-X1')!;
  const pr = runStage3Insights(b.facts, {}).priorities.points.find((q) => q.findings[0]!.id === x1.id)!;
  const small = { ...x1, figures: { ...(x1.figures as object), pattern: 'strong-funds-small', review: ['HDFC Large Cap Fund(G)'] } } as typeof x1;
  const t = pointText(pr, new Map([...b.byId, [x1.id, small]]));
  assert.equal(t?.text, 'Is it the weighting the family intends that HDFC Large Cap, which reads Persistent underperformer, holds at least the median equity fund\'s Rs 3.00 Cr while each Consistent outperformer holds less?');
  void p;
});

const INTERNAL = /\b(?:floors?|folds?|sleeves?|shapes?)\b|finding id|\b[A-Z]{2,}_[A-Z_]+\b|\bCIO-[A-Z]\d/i;
test('F9: no internal term on the four pages, at every scope of both parity books and rep-1', () => {
  const stores: Array<[string, Store]> = [['family-a', storeOf('family-a')], ['sweep-1', storeOf('sweep-1')], ['rep-1', repStore('rep-1')], ['cap-edge', capStore()]];
  for (const [id, store] of stores) for (const key of store.get().lookthrough.result!.scopes.map((s) => s.basis.key)) {
    store.dispatch({ type: 'scope-picked', key });
    for (const pg of STAGE3_IDS) for (const x of s3Texts(vmOf(store, pg))) assert.doesNotMatch(x, INTERNAL, `${id} ${key} ${pg}: ${x}`);
  }
});

test('F10: no blank cell; the fault under the note and in the Audit Log; the table numbered as the list', async () => {
  // no blank cell on screen (and so on the slide, which draws the screen's cells)
  for (const [id, store] of [['family-a', storeOf('family-a')], ['sweep-1', storeOf('sweep-1')]] as const) for (const key of store.get().lookthrough.result!.scopes.map((s) => s.basis.key)) {
    store.dispatch({ type: 'scope-picked', key });
    for (const pg of STAGE3_IDS) for (const t of vmOf(store, pg).tables) for (const r of t.rows) assert.ok(r.cells.every((c) => c.text !== ''), `${id} ${key} ${t.id}: ${r.cells.map((c) => c.text).join(' | ')}`);
  }
  // the fault: pages that could not be drawn (a review whose liquidity record is unreadable) show the fault under the note
  const store = storeOf('family-a');
  const broken = { ...store.get(), review: { ...store.get().review!, liquidity: null as never } };
  const x = cioStage3OfState(broken, REFS);
  assert.ok(x && 'why' in x && typeof x.fault === 'string' && x.fault.length > 0, JSON.stringify(x));
  const For = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-stage3.tsx')))['CioStage3For'] as never;
  const r = render(h(For, { store, state: broken, page: 'points' }));
  assert.equal(r.byId.get('cio-points-none'), x.why);
  assert.equal(r.byId.get('cio-points-fault'), `What failed: ${x.fault}`);
  const audit = cioStage3AuditLine(x, cioStateOf(broken), 'Family');
  assert.ok(audit && audit.detail.includes(`fault=${x.fault}`) && audit.summary.includes(x.why), JSON.stringify(audit));
  // the cap-edge book: a point no question fits (the Regular-plan premium, a cost a year to be confirmed) stays in the table,
  // after the numbered ones, with a dash and its reason; every other row carries the number of its point in the list
  const cap = vmOf(capStore());
  const t = tableOf(cap, 'points.list');
  const ns = t.rows.filter((q) => q.kind !== 'line').map((q) => q.cells[t.keys.indexOf('n')]!);
  const k = cap.points.length;
  assert.ok(k >= 3 && cap.points.every((p, i) => p.n === i + 1), cap.points.map((p) => p.text).join('\n'));
  assert.deepEqual(ns.filter((c) => c.text !== '—').map((c) => Number(c.text)), cap.points.map((p) => p.n));
  const un = ns.filter((c) => c.text === '—');
  assert.ok(un.length >= 1 && un.every((c) => t.notes.some((q) => q.code === c.code && q.text.toLowerCase() === UNNUMBERED)), JSON.stringify(t.notes));
  assert.ok(t.rows.some((q) => q.kind !== 'line' && q.cells[t.keys.indexOf('n')]!.text === '—' && /Regular-plan premium/.test(q.cells[t.keys.indexOf('measure')]!.text)));
  // the slide: ticking the point on the houses (the first since CR-0036) and the last point keeps their rows (the houses' lines with it), nothing else
  const ticks: Record<string, boolean> = {};
  for (const p of cap.points) if (p.n === 1 || p.n === k) ticks[p.key] = true;
  const s = capStore();
  const deck = s3DeckPage(cioStage3PageVM(s3Of(s), 'points', { ...cioStateOf(s.get()), ticks }), () => true)!;
  const dt = deck.tables.find((q) => q.id === 'points.list')!;
  assert.deepEqual(dt.rows.map((q) => q.cells[dt.keys.indexOf('n')]!.text), ['1', '1', '1', '1', String(k)]);
  assert.deepEqual(deck.sections.find((q) => q.kind === 'point')!.items.map((i) => i.n), [1, k]);
});
