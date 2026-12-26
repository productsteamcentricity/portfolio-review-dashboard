// covers: D214 D-029 M9 (ticket item 3: parity with the live insight sentences)
// W-187 item 3: the new insight sentences against the live deck's on the sample families (family-a, family-b), sentence by
// sentence. Every difference is one of the listed kinds, each with its reason; the test applies them to the live sentence
// and then requires the two to be equal, so a difference of any other kind (a figure, a word, a rule) fails.
//
// The differences, all explained:
//   D1 the market-cap list is joined by ", " (live " · "): the deck's plain list.
//   D2 the market-cap clause says "(partial coverage)" when the look-through covers part of the equity (family-a: its figures
//      carry "p" in section 4): live prints the figures bare.
//   D3 the cap reads "20.00%" (the view-model's cap text, as on C-11 and section 2); live "20%".
//   D4 a figure carrying the partial mark is followed by "(p)", as its table marks it; live prints it bare.
//   D5 "top 10" (live "top-10").
//   D6 no long dash (D-029): live's " — consolidating" becomes ". Consolidating"; "&" between the two funds reads "and".
//   In a Review Only review the action sentences (AMC "Trimming ...", overlap "Consolidating ...") are cut (the live deck has
//   no such mode): checked below on the same families.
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

/** The listed differences, applied to a live sentence. `partial`: the new figures carry "p" (D2, D4). */
function explained(kind: keyof Sentences, live: string, partial: boolean): string {
  let s = live;
  if (kind === 'asset') {
    s = withoutLiveProfile(s)!; // D7: the new sentence names only the profile the analyst chose (CR-0037)
    s = s.replace(/ · /g, () => ', '); // D1
    if (partial) s = s.replace('Market-cap mix:', () => 'Market-cap mix (partial coverage):'); // D2
  }
  if (kind === 'amc') s = s.replace(/the 20% per-AMC cap/g, () => 'the 20.00% per-AMC cap'); // D3
  if (kind === 'equity') {
    s = s.replace('the top-10 stocks', () => 'the top 10 stocks'); // D5
    if (partial) s = s.replace(/(\d+\.\d\d%)( of equity| of the equity sleeve)/g, (_m, f: string, t: string) => `${f} (p)${t}`); // D4
  }
  if (kind === 'overlap') s = s.replace(' & ', () => ' and ').replace(' — consolidating', () => '. Consolidating').replace(/duplication$/, () => 'duplication.'); // D6
  return s;
}

for (const id of ['family-a', 'family-b']) {
  test(`W-187 parity, ${id}: the live sentences and the new, every difference one of D1 to D7`, () => {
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
      const partial = / \(p\)|partial coverage/.test(rb[k]!);
      if (live[k] !== rb[k]) console.log(`W-187 parity ${id} ${k}:\n  live: ${live[k]}\n  new:  ${rb[k]}`);
      assert.equal(rb[k], explained(k, live[k]!, partial), `${id} ${k}: a difference not listed`);
    }
    // Review Only: the facts stay, the action sentences go.
    assert.equal(ro.amc, rb.amc!.replace(' Trimming toward the cap reduces house-level concentration.', () => ''));
    assert.equal(ro.overlap, rb.overlap!.replace(' Consolidating highly-overlapping schemes reduces duplication.', () => ''));
    assert.deepEqual([ro.asset, ro.equity], [rb.asset, rb.equity]);
    for (const k of KINDS) assert.ok(!/[–—]/.test(rb[k]!), `${id} ${k}: no long dash`);
  });
}
