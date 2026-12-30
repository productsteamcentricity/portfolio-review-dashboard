// covers: AC-20 E-23
// CR-0059 (D442): the fund houses and the number of mutual funds after a plan. A fund the plan buys may be a mutual fund the app has no
// record of, or one whose fund house is not known; then no slide and no table states what cannot be known, and the point stays open.
// CR-0064 (D462, D463): the house of a bought fund is read from the file or from the scheme's name, and a switch of plan is no other fund.
// A portfolio service is known to be outside the mutual-fund book, and there the shares of the houses do rise. Invented books and plans.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { houseCompareVM } from '../../app/src/views/rebalancing-after.ts';
import { afterPlanScreenVM } from '../../app/src/views/rebalancing-after-screen.ts';
import { deckOfBook, exchange, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { equityBook, hybridBook } from '../helpers/argument-books.ts';
import { bookKnown, readSnapshot, stripFaults, tagFaults } from '../helpers/snapshot-checks.ts';
import { argumentOf, claimOf, truthFaults } from '../helpers/argument-checks.ts';
import { familyBook, type DeckBook } from '../fixtures/deck-books.ts';
import { advisingOf, ctxOf, houseMoveFaults, planFaults } from '../helpers/commentary-checks.ts';
import { deckPlans } from '../../app/src/exports/pptx/screen-deck.ts';
import { moveOf } from '../../app/src/commentary/plan.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';
import { rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { housesNotKnown } from '../../app/src/commentary/net-equity.ts';
import { weightedBeforeAfter } from '../../app/src/views/weighted-analytics.ts';
import { rebalancingAnalyticsRows } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';
import { fundBookKnownOf } from '../../app/src/commentary/net-equity.ts';
import { planOutcomeOf } from '../../app/src/commentary/plan-outcome.ts';

const NO_HOUSE = 'No share after the plan is given: the fund house of a mutual fund held after it is not on record.', NO_KIND = 'No share after the plan is given: the kind and the fund house of a fund held after it are not on record.';
/** The one line of what is missing. */
const whyOf = (x: { funds: boolean; houses: boolean }): string | null => (x.houses ? null : x.funds ? NO_HOUSE : NO_KIND);
/** CR-0064: the workbook's line where a house is read from a scheme's name. */
const BY_NAME = 'The fund house of a mutual fund the plan buys is read from the name of the scheme: the holdings report does not give it.';
const KOTAK = 'Kotak Multi Asset Allocation Fund-Reg(G)';
/** `funds`, `houses`: what is known after the plan. */
const PLANS = [
  { name: 'a hybrid fund known from the look-through tables alone', into: '360 ONE Balanced Hybrid Fund-Reg(G)', typed: false, funds: false, houses: false },
  { name: 'a fund the analyst typed', into: 'Sample Typed Fund', typed: true, funds: false, houses: false },
  { name: 'a mutual fund of the list whose name gives no house', into: 'BHARAT Bond FOF - April 2030 -Reg(G)', typed: false, funds: true, houses: false },
  { name: 'a mutual fund of the list, its house read from its name', into: '360 ONE Flexicap Fund-Reg(G)', typed: false, funds: true, houses: true },
  { name: 'a portfolio service', into: '2Point2 Capital - Long term Value', typed: false, funds: true, houses: true },
  { name: 'a fund held already', into: 'Axis Balanced Advantage Fund-Reg(G)', typed: false, funds: true, houses: true },
] as const;
type P = (typeof PLANS)[number] & { d: BookDeck };
const ALL = (() => { let p: Promise<P[]> | null = null; return () => (p ??= (async () => { const out: P[] = []; for (const x of PLANS) out.push({ ...x, d: await deckOfBook(hybridBook(), { channel: 'release', profile: 1, rebalance: exchange(KOTAK, x.into, x.typed) }) }); return out; })()); })();
const text = (d: BookDeck, ...ids: string[]): string => d.inv.slides.filter((_s, i) => ids.length === 0 || ids.includes(d.ofSlide[i]!)).flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
const inputs = (d: BookDeck) => { const inp = deckInputsOf(d.store.get(), 'compute')!; return { inp, after: inp.scenario!.after! }; };
/** Every way a slide states the number of mutual funds, or a house's share, after a plan. */
const COUNTS = /mutual funds (?:go from|stay at|from) |Fewer funds|number of funds does not change|adds to the number of funds|This is a consolidation|Mutual funds\n\d+ {2}\u2192|\d+\nMutual funds held\nBefore/;

describe('the fund houses and the number of mutual funds after a plan', () => {
  test('one answer to "is it known", in the rule and in every reader of it', async () => {
    for (const x of await ALL()) {
      const { inp, after } = inputs(x.d), then = after.outcome.after, want = { funds: x.funds, houses: x.houses };
      assert.ok(then.some((h) => h.instrumentName === x.into), x.name);
      assert.deepEqual(fundBookKnownOf(then), want, x.name);
      assert.deepEqual(bookKnown(then), want, x.name);
      assert.deepEqual(fundBookKnownOf(inp.review.holdings), { funds: true, houses: true }, x.name);
      const o = planOutcomeOf(after, inp.review.holdings, inp.lookthrough!.holdings, null)!, r = rebalancingAnalytics(inp, after, 'crore')!, strip = readSnapshot(x.d).strip.measures.map((m) => m.label);
      assert.deepEqual([o.funds !== null, o.above !== null], [x.funds, x.houses], x.name);
      assert.deepEqual([weightedBeforeAfter(inp, after).after!.a.total.funds !== null, r.houses.after !== null, r.houses.why], [x.funds, x.houses, whyOf(x) ?? (/read from its name/.test(x.name) ? BY_NAME : null)], x.name);
      assert.equal(housesNotKnown(then), whyOf(x), x.name);
      // D450: what the plan's sentences say of a house
      const plan = deckPlans(inp, x.d.slideIds)[0]!, house = inp.lookthrough!.scopes.find((s) => s.basis.key === 'family')!.amc.houses.find((h) => h.name === 'HDFC')!;
      assert.equal(plan.housesUnknown === undefined, x.houses, x.name);
      assert.equal(moveOf(plan, { label: house.name, ids: house.holdingIds, houses: [house.key, house.name] }) !== null, x.houses, x.name);
      assert.ok(x.funds || !strip.includes('Mutual funds'), x.name);
      // a measure the plan does not move gives its place to one it does
      assert.equal(strip.includes('Largest fund house'), x.houses && !/read from its name/.test(x.name), x.name);
    }
  });

  test('what is not known is on no slide, and the point stays a next step', async () => {
    for (const x of await ALL()) {
      const p = readSnapshot(x.d), at = p.rows.findIndex((r) => /^Fund houses above the cap$/.test(r.headline)), post = text(x.d, 'C-54:post', 'C-55', 'C-27');
      assert.deepEqual([...tagFaults(p, x.d), ...stripFaults(p, x.d), ...truthFaults(argumentOf(x.d), ctxOf(x.d))], [], x.name);
      assert.ok(at >= 0, x.name);
      const plan = argumentOf(x.d).find((q) => claimOf(q.text) === 'OBS-PLAN')!;
      // another house takes the place of one that is sold: the ones above the cap keep their shares, and the point stays open
      if (x.houses) { assert.equal(p.rows[at]!.head, /read from its name/.test(x.name) ? 'NEXT STEP' : 'IN THE PLAN', x.name); assert.match(plan.text, /above the single-AMC cap/, x.name); }
      else {
        assert.equal(p.rows[at]!.head, 'NEXT STEP', x.name);
        assert.doesNotMatch(`${p.rows[at]!.tag}\n${plan.text}\n${p.strip.measures.map((m) => m.label).join('\n')}`, /single-AMC cap|\d%.* to \d|Largest fund house/, x.name);
        assert.match(plan.text, /Its effect on \w+ further findings? is not measured here\./, x.name);
        // seeded: the sentences the deck had
        assert.ok(tagFaults({ ...p, rows: p.rows.map((r, k) => (k === at ? { ...r, head: 'IN THE PLAN', tag: 'Both stay above the cap: 42.10% to 52.36% and 22.23% to 27.65%' } : r)) }, x.d).length > 0, x.name);
        assert.ok(stripFaults({ ...p, strip: { ...p.strip, measures: [{ ...p.strip.measures[0]!, label: 'Largest fund house', before: '42.10%', after: '52.36%' }] } }, x.d).length > 0, x.name);
        assert.ok(truthFaults([{ ...plan, text: "The adviser's plan addresses part of the findings of this review. It leaves open Axis and HDFC above the single-AMC cap. We recommend treating these points as the next stage of the review." }], ctxOf(x.d)).length > 0, x.name);
      }
      assert.equal(COUNTS.test(post), x.funds, `${x.name}: ${post}`);
      if (!x.funds) {
        assert.ok(stripFaults({ ...p, strip: { ...p.strip, measures: [{ ...p.strip.measures[0]!, label: 'Mutual funds', before: '7', after: '6' }] } }, x.d).length > 0, x.name);
        assert.ok(truthFaults([{ ...plan, text: "The adviser's plan addresses part of the findings of this review. It reduces the number of mutual funds from 7 to 6." }], ctxOf(x.d)).length > 0, x.name);
        for (const id of ['C-54:post', 'C-55']) assert.match(text(x.d, id), /NA: whether a fund the plan buys is a mutual fund is not on record\./, `${x.name} ${id}`);
      } else assert.doesNotMatch(post, /\bNA\b/, x.name);
    }
    for (const s of ['Fewer funds, nearly the same breadth. The mutual funds go from 7 to 6.', 'Mutual funds\n7  \u2192  6', '6\nMutual funds held\nBefore: 7']) assert.match(s, COUNTS);
  });

  test('a portfolio service is outside the book: the shares of the houses rise, worked again from the holdings', async () => {
    const x = (await ALL()).find((y) => y.name === 'a portfolio service')!, { inp, after } = inputs(x.d);
    const of = (hs: typeof inp.review.holdings, house: string): string => { const cr = (q: typeof hs): number => q.reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0), mf = hs.filter((h) => h.product === 'Mutual Funds'); return `${((cr(mf.filter((h) => (h.amcLabel ?? '').startsWith(house))) / cr(mf)) * 100).toFixed(2)}%`; };
    const row = readSnapshot(x.d).rows.find((r) => /^Fund houses above the cap$/.test(r.headline))!;
    assert.equal(row.tag, `Both stay above the cap: ${['Axis', 'HDFC'].map((h) => `${of(inp.review.holdings, h)} to ${of(after.outcome.after, h)}`).join(' and ')}`);
    assert.notEqual(of(inp.review.holdings, 'Axis'), of(after.outcome.after, 'Axis'));
  });

  test('the screen: the table of the fund houses has no share after the plan where the deck has none, and says why', async () => {
    const { RebalancingAfter } = await loadTsx('app/src/ui/components/rebalancing-after.tsx') as { RebalancingAfter: never };
    for (const x of await ALL()) {
      const { after } = inputs(x.d), vm = afterPlanScreenVM(after, x.d.store.get().review, { thresholdPct: 0, selected: null });
      assert.ok(vm.kind === 'after' && vm.houses.length > 1, x.name);
      if (vm.kind !== 'after') continue;
      const note = render(h(RebalancingAfter, { vm })).byId.get('rb-alloc-house-note'), before = houseCompareVM(after.curScope, after.postScope);
      assert.deepEqual(vm.houses.map((r) => r.before !== MISSING_MARKER), vm.houses.map(() => true), x.name);
      if (x.houses) { assert.deepEqual([vm.houses, vm.housesNote], [before, null], x.name); assert.equal(note, undefined, x.name); continue; }
      assert.ok(vm.houses.every((r) => r.after === MISSING_MARKER && r.change === MISSING_MARKER && !r.negative), x.name);
      assert.equal(vm.housesNote, whyOf(x), x.name);
      assert.equal(note, whyOf(x), x.name);
      // the table as it was would have given them
      assert.ok(before.some((r) => r.after !== MISSING_MARKER), x.name);
    }
  });

  test('the workbook says in one line why there are no shares after the plan, and leaves the number of funds blank', async () => {
    for (const x of await ALL()) {
      const { inp, after } = inputs(x.d), val = (c: unknown): unknown => (c === null || typeof c !== 'object' ? c : (c as { v: unknown }).v);
      const rows = rebalancingAnalyticsRows({ x: rebalancingAnalytics(inp, after, 'crore')!, unit: 'crore', asOnText: null }).map((r) => r.map(val));
      const houses = rows.filter((r) => r[0] === 'Fund houses, % of mutual funds' && r[1] === 'After'), total = rows.filter((r) => r[2] === 'Total portfolio' && ['Categories', 'Change'].includes(r[0] as string));
      if (x.houses) assert.ok(houses.length > 1 && houses.every((r) => !String(r[2]).startsWith('No share')), x.name);
      else assert.deepEqual(houses, [['Fund houses, % of mutual funds', 'After', whyOf(x)]], x.name);
      assert.ok(rows.some((r) => r[0] === 'Fund houses, % of mutual funds' && r[1] === 'Before' && r[6] !== null), x.name);
      assert.deepEqual(total.map((r) => r[4] !== null), [true, x.funds, x.funds], x.name);
    }
  });
});

const LARGE = 'Axis Large Cap Fund-Reg(G)', DIRECT = 'Axis Large Cap Fund(G)-Direct Plan', BALANCED = 'Axis Balanced Advantage Fund-Reg(G)', NEW = '360 ONE Flexicap Fund-Reg(G)', NO_NAME = 'BHARAT Bond FOF - April 2030 -Reg(G)';
/** D450, D451: `says`: what the Observations say the plan does with the houses above the cap; null: nothing. */
const HOUSE_PLANS: ReadonlyArray<{ name: string; book: () => DeckBook; plan: ReturnType<typeof move>; says: string | null; false: string }> = [
  { name: 'a new fund of a house above the cap', book: familyBook, plan: move('HSBC Corporate Bond Fund-Reg(G)', 10000, [['Axis Corp Bond Fund-Reg(G)', 10000]]), says: "The adviser's plan adds to Axis.", false: "The adviser's plan keeps it as it is." },
  { name: 'a Regular plan into the Direct plan of its scheme', book: equityBook, plan: move(LARGE, 10000, [[DIRECT, 10000]]), says: "The adviser's plan keeps all three.", false: "The adviser's plan exits Axis and keeps the other two." },
  { name: 'half of it', book: equityBook, plan: move(LARGE, 5000, [[DIRECT, 10000]]), says: "The adviser's plan keeps all three.", false: "The adviser's plan reduces Axis and keeps the other two." },
  { name: 'a held fund of the house, and a new fund of another', book: hybridBook, plan: move(KOTAK, 10000, [[BALANCED, 5000], [NEW, 5000]]), says: "The adviser's plan adds to Axis and keeps the other.", false: "The adviser's plan keeps both." },
  { name: 'a held fund of the house, and a new fund of no known house', book: hybridBook, plan: move(KOTAK, 10000, [[BALANCED, 5000], [NO_NAME, 5000]]), says: "The adviser's plan adds to Axis.", false: "The adviser's plan adds to Axis and keeps the other." },
  { name: 'more sold of the house than bought of it, and a new fund of no known house', book: hybridBook, plan: move(LARGE, 10000, [[BALANCED, 3000], [NO_NAME, 7000]]), says: null, false: "The adviser's plan adds to Axis." },
  { name: 'a held fund of the house alone', book: hybridBook, plan: move(KOTAK, 10000, [[BALANCED, 10000]]), says: "The adviser's plan adds to Axis and keeps the other.", false: "The adviser's plan exits Axis and keeps the other." },
];
describe('what a slide says a plan does with a fund house', () => {
  for (const x of HOUSE_PLANS) test(x.name, async () => {
    const d = await deckOfBook(x.book(), { channel: 'release', rebalance: x.plan }), all = advisingOf(d), own = all.find((t) => t.at === 'C-44' && /und-house concentration exceeds/.test(t.text))!;
    assert.ok(d.ofSlide.includes('C-27') && own !== undefined);
    if (x.says === null) {
      // the advice stands, and no sentence of the deck says what the plan does with a house
      assert.match(own.text, /We recommend directing new investments to other AMCs and reducing (?:this exposure|these exposures) in stages/);
      assert.doesNotMatch(own.text, /adviser's plan/);
      assert.ok(!all.some((t) => /adviser's plan (?:exits|reduces|adds to|keeps) (?:Axis|HDFC|SBI)(?! [A-Z])/.test(t.text)));
    } else {
      assert.ok(own.text.includes(x.says), own.text);
      // money for other houses is no advice beside a plan that adds to this one; a switch of plan adds to none
      if (/adds to/.test(x.says)) {
        assert.ok(!all.some((t) => /other (?:fund )?houses would|other AMCs/.test(t.text)));
        assert.doesNotMatch(readSnapshot(d).strip.next, /other fund houses/);
      }
    }
    assert.deepEqual(planFaults(d), []);
    // seeded: the sentence of the deck before, or one that says more than is known
    const advice = /We recommend directing[^.]*\.|The adviser's plan [^.]*\./.exec(own.text)![0];
    assert.ok(houseMoveFaults([{ at: 'C-44', text: own.text.replace(advice, () => x.false) }], d).length > 0, x.false);
    if (x.says !== null && /adds to/.test(x.says)) assert.ok(planFaults(d, [{ at: 'C-11', text: 'Axis is above the cap. New money placed with other houses would bring it down without a forced exit.' }]).length > 0);
  });
});

describe('a switch of a scheme to its Direct plan (CR-0064, D462)', () => {
  const lines = (d: BookDeck): string => advisingOf(d).filter((t) => t.at === 'C-44').map((t) => t.text).join('\n');
  for (const [name, part] of [['the whole of it', 10000], ['half of it', 5000]] as const) test(name, async () => {
    const d = await deckOfBook(equityBook(), { channel: 'release', profile: 1, rebalance: move(LARGE, part, [[DIRECT, 10000]]) }), { inp, after } = inputs(d), p = readSnapshot(d);
    // the scheme is no other fund: the number of funds, its share and the shares of the houses are what they were
    const o = planOutcomeOf(after, inp.review.holdings, inp.lookthrough!.holdings, null)!, held = inp.review.holdings.filter((h) => h.instrumentName === LARGE).map((h) => h.id as string);
    assert.deepEqual([o.funds!.now, o.funds!.after], [4, 4]);
    assert.deepEqual(o.above!.now, o.above!.after);
    const whole = inp.review.holdings.reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0), own = inp.review.holdings.filter((h) => h.instrumentName === LARGE).reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    assert.ok(Math.abs(o.share(held)! - (own / whole) * 100) < 1e-6);
    const r = rebalancingAnalytics(inp, after, 'crore')!;
    assert.deepEqual(r.houses.after!.rows.map((x) => [x.name, x.pct!.toFixed(6)]), r.houses.before!.rows.map((x) => [x.name, x.pct!.toFixed(6)]));
    assert.equal(r.houses.why, null, 'the file names the house');
    assert.deepEqual([r.after.a.funds.map((f) => f.name), r.after.a.funds.filter((f) => f.move !== null)], [r.before.a.funds.map((f) => f.name), []]);
    // no slide says that the scheme leaves, is reduced or is another fund
    assert.match(lines(d), /has not justified its allocation\. [^\n]*The adviser's plan moves (?:part of )?it to the Direct plan\./);
    assert.equal(/moves part of it/.test(lines(d)), part < 10000, 'half of it stays in the Regular plan');
    assert.doesNotMatch(`${lines(d)}\n${p.rows.map((x) => x.tag).join('\n')}`, /(?:[Ee]xits|[Rr]educes) (?:it|this|Axis)/);
    assert.match(text(d, 'C-27'), /Switch to the Direct plan/);
    assert.deepEqual(p.strip.measures.filter((m) => m.label === 'Mutual funds').map((m) => [m.before, m.after]), [['4', '4']]);
    // nothing is said of the units: they are other units, at another price
    assert.doesNotMatch(text(d), /same units|units (?:stay|do not change)/i);
    assert.deepEqual([...planFaults(d), ...tagFaults(p, d), ...stripFaults(p, d)], []);
    assert.ok(planFaults(d, [{ at: 'C-44', text: 'We recommend reducing Axis Large Cap in stages.' }]).length > 0, 'seeded: the plan does not reduce the scheme');
  });
  test('part of the money leaves the scheme: it is reduced, and not exited', async () => {
    const d = await deckOfBook(equityBook(), { channel: 'release', profile: 1, rebalance: move(LARGE, 10000, [[DIRECT, 6000], [NEW, 4000]]) });
    assert.match(lines(d), /The adviser's plan reduces it\./);
    assert.doesNotMatch(`${lines(d)}\n${readSnapshot(d).rows.map((x) => x.tag).join('\n')}`, /[Ee]xits (?:it|this|Axis)/);
    assert.deepEqual([...planFaults(d), ...tagFaults(readSnapshot(d), d), ...stripFaults(readSnapshot(d), d)], []);
  });
});

test('a plan that sells a fund whose house is not known is not said to add to a house (CR-0064)', async () => {
  const blank = (): DeckBook => { const b = hybridBook(); return { ...b, book: b.book.map((r) => (r.name.startsWith('SBI Focused') ? { ...r, amc: '' } : r)) }; };
  for (const [from, adds] of [['SBI Focused Fund-Reg(G)', false], [KOTAK, true]] as const) {
    const d = await deckOfBook(blank(), { channel: 'release', rebalance: move(from, 5000, [[BALANCED, 10000]]) }), { inp } = inputs(d), plan = deckPlans(inp, d.slideIds)[0]!;
    const axis = inp.lookthrough!.scopes.find((s) => s.basis.key === 'family')!.amc.houses.find((h) => h.name === 'Axis')!;
    assert.ok(plan.housesUnknown !== undefined, from);
    assert.equal(moveOf(plan, { label: axis.name, ids: axis.holdingIds, houses: [axis.key, axis.name] })?.more ?? false, adds, from);
  }
});

test('a held and a bought fund of one category under two spellings: one row and one sentence (CR-0064, D477)', async () => {
  const into = 'Kotak Large & Mid Cap Fund(G)', names = ['Axis Large & Mid Cap Fund-Reg(G)', 'HDFC Large & Mid Cap Fund-Reg(G)', 'SBI Large & Midcap Fund-Reg(G)'];
  const b = equityBook(), eq = b.book.filter((r) => r.asset === 'Equity'), book = [...eq.map((r, i) => ({ ...r, name: names[i]!, cat: 'Large and Mid Cap Fund' })), ...b.book.filter((r) => r.asset !== 'Equity')];
  const d = await deckOfBook({ ...b, book }, { channel: 'release', rebalance: (store) => { for (const n of names) move(n, 10000, [[into, 10000]])(store); } }), { inp, after } = inputs(d);
  assert.deepEqual(new Set([...inp.review.holdings, ...after.outcome.after].filter((h) => h.assetClass === 'Equity').map((h) => h.categoryLabel)), new Set(['Large and Mid Cap Fund', 'Large & Mid Cap']), 'two spellings');
  const x = weightedBeforeAfter(inp, after), of = (a: typeof x.before) => a!.a.rows.filter((r) => r.level === 'category' && r.asset === 'Equity').map((r) => [r.label, r.funds]);
  assert.deepEqual([of(x.before), of(x.after)], [[['Large & Mid Cap', 3]], [['Large & Mid Cap', 1]]]);
  assert.match(text(d, 'C-55'), /Large & Mid Cap goes from 3 funds to 1\b/);
  assert.match(text(d, 'C-55'), /This is a consolidation, not a change of allocation\./);
  assert.doesNotMatch(text(d, 'C-27', 'C-54:pre', 'C-54:post', 'C-55'), /to none|Move to large|Large and Mid Cap(?! Fund)/);
  const sheet = JSON.stringify(rebalancingAnalyticsRows({ x: rebalancingAnalytics(inp, after, 'crore')!, unit: 'crore', asOnText: null }));
  assert.ok(sheet.includes('Large & Mid Cap'));
  assert.doesNotMatch(sheet, /Large and Mid Cap(?! Fund)/);
});
