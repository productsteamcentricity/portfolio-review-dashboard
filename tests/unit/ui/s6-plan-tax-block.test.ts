// covers: U-35 BR-3.6 DA-12
// CR-0066: section 6, the block "Tax of this plan" under the plan's table: the table of the slide Cost and Tax Impact cell for
// cell, the sentences on how the estimate is made, every sale with the units sold and the purchases they are taken from, the
// one line of what to load where there is no figure, and the surcharge rate entered in place (D469). The block is drawn in
// Node (tests/helpers/render-tsx.ts) from the view-model of the synthetic books (tests/helpers/plan-tax-book.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import type { PlanChange } from '../../../app/src/engine/tax/plan-tax.ts';
import { PLAN_TAX, noPlanTax, planTaxOfReview, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { planTaxOfState } from '../../../app/src/ui/store.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxDetail, planTaxLines, surchargeBelow, surchargeBelowOf } from '../../../app/src/views/plan-tax-detail.ts';
import { buildTaxVM, clientKeyOf, NO_TAX, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import { worksheetVM } from '../../../app/src/views/worksheet-vm.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { FUND, KIND, KINDS_BOOK, KINDS_SALES, ONE, PLAN_TAX_BOOK, SALES, TWO, sell } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
type VNode = { type: unknown; props: Record<string, unknown> };
const BLOCK = path.join(REPO, 'app', 'src', 'ui', 'components', 'plan-tax-block.tsx');
const SECTION = path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-rebalancing.tsx');
const SECTION7 = path.join(REPO, 'app', 'src', 'ui', 'sections', 's7-taxation.tsx');

function setup(book: TabBook = PLAN_TAX_BOOK, sales: ReadonlyArray<readonly [string, number]> = SALES) {
  const s = tabStore(book).get();
  const review = s.review!, irr = s.irr.loaded!.irr;
  const changes: PlanChange[] = review.holdings.map((x) => {
    const before = Math.round((x.cmv.kind === 'value' ? x.cmv.v : 0) * 1e9);
    const part = sales.find(([name]) => name === x.instrumentName)?.[1] ?? 0;
    return { holdingId: x.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const vm = (choice: TaxChoice = NO_TAX, withFile = true): PlanTaxVM => planTaxOfReview(review, withFile ? irr : null, null as never, choice, changes);
  const keyOf = (label: string): string => clientKeyOf(review.clients.find((c) => c.label === label)!.id);
  return { vm, keyOf };
}
/** The block as drawn; `open`: with the fold of the sales open. */
const draw = async (vm: PlanTaxVM, choice: TaxChoice = NO_TAX, onChoice: (c: TaxChoice) => void = () => undefined, open = true) => {
  const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
  return render(h(PlanTaxBlock as never, { vm, choice, onChoice, open }));
};

describe('the block "Tax of this plan"', () => {
  const { vm, keyOf } = setup();
  test('the headline, then the slide\'s table cell for cell: a row an investor and the total, in ₹ Lakh', async () => {
    const on = vm() as On, r = await draw(on);
    assert.equal(r.byId.get('plan-tax-headline'), `${on.headline.text} ${PLAN_TAX.exitLoad}`);
    assert.equal(r.byId.get('plan-tax-caption'), 'Tax on the sales of the plan, by investor (₹ Lakh)');
    const table = r.byId.get('plan-tax-table')!;
    for (const head of [...PLAN_TAX.heads, PLAN_TAX_DETAIL.surchargeHead]) assert.ok(table.includes(head), head);
    const lines = planTaxLines(on, PLAN_TAX_WORDS);
    assert.deepEqual(lines.map((l) => l.cells[0]), [ONE, TWO, PLAN_TAX.totalLabel]);
    for (const l of lines) assert.ok(r.byId.get(`plan-tax-row-${l.key}`)!.startsWith(l.cells.join(' ')), r.byId.get(`plan-tax-row-${l.key}`));
    assert.equal(r.byId.get('plan-tax-row-total'), lines[2]!.cells.join(' '), 'the total has no field of its own');
  });
  test('how the estimate is made and what it leaves out: every paragraph of the slide and its footnote, in the page', async () => {
    const on = vm() as On, r = await draw(on);
    for (const p of on.paragraphs) assert.equal(r.byId.get(`plan-tax-p-${p.id}`), `${p.lead} ${p.text}`);
    assert.equal(r.byId.get('plan-tax-foot'), on.foot.join(' '));
    assert.ok(r.byId.get('plan-tax-basis')!.startsWith(`${PLAN_TAX_DETAIL.basisTitle} (${on.paragraphs.length})`));
    assert.ok(!/IRR|base file|PARTIAL|NOT AVAILABLE|harvest/i.test(r.text), 'no file name and no engine word');
  });
  test('sale by sale: the units sold, the value of a unit and the amount; under it each purchase taken', async () => {
    const on = vm() as On, r = await draw(on), d = planTaxDetail(on);
    assert.ok(r.byId.get('plan-tax-sales')!.startsWith(`${PLAN_TAX_DETAIL.salesTitle} (6)`));
    const flexi = d.sales.find((s) => s.name === FUND.flexi)!;
    assert.equal(r.byId.get(`plan-tax-sale-${flexi.key}`), `${ONE} ${FUND.flexi} Sold 2,40,000.000 50.0000 1,20,00,000.00 64,00,000.00 Worked on units`);
    assert.equal(r.byId.get(`plan-tax-sale-${flexi.key}-lot-0`), `Purchase taken 15 Jun 2021 2,00,000.000 20.0000 50.0000 40,00,000.00 1,00,00,000.00 60,00,000.00 Long term ${flexi.lots[0]!.cls}`);
    assert.equal(r.byId.get(`plan-tax-sale-${flexi.key}-lot-1`), `Purchase taken 20 Nov 2024 40,000.000 40.0000 50.0000 16,00,000.00 20,00,000.00 4,00,000.00 Long term ${flexi.lots[1]!.cls}`);
    const focused = d.sales.find((s) => s.name === FUND.focused)!;
    assert.equal(r.byId.get(`plan-tax-sale-${focused.key}`), `${TWO} ${FUND.focused} Sold whole 10,000.000 70.0000 7,00,000.00 Not in the gains and the tax: the transactions on file do not account for the units held`);
    assert.equal(r.byId.get(`plan-tax-sale-${focused.key}-lot-0`), undefined, 'a sale in no figure has no purchase under it');
  });
  test('the sales are drawn when their fold is opened: closed, the count alone (a plan can take thousands of purchases)', async () => {
    const on = vm() as On, shut = await draw(on, NO_TAX, () => undefined, false);
    assert.equal(shut.byId.get('plan-tax-sales'), `${PLAN_TAX_DETAIL.salesTitle} (6)`);
    assert.equal(shut.byId.get('plan-tax-sale-s0'), undefined);
    assert.ok(shut.byId.has('plan-tax-table') && shut.byId.has('plan-tax-basis'), 'the table and the basis stay');
    // the fold tells the section when it is opened or shut
    const mod = await loadTsx(BLOCK) as { PlanTaxBlock: (p: Record<string, unknown>) => unknown };
    const got: boolean[] = [];
    const find = (n: unknown, id: string): VNode | null => {
      if (n === null || typeof n !== 'object') return null;
      if (Array.isArray(n)) { for (const x of n) { const f = find(x, id); if (f) return f; } return null; }
      const v = n as VNode;
      if (typeof v.type === 'function') return find((v.type as (p: unknown) => unknown)(v.props), id);
      return v.props.id === id ? v : find(v.props.children, id);
    };
    const fold = find(mod.PlanTaxBlock({ vm: on, choice: NO_TAX, onChoice: () => undefined, open: false, onOpen: (o: boolean) => got.push(o) }), 'plan-tax-sales')!;
    assert.equal(fold.props.open, false);
    (fold.props.onToggle as (e: unknown) => void)({ currentTarget: { open: true } });
    assert.deepEqual(got, [true]);
  });
  test('one investor: no investor column in the sales, and what is in no figure reads as such', async () => {
    const on = setup(KINDS_BOOK, KINDS_SALES).vm() as On, r = await draw(on), d = planTaxDetail(on);
    const noCost = d.sales.find((s) => s.name === KIND.noCost)!;
    assert.equal(r.byId.get(`plan-tax-sale-${noCost.key}`), `${KIND.noCost} Sold whole 1,000.000 800.0000 8,00,000.00 NA Worked on units`);
    assert.equal(r.byId.get(`plan-tax-sale-${noCost.key}-lot-0`), `Purchase taken 1 Feb 2022 1,000.000 NA 800.0000 NA 8,00,000.00 NA Long term ${noCost.lots[0]!.cls}`);
    const old = d.sales.find((s) => s.name === KIND.old)!;
    assert.ok(r.byId.get(`plan-tax-sale-${old.key}-lot-0`)!.endsWith(`(${PLAN_TAX_DETAIL.old})`));
    const elss = d.sales.find((s) => s.name === KIND.elss)!;
    assert.ok(r.byId.get(`plan-tax-sale-${elss.key}-lot-1`)!.includes('In lock-in: in no figure'));
    assert.equal(r.byId.get('plan-tax-row-total'), undefined, 'one investor has no total row');
  });
  test('D469: the surcharge rate of an investor, typed in place: the choice it gives, and what stands beside the field', async () => {
    const mod = await loadTsx(BLOCK) as { SurchargeField: (p: Record<string, unknown>) => VNode; surchargeUsed: (who: unknown) => string };
    const got: TaxChoice[] = [];
    const field = (choice: TaxChoice): VNode => mod.SurchargeField({ id: 'f', client: ONE, clientKey: keyOf(ONE), choice, onChoice: (c: TaxChoice) => got.push(c) });
    const empty = field(NO_TAX);
    assert.deepEqual([empty.type, empty.props.value, empty.props['aria-label'], empty.props.id], ['input', '', `Surcharge rate of ${ONE}`, 'f']);
    (empty.props.onChange as (e: unknown) => void)({ currentTarget: { value: '15%' } });
    assert.deepEqual(got.at(-1), { slab: {}, used: {}, surcharge: { [keyOf(ONE)]: 15 } });
    const filled = field(got.at(-1)!);
    assert.equal(filled.props.value, '15');
    (filled.props.onChange as (e: unknown) => void)({ currentTarget: { value: '' } });
    assert.deepEqual(got.at(-1), { slab: {}, used: {} }, 'cleared: the choices are as before');
    // beside the field: where the rate used comes from
    const before = await draw(vm() as On), after = await draw(vm({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15 } }) as On), held = await draw(vm({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 37 } }) as On);
    assert.match(before.byId.get('plan-tax-row-c0')!, / % \(by the plan's gains: 10%\)$/);
    assert.match(before.byId.get('plan-tax-row-c1')!, / % \(by the plan's gains: nil\)$/);
    assert.match(after.byId.get('plan-tax-row-c0')!, / % \(used: 15%\)$/);
    assert.match(held.byId.get('plan-tax-row-c0')!, / % \(held to the cap: 15%\)$/);
    assert.equal(before.byId.get('plan-tax-surcharge-help'), PLAN_TAX_DETAIL.surchargeHelp);
  });
  test('D519: a rate entered below the one the plan\'s gains reach on their own: the screen says so under the box, in the block and in section 7; nothing where it is equal, above or held to the cap, where nothing is entered or where the band is not known', async () => {
    const said = 'Below the 10% that the gains of this plan reach on their own: the tax may be higher.';
    const at = (pct: number | null, who = ONE): On => vm(pct === null ? NO_TAX : { ...NO_TAX, surcharge: { [keyOf(who)]: pct } }) as On;
    // the block: the first investor's gains reach the 10% band, the second's reach none
    const low = await draw(at(5));
    assert.equal(low.byId.get('plan-tax-below-c0'), said);
    assert.equal(low.byId.has('plan-tax-below-c1'), false, 'the other investor has no entry');
    assert.ok(low.byId.get('plan-tax-row-c0')!.endsWith(` % (used: 5%) ${said}`), low.byId.get('plan-tax-row-c0'));
    for (const pct of [null, 10, 12, 15, 37]) assert.equal((await draw(at(pct))).byId.has('plan-tax-below-c0'), false, `entered: ${pct}`);
    assert.equal((await draw(at(0))).byId.get('plan-tax-below-c0'), said, 'nil entered is an entry');
    assert.equal((await draw(at(0, TWO))).byId.has('plan-tax-below-c1'), false, 'nil where the gains reach no band: equal');
    // the field is read with its line
    const mod = await loadTsx(BLOCK) as { SurchargeField: (p: Record<string, unknown>) => VNode };
    assert.equal(mod.SurchargeField({ id: 'f', client: ONE, clientKey: keyOf(ONE), choice: NO_TAX, onChoice: () => undefined, noteId: 'n' }).props['aria-describedby'], 'n');
    // the words by the rates alone: above the cap and held to it is what the gains alone bear; no surcharge step, nothing
    assert.equal(surchargeBelow({ entered: 0.1, applied: 0.1, own: 0.15 }), 'Below the 15% that the gains of this plan reach on their own: the tax may be higher.');
    assert.equal(surchargeBelow({ entered: 0.2, applied: 0.15, own: 0.15 }), '');
    assert.equal(surchargeBelow({ entered: 0.15, applied: 0.15, own: 0.15 }), '');
    assert.equal(surchargeBelow({ entered: 0.05, applied: null, own: null }), '');
    assert.equal(surchargeBelow({ entered: null, applied: 0.1, own: 0.1 }), '');
    // by the key the entries go by, as section 7 takes it; without a figure, nothing
    assert.deepEqual(surchargeBelowOf(at(5)), { [keyOf(ONE)]: said });
    assert.deepEqual(surchargeBelowOf(at(10)), {});
    assert.deepEqual(surchargeBelowOf(vm(NO_TAX, false)), {});
    assert.deepEqual(surchargeBelowOf(null), {});
    // section 7, through the store as the section asks (ui/sections/s7-taxation.tsx): under the box of the investor it is true of
    const store = tabStore(PLAN_TAX_BOOK);
    sell()(store);
    store.dispatch({ type: 'tax-choice', choice: { ...NO_TAX, surcharge: { [keyOf(ONE)]: 5, [keyOf(TWO)]: 5 } } });
    const s = store.get();
    const below = surchargeBelowOf(planTaxOfState(s));
    assert.deepEqual(below, { [keyOf(ONE)]: said }, '5% is above the nil the second investor\'s gains reach');
    const { TaxView } = await loadTsx(SECTION7) as { TaxView: (p: Record<string, unknown>) => unknown };
    const tab = buildTaxVM(s.review, s.irr.loaded!.irr, null, s.tax, s.scopeKey);
    const props = { vm: tab, choice: s.tax, onChoice: () => undefined, onScope: () => undefined, open: {}, toggle: () => undefined };
    const r7 = render(TaxView({ ...props, below }));
    assert.ok(r7.byId.has(`tax-surcharge-${keyOf(TWO)}`), 'the boxes of section 7 are drawn');
    assert.equal(r7.byId.get(`tax-surcharge-below-${keyOf(ONE)}`), said);
    assert.equal(r7.byId.has(`tax-surcharge-below-${keyOf(TWO)}`), false);
    assert.equal([...render(TaxView(props)).byId.keys()].some((k) => k.startsWith('tax-surcharge-below-')), false, 'nothing where it is not so');
    // and not on the client's slide: its words are the view-model's paragraphs and foot
    assert.equal(JSON.stringify([at(5).paragraphs, at(5).foot, at(5).actionsNote, at(5).actionsAlone]).includes('may be higher'), false);
  });
});

describe('where the figure cannot be given: one line, never silence, never an estimate from nothing', () => {
  test('the transactions file is not loaded: the block says what to load', async () => {
    const none = setup().vm(NO_TAX, false);
    assert.equal(none.kind, 'none');
    const r = await draw(none);
    assert.equal(r.byId.get('plan-tax-none'), 'Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan.');
    assert.equal(r.byId.get('plan-tax-table'), undefined);
  });
  test('the plan sells nothing: the block says that no tax arises', async () => {
    const r = await draw(noPlanTax('sale'));
    assert.equal(r.byId.get('plan-tax-none'), 'No holding is sold, so no tax or exit load arises.');
  });
});

describe('its place in section 6', () => {
  test('under the plan\'s table, before what the portfolio looks like after the plan', async () => {
    const store = tabStore(PLAN_TAX_BOOK);
    sell()(store);
    const { Worksheet } = await loadTsx(SECTION) as { Worksheet: unknown };
    const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
    const s = store.get();
    const tax = planTaxOfState(s)!; // as the section asks (ui/sections/s6-rebalancing.tsx)
    assert.equal(tax.kind, 'tax');
    const ws = worksheetVM(s, { status: store.scenarioStatus(), list: store.fundList() });
    const fns = new Proxy({}, { get: () => () => undefined });
    const r = render(h(Worksheet as never, { vm: ws, ui: { open: null, fundKey: null, errors: {}, picker: null }, fns, tax: h(PlanTaxBlock as never, { vm: tax, choice: s.tax, onChoice: () => undefined }) }));
    const ids = [...r.byId.keys()];
    assert.ok(ids.includes('group-plan-tax') && ids.includes('plan-tax-table'), 'the block is in the section');
    assert.ok(ids.includes('ws-plan') && ids.indexOf('group-plan-tax') > ids.indexOf('ws-plan'), 'under the plan\'s table');
  });
});
