// covers: U-21 E-23 OD-1 OD-33 OD-34 KI-001 KI-004 D-029
// M4b V6 Part 2 (W-37): the fund houses of section 2 (app/src/ui/components/amc-table.tsx) rendered to text, on a base file
// accepted through the store and the engine (nodeWiring), so every figure is the engine's, through the view-model, on screen.
//
// Known answers (plan M4b section 3, by hand, Crore): a book of 10: HDFC 2.5 (rows 1.5 + 1.0, client A), SBI 2.0 (client A),
// Axis 1.9, Kotak 1.9, Bandhan 1.2 and 0.5 with no house given (client B). Family: 25.00% above the 20% cap, 20.00% not above it
// (within), 19.00, 19.00, 12.00, and 5.00% on the line "AMC not given"; 0.5 on the largest house would be 3.0 of 10 = 30%, so a
// house could be above the cap. Outside the book: a PMS of 4.0 and a share of 1.0 = 5.00 Crore in 2 holdings, in no share.
// Client A alone: HDFC 2.5 of 4.5 = 55.56%, SBI 2.0 of 4.5 = 44.44%, shown with no cap test (the owner's ruling "Family only").

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO, loadSheetJS } from '../../helpers/sheetjs.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { createStore, type AppState } from '../../../app/src/ui/store.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { AmcConcentration, AmcLine } from '../../../app/src/model/lookthrough.ts';
import { AMC_OUTSIDE_NOTE, buildAmcVM } from '../../../app/src/views/amc.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const T = await loadTsx(path.join(REPO, 'app/src/ui/components/amc-table.tsx')) as {
  AmcSection: (p: unknown) => unknown; AmcTable: (p: unknown) => unknown; AMC_RULING: string; amcExactRule: (cap: string) => string; AMC_NONE: string;
};

const CR = 1e7;
let n = 0;
const row = (amc: string, cr: number, client: string, over: Partial<BookRow> = {}): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `A${n}`, client, ...over });
const A = 'Sample Client A';
const B = 'Sample Client B';
const PLAN_BOOK = (): BookRow[] => [
  row('HDFC', 1.5, A), row('HDFC Mutual Fund', 1, A), row('SBI Mutual Fund', 2, A), row('Axis', 1.9, B), row('Kotak', 1.9, B), row('Bandhan', 1.2, B), row('', 0.5, B),
  row('HDFC', 4, B, { product: 'PMS' }), row('HDFC', 1, B, { product: 'Direct Equity', name: 'HDFC Asset Management Company Ltd.' }),
];
/** Another family, for the KI-001 cases: none of its houses is the plan book's. */
const OTHER_BOOK = (): BookRow[] => [row('Quant', 3, A), row('Mirae Asset', 1, A)];

const xlsx = loadSheetJS();
function accepted(book: BookRow[] = PLAN_BOOK(), wiring: Wiring = nodeWiring()) {
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'amc-plan.xlsx', bytes: bookBytes(xlsx, book) });
  store.dispatch({ type: 'accept' });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const shown = (state: AppState) => render({ type: T.AmcSection, props: { store: null, state } });
const lines = (r: ReturnType<typeof render>, keys: readonly string[]) => keys.map((k) => r.byId.get(k));
const NO_ADVICE = /\b(reduce|too high|should|consider|recommend|rebalance|sell|exit|switch)\b/i;

// An HTML serialiser of a rendered tree, escaping text and attributes as Preact does; a raw sink (dangerouslySetInnerHTML) is
// written raw, as the browser would receive it (the same serialiser as overlap-screen-followups.test.ts).
type VNode = { type: unknown; props: Record<string, unknown> };
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string): string => esc(s).replace(/"/g, '&quot;');
function html(n: unknown): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return esc(String(n));
  if (Array.isArray(n)) return n.map(html).join('');
  const v = n as VNode;
  if (typeof v.type === 'function') return html((v.type as (p: unknown) => unknown)(v.props));
  const attrs = Object.entries(v.props).filter(([k, x]) => k !== 'children' && k !== 'dangerouslySetInnerHTML' && typeof x !== 'function' && x !== undefined && x !== null && x !== false)
    .map(([k, x]) => ` ${k}="${escAttr(String(x))}"`).join('');
  const raw = v.props.dangerouslySetInnerHTML as { __html?: string } | undefined;
  return `<${String(v.type)}${attrs}>${raw ? String(raw.__html ?? '') : html(v.props.children)}</${String(v.type)}>`;
}
/** Every element of the tree (function components expanded) that the test picks. */
function elements(n: unknown, ok: (tag: string, p: Record<string, unknown>) => boolean, out: VNode[] = []): VNode[] {
  if (n === null || n === undefined || typeof n !== 'object') return out;
  if (Array.isArray(n)) { for (const x of n) elements(x, ok, out); return out; }
  const v = n as VNode;
  if (typeof v.type === 'function') return elements((v.type as (p: unknown) => unknown)(v.props), ok, out);
  if (typeof v.type === 'string' && ok(v.type, v.props)) out.push(v);
  return elements(v.props?.children, ok, out);
}

describe('W-37: the fund houses of section 2, the plan\'s known answers through the engine', () => {
  test('family: 25.00% above the 20% cap, 20.00% within, 5.00% on the line "AMC not given", the total, the book and what is outside it', () => {
    const store = accepted();
    const s = store.get();
    assert.equal(s.scopeKey, 'family');
    const r = shown(s);
    assert.equal(r.byId.get('amc-scope'), 'Family');
    assert.deepEqual(lines(r, ['amc.house.hdfc', 'amc.house.sbi', 'amc.not-given', 'amc.total']).map((x) => x ?? null), [
      'HDFC 2 2.50 25.00% Above the cap',
      'SBI Mutual Fund 1 2.00 20.00% Within the cap',
      'AMC not given 1 0.50 5.00%',
      'Total 7 10.00 100.00%',
    ].map((x) => x));
    assert.equal(r.byId.get('amc-cap'), 'Above the 20.00% cap: HDFC.');
    assert.equal(r.byId.get('amc-ruling'), T.AMC_RULING);
    assert.equal(r.byId.get('amc-exact'), T.amcExactRule('20.00%'));
    assert.match(T.amcExactRule('20.00%'), /a default, not yet confirmed by the owner\.$/);
    assert.ok(r.text.includes('Against the 20.00% cap'));
    assert.equal(r.byId.get('amc-book'), '7 mutual-fund holdings in the book: 10.00 Crore.');
    assert.equal(r.byId.get('amc-outside'), 'Outside the mutual-fund book, in no share and outside the cap: 2 holdings, 5.00 Crore.');
    assert.ok(r.byId.has('amc-note-not-given-unsafe'), '0.5 on HDFC: 3.0 of 10 is above 20%');
    assert.ok(!NO_ADVICE.test(r.text), r.text);
    assert.ok(!/[–—]/.test(r.text));
    assert.ok(!r.elements.some((e) => e.endsWith(' style')), 'no inline style');
  });

  test('a client\'s own book: the shares with no cap test, and the screen says so', () => {
    const store = accepted();
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.scope.kind === 'client' && x.basis.label === A)!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const r = shown(store.get());
    assert.equal(r.byId.get('amc-scope'), `Client: ${A}`);
    assert.deepEqual(lines(r, ['amc.house.hdfc', 'amc.house.sbi', 'amc.total']), ['HDFC 2 2.50 55.56%', 'SBI Mutual Fund 1 2.00 44.44%', 'Total 3 4.50 100.00%']);
    assert.equal(r.byId.get('amc-cap'), 'The fund-house cap is tested on the family only: this scope shows shares with no cap test.');
    assert.equal(r.byId.get('amc-ruling'), T.AMC_RULING);
    assert.ok(!r.byId.has('amc-exact'));
    assert.ok(!/Above the cap|Within the cap|Against the/.test(r.text), 'no cap verdict and no cap column');
    assert.ok(!NO_ADVICE.test(r.text));
  });

  test('a share of 20.004% prints with three decimals, above the cap; 20.000% prints 20.00%, within it', () => {
    const prov = { sources: ['test'], method: 'by hand' };
    const house = (key: string, pct: number): AmcLine => ({ key, name: key, holdingIds: [], cr: present(pct, 'cr', prov), pct: present(pct, 'pct', prov), breach: pct > 20 + 1e-9 });
    const houses = [house('One House', 20.004), house('Two House', 20), house('Three House', 59.996)];
    const amc: AmcConcentration = {
      book: present(100, 'cr', prov), bookHoldings: 3, capPct: 20, houses, notGiven: null, pctTotal: present(100, 'pct', prov),
      breaches: ['One House', 'Three House'], excluded: [], outsideBook: { holdings: 0, cmv: present(0, 'cr', prov) },
    };
    const r = render({ type: T.AmcTable, props: { vm: buildAmcVM({ amc, holdings: [] }), scopeLabel: 'Family' } });
    assert.equal(r.byId.get('amc.house.One House'), 'One House 0 20.00 20.004% Above the cap');
    assert.equal(r.byId.get('amc.house.Two House'), 'Two House 0 20.00 20.00% Within the cap');
    assert.equal(r.byId.get('amc-outside'), 'No holding of this scope is outside the mutual-fund book.');
  });

  test('markup in a house name and in a left-out row prints as text: each of the two sinks on its own (W-39 item 4)', () => {
    /* two different marks, so that each sink is checked by its own string (review V-32 F1: one mark in both let a raw sink
       in the left-out row pass); the HTML serialiser below writes a raw sink (dangerouslySetInnerHTML) raw, as Preact would */
    const HOUSE = '<img src=x onerror=alert(1)> House';
    const LEFT = '<b onmouseover=alert(2)>Left Out</b> Fund';
    const store = accepted([row(HOUSE, 2, A), row('Axis', 1, A), row('Axis', -0.5, A, { name: LEFT })]);
    const node = { type: T.AmcSection, props: { store: null, state: store.get() } };
    const r = render(node);
    assert.ok(r.text.includes(HOUSE) && r.text.includes(LEFT));
    assert.ok(!r.elements.some((e) => e.startsWith('img') || e === 'b' || e.startsWith('b ')));
    const houseRow = elements(node, (t, p) => t === 'tr' && typeof p['data-key'] === 'string' && (p['data-key'] as string).startsWith('amc.house.') && html({ type: t, props: p }).includes('House'));
    assert.equal(houseRow.length, 1, 'the house row');
    const nameCell = elements(houseRow[0], (t) => t === 'td')[0]!;
    assert.ok(!html(nameCell).includes(HOUSE), `the house name cell writes no raw markup: ${html(nameCell)}`);
    assert.ok(html(nameCell).includes(esc(HOUSE)), html(nameCell));
    const label = elements(node, (t, p) => t === 'span' && p.class === 'amc-excluded-label');
    assert.equal(label.length, 1, 'the left-out row is listed');
    assert.ok(!html(label[0]).includes(LEFT), `the left-out label writes no raw markup: ${html(label[0])}`);
    assert.ok(html(label[0]).includes(esc(LEFT)), html(label[0]));
  });
});

describe('W-39 items 1 and 2 (review V-33 F1, F2): the outside note and the exact-share sentence are true on every book', () => {
  test('the note on what is outside the book names the rule, not a list: true for a fixed deposit alone, a gold bond, a share, a PMS', () => {
    const FD = row('', 3, B, { product: 'Fixed Deposit', name: 'Sample Bank Fixed Deposit', asset: 'Debt' });
    const SGB = row('', 2, A, { product: 'Bonds', name: 'Sovereign Gold Bond 2031', asset: 'Debt' });
    for (const book of [[row('SBI Mutual Fund', 2, A), FD], [row('SBI Mutual Fund', 2, A), SGB], PLAN_BOOK()]) {
      const r = shown(accepted(book).get());
      assert.equal(r.byId.get('amc-note-outside-book'), AMC_OUTSIDE_NOTE);
    }
    assert.doesNotMatch(AMC_OUTSIDE_NOTE, /^PMS, AIF, SIF and shares/);
    assert.match(AMC_OUTSIDE_NOTE, /^Every holding that is not a mutual fund, index fund, ETF or fund of funds is outside the book and outside the cap/);
  });

  test('the exact-share sentence is true for 20.004% (printed with more) and for exactly 20.000% (printed 20.00%, within)', () => {
    const text = T.amcExactRule('20.00%');
    /* the old sentence ended at "(20.004% is above it)." and was false for exactly 20.000% */
    assert.doesNotMatch(text, /\(20\.004% is above it\)\. /);
    assert.match(text, /unless it is exactly 20\.00%/);
    assert.match(text, /a share of exactly 20\.00% prints 20\.00% and is within the cap/);
    assert.match(text, /a default, not yet confirmed by the owner\.$/);
  });
});

// W-39 item 5 (review V-32 F2): the guards, and which test fails when each is removed alone (mutations run by hand, W-39 report):
//   G1 amc-table.tsx AmcSection: nothing without a review. Sole guard of "a stale look-through with no review"; also fails
//      "Remove" and "a failed review" (their screen is '' only through it).
//   G2 store.ts withScope: no review, no look-through and the family scope. Sole guard of "a failed review" (its state assert).
//   G3 store.ts file-picked and G4 store.ts remove rebuild the initial state: each is redundant with G2 (both leave no review),
//      so no test can fail on G3 or G4 alone; "a new base file" and "Remove" fail when G3 (or G4) and G2 are removed together.
//   G5 store.ts compute: Accept always computes the look-through of the new review. Sole guard of "a new base file" after Accept.
describe('W-37 KI-001: nothing of the previous family shows', () => {
  const OLD = /HDFC|SBI Mutual Fund|Axis|Kotak|Bandhan/;
  test('a new base file: no look-through and nothing on screen while it waits for Accept; after Accept, only the new family\'s houses (G3 with G2; G5)', () => {
    const store = accepted();
    assert.match(shown(store.get()).text, OLD);
    store.dispatch({ type: 'file-picked', fileName: 'amc-other.xlsx', bytes: bookBytes(xlsx, OTHER_BOOK()) });
    assert.equal(store.get().lookthrough.result, null);
    assert.equal(shown(store.get()).text, '');
    store.dispatch({ type: 'accept' });
    const r = shown(store.get());
    assert.doesNotMatch(r.text, OLD);
    assert.match(r.text, /Quant/);
  });

  test('Remove: no review, no look-through, the family scope, nothing on screen (G4 with G2; G1)', () => {
    const store = accepted();
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.scope.kind === 'client')!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().lookthrough.result, null);
    assert.equal(store.get().scopeKey, 'family');
    assert.equal(shown(store.get()).text, '');
  });

  test('a failed review: the store drops the look-through (G2 alone) and the screen shows nothing (G1)', () => {
    const w = nodeWiring();
    let fail = false;
    const store = accepted(PLAN_BOOK(), { ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Synthetic Family' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().lookthrough.result, null, 'the store keeps no look-through of the failed review\'s family');
    assert.doesNotMatch(shown(store.get()).text, OLD);
    assert.equal(shown(store.get()).text, '');
  });

  test('a stale look-through with no review: the section draws nothing of it (G1 alone)', () => {
    const s = accepted().get();
    assert.notEqual(s.lookthrough.result, null);
    assert.equal(shown({ ...s, review: null }).text, '');
  });

  test('without look-through data the group says so, with no figure', () => {
    const store = accepted(PLAN_BOOK(), { ...nodeWiring(), lookthrough: undefined });
    const r = shown(store.get());
    assert.equal(r.byId.get('amc-none'), T.AMC_NONE);
    assert.doesNotMatch(r.text, OLD);
  });
});
