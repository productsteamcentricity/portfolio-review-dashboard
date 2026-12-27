// covers: D214 D-029 M9 (ticket item 3: parity with the live insight sentences)
// W-187 item 3, CR-0041: the new insight sentences against the live deck's on the sample families (family-a, family-b). The words
// are the owner's commentary standard since CR-0041 and no longer live's; what each sentence says is compared: the same figures,
// in the same number, and the same names (the asset classes, the fund houses, the sector, the two funds). A figure of one that is
// not in the other fails. The cap is "20.00%" here and "20%" there. In a Review Only review the sentences that propose an action
// are cut (the live deck has no such mode): checked below on the same families.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { liveInsights, withoutLiveProfile, liveModel, newInsights, type Sentences } from './insights-compare.ts';

const host = loadLegacyHost();
const KINDS: Array<keyof Sentences> = ['asset', 'amc', 'equity', 'overlap'];

const figuresOf = (s: string): string[] => (s.replace(/\b20%/g, () => '20.00%').match(/\d+\.\d\d%/g) ?? []).sort();
/** The names of a live sentence, by kind. */
const NAMES: Readonly<Record<keyof Sentences, (s: string) => string[]>> = {
  asset: (s) => [...withoutLiveProfile(s)!.matchAll(/% ([A-Za-z/ ]+?)(?=[,.])/g)].map((m) => m[1]!).filter((x) => x !== ''),
  amc: (s) => [...s.matchAll(/([A-Z0-9][\w ]*?) \(\d+\.\d\d%\)/g)].map((m) => m[1]!),
  equity: (s) => [s.split(' is the largest sector')[0]!],
  overlap: (s) => /^Highest overlap: (.+) & (.+) at /.exec(s)?.slice(1) ?? [],
};

for (const id of ['family-a', 'family-b']) {
  test(`W-187 parity, ${id}: the live sentences and the new give the same figures and names`, () => {
    const f = fixtureById(id);
    const live = liveInsights(liveModel(host, f.bytes));
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: f.bytes });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    acknowledgeAllCatalogue(store);
    const rb = newInsights(store, 'RB');
    const ro = newInsights(store, 'RO');
    for (const k of KINDS) {
      assert.ok(live[k] !== null && rb[k] !== null, `${id} ${k}: both decks print a sentence`);
      assert.deepEqual(figuresOf(rb[k]!), figuresOf(live[k]!), `${id} ${k}: a figure of one is not in the other\n${live[k]}\n${rb[k]}`);
      assert.ok(figuresOf(rb[k]!).length > 0);
      const names = NAMES[k](live[k]!);
      assert.ok(names.length > 0, live[k]!);
      for (const n of names) assert.ok(rb[k]!.toLowerCase().includes(n.toLowerCase()), `${id} ${k}: ${n} is not in "${rb[k]}"`);
    }
    // Review Only: the facts stay, the action sentences go.
    assert.equal(ro.amc, rb.amc!.replace(/ New money placed with other houses [^.]*\./, () => ''));
    assert.equal(ro.overlap, rb.overlap!.replace(' Keeping one of the two would lose little variety.', () => ''));
    assert.deepEqual([ro.asset, ro.equity], [rb.asset, rb.equity]);
    for (const k of KINDS) assert.ok(!/[–—]/.test(rb[k]!), `${id} ${k}: no long dash`);
  });
}
