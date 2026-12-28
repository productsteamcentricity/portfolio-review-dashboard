// covers: CR-0020 D257 D239 KI-001 CIO-D3 CIO-F2 CIO-G1 CIO-H3 CIO-I2 insights stage 2 page texts
// W-211: the four supporting CIO pages through the real store on the two parity books (synthetic), at family scope and at
// one client's scope, with the page's reference data served as the built page embeds it (as w205-cio-refs-store.test.ts
// does). Known answers:
//   - the store's pages are the engine's: the same texts as stage2Pages on the stage-2 helper's facts for the same review;
//   - the totals on screen are the sections' own figures: the cost table's value and rupees are the cost section's
//     (engine/cost.ts portfolioCost on the scope's holdings), its basis points the IPS Portfolio Cost row; the equity fund
//     values add to the holdings'; the PMS and AIF total is the holdings'; the rating chart's shares are the debt
//     look-through's seven groups (the table itself is the section's, linked);
//   - an edit, an untick and "Show evidence" go through the store's own actions, keyed per page and scope; a scope switch
//     gives that scope's pages; a new base file clears them (nothing carries from one family to the next);
//   - the block renders (Node) with its parts, at most seven columns, "More columns", the numbered reasons and the chart;
//     and sits at the top of its section (sections 4, 5 and 9);
//   - no id-like text, rank or score anywhere.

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
// the page's embedded blocks, before the store first reads them (it memoises them)
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };

const { h } = await import('preact');
const { readBlock } = await import('../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n), `${n} served`);
const { performanceSourcesFrom } = await import('../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH, 'the index returns table served');
const { cioStage2OfState, cioStateOf, createStore, pageCioRefs } = await import('../../app/src/ui/store.ts');
const { cioStage2PageVM, s2IdLint, s2Texts, STAGE2_IDS, S2_VISIBLE_COLUMNS } = await import('../../app/src/views/cio-stage2-vm.ts');
const { cioEditOf } = await import('../../app/src/views/cio-pages-vm.ts');
const { portfolioCost } = await import('../../app/src/engine/cost.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { bookById } = await import('../parity/both-books.ts');
const { stage2FactsOf } = await import('../helpers/stage2-books.ts');
const { runAllInsights, runStage2Insights } = await import('../../app/src/insights/run-all.ts');
const { printedFindings, stage2Pages } = await import('../../app/src/insights/pages-stage2.ts');
const { page1TextOf, page2PageOf } = await import('../../app/src/insights/language/pages-text.ts');
const { newPage } = await import('../../app/src/insights/language/compose.ts');
const { loadTsx, render } = await import('../helpers/render-tsx.ts');
assert.ok(pageCioRefs().erTable, 'the Expense Ratio file is served');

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
function bundle(store: Store): Bundle {
  const r = cioStage2OfState(store.get());
  assert.ok(r && !('why' in r), `no stage-2 pages: ${JSON.stringify(r)}`);
  return r as Bundle;
}
const n = (c: unknown): number => { assert.ok(c && typeof c === 'object' && 'n' in c); return (c as { n: number }).n; };
const NO_RANK = /\brank|\bscore/i;
const CioReading = async () => (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-reading.tsx')))['CioReading'] as never;

for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`${id}: the four pages through the store`, () => {
    const store = storeOf(id);
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    for (const scope of ['family', client.basis.key]) {
      test(`${scope === 'family' ? 'family' : 'client'} scope: the engine's texts, the sections' totals, no id-like text`, () => {
        store.dispatch({ type: 'scope-picked', key: scope });
        const b = bundle(store);
        assert.equal(b.scopeKey, scope);
        // the engine's own path on the helper's facts for the same review (stage2-pages-books.test.ts)
        const x = stage2FactsOf(store);
        const run = runAllInsights(x.withS2);
        const st = newPage();
        const p1 = page1TextOf(run, st, x.withS2); const p2 = page2PageOf(run, st);
        const pages = stage2Pages({ run, stage2: runStage2Insights(x.withS2), facts: x.withS2, onPage1: printedFindings([p1, p2], run) }, st);
        const s = store.get();
        const held = s.review!.holdings.filter((h) => b.facts.holdings.some((f) => f.id === h.id));
        for (const pid of STAGE2_IDS) {
          const vm = cioStage2PageVM(b, pid, cioStateOf(s));
          assert.deepEqual(vm.sections.map((q) => q.items.map((i) => i.text)), pages.find((p) => p.id === pid)!.text.sections.map((q) => q.items.map((i) => i.text)), `${pid}: the engine's texts`);
          assert.deepEqual(s2IdLint(vm), [], pid);
          for (const t of s2Texts(vm)) assert.doesNotMatch(t, NO_RANK, `${pid}: ${t}`);
          for (const t of vm.tables) assert.ok(t.visible <= S2_VISIBLE_COLUMNS);
        }
        // cost: the section's own figures (the cost section prices the same holdings; the IPS row is the basis points)
        const cost = cioStage2PageVM(b, 'cost');
        const ct = cost.fullTables.find((t) => t.id === 'cost.lines')!;
        const tot = ct.rows.find((r) => r.kind === 'total')!;
        const sec = portfolioCost(held, { ...s.cost, distributor: null }, pageCioRefs().erTable);
        assert.ok(Math.abs(n(tot.cells.value) - sec.fullCovCmv) < 1e-9, 'cost table value = the value the cost section has a ratio for (CR-0036)');
        assert.ok(Math.abs(n(tot.cells.ratio) - sec.fullWtdSum * 1e4) < 1e-9, 'cost table basis points = the cost section\'s');
        const ips = b.facts.detail!.ips!;
        assert.ok(ips.kind === 'value' && Math.abs(n(tot.cells.ratio) - ips.v.cost!.bp) < 1e-9, 'and the IPS Portfolio Cost row');
        const scr = cost.tables.find((t) => t.id === 'cost.lines')!;
        const totRow = scr.rows.find((r) => r.kind === 'total')!;
        assert.equal(totRow.cells[scr.keys.indexOf('value')]!.text, (tot.cells.value as { text: string }).text.replace(/^Rs (.*) Cr$/, '$1'), 'the screen prints the total');
        assert.ok(scr.link && scr.link.href === '#group-cost', 'the expense ratio column is the section\'s: linked');
        // fund quality: the equity funds' values are the holdings'
        const q = cioStage2PageVM(b, 'quality').fullTables.find((t) => t.id === 'quality.funds');
        if (q) {
          const qt = q.rows.find((r) => r.kind === 'total')!;
          const sum = q.rows.filter((r) => r.kind !== 'total').reduce((t, r) => t + n(r.cells.value), 0);
          assert.ok(Math.abs(n(qt.cells.value) - sum) < 1e-9);
        }
        // PMS and AIF: the holdings'
        const at = cioStage2PageVM(b, 'alternates').fullTables.find((t) => t.id === 'alternates.lines');
        const pa = b.facts.holdings.filter((h) => h.product.kind === 'value' && (h.product.v === 'PMS' || h.product.v === 'AIF')).reduce((t, h) => t + (h.valueCr.kind === 'value' ? h.valueCr.v : 0), 0);
        if (at) assert.ok(Math.abs(n(at.rows.find((r) => r.kind === 'total')!.cells.value) - pa) < 1e-9, 'PMS and AIF total = the holdings');
        else assert.equal(pa, 0);
        // debt: the rating chart is the debt look-through's seven groups; the table is the section's (linked, not drawn twice)
        const debt = cioStage2PageVM(b, 'debt');
        const ch = debt.charts.find((c) => c.id === 'debt.ratings');
        const groups = x.scope.debt.ratingGroups.lines.filter((l) => l.kind === 'component' && l.pct.kind === 'value' && (l.pct as { v: number }).v > 0);
        if (ch) assert.deepEqual(ch.bars.map((bar) => [bar.label, bar.value]), groups.map((l) => [l.label, (l.pct as { v: number }).v]));
        assert.ok(!debt.tables.some((t) => t.id === 'debt.ratings') && (debt.fullTables.some((t) => t.id === 'debt.ratings') ? debt.links.some((l) => l.href === '#lt-debt-groups') : true));
      });
    }
    test('edits, ticks and evidence through the store; a scope switch; a new family clears them', () => {
      store.dispatch({ type: 'scope-picked', key: 'family' });
      const vm = cioStage2PageVM(bundle(store), 'quality', cioStateOf(store.get()));
      const it = vm.sections.flatMap((q) => q.items)[0]!;
      store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm.scopeKey, 'The analyst words this reading herself.') });
      store.dispatch({ type: 'cio-tick', key: it.key, on: false });
      store.dispatch({ type: 'cio-evidence', key: it.key, open: true });
      const vm2 = cioStage2PageVM(bundle(store), 'quality', cioStateOf(store.get()));
      const it2 = vm2.sections.flatMap((q) => q.items).find((i) => i.key === it.key)!;
      assert.equal(it2.text, 'The analyst words this reading herself.');
      assert.equal(it2.inDeck, false);
      assert.equal(cioStateOf(store.get()).evidence?.[it.key], true);
      assert.ok(it2.evidence.basis.startsWith('Basis: '));
      // another scope: its own pages and keys
      store.dispatch({ type: 'scope-picked', key: client.basis.key });
      const vm3 = cioStage2PageVM(bundle(store), 'quality', cioStateOf(store.get()));
      assert.equal(vm3.scopeKey, client.basis.key);
      assert.ok(!vm3.sections.flatMap((q) => q.items).some((i) => i.text === 'The analyst words this reading herself.'));
      // a new base file: nothing carries
      const b2 = bookById(id === 'family-a' ? 'sweep-1' : 'family-a' as never);
      store.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: b2.base });
      store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
      assert.deepEqual(cioStateOf(store.get()).edits, {});
      assert.deepEqual(cioStateOf(store.get()).ticks, {});
    });
  });
}

describe('W-226: the store passes the peer tables to the engine (V-201: "that wiring must pass the peer tables")', () => {
  test('sweep-1, family and client scope: SBI Nifty Smallcap 250 Index reads with its peers, under For information, with their figures', () => {
    const store = storeOf('sweep-1');
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    for (const scope of ['family', client.basis.key]) {
      store.dispatch({ type: 'scope-picked', key: scope });
      const b = bundle(store);
      const peers = b.facts.stage2?.indexReturns;
      assert.ok(peers && peers.kind === 'value' && (peers.v.peers?.length ?? 0) > 0, `${scope}: the peer lines reach the facts`);
      const vm = cioStage2PageVM(b, 'quality');
      const where = vm.sections.filter((s) => s.items.some((i) => i.text.includes('SBI Nifty Smallcap 250 Index'))).map((s) => s.heading);
      assert.deepEqual(where, ['For information'], scope);
      const it = vm.sections.flatMap((s) => s.items).find((i) => i.text.includes('SBI Nifty Smallcap 250 Index'))!;
      assert.match(it.text, /as the other funds on that index do: 52 basis points beyond its fee against their median of 59 basis points/);
      const t = vm.tables.find((x) => x.id === 'quality.tracking')!;
      const row = t.rows.find((r) => r.cells[0]!.text === 'SBI Nifty Smallcap 250 Index')!;
      assert.equal(row.cells[t.keys.indexOf('peers')]!.text, 'with them on both periods (9 read over one year, 5 over three)');
      // the debt page's lines that are no issuer are a table of their own on screen (and so on the slide and in the sheet)
      const debt = cioStage2PageVM(b, 'debt');
      const ni = debt.tables.find((x) => x.id === 'debt.nonIssuers');
      assert.ok(ni && ni.rows.some((r) => r.cells[0]!.text === 'Tri-Party Repo (TREPS)'), `${scope}: the non-issuer table`);
      assert.ok(!debt.tables.find((x) => x.id === 'debt.issuers')!.rows.some((r) => /TREPS|Call Money|Clearing Corporation/.test(r.cells[0]!.text)));
    }
  });
});

describe('the block on screen', () => {
  test('sweep-1: parts, texts, ticks, at most seven columns and "More columns", the numbered reasons, the chart; no rank', async () => {
    const store = storeOf('sweep-1');
    const b = bundle(store);
    const Comp = await CioReading();
    for (const pid of STAGE2_IDS) {
      const vm = cioStage2PageVM(b, pid, cioStateOf(store.get()));
      const fns = { onSave: () => undefined, onRevert: () => undefined, onTick: () => undefined, onEvidence: () => undefined };
      const r = render(h(Comp, { vm, scopeLabel: 'Family', fns }));
      const g = r.byId.get(`group-cio-${pid}`)!;
      assert.ok(g.startsWith(`CIO reading: ${vm.title}`), g.slice(0, 80));
      // CR-0052: no tick on the page no deck prints
      for (const s of vm.sections) s.items.forEach((_it, i) => assert.equal(r.byId.has(`cio-tick-${pid}-${s.kind}-${i + 1}`), pid !== 'quality'));
      for (const s of vm.sections) s.items.forEach((it, i) => assert.ok(r.byId.get(`cio-text-${pid}-${s.kind}-${i + 1}`)!.startsWith(it.text)));
      for (const t of vm.tables) {
        const tid = `cio-${pid}-${t.id.replace(/\./g, '-')}`;
        assert.ok(r.byId.has(tid), tid);
        if (t.head.length > S2_VISIBLE_COLUMNS) assert.ok(r.byId.has(`${tid}-more`) && g.includes('More columns'));
        for (const note of t.notes) assert.ok(g.includes(note.text));
      }
      for (const c of vm.charts) assert.ok(r.byId.has(`cio-${pid}-chart-${c.id.replace(/\./g, '-')}`) && g.includes(c.source));
      assert.doesNotMatch(g, NO_RANK);
    }
  });
  test('each block sits at the top of its section (sections 4, 5 and 9; the sections keep state, so their sources are read)', () => {
    const src = (f: string): string => fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'sections', f), 'utf8');
    const before = (f: string, a: string, b: string): void => { const t = src(f); assert.ok(t.indexOf(a) >= 0 && t.indexOf(a) < t.indexOf(b), `${f}: ${a} before ${b}`); };
    before('s9-annexure.tsx', 'page="cost"', '<CostBlock vm={vm}');
    before('s5-holdings.tsx', 'page="quality"', '<S5MfAnalysis');
    before('s4-analytics.tsx', 'page="debt"', '<DebtLookthrough vm={debt}');
    before('s5-performance.tsx', 'page="alternates"', '<PerformanceBucket b={b} />');
    assert.match(src('s5-performance.tsx'), /b\.key === firstAlt \? <CioReadingFor/);
  });
});
