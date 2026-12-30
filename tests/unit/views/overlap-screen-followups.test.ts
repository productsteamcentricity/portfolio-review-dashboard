// covers: U-26 E-40 KI-001 KI-002 KI-030 D-029 CR-0076
// M4b V6 Part 1 (W-37): the follow-ups of the overlap screen's two reviews (V-27 code, V-28 financial), each on the printed
// text: (a) the data date of the company lists beside the table, none lent to a fund whose list records none; (b) the gross
// measure of a hybrid fund said once, marked as a default awaiting the owner; (c) the mark of a fund under the
// 99.5% line says what share of the fund is in named companies (true for a hybrid), and a pair printing 100.00% under 100 says
// why; (d) a pair at 0.00% with a company in common told apart from one with none by text; (e) the pairs list capped, with a
// true "showing n of m"; (f) the threshold printed one way, "1 company", the count sentence with its verb; (g) markup names
// print as text in the row header, the column header, the checkbox label, the chips and the not-covered list (an HTML
// serialiser that escapes as Preact does, so a raw sink such as dangerouslySetInnerHTML puts the markup back and fails).
//
// Known answers by hand: 25 funds, pair (a, b) at ((a + b) mod 60)%: the pairs at or above 1% are the 300 pairs less those with
// a + b = 0 or 60 (none: a + b runs 1 to 47), so all 300; the list draws the 200 largest; the counts sentence says 300 of 300.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { REPO } from '../../helpers/sheetjs.ts';
import { BETA, BOOK_K, BOOK_PHI, MARKUP, PHI, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { ClientId, HoldingId } from '../../../app/src/model/ids.ts';
import type { OverlapFund, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import { LISTED_IN_PART_NOTE, OVERLAP_MEASURE_NOTE, PAIRS_LIST_MAX, buildOverlapVM, overlapCountSentence, type OverlapHolding } from '../../../app/src/views/overlap.ts';
import { NO_OVERLAP, type OverlapChoice } from '../../../app/src/ui/store.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const M = await loadTsx(path.join(REPO, 'app/src/ui/components/overlap-matrix.tsx')) as { OverlapScreen: (p: unknown) => unknown };

const prov = { sources: ['test'], method: 'by hand' };
const NO_DATE: Value<DayNumber> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the embedded data records no as-on date for this block' };
const OCT31: Value<DayNumber> = { kind: 'value', v: ymdToDay(2026, 10, 31)!, unit: 'day', prov } as unknown as Value<DayNumber>;

type Opt = { pct?: (a: number, b: number) => number; common?: (a: number, b: number) => number; name?: (i: number) => string; asOn?: (i: number) => Value<DayNumber>; listed?: (i: number) => number; client?: string; notCovered?: string };
function hand(n: number, o: Opt = {}): { result: OverlapResult; holdings: OverlapHolding[] } {
  const name = o.name ?? ((i: number) => `Fund ${i + 1} Synthetic Flexi Cap Fund`);
  const holdings: OverlapHolding[] = Array.from({ length: n }, (_, i) => ({
    id: `h${i}` as HoldingId, instrumentName: name(i), assetClass: 'Equity', product: 'Mutual Funds', categoryLabel: name(i),
    clientId: o.client ? 'c1' as ClientId : null, clientLabel: o.client ?? null, distributorId: null, distributorLabel: null,
  }));
  const funds: OverlapFund[] = holdings.map((h, i) => ({
    index: i, sourceKey: h.instrumentName, label: h.instrumentName, provider: 'equity-vendor', asOn: (o.asOn ?? (() => NO_DATE))(i),
    holdingIds: [h.id], clientIds: o.client ? ['c1' as ClientId] : [], distributorIds: [], cmv: present(1, 'cr', prov), companies: i === 0 ? 1 : 10,
    listedPct: present((o.listed ?? (() => 100))(i), 'pct', prov), weightPct: present(1, 'pct', prov), hybrid: false,
  }));
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push({ a, b, pct: present((o.pct ?? ((x, y) => (x + y) % 60))(a, b), 'pct', prov), commonCompanies: (o.common ?? (() => 1))(a, b) });
  const notCovered = o.notCovered ? [{ holdingId: 'nc' as HoldingId, code: 'sleeve-not-in-analytics' as const, cmv: present(2, 'cr', prov), reason: 'The analytics do not carry this scheme' }] : [];
  if (o.notCovered) holdings.push({ ...holdings[0]!, id: 'nc' as HoldingId, instrumentName: o.notCovered });
  return { result: { funds, pairs, unavailable: null, notCovered }, holdings };
}
function screen(x: { result: OverlapResult; holdings: readonly OverlapHolding[] }, choice: OverlapChoice = NO_OVERLAP) {
  const all = x.result.funds.map((f) => f.index);
  const vm = buildOverlapVM({ result: x.result, holdings: x.holdings, selection: selectOverlap(x.result, { selected: choice.selected ?? all, thresholdPct: choice.thresholdPct }) });
  const node = { type: M.OverlapScreen, props: { vm, choice, dispatch: () => undefined, scopeLabel: 'Family' } };
  return { vm, node, r: render(node) };
}

// ---------------------------------------------------------------------------------------------------------------
// An HTML serialiser of a rendered tree, escaping text and attributes as Preact does; a raw sink (dangerouslySetInnerHTML)
// is written raw, as the browser would receive it.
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

describe('W-37 Part 1 a: the data date beside the overlap table', () => {
  test('a recorded date is printed; a list with no date is said so and lent none', () => {
    const dated = screen(hand(3, { asOn: (i) => (i < 2 ? OCT31 : NO_DATE) }));
    /* W-39 item 3 (review V-33 F3): the funds whose lists record no date are named, with the number they carry in the matrix */
    assert.equal(dated.r.byId.get('overlap-asof'), 'Company lists as on 31 Oct 2026; the company list of 1 fund records no date: 3. Fund 3 Synthetic Flexi Cap Fund.');
    const two = screen(hand(4, { asOn: (i) => (i === 1 ? OCT31 : i === 3 ? OCT31 : NO_DATE) }));
    assert.equal(two.r.byId.get('overlap-asof'), 'Company lists as on 31 Oct 2026; the company lists of 2 funds record no date: 1. Fund 1 Synthetic Flexi Cap Fund; 3. Fund 3 Synthetic Flexi Cap Fund.');
    const marked = screen(hand(2, { asOn: (i) => (i === 0 ? OCT31 : NO_DATE), name: (i) => (i === 0 ? 'Fund A' : `${MARKUP} Fund B`) }));
    assert.ok(marked.r.byId.get('overlap-asof')!.endsWith(`no date: 2. ${MARKUP} Fund B.`), 'printed as text');
    assert.ok(!html(elements(marked.node, (t, p) => t === 'p' && p.id === 'overlap-asof')[0]).includes(MARKUP), 'escaped');
    const all = screen(hand(2, { asOn: () => OCT31 }));
    assert.equal(all.r.byId.get('overlap-asof'), 'Company lists as on 31 Oct 2026.');
    /* book K: three funds, the embedded blocks record no date: none is lent */
    const { scope, holdings } = debtScope(BOOK_K);
    const k = screen({ result: scope.overlap, holdings });
    assert.equal(k.r.byId.get('overlap-asof'), 'The company lists of these funds record no date.');
    assert.ok(!/\d{4}/.test(k.r.byId.get('overlap-asof')!));
  });
});

describe('W-37 Part 1 b and c: the measure and the mark of a fund under the line', () => {
  test('W-98: the measure of a hybrid fund, one sentence, the owner\'s words (CR-0076: without "or arbitrage"), no default tail', () => {
    const { r } = screen(hand(2));
    assert.equal(r.byId.get('overlap-measure'), OVERLAP_MEASURE_NOTE);
    assert.equal(OVERLAP_MEASURE_NOTE, 'A hybrid fund is measured on the whole fund: its shares as held, before short futures are netted off (gross); its debt and cash count as "no overlap".');
    assert.ok(!/house default/.test(OVERLAP_MEASURE_NOTE));
    /* W-85: no hybrid fund ticked, no list of the hybrid funds */
    assert.equal(r.byId.has('overlap-hybrid-note'), false);
  });

  test('W-85: through the engine: the list of the hybrid funds names Beta and Phi, right after the measure sentence; on book K, whose arbitrage fund is left out (CR-0076), Beta alone', () => {
    const k = debtScope(BOOK_K);
    assert.equal(screen({ result: k.scope.overlap, holdings: k.holdings }).r.byId.get('overlap-hybrid-note'), `This applies to: 2. ${BETA.name}.`);
    const { scope, holdings } = debtScope(BOOK_PHI);
    const { vm, r } = screen({ result: scope.overlap, holdings });
    const note = `This applies to: 2. ${BETA.name}; 3. ${PHI.name}.`;
    assert.equal(r.byId.get('overlap-hybrid-note'), note);
    assert.equal(vm.hybridNote, note);
    const ids = elements(screen({ result: scope.overlap, holdings }).node, (t, p) => t === 'p' && typeof p.id === 'string').map((p) => p.props.id);
    assert.equal(ids.indexOf('overlap-hybrid-note'), ids.indexOf('overlap-measure') + 1);
    /* one fund ticked: no matrix, no note */
    assert.equal(screen({ result: scope.overlap, holdings }, { ...NO_OVERLAP, selected: [1] }).r.byId.has('overlap-hybrid-note'), false);
  });

  test('the hybrid funds (60.00% and 70.00%) are marked with their share in named companies, never "listed in part"', () => {
    const { scope, holdings } = debtScope(BOOK_PHI);
    const { vm, r } = screen({ result: scope.overlap, holdings });
    assert.deepEqual(vm.funds.map((f) => f.listedMark), ['90.00% in named companies', '60.00% in named companies', '70.00% in named companies']);
    assert.ok(!r.text.includes('listed in part'));
    const rowHeads = elements(screen({ result: scope.overlap, holdings }).node, (t, p) => t === 'th' && p.scope === 'row').map((e) => render(e).text);
    assert.equal(rowHeads[1], '2. Beta Balanced Advantage Fund-Reg(G)60.00% in named companies');
    assert.ok(r.text.includes('1 company, 60.00% of the fund in named companies, marked)'), 'the checkbox label');
    assert.ok(vm.notes.some((n) => n.id === 'listed-in-part' && n.text === LISTED_IN_PART_NOTE));
    assert.match(LISTED_IN_PART_NOTE, /less than 99\.50% of its value in companies its source names; the rest is debt, cash or holdings the source does not name\./);
  });

  test('a pair from 99.50% prints 100.00%: the note says why', () => {
    const { vm } = screen(hand(2, { pct: () => 100, listed: () => 99.7 }));
    assert.match(vm.notes.find((n) => n.id === 'overlap-def')!.text, /A pair from 99\.50% up prints 100\.00%: the engine reads the two as the same portfolio\.$/);
  });
});

describe('W-37 Part 1 d: 0.00% with a company in common, by text', () => {
  test('Beta and Phi (none in common) read "No company in common" in the cell; a 0.00% pair with one reads "1 company in common"', () => {
    const { scope, holdings } = debtScope(BOOK_PHI);
    const k = screen({ result: scope.overlap, holdings });
    const bg = k.vm.matrix.cells[1]![2]!;
    assert.equal(k.r.byId.get(bg.key), '0.00% No company in common');
    const one = screen(hand(3, { pct: (a, b) => (a === 0 && b === 1 ? 0 : 20) }));
    assert.equal(one.r.byId.get(one.vm.matrix.cells[0]![1]!.key), '0.00% 1 company in common');
    assert.equal(one.vm.matrix.cells[0]![1]!.commonShown, true);
    /* a cell that does not print 0.00% shows the words in its title, and (W-39 item 6, review V-32 F3) gives them to a screen
       reader and to the page's text in a visually hidden span; the cell is the span's containing block (shell.css), so the
       spans of a 207-fund matrix stay inside its scroll box and never widen the page (the browser check asserts it) */
    const c = one.vm.matrix.cells[0]![2]!;
    assert.equal(c.commonShown, false);
    const td = elements(one.node, (t, p) => t === 'td' && p['data-key'] === c.key)[0]!;
    assert.equal(td.props.title, '1 company in common');
    assert.equal(one.r.byId.get(c.key), '20.00%, 1 company in common');
    assert.deepEqual(elements(td, (t, p) => t === 'span' && p.class === 'sr-only').map((e) => html(e)), ['<span class="sr-only">, 1 company in common</span>']);
    /* the diagonal and a 0.00% cell carry no hidden span: the diagonal has no count, the 0.00% cell prints its words */
    assert.equal(elements(one.node, (t, p) => t === 'span' && p.class === 'sr-only').length, one.vm.matrix.cells.flat().filter((x) => x.kind === 'pair' && !x.commonShown && x.commonText !== null).length);
    const css = readFileSync(path.join(REPO, 'app/src/ui/shell.css'), 'utf8');
    assert.match(css, /table\.data\.overlap-matrix tbody td \{ position: relative; \}/, 'the cell contains its hidden span');
  });
});

describe('W-37 Part 1 e: the pairs list is capped, with a true "showing n of m"', () => {
  test(`25 funds at 1%: 300 pairs at or above, ${PAIRS_LIST_MAX} drawn, the sentence says so; the counts stay 300 of 300`, () => {
    const s = screen(hand(25), { ...NO_OVERLAP, thresholdPct: 1 });
    assert.equal(PAIRS_LIST_MAX, 200);
    assert.equal(s.vm.counts.pairsShown, 300);
    assert.equal(s.vm.counts.pairsListed, 200);
    assert.equal(s.vm.pairs.length, 200);
    assert.equal(elements(s.node, (t, p) => t === 'tr' && typeof p['data-key'] === 'string' && (p['data-key'] as string).startsWith('overlap.pair.')).length, 200);
    assert.equal(s.r.byId.get('overlap-pairs-shown'), 'Showing 200 of 300 pairs at or above 1.00%, the largest first: the list stops at 200 rows; a higher threshold or fewer funds ticked lists fewer pairs.');
    assert.equal(s.r.byId.get('overlap-counts'), '300 of 300 pairs among the 25 selected funds are at or above 1.00%.');
    /* the largest first: the first drawn is 47.00% (funds 23 and 24), the last drawn the 200th largest */
    assert.equal(s.vm.pairs[0]!.figure.display.text, '47.00%');
  });

  test('a short list says it shows them all; one pair says "the 1 pair"', () => {
    const { scope, holdings } = debtScope(BOOK_PHI);
    assert.equal(screen({ result: scope.overlap, holdings }, { ...NO_OVERLAP, thresholdPct: 10 }).r.byId.get('overlap-pairs-shown'), 'Showing all 2 pairs at or above 10.00%, largest first.');
    assert.equal(screen({ result: scope.overlap, holdings }, { ...NO_OVERLAP, thresholdPct: 45 }).r.byId.get('overlap-pairs-shown'), 'Showing the 1 pair at or above 45.00%, largest first.');
  });
});

describe('W-37 Part 1 f: one threshold text; the wording slips', () => {
  test('a threshold of 33.3333 prints 33.33% in the label, the slider\'s words, the caption and the counts', () => {
    const s = screen(hand(3, { pct: () => 40 }), { ...NO_OVERLAP, thresholdPct: 33.3333 });
    assert.equal(s.r.byId.get('overlap-threshold-value'), '33.33%');
    assert.equal(elements(s.node, (t, p) => t === 'input' && p.id === 'overlap-threshold')[0]!.props['aria-valuetext'], '33.33%');
    assert.equal(s.r.byId.get('overlap-pairs-caption'), 'Pairs at or above 33.33%, largest first');
    assert.equal(s.r.byId.get('overlap-counts'), '3 of 3 pairs among the 3 selected funds are at or above 33.33%.');
    assert.ok(!s.r.text.includes('33.3333'));
    const none = screen(hand(3, { pct: () => 5 }), { ...NO_OVERLAP, thresholdPct: 33.3333 });
    assert.equal(none.r.byId.get('overlap-pairs-none'), 'No pair of the funds ticked is at or above 33.33%.');
  });

  test('"1 company", never "1 companies"; the count sentence has its verb, "is" for one', () => {
    const s = screen(hand(2, { pct: () => 30 }), { ...NO_OVERLAP, thresholdPct: 10 });
    assert.equal(s.vm.funds[0]!.companiesText, '1 company');
    assert.equal(s.vm.funds[1]!.companiesText, '10 companies');
    assert.ok(!s.r.text.includes('1 companies'));
    assert.equal(overlapCountSentence(s.vm), '1 of 1 pair among the 2 selected funds is at or above 10.00%');
  });
});

describe('W-37 Part 1 g: markup names print as text in every place they are shown', () => {
  const NAME = `${MARKUP} "Quoted" & Co Fund`;
  const ESCAPED = esc(NAME);
  const s = screen(hand(2, { pct: () => 30, name: () => NAME, client: NAME, notCovered: NAME }), { ...NO_OVERLAP, thresholdPct: 10 });
  const check = (what: string, els: VNode[], attr = false) => {
    assert.ok(els.length > 0, `${what}: found`);
    for (const e of els) {
      const h = html(e);
      assert.ok(!h.includes(MARKUP), `${what}: no raw markup: ${h}`);
      assert.ok(h.includes(attr ? escAttr(NAME) : ESCAPED), `${what}: the name as text: ${h}`);
    }
  };
  test('the row header', () => check('row header', elements(s.node, (t, p) => t === 'th' && p.scope === 'row')));
  test('the column header (its title and its screen-reader name)', () => {
    const heads = elements(s.node, (t, p) => t === 'th' && p.scope === 'col' && p.class === 'num').filter((e) => html(e).includes('<abbr'));
    assert.equal(heads.length, 2);
    check('column header', heads, true);
    check('column header name', elements(heads, (t, p) => t === 'span' && p.class === 'sr-only overlap-col-name'));
  });
  test('the checkbox label', () => check('checkbox label', elements(s.node, (t, p) => t === 'span' && p.class === 'overlap-fund-label')));
  test('the chips', () => check('chip', elements(s.node, (t, p) => t === 'button' && typeof p['data-chip'] === 'string' && /^(category|client):/.test(p['data-chip'] as string))));
  test('the not-covered list', () => check('not covered', elements(s.node, (t, p) => t === 'span' && p.class === 'overlap-nc-label')));
  test('the pairs list', () => check('pair row', elements(s.node, (t, p) => t === 'tr' && typeof p['data-key'] === 'string' && (p['data-key'] as string).startsWith('overlap.pair.'))));
});
