// covers: PERF-06 AC-20
// CR-0064 (D477): one category, one row, whatever spelling the portfolio file or the fund list gives it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { AssetAllocation } from '../../../app/src/model/review.ts';
import { resolveRRCat } from '../../../app/src/engine/mf-analysis.ts';
import { fundCategory, LISTED_CATEGORIES } from '../../../app/src/views/fund-category.ts';
import { weightedAnalytics } from '../../../app/src/views/weighted-analytics.ts';
import { DECK_BOOKS } from '../../fixtures/deck-books.ts';

const block = (b: string): Record<string, { sheet?: string; cat?: string }> => JSON.parse(readFileSync(new URL(`../../../data/refdata/${b}.json`, import.meta.url), 'utf8'));
const sheets = [...new Set(['MF_PERF', 'MF_PERF_DIRECT'].flatMap((b) => Object.values(block(b)).flatMap((r) => (typeof r?.sheet === 'string' && r.sheet.trim() !== '' ? [r.sheet] : []))))];
const risk = [...new Set(Object.values(block('MF_RISK')).flatMap((r) => (typeof r?.cat === 'string' && r.cat.trim() !== '' ? [r.cat.trim()] : [])))];
const files = [...new Set(DECK_BOOKS.flatMap((b) => b().book).flatMap((r) => (/mutual fund/i.test(r.product) && r.cat ? [r.cat] : [])))];
/** Spellings of the other test files, and of the holdings reports the parser is written for. */
const OTHER = ['Large and Mid Cap Fund', 'Large and Mid Cap Funds', 'Large & Mid Cap Funds', 'LARGE & MID CAP FUND', 'Sectoral / Thematic', 'Sectoral/Thematic', 'Sector / Thematic', 'Thematic Funds', 'Index Funds', 'Index Fund / ETF',
  'ELSS Tax Saver Fund', 'Banking & PSU Fund', 'Banking and PSU Funds', 'Floating Rate Fund', 'Short Duration Funds', 'Ultra Short Duration Fund', 'Corporate Bond Funds', 'Dynamic Bond Fund', 'Contra Funds', 'Value Funds',
  'Conservative Hybrid Funds', 'Aggressive Hybrid Funds', 'Balanced Advantage Fund', 'Multi Asset Allocation Funds', 'Equity Savings Fund', 'Small Cap Funds'];

describe('one category, one name', () => {
  test('every text of the fund lists, the risk table, the books of the tests and the other spellings: which fall together', () => {
    const by = new Map<string, string[]>();
    for (const t of new Set([...sheets, ...risk, ...files, ...OTHER])) by.set(fundCategory(t), [...(by.get(fundCategory(t)) ?? []), t]);
    const want: Record<string, string[]> = {
      'Large & Mid Cap': ['Large & Mid Cap', 'Large and Mid Cap Fund', 'Large and Mid Cap Funds', 'LARGE & MID CAP FUND'],
      'Thematic/Sectoral': ['Sector', 'Thematic Fund', 'Thematic/Sectoral', 'Sectoral / Thematic', 'Sectoral/Thematic', 'Sector / Thematic', 'Thematic Funds'],
      ELSS: ['Equity Linked Savings Scheme', 'ELSS', 'ELSS Tax Saver Fund'], Index: ['Index', 'Index Funds', 'Index Fund / ETF'],
      'Small Cap': ['Small cap Fund', 'Small Cap', 'Small Cap Funds'], 'Banking and PSU': ['Banking and PSU Fund', 'Banking & PSU Fund', 'Banking and PSU Funds'],
      Contra: ['Contra', 'Contra Funds'], Value: ['Value Fund', 'Value', 'Value Funds'], 'Balanced Advantage': ['Balanced Advantage', 'Balanced Advantage Fund'],
    };
    for (const [name, texts] of Object.entries(want)) for (const t of texts) assert.equal(fundCategory(t), name, t);
    // no two categories of one list fall together but the two that the risk table holds as one, and one with a footnote's mark
    const lists = [...by].map(([name, ts]) => [name, ts.filter((t) => sheets.includes(t))] as const).filter(([, ts]) => ts.length > 1);
    assert.deepEqual(lists.map(([n, ts]) => [n, [...ts].sort()] as const).sort((x, y) => (x[0] < y[0] ? -1 : 1)), [['Debt Oriented', ['Debt Oriented', 'Debt Oriented34']], ['Thematic/Sectoral', ['Sector', 'Thematic Fund']]]);
    assert.deepEqual(new Set(risk.map(fundCategory)).size, risk.length, 'the risk table keeps its categories');
    // a name read again is itself, and a word that is no category name is left as it is
    for (const name of by.keys()) assert.equal(fundCategory(name), name);
    assert.equal(fundCategory('Sectoral - Banking & Financial Services'), 'Banking & Financial Services');
    assert.equal(fundCategory('Value / Contra Fund'), 'Value / Contra', 'the shared label names two sets: it is neither');
    assert.equal(fundCategory('Debt Oriented34'), 'Debt Oriented', 'the mark of a footnote in the list');
    assert.equal(fundCategory('  '), '');
    console.log(`${[...by.values()].flat().length} texts, ${by.size} categories: ${[...by].filter(([, ts]) => ts.length > 1).map(([n, ts]) => `${n} (${ts.join('; ')})`).join(' | ')}`);
  });
  test('every category of the returns lists is joined by the risk table or named here', () => {
    for (const t of sheets) assert.ok(LISTED_CATEGORIES.some((c) => fundCategory(c) === fundCategory(t)) || resolveRRCat(t, {}) !== null, t);
  });
});

describe('a held and a bought fund of one category', () => {
  const hold = (id: string, cat: string, asset = 'Equity'): Holding => ({ id, instrumentName: `Sample ${id} Fund`, product: 'Mutual Fund', assetClass: asset, categoryLabel: cat, cmv: { kind: 'value', v: 1 }, inclusion: { status: 'included' }, isin: null, instrument: null } as unknown as Holding);
  const of = (hs: Holding[]) => weightedAnalytics({ holdings: hs, performance: null, assets: { assets: [...new Set(hs.map((h) => h.assetClass))].map((a) => ({ asset: a, line: { label: a, holdingIds: hs.filter((h) => h.assetClass === a).map((h) => h.id) } })) } as unknown as AssetAllocation });
  test('one row, whichever way round they are written', () => {
    for (const [a, b, name] of [['Large and Mid Cap Fund', 'Large & Mid Cap', 'Large & Mid Cap'], ['Sectoral / Thematic', 'Sector', 'Thematic/Sectoral'], ['Banking & PSU Fund', 'Banking and PSU Fund', 'Banking and PSU']] as const) {
      const rows = of([hold('one', a), hold('two', b)]).rows.filter((r) => r.level === 'category');
      assert.deepEqual(rows.map((r) => [r.label, r.funds]), [[name, 2]]);
      assert.deepEqual(of([hold('one', a)]).rows.map((r) => r.label), of([hold('two', b)]).rows.map((r) => r.label));
    }
  });
});
