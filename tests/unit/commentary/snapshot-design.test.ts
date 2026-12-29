// covers: E-114
// CR-0050: the words of the Review Snapshot where the exported books cannot show them: the return against the benchmark both ways, a
// value under its cost, every kind of finding as a row, and a book with nothing to change. Figures by hand from invented numbers.

import { describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { attentionOf, leftOutOf, oneRowForAFund, snapshotDesign, type DesignSources } from '../../../app/src/commentary/snapshot-design.ts';
import { ROWS } from '../../../app/src/commentary/snapshot-rows.ts';
import { NEW_MONEY_MOST, newMoneyFor } from '../../../app/src/commentary/observations.ts';
import { NOT_FOR_A_CLIENT, refusal } from '../../../app/src/commentary/say.ts';
import { enough } from '../../../app/src/views/snapshot-measures.ts';
import { comparable } from '../../../app/src/views/weighted-analytics.ts';
import { leadOf } from '../../../app/src/commentary/kinds.ts';
import { inDeckOrder, kindIdOf, openingOf, saidOf, wordedRun } from '../../../app/src/commentary/page1.ts';
import { cioPage1VM } from '../../../app/src/views/cio-pages-vm.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import * as books from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';

const have = (v: number | null) => (v === null ? { kind: 'missing', status: 'NOT AVAILABLE', reason: 'none' } : { kind: 'value', v });
const fig = (v: number | null) => ({ key: 'x', value: have(v), display: { text: v === null ? '' : v.toFixed(2), marker: null } });
const none = { roll3y: null, sharpe: null, dc: null };
const STATE = { edits: {}, ticks: {}, earlierInDeck: false };
/** The finding that opens the Observations of the run, as the deck reads it. */
const leadOfRun = (run: NonNullable<DesignSources['run']>): DesignSources['lead'] => openingOf(wordedRun(run, null), STATE, []);
const src = (o: { fund?: number | null; bench?: number | null; value?: number; invested?: number; run?: DesignSources['run'] } = {}): DesignSources => {
  const value = o.value ?? 12, invested = o.invested ?? 10;
  return {
    scope: 'family', unit: 'crore', client: null, run: o.run ?? null, lead: o.run ? leadOfRun(o.run) : null, regularGap: () => null, plans: [], adviser: null, measures: { before: none, after: null },
    overview: { kpis: [['cmv', value], ['invested', invested], ['gain', value - invested], ['absReturn', ((value - invested) / invested) * 100]].map(([id, v]) => ({ id, figure: fig(v as number) })), allocation: { rows: [{ kind: 'asset', label: 'Equity', pct: fig(55) }, { kind: 'asset', label: 'Debt', pct: fig(41) }, { kind: 'asset', label: 'Unknown', pct: fig(4) }] } } as never,
    now: { equity: null, debt: null, amc: null, overlap: null, funds: 3 },
    returns: { headline: { fund: fig(o.fund ?? null), bench: fig(o.bench ?? null) } } as never,
  };
};

const CASES = [books.case1, books.case2, books.case3, books.case4, books.case5, books.case6, books.case7, books.case8].map((mk) => { const c = mk(), facts = bookFacts(c.id, c.book, (c as { bonds?: never }).bonds); return { facts, run: runInsights(facts) }; });

describe('the return and the value', () => {
  test('ahead of the benchmark: the first card and our view; level: neither ahead nor behind', () => {
    const d = snapshotDesign(src({ fund: 13.467, bench: 11.83 }));
    assert.deepEqual([d.cards[0]!.figure, d.cards[0]!.text], ['13.47% a year', 'Earned since purchase (XIRR), against 11.83% for the same money in the benchmarks. The \u20b910.00 Cr invested is now worth \u20b912.00 Cr, a gain of \u20b92.00 Cr.']);
    assert.match(d.view.verdict, /^The portfolio is ahead of its benchmarks since purchase, /);
  });
  test('CR-0058: inside the band of the Observations it is close to the benchmarks, whichever side: no row, the first card and our view', () => {
    for (const [fund, bench] of [[11.83, 11.83], [11.58, 11.83], [12.08, 11.83]] as const) {
      const d = snapshotDesign(src({ fund, bench }));
      assert.equal(d.rows.length, 0);
      assert.deepEqual([d.cards[0]!.figure, d.cards[0]!.text], [`${fund.toFixed(2)}% a year`, 'Earned since purchase (XIRR), close to the 11.83% for the same money in the benchmarks. The \u20b910.00 Cr invested is now worth \u20b912.00 Cr, a gain of \u20b92.00 Cr.']);
      assert.equal(d.view.verdict, 'The portfolio is close to its benchmarks since purchase, and no part of it calls for a change.');
    }
    // one step outside it, on the figures as printed
    assert.deepEqual(snapshotDesign(src({ fund: 11.574, bench: 11.834 })).rows.map((r) => r.kind), ['OBS-RETURN']);
    assert.match(snapshotDesign(src({ fund: 12.09, bench: 11.83 })).view.verdict, /^The portfolio is ahead of its benchmarks/);
    // no success either
    assert.doesNotMatch(JSON.stringify([snapshotDesign(src({ fund: -2.1, bench: -2.2 }))].map((d) => [d.view, d.cards, d.rows])), /benchmark/);
  });
  test('behind it: a row, the first one, and what works opens with the gain', () => {
    const d = snapshotDesign(src({ fund: 9.1, bench: 11.83 }));
    assert.deepEqual([d.rows[0]!.kind, d.rows[0]!.figure, d.rows[0]!.versus], ['OBS-RETURN', '9.10%', 'vs 11.83%']);
    assert.match(d.rows[0]!.sentences[0]!, /2\.73% a year behind the same money/);
    assert.equal(d.cards[0]!.figure, '20.00%');
    assert.match(d.view.verdict, /^The portfolio is in gain, but it has earned less than its benchmarks since purchase\.$/);
  });
  test('a negative return is no success, even ahead of the benchmark', () => {
    const d = snapshotDesign(src({ fund: -2.13, bench: -5.41 }));
    assert.equal(d.cards[0]!.figure, '20.00%');
    assert.doesNotMatch(JSON.stringify([d.view, d.cards]), /benchmark/);
  });
  test('worth less than it cost: said first, no gain among what works', () => {
    const d = snapshotDesign(src({ value: 9, fund: -4, bench: 3 }));
    assert.deepEqual(d.rows.map((r) => r.kind), ['overall', 'OBS-RETURN']);
    assert.ok(d.rows[0]!.negative && d.rows[1]!.negative);
    assert.ok(!d.cards.some((c) => c.id === 'return'));
    assert.match(d.view.verdict, /^The portfolio is worth less than the money invested, and it has earned less/);
  });
  test('a class with no name is not classified; nothing to change is said so', () => {
    const d = snapshotDesign(src());
    assert.match(d.cards.find((c) => c.id === 'mix')!.text, /^Equity and debt, with 4\.00% not classified\./);
    assert.match(d.view.verdict, /no part of it calls for a change/);
    assert.equal(d.strip.next, 'Keep the present mix, and review it once a year.');
  });
});

describe('the findings as rows', () => {
  const cases = CASES;
  test('at most six, one of a kind, no text refused, every one with a step of its own; every finding that ranks has a rule', () => {
    const kinds = new Set<string>();
    for (const [i, run] of cases.entries()) {
      const d = snapshotDesign(src({ run }));
      assert.ok(d.rows.length <= 6 && new Set(d.rows.map((r) => r.kind)).size === d.rows.length, `case ${i + 1}`);
      for (const r of d.rows) {
        kinds.add(r.kind);
        assert.equal(refusal([r.figure, r.versus ?? '', ...r.sentences, r.tag.text].join(' '), r.facts), null);
        assert.ok(!r.tag.inPlan && r.tag.next !== null, r.kind);
      }
      for (const f of attentionOf(run.run)) assert.ok(f.testId in ROWS, `${f.testId} has no row`);
    }
    assert.ok(kinds.size >= 8, [...kinds].join());
  });
});

// the kinds of row the eight books build, and those with a rule and no book here: only their fixed words are read
const BUILT: readonly string[] = ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4', 'CIO-B1', 'CIO-B3', 'CIO-B5', 'CIO-C2', 'CIO-C3', 'CIO-D1', 'CIO-D2', 'CIO-D4', 'CIO-E2', 'CIO-F1', 'CIO-H1', 'CIO-H2C', 'CIO-X1'];
const NO_CASE: readonly string[] = ['CIO-A5', 'CIO-A7', 'CIO-B4', 'CIO-E1'];
// a row whose fixed words are refused is left out without a word, on every book: CIO-F1 ("should") and CIO-A1 ("buy") never printed
test('no fixed word of a row is one a client is not to read; every finding alone has its row', () => {
  // line by line, the comments taken out; "null", "undefined" and a field "reading" are words of the code
  const lines = (code: string): string[] => code.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l));
  const faults = (code: string): string[] => lines(code).flatMap((l) => NOT_FOR_A_CLIENT.flatMap(([what, re]) => { const m = what === 'a missing figure' ? null : re.exec(l.replace(/\breading:|\.reading\b/g, '')); return m ? [`${what}: ${m[0]}`] : []; }));
  const all = readFileSync(new URL('../../../app/src/commentary/snapshot-rows.ts', import.meta.url), 'utf8'), from = all.indexOf('export const ROWS'), rules = all.slice(from);
  assert.ok(from > 0 && lines(rules).length > 200, String(lines(rules).length));
  assert.deepEqual(faults(rules), []);
  assert.deepEqual(faults(rules.replace('and one large name can undo it.', 'so no one name should be able to harm it.')), ['advice: should']);
  const seen = new Set<string>(), without: string[] = [];
  for (const { facts, run } of CASES) for (const f of attentionOf(run)) {
    const d = snapshotDesign({ ...src({ run: { facts, run: { ...run, page1: null as never, selection: { ...run.selection, ranked: [{ ...f, children: [] }], supporting: [] } } } }), lead: null });
    // CR-0061: the funds behind give way to the row on the active large caps where they are the same funds
    if (d.rows.some((r) => r.kind === f.testId)) seen.add(f.testId); else if (!(['CIO-D1', 'CIO-D2'].includes(f.testId) && d.rows.some((r) => r.kind === 'SNAP-LARGE'))) without.push(`${facts.scopeKey} ${f.testId}`);
  }
  assert.deepEqual(without, []);
  // the kinds whose row is built here, and the kinds with a rule and no case: a new rule has to be put in one of the two lists
  assert.deepEqual([...seen].sort(), BUILT);
  assert.deepEqual(Object.keys(ROWS).filter((k) => !seen.has(k)).sort(), NO_CASE);
});
// every way the finding on one company can fire (insights/tests/cio-b1.ts): above the limit in any number of lines, else in two or more
test('one company: every fixed word is true of the ways it is held', () => {
  const from = CASES.map(({ facts, run }) => ({ facts, run, f: attentionOf(run).find((x) => x.testId === 'CIO-B1') })).find((x) => x.f)!;
  const rowOf = (o: Record<string, unknown>) => {
    const f = { ...from.f!, figures: { ...from.f!.figures, directCr: 0, viaFundsCr: 0, viaDebtCr: 0, fundsHolding: 0, limitPct: 10, pctOfEquity: 14.2, ...o }, children: [] } as never;
    const d = snapshotDesign({ ...src({ run: { facts: from.facts, run: { ...from.run, page1: null as never, selection: { ...from.run.selection, ranked: [f], supporting: [] } } } }), lead: null }), r = d.rows[0]!;
    assert.equal(r.kind, 'CIO-B1');
    return [r.headline, r.sentences.slice(1).map((t) => t.replace(/[\d.]+% of the equity, above the limit of \d+%/, 'N of the equity, above the limit')).join(' '), r.issue, r.why];
  };
  const LIMIT = 'It is N of the equity, above the limit for one stock.', ONE = 'The result of one company can move the whole portfolio.', MANY = 'A setback there would reach several holdings at once.';
  const above = ['One company above its limit', LIMIT, 'too much of it rests on one company', ONE], large = ['Exposure to one company', '', 'it is exposed to one company', 'The result of one company reaches the portfolio through this exposure.'];
  const manyAbove = ['One company in many places', LIMIT, 'too much of it rests on one company', MANY], many = ['One company in many places', 'No single line of the holdings shows the full amount.', 'one company sits in several of its holdings', MANY];
  const WAYS: ReadonlyArray<readonly [string, Record<string, unknown>, string[]]> = [
    ['one line of shares, above', { directCr: 3, lines: 1, aboveLimit: true }, above], ['one fund, above', { viaFundsCr: 3, fundsHolding: 1, lines: 1, aboveLimit: true }, above],
    ['one hybrid fund with its shares and its debt, above', { viaFundsCr: 3, fundsHolding: 1, viaDebtCr: 1, lines: 1, aboveLimit: true }, above],
    ['two lines of shares', { directCr: 3, lines: 2, aboveLimit: false }, large], ['debt only, in two lines', { viaDebtCr: 3, lines: 2, aboveLimit: false }, large],
    ['two lines of shares, above', { directCr: 3, lines: 2, aboveLimit: true }, above],
    ['shares and a fund', { directCr: 3, viaFundsCr: 1, fundsHolding: 1, lines: 2, aboveLimit: false }, many], ['shares and a fund, above', { directCr: 3, viaFundsCr: 1, fundsHolding: 1, lines: 2, aboveLimit: true }, manyAbove],
    ['several funds', { viaFundsCr: 3, fundsHolding: 3, lines: 3, aboveLimit: false }, many], ['shares and debt', { directCr: 3, viaDebtCr: 1, lines: 2, aboveLimit: false }, many],
  ];
  for (const [name, o, want] of WAYS) assert.deepEqual(rowOf(o), want, name);
});
test('one company is one row, by the finding that opens the Observations', () => {
  const { run } = CASES[0]!, f = run.selection.ranked.find((x) => x.severity !== 'positive')!;
  const of = (ids: string[], lead: string | null): string[] => attentionOf({ ...run, page1: null as never, selection: { ...run.selection, ranked: ids.map((id) => ({ ...f, id, testId: id as never, children: [] })), supporting: [] } }, lead).map((x) => x.testId);
  for (const ids of [['CIO-C2', 'CIO-B4', 'CIO-B1'], ['CIO-B1', 'CIO-B4', 'CIO-C2']]) {
    assert.deepEqual(of(ids, null), ids.slice(0, 2));
    for (const lead of ['CIO-B1', 'CIO-C2']) assert.deepEqual(of(ids, lead), ids.filter((id) => id === lead || id === 'CIO-B4'));
  }
  assert.deepEqual(of(['CIO-C2', 'CIO-B4'], 'CIO-B1'), ['CIO-C2', 'CIO-B4'], 'a lead that is not there takes nothing away');
});
test('a plan on a portfolio whose total is zero: the money moved, and no share of it', () => {
  const { facts, run } = CASES[0]!, plan = { name: "The adviser's plan", moves: new Map(), newHouses: new Map() }, side = { equity: null, debt: null, amc: null, overlap: null, funds: 2 };
  const reason = (portfolio: number): string => snapshotDesign({ ...src({ run: { facts, run } }), now: side, plans: [plan], adviser: { plan, after: side, totals: { portfolio, portfolioAfter: portfolio, released: 1e10, freshMoney: 0 } as never, kept: null, company: () => null, equity: null, share: () => null } }).view.reason;
  assert.match(reason(1e11), /^The plan moves \u20B910\.00 Cr \(10\.00%\)/);
  assert.match(reason(0), /^The plan moves \u20B910\.00 Cr(?: and acts|\.)/);
});

type Case = (typeof CASES)[number];
/** The design of a case with an adviser's plan that does `move` to every holding of the funds and lines given. */
const planned = ({ facts, run }: Case, hit: (id: string) => boolean, move: 'exit' | 'reduce' | 'add' | 'retain', funds: [number, number] = [9, 8]): ReturnType<typeof snapshotDesign> => {
  const m = { exit: { less: true, more: false, out: true }, reduce: { less: true, more: false, out: false }, add: { less: false, more: true, out: false }, retain: { less: false, more: false, out: false } };
  const plan = { name: "The adviser's plan", moves: new Map(facts.holdings.map((h) => [h.id, hit(h.id) ? m[move] : m.retain])), newHouses: new Map() }, side = { equity: null, debt: null, amc: null, overlap: null, funds: funds[1] };
  return snapshotDesign({ ...src({ run: { facts, run } }), now: { ...side, funds: funds[0] }, plans: [plan], adviser: move === 'retain' ? null : { plan, after: side, totals: { portfolio: 1e11, portfolioAfter: 1e11, released: 1e10, freshMoney: 0 } as never, kept: null, company: () => null, equity: null, share: () => null } });
};
test('the lead by its group: the breach by its limit, funds that repeat each other only together, the overall view under a name of its own', () => {
  const l = (id: string, o: { breach?: number; noCushion?: boolean; overlap?: boolean } = {}) => { const x = leadOf({ breach: null, ...o, id }); return [x.id, x.group]; };
  assert.deepEqual([l('OBS-FEES'), l('OBS-SLEEVE'), l('CIO-A1', { overlap: true }), l('CIO-A1'), l('CIO-A2')], [['OBS-FEES', 'fees'], ['OBS-SLEEVE', 'duplication'], ['CIO-A1', 'duplication'], ['CIO-A1', 'crowding'], ['CIO-A2', 'crowding']]);
  assert.deepEqual([l('CIO-B4', { breach: 2.6 }), l('CIO-B4'), l('CIO-H1')], [['CIO-B4', 'breach'], ['CIO-B4', null], ['CIO-H1', null]]);
  assert.deepEqual([l('overall', { noCushion: true }), l('overall'), l('CIO-E1')], [['no-cushion', 'shape'], ['shape', 'shape'], ['CIO-E1', 'shape']]);
});
test('the lead of a run is the finding that opens its Observations, and none where the analyst unticks everything', () => {
  for (const c of CASES) {
    const lead = leadOfRun(c)!, w = wordedRun(c, null), items = cioPage1VM(w as never, STATE)!.sections.flatMap((s) => s.items);
    assert.equal(lead.id === 'no-cushion' || lead.id === 'shape' ? 'overall' : lead.id, kindIdOf(inDeckOrder(items.filter((i) => i.inDeck), saidOf(w))[0]!));
    assert.equal(openingOf(w, { ...STATE, ticks: Object.fromEntries(items.map((i) => [i.key, false])) }, []), null);
  }
});
test('our view takes the lead it is given: the fees and the duplication, which are no rows of this slide, in words of their own', () => {
  let n = 0;
  for (const run of CASES) {
    const at = (lead: DesignSources['lead'], o = {}): ReturnType<typeof snapshotDesign> => snapshotDesign({ ...src({ run, ...o }), lead });
    const fees = at({ id: 'OBS-FEES', group: 'fees' }), weak = at({ id: 'OBS-SLEEVE', group: 'duplication' }), many = at({ id: 'CIO-A1', group: 'duplication' });
    assert.equal(fees.view.verdict, 'The portfolio is in gain, but active fees have added little or nothing to its return.');
    assert.equal(fees.view.reason, 'A fee for active management has to be earned back every year.');
    assert.equal(at({ id: 'OBS-FEES', group: 'fees' }, { fund: 9.1, bench: 11.83 }).rows[0]!.kind, 'OBS-RETURN');
    assert.equal(weak.view.verdict, 'The portfolio is in gain, but weak funds of one category repeat each other.');
    assert.equal(many.view.verdict, 'The portfolio is in gain, but many of its funds hold the same shares.');
    // the overall view: without a cushion of debt it has words of its own; a neutral one leaves our view to the first row
    const thin = at({ id: 'no-cushion', group: 'shape' }), shape = at({ id: 'shape', group: 'shape' });
    assert.equal(thin.view.verdict, 'The portfolio is in gain, but little or no debt is held directly to absorb a decline in its equity.');
    assert.equal(thin.view.reason, 'Without a sufficient debt reserve, equity may have to be sold after a decline.');
    if (shape.rows[0]) assert.ok(shape.view.verdict.includes(shape.rows[0].issue));
    const low = at({ id: 'shape', group: 'shape' }, { value: 9 });
    assert.equal(low.view.verdict, `The portfolio is worth less than the money invested${low.rows[1] ? `, and ${low.rows[1].issue}` : ''}.`);
    for (const [d, kind] of [[weak, 'CIO-A3'], [many, 'CIO-A1']] as const) if (d.rows.some((r) => r.kind === kind)) { n++; assert.equal(d.rows[0]!.kind, kind); }
    const own = at(leadOfRun(run), { fund: 9.1, bench: 11.83 });
    if (own.rows[0]!.kind !== 'OBS-RETURN') assert.match(own.view.verdict, /^The portfolio trails its benchmarks since purchase, and /);
    assert.ok(own.rows.some((r) => r.kind === 'OBS-RETURN'));
  }
  assert.ok(n > 0);
});
test('new money closes a small gap only', () => {
  const at = (side: 'above' | 'below', pct: number, minPct: number, maxPct: number) => newMoneyFor({ side, pct, minPct, maxPct });
  // 76.1 of 100 at the most 20%: the whole has to be 380.5; 55 of 100 at the least 60%: 12.5 more
  assert.ok(Math.abs(at('above', 76.1, 0, 20) - 2.805) < 1e-9 && Math.abs(at('below', 55, 60, 100) - 0.125) < 1e-9);
  assert.deepEqual([at('above', 5, 0, 0), at('below', 90, 100, 100)], [Infinity, Infinity]);
  let n = 0;
  for (const run of CASES) for (const f of attentionOf(run.run).filter((x) => x.testId === 'CIO-E2')) {
    const r = snapshotDesign(src({ run })).rows.find((x) => x.kind === 'CIO-E2'), out = (f.figures as { out: Array<Parameters<typeof newMoneyFor>[0]> }).out[0]!;
    if (!r) continue;
    n++;
    assert.equal(r.tag.text, newMoneyFor(out) > NEW_MONEY_MOST ? 'Shift within the portfolio in stages' : 'Close the gap with new money');
    assert.equal(r.sentences.includes('New money alone would not close it.'), newMoneyFor(out) > NEW_MONEY_MOST);
  }
  assert.ok(n > 0);
});
test('the same funds have one row, the most specific one', () => {
  const kinds = (...x: Array<[string, string[]]>) => oneRowForAFund(x.map(([kind, ids]) => ({ kind, ids }))).map((r) => r.kind);
  assert.deepEqual(kinds(['CIO-D2', ['a']], ['CIO-D1', ['a']], ['CIO-A2', ['a']]), ['CIO-D1', 'CIO-A2']);
  assert.deepEqual(kinds(['CIO-D2', ['a', 'b']], ['CIO-D1', ['a']]), ['CIO-D2', 'CIO-D1']);
  assert.deepEqual(kinds(['CIO-C3', ['a']], ['CIO-D1', ['a']], ['CIO-D2', ['a']]), ['CIO-C3']);
});
describe('the tag says what the plan does with the row it stands on', () => {
  const COUNTS = ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4', 'CIO-A5', 'CIO-A7'];
  test('a finding on the number of holdings is answered by exits, never by a holding made smaller', () => {
    const seen = new Set<string>();
    for (const c of CASES) {
      for (const r of planned(c, () => true, 'reduce').rows.filter((x) => COUNTS.includes(x.kind))) { seen.add(r.kind); assert.ok(!r.tag.inPlan, `${r.kind}: ${r.tag.text}`); }
      for (const r of planned(c, () => true, 'exit').rows.filter((x) => COUNTS.includes(x.kind))) assert.match(r.tag.text, /^Exits /, r.kind);
      // an exit beside as many new funds: the number held does not come down
      for (const r of planned(c, () => true, 'exit', [9, 9]).rows.filter((x) => x.kind === 'CIO-A1')) assert.ok(!r.tag.inPlan);
      for (const r of planned(c, () => true, 'add').rows) assert.ok(!r.tag.inPlan || /^Adds to/.test(r.tag.text), `${r.kind}: ${r.tag.text}`);
    }
    assert.ok(seen.size >= 3, [...seen].join());
  });
  test('the money of the fund that leaves goes into the one that stays: the consolidation is in the plan', () => {
    let n = 0, two = 0;
    for (const { facts, run } of CASES) for (const kind of ['CIO-A2', 'CIO-A3'] as const) {
      const f = attentionOf(run).find((x) => x.testId === kind);
      if (!f) continue;
      // CR-0061 (D452): the row on the funds of one category speaks of the category that holds the most money, worked out here
      const byCategory = new Map<string, typeof facts.funds>();
      for (const q of facts.funds) if (q.assetClass === 'Equity' && !q.hybrid && q.passive !== true && q.category) byCategory.set(q.category.trim().toLowerCase(), [...(byCategory.get(q.category.trim().toLowerCase()) ?? []), q]);
      const worth = (qs: typeof facts.funds): number => qs.reduce((t, q) => t + (q.valueCr.kind === 'value' ? q.valueCr.v : 0), 0);
      const largest = [...byCategory.values()].filter((qs) => qs.length > 1).sort((a, b) => worth(b) - worth(a))[0];
      const subjects = kind === 'CIO-A3' ? largest!.map((q) => q.key) : f.subjects;
      const ids = subjects.map((k) => facts.funds.find((x) => x.key === k)!.holdingIds as readonly string[]), still = { less: false, more: false, out: false };
      const moves = new Map<string, { less: boolean; more: boolean; out: boolean }>(facts.holdings.map((h) => [h.id, still]));
      for (const id of ids[0]!) moves.set(id, { less: true, more: false, out: true });
      for (const id of ids[1]!) moves.set(id, { less: false, more: true, out: false });
      const plan = { name: "The adviser's plan", moves, newHouses: new Map() }, side = { equity: null, debt: null, amc: null, overlap: null, funds: 8 };
      const r = snapshotDesign({ ...src({ run: { facts, run } }), plans: [plan], adviser: { plan, after: side, totals: { portfolio: 1e11, portfolioAfter: 1e11, released: 1e10, freshMoney: 0 } as never, kept: null, company: () => null, equity: null, share: () => null } }).rows.find((x) => x.kind === kind);
      if (!r) continue;
      if (ids.length === 2) two++;
      n++;
      assert.ok(r.tag.inPlan, `${kind}: ${r.tag.text}`);
      assert.match(r.tag.text, ids.length === 2 ? /^Exits one of the two funds$/ : /^Exits one of the \w+ funds$/);
    }
    assert.ok(n > 1 && two > 0, `${n} rows, ${two} of a pair`);
  });
  test('CR-0058: a scheme and the funds that trail beside a plan that adds to them: what it does, and nothing to check later', () => {
    const made = (c: Case, share: number) => {
      const plan = { name: "The adviser's plan", moves: new Map(c.facts.holdings.map((h) => [h.id as string, { less: false, more: true, out: false }])), newHouses: new Map() }, side = { equity: null, debt: null, amc: null, overlap: null, funds: 8 };
      return snapshotDesign({ ...src({ run: c }), now: side, plans: [plan], adviser: { plan, after: side, totals: { portfolio: 1e11, portfolioAfter: 1e11, released: 1e10, freshMoney: 0 } as never, kept: null, company: () => null, equity: null, share: () => share } }).rows;
    };
    let lines = 0, funds = 0;
    for (const c of CASES) {
      for (const r of made(c, 99)) {
        assert.doesNotMatch(r.tag.text, /^Check .* again/, `${r.kind}: ${r.tag.text}`);
        if (r.kind === 'CIO-B5' && /above the limit$/.test(r.headline)) { lines++; assert.deepEqual([r.tag.text, r.tag.acts], ['Raises it to 99.00% of the portfolio', false]); }
        if (r.kind === 'CIO-D1') { funds++; assert.match(r.tag.text, /^Adds to /); assert.equal(r.tag.acts, false); }
      }
    }
    assert.ok(lines > 0 && funds > 0, `${lines} ${funds}`);
  });
  test('CR-0058: a company by all the plan leaves: lowered, raised, unchanged with more in one of its ways, and not known', () => {
    const c = CASES.find((x) => attentionOf(x.run).some((f) => f.testId === 'CIO-B1'))!, f = attentionOf(c.run).find((x) => x.testId === 'CIO-B1')!, key = (f.figures as { company: { key: string } }).company.key, now = (f.figures as { shareOfBook: number }).shareOfBook * 100;
    const still = { less: false, more: false, out: false }, plan = { name: "The adviser's plan", moves: new Map(c.facts.holdings.map((h) => [h.id as string, still])), newHouses: new Map() }, side = { equity: null, debt: null, amc: null, overlap: null, funds: 8 };
    const at = (x: { then: number; adds: boolean } | null, moves = plan.moves) => { const p = { ...plan, moves }; return snapshotDesign({ ...src({ run: c }), plans: [p], adviser: { plan: p, after: side, totals: { portfolio: 1e11, portfolioAfter: 1e11, released: 1e10, freshMoney: 0 } as never, kept: null, equity: null, share: () => null, company: (k) => (x === null || k !== key ? null : { ofBook: { now, then: x.then }, ofDebt: { now: 0, then: 0 }, adds: x.adds }) } }); };
    const tag = (d: ReturnType<typeof at>) => d.rows.find((r) => r.kind === 'CIO-B1')!.tag;
    // CR-0059 (D448): lower because the plan sells some of it; where the plan sells nothing that holds it, a fall is no answer
    const own = new Map([...plan.moves].map(([k]) => [k, { ...still, less: true }]));
    assert.deepEqual(tag(at({ then: now - 1, adds: true })), { inPlan: false, acts: false, text: 'Track the total held in this company', next: null });
    assert.deepEqual(tag(at({ then: now - 1, adds: true }, own)), { inPlan: true, acts: true, text: `Lowers it to ${(now - 1).toFixed(2)}% of the portfolio`, next: null });
    const up = at({ then: now + 1, adds: true });
    assert.deepEqual(tag(up), { inPlan: true, acts: false, text: `Raises it to ${(now + 1).toFixed(2)}% of the portfolio`, next: null });
    assert.doesNotMatch(up.strip.next, /add no more/);
    assert.doesNotMatch(up.view.reason, /acts on/);
    assert.equal(tag(at({ then: now, adds: false })).text, 'Add no more to this company');
    for (const x of [{ then: now, adds: true }, null]) assert.deepEqual(tag(at(x)), { inPlan: false, acts: false, text: 'Track the total held in this company', next: null });
    // money into a fund that holds it, whatever the figures say
    const via = (f.rows!.companies![0]!.via.map((v) => v.fund)).flatMap((k) => c.facts.funds.find((q) => q.key === k)?.holdingIds ?? (k.startsWith('holding:') ? [k.slice(8)] : []));
    assert.equal(tag(at({ then: now, adds: false }, new Map([...plan.moves, [via[0]! as string, { ...still, more: true }]]))).text, 'Track the total held in this company');
  });
  test('a plan that acts on other holdings only leaves the row a next step', () => {
    for (const c of CASES) for (const r of planned(c, () => false, 'exit').rows) assert.ok(!r.tag.inPlan, `${r.kind}: ${r.tag.text}`);
  });
  test('a plan that only retains: the strip names what stays open, and never says to keep things as they are', () => {
    for (const c of CASES) { const d = planned(c, () => false, 'retain'); if (d.rows.length > 0) assert.doesNotMatch(d.strip.next, /^Keep the present mix/); }
  });
  test('CR-0058: a mix with a class outside its range is not among what works, the next true card takes its place, and its figures stand at the foot', () => {
    let n = 0, kept = 0;
    for (const c of CASES) {
      const d = planned(c, () => false, 'retain'), out = attentionOf(c.run).some((f) => f.testId === 'CIO-E2');
      if (!out) { if (d.cards.some((x) => x.id === 'mix')) kept++; continue; }
      n++;
      assert.ok(!d.cards.some((x) => x.id === 'mix' || /\b(?:above|below) (?:its|their) range/.test(x.text)), JSON.stringify(d.cards));
      // the mix is still on the slide: at the foot, first, with a figure for each class it names
      const m = d.strip.measures[0]!;
      assert.equal(m.id, 'mix'); assert.equal(m.before.split(' / ').length, m.label.split(/, | and /).length); assert.doesNotMatch(m.label, /range/);
    }
    assert.ok(n > 0 && kept > 0, `${n} ${kept}`);
  });
});

test('a pair whose coverage differs by more than ten points is left out of the strip', () => {
  const f = (covered: number, ofFunds = 1) => ({ v: 1, covered, ofFunds });
  assert.deepEqual([enough(f(0.09, 0.49)), enough(f(0.09, 0.5))?.v, enough(null)], [null, 1, null]);
  assert.deepEqual([comparable(f(0.6), f(0.7)), comparable(f(0.6), f(0.71)), comparable(f(0.6), null)], [true, false, false]);
  const c = CASES[0]!, side = { equity: null, debt: null, amc: null, overlap: null, funds: 3 }, plan = { name: "The adviser's plan", moves: new Map(), newHouses: new Map() };
  const m = (sharpe: number) => ({ roll3y: f(sharpe), sharpe: f(0.6), dc: null });
  const d = snapshotDesign({ ...src({ run: c }), adviser: { plan, after: side, totals: { portfolio: 1e11, portfolioAfter: 1e11, released: 1e10, freshMoney: 0 } as never, kept: null }, measures: { before: m(0.6), after: m(0.8) } });
  assert.deepEqual(d.strip.measures.map((x) => x.id).filter((x) => ['roll3y', 'sharpe', 'dc'].includes(x)), ['sharpe']);
});

test('a figure for under half of the equity mutual funds, or uneven across the plan, is named in the footnote with its reason', () => {
  const f = (ofFunds: number, covered = 0.3) => ({ v: 1.234, covered, ofFunds });
  const of = (sharpe: number) => snapshotDesign({ ...src({ run: CASES[0]! }), measures: { before: { roll3y: f(1), sharpe: f(sharpe), dc: null }, after: null } });
  assert.equal(of(0.49).leftOut, '3Y Sharpe ratio (weighted) is not shown: it covers less than half of the value of the equity mutual funds.');
  assert.ok(!of(0.49).strip.measures.some((m) => m.id === 'sharpe'));
  assert.equal(of(0.5).leftOut, null);
  assert.equal(of(0.5).strip.measures.find((m) => m.id === 'sharpe')?.label, '3Y Sharpe ratio (weighted)');
  assert.equal(leftOutOf(['A', 'B'], ['C']), 'A and B are not shown: each covers less than half of the value of the equity mutual funds. C is not shown: the part of the value it covers differs before and after the plan.');
});
