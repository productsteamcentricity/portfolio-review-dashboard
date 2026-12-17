// covers: W-190 D221 CR-0018 U-08 KI-083
// W-190 (D221 items 1, 3 and 7): the PMS/AIF performance file in section 1's fund monitor files, through the store and the
// Node wiring (as the page's). A PMS holding "Vela Quality Strategy", which no embedded PMS strategy matches, is matched to the
// uploaded row and section 5 shows its returns (hand-worked: 0.0123 is 1.23 %, 0.1534 is 15.34 %) under a heading with no date
// and the existing note "The data gives no as-on date for these returns.", never the embedded date; the order of the file and the base file changes nothing; Remove gives back the embedded
// table (the holding unmatched again), and the result equals the one before any upload. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../app/src/ui/store.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { familyWiring, pageLogos, screenerPort, xlsxOf } from '../helpers/two-families.ts';

const HEAD = ['Category', 'Scheme Name', 'Inception', 'AUM', '1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', 'SI', 'Large', 'Mid', 'Small', 'Others'];
const PA = xlsxOf(['PMS'], { PMS: [HEAD, ['Multi Cap', 'Vela Quality Strategy', '', 1234, 0.0123, -0.0456, 0.0789, 0.1534, 0.1201, 0.1899, 0.165, 0.2011, 0.6, 0.25, 0.1, 0.05]] });
const BOOK = [
  bookRow({ name: 'Vela Quality Strategy', asset: 'Equity', product: 'PMS', mv: 2e7, client: 'Vela Client One', dist: 'Vela Adviser North', amc: 'Vela Capital', folio: 'P1', cat: 'Multi Cap' }),
  bookRow({ name: 'Alpha Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: 1e7, client: 'Vela Client One', dist: 'Vela Adviser North', amc: 'Vela South Mutual Fund', folio: 'F1', cat: 'Flexi Cap Fund' }),
];

function run(steps: Array<'base' | 'pa' | 'remove'>) {
  const { w } = familyWiring();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  for (const s of steps) {
    if (s === 'base') {
      store.dispatch({ type: 'file-picked', fileName: 'w190.xlsx', bytes: baseWith(BOOK) });
      store.dispatch({ type: 'accept' });
      store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    } else if (s === 'pa') store.dispatch({ type: 'monitor-picked', kind: 'pms-aif', fileName: 'PMS AIF performance.xlsx', bytes: PA });
    else store.dispatch({ type: 'monitor-remove', kind: 'pms-aif' });
  }
  acknowledgeAllCatalogue(store);
  return store.get();
}
const pmsBucket = (st: ReturnType<typeof run>) => st.performance?.regular.find((b) => b.key === 'PMS');
const pmsRow = (st: ReturnType<typeof run>) => pmsBucket(st)?.groups.flatMap((g) => g.funds).find((f) => f.name === 'Vela Quality Strategy');
const fig = (v: { kind: string; v?: number } | undefined): number | null => (v && v.kind === 'value' ? v.v! : null);

describe('the PMS/AIF performance file through the store', () => {
  test('the uploaded row is matched and shown, with no date (CR-0018), never the embedded one', () => {
    const st = run(['base', 'pa']);
    assert.ok(st.monitors['pms-aif']?.loaded, JSON.stringify(st.monitors['pms-aif']?.error));
    const row = pmsRow(st);
    assert.ok(row, 'the PMS holding has a row');
    assert.equal(row!.key, 'Vela Quality Strategy');
    assert.deepEqual([fig(row!.r['1M'] as never), fig(row!.r['1Y'] as never), fig(row!.r['3Y'] as never)], [1.23, 15.34, 18.99]);
    assert.equal(pmsBucket(st)!.asOn.kind, 'missing');
    const vm = buildPerformanceVM(st.performance);
    const pms = vm.buckets.find((b) => b.title === 'PMS');
    assert.ok(pms, 'the PMS table, undated in its heading');
    assert.ok(pms!.notes.includes('The data gives no as-on date for these returns.'), JSON.stringify(pms!.notes));
  });

  test('the order of the file and the base file changes nothing', () => {
    const a = run(['base', 'pa']);
    const b = run(['pa', 'base']);
    assert.equal(JSON.stringify(b.performance), JSON.stringify(a.performance));
    assert.equal(JSON.stringify(b.review?.holdings.map((h) => h.instrument?.vendorKey ?? null)), JSON.stringify(a.review?.holdings.map((h) => h.instrument?.vendorKey ?? null)));
  });

  test('Remove gives back the embedded table: the same result as before any upload', () => {
    const none = run(['base']);
    const removed = run(['base', 'pa', 'remove']);
    assert.equal(removed.monitors['pms-aif'], undefined);
    assert.notEqual(pmsRow(none)?.key, 'Vela Quality Strategy');
    assert.equal(JSON.stringify(removed.performance), JSON.stringify(none.performance));
  });

  test('an MF Monitor slot refuses the PMS/AIF file by name and keeps the embedded data', () => {
    const { w } = familyWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: pageLogos(), screener: screenerPort().port });
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'PMS AIF performance.xlsx', bytes: PA });
    const slot = store.get().monitors['mf-regular'];
    assert.equal(slot?.loaded, null);
    assert.equal(slot?.error?.reason, 'wrong-slot');
  });
});
