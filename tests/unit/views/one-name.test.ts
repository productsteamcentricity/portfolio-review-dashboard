// covers: CR-0020 D239 D-026 KI-001 insights page text
// W-340 (CR-0088): one name for one fund on the CIO pages and the cost lines, as the sentences say it (schemeName). Invented names.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { oneNamePage1, oneNamePage2 } from '../../../app/src/views/one-name.ts';
import type { CioEvidenceVM, CioPage1VM, CioPage2VM } from '../../../app/src/views/cio-pages-vm.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { fundName } from '../../../app/src/insights/language/format.ts';

const ALPHA = 'Alpha Large Cap Fund Growth', BETA = 'Beta Flexi Cap Fund Growth';
const factsOf = (...labels: string[]) => ({ funds: labels.map((label) => ({ label })), holdings: labels.map((name) => ({ name })) }) as unknown as PortfolioFacts;
const page2 = (...names: string[]) => ({ mode: 'page', opening: `${names[0]} leads.`, lines: [{ heading: 'Overlap', text: `The closest pair, ${names[0]} and ${names[1]}, shares 40%.` }], funds: names.map((label) => ({ label, value: 'Rs 1.00 Cr' })), pairs: [{ a: names[0], b: names[1], overlap: '40%' }] }) as unknown as CioPage2VM;
const evidence = (a: string, b: string) => ({
  funds: [{ label: a, value: 'Rs 1.00 Cr' }], pairs: [{ a, b }], companies: [{ label: 'Gamma Ltd', routes: `${a} Rs 0.10 Cr; ${b} Rs 0.20 Cr` }],
  contributions: [{ fund: b }], fundCells: [{ label: a, valueCr: 1 }], figures: [{ label: `Overlap of ${a} and ${b}`, value: '40%' }], cells: [{ label: a, value: 40 }],
}) as unknown as CioEvidenceVM;

describe('W-340: a fund has one name', () => {
  const now = [fundName(ALPHA), fundName(BETA)] as const;
  test('the view-model\'s shorter names are read as the sentences say them; figures are untouched', () => {
    assert.deepEqual(now, [ALPHA, BETA], 'today one ending is not taken off these names');
    const p = oneNamePage2(factsOf(ALPHA, BETA), page2(...now)) as Extract<CioPage2VM, { mode: 'page' }>;
    assert.deepEqual([p.funds.map((f) => f.label), p.pairs[0], p.funds[0]!.value], [['Alpha Large Cap', 'Beta Flexi Cap'], { a: 'Alpha Large Cap', b: 'Beta Flexi Cap', overlap: '40%' }, 'Rs 1.00 Cr']);
    assert.deepEqual([p.opening, p.lines[0]!.text], ['Alpha Large Cap leads.', 'The closest pair, Alpha Large Cap and Beta Flexi Cap, shares 40%.']);
    const e = oneNamePage1(factsOf(ALPHA, BETA), { sections: [{ items: [{ key: 'k', evidence: evidence(...now) }] }] } as unknown as CioPage1VM)!.sections[0]!.items[0]!.evidence;
    assert.doesNotMatch(JSON.stringify(e), /Fund Growth/);
    assert.equal(e.companies[0]!.routes, 'Alpha Large Cap Rs 0.10 Cr; Beta Flexi Cap Rs 0.20 Cr');
    assert.equal(e.figures[0]!.label, 'Overlap of Alpha Large Cap and Beta Flexi Cap');
  });
  test('two plans that would read the same stay told apart', () => {
    const dir = 'Alpha Large Cap Fund-Dir(G)';
    const p = oneNamePage2(factsOf(ALPHA, dir), page2(fundName(ALPHA), fundName(dir))) as Extract<CioPage2VM, { mode: 'page' }>;
    assert.deepEqual(p.funds.map((f) => f.label), [ALPHA, 'Alpha Large Cap']);
  });
});
