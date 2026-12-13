// covers: BR-13.1 E-21 OD-18
// W-153 fix round (the Moderator's decision D160 under the owner's delegation of 10 Dec 2026): the reconciliation decides
// its sums at the paisa as the totals are, and it STILL refuses a review that is truly wrong: a line's market value off
// from its holdings by one paisa or by one rupee, and a gain off by one paisa, give the same Blocking texts as before the
// change (the same list at origin/main 18f6e59 and at this head). Synthetic, invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Review } from '../../app/src/model/review.ts';
import type { Value } from '../../app/src/model/value.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { computeReview } from '../../app/src/engine/review.ts';
import { reconcile } from '../../app/src/engine/validate/reconcile.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';

const NOW = (): string => '2026-10-24T00:00:00.000Z';
const row = (name: string, mv: number, o: Record<string, unknown> = {}): any => bookRow({ name, asset: 'Equity', mv, invested: 1e6, client: 'Dev Nair', dist: 'Vela Adviser North', amc: 'Invented Lyra Mutual Fund', cat: 'Flexi Cap Fund', ...o });
const debt = { cat: 'Credit Risk Fund', asset: 'Debt' };
function reviewOf(bytes: Uint8Array): Review {
  const loaded = loadBaseFile(bytes, 'guard.xlsx', loadSheetJS() as never, { now: NOW });
  assert.ok(isLoaded(loaded));
  return computeReview({ loaded, asOn: 20726, labels: { family: 'Family', clients: {} }, acknowledged: [], answers: {} },
    { now: NOW, build: { buildId: 'guard', channel: 'preview', libraries: [] } });
}
const bump = (x: Value<number>, by: number): Value<number> => (x.kind === 'value' ? { ...x, v: x.v + by } : x);
const blocking = (r: Review): string[] => reconcile(r).filter((x) => x.severity === 'Blocking').map((x) => x.message);
const PAISA = 1e-9;
const RUPEE = 1e-7;
const BOOKS: Record<string, Uint8Array> = {
  healthy: baseWith([row('Invented Lyra Flexi Cap Fund - Direct Plan - Growth', 3e6, { folio: 'G1' }), row('Invented Lyra Credit Fund - Direct Plan - Growth', 1e6, { folio: 'G2', ...debt })]),
  zeroClass: baseWith([row('Invented Lyra Flexi Cap Fund - Direct Plan - Growth', 3e6, { folio: 'G1' }), row('Invented Lyra Credit Fund - Direct Plan - Growth', 1e6, { folio: 'G2', ...debt }), row('Invented Lyra Gilt Fund - Direct Plan - Growth', -1e6, { folio: 'G3', ...debt })]),
};
const PRODUCT = 'Products do not add up: the market value of "Mutual Funds" is not the sum of its holdings. No deck or workbook can be exported until the totals reconcile.';
const GAIN = 'The gain is not CMV minus invested over the holdings with an invested value (OD-18). No deck or workbook can be exported until the totals reconcile.';
const got: Record<string, string[]> = {};
for (const [id, bytes] of Object.entries(BOOKS)) {
  test(`${id}: untouched passes; a product off by one paisa or one rupee, or a gain off by one paisa, is refused`, () => {
    const r = reviewOf(bytes);
    assert.deepEqual(blocking(r), [], 'untouched');
    for (const [what, by] of [['paisa', PAISA], ['rupee', RUPEE]] as const) {
      for (const ai of r.assets.assets.keys()) {
        const t = structuredClone(r);
        const p = t.assets.assets[ai]!.products[0]!;
        p.cmv = bump(p.cmv, by);
        const msgs = blocking(t);
        got[`${id} ${r.assets.assets[ai]!.asset} product +1 ${what}`] = msgs;
        assert.ok(msgs.includes(PRODUCT), `${id} ${what} ${ai}: ${msgs.join(' | ')}`);
      }
    }
    const g = structuredClone(r);
    g.totals.gain = bump(g.totals.gain, PAISA);
    got[`${id} gain +1 paisa`] = blocking(g);
    assert.deepEqual(got[`${id} gain +1 paisa`], [GAIN]);
  });
}
test('the refusals, listed', () => { if (process.env.W153_PRINT) console.log(JSON.stringify(got)); assert.ok(Object.keys(got).length >= 8); });
