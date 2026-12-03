// covers: AC-07 E-116 E-36 Q-47
// Acceptance case AC-07, debt with sub-2% components (08-regression-test-plan.md: "debt-many-small"), on the debt screen of
// M4b V4 (W-32). Checked: components under 2% are folded into one line with a note; the table keeps the full detail (each
// folded component listed with its figures); chart, table and totals reconcile to 100.00% of the total debt exposure; the
// equity sectors are untouched; every series has one dimension and one basis; the derivatives and non-credit lines sit beside
// the credit buckets, never inside them. Synthetic book, answers by hand (Crore):
//   Lambda credit risk 1 (issuers 40, 30, 20, 2, 1.5, 1, 0.5; 5 not listed by the source) and Iota focused equity 1 (Bank 98.5,
//   IT 1.5). Debt exposure 1.00. Issuers: 40.00, 30.00, 20.00, 2.00 kept (2 is not under 2); 1.5 + 1 + 0.5 = 3.00% folded
//   (3 issuers); 5.00% not listed; total 100.00. Equity sectors: Bank 98.50%, IT 1.50%, no fold.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../helpers/sheetjs.ts';
import { IOTA, LAMBDA, MF_DATE, debtScope } from '../helpers/lookthrough-debt-book.ts';
import { debtVM, equityVM } from '../../app/src/views/lookthrough.ts';

const { loadTsx, render } = await import('../helpers/render-tsx.ts');
const { DebtLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-debt.tsx')) as { DebtLookthrough: (p: unknown) => unknown };

describe('AC-07: debt with components under 2%', () => {
  const { scope, opts } = debtScope([LAMBDA, IOTA]);
  const vm = debtVM(scope, { ...opts, mfAsOn: MF_DATE });
  const r = render({ type: DebtLookthrough, props: { vm, scopeLabel: 'Family' } });

  test('the issuers under 2% fold into one line with its note: 40, 30, 20, 2.00 kept, 3 issuers 3.00% folded, 5.00% not listed', () => {
    assert.deepEqual(vm.issuers.rows.map((x) => [x.kind, x.pct.display.text]), [
      ['component', '40.00%'], ['component', '30.00%'], ['component', '20.00%'], ['component', '2.00%'], ['folded', '3.00%'], ['not-itemised', '5.00%']]);
    assert.equal(vm.issuers.foldNote, 'Other issuers under 2%: 3 issuers together, 3.00%.');
    assert.equal(r.byId.get('lt-debt-issuers-fold'), vm.issuers.foldNote);
    assert.ok(vm.issuers.total!.pct.notes.includes('lt-default-q47') && r.byId.has('note-lt-default-q47'), 'Q-47 marked a default');
  });

  test('the table keeps the full detail: the three folded issuers listed with their figures, which add to the folded line', () => {
    assert.deepEqual(vm.issuers.foldedRows.map((x) => [x.label, x.cr.display.text, x.pct.display.text]), [
      ['Lambda Issuer E Ltd.', '0.02', '1.50%'], ['Lambda Issuer F Ltd.', '0.01', '1.00%'], ['Lambda Issuer G Ltd.', '0.01', '0.50%']]);
    assert.equal(r.byId.get('lt-debt-issuers-folded'), 'Lambda Issuer E Ltd.: 0.02 (1.50%) Lambda Issuer F Ltd.: 0.01 (1.00%) Lambda Issuer G Ltd.: 0.01 (0.50%)');
  });

  test('chart, table and totals reconcile to 100.00% of the total debt exposure (1.00 Crore), the denominator', () => {
    for (const t of [vm.ratingGroups, vm.ratings, vm.sectors, vm.issuers]) {
      assert.deepEqual([t.total!.cr.display.text, t.total!.pct.display.text], ['1.00', '100.00%'], t.dimension);
      assert.equal(t.basis, 'debt-exposure');
    }
    assert.deepEqual([vm.buckets.total!.cr.display.text, vm.buckets.total!.pct.display.text], ['1.00', '100.00%']);
    assert.equal(vm.exposure.display.text, '1.00');
  });

  test('one dimension and one basis per series; derivatives and non-credit beside the buckets, never inside them', () => {
    assert.deepEqual([vm.ratingGroups, vm.ratings, vm.sectors, vm.issuers].map((t) => t.dimension), ['rating-group', 'credit-rating', 'debt-sector', 'issuer']);
    assert.deepEqual(vm.buckets.rows.map((x) => x.key.split('.').pop()), ['high-grade', 'unrated', 'lower-grade', 'derivatives', 'non-credit']);
    assert.deepEqual(vm.bucketsOfCredit.map((x) => x.key.split('.').pop()), ['high-grade', 'unrated', 'lower-grade']);
    assert.deepEqual(vm.bucketsOfCredit.map((x) => x.pct.display.text), ['100.00%', '0.00%', '0.00%']);
  });

  test('the equity sectors are untouched: Iota\'s IT at 1.50% stays a line, no fold, no note', () => {
    const e = equityVM(scope, opts);
    assert.deepEqual(e.sectors.rows.map((x) => [x.label, x.pct.display.text]), [['Bank', '98.50%'], ['IT', '1.50%']]);
    assert.equal(e.sectors.foldNote, null);
    assert.deepEqual(e.sectors.foldedRows, []);
  });
});
