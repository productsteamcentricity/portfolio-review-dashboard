// covers: E-10 KI-023
// D218: a rating with the agency's name in front or an outlook after it is placed by its grade; nothing else is read loosely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ratingOf } from '../../../app/src/engine/lookthrough/ratings.ts';
import { committedRatingMap } from '../../helpers/lookthrough.ts';

test('an agency prefix and an outlook are set aside; an unknown label stays unmapped', () => {
  const map = committedRatingMap();
  for (const [label, grade] of [['CRISIL AAA', 'AAA'], ['ICRA AA+', 'AA+'], ['CARE A1+', 'A1+'], ['IND AA-/Positive', 'AA-'], ['India Ratings AAA(CE)', 'AAA(CE)'], ['AA/Stable', 'AA'], ['[ICRA] AA', 'AA'], ['CRISIL D', 'D']] as const) {
    assert.ok(ratingOf(map, grade), grade);
    assert.deepEqual(ratingOf(map, label), ratingOf(map, grade), label);
  }
  for (const label of ['CRISIL', 'CRISIL XYZ', 'Careful', 'Provisional CRISIL AAA', '']) assert.equal(ratingOf(map, label), null, label);
});
