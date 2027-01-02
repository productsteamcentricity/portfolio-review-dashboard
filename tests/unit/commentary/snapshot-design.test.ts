// covers: E-114
// CR-0050: the words of the Review Snapshot where the exported books cannot show them: the return against the benchmark both ways, a
// value under its cost, every kind of finding as a row, and a book with nothing to change. Figures by hand from invented numbers.

import { describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { attentionOf, breachesAlone, leftOutOf, oneRowForAFund, othersAbove, snapshotDesign, type DesignSources } from '../../../app/src/commentary/snapshot-design.ts';
import { alsoOutside, feesByFundsRow, ROWS, withOthers } from '../../../app/src/commentary/snapshot-rows.ts';
import { combined, mostlyActive } from '../../../app/src/commentary/combined.ts';
import { NEW_MONEY_MOST, newMoneyFor, NO_EXTRAS } from '../../../app/src/commentary/observations.ts';
import { NOT_FOR_A_CLIENT, refusal, Said } from '../../../app/src/commentary/say.ts';
import { enough } from '../../../app/src/views/snapshot-measures.ts';
import { comparable } from '../../../app/src/views/weighted-analytics.ts';
import { leadOf } from '../../../app/src/commentary/kinds.ts';
import { inDeckOrder, kindIdOf, openingOf, saidOf, wordedRun } from '../../../app/src/commentary/page1.ts';
import { cioPage1VM } from '../../../app/src/views/cio-pages-vm.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import * as books from '../../fixtures/insight-books.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { crowdedBook } from '../../helpers/argument-books.ts';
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
  const all = readFileSync(new URL('../../../app/src/commentary/snapshot-rows.ts', import.meta.url), 'utf8'), from = all.indexOf('export function behindRow'), rules = all.slice(from);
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
    // CR-0061, the review's delta: above its limit the row OPENS with the limit, and how the company is held follows: the slide drops a
    // row's sentences from the end, so the limit is never the sentence lost for room
    const above = o.aboveLimit === true, [first, ...rest] = r.sentences;
    if (above) { assert.match(first!, /^.+ is 14\.20% of the equity, above the limit of 10% for one stock\.$/); assert.match(rest.join(' '), /^It is held as [^.]*(?:\.\d\d[^.]*)*\.$/); }
    else assert.doesNotMatch(r.sentences.join(' '), /limit/);
    return [r.headline, above ? first!.replace(/^.+ is [\d.]+% of the equity, above the limit of \d+%/, () => 'It is N of the equity, above the limit') : rest.join(' '), r.issue, r.why];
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
// CR-0061, the review's delta (must-fix 1). Invented findings: only the fields the rule reads are set
test('of one kind the finding that itself breaches a limit is the one written, the largest share first, and the others are counted', () => {
  const { run } = CASES[0]!, f = run.selection.ranked.find((x) => x.severity !== 'positive')!;
  const b1 = (id: string, pct: number, above: boolean, children: unknown[] = []) => ({ ...f, id, testId: 'CIO-B1', figures: { company: { key: id, label: id }, pctOfEquity: pct, aboveLimit: above, limitPct: 10 }, children });
  const f1 = (id: string, of: string, pct: number) => ({ ...f, id, testId: 'CIO-F1', figures: { issuer: { key: of, label: of }, pctOfDebt: pct, limitPct: 15 }, children: [] });
  const runOf = (fs: unknown[]) => ({ ...run, page1: null as never, selection: { ...run.selection, ranked: fs as never, supporting: [] } });
  const of = (fs: unknown[], lead: string | null = null): string[] => attentionOf(runOf(fs), lead).map((x) => x.id);
  const soft = b1('soft', 6, false), small = b1('small', 11, true), large = b1('large', 14, true), c2 = { ...f, id: 'twice', testId: 'CIO-C2', children: [] };
  // a company inside its limit that the engine ranks first, and two above it: the row is of the larger of the two
  assert.deepEqual(of([soft, small, large]), ['large']);
  assert.deepEqual(of([soft, large, small]), ['large']);
  // none above the limit: the first, as before
  assert.deepEqual(of([soft, b1('other', 4, false)]), ['soft']);
  // a breach merged into a finding of another test is judged by itself: it is written for its own kind, and the finding that carries it
  // is no breach
  const issuer = f1('issuer', 'soft', 40), carried = { ...soft, id: 'carried', children: [soft, issuer] };
  assert.equal(breachesAlone(carried as never), false);
  assert.equal(breachesAlone(issuer as never), true);
  assert.deepEqual(of([carried]), ['carried', 'issuer']);
  // two issuers above the limit, one of them merged: the larger share has the row
  assert.deepEqual(of([carried, f1('second', 'elsewhere', 55)]), ['carried', 'second']);
  // the finding that opens the Observations keeps its kind only where no finding of the kind breaches by itself
  assert.deepEqual(of([c2, soft], 'CIO-C2'), ['twice']);
  assert.deepEqual(of([c2, soft, large], 'CIO-C2'), ['large']);
  assert.deepEqual(of([{ ...c2, id: 'held twice', children: [c2, large] }], 'CIO-C2'), ['large']);
  // the finding that opens the Observations keeps the row of its kind where it breaches by itself, though another holds more: the
  // opening paragraph and the row are one finding. A lead that breaches nothing gives the row to the one that does, as above
  assert.deepEqual(of([small, large], 'CIO-B1'), ['small']);
  assert.deepEqual(of([small, large]), ['large']);
  assert.deepEqual(of([soft, small, large], 'CIO-B1'), ['large']);
  assert.deepEqual(of([f1('first', 'one house', 20), f1('second', 'elsewhere', 55)], 'CIO-F1'), ['first']);
  // the others above the same limit: one company is one, however often the engine lists it
  const others = (fs: unknown[], x: unknown): number => othersAbove(runOf(fs) as never, x as never);
  assert.equal(others([small, large], small), 1, 'the row of the lead counts the one that holds more');
  assert.equal(others([soft, small, large], large), 1);
  assert.equal(others([{ ...large, id: 'copy', children: [large] }, small, soft], large), 1);
  assert.equal(others([soft, large], large), 0);
  assert.equal(others([soft, small, large], soft), 0, 'a finding that breaches nothing counts nothing');
  assert.equal(others([issuer, f1('second', 'elsewhere', 55), f1('third', 'a third', 20)], issuer), 2);
});
test('the count of the others stands in the sentence of the limit; every class outside its range after the first is said', () => {
  const said = new Said('crore');
  const company = { kind: 'CIO-B1', sentences: ['Sample is 14.20% of the equity, above the limit of 10% for one stock.', 'It is held as \u20b93.00 Cr in shares.'] } as never;
  const debt = { kind: 'CIO-F1', sentences: ['Sample is \u20b91.00 Cr of the debt, against a limit of 15% for one issuer.', 'Debt is held for safety, and one large name can undo it.'] } as never;
  assert.equal(withOthers(company, 0, said), company);
  assert.deepEqual(withOthers(company, 1, said).sentences, ['Sample is 14.20% of the equity, above the limit of 10% for one stock; one other company is above it as well.', 'It is held as \u20b93.00 Cr in shares.']);
  assert.equal(withOthers(company, 3, said).sentences[0], 'Sample is 14.20% of the equity, above the limit of 10% for one stock; three other companies are above it as well.');
  assert.equal(withOthers(debt, 1, said).sentences[0], 'Sample is \u20b91.00 Cr of the debt, against a limit of 15% for one issuer; one other issuer is above it as well.');
  assert.equal(withOthers(debt, 12, said).sentences[0], 'Sample is \u20b91.00 Cr of the debt, against a limit of 15% for one issuer; 12 other issuers are above it as well.');
  // a row that states no limit counts nothing
  const plain = { kind: 'CIO-B1', sentences: ['Sample: \u20b93.00 Cr in shares and \u20b91.00 Cr through two funds.'] } as never;
  assert.equal(withOthers(plain, 2, said), plain);
  const row = (label: string, side: 'above' | 'below') => ({ key: label, label, side, pct: 0, minPct: 0, maxPct: 0, band: '', edgeCr: 0, edgePct: 0 });
  assert.deepEqual(alsoOutside([]), []);
  assert.deepEqual(alsoOutside([row('debt', 'below')]), ['Debt is below the range as well.']);
  assert.deepEqual(alsoOutside([row('commodities', 'above')]), ['Commodities are above the range as well.']);
  assert.deepEqual(alsoOutside([row('debt', 'below'), row('commodities', 'above')]), ['Debt is below the range as well.', 'Commodities are above the range as well.']);
  assert.deepEqual(alsoOutside([row('equity', 'above'), row('commodities', 'above')]), ['Equity and commodities are above their ranges as well.']);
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
test('our view takes the lead it is given: the duplication, which is no row of this slide, in words of its own; the fees in the words of their row, and without one of the first row', () => {
  let n = 0;
  for (const run of CASES) {
    const at = (lead: DesignSources['lead'], o = {}): ReturnType<typeof snapshotDesign> => snapshotDesign({ ...src({ run, ...o }), lead });
    const fees = at({ id: 'OBS-FEES', group: 'fees' }), weak = at({ id: 'OBS-SLEEVE', group: 'duplication' }), many = at({ id: 'CIO-A1', group: 'duplication' });
    // D484: the return is not known here and no row on the fees is printed: our view is of the first row, in its words
    const head = fees.rows.find((r) => r.kind !== 'overall');
    assert.equal(fees.view.verdict, head ? `The portfolio is in gain, but ${head.issue}.` : 'The portfolio is in gain, and no part of it calls for a change.');
    assert.equal(fees.view.reason, head ? head.why : 'The mix of assets decides most of the result from here.');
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

// CR-0061 (D468): where the review has no return of the whole portfolio, the row on the active fees rests on the funds' own figures. The
// invented book of the piece (thirteen active equity funds and an index fund), and the same book with a return or a holding period changed.
describe('D468: active fees by the funds\' own cash flows', () => {
  const runOf = (rows: readonly BookRow[]): NonNullable<DesignSources['run']> => { const facts = bookFacts('crowded', rows); return { run: runInsights(facts), facts }; };
  const design = (rows: readonly BookRow[], o: { fund?: number; bench?: number } = {}): ReturnType<typeof snapshotDesign> => snapshotDesign(src({ ...o, run: runOf(rows) }));
  /** The book with the funds whose name starts so changed: 'ahead' and 'behind' move the benchmark's return to the other side of the fund's. */
  const book = (change: Readonly<Record<string, 'ahead' | 'behind' | Partial<BookRow>>> = {}): BookRow[] => crowdedBook().book.map((b) => {
    const c = Object.entries(change).find(([k]) => b.name.startsWith(k))?.[1];
    return c === undefined ? b : c === 'ahead' ? { ...b, bmxirr: b.xirr - 0.4 } : c === 'behind' ? { ...b, bmxirr: b.xirr + 0.4 } : { ...b, ...c };
  });
  const equity = (rows: readonly BookRow[]): BookRow[] => rows.filter((b) => b.asset === 'Equity'), active = (rows: readonly BookRow[]): BookRow[] => equity(rows).filter((b) => !/index/i.test(b.cat));
  // by hand: held a year or more, and the benchmark ten hundredths or more ahead as printed
  const read = (rows: readonly BookRow[]): BookRow[] => equity(rows).filter((b) => b.days >= 365), late = (rows: readonly BookRow[]): BookRow[] => active(rows).filter((b) => b.days >= 365 && Number((b.bmxirr - b.xirr).toFixed(2)) >= 0.1);
  const mv = (rows: readonly BookRow[]): number => rows.reduce((t, b) => t + b.mv, 0), share = (rows: readonly BookRow[], of: readonly BookRow[]): string => ((mv(of) / mv(equity(rows))) * 100).toFixed(2);
  const fees = (d: ReturnType<typeof snapshotDesign>) => d.rows.find((r) => r.kind === 'SNAP-FEES'), large = (d: ReturnType<typeof snapshotDesign>) => d.rows.find((r) => r.kind === 'SNAP-LARGE');
  const TRAIL = 'trail their benchmarks since purchase (XIRR).';

  test('half of the active funds or more are behind: the row, its count and its share from the book; the index fund is not counted', () => {
    const rows = book(), d = design(rows), r = fees(d)!;
    assert.deepEqual([equity(rows).length, active(rows).length, late(rows).length], [14, 13, 7]);
    assert.ok(equity(rows).some((b) => /index/i.test(b.cat) && Number((b.bmxirr - b.xirr).toFixed(2)) >= 0.1), 'the index fund is behind its index as well');
    assert.deepEqual([r.figure, r.caption, r.headline], ['7 of 13', 'active funds behind', 'Active funds behind their benchmark since purchase']);
    // the review's delta, 3: where the large caps are named, the first sentence counts the funds behind among the active funds and leaves
    // out the active funds of all the equity funds: with both, the sentence on the large caps did not always fit the slide
    assert.deepEqual(r.sentences, [`Seven of the 13 active funds, ${share(rows, late(rows))}% of the equity fund money, ${TRAIL}`, 'Both Large Cap funds are among them.']);
    assert.equal(refusal(r.sentences.join(' '), r.facts), null);
    // it stands where the row on the portfolio's own return stands, and no second row says who trails on the cash flows
    assert.ok(d.rows.indexOf(r) <= 1 && d.rows.every((x) => x.kind !== 'OBS-FEES' && x.kind !== 'OBS-RETURN'));
    assert.equal(large(d), undefined);
    assert.deepEqual([r.tag.inPlan, r.tag.text], [false, 'Test these funds against an index fund']);
    // our view, where no finding opens the Observations: this row is the first point of the page
    const alone = snapshotDesign({ ...src({ run: runOf(rows) }), lead: null });
    assert.equal(alone.rows[0]!.kind, 'SNAP-FEES');
    assert.deepEqual([alone.view.verdict, alone.view.reason], ['The portfolio is in gain, but half or more of its active funds trail their benchmarks since purchase.', 'A fee for active management has to be earned back every year.']);
  });
  /** Our view where this row is the first point: it says which half the rule found, and of which funds. */
  const viewOf = (rows: readonly BookRow[]): string => snapshotDesign({ ...src({ run: runOf(rows) }), lead: null }).view.verdict;

  /** The large caps' own row, where it is printed, says the cash flows; it may be missing only from a slide of six rows. */
  const ownLarge = (d: ReturnType<typeof snapshotDesign>): void => {
    const big = large(d);
    if (big) assert.deepEqual([big.figure, big.caption, big.sentences[0]], ['2 of 2', 'large cap funds behind', "Both active Large Cap funds trail their benchmarks on the client's own cash flows (XIRR)."]);
    else assert.equal(d.rows.length, 6);
  };

  test('with a return of the whole portfolio the row is not printed, and the large caps keep their own', () => {
    for (const [fund, bench] of [[14.81, 14.33], [14.81, 13.43], [12.2, 14.33]] as const) {
      const d = design(book(), { fund, bench });
      assert.equal(fees(d), undefined, `${fund} against ${bench}`);
      ownLarge(d);
    }
  });

  test('fewer than half, by number and by value: no row; by value alone: the row', () => {
    // four of thirteen are behind, and they hold well under half of the value
    const few = book({ 'Edelweiss Mid Cap': 'ahead', 'SBI Midcap': 'ahead', 'Axis Flexi Cap': 'ahead' }), a = design(few);
    assert.equal(late(few).length, 4);
    assert.ok(mv(late(few)) * 2 < mv(active(few)));
    assert.equal(fees(a), undefined);
    ownLarge(a);
    // the four Mid Cap funds alone: under half by number, over half by value
    const mid = book({ 'Canara Rob Mid Cap': 'behind', 'Tata Mid Cap': 'behind', 'Mahindra Manulife': 'ahead', 'Edelweiss Large': 'ahead', 'Axis Large Cap': 'ahead', 'SBI Large Cap': 'ahead', 'Axis Flexi Cap': 'ahead' }), b = design(mid), r = fees(b)!;
    assert.deepEqual(late(mid).map((x) => x.cat), ['Mid Cap Fund', 'Mid Cap Fund', 'Mid Cap Fund', 'Mid Cap Fund']);
    assert.ok(late(mid).length * 2 < active(mid).length && mv(late(mid)) * 2 >= mv(active(mid)));
    assert.equal(r.figure, '4 of 13');
    assert.deepEqual(r.sentences, [`13 of the 14 equity funds are active, yet four of them, ${share(mid, late(mid))}% of the equity fund money, ${TRAIL}`, 'An index fund follows its benchmark at a lower cost.']);
    assert.equal(large(b), undefined);
    assert.equal(viewOf(mid), 'The portfolio is in gain, but the active funds behind their benchmarks since purchase hold half or more of the money in its active funds.');
    // one of the four less: under half both ways
    const three = book({ 'Canara Rob Mid Cap': 'behind', 'Mahindra Manulife': 'ahead', 'Edelweiss Large': 'ahead', 'Axis Large Cap': 'ahead', 'SBI Large Cap': 'ahead', 'Axis Flexi Cap': 'ahead' });
    assert.ok(late(three).length === 3 && mv(late(three)) * 2 < mv(active(three)));
    assert.equal(fees(design(three)), undefined);
  });

  test('the funds that can be compared hold 90% of the equity fund money, or there is no row; a fund left out is said', () => {
    // the largest fund bought within the year: six of the twelve others are behind, and the row would rest on too little
    const young = book({ 'Edelweiss Mid Cap': { days: 200 } });
    assert.ok(late(young).length * 2 >= active(young).filter((b) => b.days >= 365).length && (mv(read(young)) / mv(equity(young))) * 100 < 90);
    assert.equal(fees(design(young)), undefined);
    // a small fund bought within the year: the count is of the twelve that can be compared
    const one = book({ 'Union Large': { days: 200 } }), r = fees(design(one))!;
    assert.ok((mv(read(one)) / mv(equity(one))) * 100 >= 90 && late(one).length === 7);
    assert.equal(r.figure, '7 of 12');
    // the review's delta, 3: the large caps are named here too, in the shorter sentence that leaves them room on a full slide
    assert.deepEqual(r.sentences, [`Seven of the 12 active funds that can be compared, ${share(one, late(one))}% of the equity fund money, ${TRAIL}`, 'Both Large Cap funds are among them.']);
    assert.equal(viewOf(one), 'The portfolio is in gain, but half or more of its active funds that can be compared trail their benchmarks since purchase.');
  });

  test('one or two funds behind: the words are of one fund or of both, never "many"; one large fund alone is the row on a large holding', () => {
    // four active funds and the index fund; one of them holds nine tenths of the equity fund money and is behind
    const four = crowdedBook().book.filter((b) => b.asset !== 'Equity' || /^(Edelweiss Mid Cap|Axis Large Cap|SBI Large Cap|Axis Flexi Cap|Axis Nifty 50)/.test(b.name));
    const big = (young: RegExp, ahead: RegExp = /^never/): BookRow[] => four.map((b) => (b.asset !== 'Equity' ? b : /^Edelweiss Mid Cap/.test(b.name) ? { ...b, mv: 90_000_000 }
      : { ...b, mv: 2_000_000, ...(young.test(b.name) ? { days: 200 } : {}), ...(ahead.test(b.name) ? { bmxirr: b.xirr - 0.4 } : {}) }));
    /** The row alone: the words of a count that the slide leaves to the row on a large holding that trails. */
    const alone = (rows: readonly BookRow[]) => { const { facts } = runOf(rows); return feesByFundsRow({ facts, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, concerns: [], deck: { plans: [], told: new Set() }, adviser: null }, mostlyActive(facts)!, new Set()); };
    const OTHERS = /^(Axis Large Cap|SBI Large Cap|Axis Flexi Cap)/;
    // the three others bought within the year: one fund can be compared
    const lone = big(OTHERS), a = alone(lone)!;
    assert.deepEqual([equity(lone).length, active(lone).length, late(lone).length, active(lone).filter((b) => b.days >= 365).length], [5, 4, 1, 1]);
    assert.deepEqual([a.figure, a.step, a.issue], ['1 of 1', 'Test this fund against an index fund', 'the one active fund that can be compared is behind its benchmark since purchase']);
    assert.equal(a.sentences[0], `Four of the five equity funds are active, yet the one that can be compared, ${share(lone, late(lone))}% of the equity fund money, is behind its benchmark since purchase (XIRR).`);
    // on the slide the row on a large holding that trails says it of that fund, and this row gives way to it. D484: only where that row
    // is among the six; here the breaches of limits have their seats first, it has none, and this row says it
    const d = design(lone);
    assert.equal(fees(d) === undefined, d.rows.some((r) => r.kind === 'CIO-C3'), d.rows.map((r) => r.kind).join(' '));
    assert.ok(fees(d) !== undefined, d.rows.map((r) => r.kind).join(' '));
    // the three others ahead of their benchmarks: under half by number, over half by value, and of one fund
    const most = big(/^never/, OTHERS), b = alone(most)!;
    assert.deepEqual([late(most).length, active(most).length], [1, 4]);
    assert.deepEqual([b.figure, b.issue], ['1 of 4', 'an active fund behind its benchmark since purchase holds half or more of the money in its active funds']);
    assert.equal(b.sentences[0], `Four of the five equity funds are active, yet one of them, ${share(most, late(most))}% of the equity fund money, is behind its benchmark since purchase (XIRR).`);
    // on the slide: this row, or the row on the large holding where that one is among the six, as above
    const dm = design(most);
    assert.equal(fees(dm) === undefined, dm.rows.some((r) => r.kind === 'CIO-C3'), dm.rows.map((r) => r.kind).join(' '));
    // two can be compared and both are behind: the row is printed, for the row on the large holding speaks of one of the two only
    const pair = big(/^(SBI Large Cap|Axis Flexi Cap)/), r = fees(design(pair))!;
    assert.deepEqual([late(pair).length, active(pair).filter((x) => x.days >= 365).length], [2, 2]);
    assert.equal(r.figure, '2 of 2');
    assert.equal(r.sentences[0], `Four of the five equity funds are active, yet both that can be compared, ${share(pair, late(pair))}% of the equity fund money, ${TRAIL}`);
    assert.equal(viewOf(pair), 'The portfolio is in gain, but half or more of its active funds that can be compared trail their benchmarks since purchase.');
  });

  test('too few equity funds for the rule of the active share: no row', () => {
    const three = crowdedBook().book.filter((b) => b.asset !== 'Equity' || /^(Axis Large Cap|SBI Large Cap|Axis Flexi Cap)/.test(b.name)), d = design(three);
    assert.equal(equity(three).length, 3);
    assert.equal(late(three).length, 3);
    assert.equal(fees(d), undefined);
    ownLarge(d);
  });
});

test('CR-0064 (D475): a plan that leaves nothing invested: every tag says so, and no step is advised on money that does not stay invested', () => {
  const { facts, run } = CASES[0]!, exit = { less: true, more: false, out: true };
  const shift = (equityAfter: number) => ({ classes: new Map([['equity', { from: 80, to: equityAfter, cr: -8 }], ['debt', { from: 20, to: 0, cr: -2 }]]), takenOut: true, leansTo: () => false });
  const at = (equityAfter: number): ReturnType<typeof snapshotDesign> => {
    const plan = { name: "The adviser's plan", moves: new Map(facts.holdings.map((h) => [h.id as string, exit])), newHouses: new Map(), shift: shift(equityAfter) }, side = { equity: null, debt: null, amc: null, overlap: null, funds: null };
    return snapshotDesign({ ...src({ run: { facts, run } }), plans: [plan], adviser: { plan, after: side, totals: { portfolio: 1e11, portfolioAfter: 0, released: 1e11, freshMoney: 0 } as never, kept: null, company: () => null, equity: null, share: () => null } });
  };
  const d = at(0);
  assert.ok(d.rows.length > 0);
  for (const r of d.rows) assert.deepEqual(r.tag, { inPlan: true, acts: true, text: 'Exits every holding', next: null }, r.kind);
  assert.match(d.view.reason, /^The plan exits every holding, \S100\.00 Cr: nothing stays invested\.$/);
  assert.equal(d.strip.next, 'Carry out the plan in steps, with tax and exit load in view. Nothing stays invested; the money is held as cash.');
  // a part of the money stays invested: the tags and the steps are of each row again
  const some = at(100);
  assert.ok(some.rows.every((r) => r.tag.text !== 'Exits every holding'), some.rows.map((r) => r.tag.text).join(' | '));
  assert.doesNotMatch(some.strip.next, /Nothing stays invested/);
  assert.doesNotMatch(some.view.reason, /nothing stays invested/);
  // the Observations: the paragraph on the plan says the same, and names no finding as open or as a next stage
  const scene = (equityAfter: number) => ({ facts, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: { ...NO_EXTRAS, outcome: { shift: shift(equityAfter), movedCr: 100, movedPct: 100 } }, concerns: [], deck: { plans: [], told: new Set() } }) as never;
  const p = combined('OBS-PLAN', scene(0), () => undefined as never);
  assert.match(String(p!.text), /^The adviser's plan exits every holding\. It moves \S100\.00 Cr, 100\.00% of the portfolio\. Nothing stays invested; the money is held as cash\.$/);
});

test('a line of cash is no sector: no row on it, and the Observations do not weigh a sector against it', () => {
  const { facts } = CASES[0]!;
  const b3 = (sector: string, next: Array<{ sector: string; pctOfEquity: number }>, severity = 'attention') => ({ id: 'CIO-B3@1', testId: 'CIO-B3', severity, subjects: [], figures: { sector, pctOfEquity: 40, limitPct: 45, debtCr: 0, next } }) as never;
  const scene = () => ({ facts: { ...facts, equityPositions: { kind: 'value', v: { unique: 120 } } }, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, concerns: [], deck: { plans: [], told: new Set() }, adviser: null }) as never;
  assert.equal(ROWS['CIO-B3']!(b3('Sample Sector', []), scene())?.headline, 'One sector above its limit');
  assert.equal(ROWS['CIO-B3']!(b3('Cash & Equivalents', []), scene()), null);
  const b1 = { id: 'CIO-B1@1', testId: 'CIO-B1', severity: 'positive', subjects: [], figures: { largest: { label: 'Sample Company Ltd', pctOfEquity: 6 } } };
  const tilt = (f: unknown) => combined('OBS-TILT', scene(), ((id: string) => (id === 'CIO-B1' ? b1 : id === 'CIO-B3' ? f : undefined)) as never);
  // the next sector is the next line that is a sector
  assert.match(String(tilt(b3('Sample Sector', [{ sector: 'Cash', pctOfEquity: 30 }, { sector: 'Energy', pctOfEquity: 12 }], 'positive'))!.text), /more than twice the weight of Energy, the next sector, at 12\.00%/);
  assert.equal(tilt(b3('Cash & Equivalents', [{ sector: 'Energy', pctOfEquity: 12 }], 'positive')), null);
});

test('the paragraph on the plan says "exits" where the plan exits every holding of a finding, and "reduces" where it only reduces it', () => {
  const { facts } = CASES[0]!, fund = facts.funds.find((f) => f.holdingIds.length > 0)!;
  const c3 = { id: 'CIO-C3@1', testId: 'CIO-C3', severity: 'attention', subjects: [fund.key], figures: {} };
  const at = (move: { less: boolean; more: boolean; out: boolean }): string => {
    const outcome = { movedCr: 1, movedPct: 10, funds: null, above: null, equityPct: { now: 60, after: 60 }, debtPct: { now: 40, after: 40 }, debtCr: { now: 4, after: 4 }, equityCr: { now: 6, after: 6 }, equityKnown: true, hybrid: false, shift: { classes: new Map(), leansTo: () => false }, looked: null, share: () => null, moves: new Map(fund.holdingIds.map((id) => [id as string, move])) };
    const scene = { facts, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: { ...NO_EXTRAS, outcome }, concerns: [c3], deck: { plans: [], told: new Set() } } as never;
    return String(combined('OBS-PLAN', scene, () => undefined as never)!.text);
  };
  assert.match(at({ less: true, more: false, out: true }), /\bexits the large position behind its benchmark\./);
  assert.doesNotMatch(at({ less: true, more: false, out: true }), /reduces the large position/);
  assert.match(at({ less: true, more: false, out: false }), /\breduces the large position behind its benchmark\./);
});

test('the paragraph on the plan says that it adds to the debt only where the debt grows and is above nil as printed', () => {
  /** The paragraph for a plan that leaves `debt` and `equity`, Crore, of a portfolio worth `whole` after it. Now the portfolio is worth 10,
   * `held` of it in debt and the rest in equity: a fall of a tenth in the equity is more than the debt held. */
  const at = (debt: number, equity: number, whole: number, o: { hybrid?: boolean; held?: number } = {}): string => {
    const held = o.held ?? 0.5, v = (n: number) => ({ kind: 'value', v: n });
    const facts = { totalValueCr: v(10), funds: [], holdings: [{ id: 'e1', assetClass: 'Equity', valueCr: v(10 - held) }, ...(held > 0 ? [{ id: 'd1', assetClass: 'Debt', valueCr: v(held) }] : [])] };
    const outcome = { movedCr: 1, movedPct: 10, funds: null, above: null, equityPct: { now: (10 - held) * 10, after: (equity / whole) * 100 }, debtPct: { now: held * 10, after: (debt / whole) * 100 }, debtCr: { now: held, after: debt }, equityCr: { now: 10 - held, after: equity }, equityKnown: true, hybrid: o.hybrid === true, shift: { classes: new Map(), leansTo: () => false }, looked: null, share: () => null, moves: new Map() };
    const scene = { facts, said: new Said('crore'), regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: { ...NO_EXTRAS, outcome }, concerns: [], deck: { plans: [], told: new Set() } } as never;
    return String(combined('OBS-PLAN', scene, () => undefined as never)!.text);
  };
  const ADDS = /\bIt adds to the debt that protects the portfolio\./, OPEN = /\bIt leaves open the limited downside protection\./, COUNTED = /\bIts effect on one further finding is not measured here\./;
  const counted = (t: string): boolean => !ADDS.test(t) && !OPEN.test(t) && COUNTED.test(t);
  // the debt grows to a tenth of the equity or more: the plan adds to the debt that protects the portfolio
  assert.ok(ADDS.test(at(2, 8, 10)) && !COUNTED.test(at(2, 8, 10)), at(2, 8, 10));
  // it grows, and is still under a tenth of the equity: the point stays open
  assert.ok(OPEN.test(at(0.6, 9.4, 10)) && !ADDS.test(at(0.6, 9.4, 10)), at(0.6, 9.4, 10));
  // one hybrid fund is all that stays: no equity and no debt by asset class. Nil is a tenth of nil, and nothing was added to the debt
  const none = at(0, 0, 10, { hybrid: true });
  assert.match(none, /After it, by asset class, equity is 0\.00% and debt 0\.00% of the portfolio\./);
  assert.ok(counted(none), none);
  // the equity is cut and its money taken out: the debt is a tenth of the equity that stays, and the plan added nothing to it
  assert.ok(counted(at(0.5, 4, 4.5)), at(0.5, 4, 4.5));
  // no debt is held now; a trace of it after the plan, beside a trace of equity and a hybrid fund, prints as 0.00%: it protects nothing
  const trace = at(0.0004, 0.003, 10, { hybrid: true, held: 0 });
  assert.match(trace, /debt 0\.00% of the portfolio\./);
  assert.ok(counted(trace), trace);
});

describe('W-340: beside a plan the mix inside its ranges is today\'s', () => {
  test('the card says so, and says nothing new without a plan', () => {
    const cardOf = (run: (typeof CASES)[number], plans: never[]) => snapshotDesign({ ...src({ run }), plans }).cards.find((c) => c.id === 'mix')?.text;
    const run = CASES.find((c) => /Every class is inside the range/.test(cardOf(c, []) ?? ''))!;
    assert.ok(run, 'a book of the cases has its mix inside the ranges');
    const plan = { name: 'A plan', moves: new Map(), newHouses: new Map() } as never;
    assert.match(cardOf(run, [plan])!, /Today, every class is inside the range of the /);
    assert.doesNotMatch(cardOf(run, [])!, /Today/);
  });
});
