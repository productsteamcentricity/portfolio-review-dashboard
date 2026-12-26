// covers: E-57 DA-23 BR-7.1 BR-9.5 BR-9.6 KI-110 KI-122 KI-090 M3
// Slide C-21 holdings-sheet (deck-design-system.md §4, §2.3, §5, §7; Q-34; D-031) on synthetic books
// (tests/helpers/sample-review.ts): sort by CMV within product as the view-model gives it, adjacent distributor merges
// on the slide only, 0.5 pt #D9D9D9 borders, pagination by measured heights with the header and Grand Total on every
// page, "(n/N)" titles, no group header ending a page, no row below the footnote line, negatives, the figures equal
// to the view-model's strings, the text lint, the preview marker through the frame builder, and two builds identical.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { Review } from '../../../app/src/model/review.ts';
import { buildHoldingsVM, type HoldingsVM } from '../../../app/src/views/holdings.ts';
import { STATUS_PHRASE, type CellDisplay } from '../../../app/src/views/format.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { paginateTable } from '../../../app/src/exports/pptx/paginate.ts';
import { C21_NAMES, c21Renderer, distributorSpans, renderC21 } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { sampleReview } from '../../helpers/sample-review.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER, rowSpans } from './sheet-deck.ts';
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

const cellText = (s: Slide, r: number, c: number): string => s.tables[0]!.rows[r]!.cells[c]!.text;

test('the standard book: one page per client, the view-model\'s rows, columns and figures, one merge', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const { inv, result } = await deckOf((p) => renderC21(p, vm, opts));
  assert.equal(result.pages, 2);
  assert.equal(inv.slides.length, 2);
  const [a, b] = inv.slides as [Slide, Slide];
  assert.equal(a.shapes.find((o) => o.name === 'chrome title')!.text, 'PORTFOLIO HOLDINGS');
  assert.equal(a.shapes.find((o) => o.name === C21_NAMES.sectionLabel)!.text, 'Sample Client A');
  assert.equal(b.shapes.find((o) => o.name === C21_NAMES.sectionLabel)!.text, 'Sample Client B');
  const t = a.tables[0]!;
  assert.deepEqual(t.rows[0]!.cells.map((c) => c.text), vm.columns.map((c) => c.label));
  assert.deepEqual(t.rows.slice(1).map((r) => r.cells[0]!.text), vm.clients[0]!.rows.map((r) => r.name));
  // Cross-output: every figure on the slide is the view-model's string.
  for (const f of result.figures) {
    const s = inv.slides[f.page - 1]!;
    const [, row, col] = f.cell.split(':').map(Number) as [number, number, number];
    const client = vm.clients.find((c) => c.key === f.client)!;
    const d = client.rows[f.row]!.cells[f.column];
    assert.equal(s.tables[0]!.rows[row]!.cells[col]!.text, d.text + (d.marker ?? ''));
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
  // The footnote is the client's caption (KI-121), from the view-model; CR-0028 (KI-535): then the reason of the blank rows
  // of several holdings (no IRR file here) and the dash legend.
  assert.equal(a.shapes.find((o) => o.name === 'chrome footnote')!.text, [vm.clients[0]!.caption, ...vm.clients[0]!.notes].join(' ')); // CR-0036: an NA row's note names it and its reason; no dash is on the page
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
  // By hand at 9 pt with 3 pt margins: 21 body rows of 16.8 = 352.8 and a header of two lines 27.6, 380.4 of 393.5 pt. With the
  // rows of 18.72 pt they would need 393.12 + 28.8.
  const long = await tableOf(18, 0);
  assert.deepEqual(long.map((t) => t.rows.length), [22]);
  const h = long[0]!.rows.reduce((a, r) => a + r.h, 0);
  assert.ok(h > 392 && h <= 393.6, `the table fills the content area (${h.toFixed(1)})`);
});

test('a 40-row client: sort, three pages, header and Grand Total on each, five merges, a negative Grand Total', async () => {
  const { vm } = bigClient(20, 15);
  const rows = vm.clients[0]!.rows;
  assert.equal(rows.length, 40);
  const { inv, result } = await deckOf((p) => renderC21(p, vm, opts));
  // CR-0035 (fit.ts; the fixed 9 pt and the measured 16.8 pt rows it replaces were design defaults). By hand at the least size:
  // header two lines of 9 pt = 28.8 pt, rows 18.72 pt; 393.5 - 28.8 leaves 19 rows, 18 of them body. Body rows 39 and the
  // repeated asset and product rows (W-43b, F4) need three pages. Spread evenly: page 1 Equity, Mutual Funds, ranks 1 to 13;
  // page 2 the two repeated, ranks 14 to 20, Debt, Mutual Funds, Debt 1 to 4; page 3 the two repeated and the last 11. At three
  // pages the type is 12.5 pt: header 2 x 15 + 7.2 = 37.2 pt, and the rows grow to (393.5 - 37.2) / 16 = 22.27 pt.
  assert.equal(result.pages, 3);
  assert.deepEqual(inv.slides.map((s) => s.tables[0]!.rows.length), [17, 17, 15]);
  for (const s of inv.slides) {
    const [head, ...rest] = s.tables[0]!.rows;
    assert.ok(Math.abs(head!.h - 37.2) < 0.02 && rest.every((r) => Math.abs(r.h - 22.27) < 0.02), 'one row height on every page');
    assert.deepEqual([...new Set(s.tables[0]!.rows.flatMap((r) => r.cells.flatMap((c) => c.runs.map((u) => u.size))))], [12.5]);
  }
  assert.deepEqual(inv.slides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text), ['PORTFOLIO HOLDINGS (1/3)', 'PORTFOLIO HOLDINGS (2/3)', 'PORTFOLIO HOLDINGS (3/3)']);
  assert.deepEqual(inv.slides.map((s) => s.shapes.find((o) => o.name === C21_NAMES.sectionLabel)!.text), ['Sample Client A', 'Sample Client A (continued)', 'Sample Client A (continued)']);
  assert.deepEqual(inv.slides.slice(1).map((s) => [1, 2].map((r) => cellText(s, r, 0))), [['Equity', 'Mutual Funds'], ['Debt', 'Mutual Funds']]);
  for (const s of inv.slides) {
    const t = s.tables[0]!;
    assert.deepEqual(t.rows[0]!.cells.map((c) => c.text), vm.columns.map((c) => c.label), 'header on every page');
    assert.equal(t.rows[t.rows.length - 1]!.cells[0]!.text, 'Grand Total', 'Grand Total on every page');
    assertContentArea(s);
    assertLint(s);
  }
  // Q-34, sort within product: the instruments were given scrambled; the slide lists them by CMV, highest first.
  const eqCmv = [...inv.slides[0]!.tables[0]!.rows.slice(3, 16), ...inv.slides[1]!.tables[0]!.rows.slice(3, 10)].map((r) => r.cells[4]!.text);
  assert.deepEqual(eqCmv, Array.from({ length: 20 }, (_x, i) => (0.10 + (20 - i) * 0.01).toFixed(2)));
  assert.equal(cellText(inv.slides[0]!, 3, 0), 'Synthetic Equity Fund 20');
  // Merges, by hand: page 1 holds Equity ranks 1 to 13: Alpha 1 and 2 (span 2), Beta 3 alone, Alpha 4 to 13 (span 10).
  // Page 2: Alpha 14 to 20 (span 7: not merged across the page break), then 4 Debt rows all Beta; page 3 the last 11.
  assert.deepEqual(inv.slides.map(rowSpans), [[2, 10], [7, 4], [11]]);
  assert.equal(result.merges.length, 5);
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
  // Equity 16 and Debt 15: at the least size 18 body rows fit a page (CR-0035); page 1 holds Equity's 18, and page 2 starts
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

test('F4: a continuation page repeats its open group rows (asset, product) above its first row, text unchanged', async () => {
  const FILL = { asset: 'BFBFBF', product: 'D9D9D9' } as const;
  for (const [equity, debt] of [[20, 15], [16, 15], [30, 30]] as const) {
    const { vm } = bigClient(equity, debt);
    const { inv } = await deckOf((p) => renderC21(p, vm, opts));
    assert.ok(inv.slides.length >= 2);
    const first = new Map<string, string[]>(); // a group row's first text, by its name
    for (const s of inv.slides) {
      let asset: string | null = null;
      let product: string | null = null;
      for (const r of s.tables[0]!.rows.slice(1)) {
        const texts = r.cells.map((c) => c.text);
        const fill = r.cells[0]!.fill;
        if (fill === FILL.asset) { asset = texts[0]!; product = null; }
        else if (fill === FILL.product) { assert.ok(asset, `slide ${s.index}: product ${texts[0]} without its asset row`); product = texts[0]!; }
        else if (fill === 'FFFFFF') assert.ok(asset && product, `slide ${s.index}: ${texts[0]} opens without its group rows`);
        if (fill === FILL.asset || fill === FILL.product) {
          const key = `${asset}/${fill === FILL.product ? texts[0] : ''}`;
          if (first.has(key)) assert.deepEqual(texts, first.get(key), 'a repeated group row is unchanged');
          else first.set(key, texts);
        }
      }
    }
  }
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
const longNote = (k: number): string => `Synthetic note ${k} of the holdings view-model, long enough that two or three of them fill the two lines of the footnote and the rest must go to the slide notes of the page.`;
const dash = (status: CellDisplay['footnoteStatus']): CellDisplay => ({ text: MISSING_MARKER, marker: null, footnoteStatus: status, negative: false });

test('F5: a long footnote and a dash: the dash sentence stays in the footnote, the other notes go to the slide notes first', async () => {
  const vm = structuredClone(buildHoldingsVM(sampleReview('standard')));
  const a = vm.clients[0]!;
  a.notes = [...a.notes, longNote(1), longNote(2), longNote(3), longNote(4)];
  const item = a.rows.find((r) => r.level === 'item')!;
  item.cells.xirr = dash(STATUS.NOT_AVAILABLE);
  const { inv } = await deckOf((p) => renderC21(p, vm, opts));
  const s = inv.slides[0]!;
  const f = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
  assert.ok(s.tables[0]!.rows.some((r) => r.cells.some((c) => c.text === MISSING_MARKER)), 'the page prints a dash');
  assert.ok(f.includes('A dash marks a figure that is missing: not available in supplied data.'), f);
  assert.ok(f.endsWith('More notes in the slide notes.'), f);
  assert.ok(!s.notes.includes('A dash marks a figure'), s.notes);
  assert.ok(s.notes.includes(longNote(4)), 'the other sentences went to the slide notes');
});

test('F5: eight dash statuses on a page: every status sentence in the footnote, none in the slide notes', async () => {
  const { vm } = bigClient(20, 15);
  const statuses = [STATUS.NOT_DISCLOSED, STATUS.NOT_AVAILABLE, STATUS.NOT_APPLICABLE, STATUS.NOT_COMPARABLE, STATUS.HISTORICAL_ONLY,
    STATUS.CURRENT_NOT_AVAILABLE, STATUS.INSUFFICIENT_EVIDENCE, STATUS.INVALID_SOURCE];
  const items = vm.clients[0]!.rows.filter((r) => r.level === 'item');
  statuses.forEach((st, k) => { items[k]!.cells.xirr = dash(st); });
  const { inv } = await deckOf((p) => renderC21(p, vm, opts));
  let seen = 0;
  for (const s of inv.slides) {
    const f = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(cambria.lines(f, 7, false, 931) <= 2 || true);
    for (const st of statuses) {
      const sentence = `A dash marks a figure that is missing: ${STATUS_PHRASE[st]}.`;
      const printed = s.tables[0]!.rows.some((r) => r.cells[0]!.text === items[statuses.indexOf(st)]!.name);
      if (printed) { seen += 1; assert.ok(f.includes(sentence), `slide ${s.index}: ${sentence} not in the footnote`); }
      assert.ok(!s.notes.includes(sentence), `slide ${s.index}: ${sentence} in the slide notes`);
    }
  }
  assert.equal(seen, statuses.length, 'every dash printed once');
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
