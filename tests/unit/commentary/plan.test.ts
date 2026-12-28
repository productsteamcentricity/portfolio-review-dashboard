// covers: E-114 U-46
// CR-0047: the advice of a sentence beside a plan of the same deck (commentary/plan.ts), the basis named of "ahead" and "behind", and the
// lines of the proposed Review Snapshot. Every name and figure is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { refusal, Said } from '../../../app/src/commentary/say.ts';
import { adviserPlan, advise, analystPlan, cardsBesidePlans, closingAt, glanceOnHouses, KEPT, LEFT_ALONE, LOWERED, NOT_ADDED_TO, ONE_STAYS, oneOfEach, SOME_LEAVE, type Agrees, type PlanOnDeck, type Target } from '../../../app/src/commentary/plan.ts';
import { itemText, type Scene } from '../../../app/src/commentary/observations.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';

const T = (label: string, ...ids: string[]): Target => ({ label: `Sample ${label} Fund`, ids: ids.length > 0 ? ids : [label] });
const rec = (action: string, id: string, to: string[] = []) => ({ action, members: [{ id }], destinations: to.map((x) => ({ kind: 'Top-Up', holdingIds: [x], amcKey: 'h', amc: 'House' })) });
const say = (plans: PlanOnDeck[], agrees: Agrees, targets: Target[], naming = {}): string => {
  const said = new Said('crore'), t = advise(plans, said, 'ADVICE', agrees, targets, naming);
  assert.equal(refusal(t.replace('ADVICE', ''), said.facts), null, t);
  return t;
};

describe('a sentence beside a plan', () => {
  const plan = analystPlan([rec('Exit', 'A', ['C']), rec('Partial Rebalance', 'B'), rec('Retain', 'D'), rec('Retain', 'E')]);
  test('advice the plan carries out stands; no plan, or a plan with no view, changes nothing', () => {
    assert.equal(say([], ONE_STAYS, [T('D'), T('E')]), 'ADVICE');
    assert.equal(say([plan], ONE_STAYS, [T('A'), T('D')]), 'ADVICE');
    assert.equal(say([plan], LOWERED, [T('B')]), 'ADVICE');
    assert.equal(say([plan], LOWERED, [T('Unknown')]), 'ADVICE', 'a holding the plan does not assess');
  });
  test('else it says what the plan does, with no reason given', () => {
    assert.equal(say([plan], ONE_STAYS, [T('D'), T('E')]), "The AI Analyst's plan keeps both.");
    assert.equal(say([plan], LOWERED, [T('D')]), "The AI Analyst's plan keeps it as it is.");
    assert.equal(say([plan], LOWERED, [T('A')]), "The AI Analyst's plan exits it.");
    assert.equal(say([plan], LOWERED, [T('C')]), "The AI Analyst's plan adds to it.");
    assert.equal(say([plan], LEFT_ALONE, [T('B')], { what: 'fund behind' }), "The AI Analyst's plan reduces Sample B.");
    assert.equal(say([plan], KEPT, [T('A')]), "The AI Analyst's plan exits it.");
    assert.equal(say([plan], NOT_ADDED_TO, [T('A'), T('C'), T('D'), T('E')]), "The AI Analyst's plan exits Sample A, adds to Sample C and keeps the other two.");
    assert.equal(say([plan], SOME_LEAVE, [T('B'), T('D'), T('E')], { what: 'small lines' }), "The AI Analyst's plan reduces Sample B and keeps the other two.");
    assert.equal(say([plan], oneOfEach([[0, 1, 2]]), [T('D'), T('E'), T('E')], { what: 'equity funds' }), "The AI Analyst's plan keeps all three equity funds.");
    assert.equal(say([plan], ONE_STAYS, [T('D'), T('E')], { of: 5, what: 'equity funds' }), "The AI Analyst's plan keeps Sample D and Sample E.", 'three of them it does not assess');
  });
  test('the adviser\'s plan keeps a holding it has no row for; two plans are said together when they do the same', () => {
    const own = adviserPlan([{ action: 'Exit', holdingIds: ['A'] as never, destinations: [{ fund: { kind: 'held', holdingIds: ['D'] as never } }] }], ['A', 'B', 'D', 'E'], ['House X']);
    assert.equal(say([own], LOWERED, [T('B')]), "The adviser's plan keeps it as it is.");
    assert.equal(say([own], LOWERED, [T('D')]), "The adviser's plan adds to it.");
    assert.equal(say([own, plan], LEFT_ALONE, [T('A')]), "The adviser's plan exits it, and so does the AI Analyst's plan.");
    assert.equal(say([own, plan], LOWERED, [T('B')]), "The adviser's plan keeps it as it is. The AI Analyst's plan reduces it.");
    assert.equal(say([own], LOWERED, [{ label: 'House X', ids: ['A'], houses: ['House X'] }]), "The adviser's plan reduces and adds to it.", 'a new fund of the house');
    const whole = adviserPlan([{ action: 'Partial Rebalance', holdingIds: ['A'] as never }], ['A', 'B'], [], new Set(['A']));
    assert.equal(say([whole], KEPT, [T('A')]), "The adviser's plan exits it.", 'the whole of it, under another action');
  });
  test('a folded finding goes in before the closing sentence, whichever it is', () => {
    const at = (t: string): string => t.slice(closingAt(t) + 2);
    assert.match(at('One. Two. We would wait.'), /^We would wait/);
    assert.match(at("One. Two. The adviser's plan exits it. The AI Analyst's plan keeps it as it is."), /^The adviser's plan/);
    assert.equal(closingAt('One. Two.'), -1);
  });
});

describe('the Observations slide of the earlier cards (C-13) beside a plan', () => {
  const H = (label: string, ...ids: string[]): Target => ({ label, ids, houses: [label] });
  const houses = [H('House One', 'A'), H('House Two', 'B'), H('House Three', 'C')];
  const plan = (rows: Array<[string, string, string?]>): PlanOnDeck[] => [adviserPlan(rows.map(([action, id, to]) => ({ action, holdingIds: [id] as never, ...(to ? { destinations: [{ fund: { kind: 'held', holdingIds: [to] as never } }] } : {}) })), ['A', 'B', 'C'], [])];
  const TRIM = 'Trimming House One and House Two back toward the 20% cap and redeploying into other quality houses already held (House Three) would reduce house-level concentration without disturbing the asset mix.';
  const glance = (plans: PlanOnDeck[], text = TRIM): string => glanceOnHouses(text, houses, '20%', plans, new Said('crore'));
  test('the sentence on trimming the houses stands where the plan trims each, and else says what the plan does', () => {
    assert.equal(glance([]), TRIM);
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'C'], ['Partial Rebalance', 'B', 'C']])), TRIM);
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'B']])), "House One and House Two are each above the 20% cap for one house. The adviser's plan reduces House One and adds to House Two.");
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'C'], ['Partial Rebalance', 'B', 'C'], ['Exit', 'C']])), "House One and House Two are each above the 20% cap for one house. The adviser's plan reduces both.");
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'B']]), 'Another sentence.'), 'Another sentence.');
  });
  test('the clause on new money for other houses and on a switch review goes where the plan adds to one of them; an edit stays', () => {
    const near = { text: 'House One at 18.00% and House Two at 17.41%: neither breaches the cap, but one is near, so new money is better directed to other houses.', parts: [{ label: 'Diagnosis', text: 'House One at 18.00% and House Two at 17.41%: neither breaches the cap, but one is near,' }, { label: 'Implication', text: 'so new money is better directed to other houses.' }] };
    const lag = { text: 'Sample A lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.', parts: [{ label: 'Diagnosis', text: 'Sample A lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.' }] };
    const vm = { groups: [{ items: [near, lag, { ...near, edit: { text: 'x' } }] }] }, lines = [...houses, { label: 'Sample A', ids: ['A'] }];
    const to = (p: PlanOnDeck[]) => cardsBesidePlans(vm, p, lines).groups[0]!.items;
    assert.deepEqual(to([]), vm.groups[0]!.items);
    assert.deepEqual(to(plan([['Partial Rebalance', 'A', 'C']])), vm.groups[0]!.items);
    const [a, b, c] = to(plan([['Partial Rebalance', 'B', 'A']]));
    assert.deepEqual([a!.text, a!.parts], ['House One at 18.00% and House Two at 17.41%: neither breaches the cap, but one is near.', [{ label: 'Diagnosis', text: 'House One at 18.00% and House Two at 17.41%: neither breaches the cap, but one is near.' }]]);
    assert.deepEqual([b!.text, b!.parts[0]!.text], Array(2).fill('Sample A lags on both the 1Y and 3Y readings.'));
    assert.equal(c!.text, near.text);
  });
});

describe('the basis of "ahead" and "behind"', () => {
  const have = (v: unknown) => ({ kind: 'value', v }), none = { kind: 'missing', status: 'x', reason: 'x' };
  const ret = (own: number, bench: number) => have({ r1y: own, r3y: own, r5y: own, bm1y: bench, bm3y: bench, bm5y: bench });
  const fund = (key: string, rank: unknown, perf: unknown) => ({ key, label: `Sample ${key} Fund`, holdingIds: [key], passive: false, hybrid: false, fundHouse: null, category: 'Flexi Cap', reading: { rank, alpha3y: none }, perf });
  const facts = { totalValueCr: none, holdings: [], detail: null, funds: [fund('R', have({ rank: 2, of: 40 }), none), fund('W', have({ rank: 39, of: 40 }), none), fund('B', none, ret(15, 11))] } as unknown as PortfolioFacts;
  const by = (n: number) => ({ funds: n, cr: n * 5, share: n / 4 });
  const d2 = (readings: Array<[string, string, string]>): InsightFinding => ({ id: 'CIO-D2@1', testId: 'CIO-D2', severity: 'watch', subjects: [], figures: { funds: readings.length, fundsCr: 20, readings: readings.map(([f, reading, basis]) => ({ fund: f, reading, basis, tags: [] })), byReading: Object.fromEntries(['earns-its-place', 'average', 'review', 'role', 'unscored'].map((k) => [k, by(readings.filter((r) => r[1] === k).length)])) } }) as unknown as InsightFinding;
  const scene = (deck: boolean): Scene => ({ facts, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, ...(deck ? { deck: { plans: [], told: new Set<string>() } } : {}) });
  const text = (f: InsightFinding, deck = true): string => String(itemText(f, [], scene(deck)));
  test('a rank is of the category, a reading on returns is of the benchmark, and both are named where both are read', () => {
    assert.match(text(d2([['R', 'earns-its-place', 'rank']])), /No equity fund is behind its category peers\. Sample R is ahead of its category peers/);
    assert.match(text(d2([['W', 'review', 'rank'], ['R', 'earns-its-place', 'rank']])), /^Sample W is behind its category peers\..*ahead of its category peers\./);
    assert.match(text(d2([['B', 'earns-its-place', 'returns']])), /No equity fund is clearly behind its benchmark\. Sample B is ahead of its benchmark over three and five years/);
    assert.match(text(d2([['R', 'earns-its-place', 'rank'], ['B', 'earns-its-place', 'returns']])), /ahead of their category peers or their benchmarks over three and five years/);
  });
  test('the screen and the workbook keep their words', () => {
    assert.match(text(d2([['R', 'earns-its-place', 'rank']]), false), /No equity fund is behind its peers\. Sample R is ahead of them/);
  });
});
