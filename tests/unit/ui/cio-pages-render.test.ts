// covers: CR-0020 D239 D-026 KI-001
// CR-0020 (W-202): the CIO pages on screen (Node render of sections 3 and 4, synthetic sweep-1 book through the store).
// Known answers:
//   - section 3 opens with "Portfolio Observations": its parts in the engine's order, each item's text exactly the
//     view-model's, the deck ticks at their defaults; the earlier cards below in the collapsed block "Earlier observation
//     cards" with their own deck tick, off;
//   - "Show evidence" draws its tables only while open (cio-evidence in the store): the basis line "Basis: <the test's plain name>: <how it is worked out>" (W-205 round 5: no test id printed);
//   - an edit is shown with "Edited by the analyst"; a stale one carries "figures changed since this edit" and the button
//     back to the engine's text;
//   - page 2 (the component section 4 draws after the overlap view): the opening, the fund table with the owner's reading labels, the heat
//     map (the overlap matrix component, its own ids) (the one-line state is in tests/unit/views/cio-pages-vm.test.ts);
//   - no Screener rank on either page.
// Synthetic books only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { cioWordedRunOfState, cioShownStateOf, createStore, type AppState, type Store } from '../../../app/src/ui/store.ts';
import { CIO_STALE, cioEditOf, cioPage1VM, cioPage2VM, type CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { bookById } from '../../parity/both-books.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';

type Section = (p: { store: Store; state: AppState }) => unknown;
const S3 = async (): Promise<Section> => (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx')))['S3Observations'] as Section;
const P2 = async (): Promise<(p: Record<string, unknown>) => unknown> => (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-page2.tsx')))['CioPage2'] as never;
function ran(r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> {
  assert.ok(r && !('why' in r));
  return r as Extract<CioRun, { run: unknown }>;
}
function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  return store;
}

describe('CIO page 1 in section 3', () => {
  test('the parts, the texts, the ticks; the earlier cards collapsed below; evidence only while open; an edit and a stale one', async () => {
    const store = storeOf('sweep-1');
    const s = store.get();
    const vm = cioPage1VM(ran(cioWordedRunOfState(s)), cioShownStateOf(s))!;
    const r = render(h(await S3() as never, { store, state: s }));
    assert.ok(r.byId.has('group-cio-page1'));
    assert.ok(r.text.indexOf('Portfolio Observations') < r.text.indexOf('Earlier observation cards'));
    for (const sec of vm.sections) {
      assert.ok(r.byId.get(`cio-part-${sec.kind}`)!.startsWith(sec.heading));
      sec.items.forEach((it, i) => assert.ok(r.byId.get(`cio-text-${sec.kind}-${i + 1}`)!.startsWith(it.text)));
    }
    assert.ok(r.elements.some((e) => e.startsWith('details.cio-earlier')));
    assert.equal(r.byId.has('cio-evidence-attention-1'), false, 'evidence not drawn while closed');
    assert.doesNotMatch(r.text, /\brank\b/i);
    const first = vm.sections.find((x) => x.kind === 'attention')!.items[0]!;
    store.dispatch({ type: 'cio-evidence', key: first.key, open: true });
    const r2 = render(h(await S3() as never, { store, state: store.get() }));
    assert.match(r2.byId.get('cio-basis-attention-1')!, /^Basis: [A-Z][a-z]/);
    assert.doesNotMatch(r2.byId.get('cio-basis-attention-1')!, /CIO-/);
    store.dispatch({ type: 'cio-edit', ...cioEditOf(first, vm.scopeKey, 'The analyst words this matter herself.') });
    const r3 = render(h(await S3() as never, { store, state: store.get() }));
    assert.ok(r3.byId.get('cio-text-attention-1')!.startsWith('The analyst words this matter herself.'));
    assert.match(r3.byId.get('cio-edit-note-attention-1')!, /Edited by the analyst/);
    assert.doesNotMatch(r3.byId.get('cio-edit-note-attention-1')!, new RegExp(CIO_STALE));
    // the evidence moves under the edit: stale
    const st = store.get();
    const cio = cioShownStateOf(st);
    const stale = { ...st, observations: { ...st.observations, cio: { ...cio, edits: { [first.key]: { ...cio.edits[first.key]!, fingerprint: 'fp1_0000000000000000' } } } } };
    const r4 = render(h(await S3() as never, { store, state: stale }));
    assert.match(r4.byId.get('cio-edit-note-attention-1')!, new RegExp(`${CIO_STALE}.*Back to the engine's text`));
  });
});

describe('CIO page 2 in section 4', () => {
  test('sweep-1: the opening, the funds with the reading labels, the heat map; no rank', async () => {
    const store = storeOf('sweep-1');
    const s = store.get();
    const vm = cioPage2VM(ran(cioWordedRunOfState(s)))!;
    assert.equal(vm.mode, 'page');
    if (vm.mode !== 'page') return;
    // section 4 keeps state of its own (hooks), so the page component is drawn as section 4 draws it, with every fund's matrix
    const x = s.lookthrough.result!.scopes.find((sc) => sc.basis.key === 'family')!;
    const matrix = buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: x.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit });
    const r = render(h(await P2() as never, { vm, matrix, scopeLabel: 'Family' }));
    assert.equal(r.byId.get('cio-page2-opening'), vm.opening);
    const funds = r.byId.get('cio-p2-funds')!;
    for (const f of vm.funds) assert.ok(funds.includes(f.label) && funds.includes(f.reading), f.label);
    assert.ok(r.byId.has('cio-p2-matrix') && r.byId.has('cio-p2-legend'));
    assert.doesNotMatch(r.byId.get('group-cio-page2')!, /\brank\b/i);
  });
});
