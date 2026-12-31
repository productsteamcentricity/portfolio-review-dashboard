// covers: U-72 E-150 E-155 KI-001 Q-52 D-036
// CR-0069 (W-297): the capital gains report in section 7, through the real store and the real readers: without a report the
// section and the deck's Taxation slides are as before; with one, the harvest starts from the exemption the report leaves
// (typed over, withheld where the report does not hold the year, today's marked default for a client without a sale in it),
// the two blocks stand in their places with and without a transactions file, one entry serves the realised gains and the
// harvest, and another family's file clears all of it (KI-001). The book is tests/helpers/tax-tab-book.ts's; every figure
// is worked by hand here.
//
// THE BOOK, by hand (A, as on 30 Sep 2026, the slab rate at its marked default of 30%): Sec 198 gains 1,60,000 (Bluechip)
// + 5,000 (the ELSS lot out of its lock-in) = 1,65,000; another long term gain of 2,000 (the debt lot of 1 Mar 2023) at
// 12.5% without an exemption; 1,500 at the slab rate. With the whole exemption: (1,65,000 - 1,25,000 + 2,000) x 12.5% = 5,250
// before harvesting. A also sold 1,000 units of the Flexi Cap fund on 15 Jun 2026, bought 2 May 2024 at 50, at 150: a long
// term gain of 1,00,000, so 25,000 of the exemption is left: (1,65,000 - 25,000 + 2,000) x 12.5% = 17,750. After the losses
// (Midcap 6,000 short term: 1,500 to the slab gain, 4,500 to the long term gains; Smallcap 30,000 long term):
// (1,42,000 - 34,500) x 12.5% = 13,437.50.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { taxOfDeck, type AppState, type Store } from '../../../app/src/ui/store.ts';
import { capitalGainsOf, realisedOfReviewYear, taxTransactionsOf } from '../../../app/src/ui/cg-views.ts';
import type { TaxHarvestVM, TaxVM } from '../../../app/src/views/tax-vm.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { flow, TAB_BOOK, tabFiles, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { COSTS_MORE, FUND, ONE } from '../../helpers/plan-stages-book.ts';
import { statementBytes, toLotSpec, type KaLot } from '../../fixtures/make-cg-tax-lots.ts';
import { cgFixtures, CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';
import { lotMaker, SALE } from '../../fixtures/make-cg-sales.ts';

const xlsx = loadSheetJS();
const reportBytes = (lots: readonly KaLot[]): Uint8Array => statementBytes(lots.map(toLotSpec), xlsx);
const lot = lotMaker();
const FLEXI = lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 50, 150, { category: 'Flexi Cap Funds' });
const SOLD: TabBook = {
  book: TAB_BOOK.book,
  flows: [...TAB_BOOK.flows, flow(CLIENT_A, SALE.FLEXI, [2024, 5, 2], 'Purchase', 50, -50000), flow(CLIENT_A, SALE.FLEXI, [2026, 6, 15], 'Redemption', 150, 150000)],
};
function withReport(store: Store, lots: readonly KaLot[]): Store {
  store.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: reportBytes(lots) });
  store.dispatch({ type: 'cg-accept' });
  assert.equal(store.get().cg.stage, 'review', JSON.stringify(store.get().cg.error));
  return store;
}
const idOf = (s: AppState, label: string): string => s.review!.clients.find((c) => c.label === label)!.id;
function scopeOf(store: Store, label: string): Store { store.dispatch({ type: 'scope-picked', key: `client:${idOf(store.get(), label)}` }); return store; }
const tax = (vm: TaxVM): Extract<TaxVM, { kind: 'tax' }> => { assert.equal(vm.kind, 'tax'); return vm as Extract<TaxVM, { kind: 'tax' }>; };
const harvest = (vm: TaxVM): TaxHarvestVM => { const h = tax(vm).harvest; assert.ok(h && !('why' in h)); return h; };
const rupees = (v: { value: { kind: string; v?: number } }): number => { assert.equal(v.value.kind, 'value'); return Math.round(v.value.v! * 1e7 * 100) / 100; };

const NOT_WHOLE = 'the report does not hold the whole year: the transactions file has a sale it leaves out, or more units of one, or the gain of a row is not known';

describe('without the report', () => {
  test('section 7 and the deck\u2019s slides are as before: no block, and the same view-model as before a report was loaded and removed', () => {
    const store = tabStore(SOLD);
    const before = taxOfDeck(store.get());
    assert.equal(capitalGainsOf(store.get(), null), null);
    assert.equal(realisedOfReviewYear(store.get(), null), null);
    assert.equal(taxTransactionsOf(store.get(), null), null);
    store.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: reportBytes([FLEXI]) });
    assert.deepEqual([capitalGainsOf(store.get(), null), taxOfDeck(store.get())], [null, before], 'read, not accepted: in use nowhere');
    store.dispatch({ type: 'cg-accept' });
    assert.notDeepEqual(taxOfDeck(store.get()), before);
    store.dispatch({ type: 'cg-remove' });
    assert.deepEqual([capitalGainsOf(store.get(), null), taxOfDeck(store.get())], [null, before]);
    assert.ok(!JSON.stringify(before).includes('capital gains report'));
    // what each entry serves, as it is without a report: the plan's tax reads the two of the harvest, and the surcharge rate alone
    assert.ok(harvest(before).assumptionNote.startsWith('Assumptions set by the analyst for each client. The slab rate and the exemption serve this harvest and the tax of the rebalancing plan, the surcharge rate the plan\u2019s tax alone. In the harvest and the plan the slab rate, 0 to 30% before surcharge and cess, only orders the set-off: slab-rate gains get no tax figure there.'), harvest(before).assumptionNote);
    assert.equal(rupees(harvest(taxOfDeck(scopeOf(store, CLIENT_A).get())).kpis.before), 5250);
  });
});

describe('the harvest starts from the exemption the report leaves', () => {
  const store = withReport(tabStore(SOLD), [FLEXI]);
  test('A has used 1,00,000 of it: 17,750 before harvesting and 13,437.50 after, by hand', () => {
    const h = harvest(taxOfDeck(scopeOf(store, CLIENT_A).get()));
    const [a] = h.assumptions;
    assert.deepEqual([a!.used, a!.usedFrom, a!.usedDefault, rupees(a!.left)], [100000, 'from the capital gains report', false, 25000]);
    assert.deepEqual([rupees(h.kpis.before), rupees(h.kpis.after)], [17750, 13437.5]);
    assert.equal(h.exemptionRow!.sub, '\u20b91,25,000 a year less \u20b91,00,000 already used, from the capital gains report');
    assert.match(h.deckNotes[0]!, /slab rate 30% \(assumed\), Sec 198 exemption already used this tax year \u20b91,00,000 \(from the capital gains report\)/);
  });
  test('an exemption used with paise: the box holds it to the paisa and a sentence prints whole rupees; an entry stays as typed (V-262)', () => {
    // 100 units bought at 97.531 and sold at 100: 10,000 less 9,753.10 is 246.90, which binary fractions make 246.89999999999964
    const book: TabBook = { book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, flow(CLIENT_A, SALE.FLEXI, [2024, 5, 2], 'Purchase', 97.531, -9753.1), flow(CLIENT_A, SALE.FLEXI, [2026, 6, 15], 'Redemption', 100, 10000)] };
    const s = scopeOf(withReport(tabStore(book), [lot(SALE.FLEXI, [2026, 6, 15], 100, [2024, 5, 2], 97.531, 100, { category: 'Flexi Cap Funds' })]), CLIENT_A);
    let h = harvest(taxOfDeck(s.get()));
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedFrom], [246.9, 'from the capital gains report']);
    assert.equal(h.exemptionRow!.sub, '\u20b91,25,000 a year less \u20b9247 already used, from the capital gains report');
    assert.match(h.deckNotes[0]!, /already used this tax year \u20b9247 \(from the capital gains report\)/);
    s.dispatch({ type: 'tax-choice', choice: { ...s.get().tax, used: { [`client:${idOf(s.get(), CLIENT_A)}`]: 246.9 } } });
    h = harvest(taxOfDeck(s.get()));
    assert.equal(h.exemptionRow!.sub, '\u20b91,25,000 a year less \u20b9246.9 already used');
  });
  test('B sold nothing in the report: the marked default stands, and the note says so', () => {
    const h = harvest(taxOfDeck(scopeOf(store, CLIENT_B).get()));
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedDefault, 'usedFrom' in h.assumptions[0]!], [0, true, false]);
    assert.match(h.assumptionNote, /read from the capital gains report\. Type over it where gains that are not in the report used more of it\./);
    assert.match(h.assumptionNote, /a client without a sale this year in either file with the whole exemption unused\.$/);
    assert.ok(h.assumptionNote.startsWith('Assumptions set by the analyst for each client. The slab rate and the exemption serve this harvest and the tax of the rebalancing plan, the surcharge rate the plan\u2019s tax; both rates also serve the tax on the gains already realised. In the harvest and the plan the slab rate,'), h.assumptionNote);
  });
  test('what the analyst types stands over the report; cleared, the report\u2019s figure is back', () => {
    const key = `client:${idOf(store.get(), CLIENT_A)}`;
    scopeOf(store, CLIENT_A);
    store.dispatch({ type: 'tax-choice', choice: { ...store.get().tax, used: { [key]: 120000 } } });
    let a = harvest(taxOfDeck(store.get())).assumptions[0]!;
    assert.deepEqual([a.used, a.usedDefault, 'usedFrom' in a, rupees(a.left)], [120000, false, false, 5000]);
    store.dispatch({ type: 'tax-choice', choice: { ...store.get().tax, used: {} } });
    a = harvest(taxOfDeck(store.get())).assumptions[0]!;
    assert.deepEqual([a.used, a.usedFrom], [100000, 'from the capital gains report']);
  });
  test('the transactions file has a sale of A that the report leaves out: the exemption used is not known, so none is applied and it says why', () => {
    const more: TabBook = { book: SOLD.book, flows: [...SOLD.flows, flow(CLIENT_A, SALE.LARGE, [2024, 5, 2], 'Purchase', 100, -10000), flow(CLIENT_A, SALE.LARGE, [2026, 7, 1], 'Redemption', 150, 15000)] };
    const s = scopeOf(withReport(tabStore(more), [FLEXI]), CLIENT_A);
    const h = harvest(taxOfDeck(s.get()));
    const why = NOT_WHOLE;
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedDefault, h.assumptions[0]!.usedNote, h.exemptionRow!.sub, h.exemptionLine], [null, false, why, why, null]);
    assert.ok(h.warnings.includes(`exemption not applied: ${why}.`), h.warnings.join(' | '));
    // no exemption: (1,65,000 + 2,000) x 12.5%
    assert.equal(rupees(h.kpis.before), 20875);
    // and beside the realised gains, on the screen, in the workbook and for a slide
    const said = '1 sale of Sample Client A is only in the transactions file: its gain is not in these figures.';
    assert.deepEqual([capitalGainsOf(s.get(), null)!.realised.lines[0], realisedOfReviewYear(s.get(), null)!.lines[0]], [said, said]);
    assert.ok(!capitalGainsOf(scopeOf(s, CLIENT_B).get(), null)!.realised.lines.some((x) => x.includes('transactions file')), 'not said to another investor');
  });
  test('no PAN-shaped text reaches what section 7, the deck and the state hold of a report that carried them', () => {
    const s = tabStore(SOLD);
    s.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: cgFixtures(xlsx).find((f) => f.id === 'cg-statement')!.bytes });
    s.dispatch({ type: 'cg-accept' });
    const cg = s.get().cg.loaded!.cg;
    assert.ok(cg.pan.tags + cg.pan.tokens + cg.pan.footerTokens > 0, 'the file had them');
    assert.doesNotMatch(JSON.stringify([s.get().cg, taxOfDeck(s.get()), capitalGainsOf(s.get(), null)]), /(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])/i);
  });
  test('nor does the check print one that a cell of the transactions file holds, beside a name or in a scheme', () => {
    // the reader of that file keeps its cells as they stand; an investor who is not of the review is named as the file spells the name
    const token = ['ABCPE', '1234', 'F'].join('');
    const sale = (client: string, scheme: string): TabBook['flows'][number] => flow(client, scheme, [2026, 7, 1], 'Redemption', 20, 2000);
    const s = withReport(tabStore({ book: TAB_BOOK.book, flows: [...SOLD.flows, sale(`Sample Client Y [PAN: ${token}]`, SALE.MID), sale(`Sample Client Z ${token}`, SALE.MID), sale(CLIENT_A, `${SALE.CONTRA} ${token}`)] }), [FLEXI]);
    const { check } = capitalGainsOf(s.get(), null)!;
    assert.equal(check.kind, 'check');
    const names = (check as Extract<typeof check, { kind: 'check' }>).look.map((r) => [r.investor, r.scheme]);
    assert.deepEqual(names, [[CLIENT_A, `${SALE.CONTRA} [PAN removed]`], ['Sample Client Y', SALE.MID], ['Sample Client Z [PAN removed]', SALE.MID]]);
    for (const x of [capitalGainsOf(s.get(), null), taxTransactionsOf(s.get(), null)]) assert.ok(!JSON.stringify(x).includes(token));
  });
  test('a report of last year only: the harvest is as without it, and the block shows last year and says so', () => {
    const last = { ...FLEXI, sell: [2025, 12, 10] as const, buy: [2023, 5, 2] as const };
    const s = scopeOf(withReport(tabStore(TAB_BOOK), [last]), CLIENT_A);
    const h = harvest(taxOfDeck(s.get()));
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedDefault, rupees(h.kpis.before)], [0, true, 5250]);
    const v = capitalGainsOf(s.get(), null)!;
    assert.deepEqual([v.realised.period, v.realised.year.own, v.check.period], ['FY 2025-26', false, 'FY 2025-26']);
    assert.equal(v.realised.year.note, 'The report holds no sale in Tax year 2026-27, the year of this review: FY 2025-26, the last year it covers, is shown.');
    assert.equal(realisedOfReviewYear(s.get(), null), null, 'a slide never shows another year\u2019s gains as this year\u2019s');
  });
});

describe('a year the report does not hold whole: no exemption is applied (V-262)', () => {
  const DIRECT = SALE.FLEXI.replace('Regular', 'Direct');
  const bought = (rupees: number, scheme: string = SALE.FLEXI, client = CLIENT_A) => flow(client, scheme, [2024, 5, 2], 'Purchase', 50, -rupees);
  const sold = (day: readonly [number, number, number], rupees: number, scheme: string = SALE.FLEXI, client = CLIENT_A) => flow(client, scheme, day, 'Redemption', 150, rupees);
  const of = (client: string, ...flows: TabBook['flows']): TaxHarvestVM =>
    harvest(taxOfDeck(scopeOf(withReport(tabStore({ book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, ...flows] }), [FLEXI]), client).get()));
  const figures = (h: TaxHarvestVM) => [h.assumptions[0]!.used, h.assumptions[0]!.usedNote, rupees(h.kpis.before), rupees(h.kpis.after)];
  // the report holds 1,000 units sold on 15 Jun. No exemption: (1,65,000 + 2,000) x 12.5% = 20,875; after (1,67,000 - 34,500) x 12.5% = 16,562.50
  const NONE = [null, NOT_WHOLE, 20875, 16562.5];
  test('one scheme sold twice, one of the sales missing', () => {
    assert.deepEqual(figures(of(CLIENT_A, bought(75000), sold([2026, 6, 15], 150000), sold([2026, 8, 20], 75000))), NONE);
  });
  test('one day with fewer units in the report than in the file', () => {
    assert.deepEqual(figures(of(CLIENT_A, bought(75000), sold([2026, 6, 15], 225000))), NONE);
  });
  test('the Direct plan sold, and the Regular plan in the report', () => {
    assert.deepEqual(figures(of(CLIENT_A, bought(50000, DIRECT), sold([2026, 6, 15], 150000, DIRECT))), NONE);
  });
  test('perhaps the same sale under another date: the report\u2019s exemption stands', () => {
    assert.deepEqual(figures(of(CLIENT_A, bought(50000), sold([2026, 6, 16], 150000))), [100000, '', 17750, 13437.5]);
  });
  test('the scheme renamed, the sale in both files under its two names: the report\u2019s exemption stands, and its gain is not said to be missing (V-262, F16)', () => {
    const renamed = 'Specimen Allocator Fund - Regular Plan - Growth', flows = [bought(50000, renamed), sold([2026, 6, 15], 150000, renamed)];
    assert.deepEqual(figures(of(CLIENT_A, ...flows)), [100000, '', 17750, 13437.5]);
    // a second sale of it, which the report has under no name
    assert.deepEqual(figures(of(CLIENT_A, ...flows, bought(25000, renamed), sold([2026, 8, 20], 75000, renamed))), NONE);
    assert.equal(capitalGainsOf(withReport(tabStore({ book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, ...flows] }), [FLEXI]).get(), null)!.realised.lines[0],
      '1 sale of Sample Client A in the transactions file is perhaps one that the report has under another name: if it is another sale, its gain is not in these figures.');
  });
  test('beside the realised gains, the same in words: units more in the file; perhaps the same sale under another date', () => {
    const first = (...flows: TabBook['flows']): string => capitalGainsOf(withReport(tabStore({ book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, ...flows] }), [FLEXI]).get(), null)!.realised.lines[0]!;
    assert.equal(first(bought(75000), sold([2026, 6, 15], 225000)), '1 sale of Sample Client A has more units in the transactions file than in the report: the gain on the rest is not in these figures.');
    assert.equal(first(bought(50000), sold([2026, 6, 16], 150000)),
      '1 sale of Sample Client A in the transactions file is perhaps one that the report has under another date: if it is another sale, its gain is not in these figures.');
  });
  test('an investor with a sale in the file and none in the report', () => {
    const h = of(CLIENT_B, bought(50000), sold([2026, 6, 15], 150000), bought(5000, SALE.FLEXI, CLIENT_B), sold([2026, 7, 1], 15000, SALE.FLEXI, CLIENT_B));
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedDefault, h.assumptions[0]!.usedNote], [null, false, NOT_WHOLE]);
  });
});

describe('the losses already realised in the harvest (D502), and what its slide says (V-262)', () => {
  const losing = (units: number, buy: readonly [number, number, number], from: number, to: number): KaLot => lot(SALE.FLEXI, [2026, 6, 15], units, buy, from, to, { category: 'Flexi Cap Funds' });
  const start = 'Losses already realised this year and left after set-off, from the capital gains report: Sample Client A, ';
  const store = (lots: readonly KaLot[], flows: TabBook['flows']): Store => withReport(tabStore({ book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, ...flows] }), lots);
  test('a long term loss of 3,00,000 is left: said beside the table and on the slide, for A and the family, not for B', () => {
    // 3,000 units bought at 150, sold at 50. It takes the long term gains whole, 1,65,000 + 2,000, before the exemption: nothing is left to
    // tax before a holding is harvested, so nothing is saved; 1,33,000 of the loss finds no gain here. B holds no such loss and is as before
    const s = store([losing(3000, [2024, 5, 2], 150, 50)], [flow(CLIENT_A, SALE.FLEXI, [2024, 5, 2], 'Purchase', 150, -450000), flow(CLIENT_A, SALE.FLEXI, [2026, 6, 15], 'Redemption', 50, 150000)]);
    const said = `${start}\u20b93,00,000 long term. They are set off first, so the tax before harvesting already counts them. No gain here for Sample Client A, \u20b91,33,000 long term: it can be carried forward for up to eight tax years, when the return is filed by the due date, and is in no figure here.`;
    const family = harvest(taxOfDeck(s.get()));
    assert.deepEqual([family.warnings[0], family.deckNotes[1]], [said, said]);
    const a = harvest(taxOfDeck(scopeOf(s, CLIENT_A).get()));
    assert.deepEqual([a.warnings[0], a.deckNotes[1], a.assumptions[0]!.used, rupees(a.kpis.before), rupees(a.kpis.after)], [said, said, 0, 0, 0]);
    const b = harvest(taxOfDeck(scopeOf(s, CLIENT_B).get()));
    assert.ok(![...b.warnings, ...b.deckNotes].some((x) => x.includes('already realised this year')));
  });
  test('a short term loss that the slab-rate gains take whole lowers no tax shown', () => {
    // 100 units bought 2 Feb 2026 at 60, sold at 50: 1,000 against the 1,500 of gains at the slab rate, which have no tax figure
    const s = store([losing(100, [2026, 2, 2], 60, 50)], [flow(CLIENT_A, SALE.FLEXI, [2026, 2, 2], 'Purchase', 60, -6000), flow(CLIENT_A, SALE.FLEXI, [2026, 6, 15], 'Redemption', 50, 5000)]);
    const h = harvest(taxOfDeck(scopeOf(s, CLIENT_A).get()));
    assert.equal(h.deckNotes[1], `${start}\u20b91,000 short term. They are set off first, so the tax before harvesting already counts them.`);
    assert.equal(rupees(h.kpis.before), 5250);
  });
  test('a loss of the holdings that could meet a gain already realised is not said to have no use this year', () => {
    // One holds a fund 5,00,000 under its cost, bought in January 2026, and a liquid fund with a gain of 1,00,000 at the slab rate: 4,00,000 of the loss finds no
    // gain among the holdings. Realised in June: 2,00,000 long term, of which 75,000 is still taxed above the exemption
    const book: TabBook = { book: COSTS_MORE.book.filter((r) => r.name !== FUND.flexi), flows: COSTS_MORE.flows.filter((f) => !f.includes(FUND.flexi)) };
    const gain = lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 5000, 5200, { category: 'Flexi Cap Funds', client: ONE });
    const plain = harvest(taxOfDeck(tabStore(book).get())), h = harvest(taxOfDeck(withReport(tabStore(book), [gain]).get()));
    for (const [x, none, left] of [[plain, 'cannot be set off this year', 'It can be carried forward for up to eight tax years'], [h, 'of losses find no gain among the holdings', 'What is left of them at the end of the year can be carried forward for up to eight tax years']] as const) {
      for (const list of [x.warnings, x.deckNotes]) assert.equal(list.filter((t) => t.includes(none) && t.includes(left)).length, 1, list.join(' | '));
    }
    assert.ok(![...h.warnings, ...h.deckNotes].some((t) => t.includes('cannot be set off this year')));
    const booked = 'Losses of the holdings that find no gain here could be set against gains already realised this year, from the capital gains report: the gains still taxed would fall by up to \u20b975,000 for Sample Investor One. The tax this would save is in no figure here.';
    assert.deepEqual([h.warnings.includes(booked), h.deckNotes.includes(booked)], [true, true]);
  });
  test('a gain leaves no such loss, and nothing is said', () => {
    const h = harvest(taxOfDeck(withReport(tabStore(SOLD), [FLEXI]).get()));
    assert.ok(![...h.warnings, ...h.deckNotes].some((x) => x.includes('already realised this year')));
  });
  test('the slide says that the exemption used is not known, never what the analyst should do; the screen does', () => {
    const slab = [FLEXI, lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 10, 12, { asset: 'Debt', category: 'Corporate Bond Funds' }), losing(100, [2026, 2, 2], 60, 50)];
    for (const [lots, todo] of [[[FLEXI, FLEXI], 'say in section 1 how to count them'], [slab, 'type it with the gains already realised']] as const) {
      const h = harvest(taxOfDeck(scopeOf(withReport(tabStore(SOLD), lots), CLIENT_A).get()));
      assert.ok(h.warnings.some((x) => x.startsWith('exemption not applied: ') && x.includes(todo)), h.warnings.join(' | '));
      assert.ok(h.deckNotes.includes('exemption not applied: the exemption used this year is not known from the capital gains report.'), h.deckNotes.join(' | '));
      assert.doesNotMatch(h.deckNotes.join(' '), /section \d|\btype it\b|\bsay in\b/);
    }
  });
  test('one reason for several investors is said once, with their names, on the slide and beside the table (V-262, F9)', () => {
    // each of the two sold 1,000 units on 15 Jun in the report, and 500 more on 20 Aug in the transactions file alone
    const flows = [CLIENT_A, CLIENT_B].flatMap((c) => [flow(c, SALE.FLEXI, [2024, 5, 2], 'Purchase', 50, -75000), flow(c, SALE.FLEXI, [2026, 6, 15], 'Redemption', 150, 150000), flow(c, SALE.FLEXI, [2026, 8, 20], 'Redemption', 150, 75000)]);
    const h = harvest(taxOfDeck(store([FLEXI, lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 50, 150, { category: 'Flexi Cap Funds', client: CLIENT_B })], flows).get()));
    const said = (list: readonly string[]): string[] => list.filter((x) => x.includes('exemption not applied'));
    assert.deepEqual([said(h.warnings), said(h.deckNotes)], [[`Sample Client A and Sample Client B: exemption not applied: ${NOT_WHOLE}.`],
      ['Sample Client A and Sample Client B: exemption not applied: the exemption used this year is not known from the capital gains report.']]);
  });
});

describe('section 7, drawn with its hooks', async () => {
  type VNode = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
  const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'cg-slot-entry.tsx'))) as { options: Record<string, unknown>; h: (...a: unknown[]) => unknown; S7Taxation: unknown };
  const tree = (store: Store): unknown => mod.h(mod.S7Taxation, { state: store.get(), store });
  const groups = (store: Store): string[] => { const { byId } = render(tree(store), mod.options); return [...byId.keys()].filter((k) => k.startsWith('group-') && !k.endsWith('-heading')); };
  const begin = mod.options['__r'] as (v: unknown) => void;
  function elements(store: Store): VNode[] {
    const out: VNode[] = [];
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n === null || typeof n !== 'object') return;
      const v = n as VNode;
      if (typeof v.type === 'function') { begin({ __c: { __h: [], props: v.props, setState: () => undefined } }); walk((v.type as (p: unknown) => unknown)(v.props)); return; }
      out.push(v);
      walk(v.props.children);
    };
    walk(tree(store));
    return out;
  }
  const named = (store: Store, label: string): VNode => { const e = elements(store).find((x) => x.props['aria-label'] === label); assert.ok(e, label); return e; };
  const type = (store: Store, label: string, value: string): void => (named(store, label).props['onChange'] as (e: unknown) => void)({ currentTarget: { value } });

  test('the realised gains stand before the harvest and the check after it; nothing new without the report', () => {
    const plain = ['group-tax', 'group-tax-holdings', 'group-tax-classes', 'group-tax-totals', 'group-tax-harvest'];
    const store = tabStore(SOLD);
    assert.deepEqual(groups(store), plain);
    withReport(store, [FLEXI]);
    assert.deepEqual(groups(store), ['group-tax', 'group-tax-holdings', 'group-tax-classes', 'group-tax-totals', 'group-cg-realised', 'group-tax-harvest', 'group-cg-sales']);
    const { text, byId } = render(tree(store), mod.options);
    assert.equal(byId.get('cg-realised-line'), 'Net gain of \u20b91,00,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b90.');
    assert.equal(byId.get('cg-sales-line'), 'The one sale agrees.');
    assert.match(text, /\(from the capital gains report\)/);
    assert.doesNotMatch(text, /No investor named/, 'an investor the analyst typed no name for keeps the base file\u2019s');
    assert.doesNotMatch(text, /\((?:Q|PD|KI|OD)-\d+\)|undefined|NaN/);
  });
  test('without a transactions file both blocks stand under the sentence that asks for it', () => {
    const store = tabStore(SOLD);
    store.dispatch({ type: 'irr-remove' });
    withReport(store, [FLEXI]);
    assert.deepEqual(groups(store), ['group-tax', 'group-cg-realised', 'group-cg-sales']);
    assert.match(render(tree(store), mod.options).byId.get('cg-sales-line')!, /^The report holds 1 sale in Tax year 2026-27/);
    scopeOf(store, CLIENT_A);
    assert.equal(groups(store).length, 3);
  });
  test('without a report one line says where to load it, on the screen only; it goes with the report and at an adviser\u2019s scope (V-262)', () => {
    const said = 'For the gains already realised this year, with their tax, and a check of the year\u2019s sales, load and accept the capital gains report in section 1 (Uploads and inputs).';
    const where = (s: Store): string | undefined => render(tree(s), mod.options).byId.get('cg-where');
    const store = tabStore(SOLD);
    assert.equal(where(store), said);
    assert.equal(elements(store).filter((e) => e.type === 'a' && e.props['href'] === '#uploads').length, 1, 'it leads there');
    assert.ok(!JSON.stringify(taxOfDeck(store.get())).includes('capital gains report'), 'no slide says it');
    store.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: reportBytes([FLEXI]) });
    assert.equal(where(store), said, 'read is not accepted');
    store.dispatch({ type: 'cg-accept' });
    assert.equal(where(store), undefined);
    const bare = tabStore(SOLD);
    bare.dispatch({ type: 'scope-picked', key: `advisor:${bare.get().review!.distributors[0]!.id}` });
    assert.equal(where(bare), undefined, 'tax is not worked out for an adviser');
    bare.dispatch({ type: 'irr-remove' });
    assert.equal(where(bare), said, 'also where the section asks for the transactions file');
  });
  test('with a report two links stand in the same place, to its two blocks further down, the second with what the check found (V-262, F15)', () => {
    const line = (s: Store): string | undefined => render(tree(s), mod.options).byId.get('cg-links');
    const to = (s: Store): unknown[] => elements(s).filter((e) => e.type === 'a' && String(e.props['href']).startsWith('#group-')).map((e) => String(e.props['href']).slice(1));
    const store = tabStore(SOLD);
    assert.deepEqual([line(store), to(store)], [undefined, []]);
    withReport(store, [FLEXI]);
    assert.equal(line(store), 'From the capital gains report, further down: Gains already realised this year and Check of the year\u2019s sales (the one sale agrees).');
    assert.deepEqual(to(store), ['group-cg-realised', 'group-cg-sales']);
    for (const id of to(store)) assert.ok(groups(store).includes(id as string), `${String(id)}: the block it leads to stands there`);
    // the file has a second sale of A that the report leaves out
    const more: TabBook = { book: SOLD.book, flows: [...SOLD.flows, flow(CLIENT_A, SALE.FLEXI, [2024, 5, 3], 'Purchase', 50, -5000), flow(CLIENT_A, SALE.FLEXI, [2026, 8, 20], 'Redemption', 150, 15000)] };
    assert.match(line(withReport(tabStore(more), [FLEXI])) ?? '', /Check of the year\u2019s sales \(1 of 2 does not agree\)\.$/);
    // without a transactions file nothing is checked, and both blocks stand there; at an adviser's scope neither does
    store.dispatch({ type: 'irr-remove' });
    withReport(store, [FLEXI]);
    assert.deepEqual([line(store), to(store)], ['From the capital gains report, further down: Gains already realised this year and Check of the year\u2019s sales.', ['group-cg-realised', 'group-cg-sales']]);
    store.dispatch({ type: 'scope-picked', key: `advisor:${store.get().review!.distributors[0]!.id}` });
    assert.deepEqual([line(store), to(store)], [undefined, []]);
    // a report of last year only: the block shows that year, and the link names it
    const last = withReport(tabStore(TAB_BOOK), [{ ...FLEXI, sell: [2025, 12, 10] as const, buy: [2023, 5, 2] as const }]);
    assert.match(line(last) ?? '', /^From the capital gains report, further down: Gains already realised in FY 2025-26 and Check of the year\u2019s sales/);
  });
  test('rows that do not add up to the report\u2019s own totals: said with the realised gains too, not in section 1 alone (V-262)', () => {
    const store = tabStore(SOLD);
    store.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: cgFixtures(xlsx).find((f) => f.id === 'cg-statement-footer-mismatch')!.bytes });
    store.dispatch({ type: 'cg-accept' });
    assert.match(render(tree(store), mod.options).byId.get('cg-totals-off') ?? '',
      /^The rows do not add up to the report\u2019s own totals \(row \d+\)\. "Sell Amount": the rows add up to Rs [\d,.]+, .*a difference of Rs 100\.00\. .*The figures here are those of the rows\.$/);
    assert.equal(render(tree(withReport(tabStore(SOLD), [FLEXI])), mod.options).byId.get('cg-totals-off'), undefined, 'nothing where they add up');
  });
  test('one entry, two places: a slab rate typed with the realised gains is the harvest\u2019s, no longer a default', () => {
    // A sold a debt fund bought from 1 Apr 2023: 1,000 units at 10, sold at 12: 2,000 at the slab rate
    const bond = lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 10, 12, { asset: 'Debt', category: 'Corporate Bond Funds' });
    const store = withReport(tabStore(SOLD), [FLEXI, bond]);
    type(store, 'Slab rate on the realised gains of Sample Client A', '20');
    const key = `client:${idOf(store.get(), CLIENT_A)}`;
    assert.deepEqual(store.get().tax.slab, { [key]: 20 });
    const a = harvest(taxOfDeck(store.get())).assumptions.find((x) => x.client === CLIENT_A)!;
    assert.deepEqual([a.slab, a.slabDefault], [20, false]);
    // 2,000 at 20% = 400; cess 16
    assert.equal(render(tree(store), mod.options).byId.get('cg-realised-line'), 'Net gain of \u20b91,02,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b9416, before surcharge.');
    type(store, 'Surcharge rate on the realised gains of Sample Client A', '10%');
    // surcharge 40, cess 4% of 440 = 17.60: 457.60
    assert.equal(render(tree(store), mod.options).byId.get('cg-realised-line'), 'Net gain of \u20b91,02,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b9458.');
    type(store, 'Slab rate of Sample Client A', ''); // the harvest's box: the same entry
    assert.deepEqual(store.get().tax.slab, {});
  });
  test('a year picked in one block is the year of both', () => {
    const last = lot(SALE.VALUE, [2025, 12, 10], 1000, [2022, 5, 2], 50, 250, { category: 'Value Funds' });
    const store = withReport(tabStore(SOLD), [FLEXI, last]);
    const chip = elements(store).filter((e) => e.type === 'button' && e.props['aria-pressed'] === 'false' && String((e.props.children as unknown)) === 'FY 2025-26');
    assert.equal(chip.length, 2, 'one in each block');
    (chip[0]!.props['onClick'] as () => void)();
    assert.equal(store.get().cg.year, 2025);
    const v = capitalGainsOf(store.get(), null)!;
    assert.deepEqual([v.realised.period, v.check.period, realisedOfReviewYear(store.get(), null)!.period], ['FY 2025-26', 'FY 2025-26', 'Tax year 2026-27, to 30 Sep 2026']);
  });
  test('an adviser\u2019s scope shows neither block', () => {
    const store = withReport(tabStore(SOLD), [FLEXI]);
    const adviser = store.get().review!.distributors[0];
    assert.ok(adviser);
    store.dispatch({ type: 'scope-picked', key: `advisor:${adviser.id}` });
    assert.deepEqual([store.get().scopeKey, groups(store), capitalGainsOf(store.get(), null)], [`advisor:${adviser.id}`, ['group-tax'], null]);
  });
  test('KI-001: another family\u2019s base file clears the report, its entries and its two blocks', () => {
    const store = withReport(tabStore(SOLD), [FLEXI]);
    type(store, 'Exemption already used by Sample Client A', '90000');
    store.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: tabFiles({ ...TAB_BOOK, book: TAB_BOOK.book.map((r) => ({ ...r, client: `Other ${r.client}` })) }).base });
    store.dispatch({ type: 'accept' });
    assert.equal(capitalGainsOf(store.get(), null), null);
    assert.deepEqual([store.get().tax.used, store.get().tax.report ?? null, store.get().cg.year], [{}, null, null]);
    assert.deepEqual(groups(store), ['group-tax']);
    assert.doesNotMatch(render(tree(store), mod.options).text, /Flexi|from the capital gains report/);
  });
});
