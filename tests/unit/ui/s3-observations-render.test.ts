// covers: U-22 U-59 U-61 E-121 M5
// Section 3 rendered in Node (tests/helpers/render-tsx.ts, the page's own compile): before a review one sentence; after the
// synthetic book syn-standard is accepted, the scope picker, the mode selector with With Rebalancing refused and its checks
// named, every observation of the view-model with its parts and status, the rules not fired with their reasons and the SWOT
// quadrants, all the view-model's strings. An edit shows the edited text beside the generated parts, its lint findings and,
// when its fingerprint differs, "evidence changed, please re-check".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import type { AppState, Store } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { compositionFor, observationsVM, OBSERVATIONS_EMPTY, rebalancingRefusal } from '../../../app/src/views/observations-vm.ts';
import { dayToIso, ymdToDay } from '../../../app/src/engine/dates.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx');
type S3 = (p: { store: Store; state: AppState }) => unknown;
const section = async (): Promise<S3> => (await loadTsx(FILE))['S3Observations'] as S3;

function accepted(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const vmOf = (s: AppState) => {
  const asOn = s.review!.asOn;
  assert.equal(asOn.kind, 'value');
  return observationsVM(compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso((asOn as { v: number }).v as never)).composition, s.observations.edits);
};

describe('section 3 on screen (Node render)', () => {
  test('before a review: one sentence, nothing else', async () => {
    const S3Observations = await section();
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    assert.equal(r.text, OBSERVATIONS_EMPTY);
  });

  test('without an as-on date the rules are not run, with the reason (no date is guessed)', async () => {
    const S3Observations = await section();
    const store = accepted();
    store.dispatch({ type: 'as-on', day: null });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    assert.match(r.byId.get('observations-no-as-on')!, /^The observation rules are not run: the review has no as-on date: .+.$/);
  });

  test('after Accept: picker, mode selector, every view-model string of the observations, not fired and SWOT', async () => {
    const S3Observations = await section();
    const store = accepted();
    const s = store.get();
    const vm = vmOf(s);
    const r = render(h(S3Observations as never, { store, state: s }));
    assert.ok(r.byId.has('analytics-scope'), 'the scope picker of section 4');
    for (const x of rebalancingRefusal()) assert.ok(r.byId.get('review-mode-refusal')!.includes(`${x.check}: ${x.reason}`));
    assert.ok(r.text.includes('Portfolio Review Only') && r.text.includes('Portfolio Review with Rebalancing'));
    const cards = vm.groups.flatMap((g) => g.items);
    for (const g of vm.groups) assert.ok(r.byId.get(`obs-group-${g.driver}`)!.startsWith(g.heading), g.heading);
    for (const c of cards) {
      const shown = r.byId.get(c.key)!;
      for (const p of c.parts) assert.ok(shown.includes(`${p.label}${p.text}`), `${c.key}: ${p.text}`);
      assert.ok(shown.includes(`Data quality: ${c.status}.`));
    }
    for (const n of vm.notFired) assert.ok(r.byId.get(`not-fired:${n.ruleId}`)!.startsWith(n.line), n.ruleId);
    for (const q of vm.swot) assert.ok(r.byId.get(`swot-${q.quadrant}`)!.startsWith(q.title));
    assert.ok(cards.length + vm.notFired.length > 0);
  });

  test('an edit: the edited text, its lint findings and the stale flag; the generated parts stay', async () => {
    const S3Observations = await section();
    const store = accepted();
    const card = vmOf(store.get()).groups[0]?.items[0];
    assert.ok(card, 'syn-standard fires at least one observation on the family');
    store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: 'family', ruleId: card.ruleId, fingerprint: 'fp1_0000000000000000', textGenerated: card.text!, text: 'A wording — with a dash.' });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    const shown = r.byId.get(card.key)!;
    assert.ok(shown.includes('A wording — with a dash.'));
    assert.ok(shown.includes('evidence changed, please re-check'));
    assert.ok(shown.includes('D-029 dash:'));
    for (const p of card.parts) assert.ok(shown.includes(`${p.label}${p.text}`));
  });
});
