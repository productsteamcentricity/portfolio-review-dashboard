// covers: CR-0020 D257 CIO-B4 CIO-D6 insights stage 2 and stage 3 page texts, the release round
// W-240: the points the reviews of the eight further CIO pages left open, closed before a release, through the real store on
// the two parity books (synthetic) with the page's reference data served as the built page embeds it. Known answers:
//   (a) a stage 2 table's reason prints once after the slide's and the screen's "Not read" heading: no reason text starts
//       with "not read", so no slide C-46 to C-49 prints "Not read: [a] Not read: ...".
//   (b) the discussion point on several fund houses: where the printed house amounts do not add to the printed total, the
//       sentence carries the note its table carries (family-a family: Rs 3.09 Cr together against 1.71 + 1.39 = 3.10; client
//       1: 1.65 against 1.28 + 0.38 = 1.66); where they add (an adviser scope of family-a: Rs 63.3 lakh = 40.7 + 22.6), no note.
//   (d) stage 2 pages that could not be drawn: the fault is under the note on screen and in the Audit Log line's detail
//       ("scope=Family; fault=..."), as the stage 3 pages carry it; no fault, no line.
//   (f) F7: the tracking table's headers name the sign of each gap: "..., negative when behind" on the return against the
//       index, "..., positive when behind" on the gaps beyond the fee; the figures keep their signs (own = - index gap - fee).
//   (f) F8: in the workbook a text with a rank or score word loses only the sentence that carries it; a share's unit comes
//       from the model (a fraction is marked), so every share cell written rounds to the share printed beside it (3,165
//       cells on the two books, 41 of them under 0.05%, where the printed text cannot tell the unit).
//   (f) F9: before the CIO pages are computed, the deck picker's reason for C-46 to C-49 names sections 4, 5 and 9, and for
//       C-50 to C-53 sections 3, 4, 5 and 9, the sections that draw them; C-44 and C-45 keep sections 3 and 4.
// Each test fails on the code before its own change and passes after.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { h } from 'preact';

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

const { cioStage2OfState, cioStateOf, createStore } = await import('../../app/src/ui/store.ts');
const { cioStage2PageVM, s2DeckPage, STAGE2_IDS } = await import('../../app/src/views/cio-stage2-vm.ts');
const { renderC46 } = await import('../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../app/src/exports/pptx/measure.ts');
const { lintText } = await import('../../app/src/exports/pptx/text-lint.ts');
const { deckOf, MARKER } = await import('../exports/pptx/sheet-deck.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { bookById } = await import('../parity/both-books.ts');
const { loadTsx, render } = await import('../helpers/render-tsx.ts');

type Store = ReturnType<typeof createStore>;
type Bundle = Exclude<ReturnType<typeof cioStage2OfState>, null | undefined | { why: string }>;
function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}
const scopesOf = (store: Store): string[] => ['family', ...store.get().lookthrough.result!.scopes.map((s) => s.basis.key).filter((k) => k !== 'family')];
function stage2At(store: Store, scope: string): Bundle {
  store.dispatch({ type: 'scope-picked', key: scope });
  const r = cioStage2OfState(store.get());
  assert.ok(r && !('why' in r), `${scope}: no stage-2 pages: ${JSON.stringify(r)}`);
  return r as Bundle;
}
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
const STORES = { 'family-a': storeOf('family-a'), 'sweep-1': storeOf('sweep-1') } as const;
const SLIDE: Record<string, string> = { quality: 'C-46', cost: 'C-47', debt: 'C-48', alternates: 'C-49' };

describe('(a) a stage 2 reason prints once after "Not read"', () => {
  test('both books, every scope, the four pages: no reason starts with "not read"; no slide doubles it', async () => {
    let notes = 0;
    let slides = 0;
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const b = stage2At(store, scope);
        for (const p of STAGE2_IDS) {
          const vm = cioStage2PageVM(b, p, cioStateOf(store.get()));
          for (const t of vm.tables) for (const n of t.notes) { notes++; assert.doesNotMatch(n.text, /^not read\b/i, `${id} ${scope} ${t.id} [${n.code}]`); }
          const page = s2DeckPage(vm, clean);
          if (!page || scope !== 'family') continue;
          const { inv } = await deckOf((pp) => renderC46(pp, SLIDE[p]!, page, OPTS));
          slides += inv.slides.length;
          const texts = inv.slides.flatMap((sl) => [...sl.shapes.map((o) => o.text ?? ''), ...sl.tables.flatMap((x) => x.rows.flatMap((row) => row.cells.map((c) => c.text)))]);
          for (const x of texts) assert.doesNotMatch(x, /Not read: \[[a-z]+\] Not read/i, `${id} ${p}: ${x}`);
          assert.ok(texts.filter((x) => x.startsWith('Not read: [')).every((x) => /^Not read: \[[a-z]+\] [A-Z]/.test(x)), `${id} ${p}`);
        }
      }
    }
    assert.ok(notes > 0 && slides > 0, `${notes} reasons, ${slides} slides read`);
  });
});

// ------------------------------------------------------------------------------------------------- stage 3 page set-up
const { cioStage3OfState } = await import('../../app/src/ui/store.ts');
const { cioStage3PageVM } = await import('../../app/src/views/cio-stage3-vm.ts');
const { ROUNDING_NOTE } = await import('../../app/src/insights/pages-stage3-tables.ts');
const { refdataBlock } = await import('../helpers/legacy-engine.ts');
const { buildStockIndex } = await import('../../app/src/engine/lookthrough/company.ts');
const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS3 = { erTable: refdataBlock('MF_ER_TABLE') as never, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>, ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never) };
type Bundle3 = import('../../app/src/views/cio-stage3-vm.ts').CioStage3;
function stage3At(store: Store, scope: string): Bundle3 {
  store.dispatch({ type: 'scope-picked', key: scope });
  const x = cioStage3OfState(store.get(), REFS3);
  assert.ok(x && !('why' in x), `${scope}: the stage 3 pages are drawn`);
  return x as Bundle3;
}

describe('(b) a point on several fund houses: the sentence carries the rounding note its table carries', () => {
  const NOTE = / The house amounts are rounded; the total of Rs [\d,.]+ (?:Cr|lakh) is exact\.$/;
  const printed = (s: string): number => { const m = /^Rs ([\d,.]+) (Cr|lakh)$/.exec(s); assert.ok(m, s); return Math.round(Number(m[1]!.replace(/,/g, '')) * (m[2] === 'Cr' ? 100 : 10)); };
  test('both books, every scope: the note in the sentence exactly where the printed houses do not add to the printed total', () => {
    const seen = { note: 0, none: 0 };
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const vm = cioStage3PageVM(stage3At(store, scope), 'points', cioStateOf(store.get()));
        for (const p of vm.points) {
          const m = /houses each manage more than .*?, (Rs [\d,.]+ (?:Cr|lakh)) beyond it for the houses together\?/.exec(p.text);
          if (!m) { assert.doesNotMatch(p.text, /house amounts are rounded/, `${id} ${scope}: ${p.text}`); continue; }
          const parts = [...p.text.matchAll(/of the mutual fund money, (Rs [\d,.]+ (?:Cr|lakh)) beyond the limit\./g)].map((x) => printed(x[1]!));
          assert.ok(parts.length > 1, p.text);
          const adds = parts.reduce((t, x) => t + x, 0) === printed(m[1]!);
          assert.equal(NOTE.test(p.text), !adds, `${id} ${scope}: ${p.text}`);
          seen[adds ? 'none' : 'note']++;
        }
      }
    }
    assert.ok(seen.note >= 2, `family-a family and client 1 carry the note: ${JSON.stringify(seen)}`);
    // the table and the sentence agree on whether the note is printed
    const vm = cioStage3PageVM(stage3At(STORES['family-a'], 'family'), 'points', cioStateOf(STORES['family-a'].get()));
    assert.ok(vm.tables.find((t) => t.id === 'points.list')!.title.endsWith(`; ${ROUNDING_NOTE}`));
    assert.match(vm.points.find((p) => /houses each manage/.test(p.text))!.text, /Rs 3\.09 Cr beyond it for the houses together\? .*Rs 1\.71 Cr beyond the limit\. .*Rs 1\.39 Cr beyond the limit\. The house amounts are rounded; the total of Rs 3\.09 Cr is exact\.$/);
  });
});

const { cioStage2AuditLine } = await import('../../app/src/exports/xlsx/sheets/cio-stage2.ts');
const { cioStage3AuditLine } = await import('../../app/src/exports/xlsx/sheets/cio-stage3.ts');
describe('(d) stage 2: a fault in the pages reaches the Audit Log detail, as the stage 3 pages\' does', () => {
  test('a planted fault: on screen under the note; the line says the pages were not written, its detail carries the scope and the fault', async () => {
    const store = STORES['family-a'];
    store.dispatch({ type: 'scope-picked', key: 'family' });
    // the tax choices are read only inside the pages' inputs: a fault planted there
    const planted = new Proxy({}, { get() { throw new Error('a planted fault'); } });
    const r = cioStage2OfState({ ...store.get(), tax: planted as never });
    assert.ok(r && 'why' in r && r.fault, JSON.stringify(r));
    const line = cioStage2AuditLine(r, cioStateOf(store.get()), 'Family');
    assert.ok(line, 'a line is written');
    assert.equal(line.summary, `CIO supporting pages not written: ${r.why}`);
    assert.equal(line.detail, 'scope=Family; fault=a planted fault');
    // the stage 3 pages' line, the model it follows
    assert.equal(cioStage3AuditLine({ why: 'x', fault: 'y' }, cioStateOf(store.get()), 'Family')?.detail, 'scope=Family; fault=y');
    // no fault, no line (a review with no supporting pages)
    assert.equal(cioStage2AuditLine({ why: 'The supporting CIO pages were not computed for this review.' }, cioStateOf(store.get()), 'Family'), null);
    assert.equal(cioStage2AuditLine(null, cioStateOf(store.get()), 'Family'), null);
    // on screen, under the note, as the stage 3 pages show it
    const For = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-reading.tsx')))['CioReadingFor'] as never;
    const shown = render(h(For, { store, state: { ...store.get(), tax: planted as never }, page: 'quality' }));
    assert.equal(shown.byId.get('cio-quality-none'), r.why);
    assert.equal(shown.byId.get('cio-quality-fault'), 'What failed: a planted fault');
  });
  test('the drawn pages\' line is unchanged', () => {
    const b = stage2At(STORES['family-a'], 'family');
    assert.match(cioStage2AuditLine(b, cioStateOf(STORES['family-a'].get()), 'Family')!.summary, /^CIO supporting pages written: Fund quality and risk \d+ items/);
  });
});

describe('(f) F7: the tracking table names the sign of each gap column in its header', () => {
  test('sweep-1 family: the headers say which sign is behind; the figures are the same as before (behind its index is below zero, behind its fee above)', () => {
    const vm = cioStage2PageVM(stage2At(STORES['sweep-1'], 'family'), 'quality', cioStateOf(STORES['sweep-1'].get()));
    const t = vm.fullTables.find((x) => x.id === 'quality.tracking');
    assert.ok(t, 'sweep-1 has index funds');
    const head = (k: string): string => t.columns.find((c) => c.key === k)!.header;
    for (const k of ['td1y', 'td3y']) assert.match(head(k), /, negative when behind$/, k);
    for (const k of ['own1y', 'own3y', 'peer1y', 'peer3y']) assert.match(head(k), /, positive when behind$/, k);
    // the signs the headers name are the figures' own: a fund behind its index and behind by more than its fee
    let both = 0;
    for (const r of t.rows) {
      const td = r.cells.td1y; const own = r.cells.own1y; const ter = r.cells.ter;
      if (!td || !own || !ter || !('n' in td) || !('n' in own) || !('n' in ter)) continue;
      assert.ok(Math.abs(own.n - (-td.n - ter.n)) < 1e-6, `${JSON.stringify(r.cells.fund)}: ${td.n} ${ter.n} ${own.n}`);
      if (td.n < 0 && own.n > 0) both++;
    }
    assert.ok(both > 0, 'a fund behind both its index and its fee');
    // the screen's headers carry the words with the unit
    const s = vm.tables.find((x) => x.id === 'quality.tracking')!;
    assert.ok(s.head.includes('Return against its index, one year, negative when behind (basis points)'), s.head.join(' | '));
  });
});

const { valueCell, txt: sheetTxt } = await import('../../app/src/exports/xlsx/sheets/cio-stage2.ts');
describe('(f) F8: the workbook drops only the text that names a rank or score, and takes a share\'s unit from the model', () => {
  test('a rank or score word: only its sentence (or part between semicolons) goes, figures and all; the rest stays', () => {
    assert.deepEqual(sheetTxt('The fund is large. Its rank is 3 of 40. It tracks its index.'), { kind: 'str', v: 'The fund is large. It tracks its index.' });
    assert.deepEqual(sheetTxt('one year read; ranked 2 of 9 by the pack; three years not read'), { kind: 'str', v: 'one year read; three years not read' });
    assert.equal(sheetTxt('Score 7.5'), null);
    assert.deepEqual(sheetTxt('Held for five years.'), { kind: 'str', v: 'Held for five years.' });
    assert.equal(sheetTxt(''), null);
  });
  test('a share column: a fraction is marked in the model and written as a percent number, whatever its printed text', () => {
    const col = { key: 'share', header: 'Share of portfolio', unit: '%', base: 'the portfolio' } as const;
    // a share of 0.04% printed "0.0%": its text cannot tell a fraction from a percent number; the model can
    assert.equal((valueCell({ n: 0.0004, text: '0.0%', of: 'fraction' }, col) as { v: number }).v, 0.04);
    assert.equal((valueCell({ n: 0.04, text: '0.0%' }, col) as { v: number }).v, 0.04);
    assert.ok(Math.abs((valueCell({ n: 0.2501, text: '25.01%', of: 'fraction' }, col) as { v: number }).v - 25.01) < 1e-9);
    assert.equal((valueCell({ n: 25.01, text: '25.01%' }, col) as { v: number }).v, 25.01);
  });
  test('both books, every scope, every share cell of the eight pages: the number written rounds to the share printed', (t) => {
    // the rule before W-240 guessed the unit from the text: it is kept here only to count the cells it wrote otherwise
    const guessed = (c: { n: number; text: string }): number => { const shown = Number.parseFloat(c.text.replace(/,/g, '')); return Number.isFinite(shown) && Math.abs(c.n * 100 - shown) < Math.abs(c.n - shown) ? c.n * 100 : c.n; };
    let cells = 0; const otherwise: string[] = [];
    for (const store of Object.values(STORES)) {
      for (const scope of scopesOf(store)) {
        const tables = [...STAGE2_IDS.flatMap((p) => cioStage2PageVM(stage2At(store, scope), p).fullTables), ...(['lookthrough', 'liquidity', 'points', 'methodology'] as const).flatMap((p) => cioStage3PageVM(stage3At(store, scope), p).fullTables)];
        for (const tb of tables) for (const col of tb.columns.filter((c) => c.unit === '%')) for (const r of tb.rows) {
          const c = r.cells[col.key];
          if (!c || !('n' in c)) continue;
          cells++;
          const v = (valueCell(c, col) as { v: number }).v;
          const m = /^(-?[\d,]+)(?:\.(\d+))?%$/.exec(c.text);
          assert.ok(m, `${tb.id} ${col.key}: ${c.text}`);
          const dp = m[2]?.length ?? 0;
          assert.equal((Math.round(Math.abs(v) * 10 ** dp + 1e-6) / 10 ** dp) * Math.sign(v || 1), Number(c.text.replace(/[,%]/g, '')) || 0, `${scope} ${tb.id} ${col.key}: ${JSON.stringify(c)} written ${v}`);
          if (Math.abs(guessed(c) - v) > 1e-9) otherwise.push(`${tb.id} ${c.text}`);
        }
      }
    }
    assert.ok(cells > 100, `${cells} share cells read`);
    t.diagnostic(`${cells} share cells; the old guess wrote ${otherwise.length} of them otherwise`);
    // the guess differed only where the printed share is zero at its decimals (a share under 0.05%)
    assert.ok(otherwise.length > 0 && otherwise.every((x) => / 0\.0%$/.test(x)), otherwise.join(' | '));
  });
});

const { deckInputsOf } = await import('../../app/src/ui/store.ts');
const { deckPlanOf, R_CIO_LATER, R_S2_LATER, R_S3_LATER } = await import('../../app/src/views/deck-picker-vm.ts');
const { C46_IDS } = await import('../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { C50_IDS } = await import('../../app/src/exports/pptx/components/C-50-cio-stage3.ts');
describe('(f) F9: before the CIO pages are computed, the deck picker names the sections that compute each', () => {
  test('a review just loaded, nothing opened: C-44 and C-45 name sections 3 and 4; C-46 to C-49 sections 4, 5 and 9; C-50 to C-53 sections 3, 4, 5 and 9', () => {
    const store = storeOf('family-a');
    const reasons = new Map(deckPlanOf(deckInputsOf(store.get(), 'peek')!).manifest.sections.flatMap((s) => s.slides).map((x) => [x.id, (x as { reason?: string }).reason ?? null]));
    for (const id of ['C-44', 'C-45']) assert.equal(reasons.get(id), R_CIO_LATER, id);
    for (const id of Object.values(C46_IDS)) assert.equal(reasons.get(id), R_S2_LATER, id);
    for (const id of Object.values(C50_IDS)) assert.equal(reasons.get(id), R_S3_LATER, id);
    assert.match(R_S2_LATER, /section 4, 5 or 9,/);
    assert.match(R_S3_LATER, /section 3, 4, 5 or 9,/);
    // the sections the screens draw them in (app/src/ui/sections): quality and PMS and AIF in 5, debt in 4, cost in 9;
    // discussion points in 3, look-through in 4, liquidity in 5, data and methodology in 9
    const where = (f: string, name: string): boolean => fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'sections', f), 'utf8').includes(name);
    assert.ok(where('s5-holdings.tsx', 'page="quality"') && where('s5-performance.tsx', 'page="alternates"') && where('s4-analytics.tsx', 'page="debt"') && where('s9-annexure.tsx', 'page="cost"'));
    assert.ok(where('s3-observations.tsx', 'page="points"') && where('s4-analytics.tsx', 'page="lookthrough"') && where('s5-holdings.tsx', 'page="liquidity"') && where('s9-annexure.tsx', 'page="methodology"'));
  });
});
