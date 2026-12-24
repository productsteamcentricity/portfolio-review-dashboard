// covers: E-57 E-71 E-52 E-53 E-54 E-55 E-62 E-63 E-64 E-65 E-66 E-68 E-69 E-70 E-72 E-76 E-77 E-78 E-79 E-80 E-81 E-82 E-83 E-84 E-87 E-88
// W-184: the live page and the new dashboard on one book (family-a with its transactions file), figure by figure: both decks
// and both workbooks, Review Only and With Rebalancing. Every difference is named by an entry of both-dashboards-ledger.json;
// one without an entry fails here. All the books: node tests/parity/both-dashboards.ts --out <folder>.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, compareBook, ledger, same, type Difference } from './both-dashboards.ts';

/** CR-0027: both pages measure the IPS rows on OD-13's basis (market value with the hybrid sleeves), so on family-a none of
 * them differs (before CR-0027 the current page's Equity read 49.11%, the new 75.08%). */
const IPS_OD13: string[][] = [];

describe('W-184: the live page and the new dashboard on the same book', () => {
  test('family-a: every difference has an entry in the ledger, and the figures compared do not shrink', async () => {
    const results = await compareBook('family-a');
    assert.deepEqual(results.map((r) => r.mode), ['RO', 'RB']);
    for (const r of results) {
      const fresh = r.differences.filter((d) => d.ledger === null).map((d) => `${d.file} ${d.subject} | ${d.key} | ${d.field}: live ${d.live}, new ${d.new || '(not given)'}`);
      assert.deepEqual(fresh, [], `${r.mode}: differences without an entry in both-dashboards-ledger.json`);
    }
    const ips = results[0]!.differences.filter((d) => d.ledger === 'BD-04' && d.field === 'actual').map((d) => [d.key, d.live, d.new]);
    assert.deepEqual(ips, IPS_OD13, 'the IPS rows OD-13 moves, and by how much');
    const [ro, rb] = results;
    assert.ok(ro!.compared >= 2200 && rb!.compared >= 3500, `${ro!.compared} and ${rb!.compared} figures compared`);
    assert.ok(ro!.equal / ro!.compared > 0.98 && rb!.equal / rb!.compared > 0.95, `${ro!.equal} and ${rb!.equal} equal`);
  });

  test('a family of about 45 real names drawn from the reference data: no difference without an entry', async () => {
    for (const r of await compareBook('sweep-1')) {
      const fresh = r.differences.filter((d) => d.ledger === null).map((d) => `${d.file} ${d.subject} | ${d.key} | ${d.field}: live ${d.live}, new ${d.new || '(not given)'}`);
      assert.deepEqual(fresh, [], `${r.mode}: differences without an entry in both-dashboards-ledger.json`);
      assert.ok(r.compared >= 5000, `${r.compared} figures compared`);
    }
  });

  test('a figure that moves is a new difference, and the comparison reads what is printed', () => {
    const moved: Omit<Difference, 'ledger'> = { book: 'family-a', mode: 'RO', kind: 'differs', file: 'deck', subject: 'allocation', key: 'equity', field: 'cmv', live: '6.41', new: '6.43' };
    assert.equal(classify(moved, ledger()), null);
    assert.ok(!same('6.41', '6.43') && !same('1.26%', '-1.26%') && !same('—', '0.00%') && !same('16 Jan 2023', '17 Jan 2023'));
    assert.ok(same('₹6.41 Cr', '6.41') && same('', '0.00') && same('16-Jan-23', '16 Jan 2023') && same('Rs 13 Cr', '₹ 12.5 Cr') && same('46.52', '46.52%p'));
  });

  test('every entry names a decision or an open point of the report, and says nothing else of either page', () => {
    for (const e of ledger()) {
      assert.ok(e.reference.length > 3 && e.note.length > 3, e.id);
      if (e.status === 'open') assert.equal(e.note, `differs, see ${e.reference}`, e.id);
    }
  });
});
