// covers: E-57 E-71 E-52 E-53 E-54 E-55 E-62 E-63 E-64 E-65 E-66 E-68 E-69 E-70 E-72 E-76 E-77 E-78 E-79 E-80 E-81 E-82 E-83 E-84 E-87 E-88
// W-184: the live page and the new dashboard on one book (family-a with its transactions file), figure by figure: both decks
// and both workbooks, Review Only and With Rebalancing. Every difference is named by an entry of both-dashboards-ledger.json;
// one without an entry fails here. All the books: node tests/parity/both-dashboards.ts --out <folder>.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, compareBook, ledger, same, type Difference } from './both-dashboards.ts';
import { legendName, soldWhole } from './both-facts.ts';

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

  test('a name with a number in it is compared by its words too, a figure by its number alone', () => {
    const liquid = '360 ONE Liquid Fund-Reg(G)', flexi = '360 ONE Flexicap Fund-Reg(G)';
    // the destination of a holding sold, on the slide, in one line of two and in the workbook
    for (const [a, b] of [[liquid, flexi], [`${liquid}\n${flexi}`, `${liquid}\n360 ONE Dynamic Term Fund-Reg(G)`], ['360 ONE', '360'], ['Nifty 100 - TRI', 'Midcap 100 - TRI'], ['HDFC Nifty 50 ETF', 'SBI Nifty 50 ETF']] as const) assert.ok(!same(a, b) && !same(b, a) && !same(a, b, true), `${a} and ${b}`);
    const moved: Omit<Difference, 'ledger'> = { book: 'family-a', mode: 'RB', kind: 'differs', file: 'deck', subject: 'rebalancing', key: 'aditya birla sl small cap fund(g)', field: 'proposed funds', live: liquid, new: flexi };
    assert.equal(classify(moved, ledger()), null, 'another destination has no entry in the ledger');
    for (const [a, b] of [[liquid, '360 One  Liquid Fund - Reg(G)'], ['TRUST MF 2', 'TRUSTMF 2'], ['\u20b90.18 Cr\nof \u20b90.72 Cr', '0.18\nof 0.72'], ['\u20b90.33 Cr / 60.00%', '0.33 / 60.00%'], ['-7.00 pp', '-7.00%'], ['2.41 yrs', '2.41'], ['\u20b90.18 Cr', '0.18p'], ['\u20b932.56 L', '32.56 Lakh'], ['2%\u201310%', '2% to 10%'], ['0', '-5.1e-12']] as const) assert.ok(same(a, b) && same(b, a), `${a} and ${b}`);
    // a sentence: its figures only
    assert.ok(same('At 9.51% the holding sits inside the 2\u201310% band, and nothing calls for a change of it.', 'At 9.51% the holding is inside the band of 2 to 10%, and nothing calls for a change of it.'));
  });

  test('the plan table of six columns and the ratings chart: what else moves there is a new difference', () => {
    const at = (field: string, live: string, next: string, over: Partial<Difference> = {}): string | null => classify({ book: 'family-a', mode: 'RB', kind: next === '' ? 'only-live' : 'differs', file: 'deck', subject: 'rebalancing', key: 'one fund', field, live, new: next, ...over }, ledger());
    assert.deepEqual([at('share', '25.00%', ''), at('actionables', 'Exit', 'Move to debt'), at('rationale', 'Holds 8.27%', '')], ['BD-45', 'BD-46', 'BD-47']);
    // a share that differs, the share of a fund the money goes to, the workbook, an amount that is gone or another one, an action that is not a sale, no reason
    for (const x of [at('share', '25.00%', '30.00%'), at('share', '25.00%', '', { key: 'one fund to another' }), at('share', '25.00%', '', { file: 'workbook' }), at('amount', '0.54', ''), at('amount', '0.54', '0.55'),
      at('actionables', 'Retain', 'Move to debt'), at('actionables', 'Exit', '\u2014'), at('actionables', 'Exit', ''), at('share', '29.79', '', { subject: 'debt', key: 'sov' })]) assert.equal(x, null);
    // sold whole: the amount is read once and still compared; sold in part: both amounts are
    assert.deepEqual([soldWhole('\u20b90.54 Cr\nof \u20b90.54 Cr'), soldWhole('0.41\nof 1.64'), legendName('SOV 29.79%', 29.79), legendName('SOV 29.79%', 28)], ['\u20b90.54 Cr', '0.41\nof 1.64', 'SOV', 'SOV 29.79%']);
    assert.ok(!same(soldWhole('\u20b90.54 Cr\nof \u20b90.54 Cr'), '0.55') && !same('0.41\nof 1.64', '0.41\nof 1.65'));
  });

  test('every entry names a decision or an open point of the report, and says nothing else of either page', () => {
    for (const e of ledger()) {
      assert.ok(e.reference.length > 3 && e.note.length > 3, e.id);
      if (e.status === 'open') assert.equal(e.note, `differs, see ${e.reference}`, e.id);
    }
  });
});
