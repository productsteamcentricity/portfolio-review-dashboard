// covers: CR-0076 E-34 E-36 E-39 E-81 E-82 E-134 U-24 D-029
// CR-0076 (D490, D506): what the screens, the two analytics sheets and the insight lines print where an arbitrage fund is held, by hand, on the
// invented book of tests/helpers/arbitrage-world.ts (its head comment has the sums): Theta Arbitrage is 2.0 of 10.0 Crore, 65 of it
// shares and cash and 35 debt. The cash of 1.3 is one line of the market caps and of the sectors, named small under "Debt and cash" and
// between the debt look-through (4.1) and that line (5.4); the rule is said once on the page. A book without such a fund prints none of
// it, and a fund whose record cannot be split is counted as held and named with the reason.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { EquityVM, LtRow } from '../../../app/src/views/lookthrough-vm.ts';
import type { OverviewVM } from '../../../app/src/views/overview-vm.ts';
import type { AfterPlan } from '../../../app/src/views/rebalancing-after.ts';
import { deckAssetInsight, deckEquityInsight } from '../../../app/src/commentary/insight-lines.ts';
import { debtAnalyticsSheet } from '../../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { equityAnalyticsSheet, LT_SHEET_HEADERS as H } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import type { SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import { assetInsight, equityInsight, isArbitrageCashRow } from '../../../app/src/views/insights.ts';
import { allocationVM, debtVM, equityVM, LT_ARBITRAGE, LT_CONTRIBUTORS_SHARE_OF, LT_DEBT_RECONCILE, LT_MIX_SHARE_OF, LT_NOTES } from '../../../app/src/views/lookthrough.ts';
import { OVERLAP_POST_ARBITRAGE, OVERLAP_POST_FEW, OVERLAP_POST_NONE, overlapPostWhy } from '../../../app/src/views/rebalancing-after-screen.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, DELTA, KILO, PAPA, QUEBEC, SIERRA, THETA, ZULU } from '../../helpers/arbitrage-world.ts';
import { REPO } from '../../helpers/sheetjs.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };
const { DebtLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-debt.tsx')) as { DebtLookthrough: (p: unknown) => unknown };

type Run = ReturnType<typeof arbRun>;
/** The three view-models of a book's family, as section 4 builds them. */
const views = (r: Run, deck = false) => {
  const names = new Map(r.review.holdings.map((h) => [h.id as string, h.instrumentName] as const));
  const o = { unit: 'crore' as const, holdingLabel: (id: string) => names.get(id) ?? '?', ...(deck ? { deck: true as const } : {}) };
  return { equity: equityVM(r.family, o), debt: debtVM(r.family, o), allocation: allocationVM(r.family, o), label: o.holdingLabel };
};
const line = (r: LtRow): string => `${r.label} ${r.cr.display.text} ${r.pct.display.text}`;
const noteOf = (vm: { notes: ReadonlyArray<{ id: string; text: string }> }, id: string): string | undefined => vm.notes.find((n) => n.id === id)?.text;
const RULE = 'Arbitrage funds: their hedged shares and cash are shown as cash; the rest is in debt.';

const run = arbRun(BOOK), vm = views(run);
const plain = arbRun(BOOK_WITHOUT), was = views(plain);

describe('the equity analytics', () => {
  test('the cash is the last line of the market caps and of the sectors, inside the total, as its kind says and never folded', () => {
    assert.deepEqual(vm.equity.marketCap.rows.map(line), ['Large Cap 3.40 57.63%', 'Mid Cap 0.90 15.25%', 'Small Cap 0.30 5.08%', 'Cash & Equivalents 1.30 22.03%']);
    assert.deepEqual(vm.equity.sectors.rows.map(line), ['Bank 2.70 45.76%', 'IT 1.30 22.03%', 'Auto 0.60 10.17%', 'Cash & Equivalents 1.30 22.03%']);
    for (const t of [vm.equity.marketCap, vm.equity.sectors]) {
      assert.equal(line(t.total!), 'Total 5.90 100.00%');
      assert.deepEqual(t.rows.map((r) => [r.kind, isArbitrageCashRow(r)]), t.rows.map((_r, i) => (i === t.rows.length - 1 ? ['not-itemised', true] : ['component', false])));
    }
    assert.ok(!vm.equity.companies.rows.some(isArbitrageCashRow));
  });
  test('the top sectors are the sectors: the cash, as large as the second of them, is not among them and in no sentence on the ranking', () => {
    assert.equal(vm.equity.topThreeLabel, 'Top three sectors together (Bank, IT and Auto)');
    assert.equal(vm.equity.topThreeSectors.display.text, '77.97%'); // 4.6 of 5.9
    assert.equal(vm.equity.sectorsNotRanked, null);
    assert.equal(vm.equity.companiesNotRanked, null);
  });
  test('the words say what the shares are of, and that the shares of the fund are not counted', () => {
    assert.deepEqual(vm.equity.arbitrage, { note: RULE, asHeld: null });
    assert.equal(LT_ARBITRAGE.note, RULE);
    assert.deepEqual([vm.equity.mix.shareOf, vm.equity.contributorsShareOf], ['shares of the gross equity looked through and the cash of arbitrage funds', 'Share of the gross equity looked through and the cash of arbitrage funds']);
    assert.equal(vm.equity.mix.text, 'Shares of the gross equity looked through and the cash of arbitrage funds; every holding that belongs to the equity look-through is in it: coverage 100.00% of 7.00 Crore by market value.');
    assert.equal(noteOf(vm.equity, vm.equity.basisNote), 'Market-cap, sector and company shares are of the gross equity, the shares held, and the cash of arbitrage funds; the allocation uses net equity.');
    assert.equal(noteOf(vm.equity, 'lt-default-q50'), 'Hedged equity is the short futures and sold options the vendor lists. Arbitrage funds are in none of these figures: they have no net equity.');
    assert.ok(noteOf(vm.equity, 'lt-positions')!.endsWith('The shares of arbitrage funds are not counted: they are shown as cash.'));
    assert.deepEqual([vm.equity.positions.total.display.text, vm.equity.positions.unique.display.text], ['8', '5']);
    assert.deepEqual(vm.equity.contributors.map((c) => `${c.label} ${c.cr.display.text}`).sort(), [`${PAPA} 3.00`, `${THETA} 1.30`, `${QUEBEC} 1.00`, 'Hotel Aggressive Hybrid Fund-Reg(G) 0.60'].sort());
  });
  test('below whole coverage the sentence keeps both parts of the base', () => {
    const part = views(arbRun([...BOOK, arbRow('Not On Record Fund-Reg(G)', 1)]));
    assert.match(part.equity.mix.text, /^Shares of the gross equity that could be looked through and the cash of arbitrage funds, not of the scope's whole equity: coverage /);
  });
});

describe('the allocation by look-through (D506)', () => {
  test('"Debt and cash" is the line it was; one small line under it names the cash of the arbitrage funds; the lines alone make the total', () => {
    assert.deepEqual(vm.allocation.rows.map(line), ['Equity, net 4.60 46.00%', 'Debt and cash 5.40 54.00%', 'Other derivatives (swaps and others) 0.00 0.00%', 'Not looked through 0.00 0.00%']);
    assert.equal(line(vm.allocation.total), 'Total 10.00 100.00%');
    const part = vm.allocation.rows[1]!.ofWhich!;
    assert.deepEqual([line(part), part.kind, part.key], ['of which cash in arbitrage funds 1.30 13.00%', 'of-which', 'lt.allocation.arbitrageCash']);
    assert.deepEqual(vm.allocation.rows.map((r) => !!r.ofWhich), [false, true, false, false]);
    assert.deepEqual(vm.allocation.total.pct.notes, [], 'no rounding note: the small line is in no sum');
  });
  test('no such fund, no line: also not for a fund of funds with arbitrage in its name, or a fund that cannot be split', () => {
    for (const book of [BOOK_WITHOUT, [...BOOK_WITHOUT, arbRow(KILO, 2)], [...BOOK_WITHOUT, arbRow(SIERRA, 2)]]) assert.ok(!views(arbRun(book)).allocation.rows.some((r) => r.ofWhich));
  });
});

describe('the debt analytics', () => {
  test('the lines from the debt look-through to the allocation\'s line add up: 4.10, the cash of 1.30, 5.40', () => {
    const x = vm.debt.vsAllocation;
    assert.deepEqual(x.lines.map((l) => [l.label, l.cr.display.text]), [
      ['Debt look-through: the debt and cash the source lists, without the cash of arbitrage funds', '4.10'],
      ['Added: cash in arbitrage funds (their hedged shares and their cash)', '1.30'],
      ['Debt and cash in the market value split (the allocation)', '5.40'],
    ]);
    assert.deepEqual([x.same, x.rounding], [false, null]);
    assert.match(x.text, /an arbitrage fund without its cash; the allocation's Debt and cash line is that with the cash of arbitrage funds added \(their hedged shares and their cash\)\. The lines between them/);
  });
  test('the averages count the fund with its cash, as before, and say so; the note on a hybrid fund\'s negative cash is for the other hybrid funds', () => {
    for (const a of [vm.debt.ytm, vm.debt.modifiedDuration]) assert.ok(a.basis.endsWith(' An arbitrage fund counts in this average with its debt and its cash together.'), a.basis);
    assert.ok(noteOf(vm.debt, 'lt-debt-hybrid-cash'), 'Hotel is a hybrid fund');
    const only = views(arbRun([arbRow(DELTA, 3), arbRow(THETA, 2)])).debt;
    assert.deepEqual([noteOf(only, 'lt-debt-hybrid-cash'), only.arbitrage], [undefined, { note: RULE, asHeld: null }]);
  });
  test('a fund counted as held beside one that is split: both are said, and the lines still add up', () => {
    const r = arbRun([...BOOK, arbRow(SIERRA, 1)]), v = views(r);
    const held = `Arbitrage funds counted as held: ${SIERRA} (its shares, short futures, debt and cash do not add up to 100% in the source).`;
    assert.deepEqual(v.equity.arbitrage, { note: RULE, asHeld: held });
    assert.equal(noteOf(v.equity, 'lt-default-q50'), LT_ARBITRAGE.q50Beside);
    const crs = v.debt.vsAllocation.lines.map((l) => (l.cr.value as { v: number }).v), sign = v.debt.vsAllocation.lines.map((l) => (l.label.startsWith('Taken off') ? -1 : 1));
    assert.ok(Math.abs(crs.slice(0, -1).reduce((t, x, i) => t + sign[i]! * x, 0) - crs.at(-1)!) < 1e-9, JSON.stringify(v.debt.vsAllocation.lines.map((l) => [l.label, l.cr.display.text])));
    assert.match(v.debt.vsAllocation.text, /, less the floor of arbitrage schemes and with the equity of arbitrage schemes hedged by the arbitrage flag/);
  });
  test('a fund counted as held alone keeps every word of before, and is named', () => {
    const v = views(arbRun([...BOOK_WITHOUT, arbRow(SIERRA, 1)]));
    assert.equal(v.equity.arbitrage!.note, null);
    assert.match(v.equity.arbitrage!.asHeld!, /^Arbitrage funds counted as held: Sierra/);
    assert.deepEqual([v.equity.mix.shareOf, v.equity.contributorsShareOf, noteOf(v.equity, 'lt-default-q50'), v.debt.vsAllocation.text], [LT_MIX_SHARE_OF, LT_CONTRIBUTORS_SHARE_OF.equity, LT_NOTES.q50, LT_DEBT_RECONCILE.differ]);
    assert.ok(!v.equity.marketCap.rows.some(isArbitrageCashRow));
  });
});

describe('the screens', () => {
  const screen = (v: ReturnType<typeof views>) => render({ type: EquityLookthrough, props: { vm: v.equity, allocation: v.allocation, scopeLabel: 'Family' } });
  test('the rule stands once on the page, under the split; the small line stands under Debt and cash, without a bar', () => {
    const r = screen(vm), d = render({ type: DebtLookthrough, props: { vm: vm.debt, scopeLabel: 'Family', shownNotes: vm.equity.notes.map((n) => n.id) } });
    assert.equal(r.byId.get('lt-equity-arbitrage'), RULE);
    assert.equal(`${r.text} ${d.text}`.split(RULE).length - 1, 1);
    assert.equal(r.byId.get('lt.allocation.arbitrageCash'), 'of which cash in arbitrage funds 1.30 13.00%');
    assert.match(r.byId.get('lt-allocation')!, /Debt and cash 5\.40 54\.00% of which cash in arbitrage funds 1\.30 13\.00% Other derivatives/);
    assert.equal(r.elements.filter((e) => /^small/.test(e)).length, 1);
    /* a bar for each line of the split and of the figures beside it and above it, none for the small line */
    const bars = (x: typeof r): number => x.elements.filter((e) => /^svg\.lt-bar/.test(e)).length;
    assert.equal(bars(r) - bars(screen(was)), 2 + vm.equity.companies.rows.length - was.equity.companies.rows.length, 'the cash line of the caps and of the sectors');
    assert.equal(d.byId.get('lt.debt.vsAllocation.cash'), 'Added: cash in arbitrage funds (their hedged shares and their cash) 1.30');
  });
  test('a book without an arbitrage fund prints none of it', () => {
    const r = screen(was), d = render({ type: DebtLookthrough, props: { vm: was.debt, scopeLabel: 'Family' } });
    assert.ok(!r.byId.has('lt-equity-arbitrage') && !r.elements.some((e) => /^small/.test(e)));
    assert.doesNotMatch(`${r.text} ${d.text}`, /cash (?:of|in) arbitrage funds|shown as cash|counts in this average/);
    assert.deepEqual([was.equity.arbitrage, was.debt.arbitrage, was.equity.mix.shareOf, was.equity.contributorsShareOf], [undefined, undefined, LT_MIX_SHARE_OF, LT_CONTRIBUTORS_SHARE_OF.equity]);
  });
  test('why there is no overlap after a plan: the arbitrage funds left out, or too few funds with a list', () => {
    const after = (overlap: Partial<ScopeLookthrough['overlap']> | null): AfterPlan => ({ postScope: overlap === null ? null : { overlap } }) as unknown as AfterPlan;
    const out = [{ code: 'arbitrage-fund' }] as unknown as ScopeLookthrough['overlap']['notCovered'];
    assert.equal(overlapPostWhy(after({ funds: [{}] as never, notCovered: out })), OVERLAP_POST_ARBITRAGE);
    assert.equal(overlapPostWhy(after({ funds: [{}] as never, notCovered: [] })), OVERLAP_POST_NONE);
    assert.equal(overlapPostWhy(after({ funds: [{}, {}] as never, notCovered: out })), OVERLAP_POST_FEW);
    assert.equal(overlapPostWhy(after(null)), OVERLAP_POST_NONE);
  });
});

describe('the workbook\'s two analytics sheets', () => {
  const at = (s: SheetSpec, r: SheetSpec['rows'][number], h: string): unknown => { const c = r[s.columns.findIndex((x) => x.header === h)]; return c === null || c === undefined ? null : (c as { v: unknown }).v; };
  const sheets = (r: Run) => { const lt = { result: r.result, error: null }, { label } = views(r); return { equity: equityAnalyticsSheet(lt, label), debt: debtAnalyticsSheet(lt, label) }; };
  const all = (s: SheetSpec): string => JSON.stringify(s.rows);
  const s = sheets(run);
  test('the exposure of 5.9 is the gross equity of 4.6 and the cash of 1.3, whose row carries the rule; every share names its base', () => {
    const rows = s.equity.rows.filter((r) => at(s.equity, r, H.block) === 'Exposure');
    const cr = (name: string): number => Math.round((at(s.equity, rows.find((r) => at(s.equity, r, H.name) === name)!, H.cr) as number) * 1e9) / 1e9;
    assert.deepEqual([cr('Equity exposure'), cr('Effective equity, gross'), cr(LT_ARBITRAGE.cashRow)], [5.9, 4.6, 1.3]);
    const cash = rows.find((r) => at(s.equity, r, H.name) === LT_ARBITRAGE.cashRow)!;
    assert.deepEqual([at(s.equity, cash, H.shareOf), at(s.equity, cash, H.note)], ['the scope\'s market value', RULE]);
    for (const b of ['Market cap', 'Sector', 'Company', 'Top sectors', 'Top companies']) {
      const base = s.equity.rows.filter((r) => at(s.equity, r, H.block) === b && at(s.equity, r, H.kind) !== 'Note').map((r) => at(s.equity, r, H.shareOf));
      assert.ok(base.length > 0 && base.every((x) => x === LT_ARBITRAGE.mix), b);
    }
    assert.ok(s.equity.rows.filter((r) => at(s.equity, r, H.block) === 'Holding included').every((r) => at(s.equity, r, H.shareOf) === LT_ARBITRAGE.contributors));
    assert.equal(all(s.equity).split(RULE).length - 1, 1);
  });
  test('the debt exposure of 4.1 says it too, once', () => {
    const row = s.debt.rows.find((r) => at(s.debt, r, H.name) === 'Debt exposure')!;
    assert.ok(Math.abs((at(s.debt, row, H.cr) as number) - 4.1) < 1e-9);
    assert.ok(String(at(s.debt, row, H.note)).endsWith(RULE));
    assert.equal(all(s.debt).split(RULE).length - 1, 1);
  });
  test('a book without such a fund: no row and no word; one counted as held is a Note row in both', () => {
    const w = sheets(plain), h = sheets(arbRun([...BOOK_WITHOUT, arbRow(SIERRA, 1)]));
    for (const x of [w.equity, w.debt]) assert.doesNotMatch(all(x), /cash (?:of|in) arbitrage funds|shown as cash|counted as held/i);
    for (const x of [h.equity, h.debt]) {
      const row = x.rows.find((r) => at(x, r, H.name) === 'Arbitrage funds counted as held')!;
      assert.deepEqual([at(x, row, H.block), at(x, row, H.kind)], ['Exposure', 'Note']);
      assert.match(String(at(x, row, H.note)), /^Arbitrage funds counted as held: Sierra/);
    }
  });
});

describe('the insight lines', () => {
  const overview = { charts: { asset: { slices: [{ category: 'Equity', pct: { value: { kind: 'value', v: 60 }, display: { text: '60.00%' } } }, { category: 'Debt', pct: { value: { kind: 'value', v: 40 }, display: { text: '40.00%' } } }] } } } as unknown as Pick<OverviewVM, 'charts'>;
  const caps = (v: { equity: EquityVM }): EquityVM => v.equity;
  test('the screen\'s line names the cash as cash of the funds, last, and never as a size', () => {
    assert.equal(assetInsight(overview, caps(vm), null), 'The portfolio leans on equity, at 60.00% of its value; debt is 40.00%. Within the equity, large caps are 57.63%, mid caps 15.25%, small caps 5.08% and the cash of arbitrage funds 22.03%.');
    /* a scope of an arbitrage fund alone has no size to name */
    assert.equal(assetInsight(overview, caps(views(arbRun([arbRow(ZULU, 1)]))), null), 'The portfolio leans on equity, at 60.00% of its value; debt is 40.00%.');
  });
  test('the deck\'s line compares the sizes with one another, also where the cash is the largest line by far', () => {
    assert.match(deckAssetInsight(overview, caps(vm), null)!, / Within the equity, large caps outweigh all other sizes together\.$/);
    /* Quebec 1.0 of large caps against 5.85 of cash: 14.60% of the base, and every share there is */
    const most = views(arbRun([arbRow(QUEBEC, 1), arbRow(THETA, 9)]));
    assert.deepEqual(most.equity.marketCap.rows.map((r) => r.pct.display.text), ['14.60%', '85.40%']);
    assert.match(deckAssetInsight(overview, caps(most), null)!, / Within the equity, large caps outweigh all other sizes together\.$/);
    /* two sizes near one another under a large cash line: the larger is the largest size and not the largest part */
    const two = { marketCap: { rows: [['Large Cap', 'a', 24], ['Mid Cap', 'b', 21], ['Small Cap', 'c', 15], ['Cash & Equivalents', 'x.beside:cash', 40]].map(([label, key, v]) => ({ label, key, pct: { value: { kind: 'value', v }, display: { text: `${v}.00%` } } })) } } as unknown as EquityVM;
    assert.match(deckAssetInsight(overview, two, null)!, / Within the equity, large caps are the largest size but hold less than half\.$/);
    const three = { marketCap: { rows: two.marketCap.rows.slice(0, 3) } } as unknown as EquityVM;
    assert.match(deckAssetInsight(overview, three, null)!, / Within the equity, large caps are the largest part but hold less than half\.$/);
  });
  test('the largest sector and the largest stocks are those of the shares; the base holds the cash', () => {
    const e = run.family.equity;
    assert.equal(equityInsight(vm.equity, e.sectorTop3.keys[0]!), 'Bank is the largest sector, at 45.76% of the equity, and the 5 largest stocks are 73.22% of it.');
    assert.equal(deckEquityInsight(vm.equity, e.sectorTop3.keys[0]!), 'Bank is the largest sector, at least twice the weight of IT, the next.');
    const most = arbRun([arbRow(QUEBEC, 1), arbRow(THETA, 9)]);
    assert.equal(deckEquityInsight(views(most).equity, most.family.equity.sectorTop3.keys[0]!), 'Bank is the largest sector, ahead of IT, the next.');
  });
});
