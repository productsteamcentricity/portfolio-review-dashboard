// covers: U-24 E-33 E-36 E-37 E-115 E-116 D-029
// M4b V4 (W-32): the debt look-through screen (app/src/ui/components/lookthrough-debt.tsx) rendered to text, each figure the
// view-model's string (views/lookthrough.ts debtVM), checked against answers worked by hand before the engine runs (Crore).
// The suite runs in Asia/Kolkata and in UTC.
//
// Book K (plan section 3; total 6): Beta hybrid 1 (debt 40: 0.40), Gamma arbitrage 1 (debt by complement 30: 0.30), Delta debt 2
// (2.00): exposure 2.70. Shares of 2.70: Delta 74.07%, Beta 14.81%, Gamma 11.11%. Buckets 1.86 = 68.89%, 0.00%, 0.68 = 25.19%;
// beside: derivatives 0.12 = 4.44%, non-credit 0.04 = 1.48%; total 100.00; in default 0.10 = 3.70%. Coverage: Beta, Gamma and
// Delta belong to the debt look-through, 4.00 Crore, all looked through: 100.00%. Yield and duration over the pure debt funds:
// Delta alone, 7.20% and 3.00 on "1 of 1 fund". The allocation's Debt and cash: 2.70 + Gamma's equity hedged by its category
// 0.70 (no legs listed) = 3.40.
// Delta 2 + Epsilon gilt 1: yield (7.2 x 2 + 6.0 x 1) / 3 = 6.80% on 2 of 2 funds; duration 3.00 on 1 of 2 funds, which hold
// 2 / 3 = 66.67% of their value: partial, p.
// W-23 family (total 13): debt 3.0075 + 0.6 + Nu 1.5 x (34 - 4) % = 0.45 + 4 = 8.0575 -> 8.06; Nu's cash net of its negative
// cash row (the owner's rulings "Reduce debt/cash", "Net into the cash line"): its note on the exposure.
// Xi: a debt sector "Others" at -21.10% prints red with a bar of no length.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { BOOK_K, DELTA, EPSILON, MF_DATE, SGB, W23_FAMILY, XI, ALPHA, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { creditColour } from '../../../app/src/views/credit-colours.ts';
import { debtVM, LT_DEBT_AVERAGE_BASIS, LT_DEBT_NO_DATE, LT_DEBT_RECONCILE } from '../../../app/src/views/lookthrough.ts';
import type { DebtVM } from '../../../app/src/views/lookthrough-vm.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { DebtLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-debt.tsx')) as { DebtLookthrough: (p: unknown) => unknown };

function screen(book: Parameters<typeof debtScope>[0], mfAsOn = MF_DATE) {
  const { scope, opts } = debtScope(book);
  const vm: DebtVM = debtVM(scope, mfAsOn ? { ...opts, mfAsOn } : opts);
  return { vm, r: render({ type: DebtLookthrough, props: { vm, scopeLabel: 'Family' } }) };
}

describe('W-32: the debt screen prints the view-model', () => {
  test('book K: exposure 2.70; buckets 68.89, 0.00, 25.19 and 4.44, 1.48 beside; total 100.00; in default 3.70; coverage 100.00% of 4.00', () => {
    const { vm, r } = screen(BOOK_K);
    assert.equal(r.byId.get('lt-debt-exposure'), '2.70');
    assert.equal(r.byId.get('lt-debt-coverage'), 'Coverage 100.00% of 4.00 Crore (by market value)');
    assert.deepEqual(vm.buckets.rows.map((x) => r.byId.get(x.key)!.split(' ').slice(-1)[0]), ['68.89%', '0.00%', '25.19%', '4.44%', '1.48%']);
    assert.equal(r.byId.get('lt.debt.buckets.total'), 'Total 2.70 100.00%');
    assert.equal(r.byId.get('lt-debt-in-default'), 'Of which in default, inside the bucket AA+ and below: 0.10 (3.70%)');
    /* the three buckets alone sum to 100 of the credit exposure, the lines beside never in them */
    assert.equal(vm.bucketsOfCredit.length, 3);
    assert.ok(vm.bucketsOfCredit.every((x) => !/derivatives|non-credit/.test(x.key)));
    /* every row of every table is on screen as its view-model string */
    for (const t of [vm.buckets, vm.ratingGroups, vm.ratings, vm.sectors, vm.issuers]) {
      for (const x of [...t.rows, ...(t.total ? [t.total] : [])]) assert.equal(r.byId.get(x.key), `${x.label} ${x.cr.display.text} ${x.pct.display.text}`.replace(/\s+/g, ' ').trim(), x.key);
    }
    assert.ok(r.byId.has('note-lt-default-q46') && r.byId.has('note-lt-default-q47'), 'the defaults are marked on screen');
    assert.ok(!r.elements.some((e) => e.endsWith(' style')), 'no inline style');
  });

  test('book K: holdings included 2.00 (74.07%), 0.40 (14.81%), 0.30 (11.11%) add to 2.70, the Share column names its base; the gold ETF is not a debt holding', () => {
    const { vm, r } = screen(BOOK_K);
    assert.deepEqual(vm.contributors.map((c) => [c.cr.display.text, c.pct.display.text]), [['2.00', '74.07%'], ['0.40', '14.81%'], ['0.30', '11.11%']]);
    assert.equal(r.byId.get('lt-debt-contributors-share-head'), 'Share of the debt looked through');
    assert.match(r.text, /Total 2\.70/);
  });

  test('book K: the debt look-through 2.70 and the allocation\'s Debt and cash 3.40 are both printed, with Gamma\'s 0.70 between them and its note', () => {
    const { vm, r } = screen(BOOK_K);
    assert.deepEqual(vm.vsAllocation.lines.map((l) => r.byId.get(l.key)), [
      'Debt look-through: the debt and cash the source lists 2.70',
      'Added: equity of arbitrage schemes hedged by the arbitrage flag (by category or by name), no futures legs listed 0.70',
      'Debt and cash in the market value split (the allocation) 3.40',
    ]);
    assert.equal(r.byId.get('lt-debt-vs-allocation-text'), LT_DEBT_RECONCILE.differ);
    assert.equal(r.byId.get('note-lt-debt-flag'), LT_DEBT_RECONCILE.flag);
  });

  test('yield 6.80%p on 2 of 2 funds (W-33: Epsilon, 1.00 of its 3.00, is left out of the debt look-through); duration 3.00p on 1 of 2 funds holding 66.67% of their value; the basis of the weights is printed', () => {
    const { vm, r } = screen([DELTA, EPSILON]);
    assert.equal(r.byId.get('lt-debt-ytm'), '6.80%p');
    assert.equal(vm.modifiedDuration.figure.display.text, '3.00');
    assert.equal(vm.modifiedDuration.figure.display.marker, 'p');
    assert.equal(r.byId.get('lt-debt-ytm-basis'), `Yield: ${LT_DEBT_AVERAGE_BASIS} 2 of 2 pure debt funds have the figure. It rests on 3.00 Crore of market value of those funds, not on the debt looked through. Of that 3.00 Crore, 1.00 Crore is in funds the debt look-through leaves out (Epsilon Gilt Fund-Reg(G)): 66.67% of that 3.00 Crore is looked through, so the figure is partial (p).`);
    assert.equal(r.byId.get('lt-debt-duration-basis'), `Duration: ${LT_DEBT_AVERAGE_BASIS} 1 of 2 pure debt funds has the figure; it holds 66.67% of the market value of those funds, so the figure is partial (p). It rests on 2.00 Crore of market value of those funds, not on the debt looked through.`);
    assert.ok(r.byId.has('note-status-partial-coverage'));
  });

  test('dates: the debt block records none and borrows none; yield and duration carry the MF Monitor\'s own date, or say it has none', () => {
    const { r } = screen(BOOK_K);
    assert.equal(r.byId.get('lt-debt-asof'), `${LT_DEBT_NO_DATE}; yield and duration are from the MF Monitor as on 31 Oct 2026`);
    assert.ok(!r.text.includes('Equity analytics as on'));
    const none = screen(BOOK_K, null as never);
    assert.equal(none.r.byId.get('lt-debt-asof'), `${LT_DEBT_NO_DATE}; yield and duration are from the MF Monitor, which records no date here`);
    /* the contributors show no date of their own: the debt and hybrid analytics record none */
    assert.ok([...none.r.text.matchAll(/not recorded/g)].length >= 3);
  });

  test('the owner\'s rulings on debt: Nu\'s debt and cash net of its negative cash row (8.06 on the W-23 family) with the note; the gold bond the base file calls Debt is left out by design and listed', () => {
    const { vm, r } = screen(W23_FAMILY);
    assert.equal(vm.exposure.display.text, '8.06');
    assert.ok(vm.exposure.notes.includes('lt-debt-hybrid-cash'));
    assert.equal(r.byId.get('note-lt-debt-hybrid-cash'), LT_DEBT_RECONCILE.hybridCash);
    const g = screen([ALPHA, SGB]);
    assert.match(g.r.byId.get('lt-debt-exclusions-design')!, /^Sovereign Gold Bond 2031: 1\.00\. Sovereign gold bond: a commodity, excluded by design\.$/);
    assert.equal(g.r.byId.get('lt-debt-exposure')!.startsWith('2.50'), false, 'the gold bond adds no debt');
  });

  test('condition 3: Xi\'s debt sector at -21.10% prints red and its bar has no length', () => {
    const { vm, r } = screen([XI]);
    const others = vm.sectors.rows.find((x) => x.label === 'Others')!;
    assert.deepEqual([others.pct.display.text, others.bar], ['-21.10%', 0]);
    assert.ok(r.elements.includes('rect.lt-bar-fill neg width=0'));
    assert.ok(r.elements.includes('tr.row-component is-negative'));
  });

  test('CR-0054: the bars of the rating groups take their category\'s colour, a negative one stays red; no other table\'s bars do', async () => {
    const { vm, r } = screen(BOOK_K);
    assert.equal(r.elements.filter((e) => e.startsWith('rect.lt-bar-own ')).length, vm.ratingGroups.rows.filter((x) => !x.flags.includes('negative')).length);
    const { ShareBar } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-parts.tsx')) as { ShareBar: (p: unknown) => { props: { children: { props: Record<string, unknown> } } } };
    const bar = (flags: string[], fill: string | null) => { const p = ShareBar({ row: { bar: 40, flags }, fill }).props.children.props; return [p.class, p.fill]; };
    assert.deepEqual(bar([], creditColour('SOV')), ['lt-bar-own', '#1F2A38']);
    assert.deepEqual(bar(['negative'], creditColour('SOV')), ['lt-bar-fill neg', undefined]);
    assert.deepEqual(bar([], null), ['lt-bar-fill', undefined]);
  });

  test('notes the equity screen already prints are not printed twice; a scope name prints as text', () => {
    const { scope, opts } = debtScope(BOOK_K);
    const vm = debtVM(scope, opts);
    const r = render({ type: DebtLookthrough, props: { vm, scopeLabel: 'Client: <img src=x>', shownNotes: ['lt-default-q46'] } });
    assert.ok(!r.byId.has('note-lt-default-q46') && r.byId.has('note-lt-default-q47'));
    assert.equal(r.byId.get('lt-debt-scope'), 'Client: <img src=x>');
    assert.ok(!r.elements.some((e) => e.startsWith('img')));
  });
});
