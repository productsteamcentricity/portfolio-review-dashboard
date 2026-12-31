// covers: CR-0020 D239 D-026 D-029 AC-03 AC-20
// W-232: the slides of the four stage-3 CIO pages, C-50 Economic look-through, C-51 Liquidity and cash flow, C-52 Discussion
// points and C-53 Data and methodology (exports/pptx/components/C-50-cio-stage3.ts, drawn by C-46-cio-reading.ts renderC46),
// on the synthetic parity book sweep-1 at family scope with every line and point ticked, through the store with the page's
// reference data served. Known answers: each page's slides are real tables of the screen's seven columns and native chart
// shapes (no picture part), continued "(n/N)" in the same type when long, every object inside the content area, the deck's
// text lint and the advice guard pass, no engine version, rule code, rank or score; a point prints its own number. Byte pins of
// each page's slides (a deck of that page alone, as deckOf writes it), so a change to what they print is seen.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { readBlock } = await import('../../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n));
const { performanceSourcesFrom } = await import('../../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH);
const { cioStage3OfState, cioStateOf, createStore } = await import('../../../app/src/ui/store.ts');
const { cioStage3PageVM, s3DeckPage, STAGE3_IDS, S3_POINTS_HEADING } = await import('../../../app/src/views/cio-stage3-vm.ts');
const { C50_IDS } = await import('../../../app/src/exports/pptx/components/C-50-cio-stage3.ts');
const { renderC46 } = await import('../../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../../app/src/exports/pptx/measure.ts');
const { typeSize } = await import('../../../app/src/exports/pptx/chrome.ts');
const { lintText } = await import('../../../app/src/exports/pptx/text-lint.ts');
const { ADVICE_WORDS } = await import('../../../app/src/observations/compose.ts');
const { assertContentArea, assertLint, deckOf, MARKER } = await import('./sheet-deck.ts');
const { nodeWiring } = await import('../../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../../helpers/sample-review.ts');
const { bookById } = await import('../../parity/both-books.ts');

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
/** The slides of each page alone, sweep-1 family, every line ticked (as deckOf writes them). */
// W-243 (release/batch-4 step 2): re-pinned from the printed values. The four pages' slides now stand on the content layout
// "Content, dark title band" (chromeSlide, as every other content slide since CR-0022): the band, rule, foot band and logo are the
// layout's, not the slide's (tests/exports/pptx/w243-cio-slides-layout.test.ts).
// W-260 (CR-0036): re-pinned from the printed values, in both zones where they differ: the figure rules of the change record move the decks,
// the workbooks and the view-models; before and after were compared line by line on six seeded books, not part by part here.
// W-323 (CR-0086): liquidity, points and methodology re-pinned: "NA*" for a cell that is not read and the reasons in words, no figure moved (read line by line).
const PINS: Readonly<Record<string, string>> = {
  // CR-0040: re-pinned from the printed value; the slide's stocks count one company's partly paid shares with its stock, and its issuers follow the rating map
  lookthrough: '7fc2fdbbf3c08ea1dc8114efb545614988a17dd3338601c420f9d1d33045760a',
  liquidity: 'bf70b26f49d7f42a2660bcac30059bf8b33a8161a113b83aa067c1dd673c3ba5',
  points: '6099339e02c18da8ac317b220b6d79c36794c59e1569299abd927b343db031c0',
  // CR-0044: re-pinned from the printed value; one fund of funds of this book that holds index funds is read as an index fund, so it leaves the funds without enough history
  methodology: '5b1321bcf5b6f3303e829f6590f9b0c63e3875ba1d607731e7ec284990eaf229',
};

const b = sweep1();
function sweep1() {
  const x = bookById('sweep-1');
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: x.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: x.asOn.day });
  if (x.irr) { store.dispatch({ type: 'irr-picked', fileName: 'sweep-1-irr.xlsx', bytes: x.irr }); store.dispatch({ type: 'irr-accept' }); }
  const r = cioStage3OfState(store.get());
  assert.ok(r && !('why' in r));
  const bundle = r as Exclude<typeof r, null | undefined | { why: string }>;
  const ticks: Record<string, boolean> = {};
  for (const id of STAGE3_IDS) { const vm = cioStage3PageVM(bundle, id); for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) ticks[it.key] = true; }
  return { bundle, state: { ...cioStateOf(store.get()), ticks } };
}

describe('C-50 to C-53 on sweep-1, every line ticked', () => {
  const printed: Record<string, string> = {};
  for (const pid of STAGE3_IDS) {
    test(`${C50_IDS[pid]} ${pid}: the text, the tables of the screen's columns, the chart as shapes, paginated, pinned`, async () => {
      const vm = cioStage3PageVM(b.bundle, pid, b.state);
      const page = s3DeckPage(vm, clean)!;
      assert.ok(page);
      const id = C50_IDS[pid];
      const { bytes, inv, result } = await deckOf((p) => renderC46(p, id, page, OPTS));
      assert.equal(inv.slides.length, result.pages);
      const text = inv.slides[0]!.shapes.find((o) => o.name === `${id} text`)!.text;
      for (const s of vm.sections) s.items.forEach((it, i) => assert.ok(text.includes(s.kind === 'attention' ? `${i + 1}. ${it.text}` : it.text)));
      if (vm.points.length > 0) { assert.ok(text.includes(S3_POINTS_HEADING)); for (const it of vm.points) assert.ok(text.includes(`${it.n}. ${it.text}`), `point ${it.n}`); }
      for (const t of page.tables) {
        const got = inv.slides.flatMap((s) => s.tables.filter((x) => x.name === `${id} ${t.id} table`));
        assert.ok(got.length > 0, `${t.id} drawn`);
        for (const g of got) assert.equal(g.rows[0]!.cells.length, t.visible);
        assert.equal(got.reduce((n, g) => n + g.rows.length - 1, 0), t.rows.length, `${t.id}: every row, nothing cut`);
      }
      if (page.charts.length > 0) assert.ok(inv.slides[0]!.shapes.some((o) => o.name === `${id} chart bar`) && inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text.includes(page.charts[0]!.source.split(' Data as on ')[0]!), 'CR-0041: the chart\'s source is in the footnote');
      for (const s of inv.slides) {
        assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/);
        for (const o of s.shapes.filter((x) => x.name === `${id} text`)) for (const r of o.runs) assert.ok(r.size === null || r.size === typeSize('body'));
        const all = [...s.shapes.filter((o) => o.hasText).map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), s.notes];
        for (const x of all) { assert.doesNotMatch(x, ADVICE_WORDS); assert.doesNotMatch(x, /\brank|\bscore/i); assert.doesNotMatch(x, /insights-stage|\bCIO-[A-Z]\d|@\d+:/, x.slice(0, 80)); if (x !== '\u2014') assert.doesNotMatch(x, /[\u2013\u2014]/u, x.slice(0, 80)); } // W-238 (F10): a dash alone in a cell is a missing value (D-029)
      }
      if (result.pages > 1) assert.match(inv.slides[1]!.shapes.find((o) => o.name === 'chrome title')!.text, /\(2\/\d+\)$/);
      console.log(`W-232 ${id}: ${result.pages} slides`);
      printed[pid] = sha(bytes);
      assert.equal(printed[pid], PINS[pid], `${pid}: the pin (printed ${printed[pid]})`);
    });
  }
});
