// covers: PERF-06 AC-20 E-147
// CR-0077: a Direct plan the plan buys has its own plan's returns on the after-plan slides and in the workbook. One invented portfolio, four
// cases: a Regular fund switched to its own Direct plan, a new Direct fund, a new Regular fund, and a Direct plan already held. The
// expected figures are worked here from the committed return lists, not read from the engine.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deckOfBook, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { equityBook } from '../helpers/argument-books.ts';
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
    for (const k of [SWITCH, NEW_DIRECT]) assert.ok(new RegExp(`${k.replace(/[()]/g, '\\$&')}\u2020\t.*\t${two(DIR[k]!.r['1Y']!)}\t${two(y3(DIR, k))}\t`).test(t), t);
    assert.ok(new RegExp(`360 ONE Flexicap Fund-Reg\\(G\\)\t.*\t${two(y3(REG, NEW_REGULAR))}\t`).test(t), t);
    assert.ok(t.includes("\u2020 2 schemes are in the Direct plan: the figures are that plan's.") && !t.includes('No performance data'), t);
  });
  test('the workbook: the same figures, the record named, and the note', () => {
    const rows = sheetTable(sheetByName(readXlsx(d.wiring.last.xlsx!.bytes), 'Proposed Funds')), head = rows[0]!;
    for (const [k, l] of [[SWITCH, DIR], [NEW_DIRECT, DIR], [NEW_REGULAR, REG]] as const) {
      const r = rows.find((x) => x[head.indexOf('Name')] === k)!;
      assert.equal(r[head.indexOf('Matched To')], k);
      assert.equal(two(Number(r[head.indexOf('3Y')])), two(y3(l, k)), k);
    }
    assert.ok(rows.some((r) => r.some((c) => /in the Direct plan: the figures are that plan's/.test(String(c)))));
  });
});
