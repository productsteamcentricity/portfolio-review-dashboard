// covers: I-33 I-34 M5b E-23 E-35 OD-1 OD-34
// W-38: the figures the observation rules wait for, now produced by the engines (additively) and mapped by the adapter.
// Every figure below is worked out by hand first; nothing is taken from the engine to check the engine.
//
// Fund houses (rule bank §2 `amc.top2Pct`, CON-02: "top two ... of the mutual fund book"): book of 10 Crore, HDFC 3.0 (two
//   spellings), SBI 2.0, Axis FoF 2.0, Bandhan 1.0, Kotak ETF 1.0, no house given 1.0 (two rows); a PMS 4.0 outside the book.
//   Top two = HDFC 3 + SBI 2 = 5 of 10 = 50%. The 1.0 with no house is in the base (OD-34), never one of the two.
// Equity (rule bank §2 `.top10Pct`, CON-04 "of equity"; CON-06 sectors): one fund of 1 Crore whose record lists 12
//   companies of 12, 11, ..., 1 (78 in all; 22 not listed) and sectors A 40, B 25, C 15, D 10 (10 not classified).
//   Exposure 1.0. Top 10 = 12 + 11 + ... + 3 = 75 -> 75%; top two sectors 40 + 25 = 65%; top three 65 + 15 = 80%.
// The synthetic family of tests/helpers/lookthrough-world.ts (the adapter test's book): equity exposure Papa 2.0 + Quebec 2.0
//   + Hotel 0.6 + the share 0.5 = 5.1, coverage 5.5 of 6.0 (the fund of funds 0.5 has no look-through). Companies: HDFC Bank
//   0.6 + 0.2 + 0.25 + 0.5 = 1.55, Infosys 0.4 + 0.5 = 0.9, Hotel Own 0.35, Cummins Inc 0.24, Cummins India 0.2, Nil Weight
//   0.02, Shorted Steel -0.06 - 0.04 = -0.1: 7 companies, fewer than 10. W-38b: the short line stays in the base and is never
//   ranked, so the top N is the 6 long ones: (3.16 + 0.1) / 5.1 = 3.26 / 5.1 = 63.9216% (before W-38b: all 7, 61.9608%).
//   Sectors: Bank 1.2 + 1.2 + 0.6 + 0.5 = 3.5 (68.63%), IT 0.8 + 0.8 = 1.6 (31.37%): two sectors, so the top three has n = 2.
// Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { AmcConcentration, EquityLookthrough, TopShare } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { itemsOf, type Item } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { topShare as screenTopShare } from '../../../app/src/engine/lookthrough/figures.ts';
import { present } from '../../../app/src/engine/value.ts';
import { ENGINE_REQUESTS, observationInputOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { RULES, shippedRules } from '../../../app/src/observations/rules/index.ts';

const CR = 1e7;
let n = 0;
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);
const val = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const top = (t: TopShare): [number, string[], number] => [t.n, t.keys, Number(val(t.pct).toFixed(9))];

// ---------------------------------------------------------------------------------------------------------------
// Fund houses

const amcRow = (amc: string, cr: number, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `H${n}`, ...over });
const amcRun = (book: BookRow[], cap: number | null = AMC_CAP_PCT): AmcConcentration => {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  return computeAmc(hs, cap, amcHouseNames(hs));
};

describe('amc.top2: the two largest houses as a share of the mutual-fund book', () => {
  const BOOK = (): BookRow[] => [
    amcRow('HDFC', 1), amcRow('SBI Mutual Fund', 2), amcRow('HDFC Mutual Fund', 2), amcRow('IDFC', 1), amcRow('', 0.5), amcRow('N/A', 0.5),
    amcRow('Kotak', 1, { product: 'ETF' }), amcRow('Axis', 2, { product: 'Fund of Funds' }), amcRow('HDFC', 4, { product: 'PMS' }),
  ];

  test('HDFC 3 + SBI 2 of a book of 10 = 50%; the 1.0 with no house given is in the base and in no house', () => {
    const a = amcRun(BOOK());
    assert.deepEqual(top(a.top2), [2, ['hdfc', 'sbi'], 50]);
    const p = a.top2.pct;
    assert.ok(p.kind === 'value' && /mutual-fund book/.test(p.prov.method) && /no house given/.test(p.prov.method), 'the figure says its base');
    assert.equal(p.kind === 'value' && p.coverage, undefined, 'not a look-through figure: no partial mark');
  });

  test('the same figure without a cap test (a client\'s own book): it is no cap figure', () => {
    assert.deepEqual(top(amcRun(BOOK(), null).top2), [2, ['hdfc', 'sbi'], 50]);
  });

  test('one house: n = 1, its own share (SBI 2 of a book of 4 with 2 not given = 50%), never read as two', () => {
    assert.deepEqual(top(amcRun([amcRow('SBI', 2), amcRow('', 2)]).top2), [1, ['sbi'], 50]);
  });

  test('no house named, or no mutual fund: not available with the reason, n = 0, never 0%', () => {
    const none = amcRun([amcRow('', 1)]).top2;
    assert.deepEqual([none.n, none.keys, none.pct.kind], [0, [], 'missing']);
    assert.match(none.pct.kind === 'missing' ? none.pct.reason : '', /names no fund house/);
    const noBook = amcRun([amcRow('HDFC', 4, { product: 'PMS' })]).top2;
    assert.deepEqual([noBook.n, noBook.pct.kind], [0, 'missing']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Equity

const ltRow = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', mv: Math.round(cr * CR), folio: `E${++n}`, ...over });
function equityOf(book: BookRow[], edit?: (x: Item) => Item): EquityLookthrough {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))).map((x) => (edit ? edit(x) : x));
  return computeEquity(items, present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' }));
}
const TWELVE = Array.from({ length: 12 }, (_, i) => ({ key: `name:company ${12 - i}`, label: `Company ${12 - i}`, pct: 12 - i, marketCap: null }));
const spread = (x: Item): Item => ({
  ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: TWELVE, sectors: [{ label: 'A', pct: 40 }, { label: 'B', pct: 25 }, { label: 'C', pct: 15 }, { label: 'D', pct: 10 }] } },
});

describe('lookthrough.equity: top 10 companies and top two and three sectors, of the equity exposure', () => {
  test('12 companies: the ten largest are 75% (the 22% not listed stays in the base); sectors 65% and 80% (10 not classified in the base)', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], spread);
    close(val(e.exposure), 1);
    assert.deepEqual(top(e.top10), [10, TWELVE.slice(0, 10).map((c) => c.key), 75]);
    assert.deepEqual(top(e.sectorTop2), [2, ['A', 'B'], 65]);
    assert.deepEqual(top(e.sectorTop3), [3, ['A', 'B', 'C'], 80]);
    for (const t of [e.top10, e.sectorTop2, e.sectorTop3]) {
      assert.equal(t.pct.kind === 'value' && t.pct.coverage, undefined, 'fully covered: no partial mark');
      assert.ok(t.pct.kind === 'value' && /equity exposure/.test(t.pct.prov.method), 'the figure says its base');
    }
  });

  test('the family of the world: 7 companies, one of them short; the top N is the 6 long ones (63.92%), with the partial mark 5.5 / 6', () => {
    const lt = lookthroughForReview(reviewOf(FAMILY), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const e = lt.scopes.find((s) => s.basis.scope.kind === 'family')!.equity;
    /* W-38b F2: Shorted Steel (-0.1 of 5.1 = -1.96%) stays in the base and is never one of the largest: 3.26 / 5.1 = 63.9216% */
    assert.equal(e.top10.n, 6);
    close(val(e.top10.pct), 3.26 / 5.1 * 100, 'top N');
    assert.equal(e.top10.keys.length, 6);
    assert.ok(!e.top10.keys.some((k) => /shorted steel/i.test(k)), e.top10.keys.join());
    const m = e.top10.pct.kind === 'value' ? e.top10.pct.prov.method : '';
    assert.match(m, /Shorted Steel Ltd\. \(-1\.96%\)/, m);
    assert.match(m, /default awaiting the owner/, m);
    for (const t of [e.top10, e.sectorTop2, e.sectorTop3]) close(t.pct.kind === 'value' ? t.pct.coverage ?? -1 : -1, 5.5 / 6, 'coverage');
    /* two sectors: the top three has n = 2 and is the two of them, 100% of the equity exposure */
    assert.deepEqual([e.sectorTop2.n, e.sectorTop3.n], [2, 2]);
    close(val(e.sectorTop2.pct), 100);
    close(val(e.sectorTop3.pct), 100);
  });

  test('a record that names no company: the top 10 is not available with its reason, the sectors are figures', () => {
    const e = equityOf([ltRow('Sierra Nameless Fund-Reg(G)', 1)]);
    assert.deepEqual([e.top10.n, e.top10.keys, e.top10.pct.kind], [0, [], 'missing']);
    assert.match(e.top10.pct.kind === 'missing' ? e.top10.pct.reason : '', /company list/);
    assert.deepEqual(top(e.sectorTop2), [2, ['Bank', 'IT'], 100]);
  });

  test('a scope with no equity: every figure missing with the exposure\'s own status, never 0', () => {
    const e = equityOf([ltRow('Delta Corporate Bond Fund-Reg(G)', 1, { asset: 'Debt' })]);
    for (const t of [e.top10, e.sectorTop2, e.sectorTop3]) assert.deepEqual([t.n, t.pct.kind, t.pct.kind === 'missing' && t.pct.status], [0, 'missing', 'NOT APPLICABLE']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The adapter and the rules on the real engines

const A = 'Sample Client A';
const B = 'Sample Client B';
const fam = (name: string, cr: number, client: string, dist: string, amc: string, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', client, dist, amc, folio: `F${++n}`, ...over, mv: cr * CR });
/* the adapter test's book (tests/unit/observations/adapter.test.ts) */
const FAMILY = [
  fam('Papa Flexi Cap Fund-Reg(G)', 1, A, 'North', 'HDFC'), fam('Quebec Large Cap Fund-Reg(G)', 2, B, 'North', 'HDFC Mutual Fund'),
  fam('Papa Flexi Cap Fund-Reg(G)', 1, B, '', 'HDFC Mutual Fund'), fam('Hotel Aggressive Hybrid Fund-Reg(G)', 1, '', 'South', 'ICICI', { asset: 'Hybrid' }),
  fam('Delta Corporate Bond Fund-Reg(G)', 3, A, 'South', 'SBI', { asset: 'Debt' }),
  fam('HDFC Bank', 0.5, A, 'North', '', { product: 'Direct Equity' }), fam('Tango Overseas Fund of Fund', 0.5, A, 'North', 'Axis', { cat: 'FoF' }),
];
const AS_OF = '2026-09-30';
const scopesOf = (book: BookRow[]) => lookthroughForReview(reviewOf(book), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes;

describe('the adapter reads the engines\' new figures; which rules now evaluate', () => {
  const scopes = scopesOf(FAMILY);
  const family = scopes.find((s) => s.basis.scope.kind === 'family')!;
  const clientA = scopes.find((s) => s.basis.label === A)!;
  const input = observationInputOf(family, 'RO', AS_OF);

  test('the four paths are the engine\'s figures, the look-through ones with the sleeve\'s coverage; no request is left (W-71: overlap.funds is fed)', () => {
    assert.deepEqual(Object.keys(ENGINE_REQUESTS), []);
    close(val(input.metrics['amc.top2Pct'] as Value<number>), 7 / 8.5 * 100, 'HDFC 4 + SBI 3 of a book of 8.5');
    close(val(input.metrics['lookthrough.equity.top10Pct'] as Value<number>), 3.26 / 5.1 * 100);
    close(val(input.metrics['lookthrough.equity.sectorTop2Pct'] as Value<number>), 100);
    close(val(input.metrics['lookthrough.equity.sectorTop3Pct'] as Value<number>), 100);
    for (const p of ['lookthrough.equity.top10Pct', 'lookthrough.equity.sectorTop2Pct', 'lookthrough.equity.sectorTop3Pct']) {
      const m = input.metrics[p]!;
      close(m.kind === 'value' ? m.coverage ?? -1 : -1, 5.5 / 6, p);
    }
    close(val(observationInputOf(clientA, 'RO', AS_OF).metrics['amc.top2Pct'] as Value<number>), 4 / 4.5 * 100, 'client A: SBI 3 + HDFC 1 of 4.5');
  });

  test('family: CON-02 silent (HDFC is past the cap), CON-04 and CON-06 fire on the engine\'s figures; DIV-03 is evaluated on the engine\'s fund weights (W-71) and silent', () => {
    const run = evaluateRules(shippedRules(), input);
    assert.deepEqual(run.results.map((r) => [r.ruleId, r.kind]), [
      /* W-71: the highest pair is Papa and Quebec, 30.00, below 35 */
      ['DIV-03', 'silent'], ['CON-01', 'fired'], ['CON-02', 'silent'], ['CON-04', 'fired'], ['CON-06', 'fired'],
      /* batch 3 (A26): no returns results passed to the adapter, so the PERF rules are not evaluated */
      ['PERF-06', 'not-evaluated'], ['PERF-07', 'not-evaluated'], ['PERF-10', 'not-evaluated'],
      /* W-60 (A27): no index results passed to the adapter, so DIV-08 and DIV-09 are not evaluated */
      ['DIV-08', 'not-evaluated'], ['DIV-09', 'not-evaluated'],
    ]);
    const div03 = run.results[0]!;
    assert.notEqual(div03.kind, 'not-evaluated', 'W-71: overlap.funds is fed');
    const c = composeRun(run, RULES);
    const texts = c.shown.map((x) => x.text?.full ?? '');
    assert.ok(texts.includes('The top 6 holdings are 63.92% of the equity portfolio, so a few companies drive the result.'), texts.join('\n'));
    assert.ok(texts.includes('Bank at 68.63% and IT at 31.37% together make 100.00%, so the portfolio effectively operates as a 2-sector portfolio.'), texts.join('\n'));
  });

  test('CON-02 fires on a family whose largest house is within the cap and the top two are over a third (19% + 17% = 36%)', () => {
    const book = [
      fam('Made Up One Fund-Reg(G)', 1.9, A, 'North', 'Kotak'), fam('Made Up Two Fund-Reg(G)', 1.7, A, 'North', 'Axis'),
      fam('Made Up Three Fund-Reg(G)', 1.6, A, 'North', 'Nippon'), fam('Made Up Four Fund-Reg(G)', 1.6, A, 'North', 'UTI'),
      fam('Made Up Five Fund-Reg(G)', 1.6, A, 'North', 'Tata'), fam('Made Up Six Fund-Reg(G)', 1.6, A, 'North', 'DSP'),
    ];
    const f = scopesOf(book).find((s) => s.basis.scope.kind === 'family')!;
    const run = evaluateRules(RULES.filter((r) => r.id === 'CON-02'), observationInputOf(f, 'RO', AS_OF));
    const r = run.results[0]!;
    assert.equal(r.kind, 'fired', JSON.stringify(r));
    close(r.kind === 'fired' ? r.observations[0]!.evidence[2]!.value as number : -1, 36, 'the evidence is the engine\'s top two');
    const text = composeRun(run, RULES).shown[0]!.text!.full;
    assert.match(text, /^\S.* at 19\.00% and \S.* at 17\.00%: neither breaches the cap, but together they are more than a third of the mutual fund book, so new money is better directed to other houses\.$/);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// W-38b (review V-34): what is never ranked as one of the largest, the base the figures rest on, one sum

/* The reviewer's case, worked by hand. Equity exposure 6.5 Crore: fund P 3.0 (Bank 60, IT 30, 10 not classified), fund Q 2.0
   (Bank 30, the source's "Others" 50, Energy 20), fund R 1.5 (Bank 100). Bank 1.8 + 0.6 + 1.5 = 3.9 (60.00%); Others 1.0
   (15.38%); IT 0.9 (13.85%); Energy 0.4 (6.15%); not classified 0.3 (4.62%). "Others" stays in the base and is never ranked
   (the build's default, awaiting the owner): top two = Bank + IT = 4.8 / 6.5 = 73.8462%; top three + Energy = 5.2 / 6.5 = 80%. */
const MIX: Record<number, Array<{ label: string; pct: number }>> = {
  30: [{ label: 'Bank', pct: 60 }, { label: 'IT', pct: 30 }],
  20: [{ label: 'Bank', pct: 30 }, { label: 'Others', pct: 50 }, { label: 'Energy', pct: 20 }],
  15: [{ label: 'Bank', pct: 100 }],
};
const mixed = (x: Item): Item => { const s = MIX[Math.round(x.cmv * 10)]; assert.ok(s, `no mix for ${x.cmv}`); return { ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: s } } }; };
const REVIEWER = (): EquityLookthrough => equityOf([
  ltRow('Papa Flexi Cap Fund-Reg(G)', 3), ltRow('Quebec Large Cap Fund-Reg(G)', 2), ltRow('Sierra Nameless Fund-Reg(G)', 1.5)], mixed);
const methodOf = (t: TopShare): string => (t.pct.kind === 'value' ? t.pct.prov.method : t.pct.prov?.method ?? '');

describe('W-38b: catch-all lines and short lines are in the base and never ranked; one sum with the screen', () => {
  test('B1, the reviewer\'s case: Bank 60.00% and Others 15.38% -> top two is Bank + IT 73.85%, top three 80%; Others named in the note', () => {
    const e = REVIEWER();
    close(val(e.exposure), 6.5);
    const others = e.sectors.lines.find((l) => l.label === 'Others')!;
    close(val(others.pct), 1 / 6.5 * 100, 'Others stays a line of the series');
    assert.deepEqual([e.sectorTop2.n, e.sectorTop2.keys], [2, ['Bank', 'IT']]);
    close(val(e.sectorTop2.pct), 4.8 / 6.5 * 100, 'top two');
    assert.deepEqual([e.sectorTop3.n, e.sectorTop3.keys], [3, ['Bank', 'IT', 'Energy']]);
    close(val(e.sectorTop3.pct), 80, 'top three');
    for (const t of [e.sectorTop2, e.sectorTop3]) {
      assert.match(methodOf(t), /Others \(15\.38%\)/, methodOf(t));
      assert.match(methodOf(t), /default awaiting the owner/, methodOf(t));
    }
  });

  test('B1: "Miscellaneous" and "Sector not given by the source" are never ranked either; with one sector left the figures have n = 1', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!,
      sectors: [{ label: 'Miscellaneous', pct: 50 }, { label: 'Sector not given by the source', pct: 30 }, { label: 'Bank', pct: 20 }] } } }));
    assert.deepEqual(top(e.sectorTop2), [1, ['Bank'], 20]);
    assert.deepEqual(top(e.sectorTop3), [1, ['Bank'], 20]);
    assert.match(methodOf(e.sectorTop2), /Miscellaneous \(50\.00%\)/);
    assert.match(methodOf(e.sectorTop2), /Sector not given by the source \(30\.00%\)/);
  });

  test('B1 and F2 for companies: a catch-all company line ("Others") and a short line are never ranked; n counts the ranked lines only', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null },
      { key: 'name:beta', label: 'Beta Ltd.', pct: 10, marketCap: null }, { key: 'name:short', label: 'Short Ltd.', pct: -5, marketCap: null }] } } }));
    assert.deepEqual(top(e.top10), [2, ['name:alpha', 'name:beta'], 30]);
    assert.match(methodOf(e.top10), /Others \(30\.00%\)/);
    assert.match(methodOf(e.top10), /Short Ltd\. \(-5\.00%\)/);
  });

  test('F1: each new equity figure says it rests on the GROSS equity exposure and on the default that an equity scheme counts whole', () => {
    const e = REVIEWER();
    for (const t of [e.top10, e.sectorTop2, e.sectorTop3]) {
      assert.match(methodOf(t), /gross equity exposure, not net of hedges \(a default awaiting the owner\)/, methodOf(t));
      assert.match(methodOf(t), /an equity scheme counted whole, its cash included \(the Moderator's default, pending the owner\)/, methodOf(t));
    }
  });

  test('M: the figure is the screen helper\'s sum of the shown shares, to the last digit', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], spread);
    assert.equal(val(e.sectorTop3.pct), val(screenTopShare(e.sectors, 3)), 'no catch-all: the same as the screen\'s top three');
    const r = REVIEWER();
    const pct = (k: string): number => val(r.sectors.lines.find((l) => l.key === k)!.pct);
    assert.equal(val(r.sectorTop2.pct), pct('Bank') + pct('IT'));
    assert.equal(val(r.sectorTop3.pct), pct('Bank') + pct('IT') + pct('Energy'));
  });

  test('CON-06 on the reviewer\'s case names Bank and IT, never Others: "a 2-sector portfolio" rests on two named sectors', () => {
    const family = scopesOf(FAMILY).find((s) => s.basis.scope.kind === 'family')!;
    const run = evaluateRules(RULES.filter((r) => r.id === 'CON-06'), observationInputOf({ ...family, equity: REVIEWER() }, 'RO', AS_OF));
    const texts = composeRun(run, RULES).shown.map((x) => x.text?.full ?? '');
    assert.deepEqual(texts, ['Bank at 60.00% and IT at 13.85% together make 73.85%, so the portfolio effectively operates as a 2-sector portfolio.']);
  });
});
