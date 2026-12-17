// covers: U-24 E-33 E-36 E-37 E-115 D-029
// M4b V5 part 1 (W-33): the follow-ups of the debt screen's reviews (V-25 code, V-26 financial), each pinned on the printed text.
// Answers worked by hand before the engine runs (Crore). The suite runs in Asia/Kolkata and in UTC.
//
// a. Delta 2 (debt analytics, yield 7.2) + Epsilon gilt 1 (yield 6.0, NOT in the debt analytics): the yield 6.80% rests on 3.00
//    Crore of the two funds' value; 1.00 of it (Epsilon) is left out of the debt look-through: 2 / 3 = 66.67% looked through, p.
//    Delta alone: 7.20% on 2.00 Crore, nothing left out, no p.
// c. Reconcile rounding: exposure 2.0049, flag 0.0049, line 2.0098: printed 2.00 + 0.00 = 2.00, the line prints 2.01: the note.
//    Gold bond 1.00 beside Delta 2.00: coverage 100.00% of 2.00, the bond named outside the base (2 + 1 = 3 reconciles).
//    In default: Delta's D 5% of 2.00 = 0.10, in the bucket "AA+ and below".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { BOOK_K, DELTA, EPSILON, MARKUP, MARKUP_FUND, MF_DATE, SGB, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { debtVM, equityVM, LT_DEBT_AVERAGE_BASIS, LT_DEBT_YTM_MEANING, LT_NOTES, topThreeLabel } from '../../../app/src/views/lookthrough.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { DebtLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-debt.tsx')) as { DebtLookthrough: (p: unknown) => unknown };

function screen(book: Parameters<typeof debtScope>[0], over?: (s: ScopeLookthrough) => ScopeLookthrough) {
  const { scope, opts } = debtScope(book);
  const vm = debtVM(over ? over(scope) : scope, { ...opts, mfAsOn: MF_DATE });
  return { vm, r: render({ type: DebtLookthrough, props: { vm, scopeLabel: 'Family' } }) };
}

describe('W-33 part 1 a: the yield and the duration say the value they rest on, and are partial when a fund is left out of the look-through', () => {
  test('Delta + Epsilon: 6.80%p on 3.00 Crore, 1.00 of it outside the debt look-through (66.67% looked through)', () => {
    const { vm, r } = screen([DELTA, EPSILON]);
    assert.equal(r.byId.get('lt-debt-ytm'), '6.80%p');
    assert.equal(vm.ytm.base.display.text, '3.00');
    assert.match(r.byId.get('lt-debt-ytm-basis')!, /It rests on 3\.00 Crore of market value of those funds, not on the debt looked through\. Of that 3\.00 Crore, 1\.00 Crore is in funds the debt look-through leaves out \(Epsilon Gilt Fund-Reg\(G\)\): 66\.67% of that 3\.00 Crore is looked through, so the figure is partial \(p\)\.$/);
    assert.ok(r.byId.has('note-status-partial-coverage'));
  });
  test('Delta alone: 7.20% on 2.00 Crore, whole, no p', () => {
    const { vm, r } = screen([DELTA]);
    assert.equal(r.byId.get('lt-debt-ytm'), '7.20%');
    assert.equal(vm.ytm.figure.display.marker, null);
    assert.equal(r.byId.get('lt-debt-ytm-basis'), `Yield: ${LT_DEBT_AVERAGE_BASIS} 1 of 1 pure debt fund has the figure. It rests on 2.00 Crore of market value of those funds, not on the debt looked through.`);
  });
});

describe('W-33 part 1 b: what the yield is, marked as a default', () => {
  test('the sentence is on screen under the yield, and says it is not a return', () => {
    const { r } = screen(BOOK_K);
    assert.equal(r.byId.get('lt-debt-ytm-meaning'), LT_DEBT_YTM_MEANING);
    assert.match(LT_DEBT_YTM_MEANING, /portfolio yield as the MF Monitor gives it, not a return/);
    assert.match(LT_DEBT_YTM_MEANING, /a default, not yet confirmed by the owner/);
  });
});

describe('W-33 part 1 c: wording of the debt screen', () => {
  test('the reconcile table says the rounding note when its printed lines do not add up (2.00 + 0.00 against 2.01)', () => {
    const cr = (v: number) => present(v, 'cr', { sources: [], method: 'test' });
    const { vm, r } = screen(BOOK_K, (s) => ({
      ...s,
      debt: { ...s.debt, exposure: cr(2.0049) },
      allocation: { ...s.allocation, debt: { ...s.allocation.debt, cr: cr(2.0098) }, flagHedged: { ...s.allocation.flagHedged, cr: cr(0.0049) } },
    }));
    assert.deepEqual(vm.vsAllocation.lines.map((l) => l.cr.display.text), ['2.00', '0.00', '2.01']);
    assert.equal(r.byId.get('lt-debt-vs-allocation-rounding'), LT_NOTES.rounding);
    /* book K as it is adds up (2.70 + 0.70 = 3.40): no note */
    assert.equal(screen(BOOK_K).r.byId.has('lt-debt-vs-allocation-rounding'), false);
  });
  test('the coverage base says the gold bond is outside it', () => {
    const { r } = screen([DELTA, SGB]);
    assert.equal(r.byId.get('lt-debt-coverage'), 'Coverage 100.00% of 2.00 Crore (by market value). Left out by design and outside this base: Sovereign Gold Bond 2031, 1.00 Crore.');
    assert.equal(screen([DELTA]).r.byId.get('lt-debt-coverage'), 'Coverage 100.00% of 2.00 Crore (by market value)');
  });
  test('"Top three sectors together" is worded from the count, also with none', () => {
    /* W-42 (review V-36 F1, F2): the label names its sectors; "the scope has n" when nothing was left out of the ranking */
    assert.deepEqual([0, 1, 2, 3].map((n) => topThreeLabel(n)), [
      'Top sectors (the scope has no sector line)', 'The one sector (the scope has one)', 'The two sectors together (the scope has two)',
      'Top three sectors together',
    ]);
    assert.deepEqual([[1, ['Bank']], [2, ['Bank', 'IT']], [3, ['Bank', 'IT', 'Energy']]].map(([n, names]) => topThreeLabel(n as number, 0, names as string[])), [
      'The one sector (Bank; the scope has one)', 'The two sectors together (Bank and IT; the scope has two)', 'Top three sectors together (Bank, IT and Energy)',
    ]);
    const { scope, opts } = debtScope([DELTA]);
    assert.equal(equityVM(scope, opts).topThreeLabel, 'Top sectors (the scope has no sector line)');
  });
  test('"1 of 1 pure debt fund has the figure"; "1 of 2 pure debt funds has"; "2 of 2 pure debt funds have"', () => {
    assert.match(screen([DELTA]).r.byId.get('lt-debt-duration-basis')!, / 1 of 1 pure debt fund has the figure\./);
    assert.match(screen([DELTA, EPSILON]).r.byId.get('lt-debt-duration-basis')!, / 1 of 2 pure debt funds has the figure;/);
    assert.match(screen([DELTA, EPSILON]).r.byId.get('lt-debt-ytm-basis')!, / 2 of 2 pure debt funds have the figure\./);
  });
  test('the old note beside the reconcile table is not printed twice', () => {
    const { vm, r } = screen(BOOK_K);
    assert.ok(!vm.notes.some((n) => n.id === 'lt-debt-vs-allocation'));
    assert.ok(!r.byId.has('note-lt-debt-vs-allocation'));
  });
  test('the in-default line names its bucket', () => {
    const { r } = screen(BOOK_K);
    assert.equal(r.byId.get('lt-debt-in-default'), 'Of which in default, inside the bucket AA+ and below: 0.10 (3.70%)');
    assert.equal(screen([EPSILON, DELTA]).vm.inDefault.label, 'Of which in default, inside the bucket AA+ and below');
  });
});

describe('W-33 part 1 d: names with markup print as text', () => {
  test('a holding, an issuer, a sector and a fund named like an img element: text, never an element', () => {
    const { vm, r } = screen([MARKUP_FUND, DELTA]);
    assert.ok(vm.issuers.rows.some((x) => x.label === MARKUP), 'the issuer is in the table');
    assert.ok(vm.sectors.rows.some((x) => x.label === MARKUP), 'the sector is in the table');
    assert.ok(vm.contributors.some((x) => x.label === MARKUP), 'the holding is listed');
    assert.ok([...r.text.matchAll(/<img src=x onerror=alert\(1\)>/g)].length >= 3);
    assert.ok(!r.elements.some((e) => e.startsWith('img')));
  });
});
