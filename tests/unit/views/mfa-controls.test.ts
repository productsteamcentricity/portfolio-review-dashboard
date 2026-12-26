// covers: U-30 E-12 KI-053
// Section 5's MF Analysis screen (W-181): the five tiles, the age-gate line, per category the universe row (with each
// average's contributing count as its tooltip), the benchmark rows and the fund rows green or red; one click on a fund's
// Rationale opens its rationale in place under the row (paragraphs, the verdict, the footer) and a second click closes it;
// a book without an equity fund prints the live tab's two lines. Invented names; figures as in
// tests/exports/pptx/c19-mf-analysis.test.ts (Kappa 6 of 7, "strong overall profile").

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { mfAnalysis, type MfRiskTable } from '../../../app/src/engine/mf-analysis.ts';
import { buildMfaVM, COLS, type MfaVM } from '../../../app/src/views/mfa-vm.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's5-mf-analysis.tsx');
let n = 0;
function h(name: string, cmv: number, cat = 'Flexi Cap Fund'): Holding {
  n++;
  return {
    id: `h${n}` as HoldingId, instrumentName: name, categoryLabel: cat, assetClass: 'Equity', productLabel: 'Mutual Funds', product: 'Mutual Funds',
    inclusion: { status: 'included' }, cmv: { kind: 'value', v: cmv, unit: 'crore' },
    instrument: { productClass: 'MF', nameKey: name, vendorKey: name, resolution: { method: 'name-match', confidence: 'exact' } },
  } as unknown as Holding;
}
const RISK: MfRiskTable = {
  'Kappa Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 0.9, sd: 12, alpha: 2, sortino: 1.5, sharpe: 1.0, corr: 0.95, ir: 0.5, dc: 85, r3y: 0.15 },
  'Lambda Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 1.1, sd: 14, alpha: 0, sortino: 1.0, sharpe: 0.6, corr: 0.92, ir: 0.1, dc: 105, r3y: 0.11 },
  'Mu Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 1.0, sd: 13, alpha: 1, sortino: 1.2, sharpe: 0.8, corr: 0.9, ir: null, dc: 95, r3y: null },
  'Nu Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 0.8, sd: 11, alpha: 3, sortino: 2.0, sharpe: 1.2, corr: 0.88, ir: 0.9, dc: 80, r3y: 0.20 },
};
const INCEPTION = { 'Kappa Flexi Cap Fund-Reg(G)': { inception: '2015-01-01' }, 'Lambda Flexi Cap Fund-Reg(G)': { inception: '2016-01-01' }, 'Nu Flexi Cap Fund-Reg(G)': { inception: '2023-06-01' } };
const vmOf = (hs: Holding[]): MfaVM => buildMfaVM(mfAnalysis({ holdings: hs, risk: RISK, benchmarks: { 'Nifty 500 - TRI': { sd: 14.47, sortino: 0.74, sharpe: 0.59, r3y: 0.160727 } }, inception: INCEPTION, riskDate: '30 Nov 2026' }), { unit: 'crore', asOn: '30 Sep 2026' });

type V = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
function find(node: unknown, pass: (p: Record<string, unknown>, v: V) => boolean, out: V[] = []): V[] {
  if (Array.isArray(node)) { for (const c of node) find(c, pass, out); return out; }
  if (!node || typeof node !== 'object' || !('props' in node)) return out;
  const v = node as V;
  if (typeof v.type === 'function') return find((v.type as (p: unknown) => unknown)(v.props), pass, out);
  if (pass(v.props, v)) out.push(v);
  return find(v.props.children, pass, out);
}
function text(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  const v = node as V;
  if (typeof v.type === 'function') return text((v.type as (p: unknown) => unknown)(v.props));
  return text(v.props.children);
}

describe('W-181: the MF Analysis screen', () => {
  test('tiles, age line, the universe tooltips and the green and red cells', async () => {
    const MfaBlock = (await loadTsx(FILE))['MfaBlock'] as (p: unknown) => unknown;
    const vm = vmOf([h('Kappa Flexi Cap Fund-Reg(G)', 0.6), h('Lambda Flexi Cap Fund-Reg(G)', 0.4), h('Nu Flexi Cap Fund-Reg(G)', 0.2)]);
    const tree = MfaBlock({ vm, open: null, toggle: () => {} });
    const tiles = find(tree, (p) => typeof p['data-key'] === 'string' && (p['data-key'] as string).startsWith('mfa-kpi-')).map((v) => text(v));
    assert.deepEqual(tiles, ['Equity MF Funds3', 'Total CMV₹1.20 Cr', 'Categories1', 'With Risk Data2', 'With 3Y Rolling2']);
    assert.ok(text(tree).includes('1 fund launched less than 5 years ago: risk ratios and rolling returns not shown.'));
    const heads = find(tree, (_p, v) => v.type === 'th' && (_p['scope'] as string) === 'col').map((v) => text(v));
    assert.deepEqual(heads, [...COLS]);
    const uni = find(tree, (p) => p['class'] === 'mfa-uni')[0]!;
    const titles = find(uni, (_p, v) => v.type === 'td' && typeof _p['title'] === 'string').map((v) => v.props['title']);
    assert.ok(titles.includes('3 of 4 active funds contributed') && titles.includes('4 of 4 active funds contributed'), JSON.stringify(titles));
    const kappa = find(tree, (p) => p['data-key'] === 'mfa-row-f1')[0]!;
    const cls = find(kappa, (_p, v) => v.type === 'td').map((v) => v.props['class']);
    // CMV, Wt %, then beta..r3y: Kappa beats every average but IR (0.50, equal to the average: no colour) and the 3Y
    // rolling return (15.00% under 15.33%); correlation is never coloured
    assert.deepEqual(cls.slice(0, 11), ['num', 'num', 'num mfa-g', 'num mfa-g', 'num mfa-g', 'num mfa-g', 'num mfa-g', 'num', 'num', 'num mfa-g', 'num mfa-r']);
    assert.equal(find(tree, (p) => p['class'] === 'mfa-rat-row').length, 0, 'no rationale open');
  });

  test('one click opens the rationale under its row, a second closes it', async () => {
    const MfaBlock = (await loadTsx(FILE))['MfaBlock'] as (p: unknown) => unknown;
    const vm = vmOf([h('Kappa Flexi Cap Fund-Reg(G)', 0.6), h('Lambda Flexi Cap Fund-Reg(G)', 0.4)]);
    let open: string | null = null;
    const toggle = (k: string): void => { open = open === k ? null : k; };
    const button = (): V => find(find(MfaBlock({ vm, open, toggle }), (p) => p['data-key'] === 'mfa-row-f1')[0], (_p, v) => v.type === 'button')[0]!;
    assert.equal(button().props['aria-expanded'], false);
    (button().props['onClick'] as () => void)();
    assert.equal(open, 'f1');
    const tree = MfaBlock({ vm, open, toggle });
    const rat = text(find(tree, (p) => p['data-key'] === 'mfa-rat-f1')[0]);
    assert.ok(rat.startsWith('Flexi Cap Fund (Flexi Cap) · CMV 0.60 Cr.'), rat);
    for (const head of ['Volatility & Risk', 'Risk-Adjusted Performance', '3-Year Rolling Return', 'Benchmark Correlation', 'Overall Assessment']) assert.ok(rat.includes(head), head);
    assert.ok(rat.includes('presents a strong overall profile within the Flexi Cap category (6 metrics better than the universe average, 1 worse)'), rat);
    assert.ok(rat.includes('Against the Nifty 500 - TRI benchmark (16.07%), the fund underperforms by 1.07%'), rat);
    assert.ok(rat.endsWith('Analysis based on 30 Nov 2026 Risk Ratios data & 3Y rolling returns computed from NAV data (30 Nov 2021–30 Nov 2026). For informational use only.'), rat);
    assert.equal(find(tree, (p) => p['class'] === 'mfa-verdict mfa-verdict-strong').length, 1);
    assert.equal(button().props['aria-expanded'], true);
    (button().props['onClick'] as () => void)();
    assert.equal(open, null);
  });

  test('no equity mutual fund: the live tab\'s two lines', async () => {
    const MfaBlock = (await loadTsx(FILE))['MfaBlock'] as (p: unknown) => unknown;
    const vm = vmOf([h('Kappa Liquid Fund-Reg(G)', 1, 'Liquid Fund')]);
    assert.equal(text(find(MfaBlock({ vm, open: null, toggle: () => {} }), (p) => p['id'] === 'mfa-absent')[0]), 'No Equity Mutual Fund rows found. Criteria: Asset = Equity · Product = Mutual Fund/MF · Non-equity categories excluded.');
  });
});
