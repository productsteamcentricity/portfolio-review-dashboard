// covers: CR-0020 the evidence panel in plain words (ticket W205 round 5; the owner's sections 13.1 and 14)
// Every figure a CIO finding carries has a plain label, a base and a source (insights/evidence-labels.ts); no evidence panel,
// workbook sheet or slide prints an internal id, a dot-path, a test code or "derived by the test". Known answers:
//   - the lint flags "insights.b4.capPct", "CIO-B4" and "derived by the test", and passes the plain label;
//   - every figure id of the eight books and the hand books has a label (the table is complete), and the label is lint-clean;
//   - on both parity books, every scope, through the store with the page's reference data: every page-1 item's evidence
//     panel (rendered on screen) is lint-clean, carries the test's plain name in its Basis line and the date its data is as
//     of in the house format; every visible cell of the two CIO sheets and every C-44/C-45 slide text is lint-clean; the ids
//     are kept only in the hidden column and the panel's data attributes. Per test id, the labels a panel shows are listed;
//     the reference data is read before anything else (tests/helpers/cio-page-refs.ts), so the cost items are among the
//     panels: CIO-H2C on family-a, CIO-H1 on sweep-1 (ticket W218).

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadPageCioRefs } from '../../helpers/cio-page-refs.ts';

// ticket W218 (V-199 item 4): the page's reference data is served and read into the store now, before any other import can
// make the store memoise "no Expense Ratio file"; the helper fails at once without the expense-ratio table
await loadPageCioRefs();

const { h } = await import('preact');
const { REPO } = await import('../../helpers/sheetjs.ts');
const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { evidenceTextLint, figureLabelOf, TEST_BASIS } = await import('../../../app/src/insights/evidence-labels.ts');
const { cioRunOfState, cioStateOf, createStore } = await import('../../../app/src/ui/store.ts');
const { cioPage1VM } = await import('../../../app/src/views/cio-pages-vm.ts');
const { SHEETS } = await import('../../../app/src/exports/xlsx/sheet-names.ts');
const { CIO_P1_HEADERS } = await import('../../../app/src/exports/xlsx/sheets/cio-pages.ts');
const { nodeWiring } = await import('../../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../../helpers/sample-review.ts');
const { acknowledgeAllCatalogue } = await import('../../helpers/catalogue-ack.ts');
const { bookById } = await import('../../parity/both-books.ts');
const { readXlsx, sheetByName, sheetTable } = await import('../../helpers/xlsx-read.ts');
const { slideInventory } = await import('../../helpers/slide-inventory.ts');
const { lib } = await import('../../exports/pptx/sheet-deck.ts');
const { case1, case2, case3, case4, case5, case6, case7, case8 } = await import('../../fixtures/insight-books.ts');
const { bookFacts } = await import('../../helpers/insight-books-run.ts');
const { bookP, bookQ } = await import('../../helpers/insight-book-p.ts');
const { BOOK_B } = await import('./language/book-b.ts');
const { runInsights } = await import('../../../app/src/insights/index.ts');

describe('the evidence in plain words', () => {
  test('the lint', () => {
    for (const bad of ['insights.b4.capPct', 'b4.house.aditya.pct', 'Basis: CIO-B4', 'derived by the test',
      // ticket W218 (V-199 item 8): a raw subject key
      'sleeve:Debt: debt sleeve return far above yields', 'sleeve:cl_1:Debt']) assert.ok(evidenceTextLint(bad), bad);
    for (const ok of ['Share of the mutual fund money with Aditya Birla Sun Life', 'of the mutual fund money, Rs 6.41 Cr', 'holdings lists as at 30 Sep 2026', 'Info Edge (India) Ltd.']) assert.equal(evidenceTextLint(ok), null, ok);
  });

  test('every figure id of the eight books and the hand books has a plain label, a base and a source', () => {
    const runs = [case1, case2, case3, case4, case5, case6, case7, case8].map((mk) => { const c = mk(); return runInsights(bookFacts(c.id, c.book, c.bonds)); });
    runs.push(runInsights(bookP()), runInsights(bookQ()), runInsights(BOOK_B()));
    let n = 0;
    for (const r of runs) {
      for (const f of [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm].flatMap((x) => [x, ...(x.children ?? [])])) {
        assert.ok(TEST_BASIS[f.testId], `${f.testId}: a plain name and method`);
        for (const e of f.evidence) {
          if (/rank|score/i.test(e.metric)) continue;
          const l = figureLabelOf(e.metric, (k) => `Name of ${k.length}`);
          assert.ok(l, `${e.metric}: no label`);
          assert.equal(evidenceTextLint(l!.label), null, l!.label);
          n++;
        }
      }
    }
    assert.ok(n > 100);
  });
});

const S3 = async () => (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx')))['S3Observations'] as never;
const HOUSE_DATE = /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\b/;

for (const id of ['family-a', 'sweep-1'] as const) {
  test(`${id}: every evidence panel, sheet cell and CIO slide in plain words, at every scope`, async () => {
    const b = bookById(id);
    const wiring = nodeWiring();
    const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    store.dispatch({ type: 'as-on', day: b.asOn.day });
    if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
    const scopes = [store.get().scopeKey, ...(store.get().lookthrough.result?.scopes ?? []).map((s) => s.basis.key)];
    const perTest = new Map<string, Set<string>>();
    for (const key of [...new Set(scopes)]) {
      store.dispatch({ type: 'scope-picked', key });
      acknowledgeAllCatalogue(store, { earlierCards: false });
      const r = cioRunOfState(store.get());
      if (!r || 'why' in r) continue;
      const vm = cioPage1VM(r, cioStateOf(store.get()))!;
      for (const it of vm.sections.flatMap((s) => s.items)) {
        const ev = it.evidence;
        // on screen: the panel as drawn
        store.dispatch({ type: 'cio-evidence', key: it.key, open: true });
        const shown = render(h(await S3(), { store, state: store.get() }));
        const panel = [...shown.byId.entries()].filter(([k]) => k.startsWith('cio-ev-') || k.startsWith('cio-basis-') || k.startsWith('cio-evidence-')).map(([, v]) => v).join('\n');
        store.dispatch({ type: 'cio-evidence', key: it.key, open: false });
        for (const line of panel.split('\n')) assert.equal(evidenceTextLint(line), null, `${id} ${key}: ${line}`);
        assert.match(ev.basis, ev.ids.tests.length > 0 ? /^Basis: [A-Z]/ : /^Basis: the page/);
        for (const f of ev.figures) {
          assert.equal(evidenceTextLint([f.label, f.value, f.base, f.source, f.asOf].join(' | ')), null);
          assert.ok(HOUSE_DATE.test(f.asOf) || /profile chosen|^no date in the /.test(f.asOf), `${f.label}: ${f.asOf}`);
        }
        assert.equal(ev.figures.length, ev.ids.figures.length);
        for (const c of ev.cells) { const s = perTest.get(c.testId) ?? new Set<string>(); s.add(c.label.replace(/^.*?: /, '<name>: ')); perTest.set(c.testId, s); }
      }
      // the workbook: every visible cell; the deck: every C-44 and C-45 text
      await store.exportWorkbook();
      const wb = readXlsx(wiring.last.xlsx!.bytes);
      for (const name of [SHEETS.cioPage1, SHEETS.cioPage2]) {
        const t = sheetTable(sheetByName(wb, name));
        const hidden = t[0]!.indexOf(CIO_P1_HEADERS.ids);
        for (const row of t.slice(1)) row.forEach((c, j) => { if (j !== hidden && typeof c === 'string') assert.equal(evidenceTextLint(c), null, `${name}: ${c}`); });
      }
      assert.ok(wb.sheets.find((s) => s.name === SHEETS.cioPage1)!.xml.includes('hidden="1"'), 'the id column is hidden');
      tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
      const out = await store.exportFrameDeck({ kind: 'full' });
      if (out.kind === 'deck') {
        const inv = await slideInventory(wiring.last.pptx!.bytes, lib.JSZip);
        for (const s of inv.slides) for (const o of s.shapes) if (/^C-4[45]/.test(o.name)) assert.equal(evidenceTextLint(o.text), null, `${o.name}: ${o.text}`);
      }
    }
    if (process.env.W205_LABELS) for (const [t, ls] of [...perTest.entries()].sort()) console.log(`# ${id} ${t}: ${[...ls].join(' | ')}`);
    assert.ok(perTest.size > 0);
    // ticket W218 (V-199 item 4): the panels were read with the reference data: the cost items are among them
    for (const t of id === 'family-a' ? ['CIO-H2C'] : ['CIO-H1']) assert.ok(perTest.has(t), `${id}: a ${t} panel among ${[...perTest.keys()].join(', ')}`);
  });
}
