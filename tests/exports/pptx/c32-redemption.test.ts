// covers: E-119 DA-09 DA-11 BR-9.3 AC-20
// CR-0067 (D465, D470, D471): What to Sell, and When (C-32) in the With Rebalancing deck, through the real store: straight after Cost
// and Tax Impact when the transactions file gives the lots; the owner's columns (instrument, units, NAV, value, timing, rationale),
// units to three decimals, a gold outline round each date, no column for where the money goes; every cell the view-model's; one page
// with twenty sales; no slide without the file. Invented books (tests/helpers/plan-stages-book.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { C32_LAYOUT, C32_SLAB, C32_TITLE, c32Blocks, c32Columns, c32Lines, c32TableHead, renderC32 } from '../../../app/src/exports/pptx/components/C-32-plan-stages.ts';
import type { PlanStagesVM } from '../../../app/src/views/plan-stages-vm.ts';
import { PLAN_TAX } from '../../../app/src/views/plan-tax-vm.ts';
import { CLIENT_PLAN, DRAWN_HERE, TOGGLES } from '../../../app/src/exports/pptx/client-plan.ts';
import { isBuilt } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { richLines } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { deckOfBook, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { assertContentArea, assertLint, deckOf } from './sheet-deck.ts';
import { COSTS_MORE, FUND, LOCKED_BOOK, ONE, SLAB, SLAB_BOOK, SOLD, STAGES_BOOK, TWENTY, TWENTY_BOOK, TWO, sellWhole, transactions } from '../../helpers/plan-stages-book.ts';
import { KIND, KINDS_BOOK, KINDS_RELEASED, KINDS_SALES, sell, topUpRupees } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanStagesVM, { kind: 'stages' }>;
const book = (b: TabBook): DeckBook => ({ id: 'small', title: 'the plan-stages book', holdings: b.book.length, members: 2, distributors: 1, book: b.book });
const deck = (b: TabBook, sold: readonly string[], o: { file?: boolean; section?: boolean; after?: (s: Store) => void } = {}): Promise<BookDeck> => deckOfBook(book(b), {
  channel: 'release', profile: 1, rebalance: (s) => { if (o.file !== false) transactions(b)(s); sellWhole(sold)(s); },
  ...(o.after ? { after: o.after, download: { kind: 'picked' } as const } : o.section ? { download: { kind: 'section', sectionId: 'rebalancing' } as const } : {}),
});
const once = <T>(make: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= make()); };
const WITH = once(() => deck(STAGES_BOOK, SOLD));
const MANY = once(() => deck(TWENTY_BOOK, TWENTY, { section: true }));
const slidesOf = (d: BookDeck, id = 'C-32') => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
const vmOf = (d: BookDeck): On => { const vm = deckInputsOf(d.store.get(), 'compute')!.scenario!.planStages!; if (vm.kind !== 'stages') throw new Error(vm.reason); return vm; };
const text = (s: ReturnType<typeof slidesOf>[number], name: string): string => s.shapes.find((o) => o.name === name)?.text ?? '';
const table = (d: BookDeck) => slidesOf(d)[0]!.tables.find((t) => t.name === 'C-32 table')!;
/** The cells' texts; a head's own line breaks and no-break spaces read as spaces. */
const cellsOf = (d: BookDeck): string[][] => table(d).rows.map((r) => r.cells.map((c) => c.text.replace(/[\u00a0\n]/g, ' ')));
/**
 * The page holds together in PowerPoint and in LibreOffice: every row is as high as its longest cell (Cambria's line is 1.17 em), the second row
 * of the head as high as the longest cell that spans both rows, for LibreOffice gives that row the whole height of a cell that starts in the
 * first; the table ends above the text; the text's lines, and the least room between its paragraphs, are inside their box.
 */
function assertRoom(s: ReturnType<typeof slidesOf>[number]): void {
  const t = s.tables[0]!, near = 0.6;
  const need = (c: (typeof t.rows)[number]['cells'][number], width: number): number => {
    const size = c.runs[0]?.size ?? 0, [top, right, bottom, left] = c.margins;
    return c.text === '' ? 0 : cambria.lines(c.text, size, c.runs[0]!.bold, width - left - right) * size * 1.17 + top + bottom;
  };
  const wide = (c: number, n: number): number => t.colW.slice(c, c + n).reduce((a, x) => a + x, 0);
  t.rows.forEach((r, i) => r.cells.forEach((c, k) => {
    const dated = i === 0 && c.text !== '' && t.rows[0]!.cells[k + 1]?.text === '' && t.rows[1]!.cells[k]!.text !== '';
    const row = i === 0 && !dated ? t.rows[1]! : r;
    assert.ok(need(c, wide(k, dated ? 2 : 1)) <= row.h + near, `row ${i}, column ${k}, "${c.text}": ${need(c, wide(k, dated ? 2 : 1)).toFixed(1)} in ${row.h}`);
  }));
  const head = s.shapes.find((o) => o.name === 'C-32 text heading')!, box = s.shapes.find((o) => o.name === 'C-32 text')!;
  assert.ok(t.y + t.rows.reduce((a, r) => a + r.h, 0) <= head.y + 0.1, 'the table ends above the text');
  const size = box.runs[0]!.size!, ps = box.runs.flatMap((r, i) => (i % 2 === 0 ? [[{ text: r.text, bold: true }, { text: box.runs[i + 1]!.text }]] : []));
  assert.equal(ps.length, box.paragraphs, 'a lead and its text to a paragraph');
  const lines = ps.reduce((n, p) => n + richLines(p, size, box.w - C32_LAYOUT.indent, cambria), 0);
  assert.ok(lines * size * 1.17 + 0.35 * size * (ps.length - 1) <= box.h + near, `${lines} lines of ${size} pt in ${box.h}`);
}

describe('the plan of the deck: one place, on by default, drawn by the new dashboard alone', () => {
  test('C-32 stands straight after Cost and Tax Impact, is no toggle, and has a renderer though the catalogue the current page carries lists none', () => {
    const rb = CLIENT_PLAN.find((s) => s.id === 'rebalancing')!.slides;
    assert.deepEqual(rb.slice(rb.indexOf('C-27'), rb.indexOf('C-27') + 3), ['C-27', 'C-39', 'C-32']);
    assert.ok(!TOGGLES.includes('C-32'));
    assert.equal(DRAWN_HERE['C-32'], 'What to sell, and when');
    assert.deepEqual([isBuilt('C-32'), isBuilt('C-32', ['C-27'])], [true, false]);
  });
});

describe('with the transactions file: What to Sell, and When', () => {
  test('one slide, straight after Cost and Tax Impact, in the default deck', async () => {
    const d = await WITH(), at = d.ofSlide.indexOf('C-39');
    assert.deepEqual([d.ofSlide.filter((x) => x === 'C-32').length, d.ofSlide[at + 1], d.ofSlide[at + 2]], [1, 'C-32', 'C-54:post']);
    const row = d.plan.manifest.slides.find((s) => s.id === 'C-32')!;
    assert.deepEqual([row.title, row.dataPresent, row.reason, row.built, row.byDefault], ['What to sell, and when', true, null, true, true]);
  });
  test('the two rows of the head: the owner\'s columns, the dates over their units and value', async () => {
    const [first, second] = cellsOf(await WITH());
    assert.deepEqual(first, ['Instrument', 'NAV (\u20b9)', 'Now, 30 Sep 2026', '', 'About 25 Mar 2027', '', 'From 6 May 2027', '', 'All dates', '', 'Gain', 'Tax 2026-27', 'Tax 2027-28, at today\'s rates', 'Rationale']);
    assert.deepEqual(second, ['', '', 'Units', 'Value', 'Units', 'Value', 'Units', 'Value', 'Units', 'Value', '', '', '', '']);
    const all = [...first!, ...second!].join(' ');
    assert.ok(!/reinvest|goes into|destination/i.test(all), 'where the money goes is on Portfolio Actions (BR-9.3)');
  });
  test('each row: units to three decimals and values in \u20b9 Lakh, against the answers worked by hand', async () => {
    const rows = cellsOf(await WITH()).slice(2).map((r) => r.slice(0, -1));
    const short = (n: string): string => rows.map((r) => r[0]!).find((x) => n.startsWith(x)) ?? n;
    // CR-0066, the join: the investors are rounded as on Cost and Tax Impact (views/plan-tax-detail.ts planTaxColumn). Of the tax of
    // 2027-28, 7,800 and 6,500 beside 14,300 (0.08 and 0.07 against 0.14), the second, at the half, gives the hundredth: 0.08 and
    // 0.06 (before the two slides shared the rule: 0.07 each, the first nearly a hundredth from his own figure).
    assert.deepEqual(rows, [
      [ONE, '', '', '136.50', '', '20.00', '', '15.00', '', '171.50', '66.05', '8.98', '0.08'],
      [short(FUND.flexi), '50.0000', '2,00,000.000', '100.00', '40,000.000', '20.00', '30,000.000', '15.00', '2,70,000.000', '135.00', '62.60', '8.70', '0.08'],
      [short(FUND.small), '100.0000', '15,000.000', '15.00', '-', '-', '-', '-', '15,000.000', '15.00', '1.95', '0.28', '-'],
      [short(FUND.bond), '12.5000', '1,00,000.000', '12.50', '-', '-', '-', '-', '1,00,000.000', '12.50', '2.50', C32_SLAB, '-'],
      [short(FUND.value), '45.0000', '20,000.000', '9.00', '-', '-', '-', '-', '20,000.000', '9.00', '-1.00', 'Nil', '-'],
      [TWO, '', '', '33.50', '', '-', '', '5.50', '', '39.00', '14.00', '1.59', '0.06'],
      [short(FUND.mid), '55.0000', '40,000.000', '22.00', '-', '-', '10,000.000', '5.50', '50,000.000', '27.50', '12.50', '1.41', '0.06'],
      [short(FUND.elss), '90.0000', '5,000.000', '4.50', '-', '-', '-', '-', '5,000.000', '4.50', '1.50', '0.18', '-'],
      [short(FUND.focused), '70.0000', '10,000.000', '7.00', '-', '-', '-', '-', '10,000.000', '7.00', 'NA', 'NA', '-'],
      ['Total', '', '', '170.00', '', '20.00', '', '20.50', '', '210.50', '80.05', '10.57', '0.14'],
    ]);
  });
  test('the rationale: the reason Portfolio Actions prints beside the sale, and why units go before they are long term', async () => {
    const d = await WITH(), rows = cellsOf(d).slice(2), why = new Map(rows.map((r) => [r[0]!, r.at(-1)!]));
    const actions = slidesOf(d, 'C-27').flatMap((s) => s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text))));
    const vm = vmOf(d);
    for (const r of vm.rows) {
      const said = why.get([...why.keys()].find((k) => slideProse(r.name).startsWith(k))!)!;
      if (r.kind !== 'sale') { assert.equal(said, '', r.name); continue; }
      assert.ok(said !== '' && (r.timing === '' || said.toLowerCase().endsWith(slideProse(r.timing).toLowerCase())), `${r.name}: ${said}`);
      const reason = said.split('; ')[0]!.toLowerCase();
      assert.ok(actions.some((c) => c.some((x) => x.startsWith(slideProse(r.name))) && c.some((x) => x.toLowerCase() === reason)), `${r.name}: "${reason}" is Portfolio Actions' own`);
    }
  });
  test('a gold outline of 1 pt marks the columns of each date, from its words to the last row, and nothing else', async () => {
    const t = table(await WITH()), gold = colour('gold'), marked = (b: { width: number; colour: string | null } | null): boolean => b !== null && b.colour === gold && b.width === 1;
    const at0 = 2, blocks = 3;
    t.rows.forEach((r, i) => {
      if (i === 0) return; // the band's own cells span two columns: read below
      for (let b = 0; b < blocks; b++) assert.ok(marked(r.cells[at0 + 2 * b]!.borders.L) && marked(r.cells[at0 + 2 * b + 1]!.borders.R), `row ${i}, date ${b}`);
      assert.ok(!marked(r.cells[0]!.borders.L) && !marked(r.cells.at(-1)!.borders.R), `row ${i}: only the dates are outlined`);
      assert.ok(!marked(r.cells[at0]!.borders.R), `row ${i}: units and value of a date stand together`);
    });
    for (let b = 0; b < blocks; b++) {
      assert.ok(marked(t.rows[0]!.cells[at0 + 2 * b]!.borders.T), `date ${b}: the top`);
      for (const c of [at0 + 2 * b, at0 + 2 * b + 1]) assert.ok(marked(t.rows.at(-1)!.cells[c]!.borders.B), `date ${b}: the bottom`);
    }
  });
  test('one native table and one text box, inside the content area, few objects, no picture, no notes', async () => {
    const s = slidesOf(await WITH())[0]!;
    assertContentArea(s);
    assertRoom(s);
    assertLint(s);
    assert.equal(s.tables.length, 1);
    assert.deepEqual(s.shapes.filter((o) => !o.name.startsWith('chrome ')).map((o) => o.name).sort(), ['C-32 table', 'C-32 table heading', 'C-32 text', 'C-32 text heading']);
    assert.ok(s.shapes.length <= 10, `${s.shapes.length} objects`);
    assert.equal(s.notes, '');
  });
  test('the words: the title, the headings, the paragraphs, a footnote with nothing left out; a client\'s words only', async () => {
    const d = await WITH(), s = slidesOf(d)[0]!, vm = vmOf(d);
    assert.equal(text(s, 'chrome title'), C32_TITLE.toUpperCase());
    assert.deepEqual([text(s, 'C-32 table heading'), text(s, 'C-32 text heading')], [c32TableHead(vm), 'WHAT THE DATES CHANGE']);
    assert.equal(c32TableHead(vm), 'UNITS TO SELL ON EACH DATE, BY FUND (VALUE, GAIN AND TAX IN \u20b9 LAKH)');
    const said = text(s, 'C-32 text').split('\n');
    for (const p of vm.paragraphs.filter((x) => x.id !== 'basis' && x.id !== 'dates')) assert.ok(said.includes(slideProse(`${p.lead} ${p.text}`)), p.id);
    assert.ok(!said.some((x) => x.startsWith('Basis of the tax')), 'the basis stands on Cost and Tax Impact');
    assert.equal(text(s, 'chrome footnote'), vm.foot.map(slideProse).join(' '));
    const all = [...s.shapes.map((o) => o.text), ...cellsOf(d).flat()].join('\n');
    assert.ok(!/[\u2013\u2014]/.test(all), 'no long dash in a sentence (D-029)');
    assert.ok(!/\bIRR\b|base file|PARTIAL|NOT AVAILABLE|harvest|section \d/i.test(all), 'no file name, no engine word, no screen reference');
  });
  test('Cost and Tax Impact left out by the analyst: this slide then says how the tax is worked', async () => {
    const d = await deck(STAGES_BOOK, SOLD, { after: (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-39', on: false }); } });
    assert.ok(!d.ofSlide.includes('C-39') && d.ofSlide.includes('C-32'));
    const p = vmOf(d).paragraphs.find((x) => x.id === 'basis')!;
    assert.ok(text(slidesOf(d)[0]!, 'C-32 text').split('\n').includes(slideProse(`${p.lead} ${p.text}`)));
    assertRoom(slidesOf(d)[0]!);
  });
});

describe('a deck in which this slide alone gives the tax of the plan (D459, D460)', () => {
  test('no room for the basis under Portfolio Actions: the figure stands here with its basis, Rebalance and Why points here, and no slide says "not assessed" of the tax', async () => {
    // every sale of this plan goes now, so the slide is ticked here (D508)
    const d = await deckOfBook(book(KINDS_BOOK), {
      channel: 'release', profile: 1, download: { kind: 'picked' }, after: (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-39', on: false }); s.dispatch({ type: 'deck-pick', id: 'C-32', on: true }); },
      rebalance: (s) => { transactions(KINDS_BOOK)(s); sell(KINDS_SALES)(s); topUpRupees(KIND.kept, KINDS_RELEASED)(s); },
    });
    assert.ok(!d.ofSlide.includes('C-39') && d.ofSlide.includes('C-27') && d.ofSlide.includes('C-32') && d.ofSlide.includes('C-55'));
    const said = text(slidesOf(d)[0]!, 'C-32 text');
    // 0.36 is the figure Cost and Tax Impact gives for the same plan (c39-plan-tax.test.ts)
    assert.ok(said.includes('The estimated tax with surcharge and cess is \u20b90.36 L') && said.includes('Basis of the tax. Other income taken as nil for the surcharge'), said);
    assertRoom(slidesOf(d)[0]!);
    assert.ok(cellsOf(d).slice(2).every((r) => r[4] !== 'NA' || / on file, so no gain or tax$/.test(r.at(-1)!)), 'a gain that is not known has its reason');
    assert.ok(text(slidesOf(d, 'C-27')[0]!, 'chrome footnote').includes('Tax on the sales: not shown here.'));
    const why = slidesOf(d, 'C-55').flatMap((s) => s.shapes.map((o) => o.text)).join('\n');
    assert.ok(why.includes(`The tax is estimated for the sales that could be assessed, on the slide with the date of each sale; the exit load is not assessed`), why);
    const all = d.inv.slides.flatMap((s) => s.shapes.flatMap((o) => o.text.split(/(?<=\.)\s+|\n/)));
    assert.deepEqual(all.filter((x) => /\btax\b/i.test(x) && /not assessed/i.test(x) && !/estimat/i.test(x)), []);
  });
});

describe('twenty sales', () => {
  test('one page, no type under 9 pt, no name or figure cut, every unit to three decimals, the total last', async () => {
    const d = await MANY(), own = slidesOf(d);
    assert.equal(own.length, 1, 'one page');
    assertContentArea(own[0]!);
    assertRoom(own[0]!);
    const t = table(d), rows = cellsOf(d);
    for (const r of t.rows) for (const c of r.cells) for (const run of c.runs) assert.ok(run.size === null || run.size >= 9, `${run.size} pt`);
    assert.equal(rows.length, 2 + 2 + 20 + 1);
    assert.equal(rows.at(-1)![0], 'Total');
    for (const r of rows.slice(2)) for (const k of [2, 4, 6, 8]) assert.match(r[k]!, /^(|-|[\d,]+\.\d{3})$/, `${r[0]}: units`);
    // every fund is named: by its full name, or by the name without the plan and option every fund of the page has
    for (const n of TWENTY) assert.ok(rows.some((r) => r[0] === n || r[0] === n.replace(' - Regular Plan - Growth', '')), n);
    const s = own[0]!;
    assert.ok(text(s, 'C-32 text').startsWith('Tax, all now or on these dates.'));
    assert.equal(text(s, 'chrome footnote'), vmOf(d).foot.map(slideProse).join(' '));
  });
});

describe('one date', () => {
  test('one block of units, no block "All dates", the headings without the dates; in a deck once it is ticked where that date is now (D508)', async () => {
    const d = await deck(STAGES_BOOK, [FUND.bond, FUND.elss], { after: (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-32', on: true }); } }), rows = cellsOf(d);
    assert.equal(d.plan.manifest.slides.find((s) => s.id === 'C-32')!.byDefault, false);
    assertRoom(slidesOf(d)[0]!);
    assert.deepEqual(rows[0], ['Instrument', 'NAV (\u20b9)', 'Now, 30 Sep 2026', '', 'Gain', 'Tax 2026-27', 'Rationale']);
    assert.deepEqual(['C-32 table heading', 'C-32 text heading'].map((n) => text(slidesOf(d)[0]!, n)), ['UNITS TO SELL, BY FUND (VALUE, GAIN AND TAX IN \u20b9 LAKH)', 'THE TAX OF SELLING NOW']);
    // the same with one later date
    const later = await deck(COSTS_MORE, [FUND.flexi], { section: true });
    assertRoom(slidesOf(later)[0]!);
    assert.equal(cellsOf(later)[0]![2], 'From 6 May 2027');
    assert.equal(text(slidesOf(later)[0]!, 'C-32 text heading'), 'WHAT THE DATE CHANGES');
  });
});

describe('gains at the slab rate beside gains with a tax figure (V-260)', () => {
  test('the longest of its texts has its room, and the table says "Slab rate" where a year has no figure', async () => {
    const d = await deck(SLAB_BOOK, [FUND.flexi, SLAB.mid, SLAB.gold, SLAB.bond], { section: true }), own = slidesOf(d);
    assert.equal(own.length, 1, 'one page');
    assertContentArea(own[0]!);
    assertRoom(own[0]!);
    const vm = vmOf(d), said = text(own[0]!, 'C-32 text').split('\n');
    for (const p of vm.paragraphs.filter((x) => x.id === 'tax' || x.id === 'left-out')) assert.ok(said.includes(slideProse(`${p.lead} ${p.text}`)), p.id);
    // 8,68,725 and 1,39,750; 7,800 and 45,500 (6,500 of the mid cap fund, 39,000 of the gold fund): 10,61,775, so 10.09 and 0.53
    const tax = cellsOf(d).slice(2).map((r) => [r[0]!.slice(0, 14), ...r.slice(-3, -1)]);
    assert.deepEqual(tax, [
      [TWO.slice(0, 14), '1.40', '0.45'], [SLAB.mid.slice(0, 14), '1.40', '0.06'], [SLAB.gold.slice(0, 14), '-', '0.39'], [SLAB.bond.slice(0, 14), C32_SLAB, '-'],
      [ONE.slice(0, 14), '8.69', '0.08'], [FUND.flexi.slice(0, 14), '8.69', '0.08'],
      ['Total', '10.09', '0.53'],
    ]);
  });
});

describe('without the transactions file', () => {
  test('no slide; the picker says what to load', async () => {
    const d = await deck(STAGES_BOOK, SOLD, { file: false, section: true });
    assert.ok(!d.ofSlide.includes('C-32'));
    const row = d.plan.manifest.slides.find((s) => s.id === 'C-32')!;
    assert.deepEqual([row.dataPresent, row.reason], [false, PLAN_TAX.none.file.reason]);
  });
});

describe('a plan of very many sales', () => {
  test('past the page the table runs on: every sale once, the text and the total on the last page', async () => {
    const vm = vmOf(await MANY());
    // the twenty sales three times over: sixty rows under three pairs of investors
    const rows = [0, 1, 2].flatMap((k) => vm.rows.filter((r) => r.kind !== 'total').map((r) => ({ ...r, key: `${r.key}-${k}` })));
    const long: On = { ...vm, rows: [...rows, vm.rows.at(-1)!] };
    const { inv, result: r } = await deckOf((pptx) => renderC32(pptx, long, { logo: null, previewMarker: null, measure: cambria }));
    assert.ok(r.pages > 1 && r.size >= 9 && r.textSize >= 11, `${r.pages} pages at ${r.size} pt, the text at ${r.textSize} pt`);
    assert.deepEqual([inv.slides.length, r.dropped], [r.pages, []]);
    for (const s of inv.slides) assertContentArea(s);
    assertRoom(inv.slides.at(-1)!);
    const firsts = inv.slides.flatMap((s) => s.tables.flatMap((x) => x.rows.slice(2).map((c) => c.cells[0]!.text)));
    for (const l of r.lines.filter((x) => x.kind === 'body')) assert.equal(firsts.filter((x) => x === l.cells[0]).length, 3, l.cells[0]);
    assert.deepEqual([firsts.at(-1), firsts.filter((x) => x === 'Total').length], ['Total', 1]);
    assert.deepEqual(inv.slides.map((s) => s.shapes.some((o) => o.name === 'C-32 text')), inv.slides.map((_s, i) => i === inv.slides.length - 1));
  });
});

describe('the lines of the table', () => {
  test('two funds of one investor with the same own name keep their full names', async () => {
    const vm = vmOf(await WITH()), sale = vm.rows.find((r) => r.name === FUND.flexi)!;
    const twin: On = { ...vm, rows: [sale, { ...sale, key: 'twin', name: FUND.flexi.replace('Growth', 'IDCW') }, { ...vm.rows.at(-1)! }] };
    const names = c32Lines(twin, () => null, { fullNames: false, reasons: false }).map((l) => l.cells[0]);
    assert.equal(new Set(names).size, 3, names.join(' | '));
  });
  test('W-340: two plans of one scheme under two investors never read the same; one plan under two investors does', async () => {
    const vm = vmOf(await WITH()), sale = vm.rows.find((r) => r.name === FUND.flexi)!, investor = vm.rows.find((r) => r.kind === 'investor')!;
    const firsts = (other: string): string[] => c32Lines({ ...vm, rows: [investor, sale, { ...investor, key: 'i2' }, { ...sale, key: 'two', name: other }] } as On, () => null, { fullNames: false, reasons: false }).map((l) => l.cells[0]!);
    const direct = firsts(FUND.flexi.replace('Regular Plan', 'Direct Plan'));
    assert.notEqual(direct[1], direct[3], direct.join(' | '));
    const same = firsts(FUND.flexi);
    assert.equal(same[1], same[3]);
    assert.ok(same[1]!.length < FUND.flexi.length, same[1]);
  });
  test('a sale wholly in its lock-in beside others: nothing on any date, for its value or its gain, and its reason', () => {
    const s = tabStore(LOCKED_BOOK);
    sellWhole([FUND.mid, FUND.elss])(s);
    const vm = deckInputsOf(s.get(), 'compute')!.scenario!.planStages! as On, key = vm.rows.find((r) => r.name === FUND.elss)!.key;
    assert.deepEqual(c32Lines(vm, () => null).find((l) => l.key === key)!.cells, [FUND.elss, '90.0000', '-', '-', '-', '-', '-', '-', '-', '-', '-', 'In its lock-in, so not sold yet']);
  });
  test('as many texts as columns, and the words over the dates', async () => {
    const vm = vmOf(await WITH());
    for (const l of c32Lines(vm, () => null)) assert.equal(l.cells.length, c32Columns(vm).length);
    assert.deepEqual(c32Blocks(vm), ['Now, 30 Sep 2026', 'About 25 Mar 2027', 'From 6 May 2027', 'All dates']);
  });
});
