// covers: U-26 E-40 KI-002 KI-030 KI-041 D-029 CR-0076
// M4b V5 (W-33): the overlap screen of section 4 (app/src/ui/components/overlap-matrix.tsx, overlap-controls.tsx) rendered to
// text: every cell, pair and count the view-model's string (views/overlap.ts buildOverlapVM on the engine's selectOverlap), the
// heat as a CSS class, the defaults marked, the controls asking the store. The suite runs in Asia/Kolkata and in UTC.
//
// Known answers (plan section 3, worked by hand from the weights before the engine runs), through the engine, on book K with the
// equity savings fund Phi in the place of the arbitrage fund Gamma, whose list Phi has (CR-0076: an arbitrage fund is in no overlap):
//   Alpha  HDFC Bank 50, Infosys 40    Beta  HDFC Bank 60 (its equity sleeve)    Phi  Infosys 70 (its equity sleeve)
//   Alpha and Beta min(50, 60) = 50.00   Alpha and Phi min(40, 70) = 40.00   Beta and Phi, no company in common: 0.00
//   At 45%: Alpha and Beta only, "1 of 3 pairs".
// Book K itself: Gamma is left out and one sentence says so; Alpha and Beta are its one pair.
// A pair at 0.00% with one company in common (weights 0.003 and 0.004, the engine's figure rounds to 0) is in the band
// "Under 15%" (W-85, the owner's 15 / 35 / 50), never "No company in common".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { ALPHA, BETA, BOOK_K, BOOK_PHI, DELTA, GAMMA, MARKUP, PHI, debtScope, row } from '../../helpers/lookthrough-debt-book.ts';

const OMICRON = row('Omicron Unlisted Equity Fund-Reg(G)', 'Equity', 2, { cat: 'Flexi Cap Fund' });
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { buildOverlapVM, chipUnion, OVERLAP_ARBITRAGE_NOTE } from '../../../app/src/views/overlap.ts';
import { NO_OVERLAP, type OverlapChoice } from '../../../app/src/ui/store.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { OverlapFund, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import type { OverlapHolding } from '../../../app/src/views/overlap.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { OverlapVM } from '../../../app/src/views/overlap-vm.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const M = await loadTsx(path.join(REPO, 'app/src/ui/components/overlap-matrix.tsx')) as {
  OverlapScreen: (p: unknown) => unknown; OVERLAP_DEFAULTS: string; OVERLAP_SCOPE_NOTE: string;
};
const C = await loadTsx(path.join(REPO, 'app/src/ui/components/overlap-controls.tsx')) as { overlapCountText: (vm: OverlapVM) => string };

type Sent = { type: string; [k: string]: unknown };
function screen(result: OverlapResult, holdings: readonly OverlapHolding[], choice: OverlapChoice = NO_OVERLAP) {
  const all = result.funds.map((f) => f.index);
  const vm = buildOverlapVM({ result, holdings, selection: selectOverlap(result, { selected: choice.selected ?? all, thresholdPct: choice.thresholdPct }) });
  const sent: Sent[] = [];
  const node = { type: M.OverlapScreen, props: { vm, choice, dispatch: (a: Sent) => sent.push(a), scopeLabel: 'Family' } };
  return { vm, r: render(node), node, sent };
}
function bookOf(book: typeof BOOK_K, choice?: OverlapChoice) {
  const { scope, holdings } = debtScope(book);
  return screen(scope.overlap, holdings, choice);
}
const bookPhi = (choice?: OverlapChoice) => bookOf(BOOK_PHI, choice);

/** The element of a rendered tree whose props match, with its handlers (to press a button as the browser would). */
function find(node: unknown, ok: (props: Record<string, unknown>, tag: string) => boolean): Record<string, unknown> | null {
  if (node === null || node === undefined || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) { const f = find(n, ok); if (f) return f; }
    return null;
  }
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function') return find((v.type as (p: unknown) => unknown)(v.props), ok);
  if (typeof v.type === 'string' && ok(v.props, v.type)) return v.props;
  return find(v.props?.children, ok);
}

/** A hand-made overlap: n funds, every pair given. */
function handResult(n: number, pct = (a: number, b: number) => (a + b) % 60, common = (_a: number, _b: number) => 1, name = (i: number) => `Fund ${i + 1} Synthetic Flexi Cap Fund`): { result: OverlapResult; holdings: OverlapHolding[] } {
  const prov = { sources: ['test'], method: 'by hand' };
  const holdings: OverlapHolding[] = Array.from({ length: n }, (_, i) => ({
    id: `h${i}` as HoldingId, instrumentName: name(i), assetClass: 'Equity', product: 'Mutual Funds', categoryLabel: i % 2 ? 'Flexi Cap' : 'Large Cap',
    clientId: null, clientLabel: null, distributorId: null, distributorLabel: null,
  }));
  const funds: OverlapFund[] = holdings.map((h, i) => ({
    index: i, sourceKey: h.instrumentName, label: h.instrumentName, provider: 'equity-vendor', asOn: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no date' },
    holdingIds: [h.id], clientIds: [], distributorIds: [], cmv: present(1, 'cr', prov), companies: 10, listedPct: present(100, 'pct', prov),
    weightPct: present(1, 'pct', prov), hybrid: false,
  }));
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push({ a, b, pct: present(pct(a, b), 'pct', prov), commonCompanies: common(a, b) });
  return { result: { funds, pairs, unavailable: null, notCovered: [] }, holdings };
}

describe('W-33: the overlap screen, known answers through the engine (book K with Phi in Gamma\'s place)', () => {
  test('50.00, 40.00 and 0.00 in the matrix, the diagonal 100.00%, the heat a class of the band', () => {
    const { vm, r } = bookPhi();
    const names = vm.funds.map((f) => f.label);
    assert.deepEqual(names, [ALPHA.name, BETA.name, PHI.name].map((n) => n));
    assert.deepEqual(vm.matrix.cells.map((row) => row.map((c) => r.byId.get(c.key))), [
      /* W-39 item 6: a non-zero cell gives its count to a screen reader and to the text, in a visually hidden span */
      ['100.00%', '50.00%, 1 company in common', '40.00%, 1 company in common'],
      ['50.00%, 1 company in common', '100.00%', '0.00% No company in common'],
      ['40.00%, 1 company in common', '0.00% No company in common', '100.00%'],
    ]);
    assert.ok(r.elements.includes('td.num heat heat-very-high') && r.elements.includes('td.num heat heat-high') && r.elements.includes('td.num heat heat-none') && r.elements.includes('td.num heat heat-self'));
    assert.ok(!r.elements.some((e) => e.endsWith(' style')), 'no inline style');
    assert.equal(r.byId.get('overlap-counts'), '3 of 3 pairs among the 3 selected funds are at or above 0.00%.');
    assert.equal(r.byId.get('overlap-pairs-all'), 'At 0.00% every pair is in the matrix above; move the slider to list the pairs at or above a share.');
  });

  test('at 45%: Alpha and Beta only, "1 of 3 pairs", the pair row the view-model\'s string', () => {
    const { vm, r } = bookPhi({ ...NO_OVERLAP, thresholdPct: 45 });
    assert.equal(vm.pairs.length, 1);
    assert.equal(r.byId.get(vm.pairs[0]!.key), `1. ${ALPHA.name} 2. ${BETA.name} 50.00% 1`);
    assert.equal(r.byId.get('overlap-counts'), '1 of 3 pairs among the 3 selected funds is at or above 45.00%.');
    assert.equal(r.byId.get('overlap-threshold-value'), '45.00%');
  });

  test('funds held without a company list are named as not covered and kept out of every percentage', () => {
    /* Omicron, an equity scheme the analytics do not carry (2.00 Crore), beside the book */
    const { scope, holdings } = debtScope([...BOOK_PHI, OMICRON]);
    const { vm, r } = screen(scope.overlap, holdings);
    assert.deepEqual(vm.notCovered.map((x) => [x.label, x.cmv.display.text]), [[OMICRON.name, '2.00']]);
    const x = vm.notCovered[0]!;
    assert.equal(r.byId.get(x.key), `${OMICRON.name}: 2.00 Crore. ${x.reason}.`);
    assert.ok(r.byId.has('overlap-not-covered-title'));
    /* in no matrix, pair, count or percentage: the matrix and the counts are the book's without it */
    assert.deepEqual(vm.funds.map((f) => f.label), [ALPHA.name, BETA.name, PHI.name]);
    assert.equal(r.byId.get('overlap-counts'), '3 of 3 pairs among the 3 selected funds are at or above 0.00%.');
    const none = bookPhi();
    assert.equal(none.r.byId.get('overlap-not-covered-none'), 'Every fund held has a company list.');
    /* no arbitrage fund held: not a word of them, and no key of them in the view-model */
    assert.equal(none.r.byId.has('overlap-arbitrage-out'), false);
    assert.equal('arbitrageNote' in none.vm, false);
    assert.doesNotMatch(none.r.text, /arbitrage/i);
  });

  test('CR-0076: book K: Gamma, an arbitrage fund with a company list, is in no matrix, pair, chip or count; one sentence says so, once', () => {
    const { vm, r } = bookOf(BOOK_K);
    assert.deepEqual(vm.funds.map((f) => f.label), [ALPHA.name, BETA.name]);
    assert.equal(r.byId.get('overlap-counts'), '1 of 1 pair among the 2 selected funds is at or above 0.00%.');
    assert.deepEqual(vm.matrix.cells.map((row) => row.map((c) => r.byId.get(c.key))), [['100.00%', '50.00%, 1 company in common'], ['50.00%, 1 company in common', '100.00%']]);
    assert.ok(!r.text.includes(GAMMA.name), 'the fund is named nowhere on the screen of the overlap');
    assert.ok(!vm.chips.some((c) => /arbitrage/i.test(c.label)), 'and no chip offers its category');
    /* it is not "a fund without a company list", and never "no data" */
    assert.deepEqual(vm.notCovered, []);
    assert.equal(r.byId.get('overlap-not-covered-none'), 'Every other fund held has a company list.');
    assert.equal(OVERLAP_ARBITRAGE_NOTE, 'Arbitrage funds are left out: their shares are counted as cash.');
    assert.equal(r.byId.get('overlap-arbitrage-out'), OVERLAP_ARBITRAGE_NOTE);
    assert.equal(r.text.split(OVERLAP_ARBITRAGE_NOTE).length - 1, 1, 'said once');
    /* beside a fund that has no company list: both are said, each for what it is */
    const more = bookOf([...BOOK_K, OMICRON]);
    assert.deepEqual(more.vm.notCovered.map((x) => x.label), [OMICRON.name]);
    assert.equal(more.r.byId.get('overlap-arbitrage-out'), OVERLAP_ARBITRAGE_NOTE);
  });

  test('CR-0076: a scope left with one fund, or none, says that the arbitrage funds are why it has no overlap', () => {
    const PSI = row('Psi Arbitrage Fund-Reg(G)', 'Equity', 1, { cat: 'Arbitrage Fund' });
    const why = 'arbitrage funds are left out, and fewer than two other funds with equity are held';
    /* one other fund, or two arbitrage funds and no other: the arbitrage funds are why. One arbitrage fund alone: as any single fund */
    const cases: [BookRow[], string][] = [[[ALPHA, GAMMA], why], [[GAMMA, PSI], why], [[GAMMA], 'the scope holds fewer than two funds with equity'], [[GAMMA, DELTA], 'the scope holds fewer than two funds with equity']];
    for (const [book, named] of cases) {
      const { vm, r } = bookOf(book);
      const which = book.map((b) => b.name).join(', ');
      assert.ok(vm.unavailable, which);
      assert.ok(vm.unavailable.text.includes(named), `${which}: ${vm.unavailable.text}`);
      assert.equal(r.byId.get('overlap-counts'), vm.unavailable.text);
      assert.equal(r.byId.get('overlap-arbitrage-out'), OVERLAP_ARBITRAGE_NOTE, which);
      /* no sentence says the fund has no data or no company list: it has both */
      assert.doesNotMatch(r.text, /no data(?! date)|No fund here has a company list/i, which);
      if (!book.includes(ALPHA)) assert.equal(r.byId.get('overlap-asof'), 'No fund is compared here, so there is no data date to show.', which);
    }
  });

  test('the defaults are marked on screen; the legend; the scope sentence; no advice word, no en or em dash', () => {
    const { r } = bookOf(BOOK_K);
    assert.equal(r.byId.get('overlap-defaults'), M.OVERLAP_DEFAULTS);
    /* W-85: the heat bands left the defaults sentence (the owner ruled 15 / 35 / 50 on 7 Dec 2026) */
    assert.equal(M.OVERLAP_DEFAULTS, 'The line below which a fund is marked with its share in named companies (99.50% of the fund) and the longest list of pairs (200 rows) are fixed.');
    assert.equal(r.byId.get('overlap-legend'), 'The same fund No company in common Under 15% 15% to under 35% 35% to under 50% 50% or more');
    assert.equal(r.byId.get('overlap-scope-note'), M.OVERLAP_SCOPE_NOTE);
    assert.ok(!/[–—]/.test(r.text));
    assert.ok(!/\b(should|recommend|consider|safe|risky)\b/i.test(r.text));
  });
});

describe('W-33: the cases the reviews named', () => {
  test('a pair at 0.00% whose funds share a company is not labelled "No company in common"; one with none is', () => {
    const { result, holdings } = handResult(3, (a, b) => (a === 0 && b === 1 ? 0 : 20), (a, b) => (a === 0 && b === 1 ? 1 : a === 1 && b === 2 ? 0 : 3));
    const { vm, r } = screen(result, holdings);
    const cell = vm.matrix.cells[0]![1]!;
    /* W-37 (reviews V-27 F5, V-28 F6): told apart by text, not by colour alone */
    assert.equal(r.byId.get(cell.key), '0.00% 1 company in common');
    assert.equal(cell.heat, 'low');
    assert.ok(r.elements.includes('td.num heat heat-low'));
    assert.equal(vm.matrix.cells[1]![2]!.heat, 'none', 'a pair with no company in common');
  });

  test('fewer than two funds: the reason, never "0 of 0 pairs"; one fund ticked: asks for two', () => {
    const { scope, holdings } = debtScope([ALPHA, DELTA]);
    const one = screen(scope.overlap, holdings);
    assert.equal(one.r.byId.get('overlap-counts'), one.vm.unavailable!.text);
    assert.ok(!one.r.text.includes('0 of 0'));
    const { result, holdings: h3 } = handResult(3);
    const ticked = screen(result, h3, { ...NO_OVERLAP, selected: [2] });
    assert.equal(ticked.r.byId.get('overlap-counts'), 'Tick at least two funds to see their overlap (1 of 3 ticked).');
    assert.ok(!ticked.r.byId.has('overlap-matrix'));
  });

  test('30 or more funds: numbered columns, the table inside its own scrolling box (the page does not scroll)', () => {
    const { result, holdings } = handResult(31);
    const { vm, r } = screen(result, holdings);
    assert.equal(vm.matrix.fundIndexes.length, 31);
    const head = find(r && { type: M.OverlapScreen, props: { vm, choice: NO_OVERLAP, dispatch: () => undefined, scopeLabel: 'Family' } }, (p, tag) => tag === 'table' && p.id === 'overlap-matrix');
    assert.ok(head);
    assert.ok(r.elements.includes('div.table-scroll overlap-scroll'));
    /* each column header is the fund's number (its name for screen readers and in the row) */
    const abbrs: string[] = [];
    find({ type: M.OverlapScreen, props: { vm, choice: NO_OVERLAP, dispatch: () => undefined, scopeLabel: 'Family' } }, (p, tag) => {
      if (tag === 'abbr') abbrs.push(String(p.children));
      return false;
    });
    assert.deepEqual(abbrs, Array.from({ length: 31 }, (_, i) => String(i + 1)));
    const css = fs.readFileSync(path.join(REPO, 'app/src/ui/shell.css'), 'utf8');
    assert.match(css, /\.overlap-scroll \{ max-height: 36rem; overflow: auto; \}/);
    assert.match(css, /\.table-scroll \{ max-width: 100%; overflow-x: auto;/);
  });

  test('fund names with markup print as text, in the rows, the checkboxes and the pairs', () => {
    const { result, holdings } = handResult(2, () => 30, () => 2, (i) => (i === 0 ? MARKUP : 'Plain Synthetic Fund'));
    const { r } = screen(result, holdings, { ...NO_OVERLAP, thresholdPct: 10 });
    assert.ok([...r.text.matchAll(/<img src=x onerror=alert\(1\)>/g)].length >= 3);
    assert.ok(!r.elements.some((e) => e.startsWith('img')));
  });
});

describe('W-33: the controls ask the store, they compute nothing', () => {
  test('a chip sends its funds (the view\'s union); a second chip joins them; pressed again it is taken off', () => {
    const { result, holdings } = handResult(4);
    const s = screen(result, holdings);
    const chip = s.vm.chips.find((c) => c.dimension === 'category' && c.label === 'Large Cap')!;
    find(s.node, (p) => p['data-chip'] === chip.id)!.onClick!.call(null);
    assert.deepEqual(s.sent.at(-1), { type: 'overlap-chips', chips: [chip.id], selected: chipUnion(s.vm.chips, [chip.id]) });
    assert.deepEqual(chipUnion(s.vm.chips, [chip.id]), [0, 2]);
    const on = screen(result, holdings, { selected: [0, 2], thresholdPct: 0, chips: [chip.id] });
    const other = on.vm.chips.find((c) => c.dimension === 'category' && c.label === 'Flexi Cap')!;
    (find(on.node, (p) => p['data-chip'] === other.id)!.onClick as () => void)();
    assert.deepEqual(on.sent.at(-1), { type: 'overlap-chips', chips: [chip.id, other.id], selected: [0, 1, 2, 3] });
    (find(on.node, (p) => p['data-chip'] === chip.id)!.onClick as () => void)();
    assert.deepEqual(on.sent.at(-1), { type: 'overlap-chips', chips: [], selected: null });
    assert.equal(find(on.node, (p) => p['data-chip'] === chip.id)!['aria-pressed'], 'true');
  });

  test('a checkbox, the threshold slider and the two buttons send their action', () => {
    const { result, holdings } = handResult(3);
    const s = screen(result, holdings);
    (find(s.node, (p) => p['data-fund'] === '1')!.onChange as (e: unknown) => void)({ currentTarget: { checked: false } });
    (find(s.node, (p) => p.id === 'overlap-threshold')!.onChange as (e: unknown) => void)({ currentTarget: { value: '45' } });
    (find(s.node, (p) => p.id === 'overlap-none')!.onClick as () => void)();
    (find(s.node, (p) => p.id === 'overlap-all')!.onClick as () => void)();
    assert.deepEqual(s.sent, [
      { type: 'overlap-fund', index: 1, on: false }, { type: 'overlap-threshold', pct: 45 },
      { type: 'overlap-funds', selected: [] }, { type: 'overlap-funds', selected: null },
    ]);
  });

  test('the count text is the view-model\'s sentence', () => {
    const { vm } = bookPhi({ ...NO_OVERLAP, thresholdPct: 45 });
    assert.equal(C.overlapCountText(vm), '1 of 3 pairs among the 3 selected funds is at or above 45.00%.');
  });
});
