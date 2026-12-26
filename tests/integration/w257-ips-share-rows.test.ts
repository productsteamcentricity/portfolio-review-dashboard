// covers: KI-550 KI-545 CR-0033 CR-0034 U-17 E-51 CIO-E2 (tickets W257, W258)
// KI-550 (CR-0033, D274, D280; the owner's ruling "Only above is a breach"): the IPS share rows against their bands, one rule on
// both dashboards. Synthetic books of an equity fund and a liquid fund whose Equity share is each figure of a grid around the
// Balanced profile's 40-60% top; the Debt share is the rest, so the same book stands at the same distance from the bottom of its
// 40-60% band. Each runs on both dashboards whole: the new dashboard's store (section 2's IPS table, slide C-12, its CIO pages)
// and the current page (tests/parity/both-live.ts: its own UI script draws the IPS tab, its exporters write the deck with the IPS
// slide, its ENGINE.insights writes the CIO pages). The two IPS tabs and slides print the same figure and status, and the CIO
// rows and sentences on the allocation state the same verdict. A last book meets the edge as a sum of holdings that binary
// arithmetic puts a hair above it: inside on both.
// KI-545 (W-258): the allocation item prints each share beside the edge it is beyond, on the verdict's side, and never a negative
// amount; the two dashboards print the same sentences.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { runLive } from '../parity/both-live.ts';
import { createStore, cioRunOfState } from '../../app/src/ui/store.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { ER, REFS } from '../parity/cio-both.ts';
import { pagesText } from '../../app/src/insights/legacy-entry.ts';
import { ipsVMOf } from '../../app/src/views/ips-vm.ts';
import { C12_NAMES, renderC12 } from '../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { deckOf } from '../exports/pptx/sheet-deck.ts';
import { unzip } from '../helpers/unzip.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

type Pair = readonly [string, string];
/** Equity's share of the book in percent, and what the Equity and the Debt row must print (figure, status). */
const GRID: ReadonlyArray<readonly [number, Pair, Pair]> = [
  [50, ['50.00%', 'Within'], ['50.00%', 'Within']],
  [60, ['60.00%', 'Within'], ['40.00%', 'Within']],
  [60.00004, ['60.00%', 'Within'], ['40.00%', 'Within']],
  [60.0001, ['60.0001%', '+0.0001%'], ['39.9999%', '-0.0001%']],
  [60.0003, ['60.0003%', '+0.0003%'], ['39.9997%', '-0.0003%']],
  [60.004, ['60.0040%', '+0.0040%'], ['39.9960%', '-0.0040%']],
  [60.006, ['60.01%', '+0.01%'], ['39.99%', '-0.01%']],
  [60.04, ['60.04%', '+0.04%'], ['39.96%', '-0.04%']],
  [75, ['75.00%', '+15.00%'], ['25.00%', '-15.00%']],
];
const EQ = 'Aditya Birla SL Large Cap Fund-Reg(G)';
const DEBT = '360 ONE Liquid Fund-Reg(G)';
const NOV = { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number };
/** Rs 20,000 Cr, the values in whole rupees; `eq` splits the equity over folios. */
const TOTAL = 2e11;
const book = (eq: readonly number[]): Uint8Array => bookBytes(loadSheetJS(), [
  ...eq.map((mv, i) => bookRow({ name: EQ, asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv, folio: `W257-${i + 1}` })),
  bookRow({ name: DEBT, asset: 'Debt', product: 'Mutual Funds', cat: 'Liquid', mv: TOTAL - eq.reduce((a, b) => a + b, 0), folio: 'W257-D' })]);

type Side = { tab: Record<'effEq' | 'effDebt', Pair>; slide: Record<'effEq' | 'effDebt', Pair>; rows: Record<string, boolean>; cio: string; raw: number };
const NAMES = { effEq: 'Equity', effDebt: 'Debt' } as const;
const KEYS = ['effEq', 'effDebt'] as const;
const dec = new TextDecoder();
const unxml = (s: string): string => s.replace(/&apos;/g, '\'').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const both = (f: (k: 'effEq' | 'effDebt') => Pair): Record<'effEq' | 'effDebt', Pair> => ({ effEq: f('effEq'), effDebt: f('effDebt') });
/** The CIO run's IPS rows: outside their band or not. */
const breaches = (facts: Any): Record<string, boolean> => Object.fromEntries(facts.detail.ips.v.rows.map((r: Any) => [r.key, r.breach]));

async function newSide(base: Uint8Array): Promise<Side> {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'w257.xlsx', bytes: base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: NOV.day });
  const s = store.get();
  const vm = ipsVMOf({ review: s.review!, lookthrough: s.lookthrough.result, choice: s.cost, erTable: ER, profile: s.ipsProfile, overrides: s.ipsAdjust.overrides });
  const { inv } = await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
  const cells = inv.slides.flatMap((x) => x.tables.find((tb) => tb.name === C12_NAMES.table)!.rows.map((r) => r.cells.map((c) => c.text)));
  const run = cioRunOfState(s, REFS) as Any;
  assert.ok(run && !('why' in run), 'the new dashboard: the CIO run');
  const row = (k: 'effEq' | 'effDebt') => vm.rows.find((r) => r.key === k)!;
  assert.deepEqual(KEYS.map((k) => row(k).band), ['40-60%', '40-60%']);
  return {
    tab: both((k) => [row(k).actual, row(k).status]),
    slide: both((k) => { const r = cells.find((x) => x[2] === NAMES[k])!; return [r[4]!, r[5]!]; }),
    rows: breaches(run.facts), cio: pagesText(run), raw: NaN,
  };
}

async function liveSide(base: Uint8Array): Promise<Side> {
  const run = await runLive({ id: 'w257', base, asOn: NOV, family: 'Sample Family', plan: [], storage: { ips_profile_idx: '2' } });
  assert.deepEqual(run.errors, [], 'the current page: no error');
  const g = globalThis as Any;
  const tab = (k: 'effEq' | 'effDebt'): Pair => {
    const m = new RegExp(`ips-part-cell[^>]*>${NAMES[k]}</td><td class="ips-range-cell">40-60%</td><td class="ips-actual-cell">([^<]*)</td><td class="ips-dev-cell[^"]*">([^<]*)</td>`).exec(run.html['s-ips'] ?? '');
    assert.ok(m, `the current page's IPS tab draws the ${NAMES[k]} row`);
    return [unxml(m[1]!), unxml(m[2]!)];
  };
  const z = unzip(run.deck).files;
  const ips = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((x, y) => +x.match(/\d+/)![0] - +y.match(/\d+/)![0])
    .map((n) => (dec.decode(z.get(n)!).match(/<a:t>[^<]*<\/a:t>/g) ?? []).map((q) => unxml(q.slice(5, -6)))).filter((s) => /^IPS PROFILE COMPLIANCE/.test(s[0] ?? '')).flat();
  const slide = (k: 'effEq' | 'effDebt'): Pair => { const at = ips.findIndex((t, i) => t === NAMES[k] && ips[i + 1] === '40-60%'); assert.ok(at >= 0, `the current page's IPS slide has the ${NAMES[k]} row`); return [ips[at + 2]!, ips[at + 3]!]; };
  const I = g.getIPSData(run.model), cd = g.__COST_DATA;
  const out = g.ENGINE.insights.run({ model: run.model, familyModel: null, scopeKey: 'family', asOf: '2026-11-30', ref: g.REFDATA, erTable: g.MF_ER_TABLE ?? null,
    ips: { profileIdx: 2, profs: I.profs, rows: I.rows, actuals: I.actuals, schemeLine: I.snSchemeOf ?? null },
    cost: { schemes: cd.schemes, isRegular: cd.isRegular, dist: cd.dist, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: {} } });
  assert.ok(!('why' in out), `the current page's CIO run: ${JSON.stringify(out.why)}`);
  // the tab's verdict of every row, for the CIO rows of the same page
  const outside = Object.fromEntries(I.rows.map((r: Any) => { const d = I.getDeviation(I.actuals[r[4]], r[3][2], r[5]); return [r[4], d !== 'Nil' && d !== '--']; }));
  assert.deepEqual(breaches(out.facts), outside, 'the current page: its CIO rows are judged as its IPS tab judges them');
  return { tab: both(tab), slide: both(slide), rows: breaches(out.facts), cio: g.ENGINE.insights.pagesText(out), raw: I.actuals.effEq * 100 };
}

/** What the CIO pages say of the allocation: outside a band, or inside every band. */
const saysInside = (t: string): boolean => /Each asset class sits inside|keeps to the Balanced profile's bands/.test(t);
const saysOutside = (t: string): boolean => /(?:Equity|Debt) is [\d.]+% of the portfolio, Rs [\d.,]+(?: Cr| lakh)? (?:above the top|below the bottom|short of the bottom)/.test(t)
  || /(?:above the top|below the bottom|short of the bottom) of the (?:Balanced profile's )?40% to 60% band/.test(t);

/** KI-545: the item's shares of the two rows outside, at one, two or four decimals: the fewest that print them beyond the edge. */
const PRINTS: Readonly<Record<number, Pair>> = { 60.0001: ['60.0001%', '39.9999%'], 60.0003: ['60.0003%', '39.9997%'], 60.004: ['60.0040%', '39.9960%'], 60.006: ['60.01%', '39.99%'], 60.04: ['60.04%', '39.96%'], 75: ['75.0%', '25.0%'] };
/** The sentences of the CIO pages on the allocation against the bands. */
const allocation = (t: string): string[] => t.split('\n').flatMap((l) => l.split(/(?<=\.)\s+(?=[A-Z])/)).filter((s) => /40% to 60%|(?:above the top|below the bottom) of its band/.test(s));

async function check(base: Uint8Array, eq: Pair, debt: Pair, what: string): Promise<number> {
  const n = await newSide(base), l = await liveSide(base);
  const want = { effEq: eq, effDebt: debt };
  assert.deepEqual(n.tab, want, `the new dashboard's IPS table at ${what}`);
  assert.deepEqual(l.tab, want, `the current page's IPS tab at ${what}`);
  assert.deepEqual(n.slide, want, `slide C-12 at ${what}`);
  assert.deepEqual(l.slide, want, `the current page's IPS slide at ${what}`);
  const out = eq[1] !== 'Within';
  for (const [who, s] of [['new', n], ['current', l]] as const) {
    assert.deepEqual([s.rows.effEq, s.rows.effDebt], [out, debt[1] !== 'Within'], `${who}: the CIO rows at ${what}`);
    assert.equal(saysOutside(s.cio), out, `${who}: the CIO pages' sentence on the allocation at ${what}`);
    if (out) assert.ok(!saysInside(s.cio), `${who}: no sentence says inside at ${what}`);
  }
  assert.deepEqual(allocation(n.cio), allocation(l.cio), `the two dashboards say the same of the allocation at ${what}`);
  assert.ok(allocation(n.cio).length > 0);
  assert.doesNotMatch(`${n.cio}\n${l.cio}`, /Rs -/, `no negative amount at ${what}`);
  const p = PRINTS[Number.parseFloat(what)];
  assert.equal(p !== undefined, out, what);
  if (p) for (const s of [n, l]) {
    assert.ok(s.cio.includes(`Equity is ${p[0]} of the portfolio, `), `${what}: ${allocation(s.cio).join(' ')}`);
    assert.ok(s.cio.includes(`Debt is ${p[1]}, the same amount below the bottom of its band.`), `${what}: ${allocation(s.cio).join(' ')}`);
  }
  return l.raw;
}

for (const [x, eq, debt] of GRID) {
  test(`KI-550: Equity at ${x}% and Debt at the rest against 40-60%, the same verdict and print on both dashboards`, async () => {
    await check(book([Math.round(x * 2e9)]), eq, debt, `${x}%`);
  });
}

test('KI-550: an Equity share that is 60% as a sum of holdings, a hair above it in binary arithmetic, is inside on both', async () => {
  let seed = 257;
  const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let split: number[] | null = null;
  for (let i = 0; i < 5000 && split === null; i++) {
    const parts = Array.from({ length: 14 }, () => Math.round(rnd() * 8e9));
    parts.push(1.2e11 - parts.reduce((x, y) => x + y, 0));
    const eqCr = parts.reduce((t, v) => t + v / 1e7, 0);
    if ((eqCr / (eqCr + 8e10 / 1e7)) * 100 > 60) split = parts;
  }
  assert.ok(split, 'a split a hair above 60% is found');
  const raw = await check(book(split), ['60.00%', 'Within'], ['40.00%', 'Within'], 'a sum of holdings');
  assert.ok(raw > 60, `the case is exercised: the current page computes ${raw}`);
});
