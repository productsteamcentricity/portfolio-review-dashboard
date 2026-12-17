// covers: D214 D-029 M9 (ticket item 3: the insight rules)
// W-187 item 3: each live insight rule (index.html 08_exporters INS) on hand-made view-models, at and around its thresholds,
// and the Review Only cut. Known answers by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { amcInsight, assetInsight, equityInsight, overlapInsight } from '../../../app/src/views/insights.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';

const disp = (text: string, marker: string | null = null) => ({ text, marker, footnoteStatus: null, negative: false });
const fig = (v: number, text = `${v.toFixed(2)}%`, marker: string | null = null) => ({ key: 'k', value: { kind: 'value' as const, v }, shown: { kind: 'value' as const, v }, display: disp(text, marker), notes: [] });
const pie = (slices: Array<[string, number]>) => ({ charts: { asset: { slices: slices.map(([category, v]) => ({ category, colour: '#000000', pct: fig(v), label: null })) } } }) as never;
const caps = (rows: Array<[string, number, string | null]>) => ({ marketCap: { rows: rows.map(([label, v, m]) => ({ label, pct: fig(v, `${v.toFixed(2)}%`, m) })) } }) as never;
const LONG_DASH = /[–—]/;

describe('asset (C-08): the risk profile bands 85, 60, 40 on the equity share', () => {
  const cases: Array<[number, string]> = [[85, 'an aggressive'], [84.99, 'a growth-oriented'], [60, 'a growth-oriented'], [59.99, 'a balanced'], [40, 'a balanced'], [39.99, 'a conservative'], [0, 'a conservative']];
  for (const [eq, words] of cases) {
    test(`equity ${eq}%: ${words}`, () => {
      const s = assetInsight(pie([['Equity', eq], ['Debt', 100 - eq]]), null)!;
      assert.equal(s, `The portfolio reflects ${words} risk profile, with ${eq.toFixed(2)}% equity, ${(100 - eq).toFixed(2)}% debt.`);
    });
  }
  test('every class whose name says equity counts (live /equity/i); a name of more than one capital keeps its case', () => {
    const s = assetInsight(pie([['Equity', 50], ['Global Equity', 10], ['REITs/InvITs', 40]]), null)!;
    assert.equal(s, 'The portfolio reflects a growth-oriented risk profile, with 50.00% equity, 10.00% Global Equity, 40.00% REITs/InvITs.');
  });
  test('the market-cap mix of the equity looked through; a partial share said once in words', () => {
    const full = assetInsight(pie([['Equity', 100]]), caps([['Large Cap', 60, null], ['Mid Cap', 25, null], ['Small Cap', 15, null]]))!;
    assert.equal(full, 'The portfolio reflects an aggressive risk profile, with 100.00% equity. Market-cap mix: Large 60.00%, Mid 25.00%, Small 15.00%.');
    const part = assetInsight(pie([['Equity', 100]]), caps([['Large Cap', 60, 'p'], ['Others', 40, 'p']]))!;
    assert.ok(part.endsWith('Market-cap mix (partial coverage): Large 60.00%, Others 40.00%.'), part);
  });
  test('no slice, or a slice without a figure: no sentence (never a guessed figure)', () => {
    assert.equal(assetInsight(pie([]), null), null);
    const p = pie([['Equity', 50]]) as unknown as { charts: { asset: { slices: Array<{ pct: { display: { text: string } } }> } } };
    p.charts.asset.slices[0]!.pct.display.text = MISSING_MARKER;
    assert.equal(assetInsight(p as never, null), null);
  });
});

describe('amc (C-11): the live branches, the cap tested only', () => {
  const row = (kind: 'house' | 'not-given', name: string, v: number, above = false, n = 1) => ({ key: name, kind, name, holdingCount: n, cr: fig(v), pct: fig(v), capStatus: kind === 'house' ? (above ? 'above' : 'within') : null, capText: null });
  const vm = (rows: ReturnType<typeof row>[], tested = true) => ({ cap: { tested, pct: tested ? 20 : null, text: tested ? '20.00%' : null }, breachNames: tested ? rows.filter((r) => r.capStatus === 'above').map((r) => r.name) : null, rows }) as never;
  const ng = (capSafe: boolean | null) => ({ capPct: 20, notGiven: { holdingIds: [], cr: { kind: 'value', v: 1 }, pct: { kind: 'value', v: 1 }, capSafe } }) as never;
  const none = { capPct: 20, notGiven: null } as never;
  test('one breach, two breaches; the action sentence in Review with Rebalancing only', () => {
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 20.01, true), row('house', 'Beta', 20)]), 'RO'), 'Alpha (20.01%) breaches the 20.00% per-AMC cap.');
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 30, true), row('house', 'Beta', 25, true)]), 'RB'),
      'Alpha (30.00%), Beta (25.00%) breach the 20.00% per-AMC cap. Trimming toward the cap reduces house-level concentration.');
  });
  test('exactly at the cap is within it (the view-model\'s verdict): well diversified', () => {
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 20), row('house', 'Beta', 20)]), 'RO'), 'AMC exposure is well diversified. The largest fund house is Alpha at 20.00%, within the 20.00% per-AMC cap.');
  });
  test('AMC not given: with a breach; capSafe; not capSafe; only funds without a house', () => {
    assert.equal(amcInsight(ng(false), vm([row('house', 'Alpha', 25, true), row('not-given', 'AMC not given', 5, false, 2)]), 'RO'),
      'Alpha (25.00%) breaches the 20.00% per-AMC cap. AMC not given: 5.00% of the mutual-fund book (2 holdings) has no AMC in the base file.');
    assert.equal(amcInsight(ng(true), vm([row('house', 'Alpha', 15), row('not-given', 'AMC not given', 3)]), 'RO'),
      'AMC exposure is well diversified. The largest fund house is Alpha at 15.00%, within the 20.00% per-AMC cap even if it held all 3.00% of the mutual-fund book that has no AMC in the base file (1 holding).');
    assert.equal(amcInsight(ng(false), vm([row('house', 'Alpha', 18), row('not-given', 'AMC not given', 7, false, 3)]), 'RO'),
      'The largest named fund house is Alpha at 18.00%, within the 20.00% per-AMC cap. AMC not given: 7.00% (3 holdings) has no AMC in the base file, so diversification across fund houses cannot be confirmed.');
    assert.equal(amcInsight(ng(true), vm([row('not-given', 'AMC not given', 100, false, 2)]), 'RO'),
      'None of the 2 mutual-fund holdings has an AMC in the base file (AMC not given, 100.00% of the mutual-fund book), so concentration by fund house cannot be assessed.');
  });
  test('a client or adviser scope (no cap test): no sentence', () => {
    assert.equal(amcInsight({ capPct: null, notGiven: null } as never, vm([row('house', 'Alpha', 60)], false), 'RB'), null);
  });
});

describe('equity (C-15): the largest ranked sector and the top-10 share', () => {
  const eq = (sectors: Array<[string, string, number]>, top: number, count: number, marker: string | null = null) => ({
    sectors: { rows: sectors.map(([key, label, v]) => ({ key: `lt.equity.sectors.${key}`, label, pct: fig(v, `${v.toFixed(2)}%`, marker) })) },
    topTen: { figure: fig(top, `${top.toFixed(2)}%`, marker), count, notes: [] },
  }) as never;
  test('live words with the engine\'s ranked sector (a catch-all line first in the table is not "the largest sector")', () => {
    const vm = eq([['Others', 'Others', 30], ['Bank', 'Bank', 18.15]], 24.28, 10);
    assert.equal(equityInsight(vm, 'Bank'), 'Bank is the largest sector at 18.15% of equity; the top 10 stocks account for 24.28% of the equity sleeve.');
  });
  test('fewer than ten ranked; one ranked; no sector ranked; a partial figure keeps its mark', () => {
    assert.equal(equityInsight(eq([['Bank', 'Bank', 50]], 80, 4), 'Bank'), 'Bank is the largest sector at 50.00% of equity; the top 4 stocks account for 80.00% of the equity sleeve.');
    assert.equal(equityInsight(eq([], 100, 1), null), 'The one stock ranked accounts for 100.00% of the equity sleeve.');
    assert.equal(equityInsight(eq([['Bank', 'Bank', 18.15]], 24.28, 10, 'p'), 'Bank'), 'Bank is the largest sector at 18.15% (p) of equity; the top 10 stocks account for 24.28% (p) of the equity sleeve.');
  });
});

describe('overlap (C-17): the highest pair of the matrix', () => {
  const cell = (r: number, c: number, v: number | null) => ({ key: `${r}-${c}`, kind: r === c ? 'self' : 'pair', row: r, col: c, figure: r === c || v === null ? null : fig(v), text: '' });
  const ov = (m: Array<Array<number | null>>) => ({
    unavailable: null, funds: m.map((_x, i) => ({ index: i + 10, label: `Fund ${String.fromCharCode(65 + i)}` })),
    matrix: { fundIndexes: m.map((_x, i) => i + 10), cells: m.map((row, r) => row.map((v, c) => cell(r, c, v))) },
  }) as never;
  test('the largest pair; on a tie the first in matrix order (live); the action sentence in RB only', () => {
    const m = [[100, 12, 30], [12, 100, 30], [30, 30, 100]];
    assert.equal(overlapInsight(ov(m), 'RO'), 'Highest overlap: Fund A and Fund C at 30.00%.');
    assert.equal(overlapInsight(ov(m), 'RB'), 'Highest overlap: Fund A and Fund C at 30.00%. Consolidating highly-overlapping schemes reduces duplication.');
  });
  test('every pair at 0, or no figure: "No fund pair shows material overlap." (live)', () => {
    assert.equal(overlapInsight(ov([[100, 0], [0, 100]]), 'RB'), 'No fund pair shows material overlap.');
    assert.equal(overlapInsight(ov([[100, null], [null, 100]]), 'RO'), 'No fund pair shows material overlap.');
  });
  test('no long dash in any sentence (D-029)', () => {
    for (const s of [overlapInsight(ov([[100, 5], [5, 100]]), 'RB'), assetInsight(pie([['Equity', 70], ['Debt', 30]]), null)]) assert.ok(!LONG_DASH.test(s!), s!);
  });
});
