// covers: AC-08 E-116 E-36 Q-47
// Acceptance case AC-08, debt without sub-2% components (08-regression-test-plan.md: "debt-few-large"), on the debt screen of
// M4b V4 (W-32): no "Others" line and no note; the same reconciliation and the same dimension and basis checks as AC-07.
// Synthetic book, answers by hand (Crore): Delta corporate bond 2. Issuers 40 and 30 (0.80, 0.60), 30.00% not listed; sectors
// Finance 70, G-Sec 30; ratings AAA 60, AA+ 25, Cash 8, D 5, Mutual Fund Units 2 (2 is not under 2: no fold). Exposure 2.00.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../helpers/sheetjs.ts';
import { DELTA, MF_DATE, debtScope } from '../helpers/lookthrough-debt-book.ts';
import { debtVM } from '../../app/src/views/lookthrough.ts';

const { loadTsx, render } = await import('../helpers/render-tsx.ts');
const { DebtLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-debt.tsx')) as { DebtLookthrough: (p: unknown) => unknown };

describe('AC-08: debt without components under 2%', () => {
  const { scope, opts } = debtScope([DELTA]);
  const vm = debtVM(scope, { ...opts, mfAsOn: MF_DATE });
  const r = render({ type: DebtLookthrough, props: { vm, scopeLabel: 'Family' } });

  test('no "Others" line, no fold note, nothing listed as folded, in any debt series', () => {
    for (const [id, t] of [['lt-debt-ratings', vm.ratings], ['lt-debt-sectors', vm.sectors], ['lt-debt-issuers', vm.issuers]] as const) {
      assert.ok(!t.rows.some((x) => x.kind === 'folded'), id);
      assert.equal(t.foldNote, null, id);
      assert.deepEqual(t.foldedRows, [], id);
      assert.ok(!r.byId.has(`${id}-fold`) && !r.byId.has(`${id}-folded`), id);
    }
    assert.deepEqual(vm.issuers.rows.map((x) => [x.cr.display.text, x.pct.display.text]), [['0.80', '40.00%'], ['0.60', '30.00%'], ['0.60', '30.00%']]);
    assert.equal(vm.issuers.rows.at(-1)!.kind, 'not-itemised');
  });

  test('the same reconciliation: every table totals 2.00 Crore and 100.00% of the debt exposure', () => {
    assert.equal(r.byId.get('lt-debt-exposure'), '2.00');
    for (const t of [vm.buckets, vm.ratingGroups, vm.ratings, vm.sectors, vm.issuers]) {
      assert.deepEqual([t.total!.cr.display.text, t.total!.pct.display.text], ['2.00', '100.00%'], t.dimension);
      assert.equal(t.basis, 'debt-exposure');
      assert.equal(r.byId.get(t.total!.key), 'Total 2.00 100.00%');
    }
  });

  test('the same dimension and basis checks; the debt look-through equals the allocation\'s Debt and cash line here', () => {
    assert.deepEqual([vm.ratingGroups, vm.ratings, vm.sectors, vm.issuers].map((t) => t.dimension), ['rating-group', 'credit-rating', 'debt-sector', 'issuer']);
    assert.deepEqual(vm.bucketsOfCredit.map((x) => x.key.split('.').pop()), ['high-grade', 'unrated', 'lower-grade']);
    assert.deepEqual(vm.vsAllocation.lines.map((l) => l.cr.display.text), ['2.00', '2.00']);
    assert.equal(vm.vsAllocation.same, true);
  });
});
