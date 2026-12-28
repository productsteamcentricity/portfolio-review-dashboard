// covers: E-114
// CR-0047 (D365, D369): "A and B, worth X together, share more than ..." on the screen, in the workbook and on the slide: the two funds
// named are one group of the engine's rule, X is what their holdings add up to, and the first sentence is of the group the rule ranks
// first (the largest by value). The books are synthetic.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookById } from '../parity/both-books.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { clustersOf, comparedPairs } from '../../app/src/insights/shared.ts';
import { D030 } from '../../app/src/insights/defaults.ts';
import { fundName } from '../../app/src/insights/language/format.ts';
import { cioWordedRunOfState, createStore, type Store } from '../../app/src/ui/store.ts';

const storeOf = (id: string): Store => {
  const b = bookById(id as never), s = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  s.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  s.dispatch({ type: 'accept' });
  s.dispatch({ type: 'ips-profile', profile: 1 });
  s.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { s.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); s.dispatch({ type: 'irr-accept' }); }
  return s;
};

test('the two funds named are one group of the rule, the largest first, and the value is theirs, at every scope', () => {
  const said: Record<string, string> = {};
  let several = 0;
  for (const id of ['family-a', 'sweep-1', 'sweep-7', 'sweep-12', 'real-names']) {
    const store = storeOf(id);
    for (const scope of store.get().lookthrough.result!.scopes) {
      const at = `${id} ${scope.basis.key}`;
      store.dispatch({ type: 'scope-picked', key: scope.basis.key });
      const run = cioWordedRunOfState(store.get());
      if (!run || 'why' in run) continue;
      const groups = clustersOf(comparedPairs(run.facts), new Map(run.facts.funds.map((f) => [f.key, f])), D030.pairHighPct);
      // one sentence for a group, in the rule's order
      [...new Set([...JSON.stringify(run.run.text).matchAll(/hold largely the same shares\. ([^"\\]*)/g)].map((x) => x[1]!))].forEach((sentence, k) => {
        const m = /^(?!In a group)(.+?), worth \u20b9([\d.,]+) (Cr|L) together/.exec(sentence), group = groups[k]!;
        if (!m) return;
        const [a, b] = group.map((f) => fundName(f.label));
        assert.equal(group.length, 2, `${at}: ${sentence}`);
        assert.ok(m[1] === `${a} and ${b}` || m[1] === `${b} and ${a}`, `${at}: ${m[1]}, and the group is ${a} and ${b}`);
        const held = run.facts.holdings.filter((h) => group.some((f) => f.key === h.fundKey)).reduce((t, h) => t + (h.valueCr.kind === 'value' ? h.valueCr.v : 0), 0);
        assert.ok(Math.abs(held - Number(m[2]!.replace(/,/g, '')) / (m[3] === 'L' ? 100 : 1)) < 0.00501, `${at}: ${m[1]} hold ${held}, said ${m[2]} ${m[3]}`);
        said[`${at} ${k + 1}`] = `${m[1]}, ${m[2]} ${m[3]}`;
        if (groups.length > 1) several++;
      });
    }
  }
  assert.ok(several > 0, 'a scope with more than one group');
  assert.equal(said['sweep-1 client:cl_52bff2266f67 1'], 'Kotak Contra and Mirae Asset Large & Midcap, 1.43 Cr');
  assert.equal(said['real-names client:cl_52bff2266f67 1'], 'Parag Parikh Flexi Cap and ICICI Pru Value, 0.81 Cr');
  // the first sentence is of a group of three
  assert.equal(said['sweep-7 client:cl_52bff2266f67 2'], 'UTI BSE India Sector Leaders ETF and DSP Nifty 500 Index, 1.35 Cr');
  // two groups: SBI Contra's holds 1.2337 Cr, the other, of the closest pair, 1.2271 Cr
  assert.equal(said['real-names client:cl_52bff3266f67 1'], 'SBI Contra and ICICI Pru Large Cap, 1.23 Cr');
});
