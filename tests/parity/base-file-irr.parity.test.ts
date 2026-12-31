// covers: E-01 E-02 E-25 E-29 U-28
// CR-0056: with only the base file uploaded, both dashboards show every XIRR and benchmark XIRR it gives: a holding whose rows
// state different ones is listed row by row in the client's table, its slide and its sheet, and the Fund IRR line prints the
// file's own figures. The book is the folios book (tests/parity/both-books.ts foliosBook): one scheme on two rows, one on three.
// The answers are the figures the book's rows carry. A second test gives both readers percent-formatted cells.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Holding } from '../../app/src/model/holding.ts';
import { computeHoldingsSheets } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { parseDayText } from '../../app/src/engine/dates.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { buildBaseContributionsVM } from '../../app/src/views/returns.ts';
import { deckLines } from '../helpers/metric-statements.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { bookById } from './both-books.ts';
import { runLive } from './both-live.ts';
import { runNew } from './both-new.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const host = loadLegacyHost() as Any;
const B = createRequire(import.meta.url)('../fixtures/rows-xirr-book.cjs') as Any;
const TWO = 'Aditya Birla SL Midcap Fund(G)', THREE = '360 ONE Flexicap Fund-Reg(G)';
const r2 = (v: number | null | undefined): number | null => (v === null || v === undefined ? null : Math.round(v * 100) / 100);

/** Client, scheme, market value, XIRR and BMXIRR of every row of the uploaded file. */
function fileRows(bytes: Uint8Array): string[] {
  const aoa: Any[][] = host.XLSX.utils.sheet_to_json(host.XLSX.read(bytes, { type: 'array' }).Sheets['Base File'], { header: 1, raw: true });
  const at = (re: RegExp): number => aoa[0]!.findIndex((h) => re.test(String(h)));
  const unit = [1, 100, 1e7][[/market value \(cr/i, /market value \(l/i, /market value \(₹/i].findIndex((re) => at(re) >= 0)]!;
  const c = [at(/^client/i), at(/^instrument/i), at(/market value \((cr|l|₹)/i), at(/^xirr/i), at(/^bmxirr/i)];
  return aoa.slice(1).filter((r) => r[c[1]!]).map((r) => [r[c[0]!], r[c[1]!], r2(r[c[2]!] / unit), r2(r[c[3]!]), r2(r[c[4]!])].join('|')).sort();
}
const liveRows = (m: Any): string[] => (m.clients as Any[]).flatMap((c) => (c.rows as Any[]).filter((r) => r.level === 'item')
  .map((r) => [c.name, r.label, r2(r.cmv), r2(r.xirr), r2(r.bmxirr)].join('|'))).sort();
const val = (v: { kind: string; v?: number }): number | null => r2(v.kind === 'value' ? v.v : null);
const newRows = (hs: readonly Holding[]): string[] => computeHoldingsSheets(hs).flatMap((c) => c.rows.filter((r) => r.level === 'item')
  .map((r) => [c.clientLabel, r.label, val(r.cmv), val(r.xirr), val(r.bmXirr)].join('|'))).sort();

/** The kinds of the marks, by the current page's letters. */
const KIND: Readonly<Record<string, string>> = { annual: 'c', absolute: 'a' };

describe('CR-0056: every XIRR of the base file, on both dashboards', () => {
  test('the client tables, the decks and the Fund IRR lines', async () => {
    const b = bookById('folios');
    const live = await runLive(b), next = await runNew(b);
    const file = fileRows(b.base);
    assert.equal(file.filter((r) => r.includes(`|${TWO}|`)).length, 2);
    assert.equal(file.filter((r) => r.includes(`|${THREE}|`)).length, 3);
    assert.deepEqual(liveRows(live.model), file, 'live: every row of the file with its own figures');
    assert.deepEqual(newRows(next.store.get().review!.holdings), file, 'new: every row of the file with its own figures');
    // the decks: the client's slide prints each row's two figures; the Fund IRR slide each figure of the line
    const text = async (d: Uint8Array): Promise<string[]> => (await deckLines(d)).map((x) => x.text);
    const decks = { live: await text(live.deck), new: [...await text(next.deck), ...(await Promise.all(next.clientDecks.map((c) => text(c.deck)))).flat()] };
    for (const side of ['live', 'new'] as const) {
      for (const [x, y] of [['18.50%', '15.10%'], ['16.20%', '14.40%']]) assert.ok(decks[side].some((t) => t.includes(TWO) && t.includes(x!) && t.includes(y!)), `${side} deck: ${TWO} ${x} against ${y}`);
      for (const [x, y] of [['12.40%', '11.00%'], ['14.90%', '12.20%'], ['9.30%', '10.60%']]) assert.ok(decks[side].some((t) => t.includes(THREE) && t.includes(x!) && t.includes(y!)), `${side} deck: ${THREE} ${x} against ${y}`);
      assert.ok(decks[side].some((t) => t.includes(TWO) && t.includes('18.50% / 16.20%')), `${side} deck: the Fund IRR line`);
    }
    assert.ok(live.html['s-irr']!.includes('18.50% / 16.20%'), 'live screen: the Fund IRR line');
    assert.equal((live.html['s-holdings']!.match(/360 ONE Flexicap Fund-Reg\(G\)/g) ?? []).length, 3, 'live screen: three rows');
  });

  test('12.5% typed into Excel is 12.5% to both readers', () => {
    const X = host.XLSX;
    const b = bookById('folios');
    const wb = X.read(b.base, { type: 'array', cellNF: true, cellDates: true });
    const sh = wb.Sheets['Base File'], range = X.utils.decode_range(sh['!ref']);
    const cols = Array.from({ length: range.e.c + 1 }, (_x, c) => c).filter((c) => /xirr/i.test(String(sh[X.utils.encode_cell({ r: 0, c })]?.v ?? '')));
    assert.equal(cols.length, 2);
    for (let r = 1; r <= range.e.r; r++) for (const c of cols) {
      const cell = sh[X.utils.encode_cell({ r, c })];
      if (cell?.t === 'n') { cell.v = Number((cell.v / 100).toPrecision(15)); cell.z = '0.00%'; delete cell.w; }
    }
    const bytes = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
    const back = X.read(bytes, { type: 'array', cellDates: true, cellNF: true });
    const model = host.E.computeReview(host.E.parseBaseRows(host.E.baseAoa(X, back.Sheets['Base File'])), host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
    const want = fileRows(b.base);
    assert.deepEqual(liveRows(model), want);
    assert.deepEqual(newRows(reviewOf(nodeWiring(), { id: 'folios-pct', bytes }).review.holdings), want);
  });

  test('one XIRR computed from the rows: the same figures on both dashboards (D384)', () => {
    const X = host.XLSX, L = B.LOTS, name = (i: number): string => `Synthetic Scheme ${i}`;
    const off = (r: Any): Any => ({ ...r, x: r.x + 0.2 });
    const forms = Object.keys(B.DATE_FORMS);
    const rows = ([...B.scheme('A', name(1), L.three), ...B.scheme('A', name(2), L.two), ...B.absolute(B.scheme('B', name(3), L.sip)), ...B.young('B', name(4), [[200, 1e5, 6, 7], [90, 3e5, 2, 1]]),
      ...B.scheme(['A', 'A', 'B'], name(5), L.three), ...B.scheme('B', name(6), L.three).map((r: Any, i: number) => (i === 1 ? off(r) : r)),
      ...B.scheme('A', name(7), L.two).map((r: Any, i: number) => (i === 0 ? { ...r, b: null } : r))] as Any[])
      // every way of writing a purchase date, turn by turn
      .map((r, i) => ({ ...r, date: B.DATE_FORMS[forms[i % forms.length]!](r.days) }));
    for (const [id, crore, asOn] of [['exact', (x: number) => x, B.AS_ON], ['rounded', (x: number) => Math.round(x * 100) / 100, B.AS_ON], ['another date on the page', (x: number) => x, '3 Dec 2026']] as const) {
      const ws = X.utils.aoa_to_sheet([B.HEADERS, ...rows.map((r) => B.sheetRow(r, crore))]);
      rows.forEach((_r, i) => { const c = ws[X.utils.encode_cell({ r: i + 1, c: 2 })]; if (c?.t === 'n') c.z = 'dd-mmm-yyyy'; });
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Base File');
      const bytes = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
      const back = X.read(bytes, { type: 'array', cellDates: true, cellNF: true });
      const model = host.E.computeReview(host.E.parseBaseRows(host.E.baseAoa(X, back.Sheets['Base File'])), host.REF, { familyName: 'Sample Family', asOnDate: asOn });
      const review = reviewOf(nodeWiring(), { id: `rows-${id}`, bytes }, { asOn: parseDayText(asOn) } as never).review;
      const live = liveRows(model), next = newRows(review.holdings);
      assert.deepEqual(next, live, id);
      for (const i of [1, 2, 3]) assert.deepEqual(live.filter((r) => r.includes(`|${name(i)}|`)).map((r) => r.split('|').slice(3)), [['12', '10']], `${id}: scheme ${i}`);
      assert.deepEqual(live.filter((r) => r.includes(`|${name(4)}|`)).map((r) => r.split('|').slice(3)), [['3', '2.5']], `${id}: wholly under a year, absolute as in the file`);
      assert.equal(live.filter((r) => r.includes(`|${name(6)}|`)).length, 3, `${id}: the row the guard refuses`);
      assert.deepEqual(live.filter((r) => r.includes(`|${name(7)}|`)).map((r) => r.split('|').slice(3)), [['12', '']], `${id}: no benchmark in the file`);
      // unrounded, too: one solver, one set of flows
      for (const h of review.holdings) {
        const l = (model.holdings as Any[]).find((x) => x.client === review.clients.find((c) => c.id === h.clientId)!.label && x.name === h.instrumentName);
        if (h.xirr.kind === 'value') assert.ok(Math.abs(h.xirr.v - l.xirrFrac * 100) < 1e-6, h.instrumentName);
      }
      // the family's Fund IRR line of the scheme two clients hold, and the note
      const vm = buildBaseContributionsVM(review).scopes[0]!;
      const line = (n: string): Any => vm.lines.find((x) => x.label === n);
      const cl = [...model.contribLag.contributors, ...model.contribLag.laggards] as Any[];
      for (const x of cl) {
        const mine = line(x.name);
        assert.ok(mine, `${x.name} is listed`);
        assert.deepEqual([mine.xirr.display.text, KIND[mine.xirr.display.marker ?? ''] ?? null], [x.fundText?.replace(/ \([ac]\)$/, '') ?? `${x.fund.toFixed(2)}%`, x.mark || null], `${id}: ${x.name}`);
      }
      const five = host.E.computeReview(host.E.parseBaseRows([B.HEADERS, ...rows.filter((r) => r.name === name(5)).map((r) => B.sheetRow(r))]), host.REF, { familyName: 'S', asOnDate: B.AS_ON });
      assert.equal(r2(five.contribLag.contributors[0].fund), 12);
      const text = asOn === B.AS_ON ? '30 Nov 2026.' : '30 Nov 2026, the valuation date implied by the base file.';
      /** A note's own sentence, without its mark and the names it ends with: the current page's, which has a letter in place of both (CR-0086; W-324). */
      const core = (t: string): string => t.slice(2, t.indexOf(text.slice(0, -1)) + text.length - 1).toLowerCase();
      const liveNote = String(model.contribLag.lagNote);
      const mine = vm.notes.filter((n) => n.id.startsWith('rows-xirr')).map((n) => n.text);
      assert.ok(mine.length > 0 && mine.every((t) => t.startsWith('* ') && liveNote.toLowerCase().includes(core(t)) && t.includes(text.slice(0, -1))), `${id}: the notes: ${mine.join(' ')} | ${liveNote}`);
      const sheets = buildHoldingsVM(review);
      for (const c of sheets.clients) {
        const cov = String((model.clients as Any[]).find((x) => c.title.includes(x.name))!.covNote);
        for (const m of c.notes.filter((n) => /base file's (?:own )?rows/.test(n) && n.startsWith('* '))) assert.ok(cov.toLowerCase().includes(core(m)), `${id}: ${m} | ${cov}`);
        const marked = c.rows.filter((r) => r.level === 'item' && r.markers.some((x) => KIND[x])).map((r) => `${r.name} ${r.markers.map((x) => KIND[x] ?? '').join('')}`).sort();
        const liveMarked = (model.clients as Any[]).find((x) => c.title.includes(x.name))!.rows.filter((r: Any) => r.level === 'item' && r.mark).map((r: Any) => `${r.label} ${r.mark}`).sort();
        assert.deepEqual(marked, liveMarked, `${id}: the marks of ${c.title}`);
      }
    }
  });
});
