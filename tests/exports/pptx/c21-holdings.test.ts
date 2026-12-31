// covers: E-57 DA-23 BR-7.1 BR-9.5 BR-9.6 KI-110 KI-122 KI-090 M3
// Slide C-21 holdings-sheet (deck-design-system.md §4, §2.3, §5, §7; Q-34; D-031) on synthetic books
// (tests/helpers/sample-review.ts): sort by CMV within product as the view-model gives it, adjacent distributor merges
// on the slide only, 0.5 pt #D9D9D9 borders, pagination by measured heights with the header and Grand Total on every
// page, "(n/N)" titles, no group header ending a page, no row below the footnote line, negatives, the figures the
// view-model's, the text lint, the preview marker through the frame builder, and two builds identical. CR-0039: the title
// names the client, a dash is "NA", the footnote takes two lines at most and nothing goes to the slide notes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { Review } from '../../../app/src/model/review.ts';
import { buildHoldingsVM, UNITS_SOLD, type HoldingsVM } from '../../../app/src/views/holdings.ts';
import type { CellDisplay } from '../../../app/src/views/format.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { CHROME, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { paginateTable } from '../../../app/src/exports/pptx/paginate.ts';
import { C21_NAMES, c21Renderer, c21Title, distributorSpans, renderC21 } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { sampleReview } from '../../helpers/sample-review.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER, rowSpans, spaced, tableSizes } from './sheet-deck.ts';
import { NOW } from './sample-vm.ts';

const WHITE = 'FFFFFF';
const RED = '931621';
const opts = { logo: null, measure: cambria, previewMarker: null };

/** A value of the book with another number (provenance kept). */
function num<T extends { kind: string }>(v: T, x: number): T {
  return { ...v, kind: 'value', v: x } as unknown as T;
}

/**
 * A client of 40 table rows: Equity / Mutual Funds with `equity` instruments, Debt / Mutual Funds with `debt`, built
 * from the standard book's holdings of Sample Client A. Instrument k has CMV 0.10 + k x 0.01 Cr. and invested 0.02 Cr.
 * more (a loss), given in a scrambled order. Distributors by CMV rank within Equity: ranks 1 and 2 Alpha, 3 Beta, the
 * rest Alpha; every Debt instrument Beta.
 */
function bigClient(equity: number, debt: number): { review: Review; vm: HoldingsVM } {
  const base = sampleReview('standard');
  const eqT = base.holdings.find((h) => h.instrumentName.startsWith('Sample Bluechip')) as Holding;
  const dtT = base.holdings.find((h) => h.instrumentName.startsWith('Sample Corporate Bond')) as Holding;
  const make = (t: Holding, tag: string, count: number, dist: (rank: number) => string): Holding[] => {
    const out: Holding[] = [];
    for (let k = 1; k <= count; k++) {
      const cmv = Math.round((0.10 + k * 0.01) * 100) / 100;
      const rank = count - k + 1; // the largest CMV is rank 1
      out.push({
        ...t, id: `${t.id}-${tag}${k}` as Holding['id'], instrumentName: `Synthetic ${tag} Fund ${String(k).padStart(2, '0')}`,
        cmv: num(t.cmv, cmv), invested: num(t.invested, Math.round((cmv + 0.02) * 100) / 100), fileGain: num(t.fileGain, -0.02),
        distributorLabel: dist(rank),
      });
    }
    // scrambled: odd k first, then even k
    return [...out.filter((_h, i) => i % 2 === 0), ...out.filter((_h, i) => i % 2 === 1)];
  };
  const holdings = [
    ...make(eqT, 'Equity', equity, (r) => (r === 3 ? 'Beta Distributor' : 'Alpha Distributor')),
    ...make(dtT, 'Debt', debt, () => 'Beta Distributor'),
  ];
  const review = { ...base, holdings };
  return { review, vm: buildHoldingsVM(review) };
}

const titleOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome title')!.text;
const footOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')!.text;
const deck = (t: string): string => (t === MISSING_MARKER ? 'NA' : t);
const heads = (vm: HoldingsVM): string[] => vm.columns.map((c) => c.label.replace(/\((Cr|L)\.?\)/, (_a, u: string) => `(\u20b9 ${u})`));
const cellText = (s: Slide, r: number, c: number): string => s.tables[0]!.rows[r]!.cells[c]!.text;

test('the standard book: one page per client, the view-model\'s rows, columns and figures, one merge', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const { inv, result } = await deckOf((p) => renderC21(p, vm, opts));
  assert.equal(result.pages, 2);
  assert.equal(inv.slides.length, 2);
  const [a, b] = inv.slides as [Slide, Slide];
  assert.deepEqual([a, b].map(titleOf), ['PORTFOLIO HOLDINGS: SAMPLE CLIENT A', 'PORTFOLIO HOLDINGS: SAMPLE CLIENT B']);
  const t = a.tables[0]!;
  assert.deepEqual(t.rows[0]!.cells.map((c) => spaced(c.text)), heads(vm));
  assert.deepEqual(t.rows.slice(1).map((r) => r.cells[0]!.text), vm.clients[0]!.rows.map((r) => r.name));
  // Cross-output: every figure on the slide is the view-model's, without a mark, a dash as "NA".
  for (const f of result.figures) {
    const s = inv.slides[f.page - 1]!;
    const [, row, col] = f.cell.split(':').map(Number) as [number, number, number];
    const client = vm.clients.find((c) => c.key === f.client)!;
    const d = client.rows[f.row]!.cells[f.column];
    assert.equal(s.tables[0]!.rows[row]!.cells[col]!.text, deck(d.text));
  }
  assert.equal(result.figures.length, (8 + 10) * 7);
  // Q-34, known answer: Client A's two Equity instruments are both Centricity: one merged cell over 2 rows; the Debt
  // instrument (Other Distributor) stands alone. Client B has no two adjacent instruments with one label.
  assert.deepEqual(rowSpans(a), [2]);
  assert.deepEqual(rowSpans(b), []);
  assert.deepEqual(result.merges.map((m) => [m.page, m.row, m.span, m.label]), [[1, 3, 2, 'Centricity']]);
  // D-031: 0.5 pt #D9D9D9 on every edge of every cell.
  for (const s of inv.slides) {
    // A cell a merge covers (<a:tc vMerge="1">) has no properties of its own: the merged cell's borders stand for it.
    const covered = (s.xml.match(/<a:tc\b[^>]*\bvMerge="1"/g) ?? []).length;
    assert.equal(covered, rowSpans(s).reduce((a, x) => a + x - 1, 0));
    let bare = 0;
    for (const row of s.tables[0]!.rows) {
      for (const c of row.cells) {
        if (c.paragraphs === 0 && c.borders.L === null) { bare += 1; continue; }
        for (const e of ['L', 'R', 'T', 'B'] as const) assert.deepEqual(c.borders[e], { width: 0.5, colour: 'D9D9D9' });
      }
    }
    assert.equal(bare, covered);
    assertContentArea(s);
    assertLint(s);
  }
  // §2.3: the header row ink, white bold, centred; asset grey75, product grey85, Grand Total ink.
  assert.equal(t.rows[0]!.cells[0]!.fill, '000000');
  assert.deepEqual([t.rows[1]!.cells[0]!.fill, t.rows[2]!.cells[0]!.fill, t.rows[3]!.cells[0]!.fill, t.rows[8]!.cells[0]!.fill], ['BFBFBF', 'D9D9D9', 'FFFFFF', '000000']);
  assert.equal(t.rows[3]!.cells[0]!.align, 'l');
  assert.equal(t.rows[3]!.cells[4]!.align, 'ctr');
  // The footnote: the client's caption (KI-121), from the view-model, then what "(w)" says (CR-0085); no slide notes.
  assert.equal(footOf(a), `${vm.clients[0]!.caption} w: weighted by market value, from the base file's XIRR; BMXIRR the same way.`);
  assert.deepEqual([a.notes, b.notes], ['', '']);
});

test('CR-0039: the title names the client; one too long for the line loses the first word, then its end', () => {
  assert.equal(c21Title('Sample Client A', 1, cambria), 'Portfolio Holdings: Sample Client A');
  const long = 'Sample Invented Family Trust of the Second Branch and Its Descendants, Private Arrangement Number Two';
  const t = c21Title(long, 3, cambria);
  assert.match(t, /^Holdings: Sample Invented .*\.\.\.$/);
  assert.ok(cambria.width(`${t.toUpperCase()} (3/3)`, typeSize('title'), true) <= CHROME.title.w);
});

test('CR-0035: a short table fills its slide; eighteen funds, two slides before, are one', async () => {
  const tableOf = async (equity: number, debt: number) => {
    const { vm } = bigClient(equity, debt);
    const { inv } = await deckOf((p) => renderC21(p, vm, opts));
    return inv.slides.map((s) => s.tables[0]!);
  };
  const [short] = await tableOf(2, 0);
  assert.ok(short!.rows[0]!.cells[0]!.runs[0]!.size >= 13, 'two funds: large type');
  assert.ok(short!.rows.slice(1).every((r) => Math.abs(r.h - 39.6) < 0.02), 'and the greatest row, 0.55 in');
  // CR-0039: the area is 423.36 pt high. By hand at 9.5 pt with 3.6 pt margins: a header of two lines 2 x 9.5 x 1.2 + 7.2 = 30 and
  // 21 rows of at least 18.72 pt = 393.12, 423.12 in all.
  const long = await tableOf(18, 0);
  assert.deepEqual(long.map((t) => t.rows.length), [22]);
  const h = long[0]!.rows.reduce((a, r) => a + r.h, 0);
  assert.ok(h > 423 && h <= 423.4, `the table fills the content area (${h.toFixed(1)})`);
});

test('a 40-row client: sort, two pages, header and Grand Total on each, four merges, a negative Grand Total', async () => {
  const { vm } = bigClient(20, 15);
  const rows = vm.clients[0]!.rows;
  assert.equal(rows.length, 40);
  const { inv, result } = await deckOf((p) => renderC21(p, vm, opts));
  // CR-0039. By hand at 9.5 pt: a header of two lines, 30 pt, leaves 393.36 for rows of 18.72 pt: 21, the Grand Total among them.
  // The 39 body rows take 20 and 19: page 1 Equity, Mutual Funds, ranks 1 to 18; page 2 ranks 19 and 20, Debt, Mutual Funds,
  // the 15 Debt funds. A continuation page does not repeat the group rows of the page before. The rows grow to 393.36 / 21.
  assert.equal(result.pages, 2);
  assert.deepEqual(inv.slides.map((s) => s.tables[0]!.rows.length), [22, 21]);
  for (const s of inv.slides) {
    const [head, ...rest] = s.tables[0]!.rows;
    assert.ok(Math.abs(head!.h - 30) < 0.02 && rest.every((r) => Math.abs(r.h - 18.73) < 0.02), 'one row height on every page');
    assert.deepEqual(tableSizes(s), [9.5]);
  }
  assert.deepEqual(inv.slides.map(titleOf), ['PORTFOLIO HOLDINGS: SAMPLE CLIENT A (1/2)', 'PORTFOLIO HOLDINGS: SAMPLE CLIENT A (2/2)']);
  assert.deepEqual([1, 2, 3, 4].map((r) => cellText(inv.slides[1]!, r, 0)), ['Synthetic Equity Fund 02', 'Synthetic Equity Fund 01', 'Debt', 'Mutual Funds']);
  for (const s of inv.slides) {
    const t = s.tables[0]!;
    assert.deepEqual(t.rows[0]!.cells.map((c) => spaced(c.text)), heads(vm), 'header on every page');
    assert.equal(t.rows[t.rows.length - 1]!.cells[0]!.text, 'Grand Total', 'Grand Total on every page');
    assertContentArea(s);
    assertLint(s);
  }
  // Q-34, sort within product: the instruments were given scrambled; the slide lists them by CMV, highest first.
  const eqCmv = [...inv.slides[0]!.tables[0]!.rows.slice(3, 21), ...inv.slides[1]!.tables[0]!.rows.slice(1, 3)].map((r) => r.cells[4]!.text);
  assert.deepEqual(eqCmv, Array.from({ length: 20 }, (_x, i) => (0.10 + (20 - i) * 0.01).toFixed(2)));
  assert.equal(cellText(inv.slides[0]!, 3, 0), 'Synthetic Equity Fund 20');
  // Merges, by hand: page 1 holds Equity ranks 1 to 18: Alpha 1 and 2 (span 2), Beta 3 alone, Alpha 4 to 18 (span 15).
  // Page 2: Alpha 19 and 20 (span 2: not merged across the page break), then the 15 Debt rows, all Beta.
  assert.deepEqual(inv.slides.map(rowSpans), [[2, 15], [2, 15]]);
  assert.equal(result.merges.length, 4);
  // KI-090, §2.3: every instrument's gain is -0.02 in red; the Grand Total's -0.70 (35 x -0.02) stays white on black.
  const p1 = inv.slides[0]!.tables[0]!;
  assert.equal(p1.rows[3]!.cells[5]!.text, '-0.02');
  assert.equal(p1.rows[3]!.cells[5]!.runs[0]!.colour, RED);
  const grand = p1.rows[p1.rows.length - 1]!;
  assert.equal(grand.cells[5]!.text, '-0.70');
  assert.equal(grand.cells[5]!.runs[0]!.colour, WHITE);
  assert.equal(grand.cells[5]!.fill, '000000');
});

test('KI-122: a page never ends with a group header; the asset and product rows move with their instruments', async () => {
  // Equity 16 and Debt 15: at the least size 20 body rows fit a page, but; page 1 holds Equity's 18, and page 2 starts
  // with Debt, whose two group rows never close page 1.
  const { vm } = bigClient(16, 15);
  const { inv } = await deckOf((p) => renderC21(p, vm, opts));
  assert.equal(inv.slides.length, 2);
  const p1 = inv.slides[0]!.tables[0]!.rows;
  assert.equal(p1.length, 1 + 18 + 1);
  assert.equal(p1[p1.length - 2]!.cells[0]!.text, 'Synthetic Equity Fund 01');
  assert.equal(inv.slides[1]!.tables[0]!.rows[1]!.cells[0]!.text, 'Debt');
  // The rule itself over any rows: a run of group headers at a page end moves as one.
  const kinds = { isTotal: (r: string) => r === 'T', isGroupHeader: (r: string) => r === 'A' || r === 'P' };
  const pages = paginateTable(['A', 'P', 'i', 'A', 'P', 'i', 'i', 'T'], [10, 10, 10, 10, 10, 10, 10, 10], { top: 0, bottom: 70 }, { top: 0, bottom: 70 }, 10, kinds);
  assert.deepEqual(pages.map((p) => p.rows.join('')), ['APiT', 'APiiT']);
});

test('F4, paginateTable: with group depths, a continuation page repeats the open group rows, and they take room', () => {
  const kinds = {
    isTotal: (r: string) => r === 'T', isGroupHeader: (r: string) => r[0] === 'A' || r[0] === 'P',
    groupDepth: (r: string) => (r[0] === 'A' ? 0 : 1),
  };
  const rows = ['A1', 'P1', 'i1', 'i2', 'i3', 'i4', 'i5', 'P2', 'i6', 'T'];
  const pages = paginateTable(rows, rows.map(() => 10), { top: 0, bottom: 70 }, { top: 0, bottom: 70 }, 10, kinds);
  // Room 70 - header 10 - total 10 = 50, five rows of 10: page 1 A1 P1 i1 i2 i3; page 2 repeats A1 P1 (20), leaving
  // three rows, i4 i5 P2, and P2 (a group row never ends a page) moves on; page 3 repeats A1 only (P2 opens its own
  // product), then P2 i6.
  assert.deepEqual(pages.map((p) => p.rows.join(' ')), ['A1 P1 i1 i2 i3 T', 'A1 P1 i4 i5 T', 'A1 P2 i6 T']);
  assert.deepEqual(pages.map((p) => p.repeated), [0, 2, 1]);
});

test('KI-110: a three-line name is measured, and no row passes the footnote line', async () => {
  const { review } = bigClient(20, 15);
  const long = 'Synthetic Equity Fund with a very long name that wraps over several lines in the instrument column of the sheet slide';
  const holdings = review.holdings.map((h, i) => (i < 6 ? { ...h, instrumentName: `${long} ${i}` } : h));
  const vm = buildHoldingsVM({ ...review, holdings });
  const { inv } = await deckOf((p) => renderC21(p, vm, opts));
  assert.ok(inv.slides.length >= 2);
  const tall = inv.slides[0]!.tables[0]!.rows.find((r) => r.cells[0]!.text.startsWith(long))!;
  assert.ok(tall.h > 16.8 + 1, `a wrapped name gets a taller row (${tall.h})`);
  for (const s of inv.slides) assertContentArea(s);
});

/** A long synthetic note of the view-model (about 190 characters). */
const longNote = (k: number): string => `Synthetic note ${k} of the holdings view-model, long enough that two or three of them fill the two lines of the footnote and the rest must be left out of the slide of the page.`;
const dash = (status: CellDisplay['footnoteStatus']): CellDisplay => ({ text: MISSING_MARKER, marker: null, footnoteStatus: status, negative: false });

test('CR-0039: the footnote takes two lines at most, whatever the notes; a missing figure is "NA" with one sentence; no slide notes', async () => {
  const vm = structuredClone(buildHoldingsVM(sampleReview('standard')));
  const a = vm.clients[0]!;
  a.notes = [...a.notes, longNote(1), longNote(2), longNote(3), longNote(4)];
  const items = a.rows.filter((r) => r.level === 'item');
  [STATUS.NOT_DISCLOSED, STATUS.NOT_AVAILABLE, STATUS.INVALID_SOURCE].forEach((st, k) => { items[k]!.cells.xirr = dash(st); });
  const { inv } = await deckOf((p) => renderC21(p, vm, { ...opts, asOnText: '30 Sep 2026' }));
  const s = inv.slides[0]!;
  const f = footOf(s);
  assert.ok(f.startsWith(`Portfolio as on 30 Sep 2026. ${a.caption} w: weighted by market value, from the base file's XIRR; BMXIRR the same way. NA: not available.`), f);
  assert.ok(cambria.lines(f, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES);
  const xirr = vm.columns.findIndex((c) => c.id === 'xirr');
  for (const i of items) assert.equal(s.tables[0]!.rows.find((r) => r.cells[0]!.text === i.name)!.cells.at(xirr - vm.columns.length)!.text, 'NA');
  assert.ok(!s.xml.includes(MISSING_MARKER));
  assert.equal(s.notes, '');
});

test('the date goes last of all: no form of the footnote keeps the sentence on units sold and drops the date (V-284); a mark keeps its note', async () => {
  const DATE = 'Portfolio as on 30 Sep 2026.', kinds = new Set<string>();
  for (let n = 1; n <= 60; n++) {
    const vm = structuredClone(buildHoldingsVM(sampleReview('standard'))), a = vm.clients[0]!;
    if (!a.caption.endsWith(UNITS_SOLD)) a.caption = `${a.caption} ${UNITS_SOLD}`;
    const note = `\u2021 Synthetic note of the mark after a name${' and more of it'.repeat(n)}.`, row = a.rows.find((r) => r.level === 'item')!;
    row.markers = ['\u2021']; a.notes = [...a.notes.filter((x) => !x.startsWith('\u2021')), note];
    const { inv } = await deckOf((p) => renderC21(p, vm, { ...opts, asOnText: '30 Sep 2026' })), f = footOf(inv.slides[0]!);
    const [date, units, said] = [f.includes(DATE), f.includes(UNITS_SOLD), f.includes(note)];
    assert.ok(date || !units, `${n}: ${f}`);
    assert.equal(inv.slides[0]!.tables[0]!.rows.some((r) => r.cells[0]!.text === `${row.name}\u2021`), said, `${n}: the mark stands with its note`);
    assert.ok(cambria.lines(f, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES);
    kinds.add(`${date}|${units}|${said}`);
  }
  // as the note grows: all three, then without the sentence on units sold, with the date still there
  assert.ok(kinds.has('true|true|true') && kinds.has('true|false|true'), [...kinds].join(' '));
});

test('merges are listed only when the distributor column is drawn', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const without = vm.columns.map((c) => c.id).filter((id) => id !== 'distributor' && id !== 'name');
  const { inv, result } = await deckOf((p) => renderC21(p, vm, { ...opts, columns: without }));
  assert.deepEqual(inv.slides.map(rowSpans), [[], []]);
  assert.deepEqual(result.merges, []);
});

test('distributorSpans: adjacent instrument rows of one label only, never across a subtotal', () => {
  const row = (level: 'asset' | 'product' | 'item' | 'grand', distributor: string) => ({ level, distributor }) as never;
  assert.deepEqual(distributorSpans([row('item', 'X'), row('item', 'X'), row('product', ''), row('item', 'X'), row('item', ''), row('item', '')]), [2, 0, 1, 1, 1, 1]);
});

test('through the frame builder: the preview marker on every page, two builds byte-identical', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const m = buildDeckManifest({ mode: 'RO', data: {}, rendered: ['C-21'] });
  const o = {
    title: 'Synthetic', logo: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    content: { 'C-21': c21Renderer(vm, cambria) }, now: NOW,
  };
  const one = await buildDeckFromIds(m, ['C-21', 'C-05'], o, lib);
  const two = await buildDeckFromIds(m, ['C-21', 'C-05'], o, lib);
  assert.deepEqual(one.bytes, two.bytes);
  const inv = await slideInventory(one.bytes, lib.JSZip);
  const c21 = inv.slides.filter((s) => s.shapes.some((o2) => o2.name === C21_NAMES.table));
  assert.equal(c21.length, 2);
  for (const s of c21) assert.equal(s.shapes.find((x) => x.name === 'chrome preview marker')!.text, MARKER);
});

test('CR-0062: a client\'s table of two pages stands on one slide when it fits at the floor for a table; a row more, and it takes two', async () => {
  const slidesOf = async (equity: number) => (await deckOf((p) => renderC21(p, bigClient(equity, 0).vm, opts))).inv.slides;
  // The floor (fit.ts): 9 pt type, a point above and below a line: a row of one line is 9 x 1.2 + 2 = 12.8 pt, the header of two lines 23.6.
  // 28 funds are 31 rows (asset, product, the funds, Grand Total): 23.6 + 31 x 12.8 = 420.4 of the area's 423.36 pt. At the tight rows of
  // 16.8 pt, the least before this rule, 31 rows alone need 520.8 pt: two slides.
  const one = await slidesOf(28);
  assert.equal(one.length, 1);
  assert.equal(titleOf(one[0]!), 'PORTFOLIO HOLDINGS: SAMPLE CLIENT A');
  const t = one[0]!.tables[0]!;
  assert.equal(t.rows.length, 32);
  assert.deepEqual([...new Set(t.rows.flatMap((r) => r.cells.flatMap((c) => c.runs.map((u) => u.size))))], [9]);
  assert.ok(t.rows.slice(1).every((r) => r.h >= 12.8 - 0.01 && r.h < 16.8), 'no row under the floor, and lower than the tight rows');
  assert.ok(t.rows[0]!.h >= 23.6 - 0.01);
  const h = t.rows.reduce((a, r) => a + r.h, 0);
  assert.ok(h <= 423.36 + 0.05, `the table ends in the content area (${h.toFixed(1)})`);
  assert.equal(t.rows.at(-1)!.cells[0]!.text, 'Grand Total');
  assertContentArea(one[0]!);
  // 29 funds, 32 rows: 23.6 + 32 x 12.8 = 433.2 pt: only then a second slide
  const two = await slidesOf(29);
  assert.deepEqual(two.map(titleOf), ['PORTFOLIO HOLDINGS: SAMPLE CLIENT A (1/2)', 'PORTFOLIO HOLDINGS: SAMPLE CLIENT A (2/2)']);
  assert.equal(two.reduce((a, s) => a + s.tables[0]!.rows.filter((r) => /^Synthetic Equity Fund/.test(r.cells[0]!.text)).length, 0), 29, 'every fund once');
});
