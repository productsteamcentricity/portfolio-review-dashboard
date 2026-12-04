// covers: U-24 E-34 E-35 E-134 I-33 D-029
// W-42: the owner's rulings of 4 Dec 2026 on the equity look-through screen, and the follow-ups of the reviews of W-39 (V-35 code,
// V-36 financial). No figure changes: every figure below is the engine's, as before.
//   Item 1, "Yes, all arbitrage funds": the floor at 0 covers every scheme the arbitrage flag calls arbitrage (by category or by
//     name), and the amount comes off that scheme's own debt and cash. Stated as done, no default mark.
//   Item 2, "Never rank it": the source's "Others" and "Miscellaneous" sector lines stay in the table and the total, are never
//     ranked, and the screen says so as the owner's ruling. Still defaults, marked apart: the line of shares whose sector the
//     source does not give, and lines of 0 or below.
//   Items 3 to 8: the top three names its sectors; fewer than three says so; the company sentence names the figure it is about;
//     a scope whose company lists name no company says why; the screen reads the engine's lines left out of the ranking (one
//     rule); every such line is named, also one folded into "Other sectors".
//   Item 9: the section's view-model cache keys on the holding names.
//
// Known answers by hand (Crore). Book B: Romeo 1.5 {Bank 100}; Sierra 1.0 {Miscellaneous 50, Pharma 35, Metals -5, "Sector not
// given by the source" 20}. Exposure 2.5: Bank 1.5 (60.00%), Miscellaneous 0.5 (20.00%), Pharma 0.35 (14.00%), not given 0.2
// (8.00%), Metals -0.05 (-2.00%). Ranked: Bank and Pharma only, 1.85 / 2.5 = 74.00%.
// Book M: Papa 1.0 with 14 sector lines S0 7.0, S1 6.8, ... S11 4.8, Miscellaneous 4.6, Others 4.4 (rest 20.2 not classified).
// The table shows S0 to S9; S10, S11, Miscellaneous and Others are folded into "Other sectors" (5.0 + 4.8 + 4.6 + 4.4 = 18.80%).
// Top three S0 + S1 + S2 = 20.40%.
// Rho (arbitrage, 1.0): 70 held, legs -70.5, debt 100.5: net -0.005 floored to 0, the 0.005 off its debt (1.005 - 0.005 = 1.00).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { debtScope, hybrid, W23_FAMILY, DELTA } from '../../helpers/lookthrough-debt-book.ts';
import type { EquityLookthrough as EquityLt, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { computeEquity, NO_COMPANY_LISTED } from '../../../app/src/engine/lookthrough/equity.ts';
import { itemsOf, type Item } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { present } from '../../../app/src/engine/value.ts';
import { allocationVM, debtVM, equityVM, LT_DEBT_RECONCILE, LT_NOTES, LT_NOT_RANKED_RULED, LT_NOT_RANKED_RULED_MORE } from '../../../app/src/views/lookthrough.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };

const CR = 1e7;
let n = 0;
const O = { unit: 'crore' as const };
const ltRow = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: Math.round(cr * CR), folio: `R${++n}`, ...over });

function equityOf(book: BookRow[], edit: (x: Item) => Item): EquityLt {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))).map(edit);
  return computeEquity(items, present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' }));
}
const familyOf = (book: BookRow[]): ScopeLookthrough =>
  lookthroughForReview(reviewOf(book), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;
const scopeWith = (book: BookRow[], edit: (x: Item) => Item): ScopeLookthrough => ({ ...familyOf(book), equity: equityOf(book, edit) });
const sectorsBy = (mix: Record<string, Array<{ label: string; pct: number }>>) => (x: Item): Item => {
  const k = Object.keys(mix).find((m) => x.h.instrumentName.startsWith(m));
  return k ? { ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: mix[k]! } } } : x;
};
const screen = (scope: ScopeLookthrough) => {
  const vm = equityVM(scope, O);
  return { vm, r: render({ type: EquityLookthrough, props: { vm, allocation: allocationVM(scope, O), scopeLabel: 'Family' } }) };
};
const v = (x: { kind: string; v?: number }): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return x.v!; };

const BOOK_B = (): BookRow[] => [ltRow('Romeo Value Fund-Reg(G)', 1.5), ltRow('Sierra Nameless Fund-Reg(G)', 1)];
const MIX_B = {
  Romeo: [{ label: 'Bank', pct: 100 }],
  Sierra: [{ label: 'Miscellaneous', pct: 50 }, { label: 'Pharma', pct: 35 }, { label: 'Metals', pct: -5 }, { label: 'Sector not given by the source', pct: 20 }],
};
const MANY = Array.from({ length: 14 }, (_, i) => ({ label: i === 12 ? 'Miscellaneous' : i === 13 ? 'Others' : `S${i}`, pct: Math.round((7 - i * 0.2) * 10) / 10 }));

describe('W-42 item 1: the floor covers every arbitrage scheme and comes off its own debt and cash (the owner\'s ruling of 4 Dec 2026)', () => {
  test('by category and name (Rho), and by name alone: net -0.005 floored to 0.00, debt 1.005 less 0.005 = 1.00; a scheme that is not arbitrage is not floored', () => {
    for (const cat of ['Arbitrage Fund', 'Equity Savings']) {
      const { scope } = debtScope([hybrid('Rho Arbitrage Fund-Reg(G)', cat)]);
      const a = scope.allocation;
      assert.ok(Math.abs(v(a.arbitrageFloor.cr) - 0.005) < 1e-12, cat);
      assert.ok(Math.abs(v(a.netEquity.cr)) < 1e-12, cat);
      assert.ok(Math.abs(v(a.debt.cr) - 1.0) < 1e-12, cat);
      assert.equal(a.arbitrageFloor.holdingIds.length, 1);
    }
  });
  test('the note is a plain statement of what is done; no floor wording on any screen carries a default mark, while the flag\'s default stays', () => {
    assert.equal(LT_NOTES.floor, 'Net equity of every arbitrage scheme, identified by its category or by its name, is taken as 0 when it is negative, and the amount this adds is taken off that scheme\'s own debt and cash.');
    const { scope, opts } = debtScope(W23_FAMILY);
    const notes = [...equityVM(scope, opts).notes, ...allocationVM(scope, opts).notes, ...debtVM(scope, opts).notes];
    const floor = notes.find((x) => x.id === 'lt-arbitrage-floor')!;
    assert.equal(floor.text, LT_NOTES.floor);
    assert.equal(floor.text, LT_NOTES.floor); assert.doesNotMatch(floor.text, /default|confirmed/);
    /* Psi is hedged by the flag (no legs listed): that part is still a default, marked */
    assert.match(notes.find((x) => x.id === 'lt-debt-flag')!.text, /is a default, not yet confirmed by the owner\.$/);
    assert.match(notes.find((x) => x.id === 'lt-default-q50')!.text, /a default, not yet confirmed by the owner\.$/);
    /* the debt line rests on a default only through the flag */
    const rho = debtScope([hybrid('Rho Arbitrage Fund-Reg(G)', 'Arbitrage Fund'), DELTA]);
    assert.ok(!allocationVM(rho.scope, rho.opts).rows.find((r) => r.key === 'lt.allocation.debt')!.flags.includes('default'), 'W-52: which schemes count as arbitrage is ruled: the debt line carries no mark for the floor alone');
    for (const x of [rho.scope.allocation.arbitrageFloor.cr, rho.scope.allocation.debt.cr]) assert.doesNotMatch(x.kind === 'value' ? x.prov.method : '', /default/);
  });
});

describe('W-42 items 2, 3, 4: the top three names its sectors; the catch-all lines are the owner\'s ruling, the rest still defaults', () => {
  test('book B: "The two sectors together (Bank and Pharma; only two ...)": 74.00%, the engine\'s figure; each kind named with its standing', () => {
    const scope = scopeWith(BOOK_B(), sectorsBy(MIX_B));
    const { vm, r } = screen(scope);
    assert.equal(v(vm.topThreeSectors.value), v(scope.equity.sectorTop3.pct));
    assert.ok(Math.abs(v(scope.equity.sectorTop3.pct) - 74) < 1e-9);
    assert.equal(r.byId.get('lt-equity-top3'), 'The two sectors together (Bank and Pharma; only two sector lines of the scope are ranked): 74.00%');
    assert.equal(vm.sectorsNotRanked, 'Not counted among the largest sectors (the top sectors together above), though in the table and in the total: '
      + 'Miscellaneous 20.00% (a catch-all line of the source); Sector not given by the source 8.00% (shares whose sector the source does not give); '
      + 'Metals -2.00% (a line of 0 or below). ' + LT_NOT_RANKED_RULED + ' ' + LT_NOT_RANKED_RULED_MORE['not-given'] + ' ' + LT_NOT_RANKED_RULED_MORE['not-positive']);
    assert.doesNotMatch(vm.sectorsNotRanked!, /default|confirmed/);
    assert.equal(r.byId.get('lt-equity-sectors-not-ranked'), vm.sectorsNotRanked);
    /* every line stays a row of the table */
    for (const [label, pct] of [['Miscellaneous', '20.00%'], ['Sector not given by the source', '8.00%'], ['Metals', '-2.00%']]) {
      assert.ok(vm.sectors.rows.some((x) => x.label === label && x.pct.display.text === pct), label);
    }
  });
  test('only the ruled catch-all lines: the sentence carries the ruling and no default mark', () => {
    const scope = scopeWith(BOOK_B(), sectorsBy({ Romeo: [{ label: 'Bank', pct: 60 }, { label: 'IT', pct: 40 }], Sierra: [{ label: 'Others', pct: 30 }, { label: 'Energy', pct: 70 }] }));
    const { vm } = screen(scope);
    assert.equal(vm.topThreeLabel, 'Top three sectors together (Bank, Energy and IT)');
    assert.equal(vm.sectorsNotRanked, `Not counted among the largest sectors (the top sectors together above), though in the table and in the total: Others 12.00% (a catch-all line of the source). ${LT_NOT_RANKED_RULED}`);
    assert.doesNotMatch(vm.sectorsNotRanked!, /default/);
  });
  test('the engine says the same: the ruled line by the ruling, the not-given line and the short line by the ruling too', () => {
    const e = equityOf(BOOK_B(), sectorsBy(MIX_B));
    assert.deepEqual(e.sectorTop3.notRanked, [{ key: 'Miscellaneous', why: 'catch-all' }, { key: 'Sector not given by the source', why: 'not-given' }, { key: 'Metals', why: 'not-positive' }]);
    const m = e.sectorTop3.pct.kind === 'value' ? e.sectorTop3.pct.prov.method : '';
    assert.match(m, /the source's catch-all sector lines \("Others", "Miscellaneous"\) in the base and never ranked \(the owner's ruling of 4 Dec 2026, "Never rank it"\)/);
    assert.match(m, /the line for shares whose sector the source does not give, and lines of 0 or below, in the base and never ranked \(the owner's ruling of 4 Dec 2026, "Yes, never rank those either"\)/);
    assert.match(m, /not ranked as a sector: Miscellaneous \(20\.00%\); not ranked, sector not given: Sector not given by the source \(8\.00%\); not ranked, short or zero: Metals \(-2\.00%\)$/);
  });
  test('one ranked sector beside a line left out says "only one"; with none left out, "the scope has one"', () => {
    const one = screen(scopeWith(BOOK_B(), sectorsBy({ Romeo: [{ label: 'Bank', pct: 100 }], Sierra: [{ label: 'Others', pct: 100 }] }))).vm;
    assert.equal(one.topThreeLabel, 'The one sector (Bank; only one sector line of the scope is ranked)');
    const plain = screen(scopeWith(BOOK_B(), sectorsBy({ Romeo: [{ label: 'Bank', pct: 100 }], Sierra: [{ label: 'Bank', pct: 100 }] }))).vm;
    assert.equal(plain.topThreeLabel, 'The one sector (Bank; the scope has one)');
  });
});

describe('W-42 items 5, 6: the company sentence names its figure; company lists that name no company say why', () => {
  test('the sentence names the top 10 companies figure the observations use, and that this screen shows no top 10 companies figure', () => {
    const scope = scopeWith(BOOK_B(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }] } } }));
    const { vm } = screen(scope);
    assert.match(vm.companiesNotRanked!, /^Left out of the top 10 companies figure the observations use \(this screen lists the company lines in its table and shows no top 10 companies figure\), though in the table and in the total: Others 30\.00% \(a line that names no company\)\./);
    assert.doesNotMatch(vm.companiesNotRanked!, /largest companies/);
    assert.match(vm.companiesNotRanked!, /is a default, not yet confirmed by the owner\.$/);
  });
  test('Sierra alone (its list holds only TREPS and the source\'s "Others"): no company is listed, and the reason says why, on screen', () => {
    const scope = familyOf([ltRow('Sierra Nameless Fund-Reg(G)', 1)]);
    const e = scope.equity;
    for (const x of [e.positions.total, e.positions.unique, e.top10.pct]) assert.equal(x.kind === 'missing' ? x.reason : '', NO_COMPANY_LISTED);
    const { r } = screen(scope);
    assert.ok(r.text.includes('Why a dash: No holding of the scope lists a company: each has no company list, or one whose only lines name no company (cash, the source\'s own "Others") or give no weight.'), r.text);
    assert.ok(!r.text.includes('has a company list.'));
  });
});

describe('W-42 items 7, 8: the screen reads the engine\'s lines left out of the ranking, every one of them', () => {
  test('the view applies no ranking rule of its own: the sentence and the label follow the engine\'s notRanked', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/views/lookthrough.ts'), 'utf8');
    assert.doesNotMatch(src, /notRankedWhy|CATCH_ALL_SECTORS|namesNoCompany/);
    const scope = scopeWith(BOOK_B(), sectorsBy(MIX_B));
    const blind: ScopeLookthrough = { ...scope, equity: { ...scope.equity, sectorTop3: { ...scope.equity.sectorTop3, notRanked: [] } } };
    const vm = equityVM(blind, O);
    assert.equal(vm.sectorsNotRanked, null);
    assert.equal(vm.topThreeLabel, 'The two sectors together (Bank and Pharma; the scope has two)');
  });
  test('book M: the catch-all lines folded into "Other sectors" are named, and said to be inside that row', () => {
    const scope = scopeWith([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], sectorsBy({ Papa: MANY }));
    const { vm, r } = screen(scope);
    assert.ok(!vm.sectors.rows.some((x) => x.label === 'Others' || x.label === 'Miscellaneous'), 'folded, not rows of their own');
    assert.ok(vm.sectors.rows.some((x) => x.label === 'Other sectors' && x.pct.display.text === '18.80%'));
    assert.equal(r.byId.get('lt-equity-top3'), 'Top three sectors together (S0, S1 and S2): 20.40%');
    assert.equal(vm.sectorsNotRanked, 'Not counted among the largest sectors (the top sectors together above), though in the total and in the table, as a row of its own or inside the row Other sectors: '
      + `Miscellaneous 4.60%, inside the row Other sectors; Others 4.40%, inside the row Other sectors (catch-all lines of the source). ${LT_NOT_RANKED_RULED}`);
  });
});

describe('W-42 item 9: the section\'s view-model cache keys on the holding names', async () => {
  const S4 = await loadTsx(path.join(REPO, 'app/src/ui/sections/s4-analytics.tsx')) as {
    viewModelsOf: (scope: ScopeLookthrough, opts: object, labelsKey: string) => { vm: ReturnType<typeof equityVM> };
    holdingNamesOf: (hs: readonly { id: string; instrumentName: string }[]) => { label: (id: string) => string; key: string };
  };
  test('the same scope, unit and date with other names gives view-models with the new names; the same names reuse them', () => {
    const scope = familyOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)]);
    const id = scope.equity.contributors[0]!.holdingId;
    const first = S4.holdingNamesOf([{ id, instrumentName: 'First Sample Fund' }]);
    const second = S4.holdingNamesOf([{ id, instrumentName: 'Second Sample Fund' }]);
    const a = S4.viewModelsOf(scope, { unit: 'crore', holdingLabel: first.label }, first.key);
    assert.equal(a.vm.contributors[0]!.label, 'First Sample Fund');
    assert.equal(S4.viewModelsOf(scope, { unit: 'crore', holdingLabel: first.label }, first.key), a, 'same names: the cache is used');
    const b = S4.viewModelsOf(scope, { unit: 'crore', holdingLabel: second.label }, second.key);
    assert.equal(b.vm.contributors[0]!.label, 'Second Sample Fund', 'other names: built again, never the old names');
  });
  test('the names of one list of holdings are computed once', () => {
    const hs = [{ id: 'h1', instrumentName: 'Sample Fund' }];
    assert.equal(S4.holdingNamesOf(hs), S4.holdingNamesOf(hs));
    assert.notEqual(S4.holdingNamesOf(hs).key, S4.holdingNamesOf([{ id: 'h1', instrumentName: 'Other Sample Fund' }]).key);
  });
});

describe('W-42b (reviews V-42, V-41): B1, F2, F1 and markup', () => {
  test('W-52 (ruling 7, "Category or name"): every place that shows the floor amount or its note states the rule plainly, with no default clause and no mark', () => {
    for (const cat of ['Arbitrage Fund', 'Equity Savings']) {
      const { scope, opts } = debtScope([hybrid('Rho Arbitrage Fund-Reg(G)', cat), DELTA]);
      const eq = equityVM(scope, opts), al = allocationVM(scope, opts), dv = debtVM(scope, opts);
      const places: Array<[string, string[], Array<{ id: string; text: string }>]> = [
        ['equity net row', eq.effective.find((x) => x.label === 'Effective equity, net')!.pct.notes, eq.notes],
        ['allocation net row', al.rows.find((x) => x.label === 'Equity, net')!.pct.notes, al.notes],
        ['allocation debt row', al.rows.find((x) => x.label === 'Debt and cash')!.pct.notes, al.notes],
        ['debt screen floor line', dv.vsAllocation.lines.find((l) => l.key.endsWith('.floor'))!.cr.notes, dv.notes],
      ];
      for (const [where, ids, notes] of places) {
        assert.ok(ids.includes('lt-arbitrage-floor'), `${where}: carries the floor note (${cat})`);
        const text = notes.find((x) => x.id === 'lt-arbitrage-floor')!.text;
        assert.equal(text, 'Net equity of every arbitrage scheme, identified by its category or by its name, is taken as 0 when it is negative, and the amount this adds is taken off that scheme\'s own debt and cash.', where);
        assert.doesNotMatch(text, /default|confirmed/, where);
      }
      assert.ok(!al.rows.find((x) => x.key === 'lt.allocation.debt')!.flags.includes('default'), `no mark on the Debt and cash row for the floor alone (${cat})`);
    }
    const { scope, opts } = debtScope([hybrid('Rho Arbitrage Fund-Reg(G)', 'Equity Savings'), DELTA]);
    const r = render({ type: EquityLookthrough, props: { vm: equityVM(scope, opts), allocation: allocationVM(scope, opts), scopeLabel: 'Family' } });
    assert.ok(r.text.includes('identified by its category or by its name') && !r.text.includes('Which schemes count as arbitrage'), r.text);
  });
  test('F2: no string says an arbitrage scheme is hedged "by their category"; the flag names both ways a scheme is identified', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/views/lookthrough.ts'), 'utf8');
    assert.doesNotMatch(src, /hedged by their category/);
    const { scope, opts } = debtScope([hybrid('Psi Arbitrage Fund-Reg(G)', 'Equity Savings', 2), DELTA]);
    const al = allocationVM(scope, opts);
    assert.equal(al.notes.find((x) => x.id === 'lt-flag-as-debt')!.text, 'Debt and cash includes 1.40 Crore of equity of 1 arbitrage scheme hedged by the arbitrage flag (by category or by name), no legs listed, shown as debt and cash (the owner\'s ruling of 3 Dec 2026).');
    const dv = debtVM(scope, opts);
    assert.ok(dv.vsAllocation.lines.some((l) => l.label === 'Added: equity of arbitrage schemes hedged by the arbitrage flag (by category or by name), no futures legs listed'));
    assert.match(LT_DEBT_RECONCILE.differ, /hedged by the arbitrage flag \(by category or by name\) added\./);
    assert.match(LT_NOTES.debtVsAllocation, /hedged by the arbitrage flag \(by category or by name\)\.$/);
  });
  test('F1: the company sentence and the table caption are true together', () => {
    const scope = scopeWith(BOOK_B(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [{ key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }] } } }));
    const { vm, r } = screen(scope);
    assert.doesNotMatch(vm.companiesNotRanked!, /no ranking of companies/);
    assert.match(vm.companiesNotRanked!, /^Left out of the top 10 companies figure the observations use \(this screen lists the company lines in its table and shows no top 10 companies figure\), though /);
    assert.ok(r.text.includes('Top 20 company lines'));
  });
  test('markup in a fund, a sector and a company name prints as text in every string this piece added or changed', () => {
    const M = '<img src=x onerror=alert(1)> & Co';
    const mixes = { Romeo: [{ label: M, pct: 60 }, { label: 'IT', pct: 40 }], Sierra: [{ label: `${M} 2`, pct: -2 }, { label: 'Others', pct: 30 }, { label: 'Energy', pct: 72 }] };
    const comps = (x: Item): Item => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [
      { key: 'name:a', label: M, pct: 60, marketCap: null }, { key: 'name:b', label: `${M} 3`, pct: -5, marketCap: null }, { key: 'name:others', label: 'Others', pct: 30, marketCap: null }] } } });
    const scope = scopeWith(BOOK_B(), (x) => comps(sectorsBy(mixes)(x)));
    const vm = equityVM(scope, { unit: 'crore', holdingLabel: () => M });
    const r = render({ type: EquityLookthrough, props: { vm, allocation: allocationVM(scope, { unit: 'crore', holdingLabel: () => M }), scopeLabel: M } });
    assert.ok(vm.topThreeLabel.includes(M), vm.topThreeLabel);
    assert.ok(vm.sectorsNotRanked!.includes(`${M} 2 -`), vm.sectorsNotRanked!);
    assert.ok(vm.companiesNotRanked!.includes(`${M} 3 -`), vm.companiesNotRanked!);
    for (const id of ['lt-equity-top3', 'lt-equity-sectors-not-ranked', 'lt-equity-companies-not-ranked']) assert.ok(r.byId.get(id)!.includes(M), id);
    assert.ok(!r.elements.some((e) => e.startsWith('img')), 'no element made from the markup');
    assert.ok(!r.elements.some((e) => e.startsWith('script')));
  });
});
describe('W-52 (ruling 8, "Yes, never rank those either"): not-given and zero-or-negative lines are ruled; a company line that names no company stays a default', () => {
  test('sectors: the not-given line and a line of 0 or below carry the ruling, no default mark', () => {
    const { vm } = screen(scopeWith(BOOK_B(), sectorsBy({ Romeo: [{ label: 'Bank', pct: 100 }], Sierra: [{ label: 'Pharma', pct: 60 }, { label: 'Metals', pct: -5 }, { label: 'Sector not given by the source', pct: 20 }] })));
    assert.match(vm.sectorsNotRanked!, /Sector not given by the source \d+\.\d\d% \(shares whose sector the source does not give\); Metals -\d+\.\d\d% \(a line of 0 or below\)\. The line for shares whose sector the source does not give is never ranked \(the owner's ruling of 4 Dec 2026\)\. Lines of 0 or below are never ranked \(the owner's ruling of 4 Dec 2026\)\.$/);
    assert.doesNotMatch(vm.sectorsNotRanked!, /default|confirmed|Leaving/);
  });
  test('companies: a line of 0 or below is ruled; the line that names no company keeps its default mark, apart', () => {
    const co = (companies: Array<{ key: string; label: string; pct: number; marketCap: null }>) => screen(scopeWith(BOOK_B(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies } } }))).vm.companiesNotRanked!;
    const both = co([{ key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }, { key: 'name:neg', label: 'Neg Ltd.', pct: -3, marketCap: null }]);
    assert.match(both, /Lines of 0 or below are never ranked \(the owner's ruling of 4 Dec 2026\)\. Leaving lines that name no company out of the ranking is a default, not yet confirmed by the owner\.$/);
    assert.equal((both.match(/default/g) ?? []).length, 1, both);
    assert.doesNotMatch(both, /Leaving lines of 0 or below/);
    const onlyNeg = co([{ key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }, { key: 'name:neg', label: 'Neg Ltd.', pct: -3, marketCap: null }]);
    assert.match(onlyNeg, /Lines of 0 or below are never ranked \(the owner's ruling of 4 Dec 2026\)\.$/);
    assert.doesNotMatch(onlyNeg, /default|confirmed/);
    const onlyName = co([{ key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }]);
    assert.match(onlyName, /Leaving lines that name no company out of the ranking is a default, not yet confirmed by the owner\.$/);
  });
});

describe('W-52b (review V-48 B1): the engine\'s reason for a dash agrees with the screen sentence, which says the owner ruled', () => {
  const ONLY = { Romeo: [{ label: 'Sector not given by the source', pct: 60 }, { label: 'Metals', pct: -5 }], Sierra: [{ label: 'Sector not given by the source', pct: 40 }] };
  test('a scope whose only sector lines are "Sector not given" and a line of 0 or below: the dash\'s note states the ruling, no "default" about them', () => {
    const { vm, r } = screen(scopeWith(BOOK_B(), sectorsBy(ONLY)));
    assert.equal(vm.topThreeSectors.value.kind, 'missing');
    const why = vm.notes.map((x) => x.text).filter((t) => t.startsWith('Why a dash'));
    assert.ok(why.length > 0);
    for (const t of why) {
      assert.match(t, /the line for shares whose sector the source does not give, never ranked by the owner's ruling of 4 Dec 2026: Sector not given by the source/);
      assert.match(t, /lines of 0 or below, never ranked by the owner's ruling of 4 Dec 2026: Metals/);
      assert.doesNotMatch(t, /default|awaiting/);
    }
    assert.match(vm.sectorsNotRanked!, /owner's ruling of 4 Dec 2026/);
    for (const t of [vm.sectorsNotRanked!, ...why]) assert.doesNotMatch(t, /default/);
    assert.equal(r.byId.get('lt-equity-sectors-not-ranked'), vm.sectorsNotRanked);
  });
  test('the engine\'s rule and method strings state the ruling for the sector and the zero lines; the unruled no-name company line keeps its default mark', () => {
    const e = equityOf(BOOK_B(), sectorsBy(MIX_B));
    const m = e.sectorTop3.pct.kind === 'value' ? e.sectorTop3.pct.prov.method : '';
    assert.match(m, /the line for shares whose sector the source does not give, and lines of 0 or below, in the base and never ranked \(the owner's ruling of 4 Dec 2026, "Yes, never rank those either"\)/);
    assert.doesNotMatch(m, /sector the source does not give[^;]*default/);
    const co = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null }, { key: 'name:neg', label: 'Neg Ltd.', pct: -3, marketCap: null }] } } }));
    const cm = co.top10.pct.kind === 'value' ? co.top10.pct.prov.method : '';
    assert.match(cm, /a line that names no company in the base and never ranked \(a default awaiting the owner\); lines of 0 or below in the base and never ranked \(the owner's ruling of 4 Dec 2026, "Yes, never rank those either"\)/);
  });
  test('companies: the reason names the unruled no-name kind as a default and the zero line as ruled', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [], companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:short', label: 'Short Ltd.', pct: -5, marketCap: null }] } } }));
    const reason = e.top10.pct.kind === 'missing' ? e.top10.pct.reason : '';
    assert.match(reason, /lines that name no company, not ranked by a default awaiting the owner: Others \(30\.00%\)/);
    assert.match(reason, /lines of 0 or below, never ranked by the owner's ruling of 4 Dec 2026: Short Ltd\. \(-5\.00%\)$/);
  });
});
