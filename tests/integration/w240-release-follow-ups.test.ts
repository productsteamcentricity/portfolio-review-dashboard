// covers: CR-0020 D257 CIO-B4 CIO-D6 insights stage 2 and stage 3 page texts, the release round
// W-240: the points the reviews of the eight further CIO pages left open, closed before a release, through the real store on
// the two parity books (synthetic) with the page's reference data served as the built page embeds it. Known answers:
//   (a) a stage 2 table's reason prints once after the slide's and the screen's "Not read" heading: no reason text starts
//       with "not read", so no slide C-46 to C-49 prints "Not read: [a] Not read: ...".
//   (b) the discussion point on several fund houses: where the printed house amounts do not add to the printed total, the
//       sentence carries the note its table carries, at the end of the last house's sentence, with no figure printed twice (family-a family: Rs 3.09 Cr together against 1.71 + 1.39 = 3.10; client
//       1: 1.65 against 1.28 + 0.38 = 1.66); where they add (an adviser scope of family-a: Rs 63.3 lakh = 40.7 + 22.6), no note.
//   (d) stage 2 pages that could not be drawn: the fault is under the note on screen and in the Audit Log line's detail
//       ("scope=Family; fault=..."), as the stage 3 pages carry it; no fault, no line.
//   (f) F7: the tracking table's headers name the sign of each gap: "..., negative when behind" on the return against the
//       index, "..., positive when behind" on the gaps beyond the fee; the figures keep their signs (own = - index gap - fee).
//   (f) F8: in the workbook a text with a rank or score word loses only the sentence that carries it; a share's unit comes
//       from the model (a fraction is marked), so every share cell written rounds to the share printed beside it (3,165
//       cells on the two books, 41 of them under 0.05%, where the printed text cannot tell the unit).
//   (f) F9: before the CIO pages are computed, the deck picker's reason for C-47 to C-49 names sections 4, 5 and 9, and for
//       C-50 to C-53 sections 3, 4, 5 and 9, the sections that draw them; C-44 and C-45 keep sections 3 and 4.
//   (c) a share printed beside a limit it is on the other side of shows the decimals that put it there, by the rule of the
//       stage 3 pages (format.ts sharePctBeside): every phrasing of the ten pages that prints a share with a limit (38 of
//       them), the fund houses named after the sentence on several houses, the evidence panel of pages 1 and 2, and the
//       debt page's issuer table; the cap-edge book's SBI at 20.01% of the mutual fund money prints "20.01%".
//   R1 (review V-212): the decimals stop at two and follow the verdict's own rule (the value at two decimals against the
//       limit): 25.004 beside 25 prints "25.0%", 25.006 "25.01%"; a grid around five limits, two phrasings rendered, the cap-edge
//       book's page 1 at six offsets and the debt issuer table's status: the printed share never contradicts the verdict.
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
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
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
          if (!page || scope !== 'family' || p === 'cost') continue; // CR-0055: C-47 prints no reasons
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
  const NOTE = / beyond the limit; the house amounts are rounded and the total is exact\.$/;
  const printed = (s: string): number => { const m = /^Rs ([\d,.]+) (Cr|lakh)$/.exec(s); assert.ok(m, s); return Math.round(Number(m[1]!.replace(/,/g, '')) * (m[2] === 'Cr' ? 100 : 10)); };
  test('both books, every scope: the note in the sentence exactly where the printed houses do not add to the printed total', () => {
    const seen = { note: 0, none: 0 };
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const vm = cioStage3PageVM(stage3At(store, scope), 'points', cioStateOf(store.get()));
        for (const p of vm.points) {
          const m = /houses each manage more than .*?, (Rs [\d,.]+ (?:Cr|lakh)) beyond it for the houses together\?/.exec(p.text);
          if (!m) { assert.doesNotMatch(p.text, /house amounts are rounded/, `${id} ${scope}: ${p.text}`); continue; }
          const parts = [...p.text.matchAll(/of the mutual fund money, (Rs [\d,.]+ (?:Cr|lakh)) beyond the limit[.;]/g)].map((x) => printed(x[1]!));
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
    assert.match(vm.points.find((p) => /houses each manage/.test(p.text))!.text, /Rs 3\.73 Cr beyond it for the houses together\? .*Rs 2\.03 Cr beyond the limit\. .*Rs 1\.71 Cr beyond the limit; the house amounts are rounded and the total is exact\.$/);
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
  test('a review just loaded, nothing opened: C-44 and C-45 name sections 3 and 4; C-47 to C-49 sections 4, 5 and 9; C-50 to C-53 sections 3, 4, 5 and 9', () => {
    const store = storeOf('family-a');
    const reasons = new Map(deckPlanOf(deckInputsOf(store.get(), 'peek')!).manifest.sections.flatMap((s) => s.slides).map((x) => [x.id, (x as { reason?: string }).reason ?? null]));
    for (const id of ['C-44', 'C-45']) assert.equal(reasons.get(id), R_CIO_LATER, id);
    for (const id of Object.values(C46_IDS).filter((x) => x !== 'C-46')) assert.equal(reasons.get(id), R_S2_LATER, id);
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

// ------------------------------------------------------------------------------------------------- (c) figures beside a limit
const { registeredTests, clausesOf } = await import('../../app/src/insights/language/clauses.ts');
const { POINT_PHRASINGS } = await import('../../app/src/insights/language/bank/stage3-points.ts');
const { parseTemplate, renderSentence } = await import('../../app/src/insights/language/template.ts');
const { cioRunOfState } = await import('../../app/src/ui/store.ts');
const { cioPage1VM } = await import('../../app/src/views/cio-pages-vm.ts');
const { debtEvidence } = await import('../../app/src/insights/pages-stage2-tables.ts');
const { withDetail, BALANCED } = await import('../helpers/insight-detail.ts');
const { book } = await import('../helpers/insight-facts.ts');
const ba = await import('../parity/cio-before-after.ts');
const { capEdgeBook } = await import('../fixtures/w238-cap-edge-book.ts');
const { bookBytes } = await import('../fixtures/make-books.ts');
const { loadSheetJS } = await import('../helpers/sheetjs.ts');
const LIMIT = /(^|\.)(limit|cap|stockLimit|issuerLimit|floor|floorPct|edgePct)$/;
/** Figures printed in a sentence with a limit that are not compared with it (the high-grade share of the debt). */
const NOT_AGAINST = new Set(['CIO-F1 f1.p.spread hg', 'CIO-F1 f1.p.grade hg']);
describe('(c) a figure printed beside a limit it is on the other side of shows the decimals that put it there', () => {
  test('every phrasing of the ten pages: a share in a sentence that prints a limit is printed beside that limit', () => {
    const all: Array<[string, string]> = [];
    for (const t of registeredTests()) { const s = clausesOf(t)! as unknown as Record<string, Array<{ id: string; sentences: string[] }> | undefined>; for (const role of ['claim', 'evidence', 'notes', 'implication', 'discussion']) for (const p of s[role] ?? []) for (const x of p.sentences) all.push([`${t} ${p.id}`, x]); }
    for (const p of POINT_PHRASINGS) all.push([`points ${p.id}`, p.sentence]);
    assert.ok(all.length > 500, `${all.length} sentences read`);
    const bad: string[] = []; let pairs = 0;
    for (const [id, src] of all) {
      type S = { t: string; kind?: string; path?: string; item?: string; parts?: S[] };
      const slots = (parseTemplate(src) as S[]).flatMap((n) => (n.t === 'seg' ? n.parts! : [n])).filter((n) => n.t === 'slot' && n.kind === 'sharepct');
      const limits = slots.filter((s) => LIMIT.test(s.path!)).map((s) => s.path!);
      if (limits.length === 0) continue;
      for (const s of slots.filter((x) => !LIMIT.test(x.path!))) {
        if (NOT_AGAINST.has(`${id} ${s.path}`)) continue;
        pairs++;
        if (!s.item || !limits.includes(s.item)) bad.push(`${id}: {sharepct:${s.path}${s.item ? `:${s.item}` : ''}} beside ${limits.join(', ')}`);
      }
    }
    assert.deepEqual(bad, [], `${pairs} figures beside a limit`);
    // the houses named one by one after the sentence on several houses above the cap: each beside the cap
    for (const p of clausesOf('CIO-B4')!.evidence ?? []) for (const s of p.sentences) for (const m of s.matchAll(/\{sharepct:(h\d\.pct)(?::(\w+))?\}/g)) assert.equal(m[2], 'cap', `${p.id} ${m[1]}`);
  });
  test('known answers: 25.01 beside a cap of 25 prints 25.01%; 24.96 beside it 24.96%; 28.4 stays 28.4%; on the cap, 25.0%', () => {
    const r = (src: string, v: object): string => renderSentence(src, v, { items: {}, names: ['X'] })!.text;
    const b4 = clausesOf('CIO-B4')!.claim.find((p) => p.id === 'b4.c.manages')!.sentences[0]!;
    assert.match(r(b4, { house: 'X', pct: 25.01, cr: 2.5, cap: 25 }), /^X manages 25\.01% of the mutual fund money, .* above the 25\.0% cap/);
    assert.match(r(b4, { house: 'X', pct: 28.4, cr: 2.5, cap: 25 }), /^X manages 28\.4% /);
    assert.match(r(b4, { house: 'X', pct: 25, cr: 2.5, cap: 25 }), /^X manages 25\.0% /);
    const inside = clausesOf('CIO-B4')!.claim.find((p) => p.id === 'b4.p.inside')!.sentences[0]!;
    assert.match(r(inside, { cap: 25, largest: 'X', largestPct: 24.96, mfBook: 10 }), /the largest, X, has 24\.96% of/);
    const f1 = clausesOf('CIO-F1')!.claim.find((p) => p.id === 'f1.c.is')!.sentences[0]!;
    assert.match(r(f1, { issuer: 'X', pct: 10.006, total: 1, debt: 10, limit: 10 }), /^X is 10\.01% of the debt/); // R1: two decimals at most
  });
  test('the cap-edge book (SBI 20.01% of the mutual fund money): page 1 and its evidence panel print 20.01%, never 20.0% for SBI', () => {
    const c = capEdgeBook();
    const store = ba.storeOf(c, bookBytes(loadSheetJS(), c.book));
    const run = cioRunOfState(store.get());
    assert.ok(run);
    const vm = cioPage1VM(run, cioStateOf(store.get()))!;
    const items = vm.sections.flatMap((s) => s.items).filter((i) => i.testIds.includes('CIO-B4'));
    assert.ok(items.length > 0, 'the fund-house item');
    const text = items.map((i) => i.text).join(' ');
    assert.match(text, /SBI (?:runs )?20\.01%/, text);
    assert.doesNotMatch(text, /SBI (?:runs )?20\.0%/, text);
    const fig = items.flatMap((i) => i.evidence.figures).find((f) => /with SBI$/.test(f.label) && /^Share/.test(f.label));
    assert.equal(fig?.value, '20.01%', JSON.stringify(items.flatMap((i) => i.evidence.figures)));
    assert.equal(items.flatMap((i) => i.evidence.figures).find((f) => /^Cap for one fund house/.test(f.label))?.value, '20.0%');
  });
  test('the debt page\'s issuer table: a share beside the single-issuer limit prints on its own side of it', () => {
    // a Balanced profile: 15% for one issuer; one issuer at 15.006% of Rs 20 Cr of debt (above at two decimals), one at 14.97% (within)
    const base = withDetail(book([{ key: 'Debt Fund', cr: 20, cls: 'Debt', cat: 'Corporate Bond' }, { key: 'Eq', cr: 80 }]), { debt: { exposureCr: 20, coverage: 1 }, profile: BALANCED });
    const L = (label: string, pct: number) => ({ key: label, label, pct, cr: (20 * pct) / 100 });
    const debt = base.detail!.debt as { kind: 'value'; v: Record<string, unknown> };
    const f = { ...base, detail: { ...base.detail!, debt: { ...debt, v: { ...debt.v, issuers: [L('Alpha Finance Ltd.', 15.006), L('Beta Housing Ltd.', 14.97), L('Gamma Bank Ltd.', 9.2)] } } as never } };
    const t = debtEvidence(f as never).tables.find((x) => x.id === 'debt.issuers')!;
    const row = (n: string) => t.rows.find((r) => JSON.stringify(r.cells.issuer) === JSON.stringify({ t: n }))!.cells;
    assert.deepEqual([row('Alpha Finance Ltd.').share, row('Alpha Finance Ltd.').limit, row('Alpha Finance Ltd.').status], [{ n: 15.006, text: '15.01%' }, { n: 15, text: '15.0%' }, { t: 'above' }]);
    assert.deepEqual(row('Beta Housing Ltd.').share, { n: 14.97, text: '14.97%' });
    assert.deepEqual(row('Gamma Bank Ltd.').share, { n: 9.2, text: '9.2%' });
  });
});

const { cioPage2VM } = await import('../../app/src/views/cio-pages-vm.ts');
describe('D-029 on the ten CIO pages: an en or em dash only stands alone in a cell, for a value not read', () => {
  test('both books, every scope: every text of the ten pages\' view-models (sentences, headings, notes, labels, cells, evidence panels) with an en or em dash is that dash alone', () => {
    const bad: string[] = []; let lone = 0; let texts = 0;
    const walk = (x: unknown, where: string, seen: Set<object>): void => {
      if (typeof x === 'string') { texts++; if (/[–—]/.test(x)) { if (x === '—') lone++; else bad.push(`${where}: ${x}`); } return; }
      if (!x || typeof x !== 'object' || seen.has(x)) return;
      seen.add(x);
      for (const k of Object.keys(x)) walk((x as Record<string, unknown>)[k], where, seen);
      // the evidence panel of an item is made when it is opened (a getter): read it too
      if ('evidence' in x && !Object.keys(x).includes('evidence')) walk((x as { evidence: unknown }).evidence, where, seen);
    };
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const st = cioStateOf(store.get());
        const b2 = stage2At(store, scope); const b3 = stage3At(store, scope);
        const run = cioRunOfState(store.get());
        assert.ok(run, `${id} ${scope}: pages 1 and 2`);
        const seen = new Set<object>();
        walk(cioPage1VM(run, st), `${id} ${scope} page 1`, seen);
        walk(cioPage2VM(run), `${id} ${scope} page 2`, seen);
        for (const p of STAGE2_IDS) walk(cioStage2PageVM(b2, p, st), `${id} ${scope} ${p}`, seen);
        for (const p of ['lookthrough', 'liquidity', 'points', 'methodology'] as const) walk(cioStage3PageVM(b3, p, st), `${id} ${scope} ${p}`, seen);
      }
    }
    assert.deepEqual(bad, [], `${texts} texts read`);
    assert.ok(lone > 0, 'a value not read prints its dash alone');
  });
});

// ------------------------------------------------------------------------------------------------- R1 (review V-212)
const { sharePctBeside } = await import('../../app/src/insights/language/format.ts');
const { aboveIpsMax } = await import('../../app/src/insights/exposure.ts');
const OFFSETS = [-0.004, 0, 0.004, 0.005, 0.006, 0.014, -0.006, -0.05, 0.05];
const LIMITS = [10, 15, 20, 25, 35];
/** The printed share against the printed limit: above, below or equal as printed. */
const sideOf = (shown: string, limit: number): number => { const a = Number(shown.replace(/[,%]/g, '')); const b = Number(sharePct(limit).replace(/[,%]/g, '')); return Math.sign(a - b); };
const { sharePct } = await import('../../app/src/insights/language/format.ts');
describe('R1: a share printed beside a limit never contradicts the verdict on it (four decimals, as the IPS table judges: KI-550)', () => {
  test('every limit, a grid around it: judged above prints above the printed limit; judged inside never prints above it', () => {
    for (const l of LIMITS) for (const d of OFFSETS) {
      const v = l + d; const shown = sharePctBeside(v, l);
      if (aboveIpsMax(v, l)) assert.equal(sideOf(shown, l), 1, `${v} beside ${l}: ${shown}`);
      else assert.ok(sideOf(shown, l) <= 0, `${v} beside ${l}: ${shown}`);
      assert.match(shown, v > l && Number(v.toFixed(2)) === l ? /^[\d,]+\.\d{4}%$/ : /^[\d,]+\.\d{1,2}%$/, `at most two decimals, four just above the limit (KI-550): ${shown}`);
    }
    assert.equal(sharePctBeside(25.004, 25), '25.0040%');   // KI-550 (CR-0033): above at four decimals, so printed above
    assert.equal(sharePctBeside(25.005, 25), '25.0050%');
    assert.equal(sharePctBeside(25.006, 25), '25.01%');
    assert.equal(sharePctBeside(25.014, 25), '25.01%');
    assert.equal(sharePctBeside(24.996, 25), '25.0%');
    assert.equal(sharePctBeside(24.96, 25), '24.96%');
  });
  test('the 38 phrasings print through that rule: rendered at each offset, the sentence\'s share agrees with the verdict', () => {
    const b4 = clausesOf('CIO-B4')!;
    const inside = b4.claim.find((p) => p.id === 'b4.p.inside')!.sentences[0]!;
    const manages = b4.claim.find((p) => p.id === 'b4.c.manages')!.sentences[0]!;
    const r = (src: string, v: object): string => renderSentence(src, v, { items: {}, names: ['X'] })!.text;
    for (const d of OFFSETS) {
      const v = 25 + d;
      const t = r(aboveIpsMax(v, 25) ? manages : inside, aboveIpsMax(v, 25) ? { house: 'X', pct: v, cr: 2.5, cap: 25 } : { cap: 25, largest: 'X', largestPct: v, mfBook: 10 });
      const m = /(?:manages|has) ([\d.]+%)/.exec(t)!;
      assert.equal(m[1], sharePctBeside(v, 25), t);
      if (!aboveIpsMax(v, 25)) assert.ok(sideOf(m[1]!, 25) <= 0, t);
    }
  });
  test('the cap-edge book with SBI at 20 + d: page 1\'s sentence and panel agree with the verdict at every offset', () => {
    // the other four, ICICI Prudential at 15.95 - d, come to Rs 80 Cr - d, so the mutual fund money is Rs 100 Cr and SBI 20 + d of it
    for (const d of [-0.004, 0, 0.004, 0.005, 0.006, 0.014]) {
      const c = capEdgeBook();
      c.book = c.book.map((x) => (x.amc === 'SBI' ? { ...x, mv: Math.round((20 + d) * 1e7) } : x.amc === 'ICICI Prudential' ? { ...x, mv: Math.round((15.95 - d) * 1e7) } : x));
      const store = ba.storeOf(c, bookBytes(loadSheetJS(), c.book));
      const vm = cioPage1VM(cioRunOfState(store.get())!, cioStateOf(store.get()))!;
      const items = vm.sections.flatMap((s) => s.items).filter((i) => i.testIds.includes('CIO-B4'));
      const above = aboveIpsMax(20 + d, 20);
      const texts = [...items.map((i) => i.text), ...items.flatMap((i) => i.evidence.figures.filter((f) => /SBI/.test(f.label) && /^Share/.test(f.label)).map((f) => `SBI runs ${f.value}`))];
      const sbi = texts.flatMap((t) => [...t.matchAll(/SBI (?:runs |manages )?([\d.]+%)/g)].map((m) => m[1]!));
      if (above) { assert.ok(sbi.length > 0, `${d}: SBI named above the cap`); for (const s of sbi) assert.equal(sideOf(s, 20), 1, `${d}: ${s}`); }
      else for (const s of sbi) assert.ok(sideOf(s, 20) <= 0, `${d}: ${s} | ${texts.join(' | ')}`);
    }
  });
  test('the debt issuer table: the share printed and the status beside it agree at every offset around 15%', () => {
    const base = withDetail(book([{ key: 'Debt Fund', cr: 20, cls: 'Debt', cat: 'Corporate Bond' }, { key: 'Eq', cr: 80 }]), { debt: { exposureCr: 20, coverage: 1 }, profile: BALANCED });
    const debt = base.detail!.debt as { kind: 'value'; v: Record<string, unknown> };
    for (const d of OFFSETS) {
      const pct = 15 + d;
      const f = { ...base, detail: { ...base.detail!, debt: { ...debt, v: { ...debt.v, issuers: [{ key: 'A', label: 'Alpha Finance Ltd.', pct, cr: (20 * pct) / 100 }, { key: 'G', label: 'Gamma Bank Ltd.', pct: 9.2, cr: 1.84 }] } } as never } };
      const c = debtEvidence(f as never).tables.find((x) => x.id === 'debt.issuers')!.rows.find((x) => JSON.stringify(x.cells.issuer) === JSON.stringify({ t: 'Alpha Finance Ltd.' }))!.cells;
      const status = (c.status as { t: string }).t; const shown = (c.share as { text: string }).text;
      assert.equal(status, aboveIpsMax(pct, 15) ? 'above' : 'within', `${pct}`);
      assert.equal(sideOf(shown, 15) === 1, status === 'above', `${pct}: ${shown} ${status}`);
    }
  });
});
