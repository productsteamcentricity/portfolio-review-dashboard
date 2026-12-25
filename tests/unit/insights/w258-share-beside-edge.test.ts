// covers: KI-545 KI-562 CR-0034 CIO-E2 CIO-B7 insights: a share printed beside the edge it is judged against
// W-258: the CIO sentences print a share on the side of the edge its verdict takes, as the IPS table beside them does
// (KI-550, CR-0033: judged at four decimals of a percentage point; printed at the fewest of one, two or four decimals that show
// it beyond the edge). (1) KI-545: the asset allocation item and page 1's overall view (CIO-E2). (2) KI-562: the sector held
// through funds (CIO-B7). (3) a row the verdict puts on an edge has no distance: never a negative amount, said to be on the edge.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book } from '../../helpers/insight-facts.ts';
import { withDetail, BALANCED } from '../../helpers/insight-detail.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { IpsFacts, PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';
import { ipsDeviation } from '../../../app/src/engine/ips.ts';
import { ipsActualText } from '../../../app/src/views/ips-vm.ts';
import { clausesOf } from '../../../app/src/insights/language/clauses.ts';
import { renderSentence } from '../../../app/src/insights/language/template.ts';
import '../../../app/src/insights/language/bank/stage3-lookthrough.ts';
import { sharePctBeside } from '../../../app/src/insights/language/format.ts';

type Rows = ReadonlyArray<readonly [key: string, particulars: string, actual: number, min: number, max: number]>;
/** A book of `cr` Crore whose IPS allocation rows are given; each row's verdict is the IPS table's own (ipsDeviation). */
function facts(rows: Rows, cr = 10): PortfolioFacts {
  const f = withDetail(book([
    // eight funds of twelve companies each, no name or scheme large enough to stand above the allocation on page 1
    ...Array.from({ length: 8 }, (_, i) => ({ key: `E${i}`, cr: cr * 0.075, house: `H${i}`, companies: Array.from({ length: 12 }, (_c, j) => [`Co ${i}-${j}`, 8] as [string, number]) })),
    ...Array.from({ length: 5 }, (_, i) => ({ key: `D${i}`, cr: cr * 0.08, house: `K${i}`, cls: 'Debt', companies: null })),
  ]), { profile: BALANCED });
  const ips: IpsFacts = { profile: 'Balanced', cost: null, rows: rows.map(([key, particulars, actual, min, max]) => {
    const deviation = ipsDeviation(actual / 100, `${min}-${max}%`, 'pct')!;
    return { key, particulars, band: `${min}-${max}%`, min, max, unit: 'pct' as const, actual, why: null, breach: deviation !== 0, deviation };
  }) as IpsFacts['rows'] };
  return { ...f, detail: { ...f.detail!, ips: { kind: 'value', v: ips, unit: 'pct', prov: { sources: ['test'], method: 'test' } } } } as PortfolioFacts;
}
const equity = (x: number, cr = 10): PortfolioFacts => facts([['effEq', 'Equity', x, 40, 60], ['effDebt', 'Debt', 45, 40, 60]], cr);
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
const run = (f: PortfolioFacts) => {
  const r = runInsights(f);
  const res = r.results.find((x) => x.testId === 'CIO-E2')! as { findings: InsightFinding[] };
  return { r, x: res.findings[0]!.figures as E2Figures, text: strings([r.text.page1, r.text.page2]).join('\n'), overall: strings(r.text.page1).join('\n').split('Needs attention')[0]! };
};
/** The shares a text prints within one point of `at`, the band's own edges ("60%") left out. */
const near = (t: string, at: number): string[] => [...t.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => m[0]).filter((s) => s !== `${at}%` && Math.abs(Number(s.slice(0, -1)) - at) < 1);

describe('(1) KI-545: the allocation item prints the share on the side of its band edge the verdict takes', () => {
  // equity's share, and how the item prints it
  const CASES: ReadonlyArray<readonly [number, string]> = [[60.0001, '60.0001%'], [60.0003, '60.0003%'], [60.004, '60.0040%'], [60.006, '60.01%'], [60.04, '60.04%'], [60.06, '60.1%'], [75, '75.0%'],
    [39.9997, '39.9997%'], [39.996, '39.9960%'], [39.97, '39.97%'], [39.9, '39.9%'], [25, '25.0%']];
  for (const [x, want] of CASES) test(`equity at ${x}% against 40% to 60% prints "${want}", on page 1's overall view too`, () => {
    const { x: fig, text, overall } = run(equity(x));
    assert.equal(fig.breach, true);
    const edge = x > 60 ? 60 : 40;
    assert.ok(text.includes(`Equity is ${want} of the portfolio, `), text);
    assert.ok(overall.includes(want), overall);
    for (const s of near(text.split(/\n|(?<=\.) /).filter((t) => /\bband\b/.test(t)).join('\n'), edge)) {
      assert.equal(s, want, text);
      assert.ok(x > 60 ? Number(s.slice(0, -1)) > 60 : Number(s.slice(0, -1)) < 40, `${s} on the verdict's side`);
    }
    // the table beside it: the same share, at the same or at more decimals
    const table = Number(ipsActualText(x / 100, 'pct', '40-60%').slice(0, -1));
    assert.ok(Math.abs(table - Number(want.slice(0, -1))) < 0.0501, `${table} beside ${want}`);
  });
  test('two rows outside: each prints beside its own edge', () => {
    const { text } = run(facts([['effEq', 'Equity', 60.0003, 40, 60], ['effDebt', 'Debt', 39.9997, 40, 60]]));
    assert.match(text, /Equity is 60\.0003% of the portfolio, Rs 300 above the top of the 40% to 60% band the Balanced profile sets\. Debt is 39\.9997%, the same amount below the bottom of its band\./);
  });
  test('a band of which the profile allows none, held by less than a printed decimal, prints above nil', () => {
    const { text } = run(facts([['effEq', 'Equity', 50, 40, 60], ['commodity', 'Commodities', 0.004, 0, 0]]));
    assert.match(text, /Commodities are 0\.0040% of the portfolio, /);
  });
  test('every sentence of the item that prints a row outside its band prints it beside the edge', () => {
    const set = clausesOf('CIO-E2' as never) as unknown as { claim: Array<{ id: string; sentences: string[] }> };
    const out = set.claim.filter((c) => c.id.startsWith('e2.c.')).flatMap((c) => c.sentences);
    assert.ok(out.length >= 10);
    for (const s of out) assert.doesNotMatch(s, /\{sharepct:pct2?\}/, s);
  });
});

describe('(2) KI-562: a sector held through the funds prints its share above the limit it is above', () => {
  const view = { company: false, sector: true, label: 'Banks', cr: 3.5, active: 0.8, products: 4, pw: 'products', direct: null, nl: null, names: ['Banks'], profile: true, pctP: 20, floor: 35 };
  type Set = Record<'claim' | 'evidence', Array<{ id: string; sentences: string[] }>>;
  const say = (id: string, v: object): string => {
    const set = clausesOf('CIO-B7' as never) as unknown as Set;
    return renderSentence([...set.claim, ...set.evidence].find((c) => c.id === id)!.sentences[0]!, v, { items: {}, names: ['Banks'] })!.text;
  };
  for (const [pctE, want] of [[35.0001, '35.0001%'], [35.004, '35.0040%'], [35.02, '35.02%'], [35.06, '35.1%'], [41, '41.0%']] as const) test(`${pctE}% of the equity beside a limit of 35.0%`, () => {
    for (const id of ['b7.c.sec', 'b7.c.sec2']) assert.ok(say(id, { ...view, pctE }).includes(`${want} of the equity net of hedges`), say(id, { ...view, pctE }));
    assert.match(say('b7.e.floor', { ...view, pctE }), /limit for one sector is 35\.0% of the equity/);
  });
});

describe('(3) a row on its edge by the verdict has no distance, and no amount is negative', () => {
  for (const [x, edge, cr] of [[60.00004, 'top', 10], [60.00004, 'top', 1000], [39.99996, 'bottom', 10], [60, 'top', 10], [40, 'bottom', 10]] as const) test(`equity at ${x}% of Rs ${cr} Cr is on the ${edge} edge`, () => {
    const { r, x: fig, text } = run(equity(x, cr));
    assert.equal(fig.breach, false);
    assert.deepEqual([fig.tightest!.key, fig.tightest!.edgeCr, fig.tightest!.edgePct], ['effEq', 0, 0]);
    assert.ok(text.includes(`equity, at ${edge === 'top' ? '60.0%' : '40.0%'}, is on the ${edge} edge of its 40% to 60% band.`), text);
    assert.doesNotMatch(strings(r.text).join('\n'), /Rs -/);
  });
  test('a row truly inside keeps its rupees to the edge', () => {
    const { text, x } = run(equity(59.99));
    assert.equal(x.breach, false);
    assert.match(text, /Rs 10,000 (?:inside|from) the top/);
  });
});

test('sharePctBeside: a limit of three or four decimals (an analyst\'s own)', () => {
  assert.equal(sharePctBeside(33.3334, 33.3333), '33.3334%');
  assert.equal(sharePctBeside(33.3345, 33.334), '33.3345%');
  assert.equal(sharePctBeside(33.3358, { limit: 33.336, below: true }), '33.3358%');
  assert.equal(sharePctBeside(33.3332, { limit: 33.3333, below: true }), '33.33%');
});
