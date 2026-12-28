// covers: DA-16 E-58
// CR-0054: the colours of the credit categories: each its own, by name, in a fixed order, and far enough apart. Restated here by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSET_ORDER } from '../../../app/src/model/review.ts';
import { REST_DEBT } from '../../../app/src/engine/lookthrough/debt.ts';
import { GROUP_ORDER, NOT_RATINGS, UNMAPPED_GROUP } from '../../../app/src/engine/lookthrough/ratings.ts';
import { colourToken } from '../../../app/src/views/colours.ts';
import { CREDIT_ORDER, creditColour } from '../../../app/src/views/credit-colours.ts';
import { committedRatingMap } from '../../helpers/lookthrough.ts';

// The owner's rule: once a credit category has a colour it always has that colour. The hexes and the order, by hand.
const CREDIT: ReadonlyArray<readonly [string, string]> = [
  ['SOV', '#1F2A38'], ['AAA/A1+', '#BD9568'], ['AA+', '#DBC8B2'], ['AA & Below', '#8C7B5C'], ['UNRATED', '#5C3E17'],
  ['Cash & Equivalents', '#A3B5C4'], ['Non-credit items', '#4B6D87'], ['Rating label not in the map', '#789628'], ['Not classified by the source', '#ECE7DF'],
];
/** WCAG 2's contrast of two colours. */
const contrast = (a: string, b: string): number => {
  const lum = (h: string): number => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('credit categories', () => {
  test('every group the engine can give has a colour of its own, in the fixed order; another label has none', () => {
    assert.deepEqual(CREDIT_ORDER.map((k) => [k, creditColour(k)]), CREDIT);
    for (const g of [...[...GROUP_ORDER, ...[...committedRatingMap().byKey.values()].map((x) => x.group)].map((x) => (x === 'Others' ? NOT_RATINGS : x)), UNMAPPED_GROUP, REST_DEBT]) assert.ok(creditColour(g), g);
    assert.equal(new Set(CREDIT.map(([, hex]) => hex)).size, CREDIT.length);
    assert.equal(creditColour('Unheard of'), null);
    // cash as an asset class has another colour in tokens.json: no asset class of a review is cash, so none is drawn; one that comes takes this map's
    assert.ok(!(ASSET_ORDER as readonly string[]).includes('Cash'));
    assert.deepEqual([creditColour('AAA/A1+'), creditColour('AA+'), creditColour('UNRATED')], [colourToken('gold'), colourToken('tan'), colourToken('brown')], 'the palette\'s own, letter for letter');
  });
  test('the contrast of two neighbours is 1.5 or more, so that they are apart in a grey print; of any pair 1.2 or more', () => {
    CREDIT.forEach(([a, x], i) => CREDIT.slice(i + 1).forEach(([b, y]) => assert.ok(contrast(x, y) >= 1.2, `${a} and ${b}: ${contrast(x, y).toFixed(2)}`)));
    CREDIT.slice(1).forEach(([b, y], i) => { const [a, x] = CREDIT[i]!; assert.ok(contrast(x, y) >= 1.5, `${a} and ${b}: ${contrast(x, y).toFixed(2)}`); });
  });
});
