// covers: AC-20 E-23
// CR-0059 (D442): the fund houses and the number of mutual funds after a plan. A fund the plan buys may be a mutual fund the app has no
// record of, or one whose fund house is not on record; then no slide and no table states what cannot be known, and the point stays open.
// A portfolio service is known to be outside the mutual-fund book, and there the shares of the houses do rise. Invented books and plans.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { houseCompareVM } from '../../app/src/views/rebalancing-after.ts';
import { afterPlanScreenVM } from '../../app/src/views/rebalancing-after-screen.ts';
import { deckOfBook, exchange, type BookDeck } from '../helpers/deck-books-run.ts';
import { hybridBook } from '../helpers/argument-books.ts';
import { bookKnown, readSnapshot, stripFaults, tagFaults } from '../helpers/snapshot-checks.ts';
import { argumentOf, claimOf, truthFaults } from '../helpers/argument-checks.ts';
import { ctxOf } from '../helpers/commentary-checks.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';
import { rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { HOUSES_NOT_KNOWN } from '../../app/src/commentary/net-equity.ts';
import { weightedBeforeAfter } from '../../app/src/views/weighted-analytics.ts';
import { rebalancingAnalyticsRows } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';
import { fundBookKnownOf } from '../../app/src/commentary/net-equity.ts';
import { planOutcomeOf } from '../../app/src/commentary/plan-outcome.ts';

const KOTAK = 'Kotak Multi Asset Allocation Fund-Reg(G)';
/** `funds`, `houses`: what is known after the plan. */
const PLANS = [
  { name: 'a hybrid fund known from the look-through tables alone', into: '360 ONE Balanced Hybrid Fund-Reg(G)', typed: false, funds: false, houses: false },
  { name: 'a fund the analyst typed', into: 'Sample Typed Fund', typed: true, funds: false, houses: false },
  { name: 'a mutual fund of the list, its house not on record', into: '360 ONE Flexicap Fund-Reg(G)', typed: false, funds: true, houses: false },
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
      assert.deepEqual([weightedBeforeAfter(inp, after).after!.a.total.funds !== null, r.houses.after !== null, r.houses.why], [x.funds, x.houses, x.houses ? null : HOUSES_NOT_KNOWN], x.name);
      assert.ok(x.funds || !strip.includes('Mutual funds'), x.name);
      assert.equal(strip.includes('Largest fund house'), x.houses, x.name);
    }
  });

  test('what is not known is on no slide, and the point stays a next step', async () => {
    for (const x of await ALL()) {
      const p = readSnapshot(x.d), at = p.rows.findIndex((r) => /^Fund houses above the cap$/.test(r.headline)), post = text(x.d, 'C-54:post', 'C-55', 'C-27');
      assert.deepEqual([...tagFaults(p, x.d), ...stripFaults(p, x.d), ...truthFaults(argumentOf(x.d), ctxOf(x.d))], [], x.name);
      assert.ok(at >= 0, x.name);
      const plan = argumentOf(x.d).find((q) => claimOf(q.text) === 'OBS-PLAN')!;
      if (x.houses) { assert.equal(p.rows[at]!.head, 'IN THE PLAN', x.name); assert.match(plan.text, /above the single-AMC cap/, x.name); }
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
      assert.equal(vm.housesNote, HOUSES_NOT_KNOWN, x.name);
      assert.equal(note, HOUSES_NOT_KNOWN, x.name);
      // the table as it was would have given them
      assert.ok(before.some((r) => r.after !== MISSING_MARKER), x.name);
    }
  });

  test('the workbook says in one line why there are no shares after the plan, and leaves the number of funds blank', async () => {
    for (const x of await ALL()) {
      const { inp, after } = inputs(x.d), val = (c: unknown): unknown => (c === null || typeof c !== 'object' ? c : (c as { v: unknown }).v);
      const rows = rebalancingAnalyticsRows({ x: rebalancingAnalytics(inp, after, 'crore')!, unit: 'crore', asOnText: null }).map((r) => r.map(val));
      const houses = rows.filter((r) => r[0] === 'Fund houses, % of mutual funds' && r[1] === 'After'), total = rows.filter((r) => r[2] === 'Total portfolio' && ['Categories', 'Change'].includes(r[0] as string));
      if (x.houses) assert.ok(houses.length > 1 && houses.every((r) => r[2] !== HOUSES_NOT_KNOWN), x.name);
      else assert.deepEqual(houses, [['Fund houses, % of mutual funds', 'After', HOUSES_NOT_KNOWN]], x.name);
      assert.ok(rows.some((r) => r[0] === 'Fund houses, % of mutual funds' && r[1] === 'Before' && r[6] !== null), x.name);
      assert.deepEqual(total.map((r) => r[4] !== null), [true, x.funds, x.funds], x.name);
    }
  });
});
