// covers: E-15 KI-051 M2.2 A17 D-029
// The "Other, not classified" notice of section 2 (views/not-classified.ts, ui/components/not-classified.tsx) on a synthetic
// base accepted through the store and the engine (nodeWiring). Known answers (Crore): a 100 Cr book with a structured product
// of 5, an unknown product text of 3 and funds of 92: "2 holdings (8.00% of the portfolio) could not be classified"; rows
// 5.00 and 3.00 Cr, 5.00% and 3.00%, largest first, each with the classifier's own reason. The headline and the list reconcile.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { REPO, loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { notClassifiedOf, type NotClassified, type NotClassifiedRow } from '../../../app/src/engine/classify/review-classes.ts';
import { present } from '../../../app/src/engine/value.ts';
import { buildNotClassifiedVM, NC_KEEPS, NC_ROUNDING_NOTE } from '../../../app/src/views/not-classified.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const T = await loadTsx(path.join(REPO, 'app/src/ui/components/not-classified.tsx')) as {
  NotClassifiedNotice: (p: unknown) => unknown; NC_NO_RULES: string;
};

const RULES = parseProductClassRules(JSON.parse(readFileSync('data/refdata/PRODUCT_CLASS_RULES.json', 'utf8')));
const xlsx = loadSheetJS();
const CR = 1e7;
const book = (): BookRow[] => [
  bookRow({ name: 'Made Up Wrapper 2', asset: 'Debt', product: 'Mystery Wrapper', mv: 3 * CR, folio: 'N2' }),
  bookRow({ name: 'Made Up Note 1', asset: 'Debt', product: 'Structured Product', mv: 5 * CR, folio: 'N1' }),
  bookRow({ name: 'Made Up Fund 3', asset: 'Equity', product: 'Mutual Funds', mv: 92 * CR, folio: 'F3' }),
];
function accepted(rows: BookRow[]) {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'nc.xlsx', bytes: bookBytes(xlsx, rows) });
  store.dispatch({ type: 'accept' });
  assert.equal(store.get().upload.stage, 'review');
  return store.get();
}
const shown = (state: ReturnType<typeof accepted>, rules: unknown = RULES) =>
  render({ type: T.NotClassifiedNotice, props: { review: state.review, rules } });

describe('the notice view-model', () => {
  test('known answer: 2 holdings (8.00% of the portfolio), rows largest first with value, share and reason', () => {
    const s = accepted(book());
    const vm = buildNotClassifiedVM(notClassifiedOf(s.review!.holdings, RULES, s.review!.totals), s.review!.displayUnit)!;
    assert.equal(vm.headline, '2 holdings (8.00% of the portfolio) could not be classified');
    assert.deepEqual(vm.rows.map((r) => [r.name, r.valueText, r.shareText]), [['Made Up Note 1', '5.00', '5.00%'], ['Made Up Wrapper 2', '3.00', '3.00%']]);
    assert.match(vm.rows[0]!.reason, /structured/i);
    assert.equal(vm.rows[1]!.reason, 'no rule or fund word matches "Mystery Wrapper"');
    assert.equal(vm.roundingNote, null);
    assert.equal(vm.valueHeader, 'Market value (Cr.)');
    assert.equal(vm.keeps, NC_KEEPS);
    assert.match(vm.scope, /whole family/);
  });

  test('the listed shares sum to the headline at the printed precision', () => {
    const s = accepted(book());
    const vm = buildNotClassifiedVM(notClassifiedOf(s.review!.holdings, RULES, s.review!.totals), 'crore')!;
    const hundredths = (t: string): number => Math.round(Number(t.replace('%', '')) * 100);
    const head = /\((\d+\.\d\d)% of the portfolio\)/.exec(vm.headline)![1]!;
    assert.equal(vm.rows.reduce((a, r) => a + hundredths(r.shareText), 0), hundredths(head));
  });

  test('when rounding breaks the sum, the headline stays the unrounded sum and a note says so', () => {
    const row = (id: string, pct: number): NotClassifiedRow => ({
      holdingId: id, name: id, product: 'X', reason: 'r', cmv: present(pct, 'cr', { sources: [], method: 'test' }), sharePct: present(pct, 'pct', { sources: [], method: 'test' }),
    });
    const nc: NotClassified = {
      rows: [row('a', 0.004), row('b', 0.004)], withoutValue: [], count: 2,
      totalCmv: present(0.008, 'cr', { sources: [], method: 'test' }), sharePct: present(0.008, 'pct', { sources: [], method: 'test' }),
    };
    const vm = buildNotClassifiedVM(nc, 'crore')!;
    assert.equal(vm.headline, '2 holdings (0.01% of the portfolio) could not be classified');
    assert.deepEqual(vm.rows.map((r) => r.shareText), ['0.00%', '0.00%']);
    assert.equal(vm.roundingNote, NC_ROUNDING_NOTE);
  });

  test('none not classified: no view-model at all', () => {
    const s = accepted([bookRow({ name: 'Made Up Fund 1', asset: 'Equity', mv: 10 * CR, folio: 'F1' })]);
    assert.equal(buildNotClassifiedVM(notClassifiedOf(s.review!.holdings, RULES, s.review!.totals), 'crore'), null);
  });

  test('a lakh review prints the values in Lakh', () => {
    const rows = [bookRow({ name: 'Made Up Note 1', asset: 'Debt', product: 'Structured Product', mv: 5 * 1e5, folio: 'N1' }), bookRow({ name: 'Made Up Fund 3', asset: 'Equity', mv: 45 * 1e5, folio: 'F3' })];
    const s = accepted(rows);
    const vm = buildNotClassifiedVM(notClassifiedOf(s.review!.holdings, RULES, s.review!.totals), s.review!.displayUnit)!;
    assert.equal(s.review!.displayUnit, 'lakh');
    assert.equal(vm.valueHeader, 'Market value (L)');
    assert.equal(vm.rows[0]!.valueText, '5.00');
    assert.equal(vm.headline, '1 holding (10.00% of the portfolio) could not be classified');
  });
});

describe('the notice on screen', () => {
  test('shown with the list, the keeps line and the owner-default note; nothing of the allocation changes', () => {
    const s = accepted(book());
    const before = JSON.stringify([s.review, s.vm]);
    const r = shown(s);
    assert.equal(JSON.stringify([s.review, s.vm]), before, 'rendering the notice changes neither the review nor the overview');
    assert.equal(r.byId.get('not-classified-headline'), '2 holdings (8.00% of the portfolio) could not be classified');
    assert.equal(r.byId.get('not-classified-keeps'), NC_KEEPS);
    assert.match(r.byId.get('not-classified-default')!, /Default awaiting the owner/);
    assert.match(r.byId.get('not-classified-table')!, /Made Up Note 1 5\.00 5\.00% /);
    assert.match(r.text, /Other, not classified/);
    // the allocation still holds the two holdings under the base file's own product labels (what the keeps line says)
    const labels = s.vm!.allocation.rows.map((x) => x.label);
    assert.ok(labels.includes('Structured Product') && labels.includes('Mystery Wrapper'));
  });

  test('nothing is shown when every holding is classified', () => {
    const s = accepted([bookRow({ name: 'Made Up Fund 1', asset: 'Equity', mv: 10 * CR, folio: 'F1' })]);
    const r = shown(s);
    assert.equal(r.text, '');
  });

  test('a name from the base file is text, never markup', () => {
    const s = accepted([
      bookRow({ name: '<b>Bold</b> & <img src=x onerror=alert(1)>', asset: 'Debt', product: 'Structured Product', mv: 1 * CR, folio: 'N1' }),
      bookRow({ name: 'Made Up Fund 3', asset: 'Equity', mv: 9 * CR, folio: 'F3' }),
    ]);
    const r = shown(s);
    assert.ok(!r.elements.some((e) => e.startsWith('b') && (e === 'b' || e.startsWith('b.')) || e.startsWith('img')));
    assert.match(r.text, /<b>Bold<\/b>/);
  });

  test('a page with no product-class rules says so and shows no list', () => {
    const s = accepted(book());
    const r = shown(s, null);
    assert.equal(r.byId.get('not-classified-none'), T.NC_NO_RULES);
  });
});
