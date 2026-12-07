// covers: M5b E-131 Q-30
// W-60c (code review delta on 7dbe3c5, C3): section 3's index results are computed once per scope (views/observations-vm.ts
// indexOfScope, memoised per scope object and index state) and never reused for another scope, mode, date or base file. Through
// the store: family-a accepted; step the scope (family, each client, each adviser), the mode at view-model level (RO, RB),
// the base file (family-b) and back to family-a. At every step the DIV-08 and DIV-09 results the section shows equal a fresh
// computation made here without the memo (indexResultsOf on the scope's own included holdings, the adapter, the two rules), and
// each scope's results are its own.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { scopeOptions } from '../../../app/src/views/scope-options.ts';
import { compositionFor, indexStateOf } from '../../../app/src/views/observations-vm.ts';
import { pageIndexProxies } from '../../../app/src/data/index-proxy-sources.ts';
import { indexResultsOf } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { observationInputOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { DIV_08 } from '../../../app/src/observations/rules/div-08.ts';
import { DIV_09 } from '../../../app/src/observations/rules/div-09.ts';
import { OUTCOME_NOTES } from '../../../app/src/observations/rules/index.ts';
import type { ObservationMode } from '../../../app/src/model/observation.ts';

const AS_OF = '2026-09-30';
const PROXIES = pageIndexProxies(FILE_BLOCK_TEXT)!;
const IDS = new Set(['DIV-08', 'DIV-09']);

/** What the section shows of DIV-08 and DIV-09: each card's text and card-only fills, and each result not fired with its reason. */
function shownOf(c: Composition, outcome: (ruleId: string) => string | null = () => null): string[] {
  return [
    ...c.shown.filter((x) => IDS.has(x.observation.ruleId)).map((x) => `card ${x.observation.ruleId} ${x.observation.subject}: ${x.text?.full} | ${JSON.stringify(x.observation.fills)}`),
    ...c.notFired.filter((r) => IDS.has(r.ruleId)).map((r) => {
      // the fresh side adds the outcome note to a silent result as the view-model does (OUTCOME_NOTES, read from its own metrics)
      const note = r.kind === 'silent' ? outcome(r.ruleId) : null;
      return `${r.ruleId} ${r.kind}: ${'reason' in r ? r.reason : ''}${note === null ? '' : `; ${note}`} ${'missing' in r ? JSON.stringify(r.missing) : ''}`;
    }),
  ].sort();
}

function storeOn(id: string, store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] })) {
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: fixtureById(id).bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  return store;
}

/** The section's call (memoised) and a fresh computation without the memo, for one scope and mode of the store's state. */
function step(st: ReturnType<ReturnType<typeof createStore>['get']>, scopeKey: string, mode: ObservationMode) {
  const lt = st.lookthrough;
  // a new index state object each step, as the section builds one on each render (same proxies and holdings)
  const viaSection = shownOf(compositionFor(lt, scopeKey, mode, AS_OF, undefined, indexStateOf(PROXIES, st.review.holdings)).composition);
  const scope = lt.result!.scopes.find((s) => s.basis.key === scopeKey)!;
  const byId = new Map(lt.result!.holdings.map((x) => [x.holdingId, x]));
  const ids = new Set(scope.basis.holdingIds);
  const results = indexResultsOf(scope.basis.key, scope.equity, itemsOf(st.review.holdings.filter((h) => ids.has(h.id)), byId), PROXIES);
  const input = observationInputOf(scope, mode, AS_OF, undefined, undefined, results);
  const fresh = shownOf(composeRun(evaluateRules([DIV_08, DIV_09], input), [DIV_08, DIV_09]), (id) => OUTCOME_NOTES[id]?.(input.metrics) ?? null);
  return { viaSection, fresh };
}

describe('W-60c C3: index results once per scope, never reused for another scope, mode or base file', () => {
  test('family-a: scope, mode, base file (family-b) and back; every step equals a fresh computation', () => {
    const store = storeOn('family-a');
    const seen = new Map<string, string[]>();
    const walk = (label: string) => {
      const st = store.get();
      const opts = scopeOptions(st.lookthrough.result, null, st.review.clients);
      assert.ok(opts.length >= 4, `${label}: ${opts.map((o) => o.label).join(', ')}`);
      for (const mode of ['RO', 'RB', 'RO'] as const) {
        for (const o of opts) {
          const { viaSection, fresh } = step(st, o.key, mode);
          assert.deepEqual(viaSection, fresh, `${label} ${o.label} ${mode}`);
          seen.set(`${label}|${o.label}|${mode}`, viaSection);
        }
      }
      return opts;
    };
    const a1 = walk('family-a');
    // the scopes' results are their own: the family's DIV-08 outcome is not a client's or an adviser's
    const fam = seen.get('family-a|Family|RO')!;
    assert.ok(fam.some((x) => x.includes('tested on 4 of 5 active equity funds')), fam.join('\n'));
    const other = a1.find((o) => o.label === 'Adviser: Other Distributor')!;
    assert.notDeepEqual(seen.get(`family-a|${other.label}|RO`), fam, 'Other Distributor does not hold the family\'s funds');
    assert.ok(seen.get(`family-a|${other.label}|RO`)!.some((x) => x.includes('tested on 1 of 1 active equity fund;')));

    storeOn('family-b', store);
    walk('family-b');
    storeOn('family-a', store);
    walk('family-a again');
    for (const o of a1) for (const mode of ['RO', 'RB'] as const) {
      assert.deepEqual(seen.get(`family-a again|${o.label}|${mode}`), seen.get(`family-a|${o.label}|${mode}`), `back on family-a: ${o.label} ${mode}`);
    }
  });
});
