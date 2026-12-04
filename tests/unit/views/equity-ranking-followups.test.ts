// covers: U-24 E-34 E-35 I-33 D-029
// W-39 items 8 and 9 (review V-34b FU2, FU3): the equity screen ranks the largest sectors and companies by the SAME rule as the
// engine's observation figures (figures.ts notRankedWhy, engine/lookthrough/equity.ts topOf): the source's catch-all lines
// ("Others", "Miscellaneous", "Sector not given by the source"), company lines that name no company and lines of 0 or below stay
// in the base and in the table's rows, and are never counted among the largest. The screen's "top three" IS the engine's
// sectorTop3 (to the last digit), the sentence beside it names what was left out of the ranking with its share, and the rule is
// marked on screen as a default not yet confirmed by the owner (the build's default, not the owner's ruling).
//
// Known answer (the reviewer's family, by hand; tests/unit/observations/engine-metrics.test.ts): equity exposure 6.5 Crore:
// fund P 3.0 (Bank 60, IT 30, 10 not classified), fund Q 2.0 (Bank 30, the source's "Others" 50, Energy 20), fund R 1.5
// (Bank 100). Bank 3.9 (60.00%), Others 1.0 (15.38%), IT 0.9 (13.85%), Energy 0.4 (6.15%), not classified 0.3 (4.62%). Before:
// the screen's top three was Bank + Others + IT = 5.8 / 6.5 = 89.23%; now Bank + IT + Energy = 5.2 / 6.5 = 80.00%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import type { EquityLookthrough as EquityLt, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { itemsOf, type Item } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { present } from '../../../app/src/engine/value.ts';
import { allocationVM, equityVM, topThreeLabel } from '../../../app/src/views/lookthrough.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };

const CR = 1e7;
let n = 0;
const O = { unit: 'crore' as const };
const ltRow = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: Math.round(cr * CR), folio: `W${++n}`, ...over });
const BOOK = (): BookRow[] => [ltRow('Papa Flexi Cap Fund-Reg(G)', 3), ltRow('Quebec Large Cap Fund-Reg(G)', 2), ltRow('Sierra Nameless Fund-Reg(G)', 1.5)];

function equityOf(book: BookRow[], edit: (x: Item) => Item): EquityLt {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))).map(edit);
  return computeEquity(items, present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' }));
}
/** The family scope of `book`, its equity replaced by the edited one (the allocation stays the book's own). */
function scopeWith(book: BookRow[], edit: (x: Item) => Item): ScopeLookthrough {
  const family = lookthroughForReview(reviewOf(book), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;
  return { ...family, equity: equityOf(book, edit) };
}
const MIX: Record<number, Array<{ label: string; pct: number }>> = {
  30: [{ label: 'Bank', pct: 60 }, { label: 'IT', pct: 30 }],
  20: [{ label: 'Bank', pct: 30 }, { label: 'Others', pct: 50 }, { label: 'Energy', pct: 20 }],
  15: [{ label: 'Bank', pct: 100 }],
};
const reviewerMix = (x: Item): Item => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: MIX[Math.round(x.cmv * 10)]! } } });
const screen = (scope: ScopeLookthrough) => {
  const vm = equityVM(scope, O);
  return { vm, r: render({ type: EquityLookthrough, props: { vm, allocation: allocationVM(scope, O), scopeLabel: 'Family' } }) };
};
const v = (x: { kind: string; v?: number }): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return x.v!; };

describe('W-39 item 8: the screen\'s top three sectors rank by the engine\'s rule', () => {
  test('the reviewer\'s family: 89.23% becomes 80.00% (Bank + IT + Energy), equal to the engine\'s sectorTop3 to the last digit; Others named with its share', () => {
    const scope = scopeWith(BOOK(), reviewerMix);
    const e = scope.equity;
    assert.ok(Math.abs(v(e.sectorTop3.pct) - 80) < 1e-9);
    const { vm, r } = screen(scope);
    assert.equal(vm.topThreeSectors.value.kind, 'value');
    assert.equal(v(vm.topThreeSectors.value), v(e.sectorTop3.pct), 'the screen\'s figure is the engine\'s observation figure');
    assert.equal(vm.topThreeSectors.display.text, '80.00%');
    /* W-42: the label names the three sectors it adds; the catch-all line is the owner's ruling of 4 Dec 2026, no default mark */
    assert.equal(vm.topThreeLabel, 'Top three sectors together (Bank, IT and Energy)');
    assert.equal(r.byId.get('lt-equity-top3'), 'Top three sectors together (Bank, IT and Energy): 80.00%');
    assert.equal(vm.sectorsNotRanked, 'Not counted among the largest sectors (the top sectors together above), though in the table and in the total: Others 15.38% (a catch-all line of the source). The source\'s catch-all sector lines ("Others", "Miscellaneous") are never ranked (the owner\'s ruling of 4 Dec 2026).');
    assert.equal(r.byId.get('lt-equity-sectors-not-ranked'), vm.sectorsNotRanked);
    /* Others stays a row of the table */
    assert.ok(vm.sectors.rows.some((x) => x.label === 'Others' && x.pct.display.text === '15.38%'));
    assert.ok(!r.text.includes('89.23%'));
  });

  test('no catch-all and no short line: no sentence, the same figure as before (the sum of the three largest)', () => {
    const scope = scopeWith(BOOK(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [{ label: 'A', pct: 40 }, { label: 'B', pct: 25 }, { label: 'C', pct: 15 }, { label: 'D', pct: 10 }] } } }));
    const { vm, r } = screen(scope);
    assert.equal(vm.topThreeSectors.display.text, '80.00%');
    assert.equal(v(vm.topThreeSectors.value), v(scope.equity.sectorTop3.pct));
    assert.equal(vm.sectorsNotRanked, null);
    assert.equal(r.byId.has('lt-equity-sectors-not-ranked'), false);
  });

  test('companies: a line that names no company and a short line stay in the table, the sentence names them; the caption says "lines"', () => {
    const scope = scopeWith(BOOK(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:alpha', label: 'Alpha Ltd.', pct: 20, marketCap: null },
      { key: 'name:beta', label: 'Beta Ltd.', pct: 10, marketCap: null }, { key: 'name:short', label: 'Short Ltd.', pct: -5, marketCap: null }] } } }));
    const { vm, r } = screen(scope);
    assert.equal(vm.companiesNotRanked, 'Left out of the top 10 companies figure the observations use (this screen lists the company lines in its table and shows no top 10 companies figure), though in the table and in the total: Others 30.00% (a line that names no company); Short Ltd. -5.00% (a line of 0 or below). Lines of 0 or below are never ranked (the owner\'s ruling of 4 Dec 2026). Leaving lines that name no company out of the ranking is a default, not yet confirmed by the owner.');
    assert.equal(r.byId.get('lt-equity-companies-not-ranked'), vm.companiesNotRanked);
    assert.ok(vm.companies.rows.some((x) => x.label === 'Others'));
    assert.ok(r.text.includes('Top 20 company lines, '));
    assert.ok(!r.text.includes('Top 20 companies'));
    assert.ok(r.text.includes('Top 10 sector lines, '));
  });

  test('only catch-all sectors: no sector is ranked; the label and the engine\'s reason say so truly (item 9)', () => {
    const scope = scopeWith(BOOK(), (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [{ label: 'Others', pct: 70 }, { label: 'Miscellaneous', pct: 30 }] } } }));
    const { vm, r } = screen(scope);
    assert.equal(vm.topThreeSectors.value.kind, 'missing');
    assert.equal(vm.topThreeLabel, 'Top sectors (no sector line is ranked)');
    assert.equal(topThreeLabel(0, 2), 'Top sectors (no sector line is ranked)');
    assert.equal(topThreeLabel(0), 'Top sectors (the scope has no sector line)');
    assert.doesNotMatch(r.text, /no holding of the scope has a sector split/);
    assert.match(vm.sectorsNotRanked!, /^Not counted among the largest sectors \(the top sectors together above\), though in the table and in the total: Others 70\.00%; Miscellaneous 30\.00% \(catch-all lines of the source\)\./);
  });
});

describe('W-39 item 9: the engine\'s reason for a top figure of a scope with only unranked lines', () => {
  test('sectors: "only catch-all sectors", never "no holding of the scope has a sector split"; no figure changes', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [{ label: 'Others', pct: 70 }, { label: 'Miscellaneous', pct: 30 }] } } }));
    for (const t of [e.sectorTop2, e.sectorTop3]) {
      assert.equal(t.n, 0);
      assert.equal(t.pct.kind, 'missing');
      const reason = t.pct.kind === 'missing' ? t.pct.reason : '';
      assert.doesNotMatch(reason, /no holding of the scope has a sector split/);
      assert.equal(reason, 'the scope\'s only sector lines are never ranked: the source\'s catch-all sectors, never ranked by the owner\'s ruling of 4 Dec 2026 ("Never rank it"): Others (70.00%), Miscellaneous (30.00%)');
    }
  });

  test('companies: only lines that name no company or are short; a scope with no sector line at all keeps its reason', () => {
    const e = equityOf([ltRow('Papa Flexi Cap Fund-Reg(G)', 1)], (x) => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [], companies: [
      { key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:short', label: 'Short Ltd.', pct: -5, marketCap: null }] } } }));
    const reason = e.top10.pct.kind === 'missing' ? e.top10.pct.reason : '';
    assert.equal(reason, 'the scope\'s only company lines are never ranked: lines that name no company, not ranked by a default awaiting the owner: Others (30.00%); lines of 0 or below, never ranked by the owner\'s ruling of 4 Dec 2026: Short Ltd. (-5.00%)');
    assert.equal(e.sectorTop3.pct.kind === 'missing' ? e.sectorTop3.pct.reason : '', 'no holding of the scope has a sector split');
  });
});
