// covers: AC-20 DA-23 DA-24
// CR-0035: the fit-to-page helper (fit.ts), by hand on tables of made-up rows and with the committed Cambria widths. Few rows grow
// to fill the page, many tighten to the least size, a further page is made only when the rows cannot fit at the least size, and
// then the rows are spread evenly: no page carries a few left-over rows.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitBlocks, CONTENT_AREA, fillHeight, FIT, fitChart, fitTable, fitText, FOOTNOTE_AREA, leastTableHeight, stackArea, type FitTable, type FitTableSpec } from '../../../app/src/exports/pptx/fit.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';

type Row = { name: string; v: string; kind?: 'group' | 'total' };
const rows = (n: number): Row[] => Array.from({ length: n }, (_x, i) => ({ name: `Row ${i + 1}`, v: '47.36' }));
const spec = (r: Row[], o: Partial<FitTableSpec<Row>> = {}): FitTableSpec<Row> => ({
  box: CONTENT_AREA, header: ['Name', 'Value'], rows: r, cells: (x) => ({ texts: [x.name, x.v], bold: x.kind !== undefined }), wrap: [0],
  kinds: { isTotal: (x) => x.kind === 'total', isGroupHeader: (x) => x.kind === 'group' }, measure: cambria, ...o,
});
const height = (t: FitTable<Row>, p: number): number => t.pages[p]!.headerH + t.pages[p]!.rowH.reduce((a, h) => a + h, 0);

test('the content area and the footnote box are the slide\'s, in inches', () => {
  assert.deepEqual([CONTENT_AREA.x, CONTENT_AREA.y, CONTENT_AREA.x + CONTENT_AREA.w, CONTENT_AREA.y + CONTENT_AREA.h].map((v) => (v / 72).toFixed(2)), ['0.10', '1.00', '13.23', '6.88']);
  assert.deepEqual([FOOTNOTE_AREA.x, FOOTNOTE_AREA.y, FOOTNOTE_AREA.w, FOOTNOTE_AREA.h].map((v) => (v / 72).toFixed(2)), ['0.18', '6.92', '12.93', '0.26']);
});

test('three rows: 14 pt and the greatest row height; twelve rows fill the page', () => {
  const small = fitTable(spec(rows(3)));
  assert.equal(small.size, 14);
  assert.deepEqual(small.pages.map((p) => [p.headerH, ...p.rowH]), [[39.6, 39.6, 39.6, 39.6]]);
  const mid = fitTable(spec(rows(12)));
  assert.equal(mid.pages.length, 1);
  assert.ok(Math.abs(height(mid, 0) - CONTENT_AREA.h) < 0.01, 'the table ends where the content area ends');
  assert.ok(Math.abs(mid.widths.reduce((a, w) => a + w, 0) - CONTENT_AREA.w) < 0.01);
});

test('the least size, by hand: 21 rows and the header fit one page, 22 make a second', () => {
  // 423.36 pt less the header leaves 21 rows of 19.2 pt (10 pt type: 12 + 7.2): 22 x 19.2 = 422.4.
  const one = fitTable(spec(rows(21)));
  assert.deepEqual([one.pages.length, one.size], [1, 10]);
  const two = fitTable(spec(rows(22)));
  assert.equal(two.pages.length, 2);
  // A dense table may go to 9 pt, where a row is its least height, 18.72 pt: 22 x 18.72 = 411.84 and 23 x 18.72 = 430.56. Rows of
  // 16.8 pt with 3 pt margins are taken only where they save the page: 25 x 16.8 = 420 and 26 x 16.8 = 436.8.
  const dense = [21, 22, 24, 25].map((n) => fitTable(spec(rows(n), { dense: true })));
  assert.deepEqual(dense.map((t) => t.pages.length), [1, 1, 1, 2]);
  assert.deepEqual(dense.map((t) => t.margin), [FIT.margin, FIT.tightMargin, FIT.tightMargin, FIT.margin]);
});

test('over two pages the rows are spread evenly, at a larger size than the least, with one row height', () => {
  const t = fitTable(spec(rows(24)));
  assert.deepEqual(t.pages.map((p) => p.rows.length), [12, 12], 'never 21 rows and then 3');
  assert.equal(t.size, 14);
  assert.equal(new Set(t.pages.flatMap((p) => p.rowH)).size, 1);
  assert.deepEqual(t.pages.flatMap((p) => p.rows.map((r) => r.name)), rows(24).map((r) => r.name), 'every row once, in order');
});

test('CR-0048: with a level of its own each page fills itself; without it a page with fewer rows ends early', () => {
  const one = fitTable(spec(rows(25)));
  const own = fitTable(spec(rows(25), { ownLevel: true }));
  const counts = one.pages.map((p) => p.rows.length);
  assert.equal(new Set(counts).size, 2, 'an odd number over two pages');
  assert.deepEqual(own.pages.map((p) => p.rows.length), counts);
  const few = counts.indexOf(Math.min(...counts));
  assert.ok(height(one, few) < CONTENT_AREA.h - 10);
  for (const p of [0, 1]) assert.ok(Math.abs(height(own, p) - CONTENT_AREA.h) < 0.01);
});

test('for every length up to 60 no page is empty, short by more than two rows, or over its box', () => {
  for (let n = 1; n <= 60; n++) {
    const t = fitTable(spec(rows(n)));
    const counts = t.pages.map((p) => p.rows.length);
    assert.equal(counts.reduce((a, c) => a + c, 0), n);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 2, `${n}: ${counts.join()}`);
    t.pages.forEach((_p, i) => assert.ok(height(t, i) <= CONTENT_AREA.h + 0.01, `${n} page ${i + 1}`));
    assert.ok(t.size >= FIT.table.min && t.size <= FIT.table.max);
  }
});

test('a size that keeps every text on one line is preferred to a larger one that wraps', () => {
  const long = { name: 'A fund with quite a long name that needs most of the width of a narrow table', v: '47.36' };
  const box = { ...CONTENT_AREA, w: 430 };
  const t = fitTable(spec([long, ...rows(3)], { box }));
  assert.equal(t.wrapped, 0);
  assert.ok(t.size < 14 && t.size >= 10);
  assert.ok(cambria.width(long.name, t.size, false) <= t.widths[0]! - 14.4);
  const narrow = fitTable(spec([long, ...rows(3)], { box: { ...box, w: 250 } }));
  assert.equal(narrow.wrapped, 1, 'the name wraps, the figure does not');
  assert.ok(narrow.widths[1]! >= cambria.width('47.36', narrow.size, false) + 14.4);
});

test('wanted shares are kept, but no column is narrower than its longest text', () => {
  const t = fitTable(spec(rows(5), { shares: [3, 1] }));
  assert.ok(Math.abs(t.widths[0]! - 0.75 * CONTENT_AREA.w) < 0.01);
  const thin = fitTable(spec(rows(5), { shares: [1000, 1] }));
  assert.ok(thin.widths[1]! >= cambria.width('Value', 14, true) + 14.4);
});

test('CR-0043: a least width holds whatever the shares ask, and a text of lines is as wide as its longest line', () => {
  const t = fitTable(spec(rows(5), { shares: [1000, 1], least: { 1: 300 } }));
  assert.ok(t.widths[1]! >= 300 - 0.01);
  assert.ok(Math.abs(t.widths[0]! + t.widths[1]! - CONTENT_AREA.w) < 0.01);
});

test('a header of many words is widened to two lines, or to three where two would wrap a name', () => {
  const t = fitTable(spec(rows(4), { header: ['Name', 'Current Market Value of the Holding (Cr.)'], shares: [1000, 1] }));
  assert.ok(cambria.lines('Current Market Value of the Holding (Cr.)', t.size, true, t.widths[1]! - 14.4) <= 2);
  const tight = fitTable(spec([{ name: 'A name of the first column', v: '1.00' }], { header: ['Name', 'Current Market Value of the Holding (Cr.)'], box: { ...CONTENT_AREA, w: 300 } }));
  assert.equal(tight.wrapped, 0);
});

test('a group row never ends a page, the total closes the last, and room kept for a note is kept', () => {
  const r: Row[] = [...rows(11), { name: 'Group', v: '', kind: 'group' }, ...rows(12), { name: 'Total', v: '1', kind: 'total' }];
  const t = fitTable(spec(r, { kinds: { isTotal: (x) => x.kind === 'total', isGroupHeader: (x) => x.kind === 'group', totalOnce: true } }));
  assert.equal(t.pages.length, 2);
  assert.ok(t.pages.every((p) => p.rows[p.rows.length - 1]!.kind !== 'group'));
  assert.equal(t.pages[1]!.rows.at(-1)!.kind, 'total');
  const kept = fitTable(spec(rows(12), { reserve: () => 50 }));
  assert.ok(Math.abs(height(kept, 0) - (CONTENT_AREA.h - 50)) < 0.01);
  // A page whose footnote is full (null) takes no further row.
  const full = fitTable(spec(rows(9), { reserve: (x) => (x.length > 4 ? null : 0) }));
  assert.ok(full.pages.every((p) => p.rows.length <= 4));
});

test('a name of one 300-character word is broken over the lines of its column, never refused', () => {
  const t = fitTable(spec([{ name: `Fund ${'y'.repeat(300)}`, v: '47.36' }, ...rows(3)], { dense: true }));
  assert.deepEqual([t.pages.length, t.size, t.wrapped], [1, 9, 1]);
  assert.ok(t.widths[1]! >= cambria.width('Value', 9, true) + 14.4, 'the other column keeps its words whole');
  assert.ok(Math.abs(t.widths.reduce((a, w) => a + w, 0) - CONTENT_AREA.w) < 0.01);
});

test('what cannot be laid out is refused, not cut', () => {
  assert.throws(() => fitTable(spec(rows(2), { box: { ...CONTENT_AREA, w: 60 } })), RangeError);
  assert.throws(() => fitTable(spec(rows(2), { cells: () => ({ texts: ['one'] }) })), RangeError);
});

test('a single row taller than the page: one page a row as before, and the result says it does not fit', () => {
  const tall = { name: Array.from({ length: 400 }, () => 'word').join(' '), v: '47.36' };
  const box = { ...CONTENT_AREA, w: 200, h: 120 };
  const t = fitTable(spec([...rows(1), tall], { box }));
  assert.equal(t.fits, false);
  assert.ok(t.pages.some((p) => p.headerH + p.rowH.reduce((a, h) => a + h, 0) > box.h));
  assert.equal(fitTable(spec(rows(60))).fits, true);
  assert.equal(fitTable(spec(rows(3), { reserve: () => null })).fits, false, 'a row whose page cannot be printed');
});

test('fillHeight raises the short rows only, up to the greatest height', () => {
  assert.equal(fillHeight([10, 10, 30], 70, 40), 20);
  assert.equal(fillHeight([10, 10], 100, 40), 40);
  assert.equal(fillHeight([50, 50], 80, 40), 0);
});

test('stackArea: fixed parts and an equal share of the rest', () => {
  assert.deepEqual(stackArea({ x: 0, y: 10, w: 5, h: 100 }, [20, null, null], 5).map((b) => [b.y, b.h]), [[10, 20], [35, 35], [75, 35]]);
  assert.throws(() => stackArea({ x: 0, y: 0, w: 5, h: 10 }, [20], 0), RangeError);
});

test('fitText: 16 pt when it fits, 12 at the least, and it says when it does not', () => {
  const box = { x: 0, y: 0, w: 900, h: 400 };
  const few = fitText(['One short bullet.', 'Another.'], box, cambria);
  assert.deepEqual([few.size, few.fits], [16, true]);
  const many = fitText(Array.from({ length: 21 }, () => 'A bullet of one line.'), box, cambria);
  assert.ok(many.fits && many.size < 16 && many.size >= 12 && many.height <= 400);
  const over = fitText(Array.from({ length: 60 }, () => 'A bullet of one line.'), box, cambria);
  assert.deepEqual([over.size, over.fits], [12, false]);
});

test('fitChart: the largest label size whose labels stand level in their slots', () => {
  const box = { x: 0, y: 0, w: 900, h: 300 };
  assert.deepEqual(fitChart({ direction: 'column', categories: ['One', 'Two'], dataLabels: ['1.00%'] }, box, cambria), { box, labelSize: 12, fits: true });
  const names = Array.from({ length: 14 }, () => 'Distribution House');
  const t = fitChart({ direction: 'column', categories: names, dataLabels: ['71.50%'] }, box, cambria);
  assert.ok(t.fits && t.labelSize < 12, 'smaller type for many names');
  assert.equal(fitChart({ direction: 'column', categories: Array.from({ length: 60 }, () => 'Distribution'), dataLabels: [] }, box, cambria).fits, false);
  assert.equal(fitChart({ direction: 'bar', categories: Array.from({ length: 40 }, () => 'A'), dataLabels: [] }, box, cambria).fits, false);
});

test('fitBlocks: the largest type at which the blocks fit, the free room between them up to the greatest gap', () => {
  const box = { x: 1, y: 10, w: 5, h: 100 };
  const at = (lines: readonly number[]) => (z: number): number[] => lines.map((n) => n * z);
  // 5 lines of 12 are 60: the free 40 is one gap of at most 30
  assert.deepEqual(fitBlocks(box, at([2, 3]), { max: 12, min: 9 }, { min: 10, max: 30 }), { size: 12, boxes: [{ x: 1, y: 10, w: 5, h: 24 }, { x: 1, y: 64, w: 5, h: 36 }] });
  // 9 lines and the least gap: 10 pt fills the box to the point
  assert.deepEqual(fitBlocks(box, at([4, 5]), { max: 12, min: 9 }, { min: 10, max: 30 }), { size: 10, boxes: [{ x: 1, y: 10, w: 5, h: 40 }, { x: 1, y: 60, w: 5, h: 50 }] });
  // one block has no gap; blocks too tall at the least size are placed as the caller paged them
  assert.deepEqual(fitBlocks(box, at([3]), { max: 12, min: 9 }, { min: 10, max: 30 }).boxes, [{ x: 1, y: 10, w: 5, h: 36 }]);
  assert.deepEqual(fitBlocks(box, at([10, 10]), { max: 12, min: 9 }, { min: 10, max: 30 }).boxes.map((b) => [b.y, b.h]), [[10, 90], [110, 90]]);
});

test('CR-0062: the least height of a table on one page: 9 pt, the tight rows, then the margins down to the floor of a point above and below a line', () => {
  const floor = FIT.onePagePads[FIT.onePagePads.length - 1]!;
  assert.deepEqual([FIT.table.denseMin, FIT.leading, floor], [9, 1.2, 1], 'the floor for a table: 9 pt type, a point above and below a line');
  const line = FIT.table.denseMin * FIT.leading + 2 * floor;
  assert.ok(Math.abs(line - 12.8) < 1e-9, 'a row of one line is 12.8 pt at the floor');
  const s = spec(rows(20), { dense: true });
  // twenty rows of one line under a header of one line: 21 lines
  assert.ok(Math.abs(leastTableHeight(s)! - 21 * FIT.table.rowTight) < 1e-9, 'without a margin given: the tight rows (16.8 pt)');
  assert.deepEqual(FIT.onePagePads.map((pad) => Math.round(leastTableHeight(s, pad)! * 100) / 100), FIT.onePagePads.map((pad) => Math.round(21 * (FIT.table.denseMin * FIT.leading + 2 * pad) * 100) / 100));
  assert.ok(Math.abs(leastTableHeight(s, floor)! - 21 * line) < 1e-9);
  // a name of two lines at 9 pt adds a line to its row
  const long = [...rows(20), { name: Array.from({ length: 60 }, () => 'Sample').join(' '), v: '47.36' }];
  const two = leastTableHeight(spec(long, { dense: true }), floor)!;
  assert.ok(two > 22 * line + 1 && Math.abs((two - 21 * line - 2 * floor) % (FIT.table.denseMin * FIT.leading)) < 1e-6, 'the wrapped row is as many lines high as its name takes');
  // the height is exactly what one page needs: a box of it holds the table on one page, a box a point lower does not
  const at = (h: number): FitTable<Row> => fitTable(spec(rows(20), { dense: true, onePage: true, box: { ...CONTENT_AREA, h } }));
  const least = leastTableHeight(s, floor)!;
  assert.deepEqual([at(least).pages.length, at(least).fits, at(least).size], [1, true, 9]);
  assert.ok(at(least - 1).pages.length > 1, 'a point less: a second page');
  assert.equal(leastTableHeight(spec(rows(3), { dense: true, box: { ...CONTENT_AREA, w: 20 } })), null, 'columns that do not fit at 9 pt: no height');
});

test('CR-0065: a row\'s indent is counted in the column the table names; none named: the first, as before', () => {
  type Line = { client: string; name: string; v: string; indent: number };
  const book: Line[] = [
    { client: 'Sample Member One', name: 'Equity', v: '47.36', indent: 7.2 }, { client: '', name: 'Mutual Funds', v: '47.36', indent: 14 },
    { client: '', name: 'Sample Banking and Financial Services Fund', v: '31.16', indent: 21 }, { client: '', name: 'Sample Liquid Fund', v: '16.20', indent: 21 },
  ];
  const of = (w: number, o: Partial<FitTableSpec<Line>> = {}): FitTableSpec<Line> => ({
    box: { x: 0, y: 0, w, h: 400 }, header: ['Client Name', 'Instrument Name', 'Value'], rows: book, cells: (x) => ({ texts: [x.client, x.name, x.v], indent: x.indent }), wrap: [1, 0],
    kinds: { isTotal: () => false, isGroupHeader: () => false }, measure: cambria, ...o,
  });
  /** Names that take more lines in the box they are drawn in (the second column, each with its own left margin) than their row was planned with. */
  const short = (t: FitTable<Line>): number => book.filter((x, i) => cambria.lines(x.name, t.size, false, t.widths[1]! - x.indent - t.margin[1]) * t.size * FIT.leading + t.margin[0] + t.margin[2] > t.pages[0]!.rowH[i]! + 0.01).length;
  let edge = 0;
  for (let w = 240; w <= 560; w += 2) {
    const first = fitTable(of(w)), second = fitTable(of(w, { indented: 1 }));
    assert.deepEqual(fitTable(of(w, { indented: 0 })), first, `${w} pt: no column named is the first column`);
    assert.equal(short(second), 0, `${w} pt: every name has the lines it is drawn on`);
    if (short(first) > 0) edge++;
  }
  assert.ok(edge > 0, 'names indented in the second column and counted in the first are planned a line short at some width');
});

test('CR-0065: with `lineSlack` no line of a head or of a name fills its cell; not asked for, and no room kept in the header: the table is as before', () => {
  const head = '% Allocation after the plan';
  const of = (w: number, o: Partial<FitTableSpec<Row>> = {}): FitTableSpec<Row> => spec(rows(4), { box: { x: 0, y: 0, w, h: 400 }, header: ['Name', head], shares: [1000, 1], ...o });
  /** Lines the head takes where a line must leave `free` points at its end, less the lines its row was planned with. */
  const short = (t: FitTable<Row>, free: number): number => cambria.lines(head, t.size, true, t.widths[1]! - t.margin[1] - t.margin[3] - free) - Math.round((t.pages[0]!.headerH - t.margin[0] - t.margin[2]) / (t.size * FIT.leading));
  // a name on one line: its column leaves the slack free, or 0.6% of the name where that is more; not asked for: the slack alone
  const long = 'Sample Banking and Financial Services Opportunities Fund of Emerging Businesses', wide = cambria.width(long, 14, false);
  const named = (o: Partial<FitTableSpec<Row>> = {}): FitTable<Row> => fitTable(spec([{ name: long, v: '47.36' }], { shares: [1, 1000], ...o }));
  const free = (t: FitTable<Row>): number => t.widths[0]! - t.margin[1] - t.margin[3] - cambria.width(long, t.size, false);
  assert.ok(wide * FIT.slackShare > FIT.slack, 'the name is long enough for its share to be more than the slack');
  assert.deepEqual([named().size, named({ lineSlack: true }).size, named().wrapped, named({ lineSlack: true }).wrapped], [14, 14, 0, 0]);
  assert.ok(Math.abs(free(named()) - FIT.slack) < 1e-6, `not asked for: ${free(named()).toFixed(3)} pt free`);
  assert.ok(Math.abs(free(named({ lineSlack: true })) - wide * FIT.slackShare) < 1e-6, `asked for: ${free(named({ lineSlack: true })).toFixed(3)} pt free`);
  let edge = 0, full = 0;
  for (let w = 150; w <= 300; w++) {
    const plain = fitTable(of(w, { headSlack: false })), kept = fitTable(of(w, { lineSlack: true }));
    assert.deepEqual(fitTable(of(w, { lineSlack: false, headSlack: false })), plain, `${w} pt: not asked for is as before`);
    assert.ok(short(kept, FIT.slack - 1e-6) <= 0, `${w} pt: every line of the head leaves the slack free`);
    assert.ok(Math.abs(kept.widths[0]! + kept.widths[1]! - w) < 0.01, `${w} pt: the columns fill the table`);
    if (short(plain, FIT.slack - 1e-6) > 0) edge++;
    // "% Allocation" on one line of a head of three, to the hundredth of a point: the case of the Rebalancing Holding Sheet at 14 pt
    if (plain.size === 14 && Math.abs(plain.widths[1]! - plain.margin[1] - plain.margin[3] - cambria.width('% Allocation', 14, true)) < 0.01) {
      full++;
      assert.ok(kept.size < 14 || kept.widths[1]! >= plain.widths[1]! + 2 - 0.01, `${w} pt: the column is two points wider, or the type a step smaller`);
    }
  }
  assert.ok(edge > 0, 'a head line planned with less than the slack free at some width');
  assert.ok(full > 0, 'at 14 pt "% Allocation" fills its cell at some width');
});

test('CR-0065 (D522): the header of every table keeps room at the end of its lines where that is free; a table that would pay for it stays as it was', () => {
  const head = '% Allocation after the plan';
  const of = (w: number, o: Partial<FitTableSpec<Row>> = {}, r: Row[] = rows(4)): FitTableSpec<Row> => spec(r, { box: { x: 0, y: 0, w, h: 400 }, header: ['Name', head], shares: [1000, 1], ...o });
  const room = (box: number): number => Math.min(box - FIT.slack, box / (1 + FIT.slackShare));
  /** A line of the head fills its cell: counted with the room at its end, the head takes a line more. */
  const fills = (t: FitTable<Row>): boolean => { const box = t.widths[1]! - t.margin[1] - t.margin[3]; return cambria.lines(head, t.size, true, room(box)) > cambria.lines(head, t.size, true, box); };
  const count = { mended: 0, stayed: 0, untouched: 0 };
  const tried = (s: (o: Partial<FitTableSpec<Row>>) => FitTableSpec<Row>, what: string): void => {
    const never = fitTable(s({ headSlack: false })), always = fitTable(s({ headSlack: true })), auto = fitTable(s({}));
    const tall = (t: FitTable<Row>): number => Math.max(0, ...t.pages.map((p) => p.headerH + p.rowH.reduce((a, h) => a + h, 0)));
    const free = always.size >= never.size && always.pages.length <= never.pages.length && always.wrapped <= never.wrapped && (always.fits || !never.fits) && tall(always) <= tall(never) + 0.005;
    assert.ok(!fills(always), `${what}: asked for, no line of the head fills its cell`);
    assert.deepEqual(auto, fills(never) && free ? always : never, `${what}: the room where it is free, else the table as it was`);
    assert.ok(auto.size >= never.size && auto.pages.length <= never.pages.length && auto.wrapped <= never.wrapped && tall(auto) <= tall(never) + 0.005, `${what}: no smaller type, no page more, no row more on two lines, no more height`);
    count[!fills(never) ? 'untouched' : free ? 'mended' : 'stayed']++;
  };
  for (let w = 150; w <= 300; w++) tried((o) => of(w, o), `${w} pt`);
  // a name that fills what the head leaves it: room for the head would put the name on two lines, so the table stays
  const long = 'Sample Banking and Financial Services Opportunities Fund';
  for (let w = 300; w <= 520; w++) tried((o) => of(w, o, [{ name: long, v: '47.36' }, ...rows(3)]), `a long name, ${w} pt`);
  assert.ok(count.mended > 0 && count.stayed > 0 && count.untouched > 0, JSON.stringify(count));
});
