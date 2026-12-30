// covers: E-114 U-46
// CR-0047: the advice of a sentence beside a plan of the same deck (commentary/plan.ts), the basis named of "ahead" and "behind", and the
// lines of the proposed Review Snapshot. Every name and figure is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { refusal, Said } from '../../../app/src/commentary/say.ts';
import { adviserPlan, advise, analystPlan, cardsBesidePlans, closingAt, everyPlan, glanceOnHouses, KEPT, LEFT_ALONE, LOWERED, NOT_ADDED_TO, ONE_STAYS, oneOfEach, shiftOf, SOME_LEAVE, type Agrees, type PlanOnDeck, type Target } from '../../../app/src/commentary/plan.ts';
import { itemText, NO_EXTRAS, overallText, type Scene } from '../../../app/src/commentary/observations.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';

const T = (label: string, ...ids: string[]): Target => ({ label: `Sample ${label} Fund`, ids: ids.length > 0 ? ids : [label] });
const rec = (action: string, id: string, to: string[] = []) => ({ action, members: [{ id }], destinations: to.map((x) => ({ kind: 'Top-Up', name: x, holdingIds: [x], amcKey: 'h', amc: 'House' })) });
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
    const own = adviserPlan([{ action: 'Exit', holdingIds: ['A'] as never, destinations: [{ fund: { kind: 'held', holdingIds: ['D'] as never } }] }], ['A', 'B', 'D', 'E'], new Map([['House X', ['Sample New Fund']]]));
    assert.equal(say([own], LOWERED, [T('B')]), "The adviser's plan keeps it as it is.");
    assert.equal(say([own], LOWERED, [T('D')]), "The adviser's plan adds to it.");
    assert.equal(say([own, plan], LEFT_ALONE, [T('A')]), "The adviser's plan exits it, and so does the AI Analyst's plan.");
    assert.equal(say([own, plan], LOWERED, [T('B')]), "The adviser's plan keeps it as it is. The AI Analyst's plan reduces it.");
    assert.equal(say([own], LOWERED, [{ label: 'House X', ids: ['A'], houses: ['House X'] }]), "The adviser's plan reduces and adds to it.", 'a new fund of the house');
    const whole = adviserPlan([{ action: 'Partial Rebalance', holdingIds: ['A'] as never }], ['A', 'B'], new Map(), new Set(['A']));
    assert.equal(say([whole], KEPT, [T('A')]), "The adviser's plan exits it.", 'the whole of it, under another action');
  });
  test('a house a plan both reduces and adds to is told by its funds; a fund it buys anew is named', () => {
    const house = (label: string, ...ids: string[]): Target => ({ label, ids, houses: [label], parts: ids.map((id) => ({ label: `Sample ${id} Fund`, ids: [id] })) });
    const own = adviserPlan([{ action: 'Partial Rebalance', holdingIds: ['A'] as never, destinations: [{ fund: { kind: 'held', holdingIds: ['B', 'D'] as never } }] }, { action: 'Exit', holdingIds: ['C'] as never }], ['A', 'B', 'C', 'D'], new Map([['House Y', ['Sample New Fund']]]));
    assert.equal(say([own], LOWERED, [house('House X', 'A', 'B'), house('House Y', 'C')]), "The adviser's plan exits Sample C, reduces Sample A and adds to Sample B and Sample New.");
    assert.equal(say([own], LOWERED, [house('House X', 'A', 'B')]), "The adviser's plan reduces Sample A and adds to Sample B.");
    assert.equal(say([own], LOWERED, [house('House X', 'B', 'D')]), "The adviser's plan adds to it.", 'one way only: as before');
    assert.equal(say([own], NOT_ADDED_TO, [{ label: 'Sample Steel Ltd.', ids: ['B'] }], { what: 'name' }), "The adviser's plan adds to Sample Steel.", 'no legal form at the end of a sentence');
  });
  test('where the house of a fund it buys is not known, a plan is said to add to a house whose known lines gain, and nothing else (CR-0059, D451)', () => {
    const house = (label: string, id: string): Target => ({ label, ids: [id], houses: [label] }), own = adviserPlan([{ action: 'Exit', holdingIds: ['A'] as never }], ['A', 'B', 'C'], new Map());
    const by: Record<string, number> = { A: -500, B: 1, C: 0 }, open: PlanOnDeck = { ...own, housesUnknown: (t) => by[t.ids[0]!]! };
    assert.equal(say([own], LOWERED, [house('House X', 'A'), house('House Y', 'B')]), "The adviser's plan exits House X and keeps the other.");
    assert.equal(say([open], LOWERED, [house('House X', 'A'), house('House Z', 'C')]), say([], LOWERED, [house('House X', 'A'), house('House Z', 'C')]), 'the advice stands');
    assert.equal(say([open], LOWERED, [house('House X', 'A'), house('House Y', 'B')]), "The adviser's plan adds to House Y.");
    assert.equal(everyPlan([open], NOT_ADDED_TO, [house('House X', 'A')]), true);
    assert.equal(everyPlan([open], NOT_ADDED_TO, [house('House Y', 'B')]), false);
    assert.equal(say([open], LOWERED, [T('A')]), "The adviser's plan exits it.", 'a fund is not a house');
    const glance = 'Trimming House X back toward the 20% cap and redeploying into other quality houses already held (House Y) would reduce house-level concentration.';
    assert.equal(glanceOnHouses(glance, [house('House X', 'A'), house('House Z', 'C')], '20%', [open], new Said('crore')), glance);
  });
  test('a scheme that changes its plan is not exited: it moves to the Direct plan, and its house is kept (CR-0064, D462)', () => {
    const raw = adviserPlan([{ action: 'Exit', holdingIds: ['A'] as never }, { action: 'Partial Rebalance', holdingIds: ['B'] as never }], ['A', 'B', 'C'], new Map(), new Set(['A']));
    const stays = { less: false, more: false, out: false, to: 'direct' } as const, own: PlanOnDeck = { ...raw, switches: new Map([['A', { key: 'a', move: stays }], ['B', { key: 'b', move: stays }]]) };
    assert.equal(say([own], LOWERED, [T('A')]), "The adviser's plan moves it to the Direct plan.");
    assert.equal(say([own], LOWERED, [T('A'), T('B')]), "The adviser's plan moves both to the Direct plan.");
    assert.equal(say([own], LOWERED, [T('A'), T('C')]), "The adviser's plan moves Sample A to the Direct plan and keeps the other.");
    assert.equal(say([own], LOWERED, [T('A')], { what: 'fund behind' }), "The adviser's plan moves Sample A to the Direct plan.");
    assert.equal(say([own], LEFT_ALONE, [T('A')]), "The adviser's plan moves it to the Direct plan.", 'it is not left alone');
    // money of it stays in the plan it leaves: a part moves
    const half = { ...stays, part: true } as const, some: PlanOnDeck = { ...raw, switches: new Map([['A', { key: 'a', move: half }], ['B', { key: 'b', move: stays }]]) };
    assert.equal(say([some], LOWERED, [T('A')]), "The adviser's plan moves part of it to the Direct plan.");
    assert.equal(say([some], LOWERED, [T('A'), T('C')]), "The adviser's plan moves part of Sample A to the Direct plan and keeps the other.");
    assert.equal(say([some], LOWERED, [T('A'), T('B')]), "The adviser's plan moves Sample B to the Direct plan and moves part of Sample A to the Direct plan.");
    assert.equal(say([own], LOWERED, [{ label: 'Sample category', ids: ['A', 'C'] }]), "The adviser's plan moves part of it to the Direct plan.", 'one of its two funds');
    assert.equal(say([own], NOT_ADDED_TO, [T('A')]), 'ADVICE');
    assert.equal(say([own], LOWERED, [{ label: 'House X', ids: ['A'], houses: ['House X'] }]), "The adviser's plan keeps it as it is.");
    // part of the money leaves the scheme: it is reduced, never exited
    const less: PlanOnDeck = { ...raw, switches: new Map([['A', { key: 'a', move: { less: true, more: false, out: false } }]]) };
    assert.equal(say([less], KEPT, [T('A')]), 'ADVICE');
    assert.equal(say([less], LEFT_ALONE, [T('A')]), "The adviser's plan reduces it.");
    // the two plans of one scheme side by side: there the one that is sold leaves
    const two: PlanOnDeck = { ...raw, switches: new Map([['A', { key: 'a', move: stays }], ['C', { key: 'a', move: stays }]]) };
    assert.equal(everyPlan([two], ONE_STAYS, [T('A'), T('C')]), true);
    assert.equal(everyPlan([own], ONE_STAYS, [T('A'), T('C')]), false);
  });
  test('a folded finding goes in before the closing sentence, whichever it is', () => {
    const at = (t: string): string => t.slice(closingAt(t) + 2);
    assert.match(at('One. Two. We recommend waiting.'), /^We recommend waiting/);
    assert.match(at("One. Two. The adviser's plan exits it. The AI Analyst's plan keeps it as it is."), /^The adviser's plan/);
    assert.equal(closingAt('One. Two.'), -1);
  });
});

describe('the Observations slide of the earlier cards (C-13) beside a plan', () => {
  const H = (label: string, ...ids: string[]): Target => ({ label, ids, houses: [label] });
  const houses = [H('House One', 'A'), H('House Two', 'B'), H('House Three', 'C')];
  const plan = (rows: Array<[string, string, string?]>): PlanOnDeck[] => [adviserPlan(rows.map(([action, id, to]) => ({ action, holdingIds: [id] as never, ...(to ? { destinations: [{ fund: { kind: 'held', holdingIds: [to] as never } }] } : {}) })), ['A', 'B', 'C'], new Map())];
  const TRIM = 'Trimming House One and House Two back toward the 20% cap and redeploying into other quality houses already held (House Three) would reduce house-level concentration without disturbing the asset mix.';
  const glance = (plans: PlanOnDeck[], text = TRIM): string => glanceOnHouses(text, houses, '20%', plans, new Said('crore'));
  test('the sentence on trimming the houses stands where the plan trims each, and else says what the plan does', () => {
    assert.equal(glance([]), TRIM);
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'C'], ['Partial Rebalance', 'B', 'C']])), TRIM);
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'B']])), "House One and House Two are each above the 20% cap for one house. The adviser's plan reduces House One and adds to House Two.");
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'C'], ['Partial Rebalance', 'B', 'C'], ['Exit', 'C']])), "House One and House Two are each above the 20% cap for one house. The adviser's plan reduces both.");
    assert.equal(glance(plan([['Partial Rebalance', 'A', 'B']]), 'Another sentence.'), 'Another sentence.');
    // CR-0058: what the Portfolio Observations of the deck already say is not said twice
    const on44 = (t: string): string => glanceOnHouses(TRIM, houses, '20%', plan([['Partial Rebalance', 'A', 'B']]), new Said('crore'), [t]);
    assert.equal(on44("Fund-house concentration exceeds policy limits. The adviser's plan reduces House One and adds to House Two."), 'House One and House Two are each above the 20% cap for one house.');
    assert.match(on44("The adviser's plan reduces both."), /The adviser's plan reduces House One and adds to House Two\.$/);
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
  const scene = (deck: boolean): Scene => ({ facts, said: new Said('crore'), concerns: [], regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, ...(deck ? { deck: { plans: [], told: new Set<string>() } } : {}) });
  const text = (f: InsightFinding, deck = true): string => String(itemText(f, [], scene(deck)));
  test('a rank is of the category, a reading on returns is of the benchmark, and both are named where both are read', () => {
    assert.match(text(d2([['R', 'earns-its-place', 'rank']])), /No active equity fund is behind its category peers\. Sample R is ahead of its category peers/);
    assert.match(text(d2([['W', 'review', 'rank'], ['R', 'earns-its-place', 'rank']])), /^Sample W is behind its category peers\..*ahead of its category peers\./);
    assert.match(text(d2([['B', 'earns-its-place', 'returns']])), /No active equity fund is behind its benchmark on two or more periods\. Sample B is ahead of its benchmark over three and five years/);
    assert.match(text(d2([['R', 'earns-its-place', 'rank'], ['B', 'earns-its-place', 'returns']])), /ahead of their category peers or their benchmarks over three and five years/);
  });
  test('the screen and the workbook name the measure too (CR-0051)', () => {
    assert.match(text(d2([['R', 'earns-its-place', 'rank']]), false), /No active equity fund is behind its category peers\. Sample R is ahead of its category peers/);
  });
});

describe('advice on an asset class, a sector or the mix beside a plan that moves it the other way', () => {
  const have = (v: unknown) => ({ kind: 'value', v });
  const facts = (equity: number, debt: number): PortfolioFacts => ({ totalValueCr: have(equity + debt), funds: [], detail: null, holdings: [{ id: 'e', assetClass: 'Equity', valueCr: have(equity) }, ...(debt > 0 ? [{ id: 'd', assetClass: 'Debt', valueCr: have(debt) }] : [])] }) as unknown as PortfolioFacts;
  /** What the plan leaves of each class, Crore; `sector`: it adds to a fund with more of the sector. */
  const plan = (now: [number, number], then: [number, number], sector = ''): PlanOnDeck => adviserPlan([], [], new Map(), new Set(), shiftOf([{ cls: 'Equity', before: now[0], after: then[0] }, { cls: 'Debt', before: now[1], after: then[1] }], (x) => x === sector));
  const scene = (f: PortfolioFacts, plans: PlanOnDeck[]): Scene => ({ facts: f, said: new Said('crore'), concerns: [], regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, deck: { plans, told: new Set<string>() } });
  test('the shape of the portfolio: each closing sentence goes only where the plan is against it', () => {
    const cases: Array<[number, number, RegExp, against: [number, number], with_: [number, number]]> = [
      [98, 2, /We recommend building a debt reserve from fresh inflows before making any further equity additions\.$/, [99, 9], [98, 5]],
      [80, 20, /We recommend retaining in debt the amount required/, [90, 10], [70, 30]],
      [20, 80, /We recommend a higher equity allocation for goals more than five years away\.$/, [10, 90], [30, 70]],
      [50, 50, /We recommend rebalancing to this allocation once a year/, [55, 45], [50, 50]],
    ];
    for (const [e, d, advice, against, agrees] of cases) {
      const at = (...plans: PlanOnDeck[]): string => overallText(scene(facts(e, d), plans), false)!;
      assert.match(at(), advice);
      assert.match(at(plan([e, d], agrees)), advice);
      const cut = at(plan([e, d], against));
      assert.doesNotMatch(cut, /\bWe recommend\b/);
      assert.match(cut, /[^.]\.$/);
    }
  });
  test('a sector above its limit, and one inside it: no word on new money where the plan adds to a fund with more of it', () => {
    const b3 = (severity: string, debtCr: number): InsightFinding => ({ id: 'CIO-B3@1', testId: 'CIO-B3', severity, subjects: [], figures: { sector: 'Sample Sector', pctOfEquity: 40, limitPct: 35, debtCr, next: [] } }) as unknown as InsightFinding;
    const text = (f: InsightFinding, sector: string): string => String(itemText(f, [], scene(facts(50, 50), [plan([50, 50], [51, 50], sector)])));
    for (const [f, advice] of [[b3('watch', 0), /We recommend directing new investments to funds with a lower exposure to it\.$/], [b3('positive', 0), /We recommend confirming that the next fund does not add to the same sector\.$/], [b3('positive', 2), /We recommend assessing the two together before selecting a fund with the same sector tilt\.$/]] as const) {
      assert.match(text(f, 'Another Sector'), advice);
      assert.doesNotMatch(text(f, 'Sample Sector'), /\bWe recommend\b/);
      assert.match(text(f, 'Sample Sector'), /[^.]\.$/);
    }
  });
  test('"no fund is behind" says which returns it reads where the Performance slide prints a fund behind on two periods', () => {
    const none = { kind: 'missing', status: 'x', reason: 'x' };
    const f = { totalValueCr: none, holdings: [], detail: null, funds: ['A', 'B'].map((key) => ({ key, label: `Sample ${key} Fund`, holdingIds: [key], passive: false, hybrid: false, fundHouse: null, category: 'Flexi Cap', reading: { rank: none, alpha3y: none }, perf: have(key === 'A' ? { r3y: 15, r5y: 15, bm3y: 11, bm5y: 11 } : { r3y: 11, r5y: 11, bm3y: 11, bm5y: 11 }) })) } as unknown as PortfolioFacts;
    const by = (n: number) => ({ funds: n, cr: n * 5, share: n / 2 });
    const d2 = { id: 'CIO-D2@1', testId: 'CIO-D2', severity: 'watch', subjects: [], figures: { funds: 2, fundsCr: 10, readings: [['A', 'earns-its-place'], ['B', 'average']].map(([fund, reading]) => ({ fund, reading, basis: 'returns', tags: [] })), byReading: { 'earns-its-place': by(1), average: by(1), review: by(0), unscored: by(0), role: by(0) } } } as unknown as InsightFinding;
    const at = (gap: number): string => String(itemText(d2, [], { ...scene(f, []), regularGap: (k) => (k === 'B' ? gap : null) }));
    assert.match(at(-1), /^No active equity fund is behind its benchmark on two or more periods\./);
    assert.match(at(0.05), /^No active equity fund is behind its benchmark by 10 bps or more on two or more periods\..*Against its own benchmark at the Regular plan Sample B does trail, by 5 bps/);
    assert.match(at(3.02), /^No active equity fund is behind its benchmark in the plan held on two or more periods\..*Against its own benchmark at the Regular plan Sample B does trail, by 3\.02%/);
  });
});
