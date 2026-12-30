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
    assert.match(harvest(before).assumptionNote, /^Assumptions for this harvest, set by the analyst for each client; they change only the harvest\. The slab rate, 0 to 30%/);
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
  test('B sold nothing in the report: the marked default stands, and the note says so', () => {
    const h = harvest(taxOfDeck(scopeOf(store, CLIENT_B).get()));
    assert.deepEqual([h.assumptions[0]!.used, h.assumptions[0]!.usedDefault, 'usedFrom' in h.assumptions[0]!], [0, true, false]);
    assert.match(h.assumptionNote, /read from the capital gains report\. Type over it where gains that are not in the report used more of it\./);
    assert.match(h.assumptionNote, /a client without a sale in the report with the whole exemption unused\.$/);
    assert.match(h.assumptionNote, /^Assumptions for this harvest, set by the analyst for each client; a slab rate typed here also serves the gains already realised, and the exemption changes only the harvest\. The slab rate, 0 to 30%/);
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
    const why = 'the report does not hold the whole year: the transactions file has a sale it leaves out, or the gain of a row is not known';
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
    assert.doesNotMatch(render(tree(store), mod.options).text, /Flexi|capital gains report/);
  });
});
