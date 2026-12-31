// covers: PERF-06 AC-20 E-147
// CR-0077: a Direct plan the plan buys has its own plan's returns on the after-plan slides and in the workbook. One invented portfolio, four
// cases: a Regular fund switched to its own Direct plan, a new Direct fund, a new Regular fund, and a Direct plan already held. The
// expected figures are worked here from the committed return lists, not read from the engine.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deckOfBook, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { equityBook } from '../helpers/argument-books.ts';
import { screenLines } from '../helpers/screen-text.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';

const list = (f: string): Record<string, { r: Record<string, number | null> }> => JSON.parse(readFileSync(new URL(`../../data/refdata/${f}.json`, import.meta.url), 'utf8'));
const REG = list('MF_PERF'), DIR = list('MF_PERF_DIRECT');
const FROM = 'Axis Large Cap Fund-Reg(G)', SWITCH = 'Axis Large Cap Fund(G)-Direct Plan', NEW_DIRECT = 'SBI Focused Fund(G)-Direct Plan', NEW_REGULAR = '360 ONE Flexicap Fund-Reg(G)';
const HELD = 'Mirae Asset Large Cap Fund - Direct Plan - Growth', HELD_KEY = 'Mirae Asset Large Cap Fund(G)-Direct Plan';
const book = (): DeckBook => { const b = equityBook(), rows = [...b.book, { ...b.book[0]!, name: HELD, amc: 'Mirae Asset', folio: 'BD-9', mv: 5_000_000, invested: 4_000_000 }]; return { ...b, id: 'bought-direct' as never, holdings: rows.length, book: rows }; };
const two = (x: number): string => x.toFixed(2);
const y3 = (l: typeof REG, k: string): number => l[k]!.r['3Y']!;

describe('CR-0077: the returns of a Direct plan the plan buys', () => {
  let d: BookDeck;
  const text = (id: string): string => d.inv.slides.flatMap((s, i) => (d.ofSlide[i] === id ? s.shapes.map((x) => x.text) : [])).join('\n');
  before(async () => { d = await deckOfBook(book(), { channel: 'release', profile: 1, rebalance: move(FROM, 10000, [[SWITCH, 4000], [NEW_DIRECT, 3000], [NEW_REGULAR, 3000]]) }); await d.store.exportWorkbook(); });

  test('the after-plan analytics: each fund at its own plan, and the weighted 3Y return over all of the value', () => {
    // Crore after the plan: 1.50 sold, of it 0.60, 0.45 and 0.45; held on: Mirae 0.50, HDFC Mid Cap 0.90, SBI Focused Regular 1.00, HSBC Corporate Bond 0.40
    const lines: Array<[number, number]> = [[0.6, y3(DIR, SWITCH)], [0.45, y3(DIR, NEW_DIRECT)], [0.45, y3(REG, NEW_REGULAR)], [0.5, y3(DIR, HELD_KEY)], [0.9, y3(REG, 'HDFC Mid Cap Fund-Reg(G)')], [1, y3(REG, 'SBI Focused Fund-Reg(G)')], [0.4, y3(REG, 'HSBC Corporate Bond Fund-Reg(G)')]];
    const total = lines.reduce((s, [w, r]) => s + w * r, 0) / lines.reduce((s, [w]) => s + w, 0), t = text('C-54:post');
    assert.ok(t.includes(`Axis Large Cap\t13.95\t${two(y3(DIR, SWITCH))}`), t);
    assert.ok(t.includes(`SBI Focused\t33.72\t${two((0.45 * y3(DIR, NEW_DIRECT) + y3(REG, 'SBI Focused Fund-Reg(G)')) / 1.45)}`), t);
    assert.ok(t.includes(`360 ONE Flexicap\t10.47\t${two(y3(REG, NEW_REGULAR))}`) && t.includes(`Mirae Asset Large Cap\t11.63\t${two(y3(DIR, HELD_KEY))}`), t);
    assert.ok(t.includes(`${two(total)}%`) && t.includes('both over 100.00%'), t);
  });
  test('Performance: Proposed Funds has a row for each fund bought, the Direct ones marked and explained', () => {
    const t = text('C-23');
    for (const k of [SWITCH, NEW_DIRECT]) assert.ok(new RegExp(`${k.replace(/[()]/g, '\\$&')}\\*\t.*\t${two(DIR[k]!.r['1Y']!)}\t${two(y3(DIR, k))}\t`).test(t), t);
    assert.ok(new RegExp(`360 ONE Flexicap Fund-Reg\\(G\\)\t.*\t${two(y3(REG, NEW_REGULAR))}\t`).test(t), t);
    assert.ok(t.includes("* In the Direct plan: the figures are that plan's.") && !t.includes('No performance data'), t);
  });
  test('the workbook: the same figures, the record named, and the note', () => {
    const rows = sheetTable(sheetByName(readXlsx(d.wiring.last.xlsx!.bytes), 'Proposed Funds')), head = rows[0]!;
    for (const [k, l] of [[SWITCH, DIR], [NEW_DIRECT, DIR], [NEW_REGULAR, REG]] as const) {
      const r = rows.find((x) => String(x[head.indexOf('Name')]) === `${k}*` || x[head.indexOf('Name')] === k)!;
      assert.equal(/\*$/.test(String(r[head.indexOf('Name')])), l === DIR, 'the mark of the note');
      assert.equal(r[head.indexOf('Matched To')], k);
      assert.equal(two(Number(r[head.indexOf('3Y')])), two(y3(l, k)), k);
    }
    assert.ok(rows.some((r) => r.some((c) => /\* .*In the Direct plan: the figures are that plan's/.test(String(c)))));
  });
});

const KOTAK = 'Kotak Mid Cap Fund-Reg(G)', KOTAK_D = 'Kotak Mid Cap Fund(G)-Direct Plan', BOND = 'HSBC Corporate Bond Fund-Reg(G)', BOND_D = 'Kotak Corporate Bond Fund(G)-Direct Plan';
/** The notes of a fund in the Direct plan the plan buys, of one held in it, and of a scheme with only that plan; a table with two of the kinds has one note, which names the funds of the shorter list (CR-0086). */
const NOTE = /\* (?:In the Direct plan|Direct plans): [^*]*that plan's/g, HELD_NOTE = /\* (?:Held in the Direct plan|Direct plan held|Direct plans): [^*]*the Regular plan's/g, ONLY_NOTE = /\* (?:Only a Direct plan|Direct plans)[^*]*that plan's/g;
const times = (t: string, re: RegExp): number => [...t.matchAll(re)].length;
/** Kotak Mid Cap 2.00, SBI Focused 1.00, HSBC Corporate Bond 1.00 and the Mirae Direct plan 0.50 Crore. */
const other = (): DeckBook => {
  const b = equityBook(), at = (i: number, name: string, amc: string, cat: string, mv: number) => ({ ...b.book[i]!, name, amc, cat, mv, invested: Math.round(mv * 0.8) });
  const bond = b.book.findIndex((r) => r.name === BOND), rows = [at(0, KOTAK, 'Kotak Mahindra', 'Mid Cap Fund', 20_000_000), at(1, 'SBI Focused Fund-Reg(G)', 'SBI', 'Focused Fund', 10_000_000), at(bond, BOND, 'HSBC', 'Corporate Bond Fund', 10_000_000), { ...b.book[0]!, name: HELD, amc: 'Mirae Asset', folio: 'BD-9', mv: 5_000_000, invested: 4_000_000 }];
  return { ...b, id: 'bought-direct-2' as never, holdings: rows.length, book: rows };
};
const proposed = async (...plans: Array<ReturnType<typeof move>>): Promise<{ d: BookDeck; slides: string[] }> => {
  const d = await deckOfBook(other(), { channel: 'release', profile: 1, rebalance: (s) => plans.forEach((p) => p(s)) });
  return { d, slides: d.inv.slides.flatMap((s, i) => (d.ofSlide[i] === 'C-23' ? [s.shapes.map((x) => x.text).join('\n')] : [])) };
};
/** A table row's figure under a column head, by the fund's name. */
const cell = (slide: string, name: string, head: string): string => {
  const lines = slide.split('\n').map((x) => x.split('\t')), at = lines.findIndex((x) => x[0]!.startsWith(name)), top = lines.slice(0, at).reverse().find((x) => x.includes(head))!;
  return lines[at]![top.indexOf(head)]!;
};

describe('CR-0077: the marks and notes of Performance: Proposed Funds', () => {
  test('an equity and a debt fund bought in the Direct plan: two tables on one slide, one true note, and the 2Y return of the Direct plan', async () => {
    const { slides } = await proposed(move(KOTAK, 10000, [[KOTAK_D, 10000]]), move(BOND, 10000, [[BOND_D, 10000]]));
    assert.equal(slides.length, 1);
    const t = slides[0]!;
    for (const k of [KOTAK_D, BOND_D]) assert.ok(t.includes(`${k}*`), k);
    assert.equal(times(t, NOTE), 1, 'once');
    assert.doesNotMatch(t, /\d+ schemes? (?:is|are) in the Direct plan/);
    assert.equal(cell(t, BOND_D, '2Y'), two(DIR[BOND_D]!.r['2Y']!));
  });
  test('beside a Regular debt fund each has the 2Y return of its own list', async () => {
    const REG_BOND = 'Axis Corp Bond Fund-Reg(G)', { slides } = await proposed(move(BOND, 10000, [[BOND_D, 5000], [REG_BOND, 5000]])), t = slides.join('\n');
    assert.deepEqual([cell(t, BOND_D, '2Y'), cell(t, REG_BOND, '2Y')], [two(DIR[BOND_D]!.r['2Y']!), two(REG[REG_BOND]!.r['2Y']!)]);
  });
  test('a held Direct plan topped up beside a bought one: both marks and both notes, also on a slide with every table', async () => {
    const few = await proposed(move(KOTAK, 10000, [[KOTAK_D, 5000], [HELD, 5000]]));
    const full = await proposed(move(KOTAK, 10000, [[KOTAK_D, 3000], [HELD, 1000], ['Axis Balanced Advantage Fund(G)-Direct Plan', 1500], ['Axis Gold Fund(G)-Direct Plan', 1500], ['Altiva Equity Long-Short Fund-Reg(G)', 1000], ['2Point2 Capital - Long term Value', 1000], ['Aionios Alpha Fund I', 1000]]), move(BOND, 5000, [[BOND_D, 10000]]));
    for (const [name, { slides }] of [['few', few], ['full', full]] as const) for (const t of slides) {
      if (t.includes(`${KOTAK_D}*`)) assert.ok(times(t, NOTE) === 1, `${name}: ${t}`);
      if (t.includes(HELD)) assert.ok(t.includes(`${HELD}*`) && times(t, HELD_NOTE) === 1, `${name}: ${t}`);
      assert.doesNotMatch(t, /as for every fund of this table/, 'a bought Direct plan stands in it');
    }
    assert.ok(full.slides.join('\n').includes(HELD));
  });
  test('the workbook and the Rebalancing screen mark the rows their notes speak of', async () => {
    const { d } = await proposed(move(KOTAK, 10000, [[KOTAK_D, 5000], [HELD, 5000]]));
    await d.store.exportWorkbook();
    const rows = sheetTable(sheetByName(readXlsx(d.wiring.last.xlsx!.bytes), 'Proposed Funds')), names = rows.map((r) => String(r[rows[0]!.indexOf('Name')] ?? '')), notes = rows.filter((r) => r[0] === 'Note').map((r) => String(r[1]));
    assert.ok(names.includes(`${KOTAK_D}*`) && names.includes(`${HELD}*`), names.join(' | '));
    assert.deepEqual([NOTE, HELD_NOTE].map((re) => times(notes.join('\n').replace(/\* [^:\n]*: /g, '* '), re)), [1, 1], notes.join('\n'));
    const screen = (await screenLines(d.store)).map((l) => l.text);
    for (const n of [KOTAK_D, HELD]) assert.ok(screen.some((x) => x.replace(/[\s|]+/g, ' ').replace(/ \*/g, '*').includes(`${n}*`)), n);
  });
  test('a retirement plan that holds shares stands in no debt table, and is named as without returns', async () => {
    const R = 'HDFC Retirement Fund-Equity Plan(G)-Direct Plan', { slides } = await proposed(move(KOTAK, 10000, [[KOTAK_D, 5000], [R, 5000]])), t = slides.join('\n');
    assert.doesNotMatch(t, /Debt Oriented|CRISIL/);
    assert.ok(t.includes(R) && !new RegExp(`${R.replace(/[()]/g, '\\$&')}\\S?\t`).test(t), t);
  });
});

/** No plan at all: Direct plans held in two tables of one slide, one of them beside a scheme with only a Direct plan, and a fund that matches no return data. */
const noPlan = (only: boolean): DeckBook => {
  const b = equityBook(), of = (i: number, name: string, amc: string, cat: string, mv: number, asset = 'Equity') => ({ ...b.book[0]!, name, amc, cat, asset, folio: `TN-${i}`, mv, invested: Math.round(mv * 0.8) });
  const rows = [of(1, 'Axis Large Cap Fund-Reg(G)', 'Axis', 'Large Cap Fund', 14_000_000), of(2, HELD, 'Mirae Asset', 'Large Cap Fund', 6_000_000), ...(only ? [of(3, 'Zerodha CASE Nifty LargeMidcap 250 Index Fund(G)-Direct Plan', 'Zerodha', 'Index Funds', 2_500_000)] : []),
    of(4, 'Sample Unmatched Fund', 'Sample Mutual Fund', 'Flexi Cap Fund', 3_500_000), of(5, 'HDFC Balanced Advantage Fund - Direct Plan - Growth Option', 'HDFC', 'Balanced Advantage', 5_500_000, 'Hybrid'),
    of(6, 'Kotak Multi Asset Allocation Fund-Reg(G)', 'Kotak Mahindra', 'Multi Asset Allocation Fund', 5_000_000, 'Hybrid'), of(7, BOND, 'HSBC', 'Corporate Bond Fund', 8_000_000, 'Debt')];
  return { ...b, id: 'two-notes' as never, holdings: rows.length, book: rows };
};
describe('CR-0077: the notes of the Performance Sheet, no plan', () => {
  for (const only of [true, false]) test(`a held Direct plan in two tables of a slide${only ? ', one with a scheme that has only a Direct plan' : ''}: one note, and the fund without a row by its name`, async () => {
    const d = await deckOfBook(noPlan(only), { channel: 'release', profile: 1 });
    const slides = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-22').map((s) => s.shapes.map((x) => x.text).join('\n')), t = slides.find((x) => x.includes(`${HELD}*`))!;
    assert.ok(t.includes('HDFC Balanced Advantage Fund - Direct Plan - Growth Option*'), t);
    assert.equal(times(t, HELD_NOTE), 1, t);
    assert.ok(t.includes('1 holding is not matched to the return data, so its returns are not shown: Sample Unmatched Fund.'), t);
    assert.match(t, /Benchmarks as on /);
    if (only) { assert.doesNotMatch(t, /as for every fund of this table/); assert.equal(times(t, ONLY_NOTE), 1, t); }
  });
});

/** The foot with the least room: three tables, both marks, a fund sold whole, "NA", and a holding without a row in two of the tables. */
test('CR-0077: a full slide of the Performance Sheet, with a fund sold whole and a holding without a row in two of its tables: the shaded row keeps its word, and tables of one plan and date share a sentence (D537)', async () => {
  const b = noPlan(true), rows = [...b.book, { ...b.book.at(-1)!, name: 'Sample Unmatched Credit Fund', amc: 'Sample Mutual Fund', cat: 'Credit Risk Fund', folio: 'TN-8', mv: 2_000_000, invested: 1_600_000 }];
  const d = await deckOfBook({ ...b, id: 'full-foot' as never, holdings: rows.length, book: rows }, { channel: 'release', profile: 1, rebalance: move(FROM, 10000, [['HDFC Small Cap Fund-Reg(G)', 10000]]) });
  const slides = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-22').map((s) => s.shapes.map((x) => x.text).join('\n')), t = slides.find((x) => x.includes(FROM))!;
  for (const x of [`${HELD}*`, 'Index Fund(G)-Direct Plan*', 'Kotak Multi Asset', BOND]) assert.ok(t.includes(x), `one slide with every table: ${x}\n${t}`);
  assert.match(t, /Shaded: sold whole in the plan\./);
  assert.match(t, /Equity MF, Hybrid MF and Debt MF, Regular plans, as on \d+ [A-Z][a-z]{2} \d{4}\./);
  // and nothing pays for it: the units, both counts, both marks' notes and the benchmarks' date
  for (const x of [/Returns, market cap split and YTM in %\./, /1 holding \(Equity MF\) |Sample Unmatched Fund/, /1 holding \(Debt MF\) |Sample Unmatched Credit Fund/, new RegExp(HELD_NOTE.source), new RegExp(ONLY_NOTE.source), /Benchmarks as on /]) assert.match(t, x);
});
