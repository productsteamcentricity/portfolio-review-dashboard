// covers: AC-20
// CR-0065: no slide stops the deck. The emptiest reviews there are: ONE holding (a fund the reference data does not know, a known equity
// fund, a known debt fund, a share, a PMS, a bond), the base file alone (no returns file, no transactions), and the emptiest plans: the
// holding sold whole into a fund typed in by name, or new money into such a fund. Every slide the analyst can tick is ticked. The deck is
// made each time. Post-Rebalancing Portfolio Analytics has then no figure to show (the number of mutual funds is not on record, no
// fund has a weighted figure): it is left out and the picker says why; where a figure is known it is drawn, without the tile that has
// none. The page itself draws whatever it is given: without a tile it has no strip, and its tables stand at the top.
// Every name, amount and return is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOf } from './sheet-deck.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { layoutFindings } from '../../acceptance/deck-acceptance-checks.ts';
import { checkSlide } from '../../helpers/deck-checks.ts';
import { buyListed, deckOfBook, exchange, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { Store } from '../../../app/src/ui/store.ts';
import { newAdditionInput, worksheetVM } from '../../../app/src/views/worksheet-vm.ts';
import { R_C54_NOW_NONE, R_C54_POST_NONE } from '../../../app/src/views/deck-picker-vm.ts';
import { WEIGHTED_METRICS, type AnalyticsFund, type AnalyticsRow, type AnalyticsSide, type WeightedFigures, type WeightedMetric } from '../../../app/src/views/weighted-analytics.ts';
import { C54_POST_ID, C54_PRE_ID, c54Empty, c54Tiles, FUNDS_NOT_KNOWN, renderC54, type C54Input } from '../../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';
import { CONTENT_AREA } from '../../../app/src/exports/pptx/fit.ts';
import type { Slide, Table } from '../../helpers/slide-inventory.ts';

const LAKH = 100_000;
const one = (name: string, cat: string, over: Partial<BookRow> = {}): DeckBook => ({
  id: 'small', title: `one holding: ${name}`, holdings: 1, members: 1, distributors: 1,
  book: [{ client: 'Sample Member One', name, cat, asset: 'Equity', folio: 'DE-1', amc: 'Sample Mutual Fund', product: 'Mutual Funds', dist: 'Centricity', units: 941, invested: 16 * LAKH, mv: 20 * LAKH, xirr: 11.2, bmxirr: 11.9, days: 760, purchase: [2024, 5, 13], ...over }],
});
const BOOKS: ReadonlyArray<readonly [string, DeckBook]> = [
  ['a fund the reference data does not know', one('Sample Opportunities Fund', 'Large Cap Fund')],
  ['a known equity fund', one('Axis Large Cap Fund-Reg(G)', 'Large Cap Fund', { amc: 'Axis' })],
  ['a known debt fund', one('Axis Liquid Fund-Reg(G)', 'Liquid Fund', { asset: 'Debt', amc: 'Axis' })],
  ['a share', one('Sample Industries Ltd', 'Direct Equity', { product: 'Direct Equity', amc: '' })],
  ['a PMS', one('Sample Growth Strategy', 'PMS', { product: 'PMS', units: null, amc: '' })],
  ['a bond', one('Sample Finance NCD 2031', 'NCD', { product: 'NCD', asset: 'Debt', amc: '' })],
];
const TYPED = 'Sample Typed Fund';
/** CR-0065 (review V-258): the books that hold no mutual fund and of which no figure of Portfolio Analytics is known: a page of dashes.
 * The share is one the reference data does not know, so its overlap with the index is not known either. */
const NOW_NONE: ReadonlySet<string> = new Set(['a share', 'a PMS', 'a bond']);
const held = (store: Store): string => { const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() }); if (vm.kind !== 'review') throw new Error('no review'); return vm.entries[0]!.name; };
/** The one holding sold whole into a fund typed in by name. */
const soldInto = (store: Store): void => exchange(held(store), TYPED, true)(store);
/** New money, Rs 5 Lakh, into a fund typed in by name: the holding stays. */
const boughtNew = (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  store.dispatch({ type: 'plan-row-add', row: { ...newAdditionInput({ kind: 'typed', name: TYPED }, vm.clients[0]!.value), add: { basis: 'amount', paise: 5 * LAKH * 100 } } as never });
};
const deck = (b: DeckBook, plan: (store: Store) => void): Promise<BookDeck> => deckOfBook(b, { profile: 1, toggles: true, rebalance: plan });
const slideOf = (d: BookDeck, id: string) => d.plan.manifest.slides.find((s) => s.id === id)!;
const entryOf = (d: BookDeck, id: string) => d.plan.picker.groups.flatMap((g) => g.entries).find((e) => e.id === id)!;
/** Every slide of the plan is in the file, or the plan says why it is not. */
function accounted(d: BookDeck, what: string): void {
  assert.ok(d.inv.slides.length > 0 && d.inv.slides.length === d.ofSlide.length, `${what}: a deck`);
  for (const s of d.plan.manifest.slides) {
    if (d.ofSlide.includes(s.id)) continue;
    assert.ok(!s.dataPresent || !s.built, `${what}: ${s.id} has its data and is not in the deck`);
    assert.ok(s.reason !== null && s.reason.trim() !== '', `${what}: ${s.id} is absent without a reason`);
  }
}

describe('a plan into a fund typed by name, on a book of one holding: the deck is made', () => {
  for (const [what, b] of BOOKS) {
    test(`${what}, sold whole into the typed fund: no figure after the plan, so that page is left out and the picker says why`, async () => {
      const d = await deck(b, soldInto);
      accounted(d, what);
      // a book with a mutual fund has its number of funds before the plan; one without (and without a figure) has no page there; after the plan nothing of the page is known
      assert.deepEqual(['C-27', 'C-55', 'C-28'].filter((id) => !d.ofSlide.includes(id)), [], what);
      assert.equal(d.ofSlide.includes(C54_PRE_ID), !NOW_NONE.has(what), what);
      if (NOW_NONE.has(what)) {
        assert.deepEqual([slideOf(d, C54_PRE_ID).dataPresent, slideOf(d, C54_PRE_ID).reason], [false, R_C54_NOW_NONE], what);
        assert.deepEqual([entryOf(d, C54_PRE_ID).state, entryOf(d, C54_PRE_ID).reason], ['unavailable', R_C54_NOW_NONE], what);
      }
      assert.ok(!d.ofSlide.includes(C54_POST_ID), what);
      assert.deepEqual([slideOf(d, C54_POST_ID).dataPresent, slideOf(d, C54_POST_ID).reason], [false, R_C54_POST_NONE], what);
      assert.deepEqual([entryOf(d, C54_POST_ID).state, entryOf(d, C54_POST_ID).reason], ['unavailable', R_C54_POST_NONE], what);
    });
  }
  test('new money into the typed fund beside a fund without a record: left out likewise; beside a known fund the page is drawn, without the tile of the number of funds', async () => {
    const none = await deck(BOOKS[0]![1], boughtNew);
    accounted(none, 'no record');
    assert.deepEqual([none.ofSlide.includes(C54_POST_ID), slideOf(none, C54_POST_ID).reason], [false, R_C54_POST_NONE]);
    const known = await deck(BOOKS[1]![1], boughtNew);
    accounted(known, 'a known fund');
    const at = known.ofSlide.indexOf(C54_POST_ID), page = known.inv.slides[at]!;
    assert.ok(at >= 0 && slideOf(known, C54_POST_ID).dataPresent);
    const strip = page.tables.find((t) => /kpi strip/.test(t.name))!;
    const labels = strip.rows[0]!.cells.map((c) => c.text).filter((t) => t !== '').join(' | ');
    assert.ok(!/Mutual funds held/.test(labels) && /3Y return \(weighted\)/.test(labels), labels);
    assert.ok(page.shapes.find((o) => o.name === 'chrome footnote')!.text.includes(FUNDS_NOT_KNOWN));
    assert.deepEqual(layoutFindings(page, C54_POST_ID).map((f) => JSON.stringify(f)), []);
  });
});

describe('CR-0065 (review V-258): a client with a PMS only buys a known fund', () => {
  test('the page before the plan is left out with its reason, the page after it stands alone with its figures', async () => {
    const d = await deck(BOOKS[4]![1], buyListed('MF_PERF', 0.05, /^Axis Large Cap Fund/));
    accounted(d, 'a PMS, a known fund bought');
    assert.deepEqual([d.ofSlide.includes(C54_PRE_ID), slideOf(d, C54_PRE_ID).reason, d.ofSlide.includes('C-54'), slideOf(d, 'C-54').reason], [false, R_C54_NOW_NONE, false, R_C54_NOW_NONE]);
    const at = d.ofSlide.indexOf(C54_POST_ID);
    assert.ok(at >= 0 && slideOf(d, C54_POST_ID).dataPresent, 'the page after the plan is in the deck');
    const page = d.inv.slides[at]!, strip = page.tables.find((t) => /kpi strip/.test(t.name))!;
    assert.ok(/Mutual funds held/.test(strip.rows[0]!.cells.map((c) => c.text).join(' | ')), 'with the number of funds held after the plan');
    assert.deepEqual(layoutFindings(page, C54_POST_ID).map((f) => JSON.stringify(f)), []);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The page itself, on sides no book of the tests has

const none = (): WeightedFigures => Object.fromEntries(WEIGHTED_METRICS.map((k) => [k, null])) as WeightedFigures;
const only = (k: WeightedMetric, v: number): WeightedFigures => ({ ...none(), [k]: { v, covered: 0.7 } });
const CATS = ['Large Cap', 'Mid Cap', 'Small Cap', 'Flexi Cap', 'Multi Cap', 'Focused', 'Value', 'Index'];
/** A side of `n` funds: `m` is the weighted figures of every line; the number of funds is not on record unless `count`. */
function side(n: number, m: () => WeightedFigures, o: { count?: boolean; overlap?: number | null; cats?: readonly string[] } = {}): AnalyticsSide {
  const cats = o.cats ?? CATS, pct = 100 / n;
  const funds = Array.from({ length: n }, (_x, i): AnalyticsFund => ({ key: `f${i}`, name: `Synthetic ${i + 1} Typed Fund`, fund: true, passive: false, asset: 'Equity', category: cats[i % cats.length]!, cr: 1.385, pct, m: m(), move: i % 3 === 0 ? 'new' : null }));
  const line = (level: AnalyticsRow['level'], label: string, k: number): AnalyticsRow => ({ level, key: `${level}|${label}`, asset: level === 'total' ? null : 'Equity', label, funds: o.count ? k : null, cr: 1.385 * k, pct: pct * k, m: m() });
  const rows = [line('asset', 'Equity', n), ...cats.map((c) => line('category', c, funds.filter((f) => f.category === c).length)).filter((r) => r.pct > 0)];
  return { a: { rows, total: line('total', 'Total portfolio', n), funds, hasScore: false, returnDates: [], riskDate: '', directRatios: false }, indexOverlap: o.overlap ?? null, companies: null };
}
const paragraphs = [1, 2, 3].map((i) => ({ id: `p${i}`, lead: 'A made-up claim of the usual length.', text: 'It is followed by the evidence, one sentence with two figures or three, and as long as the sentences of the rules are when a category has a long name and two others stand beside it.' }));
const inputOf = (id: string, x: AnalyticsSide, before: AnalyticsSide | null = null): C54Input => ({ id, side: x, before, unit: 'lakh', paragraphs, asOnText: '30 Sep 2026' });
const named = (s: Slide, re: RegExp): Table[] => s.tables.filter((t) => re.test(t.name));
const clean = (s: Slide, id: string): string[] => [...layoutFindings(s, id), ...checkSlide(s, id, 14)].map((f) => JSON.stringify(f));

describe('CR-0065 (review V-258): without a plan, a page of dashes is left out too', () => {
  for (const [what, b] of BOOKS) {
    test(`${what}: Portfolio Analytics is ${NOW_NONE.has(what) ? 'left out, and the picker says why' : 'in the deck'}`, async () => {
      const d = await deckOfBook(b, { profile: 1, toggles: true });
      accounted(d, what);
      assert.equal(d.ofSlide.includes('C-54'), !NOW_NONE.has(what), what);
      if (NOW_NONE.has(what)) {
        assert.deepEqual([slideOf(d, 'C-54').dataPresent, slideOf(d, 'C-54').reason], [false, R_C54_NOW_NONE], what);
        assert.deepEqual([entryOf(d, 'C-54').state, entryOf(d, 'C-54').reason], ['unavailable', R_C54_NOW_NONE], what);
      }
    });
  }
});

describe('Portfolio Analytics without a tile', () => {
  test('a side has nothing to show when no tile and no weighted figure of it is known', () => {
    assert.equal(c54Empty(side(1, none)), true);
    assert.deepEqual(c54Tiles(side(1, none), null), []);
    assert.equal(c54Empty(side(1, none, { count: true })), false, 'the number of funds is a figure');
    // CR-0065 (review V-258): no mutual fund held: "0 Mutual funds held" is a tile, and no figure to print a page for
    const noFund = ((x) => ({ ...x, a: { ...x.a, total: { ...x.a.total, funds: 0 }, funds: x.a.funds.map((f) => ({ ...f, fund: false })) } }))(side(1, none, { count: true }));
    assert.deepEqual(c54Tiles(noFund, null).map((t) => [t.value, t.label]), [['0', 'Mutual funds held']]);
    assert.equal(c54Empty(noFund), true, 'no mutual fund and nothing known: nothing to show');
    assert.equal(c54Empty({ ...noFund, indexOverlap: 41.5 }), false, 'no mutual fund, and the overlap with the index known: a figure');
    assert.equal(c54Empty(side(1, none, { overlap: 41.5 })), false, 'the overlap with the index is a figure');
    // a one-year return alone has no tile, and is a figure of the tables
    assert.deepEqual(c54Tiles(side(3, () => only('r1y', 9.75)), null), []);
    assert.equal(c54Empty(side(3, () => only('r1y', 9.75))), false);
    assert.equal(c54Empty(side(3, () => only('r3y', 9.75))), false);
  });
  for (const [what, n, cats] of [['six funds', 6, CATS], ['thirty funds', 30, CATS], ['forty categories', 44, Array.from({ length: 40 }, (_x, i) => `Synthetic category ${i + 1}`)]] as const) {
    test(`${what}, no tile: the page is drawn without a strip, its tables at the top, every fund once, nothing off its page`, async () => {
      for (const m of [none, () => only('r1y', 9.75)]) {
        const x = side(n, m, { cats });
        for (const id of [C54_PRE_ID, C54_POST_ID]) {
          const { inv, result } = await deckOf((p) => renderC54(p, { ...inputOf(id, x, id === C54_POST_ID ? x : null), pair: inputOf(id === C54_POST_ID ? C54_PRE_ID : C54_POST_ID, x, id === C54_POST_ID ? null : x) }, { logo: null, previewMarker: null, measure: cambria }));
          assert.equal(inv.slides.length, result.pages, what);
          assert.equal(inv.slides.reduce((k, s) => k + named(s, /kpi strip/).length, 0), 0, `${what}: no strip`);
          const top = inv.slides[0]!.shapes.find((o) => o.name === `${id} categories heading`)!.y;
          assert.ok(Math.abs(top - CONTENT_AREA.y) < 0.01, `${what}: the heading of the categories stands at ${top}`);
          const rows = inv.slides.flatMap((s) => named(s, /funds table/).flatMap((t) => t.rows.slice(1)));
          assert.equal(rows.length, n + 1, what);
          inv.slides.forEach((s) => assert.deepEqual(clean(s, id), [], `${what} ${id}`));
        }
      }
    });
  }
  test('the two slides of a plan: the side with tiles keeps its strip, the side without has none, and neither is off its page', async () => {
    const now = side(12, () => only('r3y', 13.475), { count: true, overlap: 48.25 }), then = side(9, () => only('r1y', 9.75));
    const pre = await deckOf((p) => renderC54(p, { ...inputOf(C54_PRE_ID, now), pair: inputOf(C54_POST_ID, then, now) }, { logo: null, previewMarker: null, measure: cambria }));
    const post = await deckOf((p) => renderC54(p, { ...inputOf(C54_POST_ID, then, now), pair: inputOf(C54_PRE_ID, now) }, { logo: null, previewMarker: null, measure: cambria }));
    assert.deepEqual([pre.result.pages, post.result.pages], [1, 1]);
    assert.deepEqual([named(pre.inv.slides[0]!, /kpi strip/).length, named(post.inv.slides[0]!, /kpi strip/).length], [1, 0]);
    assert.deepEqual([...clean(pre.inv.slides[0]!, C54_PRE_ID), ...clean(post.inv.slides[0]!, C54_POST_ID)], []);
  });
});
