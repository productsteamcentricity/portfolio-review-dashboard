// covers: CR-0076 D490 E-34 E-35 E-36 E-38
// CR-0076 (D527, D528, D530): the equity look-through of a scope on the shares alone, which every judgment on a market cap, a sector or a
// company reads (engine/lookthrough/block.ts sharesOf), and what is said where the only shares of a scope are those of arbitrage funds:
// the rule counts them as cash, so a figure on companies or sectors does not apply, and no data is missing. By hand, on the invented book
// of tests/helpers/arbitrage-world.ts: 4.6 Crore of shares beside 1.3 of cash.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { EquityLookthrough, LookthroughSeries, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { sharesOf } from '../../../app/src/engine/lookthrough/block.ts';
import { ONLY_ARBITRAGE_LOOKED_THROUGH, ONLY_ARBITRAGE_SHARES } from '../../../app/src/engine/lookthrough/equity.ts';
import { NO_PAIR_ARBITRAGE } from '../../../app/src/engine/overlap.ts';
import { deckReasonOf, top10PlainReason } from '../../../app/src/exports/pptx/deck-reasons.ts';
import { equityAnalyticsSheet } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { deckScopeReason, equityVM } from '../../../app/src/views/lookthrough.ts';
import { onShares } from '../../../app/src/views/lookthrough-vm.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, DELTA, OMEGA, PAPA, QUEBEC, SIERRA, THETA, ZULU, type ArbRun } from '../../helpers/arbitrage-world.ts';

const v = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const near = (x: number): number => Math.round(x * 1e6) / 1e6;
const lines = (s: LookthroughSeries): Array<[string, string, number, number]> => s.lines.map((l) => [l.label, l.kind, near(v(l.cr)), near(v(l.pct))]);
const said = (x: Value<number>): string => (x.kind === 'missing' ? `${x.status}: ${x.reason}` : `value ${x.v}`);
/** The figures on companies and sectors, which have no line where only the cash of arbitrage funds is left. */
const tops = (e: EquityLookthrough): string[] => [e.positions.total, e.positions.unique, e.top10.pct, e.sectorTop2.pct, e.sectorTop3.pct].map(said);
const NOT_APPLICABLE = Array<string>(5).fill(`${STATUS.NOT_APPLICABLE}: the only shares of the scope are those of arbitrage funds, which are counted as cash`);

const f = arbRun(BOOK).family, alone = f.arbitrage!.sharesAlone!;

describe('the equity look-through on the shares alone', () => {
  test('it is the block of the same book without the arbitrage fund', () => {
    const w = arbRun(BOOK_WITHOUT).family.equity;
    const of = (e: EquityLookthrough): unknown => [e.marketCap, e.sectors, e.companies].map(lines).concat([[['positions', 'unique', v(e.positions.total), v(e.positions.unique)]]], [[['top', String(e.top10.n), near(v(e.top10.pct)), near(v(e.sectorTop3.pct))]]]);
    assert.deepEqual(of(alone), of(w));
    assert.deepEqual([near(v(alone.exposure)), lines(alone.marketCap), lines(alone.sectors)], [4.6,
      [['Large Cap', 'component', 3.4, 73.913043], ['Mid Cap', 'component', 0.9, 19.565217], ['Small Cap', 'component', 0.3, 6.521739]],
      [['Bank', 'component', 2.7, 58.695652], ['IT', 'component', 1.3, 28.26087], ['Auto', 'component', 0.6, 13.043478]]]);
    assert.equal(alone.companies.lines.at(-1)!.label, 'Cash and other assets the source does not list by company', 'the companies\' last line has no cash of arbitrage funds here');
  });
  test('each share is the printed one / (100 less the cash): 57.63 / 77.97, 45.76 / 77.97, and so for every line', () => {
    const cash = v(f.equity.marketCap.lines.at(-1)!.pct);
    for (const k of ['marketCap', 'sectors', 'companies'] as const) {
      const own = alone[k].lines.filter((l) => l.kind === 'component');
      assert.ok(own.length > 0, k);
      for (const l of own) assert.equal(near(v(l.pct)), near(v(f.equity[k].lines.find((x) => x.key === l.key)!.pct) / (1 - cash / 100)), `${k} ${l.label}`);
    }
  });
  test('a judgment reads it through one function: the printed block where a scope has no such cash', () => {
    assert.equal(sharesOf(f), alone);
    const plain = arbRun(BOOK_WITHOUT).family, asHeld = arbRun([...BOOK_WITHOUT, arbRow(SIERRA, 1)]).family;
    assert.deepEqual([sharesOf(plain) === plain.equity, asHeld.arbitrage!.sharesAlone, sharesOf(asHeld) === asHeld.equity], [true, null, true], 'also for a fund that counts as held');
    /* client by client: C holds the fund, A does not */
    const r = arbRun([arbRow(PAPA, 3), arbRow(QUEBEC, 1, { client: 'Sample Client C' }), arbRow(THETA, 2, { client: 'Sample Client C' })]);
    const by = new Map(r.result.scopes.map((s) => [s.basis.label, s] as const));
    assert.equal(by.get('Sample Client A')!.arbitrage, undefined);
    assert.deepEqual(lines(sharesOf(by.get('Sample Client C')!).sectors), [['Bank', 'component', 0.6, 60], ['IT', 'component', 0.4, 40]]);
  });
  test('the view of the equity carries it beside the tables, which keep the cash', () => {
    const vm = equityVM(f, { unit: 'crore', holdingLabel: () => 'a fund' });
    const rows = (x: typeof vm): string[] => x.marketCap.rows.map((r) => `${r.label} ${r.pct.display.text}`);
    assert.deepEqual([rows(vm), rows(onShares(vm))], [['Large Cap 57.63%', 'Mid Cap 15.25%', 'Small Cap 5.08%', 'Cash & Equivalents 22.03%'], ['Large Cap 73.91%', 'Mid Cap 19.57%', 'Small Cap 6.52%']]);
    const plain = equityVM(arbRun(BOOK_WITHOUT).family, { unit: 'crore', holdingLabel: () => 'a fund' });
    assert.deepEqual([Object.hasOwn(plain, 'shares'), onShares(plain) === plain], [false, true]);
  });
});

describe('a scope whose only shares are those of arbitrage funds', () => {
  const ONLY = [arbRow(PAPA, 3), arbRow(DELTA, 3, { client: 'Sample Client B', dist: 'Sample Adviser B' }), arbRow(THETA, 2, { client: 'Sample Client B', dist: 'Sample Adviser B' })];
  const scope = (r: ArbRun, label: string): ScopeLookthrough => r.result.scopes.find((s) => s.basis.label === label)!;
  const r = arbRun(ONLY), family = arbRun([arbRow(DELTA, 3), arbRow(THETA, 2)]).family;

  test('stock positions, companies, the ten largest and the top sectors are not applicable: the family, a client, an adviser', () => {
    for (const [what, s] of [['family', family], ['client', scope(r, 'Sample Client B')], ['adviser', scope(r, 'Sample Adviser B')]] as const) {
      assert.deepEqual(tops(s.equity), NOT_APPLICABLE, what);
      assert.deepEqual(lines(s.equity.sectors), [['Cash & Equivalents', 'not-itemised', 1.3, 100]], what);
      assert.deepEqual([said(sharesOf(s).exposure), tops(sharesOf(s))], [NOT_APPLICABLE[0], NOT_APPLICABLE], `${what}: on the shares alone`);
    }
    /* Papa beside them, in the whole family: figures again */
    assert.deepEqual(tops(r.family.equity).map((t) => t.slice(0, 5)), Array(5).fill('value'));
  });
  test('beside a fund with shares and no record, data is missing: not available, and the sentence says of which shares it speaks', () => {
    const s = arbRun([arbRow(OMEGA, 1), arbRow(THETA, 2)]).family;
    assert.deepEqual(tops(s.equity), Array(5).fill(`${STATUS.NOT_AVAILABLE}: the only shares of the scope that are looked through are those of arbitrage funds, which are counted as cash`));
  });
  test('the page and the workbook give that reason, and no slide says "scope"', () => {
    const vm = equityVM(family, { unit: 'crore', holdingLabel: () => 'a fund' }), deck = equityVM(family, { unit: 'crore', holdingLabel: () => 'a fund', deck: true });
    const why = (x: typeof vm): string[] => x.notes.filter((n) => /^(Why a dash|A dash marks)/.test(n.text)).map((n) => n.text).sort();
    assert.deepEqual(why(vm), ['A dash marks a figure that is missing: not applicable.', 'Why a dash: The only shares of the scope are those of arbitrage funds, which are counted as cash.']);
    assert.deepEqual(why(deck)[1], 'Why a dash: The only shares of the portfolio are those of arbitrage funds, which are counted as cash.');
    const sheet = JSON.stringify(equityAnalyticsSheet({ result: arbRun([arbRow(DELTA, 3), arbRow(THETA, 2)]).result, error: null }, () => 'a fund').rows);
    assert.ok(sheet.includes('The only shares of the scope are those of arbitrage funds, which are counted as cash.'));
    assert.ok(!/has a sector split|lists a company/.test(sheet), 'no data is missing');
    for (const x of [ONLY_ARBITRAGE_SHARES, ONLY_ARBITRAGE_LOOKED_THROUGH]) {
      const form = x.replace('of the scope', 'of the portfolio');
      assert.deepEqual([deckScopeReason(x), top10PlainReason(x), deckReasonOf('lookthrough.equity.top10Pct', STATUS.NOT_APPLICABLE, x)], [form, form, form]);
    }
  });
  test('the debt block and the overlap beside it: their reasons are true there as well', () => {
    /* the only debt is the arbitrage fund's: its 35 of 100 are debt papers and debt funds, looked through, and every figure is there */
    const one = arbRun([arbRow(QUEBEC, 1), arbRow(THETA, 2)]).family;
    assert.deepEqual([v(one.debt.exposure), v(one.debt.coverage.share), v(one.debt.ytm.value), v(one.debt.modifiedDuration.value)].map(near), [0.7, 1, 6, 0.5]);
    assert.equal(said(one.overlap.unavailable!), `${STATUS.NOT_APPLICABLE}: ${NO_PAIR_ARBITRAGE}`);
    /* an arbitrage fund of shares and cash alone has no debt: no holding belongs there; the averages read the funds as held, whose yield
       and duration the source does not give */
    const none = arbRun([arbRow(QUEBEC, 1), arbRow(ZULU, 1)]).family;
    assert.equal(said(none.debt.exposure), `${STATUS.NOT_APPLICABLE}: no holding of the scope belongs to the debt look-through`);
    assert.equal(said(none.debt.ytm.value), `${STATUS.NOT_AVAILABLE}: no pure debt or hybrid mutual fund of the scope has a yield to maturity`);
    /* the overlap of arbitrage funds alone: two of them, then one */
    assert.equal(said(arbRun([arbRow(CHI, 1), arbRow(THETA, 2)]).family.overlap.unavailable!), `${STATUS.NOT_APPLICABLE}: ${NO_PAIR_ARBITRAGE}`);
    assert.equal(said(family.overlap.unavailable!), `${STATUS.NOT_APPLICABLE}: the scope holds fewer than two funds with equity`);
  });
});
