// covers: AC-20 E-23
// A plan that sells every holding of the book, with and without a purchase.
// Without a purchase the portfolio after the plan holds nothing, and a share of nothing is no number. Without CR-0064's sentence (D475)
// the paragraph on the plan works the mix after the plan as nil over nil, the commentary refuses to print it ("cannot format NaN"), and
// with it no deck, no page and no workbook is written at all. With it the paragraph says that nothing stays invested, and gives no share.
// Here the three outputs are written for both plans, on two invented books:
//   - nothing bought: the paragraph on the plan is the same three sentences on the slide and on the screen's page; no text of the deck or
//     of the page gives a share of what stays invested or a mix after the plan; each row of the Snapshot says "Exits every holding" and
//     gives no figure after it, and its strip prints the value alone;
//   - the whole money into one debt fund of the app's list: the mix after the plan is of that fund, and is said.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, exchange, type BookDeck } from '../helpers/deck-books-run.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { largeBook } from '../fixtures/deck-books.ts';
import { fiveMidCapBook } from '../helpers/argument-books.ts';
import { readSnapshot, snapshotSlideFaults } from '../helpers/snapshot-checks.ts';
import { argumentOf } from '../helpers/argument-checks.ts';
import { cioShownStateOf, cioWordedRunOfState, type Store } from '../../app/src/ui/store.ts';
import { cioPage1VM, cioPage2VM } from '../../app/src/views/cio-pages-vm.ts';
import { addRowInput, worksheetVM } from '../../app/src/views/worksheet-vm.ts';

const R = { channel: 'release' as const, profile: 1 };
const entriesOf = (store: Store) => { const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() }); if (vm.kind !== 'review') throw new Error('no review'); return vm.entries; };
/** Every holding sold whole, for each client; the money is kept as cash. */
const sellAll = (store: Store): void => {
  for (const e of entriesOf(store)) for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
  store.dispatch({ type: 'plan-cash', on: true });
};
/** Every holding sold whole into ONE corporate bond fund of the app's list that the book does not hold. */
const intoOne = (store: Store): void => {
  const held = entriesOf(store).map((x) => x.name);
  const to = (store.fundList() ?? []).map((x) => x.choice).find((c) => c.kind === 'listed' && /Corporate Bond/.test(c.name) && !held.includes(c.name));
  if (!to || to.kind !== 'listed') throw new Error('no corporate bond fund in the list');
  for (const name of held) exchange(name, to.name)(store);
};

/** The three outputs of one review: the deck, the screen's Observations pages (their texts and their view-models) and the workbook. */
type Out = { d: BookDeck; deck: string[]; page: string[]; views: string; workbook: number };
async function outputsOf(book: DeckBook, plan: (store: Store) => void): Promise<Out> {
  const d = await deckOfBook(book, { ...R, rebalance: plan });
  const s = d.store.get(), run = cioWordedRunOfState(s);
  if (!run || 'why' in run) throw new Error(`the screen's pages have no run: ${run ? run.why : 'none'}`);
  const page = [run.run.text.page1, run.run.text.page2].flatMap((p) => (p ? p.sections.flatMap((x) => x.items.map((it) => it.text)) : []));
  const views = JSON.stringify([cioPage1VM(run, cioShownStateOf(s, run)), cioPage2VM(run)]);
  const before = s.exportLog.length;
  await d.store.exportWorkbook();
  const made = d.store.get().exportLog.slice(before).map((e) => e.detail as { kind?: string; bytes?: number }).find((x) => x.kind === 'xlsx');
  return { d, deck: d.inv.slides.flatMap((x) => x.shapes.map((y) => y.text)), page, views, workbook: made?.bytes ?? 0 };
}
const make = {
  // the second invented book of the Snapshot's tests: 17 funds of two members
  sold: () => outputsOf(fiveMidCapBook(), sellAll),
  bought: () => outputsOf(fiveMidCapBook(), intoOne),
  // the large book of the deck's fixtures: funds, shares, bonds and other products
  largeSold: () => outputsOf(largeBook(), sellAll),
} as const;
type Key = keyof typeof make;
const kept = new Map<Key, Promise<Out>>();
const out = (k: Key): Promise<Out> => { let o = kept.get(k); if (!o) kept.set(k, o = make[k]()); return o; };

/** What no output may print: a figure that is no number. */
const NO_NUMBER = /\bNaN\b|\bInfinity\b|\bundefined\b/;
/** A share after a plan that leaves nothing: of what stays invested (commentary/plan.ts partOf), or the mix after it ("After it, ..."). The
 * closest pair, the largest house and every other figure after the plan are the tags of the Snapshot's rows, read one by one below. */
const OF_NOTHING = /of what stays invested|After it, /;
const cmvOf = (h: { cmv: { kind: string; v?: number } }): number => (h.cmv.kind === 'value' ? h.cmv.v! : 0);
const afterOf = (d: BookDeck) => { const s = d.store.scenarioStatus() as { kind: string; outcome?: { kind: string; after: Array<{ assetClass: string | null; cmv: { kind: string; v?: number } }>; totals: { released: number; portfolio: number } } }; if (s.kind !== 'outcome' || s.outcome?.kind !== 'applied') throw new Error(`the plan is not applied: ${s.kind}`); return s.outcome; };

describe('a plan that sells every holding of the book: the deck, the page and the workbook are written', () => {
  for (const k of ['sold', 'largeSold'] as const) test(`${k}: nothing bought: the three outputs are written, the plan's paragraph says that nothing stays invested, and no share of nothing is printed`, async () => {
    const o = await out(k), x = afterOf(o.d);
    // the plan: every holding is sold, and nothing is held after it
    assert.equal(x.after.reduce((t, h) => t + cmvOf(h), 0), 0);
    assert.equal(((x.totals.released / x.totals.portfolio) * 100).toFixed(2), '100.00');
    // the three outputs
    assert.ok(o.d.bytes.length > 100_000 && o.d.inv.slides.length >= 20, `${o.d.inv.slides.length} slides`);
    assert.ok(o.d.ofSlide.includes('C-07') && o.d.ofSlide.includes('C-44') && o.d.ofSlide.includes('C-27'), o.d.ofSlide.join(' '));
    assert.ok(o.page.length > 10 && o.views.length > 1000);
    assert.ok(o.workbook > 50_000, `a workbook of ${o.workbook} bytes`);
    for (const t of [...o.deck, ...o.page, o.views]) assert.doesNotMatch(t, NO_NUMBER);
    // the paragraph on the plan, the same on the slide and on the screen's page
    const p = readSnapshot(o.d), worth = /now worth (\S+ Cr)\./.exec(p.cards[0]!.text)?.[1] ?? /^(\S+ Cr)$/.exec(p.cards.find((c) => /value of the portfolio today/.test(c.text))?.figure ?? '')?.[1];
    assert.ok(worth, 'the value of the portfolio is on a card');
    const said = `The adviser's plan exits every holding. It moves ${worth}, 100.00% of the portfolio. Nothing stays invested; the money is held as cash.`;
    assert.ok(o.page.includes(said), o.page.filter((t) => /adviser's plan/.test(t)).join(' || '));
    assert.ok(argumentOf(o.d).some((a) => a.text.endsWith(said.slice(1))), 'the same paragraph on the slide');
    // no share of what stays invested and no mix after the plan: on no slide, and not on the page
    for (const t of [...o.deck, ...o.page]) assert.doesNotMatch(t, OF_NOTHING);
    // the Snapshot: each row says what the plan does and gives no figure after it (the closest pair, the largest house, a class, a
    // company); the strip prints the value alone; and every check of the slide holds
    for (const r of p.rows) assert.deepEqual([r.head, r.tag], ['IN THE PLAN', 'Exits every holding'], r.headline);
    assert.deepEqual(p.strip.measures.map((m) => m.label), ['Value']);
    assert.match(p.strip.next, /Nothing stays invested; the money is held as cash\.$/);
    assert.deepEqual(snapshotSlideFaults(o.d, p), []);
  });

  test('bought: the whole money into one debt fund: the three outputs are written, and the mix after the plan is of that fund', async () => {
    const o = await out('bought'), x = afterOf(o.d), total = x.after.reduce((t, h) => t + cmvOf(h), 0);
    const share = (c: string): string => ((x.after.reduce((t, h) => t + (h.assetClass === c ? cmvOf(h) : 0), 0) / total) * 100).toFixed(2);
    // the plan: every holding is sold, and the money is in debt
    assert.equal(((x.totals.released / x.totals.portfolio) * 100).toFixed(2), '100.00');
    assert.ok(total > 0);
    assert.deepEqual([share('Equity'), share('Debt')], ['0.00', '100.00']);
    // the three outputs
    assert.ok(o.d.bytes.length > 100_000 && o.d.ofSlide.includes('C-07') && o.d.ofSlide.includes('C-44') && o.d.ofSlide.includes('C-27'), o.d.ofSlide.join(' '));
    assert.ok(o.page.length > 10 && o.views.length > 1000 && o.workbook > 50_000, `a workbook of ${o.workbook} bytes`);
    for (const t of [...o.deck, ...o.page, o.views]) assert.doesNotMatch(t, NO_NUMBER);
    // the paragraph on the plan: the shares are of the fund bought, which is the whole portfolio after the plan
    const plan = o.page.find((t) => /^The adviser's plan /.test(t))!;
    assert.match(plan, /^The adviser's plan addresses part of the findings of this review\. It moves \S+ Cr, 100\.00% of the portfolio\./);
    assert.match(plan, /reduces the number of mutual funds from 17 to 1\b/);
    assert.ok(plan.includes(' After it, by asset class, equity is 0.00% and debt 100.00% of the portfolio. '), plan);
    assert.doesNotMatch(plan, /Nothing stays invested|exits every holding/);
    assert.ok(argumentOf(o.d).some((a) => a.text.endsWith(plan.slice(1))), 'the same paragraph on the slide');
    // the Snapshot counts the fund bought and prints both sides of each measure
    const p = readSnapshot(o.d);
    assert.deepEqual(p.strip.measures.find((m) => m.label === 'Mutual funds'), { label: 'Mutual funds', before: '17', after: '1' });
    assert.ok(p.rows.every((r) => r.tag !== 'Exits every holding'));
    assert.deepEqual(snapshotSlideFaults(o.d, p), []);
  });
});
