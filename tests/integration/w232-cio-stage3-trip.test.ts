// covers: CR-0020 D239 D-026 D-029 KI-001 CIO-B7 CIO-E3 E-18 E-34 E-35 E-39 insights stage 3 page texts
// W-232: the four stage-3 CIO pages through the real store on the two parity books (synthetic), at family scope and at
// every client and adviser scope, with the page's reference data served as the built page embeds it. Known answers:
//   - figures survive the trip: the store's pages are the engine's (stage3Pages on the stage-2 helper's facts with the same
//     inputs, byte for byte); every sentence, point, table cell and chart bar of the view-model equals the page data; every
//     ticked sentence and point is on its slide word for word, every table row of the slide equals the screen's, every chart
//     bar is drawn; every sentence, point and table cell of the sheet equals the page data (numbers as numbers): 0 mismatches;
//   - scope isolation: every finding behind a sentence or point is of the scope; every holding a table lists is the scope's;
//     the buckets add to the scope's own value;
//   - no id-like text, rank, score or advice word anywhere; every slide inside the content area and lint clean.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { readBlock } = await import('../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n), `${n} served`);
const { performanceSourcesFrom } = await import('../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH, 'the index returns table served');
const { cioStage3OfState, cioStateOf, stage3InputOf } = await import('../../app/src/ui/store.ts');
const { cioStage3PageVM, s3DeckPage, s3IdLint, s3Texts, STAGE3_IDS, S3_POINTS_HEADING } = await import('../../app/src/views/cio-stage3-vm.ts');
const { S2_VISIBLE_COLUMNS } = await import('../../app/src/views/cio-stage2-vm.ts');
const { cioStage3Sheet } = await import('../../app/src/exports/xlsx/sheets/cio-stage3.ts');
const { C50_IDS } = await import('../../app/src/exports/pptx/components/C-50-cio-stage3.ts');
const { renderC46 } = await import('../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../app/src/exports/pptx/measure.ts');
const { lintText } = await import('../../app/src/exports/pptx/text-lint.ts');
const { ADVICE_WORDS } = await import('../../app/src/observations/compose.ts');
const { runAllInsights, runStage2Insights } = await import('../../app/src/insights/run-all.ts');
const { runStage3Insights } = await import('../../app/src/insights/stage3/run.ts');
const { stage3Pages } = await import('../../app/src/insights/pages-stage3.ts');
const { money, sharePct } = await import('../../app/src/insights/language/format.ts');
const { assertContentArea, assertLint, deckOf, MARKER } = await import('../exports/pptx/sheet-deck.ts');
const { stage2FactsOf, storeOf } = await import('../helpers/stage2-books.ts');
type Cell = import('../../app/src/insights/pages-stage2-tables.ts').Cell;
type Column = import('../../app/src/insights/pages-stage2-tables.ts').Column;
type CioState = import('../../app/src/views/cio-pages-vm.ts').CioState;
type Bundle = import('../../app/src/views/cio-stage3-vm.ts').CioStage3;

const NO_RANK = /\brank|\bscore/i;
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Scope', asOnText: '30 Nov 2026' };

/** A model cell as the screen prints it (views/cio-stage2-vm.ts cellText): the unit is in the header. */
function screenText(c: Cell | undefined, col: Column): { text: string; code?: string } {
  if (!c) return { text: '—' }; // W-238 (F10): a cell with no figure is a dash alone (D-029), never a blank
  if ('gap' in c) return { text: '—', ...(c.code ? { code: c.code } : {}) };
  if ('t' in c) return { text: c.t };
  if (!Number.isFinite(c.n)) return { text: '—' }; // a share of a zero base in the page data: a missing value
  if (col.unit === 'Rs Cr') { const m = /^Rs (.*) Cr$/.exec(c.text); return { text: m ? m[1]! : c.text }; }
  return { text: c.text };
}
/** Every key of a bundle's items and points, ticked. */
function allTicked(b: Bundle, base: CioState): CioState {
  const ticks: Record<string, boolean> = {};
  for (const id of STAGE3_IDS) { const vm = cioStage3PageVM(b, id, base); for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) ticks[it.key] = true; }
  return { ...base, ticks };
}

const total = { checks: 0, mismatches: [] as string[] };
const eq = (got: unknown, want: unknown, where: string): void => { total.checks++; if (JSON.stringify(got) !== JSON.stringify(want)) total.mismatches.push(`${where}: ${JSON.stringify(got)} against ${JSON.stringify(want)}`); };

for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`${id}: the four stage-3 pages, every scope`, () => {
    const store = storeOf(id);
    const scopes = store.get().lookthrough.result!.scopes;
    for (const sc of scopes) {
      const key = sc.basis.key;
      test(`${key.replace(/:.*/, '')} ${key.includes(':') ? scopes.filter((x) => x.basis.key.split(':')[0] === key.split(':')[0]).findIndex((x) => x.basis.key === key) + 1 : ''}: page data, screen, slide and sheet agree; the scope's own`, async () => {
        store.dispatch({ type: 'scope-picked', key });
        const s = store.get();
        const r = cioStage3OfState(s);
        assert.ok(r && !('why' in r), `no stage-3 pages: ${JSON.stringify(r)}`);
        const b = r as Bundle;
        assert.equal(b.scopeKey, key);
        // the engine's own path on the helper's facts for the same review and the same inputs
        const f = stage2FactsOf(store).withS2;
        const run = runStage3Insights(f, stage3InputOf(s.review!.liquidity, key));
        const pages = stage3Pages({ facts: f, stage3: run, results: [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results] });
        assert.equal(JSON.stringify(b.pages), JSON.stringify(pages), 'the store\'s pages are the engine\'s');
        const ticked = allTicked(b, cioStateOf(s));
        const scopeHoldings = new Set(b.facts.holdings.map((h) => h.name));
        for (const pid of STAGE3_IDS) {
          const p = pages.find((x) => x.id === pid)!;
          const vm = cioStage3PageVM(b, pid, cioStateOf(s));
          const where = `${id} ${key} ${pid}`;
          // the screen: sentences, points, cells, bars
          eq(vm.sections.map((q) => [q.heading, q.items.map((i) => i.text)]), p.text.sections.map((q) => [q.heading, q.items.map((i) => i.text)]), `${where} sentences`);
          eq(vm.points.map((i) => [i.n, i.text]), (p.points ?? []).map((x) => [x.n, x.text]), `${where} points`);
          for (const t of p.evidence.tables) {
            const v = vm.tables.find((x) => x.id === t.id)!;
            assert.ok(v.visible <= S2_VISIBLE_COLUMNS);
            eq(v.rows.length, t.rows.length, `${where} ${t.id} rows`);
            t.rows.forEach((row, ri) => v.keys.forEach((k, ci) => {
              const want = screenText(row.cells[k], t.columns.find((c) => c.key === k)!);
              const got = v.rows[ri]!.cells[ci]!;
              eq(got.text, want.text, `${where} ${t.id} ${ri} ${k}`);
              if (want.code) eq(got.code, want.code, `${where} ${t.id} ${ri} ${k} code`);
            }));
            for (const rs of t.reasons ?? []) eq(v.notes.some((x) => x.code === rs.code), true, `${where} ${t.id} reason ${rs.code}`);
          }
          for (const c of p.evidence.charts) {
            const v = vm.charts.find((x) => x.id === c.id)!;
            eq(v.bars.map((x) => [x.label, x.value, x.text]), c.series[0]!.points.map((q) => [q.label, q.y, c.y.unit === '%' ? sharePct(q.y) : money(q.y, 'Cr')]), `${where} ${c.id} bars`);
          }
          assert.deepEqual(s3IdLint(vm), [], where);
          for (const t of s3Texts(vm)) { assert.doesNotMatch(t, NO_RANK, `${where}: ${t}`); assert.doesNotMatch(t, ADVICE_WORDS, `${where}: ${t}`); }
          // scope isolation: the findings behind the page are the scope's; the holdings a table lists are the scope's
          for (const it of [...vm.sections.flatMap((q) => q.items), ...vm.points]) for (const fid of it.findingIds) eq(fid.includes(`:${key}:`), true, `${where} finding ${fid} of the scope`);
          for (const t of p.evidence.tables.filter((x) => x.id === 'liquidity.holdings')) for (const row of t.rows.filter((x) => x.kind !== 'total')) {
            const nm = (row.cells.holding as { t: string }).t;
            eq([...scopeHoldings].some((h) => h.startsWith(nm.replace(/\s*\(G\)$/, '').slice(0, 12)) || nm.length === 0), true, `${where} holding ${nm} of the scope`);
          }
          if (pid === 'liquidity' && !('missing' in run.liquidity)) {
            const bt = p.evidence.tables.find((x) => x.id === 'liquidity.buckets')!;
            const tot = (bt.rows.find((x) => x.kind === 'total')!.cells.value as { n: number }).n;
            eq(Math.abs(tot - b.facts.holdings.reduce((a, h) => a + (h.valueCr.kind === 'value' && h.valueCr.v > 0 ? h.valueCr.v : 0), 0)) < 1e-9, true, `${where} buckets add to the scope's value`);
          }
          // the slide, every item and point ticked
          const deck = s3DeckPage(cioStage3PageVM(b, pid, ticked), clean);
          if (vm.nothingOnly) { eq(deck, null, `${where} no slide`); continue; }
          assert.ok(deck, `${where} a slide`);
          const sid = C50_IDS[pid];
          const { inv, result } = await deckOf((pp) => renderC46(pp, sid, deck, OPTS));
          eq(inv.slides.length, result.pages, `${where} pages`);
          const text = inv.slides[0]!.shapes.find((o) => o.name === `${sid} text`)?.text ?? '';
          for (const q of p.text.sections) q.items.forEach((it, i) => eq(text.includes(q.heading === 'Needs attention' ? `${i + 1}. ${it.text}` : it.text), true, `${where} slide sentence ${i + 1}`));
          if ((p.points ?? []).length > 0) { eq(text.includes(S3_POINTS_HEADING), true, `${where} slide points heading`); for (const x of p.points!) eq(text.includes(`${x.n}. ${x.text}`), true, `${where} slide point ${x.n}`); }
          for (const t of deck.tables) {
            const got = inv.slides.flatMap((sl) => sl.tables.filter((x) => x.name === `${sid} ${t.id} table`));
            eq(got.length > 0, true, `${where} ${t.id} drawn`);
            const body = got.flatMap((g) => g.rows.slice(1).map((row) => row.cells.map((c) => c.text)));
            eq(body, t.rows.map((row) => row.cells.slice(0, t.visible).map((c) => (c.code ? `[${c.code}]` : c.text))), `${where} slide ${t.id} rows`);
          }
          for (const c of deck.charts.slice(0, 1)) eq(inv.slides[0]!.shapes.filter((o) => o.name === `${sid} chart bar`).length, c.bars.length, `${where} slide bars`);
          for (const sl of inv.slides) {
            assertContentArea(sl); assertLint(sl); assert.doesNotMatch(sl.xml, /<p:pic\b/);
            const all = [...sl.shapes.filter((o) => o.hasText).map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((row) => row.cells.map((c) => c.text))), sl.notes];
            for (const x of all) { assert.doesNotMatch(x, ADVICE_WORDS, x.slice(0, 80)); assert.doesNotMatch(x, NO_RANK, x.slice(0, 80)); assert.doesNotMatch(x, /insights-stage|CIO-[A-Z]\d/, x.slice(0, 80)); }
          }
          // the sheet: items and points as printed, every column of every table, numbers as numbers
          const sh = cioStage3Sheet(b, ticked, pid, 'Scope');
          const rows = sh.rows.map((row) => row.map((c) => (c === null ? null : c.v)));
          eq(rows.filter((row) => row[0] === 'Item').map((row) => row[3]), [...p.text.sections.flatMap((q) => q.items.map((i) => i.text)), ...(p.points ?? []).map((x) => x.text)], `${where} sheet items and points`);
          eq(rows.filter((row) => row[0] === 'Item' && /^Points for the meeting, \d+$/.test(String(row[1]))).map((row) => row[1]), (p.points ?? []).map((x) => `${S3_POINTS_HEADING}, ${x.n}`), `${where} sheet point numbers`);
          for (const t of p.evidence.tables) {
            const ti = rows.findIndex((row) => row[0] === 'Table' && row[3] === t.title);
            eq(ti >= 0, true, `${where} sheet ${t.id}`);
            t.rows.forEach((row, ri) => t.columns.forEach((c, ci) => {
              const cell = row.cells[c.key]; const got = rows[ti + 3 + ri]![7 + ci];
              if (!cell) return;
              if ('gap' in cell) eq(got, `[${cell.code}]`, `${where} sheet ${t.id} ${ri} ${c.key}`);
              else if ('t' in cell) eq(got, cell.t, `${where} sheet ${t.id} ${ri} ${c.key}`);
              else if (!Number.isFinite(cell.n)) eq(got, null, `${where} sheet ${t.id} ${ri} ${c.key} blank`);
              else eq(typeof got === 'number' && (Math.abs(got - cell.n) < 1e-12 || Math.abs(got - cell.n * 100) < 1e-9), true, `${where} sheet ${t.id} ${ri} ${c.key} ${got} ${cell.n}`);
            }));
          }
          for (const c of p.evidence.charts) eq(rows.filter((row) => row[0] === 'Point' && row[8] === c.series[0]!.name).map((row) => [row[7], row[9]]), c.series[0]!.points.map((q) => [q.label, q.y]), `${where} sheet chart`);
          for (const row of rows) for (const c of row) if (typeof c === 'string') assert.doesNotMatch(c, NO_RANK);
        }
      });
    }
  });
}

test('the trip: 0 mismatches over every check', () => {
  assert.ok(total.checks > 5000, `${total.checks} checks`);
  assert.deepEqual(total.mismatches.slice(0, 20), []);
  console.log(`W-232 trip: ${total.checks} checks, ${total.mismatches.length} mismatches`);
});
