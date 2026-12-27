// covers: CR-0020 D257 CIO-D3 CIO-G1 CIO-H3 insights stage 2 evidence tables and page lints
// W-208 round 4 (D257): the evidence tables of the stage-2 pages (pages-stage2-tables.ts) on small synthetic books, read by
// hand: every column with a header, a unit and a base, every cell a number or a named gap, and totals that are the sums of
// their rows (the cost total is the cost section's own figure). Then the round's wording lints, each shown to refuse the
// sentence it was written for (one amount twice, a name three times, a small amount unrounded, a pointer, more than four
// sentences of a page's own), and the house rounding of a small rupee amount.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withStage2Facts, type Stage2Spec } from '../../helpers/insight-stage2.ts';
import { amountsOf, lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
import type { PortfolioFacts, Stage2CostFacts } from '../../../app/src/insights/facts.ts';
import { alternatesEvidence, costEvidence, qualityEvidence, type Cell, type EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import type { Stage2Page } from '../../../app/src/insights/pages-stage2.ts';
import { houseRupees } from '../../../app/src/insights/language/bank/stage2-common.ts';

const n = (c: Cell | undefined): number => { assert.ok(c && 'n' in c, JSON.stringify(c)); return (c as { n: number }).n; };
const gap = (c: Cell | undefined): string => { assert.ok(c && 'gap' in c, JSON.stringify(c)); return (c as { gap: string }).gap; };
const t = (c: Cell | undefined): string => { assert.ok(c && 't' in c, JSON.stringify(c)); return (c as { t: string }).t; };
const rowOf = (tb: EvidenceTable, name: string) => tb.rows.find((r) => r.cells.line && 't' in r.cells.line! ? r.cells.line.t === name : r.cells.fund && 't' in r.cells.fund! && r.cells.fund.t === name)!;
const wellFormed = (tb: EvidenceTable): void => {
  for (const c of tb.columns) assert.ok(c.header && c.unit && c.base, `${tb.id}.${c.key}: header, unit and base`);
  const keys = new Set(tb.columns.map((c) => c.key));
  for (const r of tb.rows) for (const k of Object.keys(r.cells)) assert.ok(keys.has(k), `${tb.id}: cell ${k} has a column`);
};

describe('evidence tables, read by hand', () => {
  test('fund quality, book D: one row per equity fund, the total the sum, an index fund not read on alpha', () => {
    const specs: FundSpec[] = [
      { key: 'Alpha', cr: 10, cat: 'Flexi Cap' }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Index', cr: 12, cat: 'Index Funds', passive: true },
      { key: 'Debt', cr: 70, cls: 'Debt', cat: 'Corporate Bond' },
    ];
    const risk: Stage2Spec['risk'] = { asOf: '2026-11-30', funds: { Alpha: [-1.5, 104, 1.05, 0.5], Beta: [2.0, 88], Index: [-0.8, 101] } };
    const f = withStage2Facts(book(specs), { risk });
    const tb = qualityEvidence(f).tables[0]!;
    wellFormed(tb);
    // three equity funds (the debt fund is not one) and a total: 10 + 8 + 12 = 30 Cr, 30.0% of the 100 Cr book
    assert.equal(tb.rows.length, 4);
    const total = tb.rows.find((r) => r.kind === 'total')!;
    assert.equal(n(total.cells.value), 30);
    assert.equal(n(total.cells.share), 0.3);
    const alpha = rowOf(tb, 'Alpha');
    // alpha -1.5 against the category's 0.5: -2.0 points = -200 basis points; downside capture 104%; the record's date
    assert.equal(Math.round(n(alpha.cells.alpha)), -200);
    assert.equal(n(alpha.cells.dc), 104);
    assert.equal(t(alpha.cells.asOf), '30 Nov 2026');
    // Beta has no category figure: a named gap, never a zero
    assert.match(gap(rowOf(tb, 'Beta').cells.alpha), /^no category figure/);
    assert.match(gap(rowOf(tb, 'Index').cells.alpha), /index fund/);
  });

  test('cost, book H with the cost section\'s lines: the total is the section\'s figure, the Regular line priced against Direct', () => {
    const specs: FundSpec[] = [
      { key: 'FoF_US', cr: 3, cat: 'FoF Overseas', ter: [60, 20], holdings: [{ cr: 3, plan: 'regular' }] },
      { key: 'Equity', cr: 46, cat: 'Flexi Cap', ter: [150, 60], holdings: [{ cr: 46, plan: 'regular' }] },
    ];
    const base = withStage2Facts(book(specs), { fundOfFunds: ['FoF_US'] });
    // the section's lines: 3 Cr at 0.60%, 46 Cr at 1.50%, a PMS of 2 Cr at the assumed 1.50%, a share of 1 Cr at no fee
    const lines: Stage2CostFacts['lines'] = [
      { name: 'FoF_US Regular', group: 'MF', cr: 3, er: 0.006, source: 'er-file', rupeesPerYear: 3e7 * 0.006, edited: false },
      { name: 'Equity Regular', group: 'MF', cr: 46, er: 0.015, source: 'er-file', rupeesPerYear: 46e7 * 0.015, edited: false },
      { name: 'PMS_P', group: 'PMS', cr: 2, er: 0.015, source: 'pms-default', rupeesPerYear: 2e7 * 0.015, edited: false },
      { name: 'Share_S', group: 'Other', cr: 1, er: 0, source: 'no-fee', rupeesPerYear: 0, edited: false },
    ];
    // (0.018 + 0.69 + 0.03 + 0) Cr a year on 52 Cr = 0.738 / 52 = 141.92 bp; Rs 73,80,000 a year
    const totalBp = (0.738 / 52) * 1e4;
    const f: PortfolioFacts = { ...base, stage2: { ...base.stage2!, cost: { kind: 'value', v: { plan: 'regular', bookCr: 52, pricedCr: 52, totalBp, lines }, unit: 'inr', prov: { sources: ['test'], method: 'test' } } } };
    const tb = costEvidence(f).tables[0]!;
    wellFormed(tb);
    const total = tb.rows.find((r) => r.kind === 'total')!;
    assert.ok(Math.abs(n(total.cells.ratio) - 141.923) < 0.001);
    assert.ok(Math.abs(n(total.cells.rupees) - 73.8e5) < 1e-6);
    assert.equal(n(total.cells.value), 52);
    // FoF_US: Regular 60 bp against Direct 20 bp = 40 bp on Rs 3 Cr = Rs 1,20,000 a year; flagged as a fund of funds
    const fof = rowOf(tb, 'FoF_US');
    assert.equal(t(fof.cells.plan), 'Regular');
    assert.ok(Math.abs(n(fof.cells.diffBp) - 40) < 1e-9);
    assert.ok(Math.abs(n(fof.cells.diffRs) - 1.2e5) < 1e-6);
    assert.match(t(fof.cells.note), /fund of funds: the fee of the schemes it holds is not on file/);
    // the PMS line: the assumption shown apart, never as a disclosed ratio
    const pms = rowOf(tb, 'PMS_P');
    assert.match(gap(pms.cells.ratio), /^fee not disclosed: the cost section assumes 150 basis points/);
    assert.ok(Math.abs(n(pms.cells.rupees) - 3e5) < 1e-6);
    // the chart: fee by fund in rupees and basis points, the disclosed funds only
    const ch = costEvidence(f).charts[0]!;
    assert.deepEqual(ch.series.map((s) => s.points.map((p) => p.label)), [['Equity', 'FoF_US'], ['Equity', 'FoF_US']]);
  });

  test('PMS and AIF, book A: one row per strategy, the ticket test, the total and the manager chart', () => {
    const specs: FundSpec[] = [
      { key: 'PMS_A', cr: 2.0, product: 'PMS', house: 'Alpha AMC' }, { key: 'PMS_B', cr: 0.4, product: 'PMS', house: 'Beta AMC' },
      { key: 'AIF_C', cr: 3.0, product: 'AIF', house: 'Gamma' }, { key: 'AIF_D', cr: 0.8, product: 'AIF', house: 'Delta' }, { key: 'EqA', cr: 73.8 },
    ];
    const ev = alternatesEvidence(book(specs));
    const tb = ev.tables[0]!;
    wellFormed(tb);
    // PMS under Rs 50 lakh and AIF under Rs 1 Cr are under the ticket: PMS_B (0.4) and AIF_D (0.8)
    assert.deepEqual(tb.rows.filter((r) => r.kind !== 'total').map((r) => [t(r.cells.line), t(r.cells.under)]), [['AIF_C', 'no'], ['PMS_A', 'no'], ['AIF_D', 'yes'], ['PMS_B', 'yes']]);
    // 2.0 + 0.4 + 3.0 + 0.8 = 6.2 Cr of the 80 Cr book = 7.75%
    const total = tb.rows.find((r) => r.kind === 'total')!;
    assert.ok(Math.abs(n(total.cells.value) - 6.2) < 1e-9);
    assert.ok(Math.abs(n(total.cells.share) - 0.0775) < 1e-9);
    assert.deepEqual(ev.charts[0]!.series[1]!.points.map((p) => p.label), ['Gamma', 'Alpha AMC', 'Delta', 'Beta AMC']);
  });
});

const pageWith = (heading: string, texts: Array<{ text: string; names?: string[] }>): Stage2Page => ({
  id: 'alternates', purpose: '', classOf: {}, supports: [], evidence: { tables: [], charts: [] },
  text: { title: 'PMS and AIF', sections: [{ heading, items: texts.map((x) => ({ text: x.text, findingIds: [], evidence: [], links: [], names: x.names ?? [] })) }] },
});
const rules = (p: Stage2Page): string[] => lintStage2Pages([p]).map((l) => l.finding.rule);

describe('round 4 wording lints', () => {
  test('one amount once in an item, in any unit (sweep-1\'s "Rs 0.68 Cr a line" and "Rs 67.7 lakh a line")', () => {
    assert.ok(rules(pageWith('Needs attention', [{ text: 'Six strategies hold Rs 4.06 Cr between them, Rs 0.68 Cr a line on average. At about Rs 67.7 lakh a line, none moves the portfolio.' }])).includes('same amount twice'));
    assert.deepEqual(amountsOf('Rs 0.68 Cr and Rs 67.7 lakh').map((a) => [Math.round(a.lo), Math.round(a.hi)]), [[67.5e5, 68.5e5], [67.65e5, 67.75e5]]);
    assert.ok(!rules(pageWith('Needs attention', [{ text: 'Six strategies hold Rs 4.06 Cr between them, Rs 0.68 Cr a line on average.' }])).includes('same amount twice'));
  });
  test('a holding named once in an item', () => {
    assert.ok(rules(pageWith('To confirm', [{ text: 'Through Fund One and Fund Two, Rs 2.04 Cr pays two layers of cost. The ratios beneath Fund One and Fund Two are not on file, so their cost is to be confirmed.', names: ['Fund One', 'Fund Two'] }])).includes('name repeated'));
  });
  test('a small rupee amount is rounded after "about"', () => {
    assert.ok(rules(pageWith('For information', [{ text: 'The part beyond the band costs Rs 31,829 for a rise of 100 basis points.' }])).includes('small rupees unrounded'));
    assert.ok(!rules(pageWith('For information', [{ text: 'The part beyond the band costs about Rs 32,000 for a rise of 100 basis points.' }])).includes('small rupees unrounded'));
    assert.deepEqual([31829, 39405, 10961, 4567, 150000, 99999].map(houseRupees), [32000, 39000, 11000, 4600, 150000, 100000]);
  });
  test('no pointer, at most four sentences of the page\'s own, "Nothing to report" alone', () => {
    assert.ok(rules(pageWith('Needs attention', [{ text: 'Two observations of this page, worth Rs 2.00 Cr, are set out on Portfolio observations.' }])).includes('pointer'));
    assert.ok(rules(pageWith('Needs attention', [{ text: 'Rs 1.00 Cr is one. Rs 2.00 Cr is two. Rs 3.00 Cr is three. Rs 4.00 Cr is four. Rs 5.00 Cr is five.' }])).includes('page sentences'));
    const p = pageWith('Nothing to report', [{ text: 'Nothing to report on the Rs 1.00 Cr held.' }]);
    p.text.sections.push({ heading: 'For information', items: [{ text: 'Rs 2.00 Cr is held apart.', findingIds: [], evidence: [], links: [], names: [] }] });
    assert.ok(rules(p).includes('nothing to report'));
  });
});
