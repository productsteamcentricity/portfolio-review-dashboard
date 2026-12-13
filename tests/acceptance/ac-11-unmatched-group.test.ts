// covers: AC-11 AC-20 BR-13.4 KI-073 KI-480
// KI-480 (D63, the Moderator's decision under the owner's delegation of 10 Dec 2026, which he can overturn): a performance group
// left off the screen and the slide because none of its funds can be shown still gives its benchmark reasons (a missing series,
// a benchmark not named, not recognised, equity-only), as the workbook prints them. The "not matched" sentence and the
// "series missing" sentence stay two sentences. No new words: every sentence below is one the view printed before.
// The truth table runs on the invented AC-11 family `bench-gaps` (ac-11-missing-benchmarks.test.ts) and variants of it,
// through the real store (tests/helpers/full-review.ts), screen and full deck; one case (a matched fund with no returns) on
// the engine directly. W-133 closes the two gaps D66 pinned here (D84, D85 (2), D86: the Moderator's decisions under the owner's
// delegation of 10 Dec 2026, he can overturn them): a group with no fund row is not drawn, so no benchmark row stands alone and
// "Benchmarks as on <date>." prints only beside a benchmark row; a bucket with no row draws no table on the screen or the slide,
// leaves out the returns note and keeps only the sentences that say why no fund is shown.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../app/src/model/value.ts';
import type { PerformanceVM } from '../../app/src/views/performance.ts';
import { buildPerformanceVM, RETURNS_NOTE } from '../../app/src/views/performance.ts';
import { computePerformance, benchKey, type PerfRecord, type PerformanceSources } from '../../app/src/engine/returns/performance.ts';
import { parseProductClassRules } from '../../app/src/engine/match/product-class.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { typeSize, CHROME, FOOTNOTE_LINES } from '../../app/src/exports/pptx/chrome.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { MF_NAME } from '../helpers/two-families.ts';
import { baseWith, runFamily, type FamilyRun } from '../helpers/full-review.ts';

const ONE = 'ACB Client One';
const ADV = 'ACB Adviser North';
const FLEXI = 'Alpha Flexi Cap Fund-Reg(G)';
const row = (name: string, asset: string, mv: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested: mv * 0.8, client: ONE, dist: ADV, ...o });
const BOOK: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, { amc: 'ACB North Mutual Fund', folio: 'ACB-F001', cat: 'Large Cap Fund' }),
  row(FLEXI, 'Equity', 9000000, { amc: 'ACB East Mutual Fund', folio: 'ACB-F002', cat: 'Flexi Cap Fund' }),
  row('Alpha Liquid Fund-Reg(G)', 'Debt', 6000000, { amc: 'ACB South Mutual Fund', folio: 'ACB-F003', cat: 'Liquid Fund' }),
  row('Beta Flexi Cap Fund-Reg(G)', 'Hybrid', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F004', cat: 'Balanced Advantage Fund' }),
  row('Beta Liquid Fund-Reg(G)', 'Equity', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F005', cat: 'Quark Mystery Fund' }),
];
const swap = (i: number, o: Partial<BookRow>): BookRow[] => BOOK.map((r, j) => (j === i ? { ...r, ...o } : r));
const LONG = (i: number): string => `Zeta Invented Long Named Opportunities Fund Number ${i} Regular Plan Growth Option-Reg(G)`;
const FAMILIES: Record<string, BookRow[]> = {
  // row 3: the Large Cap group's only fund is in no monitor and its series (Nifty 100 - TRI) is missing; row 1: the Debt group
  v0: BOOK,
  // row 2: the Large Cap group's fund matched (an invented scheme of the monitors), its series still missing
  v2: swap(0, { name: 'Alpha Liquid Fund-Reg(G)', folio: 'ACB-F009' }),
  // row 4: the Liquid group's only fund is in no monitor, its series (CRISIL Liquid Debt Index) is present
  v3: swap(2, { name: 'Zeta Invented Liquid Fund-Reg(G)' }),
  // the Hybrid bucket's only group has no fund to show (and no benchmark named)
  v4: swap(3, { name: 'Zeta Invented Balanced Fund-Reg(G)' }),
  // room: six more unmatched funds with long names in Large Cap and Mid Cap, and a second unknown category
  v5: [
    ...BOOK,
    ...Array.from({ length: 6 }, (_x, i) => row(LONG(i), 'Equity', 1000000 + i, { amc: 'ACB North Mutual Fund', folio: `ACB-L${i}`, cat: i % 2 ? 'Large Cap Fund' : 'Mid Cap Fund' })),
    row('Zeta Invented Other Fund-Reg(G)', 'Equity', 1500000, { amc: 'ACB North Mutual Fund', folio: 'ACB-L9', cat: 'Another Mystery Category' }),
  ],
};
const memo = new Map<string, Promise<FamilyRun>>();
const family = (k: string): Promise<FamilyRun> => {
  if (!memo.has(k)) memo.set(k, runFamily({ baseName: 'acb-family.xlsx', base: baseWith(FAMILIES[k]!) }));
  return memo.get(k)!;
};
const screen = async (k: string): Promise<PerformanceVM> => (await family(k)).screen['s5Performance'] as PerformanceVM;
const bucket = (vm: PerformanceVM, key: string) => vm.buckets.find((b) => b.key === key)!;
const rowsOf = (vm: PerformanceVM, key: string): string[] => bucket(vm, key).rows.map((x) => `${x.kind}:${x.name}`);
const perfSlides = (r: FamilyRun) => r.fullInv.slides.filter((s) => s.shapes.some((x) => x.name === 'chrome title' && x.text === 'PERFORMANCE'));
const slideOf = (r: FamilyRun, key: string) => perfSlides(r).find((s) => s.shapes.some((x) => x.text?.startsWith(`${key}, `)))!;
const foot = (s: ReturnType<typeof slideOf>): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
/** W-140 (D107): the notes box of a C-22 page with no table, one paragraph per note ('' when the page has none). */
const body = (s: ReturnType<typeof slideOf>): string => s.shapes.find((x) => x.name === 'C-22 notes')?.text ?? '';
const lines = (t: string): number => cambria.lines(t, typeSize('footnote'), false, CHROME.footnote.w);

// the sentences, each printed by the view before this change
const JOINED = 'Benchmark returns not in the data, so not shown: Nifty 100 - TRI (Large Cap Funds) and Nifty 500 - TRI (Diversified Funds).';
const UNMATCHED_LC = '1 holding is not matched to the return data, so its returns are not shown: Aditya Birla SL Large Cap Fund-Reg(G).';
const NOT_RECOGNISED = 'The category Quark Mystery Fund was not recognised, so no benchmark is shown for it.';
const NOT_NAMED = 'No benchmark is named yet for Balanced Advantage Fund.';
// W-115c (D126 (5), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the slide's one
// sentence for a category with no benchmark named or not recognised; the screen keeps the two reasons above.
const DECK_NOT_RECOGNISED = 'No benchmark is shown for the category Quark Mystery Fund.';
const DECK_NOT_NAMED = 'No benchmark is shown for the category Balanced Advantage Fund.';
const UNMATCHED_LIQ = '1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Liquid Fund-Reg(G).';
const UNMATCHED_BAL = '1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Balanced Fund-Reg(G).';

// W-149: one date per upload (PD-57): the benchmarks' date is the month-end label of the monitor's stated Mon 2 Nov
// 2026 (31 Oct 2026), the date the tables print; only that date was re-pinned here.
describe('KI-480 truth table: screen and slide', () => {
  test('row 1: matched fund, series present (the Debt control): its rows and no benchmark sentence, unchanged', async () => {
    const vm = await screen('v0');
    assert.deepEqual(rowsOf(vm, 'Debt MF'), ['group:Liquid Fund', 'fund:Alpha Liquid Fund-Reg(G)', 'bench:CRISIL Liquid Debt Index']);
    assert.deepEqual(bucket(vm, 'Debt MF').notes.slice(1), ['Benchmarks as on 31 Oct 2026.']);
    assert.ok(!/not in the data|not recognised|No benchmark is named|not matched/.test(foot(slideOf(await family('v0'), 'Debt MF'))));
  });

  test('row 2: matched fund, series missing: the group and its fund are shown; the other group\'s missing series joins the sentence (check amendment 2)', async () => {
    const vm = await screen('v2');
    assert.deepEqual(rowsOf(vm, 'Equity MF'), ['group:Large Cap Funds', 'fund:Alpha Liquid Fund-Reg(G)', 'group:Diversified Funds', 'fund:Alpha Flexi Cap Fund-Reg(G)', 'group:Quark Mystery Fund', 'fund:Beta Liquid Fund-Reg(G)']);
    assert.deepEqual(bucket(vm, 'Equity MF').notes.slice(1), [JOINED, NOT_RECOGNISED]);
    const f = foot(slideOf(await family('v2'), 'Equity MF'));
    assert.ok(f.includes(`${JOINED} ${DECK_NOT_RECOGNISED}`), f);
  });

  test('row 3: every fund unmatched, series missing: no row for the group; the series sentence names the group, and the unmatched sentence stays its own', async () => {
    const vm = await screen('v0');
    assert.deepEqual(rowsOf(vm, 'Equity MF'), ['group:Diversified Funds', 'fund:Alpha Flexi Cap Fund-Reg(G)', 'group:Quark Mystery Fund', 'fund:Beta Liquid Fund-Reg(G)']);
    // D80: the funds left out first, then the benchmark reasons (a short footnote keeps why rows are absent)
    assert.deepEqual(bucket(vm, 'Equity MF').notes.slice(1), [UNMATCHED_LC, JOINED, NOT_RECOGNISED]);
    const s = slideOf(await family('v0'), 'Equity MF');
    assert.ok(foot(s).includes(`${UNMATCHED_LC} ${JOINED} ${DECK_NOT_RECOGNISED}`), foot(s));
    assert.ok(lines(foot(s)) <= FOOTNOTE_LINES && !foot(s).includes('More notes in the slide notes.'), 'it fits the footnote');
    // never a row for the missing series, and no row for the group (nothing to show)
    const cells = s.tables.flatMap((t) => t.rows.map((x) => x.cells[0]!.text));
    assert.ok(!cells.includes('Nifty 100 - TRI') && !cells.includes('Large Cap Funds'));
  });

  test('row 4 (D84 (a)): every fund unmatched, series present: no group row and no lone benchmark row; the bucket draws no table', async () => {
    // before W-133 (D66 EXPECTED GAP): rows group:Liquid Fund, bench:CRISIL Liquid Debt Index, and "Benchmarks as on 2 Nov 2026."
    const vm = await screen('v3');
    assert.deepEqual(rowsOf(vm, 'Debt MF'), []);
    // D85 (2): no returns note and no benchmarks' date (no benchmark row is printed): only why the fund is absent
    assert.deepEqual(bucket(vm, 'Debt MF').notes, [UNMATCHED_LIQ]);
    const s = slideOf(await family('v3'), 'Debt MF');
    assert.equal(s.tables.length, 0, 'no table on the slide');
    // W-140 (D107, the Moderator's decision under the owner's delegation of 10 Dec 2026): the notes are in the body, the
    // footnote keeps the bucket's caption (before: `${title}. ${UNMATCHED_LIQ}` in the footnote, the body empty)
    assert.equal(foot(s), `${bucket(vm, 'Debt MF').title}.`);
    assert.equal(body(s), UNMATCHED_LIQ);
    assert.ok(!/Returns up to one year|Benchmarks as on|A dash marks/.test(foot(s)), foot(s));
  });

  test('empty bucket (D84 (b)): a bucket whose only group has no fund to show draws no table; its title and its notes say why', async () => {
    // before W-133 (D66 EXPECTED GAP): the screen's table had no row and the C-22 slide a header row only
    const vm = await screen('v4');
    const b = bucket(vm, 'Hybrid MF');
    assert.deepEqual(b.rows, []);
    assert.deepEqual(b.notes, [UNMATCHED_BAL, NOT_NAMED]);
    const s = slideOf(await family('v4'), 'Hybrid MF');
    assert.equal(s.tables.length, 0, 'no header-only table');
    // W-140 (D107): the two notes in the body, two paragraphs, in the view-model's order; the footnote is the caption
    assert.equal(foot(s), `${b.title}.`);
    assert.equal(body(s), `${UNMATCHED_BAL}\n${DECK_NOT_NAMED}`);
    assert.ok(!/Returns up to one year|Benchmarks as on|A dash marks/.test(foot(s)), foot(s));
    // the section label is the bucket's title, as the screen heads it
    assert.ok(s.shapes.some((x) => x.text === b.title), 'the title is on the slide');
  });

  test('mixed bucket (D84 (a)): a shown group keeps its rows and the benchmarks\' date; the row-less group and its benchmark row are gone', async () => {
    const r = await runFamily({ baseName: 'acb-family.xlsx', base: baseWith([
      row('Alpha Liquid Fund-Reg(G)', 'Debt', 6000000, { amc: 'ACB South Mutual Fund', folio: 'ACB-F003', cat: 'Liquid Fund' }),
      row('Zeta Invented Ultra Short Fund-Reg(G)', 'Debt', 6000000, { amc: 'ACB South Mutual Fund', folio: 'ACB-F005', cat: 'Ultra Short Duration Fund' }),
    ]) });
    const b = bucket(r.screen['s5Performance'] as PerformanceVM, 'Debt MF');
    // before: group:Liquid Fund, fund, bench, group:Ultra Short Duration Fund, bench (5 body rows)
    assert.deepEqual(b.rows.map((x) => `${x.kind}:${x.name}`), ['group:Liquid Fund', 'fund:Alpha Liquid Fund-Reg(G)', 'bench:CRISIL Liquid Debt Index']);
    assert.deepEqual(b.notes, [RETURNS_NOTE, 'Benchmarks as on 31 Oct 2026.', '1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Ultra Short Fund-Reg(G).']);
    const s = slideOf(r, 'Debt MF');
    assert.equal(s.tables.length, 1);
    assert.deepEqual(s.tables[0]!.rows.map((x) => x.cells[0]!.text), ['Instrument Name', 'Liquid Fund', 'Alpha Liquid Fund-Reg(G)', 'CRISIL Liquid Debt Index']);
  });

  test('every bucket empty (D86): one table-less slide per bucket, each with its title and the reasons; the deck keeps C-22', async () => {
    const r = await runFamily({ baseName: 'acb-family.xlsx', base: baseWith([
      row('Zeta Invented Fund 4-Reg(G)', 'Debt', 6000000, { amc: 'ACB South Mutual Fund', folio: 'ACB-F003', cat: 'Liquid Fund' }),
      row('Zeta Invented Fund 5-Reg(G)', 'Hybrid', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F004', cat: 'Balanced Advantage Fund' }),
      row('Zeta Invented Fund 6-Reg(G)', 'Equity', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F006', cat: 'Large Cap Fund' }),
    ]) });
    const vm = r.screen['s5Performance'] as PerformanceVM;
    assert.deepEqual(vm.buckets.map((b) => b.key), ['Equity MF', 'Hybrid MF', 'Debt MF']);
    for (const b of vm.buckets) {
      assert.deepEqual(b.rows, [], b.key);
      assert.ok(!b.notes.includes(RETURNS_NOTE) && !b.notes.some((n) => n.startsWith('Benchmarks as on')), b.notes.join(' | '));
    }
    assert.deepEqual(vm.buckets.map((b) => b.notes), [
      ['1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Fund 6-Reg(G).', 'Benchmark returns not in the data, so not shown: Nifty 100 - TRI (Large Cap Funds).'],
      ['1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Fund 5-Reg(G).', NOT_NAMED],
      ['1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Fund 4-Reg(G).'],
    ]);
    const slides = perfSlides(r);
    assert.equal(slides.length, 3, 'one slide per bucket');
    slides.forEach((s, i) => {
      const b = vm.buckets[i]!;
      assert.equal(s.tables.length, 0, b.key);
      // W-140 (D107): each bucket's notes in its body, word for word and in order; the footnote is the caption
      assert.equal(foot(s), `${b.title}.`);
      assert.equal(body(s), b.notes.map((n) => (n === NOT_NAMED ? DECK_NOT_NAMED : n)).join('\n'));
    });
  });

  test('control: a bucket with no row-less group keeps its table, the returns note and the benchmarks\' date', async () => {
    const vm = await screen('v4');
    const b = bucket(vm, 'Debt MF');
    assert.equal(JSON.stringify({ rows: b.rows.map((x) => `${x.kind}:${x.name}`), notes: b.notes }),
      JSON.stringify({ rows: ['group:Liquid Fund', 'fund:Alpha Liquid Fund-Reg(G)', 'bench:CRISIL Liquid Debt Index'], notes: [RETURNS_NOTE, 'Benchmarks as on 31 Oct 2026.'] }));
    const s = slideOf(await family('v4'), 'Debt MF');
    assert.equal(s.tables.length, 1);
    assert.ok(foot(s).startsWith(`${b.title}. ${RETURNS_NOTE} Benchmarks as on 31 Oct 2026.`), foot(s));
  });
});

describe('KI-480: room on the slide (the longest realistic case)', () => {
  test('three missing series, two unknown categories, eight unmatched long names: never a throw; the footnote keeps its two lines and the rest moves to the slide notes', async () => {
    const r = await family('v5');
    const eq = bucket(r.screen['s5Performance'] as PerformanceVM, 'Equity MF').notes;
    const SERIES = 'Benchmark returns not in the data, so not shown: Nifty 100 - TRI (Large Cap Funds), Nifty 500 - TRI (Diversified Funds) and Nifty Midcap 150 - TRI (Mid Cap Funds).';
    assert.ok(eq.includes(SERIES), eq.join(' | '));
    assert.ok(eq.includes('The categories Quark Mystery Fund and Another Mystery Category were not recognised, so no benchmark is shown for them.'));
    const s = slideOf(r, 'Equity MF');
    assert.ok(lines(foot(s)) <= FOOTNOTE_LINES, `${lines(foot(s))} lines`);
    assert.ok(foot(s).endsWith('More notes in the slide notes.'), foot(s));
    // the eight long names alone do not fit the two lines: fitFootnote stops at the first sentence that does not fit, so
    // the unmatched sentence and every reason after it (D80 order) go to the slide notes, in order
    assert.ok(s.notes.startsWith('8 holdings are not matched to the return data, so their returns are not shown: '), s.notes);
    assert.ok(s.notes.includes(SERIES), s.notes);
  });

  test('V-132b case (D80): an empty table, five unmatched funds, five missing series: the body says why the funds are absent, then the benchmark reasons (W-140, D107)', async () => {
    const cats = ['Large Cap Fund', 'Flexi Cap Fund', 'Mid Cap Fund', 'Small Cap Fund', 'Sectoral Fund'];
    const book = cats.map((cat, i) => row(`Zeta Invented ${cat} ${i + 1}-Reg(G)`, 'Equity', 2000000 + i, { amc: 'ACB North Mutual Fund', folio: `ACB-E${i}`, cat }));
    const r = await runFamily({ baseName: 'acb-family.xlsx', base: baseWith(book) });
    const b = bucket(r.screen['s5Performance'] as PerformanceVM, 'Equity MF');
    assert.deepEqual(b.rows, [], 'the table is empty');
    const unmatched = b.notes.find((n) => n.startsWith('5 holdings are not matched to the return data, so their returns are not shown: '))!;
    const series = b.notes.find((n) => n.startsWith('Benchmark returns not in the data, so not shown: '))!;
    assert.ok(unmatched && series && b.notes.indexOf(unmatched) < b.notes.indexOf(series), b.notes.join(' | '));
    assert.equal(series.split(' TRI (').length - 1, 5, `five missing series: ${series}`);
    const s = slideOf(r, 'Equity MF');
    // W-140 (D107, the Moderator's decision under the owner's delegation of 10 Dec 2026): before, the footnote held the
    // unmatched sentence and "More notes in the slide notes." and the benchmark sentence was in the slide notes; now both
    // are in the body, in order (the benchmark reasons stay in the body, D107), and the slide notes are empty
    assert.equal(foot(s), `${b.title}.`);
    assert.equal(body(s), b.notes.join('\n'));
    assert.ok(b.notes.indexOf(unmatched) < b.notes.indexOf(series));
    assert.equal(s.notes, '');
  });
});

describe('KI-480: a group whose matched funds have no returns', () => {
  test('its missing series is footnoted beside the "no returns" sentence', () => {
    const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
    const day: Value<DayNumber> = { kind: 'value', v: 20757 as DayNumber, unit: 'date', prov: { sources: [], method: 't' } };
    const R = { '1M': 1, '3M': 2, '6M': 3, '1Y': 4, '2Y': 5, '3Y': 6, '5Y': 7, '10Y': 8, SI: 9 };
    const h = (id: string, name: string, category: string, key: string): Holding => ({
      id, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: category, inclusion: { status: 'included' },
      cmv: { kind: 'value', v: 1, unit: 'cr', prov: { sources: [], method: 't' } },
      instrument: { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } },
    } as unknown as Holding);
    const src: PerformanceSources = {
      MF: { 'Alpha Empty Fund-Reg(G)': rec({}), 'Alpha Flexi Cap Fund-Reg(G)': rec(R) }, MF_DIRECT: {}, PMS: null, AIF: null, SIF: null, STOCK: null,
      BENCH: { [benchKey('Nifty 500 - TRI')]: { name: 'NIFTY 500 - TRI', r: R } },
      asOn: { MF: day, MF_DIRECT: day, BENCH: day }, rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
    } as PerformanceSources;
    const b = buildPerformanceVM(computePerformance([
      h('h1', 'Alpha Empty Fund', 'Large Cap Fund', 'Alpha Empty Fund-Reg(G)'),
      h('h2', 'Alpha Flexi Cap Fund', 'Flexi Cap Fund', 'Alpha Flexi Cap Fund-Reg(G)'),
    ], src)).buckets[0]!;
    assert.ok(!b.rows.some((x) => x.name === 'Alpha Empty Fund' || x.name === 'Large Cap Funds'), JSON.stringify(b.rows));
    assert.ok(b.notes.includes('Benchmark returns not in the data, so not shown: Nifty 100 - TRI (Large Cap Funds).'), JSON.stringify(b.notes));
    assert.ok(b.notes.includes('1 holding has no returns in the data and is not shown: Alpha Empty Fund.'), JSON.stringify(b.notes));
  });
});
