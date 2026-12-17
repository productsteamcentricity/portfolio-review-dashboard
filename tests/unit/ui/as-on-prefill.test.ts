// covers: U-05
// D216: accepting a base file fills an empty as-on date with the file's latest valuation date, else today's; a date already set
// stays, and a cleared date stays cleared (KI-087).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../../app/src/ui/store.ts';
import { acceptWithDate, localToday } from '../../../app/src/ui/as-on.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { nodeWiring, fixtureById, type NodeWiring } from '../../helpers/node-wiring.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';

const today = ymdToDay(2026, 12, 17)!;
const picked = () => {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'a.xlsx', bytes: fixtureById('family-a').bytes });
  return store;
};

test('an empty date is filled on accept; a set one stays; a cleared one stays empty', () => {
  const a = picked();
  acceptWithDate(a, today);
  const own = a.get().upload.loaded?.base.latestValuationDate?.day;
  assert.equal(a.get().asOn, own ?? today);
  assert.equal(a.get().review!.asOn.kind, 'value');
  a.dispatch({ type: 'as-on', day: null });
  assert.equal(a.get().review!.asOn.kind, 'missing', 'never a fallback');
  const b = picked();
  b.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  acceptWithDate(b, today);
  assert.equal(b.get().asOn, ymdToDay(2026, 9, 30));
  assert.equal(localToday(new Date(2026, 11, 17, 0, 5)), today, 'the analyst\'s own calendar day');
});
