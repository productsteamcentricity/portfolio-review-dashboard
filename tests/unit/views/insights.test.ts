// covers: D214 D-029 M9 (ticket item 3: the insight rules)
// W-187 item 3: each live insight rule (index.html 08_exporters INS) on hand-made view-models, at and around its thresholds,
// and the Review Only cut. Known answers by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { amcInsight, assetInsight, equityInsight, overlapInsight } from '../../../app/src/views/insights.ts';
import { deckAssetInsight } from '../../../app/src/commentary/insight-lines.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';

const disp = (text: string, marker: string | null = null) => ({ text, marker, footnoteStatus: null, negative: false });
const fig = (v: number, text = `${v.toFixed(2)}%`, marker: string | null = null) => ({ key: 'k', value: { kind: 'value' as const, v }, shown: { kind: 'value' as const, v }, display: disp(text, marker), notes: [] });
const pie = (slices: Array<[string, number]>) => ({ charts: { asset: { slices: slices.map(([category, v]) => ({ category, colour: '#000000', pct: fig(v), label: null })) } } }) as never;
const caps = (rows: Array<[string, number, string | null]>) => ({ marketCap: { rows: rows.map(([label, v, m]) => ({ label, pct: fig(v, `${v.toFixed(2)}%`, m) })) } }) as never;
const LONG_DASH = /[–—]/;

describe('asset (C-08): the profile the analyst chose, never one read off the equity share (CR-0037)', () => {
  test('no profile chosen: the mix alone at any equity share; a chosen one is named, whatever the mix', () => {
    for (const eq of [100, 85, 60, 40, 0]) {
      const p = pie([['Equity', eq], ['Debt', 100 - eq]]);
      // CR-0041: the class at half of the value or more is the one the portfolio leans on
      const [top, other, a, b] = eq >= 50 ? ['equity', 'debt', eq, 100 - eq] as const : ['debt', 'equity', 100 - eq, eq] as const;
      const said = `the portfolio leans on ${top}, at ${a.toFixed(2)}% of its value; ${other} is ${b.toFixed(2)}%.`;
      assert.equal(assetInsight(p, null, null), `T${said.slice(1)}`);
      assert.equal(assetInsight(p, null, 'Growth'), `Reviewed against the Growth risk profile, ${said}`);
    }
  });
  test('a class name of more than one capital keeps its case', () => {
    assert.equal(assetInsight(pie([['Equity', 50], ['Global Equity', 10], ['REITs/InvITs', 40]]), null, null), 'The portfolio leans on equity, at 50.00% of its value; REITs/InvITs is 40.00% and Global Equity 10.00%.');
  });
  test('what is not classified is a part of the portfolio, not a class: on the screen and in the deck\'s line (CR-0068)', () => {
    const at = (e: number, u: number) => pie([['Equity', e], ['Debt', 100 - e - u], ['Not classified', u]]);
    assert.equal(assetInsight(at(55, 30), null, null), 'The portfolio leans on equity, at 55.00% of its value; the part not classified is 30.00% and debt 15.00%.');
    assert.equal(assetInsight(at(30, 60), null, null), '60.00% of the portfolio is not classified; equity is 30.00% and debt 10.00%.');
    assert.equal(assetInsight(at(30, 45), null, 'Growth'), 'Reviewed against the Growth risk profile, no asset class holds half of the portfolio: the part not classified is 45.00%, equity 30.00% and debt 25.00%.');
    assert.equal(deckAssetInsight(at(55, 30), null, null), 'The portfolio leans on equity; the part not classified is next.');
    assert.equal(deckAssetInsight(at(45, 30), null, null), 'No asset class holds half of the portfolio; equity is the largest and the part not classified the next.');
    assert.equal(deckAssetInsight(at(70, 5), null, null), 'The portfolio leans on equity; debt is the next largest class.');
  });
  test('where it is the largest part the deck\'s line ranks the classes without it (CR-0068)', () => {
    const line = (...parts: Array<[string, number]>) => deckAssetInsight(pie(parts), null, null);
    assert.equal(line(['Equity', 25], ['Debt', 15], ['Not classified', 60]), 'More than half of the portfolio is not classified; equity is the largest class.');
    assert.equal(line(['Equity', 30], ['Debt', 25], ['Not classified', 45]), 'A part of the portfolio is not classified; equity is the largest class and debt the next.');
    assert.equal(line(['Equity', 20], ['Debt', 30], ['Not classified', 50]), 'Half of the portfolio is not classified; debt is the largest class.');
    assert.equal(line(['Equity', 12], ['Not classified', 88]), 'More than half of the portfolio is not classified; the rest is equity.');
    assert.equal(line(['Not classified', 100]), 'The portfolio is not classified by asset class.');
    // level with a class it is not the largest part
    assert.equal(line(['Equity', 50], ['Not classified', 50]), 'The portfolio leans on equity; the part not classified is next.');
  });
  test('no class at half of the value: none is said to lead', () => {
    assert.equal(assetInsight(pie([['Equity', 49.99], ['Debt', 30], ['Hybrid', 20.01]]), null, null), 'No asset class holds half of the portfolio: equity is 49.99%, debt 30.00% and hybrid 20.01%.');
  });
  test('the market-cap mix of the equity looked through; a partial share said once in words', () => {
    const full = assetInsight(pie([['Equity', 100]]), caps([['Large Cap', 60, null], ['Mid Cap', 25, null], ['Small Cap', 15, null]]), null)!;
    assert.equal(full, 'The portfolio leans on equity, at 100.00% of its value. Within the equity, large caps are 60.00%, mid caps 25.00% and small caps 15.00%.');
    const part = assetInsight(pie([['Equity', 100]]), caps([['Large Cap', 60, 'p'], ['Others', 40, 'p']]), null)!;
    assert.ok(part.endsWith('Within the equity (partial coverage), large caps are 60.00% and others 40.00%.'), part);
  });
  test('no slice, or a slice without a figure: no sentence (never a guessed figure)', () => {
    assert.equal(assetInsight(pie([]), null, null), null);
    const p = pie([['Equity', 50]]) as unknown as { charts: { asset: { slices: Array<{ pct: { display: { text: string } } }> } } };
    p.charts.asset.slices[0]!.pct.display.text = MISSING_MARKER;
    assert.equal(assetInsight(p as never, null, null), null);
  });
});

describe('amc (C-11): the live branches, the cap tested only', () => {
  const row = (kind: 'house' | 'not-given', name: string, v: number, above = false, n = 1) => ({ key: name, kind, name, holdingCount: n, cr: fig(v), pct: fig(v), capStatus: kind === 'house' ? (above ? 'above' : 'within') : null, capText: null });
  const vm = (rows: ReturnType<typeof row>[], tested = true) => ({ cap: { tested, pct: tested ? 20 : null, text: tested ? '20.00%' : null }, breachNames: tested ? rows.filter((r) => r.capStatus === 'above').map((r) => r.name) : null, rows }) as never;
  const ng = (capSafe: boolean | null) => ({ capPct: 20, notGiven: { holdingIds: [], cr: { kind: 'value', v: 1 }, pct: { kind: 'value', v: 1 }, capSafe } }) as never;
  const none = { capPct: 20, notGiven: null } as never;
  test('one breach, two breaches; the action sentence in Review with Rebalancing only', () => {
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 20.01, true), row('house', 'Beta', 20)]), 'RO'), 'Alpha (20.01%) is above the 20.00% cap for one fund house.');
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 30, true), row('house', 'Beta', 25, true)]), 'RB'),
      'Alpha (30.00%) and Beta (25.00%) are each above the 20.00% cap for one fund house. New money placed with other houses would bring them down without a forced exit.');
  });
  test('exactly at the cap is within it (the view-model\'s verdict)', () => {
    assert.equal(amcInsight(none, vm([row('house', 'Alpha', 20), row('house', 'Beta', 20)]), 'RO'), 'No fund house is above the 20.00% cap. The largest, Alpha, runs 20.00% of the mutual fund book.');
  });
  test('AMC not given: with a breach; capSafe; not capSafe; only funds without a house', () => {
    assert.equal(amcInsight(ng(false), vm([row('house', 'Alpha', 25, true), row('not-given', 'AMC not given', 5, false, 2)]), 'RO'),
      'Alpha (25.00%) is above the 20.00% cap for one fund house. A further 5.00% of the mutual fund book (2 holdings) names no fund house.');
    assert.equal(amcInsight(ng(true), vm([row('house', 'Alpha', 15), row('not-given', 'AMC not given', 3)]), 'RO'),
      'No fund house is above the 20.00% cap. The largest, Alpha, runs 15.00% of the mutual fund book, and would stay inside the cap even with all 3.00% of the book that names no house (1 holding).');
    assert.equal(amcInsight(ng(false), vm([row('house', 'Alpha', 18), row('not-given', 'AMC not given', 7, false, 3)]), 'RO'),
      'The largest named fund house, Alpha, runs 18.00% of the mutual fund book, inside the 20.00% cap. The house of a further 7.00% (3 holdings) is not known, so the spread across houses cannot be confirmed.');
    assert.equal(amcInsight(ng(true), vm([row('not-given', 'AMC not given', 100, false, 2)]), 'RO'),
      'None of the 2 mutual fund holdings names its fund house (100.00% of the mutual fund book), so concentration by house cannot be assessed.');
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
    const vm = eq([['Others', 'Others', 30], ['Bank', 'Bank', 18.40]], 24.60, 10);
    assert.equal(equityInsight(vm, 'Bank'), 'Bank is the largest sector, at 18.40% of the equity, and the ten largest stocks are 24.60% of it.');
  });
  test('fewer than ten ranked; one ranked; no sector ranked; a partial figure keeps its mark', () => {
    assert.equal(equityInsight(eq([['Bank', 'Bank', 50]], 80, 4), 'Bank'), 'Bank is the largest sector, at 50.00% of the equity, and the 4 largest stocks are 80.00% of it.');
    assert.equal(equityInsight(eq([], 100, 1), null), 'The one stock ranked is 100.00% of the equity.');
    assert.equal(equityInsight(eq([['Bank', 'Bank', 18.40]], 24.60, 10, 'p'), 'Bank'), 'Bank is the largest sector, at 18.40% (p) of the equity, and the ten largest stocks are 24.60% (p) of it.');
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
    assert.equal(overlapInsight(ov(m), 'RB'), 'Highest overlap: Fund A and Fund C at 30.00%.', 'CR-0041: under half of the holdings, no fund stands in for the other');
    const half = [[100, 50], [50, 100]];
    assert.equal(overlapInsight(ov(half), 'RB'), 'Highest overlap: Fund A and Fund B at 50.00%. Keeping one of the two would lose little variety.');
    assert.equal(overlapInsight(ov(half), 'RO'), 'Highest overlap: Fund A and Fund B at 50.00%.');
  });
  test('every pair at 0, or no figure: "No fund pair shows material overlap." (live)', () => {
    assert.equal(overlapInsight(ov([[100, 0], [0, 100]]), 'RB'), 'No fund pair shows material overlap.');
    assert.equal(overlapInsight(ov([[100, null], [null, 100]]), 'RO'), 'No fund pair shows material overlap.');
  });
  test('no long dash in any sentence (D-029)', () => {
    for (const s of [overlapInsight(ov([[100, 5], [5, 100]]), 'RB'), assetInsight(pie([['Equity', 70], ['Debt', 30]]), null, null)]) assert.ok(!LONG_DASH.test(s!), s!);
  });
});
