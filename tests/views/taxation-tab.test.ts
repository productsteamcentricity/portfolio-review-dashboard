// covers: E-41 E-42 E-43
// W-176: section 7's screen. Hand-worked figures for what the live tab does not show (the loss that can be harvested, a
// holding's lots), the no-IRR sentence with its link to section 1, and the controls: the scope chips, the harvest
// assumptions typed in place (the live input rule), a holding opening its lots and a class its holdings, in one click each.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildTaxVM, clientKeyOf, NO_TAX, TAX_ADVISER, TAX_NO_CLIENT, TAX_NO_IRR, type TaxChoice, type TaxVM } from '../../app/src/views/tax-vm.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { tabStore } from '../helpers/tax-tab-book.ts';
import { taxOfDeck } from '../../app/src/ui/store.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- vnodes of the rendered tree
const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's7-taxation.tsx'));
const TaxView = mod['TaxView'] as (p: unknown) => unknown;
const readAssumption = mod['readAssumption'] as (raw: string, slab: boolean) => number | null;
const withAssumption = mod['withAssumption'] as (c: TaxChoice, f: 'slab' | 'used', k: string, v: number | null) => TaxChoice;

/** Every element of the rendered tree (function components called), for pressing its controls. */
function elements(node: unknown, out: Any[] = []): Any[] {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((n) => elements(n, out)); return out; }
  const v = node as Any;
  if (typeof v.type === 'function') return elements(v.type(v.props), out);
  out.push(v);
  elements(v.props?.children, out);
  return out;
}
const textOf = (v: Any): string => render(v).text;

const store = tabStore();
const s = store.get();
const irr = s.irr.loaded!.irr;
const on = (vm: TaxVM): Extract<TaxVM, { kind: 'tax' }> => { assert.equal(vm.kind, 'tax'); return vm as Extract<TaxVM, { kind: 'tax' }>; };

describe('section 7: the answer first, and what the live tab does not show (hand-worked)', () => {
  const vm = on(buildTaxVM(s.review, irr, null, NO_TAX));
  test('the loss that can be harvested: Smallcap 30,000 + Midcap 6,000 + Contra 6,000 = Rs 42,000 (crypto is kept out)', () => {
    assert.ok(vm.kpis.harvestable && vm.kpis.harvestable.value.kind === 'value');
    assert.ok(Math.abs(vm.kpis.harvestable.value.v * 1e7 - 42000) < 1e-6);
  });
  test('the Bluechip lot: 1,000 units bought 10 Jan 2024, value 2,60,000, cost 1,00,000, gain 1,60,000, long term', () => {
    const h = vm.holdings.find((x) => x.name.startsWith('Sample Bluechip'))!;
    assert.equal(h.lotRows.length, 1);
    const l = h.lotRows[0]!;
    assert.deepEqual([l.day, l.units, l.term], ['10-Jan-2024', '1,000', 'Long term']);
    const r = (f: Any): number => f.value.v * 1e7;
    assert.ok(Math.abs(r(l.value) - 260000) < 1e-6 && Math.abs(r(l.cost) - 100000) < 1e-6 && Math.abs(r(l.gain) - 160000) < 1e-6);
  });
  test('D204: nothing typed is slab 30% and exemption used Rs 0, each marked (default); no "not entered" sentence, no code', () => {
    const h = vm.harvest;
    assert.ok(h && !('why' in h));
    assert.ok(h.assumptions.every((a) => a.slab === 30 && a.slabDefault && a.used === 0 && a.usedDefault));
    assert.ok(h.kpis.before.value.kind === 'value' && h.kpis.after.value.kind === 'value' && h.kpis.saving.value.kind === 'value');
    assert.deepEqual(h.warnings.filter((w) => /not set|not applied|\benter/i.test(w)), []);
    assert.deepEqual(h.deckNotes.filter((w) => /\babove\b|\benter/i.test(w)), [], 'no slide sentence points to the screen');
    assert.match(h.deckNotes[0]!, /slab rate 30% \(assumed\), Sec 198 exemption already used this tax year ₹0 \(assumed\)/);
    const tree = TaxView({ vm, choice: NO_TAX, onChoice: () => undefined, onScope: () => undefined, open: {}, toggle: () => undefined });
    assert.doesNotMatch(textOf(tree), /\((?:Q|PD|KI|OD)-\d+\)/, 'no internal code on screen');
    assert.equal((textOf(tree).match(/\(default\)/g) ?? []).length, 4, 'two clients, two defaults each');
  });
  test('V-180 (2): an exemption not known (an amount the engine cannot read) never reads "covers 0.00"', () => {
    const keyA = clientKeyOf(s.review!.clients.find((c) => c.label === 'Sample Client A')!.id);
    const v = on(buildTaxVM(s.review, irr, null, { slab: {}, used: { [keyA]: Number.NaN } }));
    const h = v.harvest;
    assert.ok(h && !('why' in h));
    assert.equal(h.exemptionLine, null);
    assert.ok(!h.deckNotes.some((n) => /covers/.test(n)));
    assert.ok(h.warnings.some((w) => /exemption not applied/.test(w)) && h.warnings.every((w) => !/\([A-Z]{1,3}-\d+\)|\benter/i.test(w)));
  });
  test('no IRR file: one sentence that names the file and links to section 1; no figure', () => {
    const none = buildTaxVM(s.review, null, null, NO_TAX);
    assert.deepEqual(none, { kind: 'none', text: TAX_NO_IRR });
    const tree = TaxView({ vm: none, choice: NO_TAX, onChoice: () => undefined, onScope: () => undefined, open: {}, toggle: () => undefined });
    const links = elements(tree).filter((e) => e.type === 'a');
    assert.deepEqual(links.map((a) => a.props.href), ['#uploads']);
    assert.match(textOf(tree), /Load the IRR transaction file in section 1 \(Uploads and inputs\)/);
    assert.doesNotMatch(textOf(tree), /\d\.\d\d/, 'no money figure');
  });
});

describe('section 7: the controls', () => {
  let choice: TaxChoice = NO_TAX;
  const opened: string[] = [];
  let scopeKey = 'family';
  const draw = (open: Record<string, boolean> = {}) => {
    const vm = on(buildTaxVM(s.review, irr, null, choice, scopeKey));
    return { vm, tree: TaxView({ vm, choice, onChoice: (c: TaxChoice) => { choice = c; }, onScope: (k: string) => { scopeKey = k; }, open, toggle: (k: string) => opened.push(k) }) };
  };
  test('V-180 (4): the scope chips set the review\'s one scope; a click shows that client', () => {
    const { tree } = draw();
    const chips = elements(tree).filter((e) => e.type === 'button' && /chip-toggle/.test(e.props.class));
    assert.deepEqual(chips.map(textOf), ['Family Level', 'Sample Client A', 'Sample Client B']);
    chips[2].props.onClick();
    assert.match(scopeKey, /^client:/);
    const vm = draw().vm;
    assert.equal(vm.scopeLabel, 'Sample Client B');
    assert.ok(vm.holdings.every((h) => h.client === 'Sample Client B'));
    scopeKey = 'family';
  });
  test('one click opens a holding\'s lots and a class\'s holdings', () => {
    const { vm, tree } = draw();
    const toggles = elements(tree).filter((e) => e.type === 'button' && e.props.class === 'link-button');
    const first = vm.holdings[0]!;
    toggles.find((b) => textOf(b).includes(first.name))!.props.onClick();
    assert.equal(opened.at(-1), `h:${first.key}`);
    const shown = draw({ [`h:${first.key}`]: true }).tree;
    assert.ok(elements(shown).some((e) => e.type === 'table' && e.props['aria-label'] === `Lots of ${first.name}`));
    const cls = vm.classes[0]!;
    toggles.find((b) => textOf(b).includes(cls.cls))!.props.onClick();
    assert.equal(opened.at(-1), cls.key);
  });
  test('the assumptions are typed in place: the live input rule, and a blank clears the entry', () => {
    assert.equal(readAssumption('1,25,000', false), 125000);
    assert.equal(readAssumption('₹ 50,000/-', false), 50000);
    assert.equal(readAssumption('Rs. 1 25 000', false), 125000);
    assert.equal(readAssumption('30%', true), 30);
    assert.equal(readAssumption('', true), null);
    assert.equal(readAssumption('thirty', true), null);
    const { tree } = draw();
    const inputs = elements(tree).filter((e) => e.type === 'input');
    const keyA = clientKeyOf(s.review!.clients.find((c) => c.label === 'Sample Client A')!.id);
    inputs.find((i) => i.props['aria-label'] === 'Slab rate of Sample Client A')!.props.onChange({ currentTarget: { value: '30%' } });
    assert.equal(choice.slab[keyA], 30);
    inputs.find((i) => i.props['aria-label'] === 'Exemption already used by Sample Client A')!.props.onChange({ currentTarget: { value: '0' } });
    assert.equal(choice.used[keyA], 0);
    const h = draw().vm.harvest;
    assert.ok(h && !('why' in h));
    assert.ok(h.kpis.before.value.kind === 'value', 'with both entered for client A the family tax before is a figure');
    assert.deepEqual(withAssumption(choice, 'slab', keyA, null).slab, {});
  });
  test('V-180 (4): one scope in the store: the tab and the deck follow scope-picked; an adviser scope is said, as the deck says it', () => {
    const st = tabStore();
    const B = st.get().review!.clients.find((c) => c.label === 'Sample Client B')!.id;
    st.dispatch({ type: 'scope-picked', key: `client:${B}` });
    const tab = on(buildTaxVM(st.get().review, st.get().irr.loaded!.irr, null, st.get().tax, st.get().scopeKey));
    const deck = on(taxOfDeck(st.get()));
    assert.equal(tab.scopeLabel, 'Sample Client B');
    assert.deepEqual(deck.holdings.map((h) => h.key), tab.holdings.map((h) => h.key));
    const adv = buildTaxVM(st.get().review, st.get().irr.loaded!.irr, null, NO_TAX, 'advisor:x');
    assert.deepEqual(adv, { kind: 'none', text: TAX_ADVISER });
    let picked = '';
    const tree = TaxView({ vm: adv, choice: NO_TAX, onChoice: () => undefined, onScope: (k: string) => { picked = k; }, open: {}, toggle: () => undefined });
    assert.match(textOf(tree), /not for an adviser/);
    elements(tree).find((e) => e.type === 'button')!.props.onClick();
    assert.equal(picked, 'family');
    assert.deepEqual(buildTaxVM(st.get().review, st.get().irr.loaded!.irr, null, NO_TAX, 'client:nobody'), { kind: 'none', text: TAX_NO_CLIENT });
    st.dispatch({ type: 'tax-choice', choice: { slab: { [`client:${B}`]: 20 }, used: {} } });
    assert.equal(st.get().tax.slab[`client:${B}`], 20);
  });
});
