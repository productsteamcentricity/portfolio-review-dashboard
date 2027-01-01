// covers: E-25 E-57 E-80 U-23
// CR-0085 (the owner, 31 Dec 2026: "if no cashflow statement is shared, then do a sumproduct average of Xirr and Bmxirr mentioned in the
// base file and if cashflow statement is shared then calculate"): the asset, product and Grand Total rows of a client's holdings on both
// dashboards, on the invented book of tools/regression/CR-0085-weighted-base-xirr.js. The answers are worked by hand beside the rows; then
// every total row, mark and share of the new dashboard equals the current one's, on the screen's view-model, the slide and the workbook.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Review } from '../../app/src/model/review.ts';
import type { ReviewReturns } from '../../app/src/engine/returns/review-returns.ts';
import { applyHoldingReturns } from '../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview } from '../../app/src/engine/returns/review-returns.ts';
import { buildHoldingsVM, type HoldingsClientVM } from '../../app/src/views/holdings.ts';
import { buildOverviewVM } from '../../app/src/views/overview.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { renderC21 } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { deckOf } from '../exports/pptx/sheet-deck.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const T = createRequire(import.meta.url)(path.join(REPO, 'tests', 'fixtures', 'irr-join-book.cjs')) as Any;
const { P, Q, FUND } = T;
const CR = 1e7;
const host = loadLegacyHost();

/* bought a year before the closing day: its transactions give `rate` and `bench`, the base file states x and b, others on purpose */
const hold = (c: string, name: string, mv: number, rate: number, bench: number, x: number | null, b: number | null, o: Any = {}): Any =>
  T.held(c, name, 'alpha', mv * CR / (1 + rate / 100), rate, bench, { days: 365, base: [x, b], ...o });
const parts = (): Record<string, Any> => ({
  a: hold(P, FUND.flexi, 3, 20, 10, 12, 10),
  b: hold(P, FUND.mid, 1, 25, 15, 20, null),
  c: hold(P, FUND.value, 4, 25, 20, 8, 11, { product: 'PMS' }),
  d: hold(P, FUND.debt, 1.5, 7, 6, 7, 6),
  e: hold(P, FUND.liquidDirect, 0.5, 5, 5, null, 5),
  f: hold(Q, FUND.flexi, 1, 10, 9, 5, 6),
  g: hold(Q, FUND.mid, 3, 12, 8, 9, 8),
});
const none = (...ks: string[]) => (p: Record<string, Any>): void => ks.forEach((k) => { p[k].fund = []; p[k].bench = []; });

type Total = [string, number | null, number | null, string, number | null, number | null];
type Both = { live: Any; review: Review; returns: ReviewReturns | null; clients: HoldingsClientVM[] };
/** Both dashboards on one book, with or without its report. */
function run(change: ((p: Record<string, Any>) => void) | null, report: boolean, asOn?: number): Both {
  const p = parts();
  change?.(p);
  const f = T.files(host.XLSX, T.join(Object.values(p)));
  const wb = host.XLSX.read(f.base, { type: 'array', cellDates: true, cellNF: true } as never) as Any;
  const iw = host.XLSX.read(f.irr, { type: 'array', cellDates: true }) as Any;
  const E = host.E as Any;
  const irr = report ? E.parsers.parseIRR(iw.SheetNames, (s: string) => host.XLSX.utils.sheet_to_json(iw.Sheets[s], { header: 1, raw: true })) : null;
  const live = E.computeReview(E.parseBaseRows(E.baseAoa(host.XLSX, wb.Sheets['Base File'])), irr ? { ...(host.REF as Any), IRR: irr } : host.REF, { familyName: 'Sample Family', asOnDate: T.AS_ON });
  const w = nodeWiring();
  let review = reviewOf(w, { id: 'cr-0085', bytes: new Uint8Array(f.base) } as never, asOn === undefined ? {} : { asOn }).review as Review;
  let returns: ReviewReturns | null = null;
  if (report) {
    const l = w.loadIrrFile!(new Uint8Array(f.irr), 'report.xlsx');
    if (!('irr' in l)) throw new Error(String(l.kind));
    review = applyHoldingReturns(review, l.irr);
    returns = returnsForReview(review, l.irr);
  }
  return { live, review, returns, clients: buildHoldingsVM(review, { returns }).clients };
}
const r2 = (v: number | null | undefined): number | null => (v == null ? null : Math.round(v * 100) / 100);
const val = (v: Any): number | null => (v?.kind === 'value' ? r2(v.v) : null);
const of = (b: Both, c: string): HoldingsClientVM => b.clients.find((x) => x.title === c)!;
const liveOf = (b: Both, c: string): Any => b.live.clients.find((x: Any) => x.name === c);
const liveTotals = (b: Both, c: string): Total[] => liveOf(b, c).rows.filter((r: Any) => r.level !== 'item').map((r: Any) => [r.label, r2(r.xirr), r2(r.bmxirr), (r.xavg ? 'x' : '') + (r.bavg ? 'b' : ''), r2(r.xcov), r2(r.bcov)]);
/** The totals of a client on the new dashboard, once they are found equal to the current one's. */
function totals(b: Both, c: string): Total[] {
  const t = of(b, c).sheet.rows.filter((r) => r.level !== 'item').map((r): Total => [r.label, val(r.xirr), val(r.bmXirr), (r.xirrAverage ? 'x' : '') + (r.bmXirrAverage ? 'b' : ''), val(r.xirrCoveragePct), val(r.bmXirrCoveragePct)]);
  assert.deepEqual(t, liveTotals(b, c), `${c}: the two dashboards`);
  return t;
}
/** The notes on averages, one text: the current page prints them in one paragraph. */
const wNotes = (b: Both, c: string): string => of(b, c).notes.join(' ');

const WANT_P: Total[] = [
  ['Equity', 11, 10.57, 'xb', null, 87.5], /* (3x12 + 1x20 + 4x8) / 8; (3x10 + 4x11) / 7, on 7 of 8 */
  ['Mutual Funds', 14, 10, 'xb', null, 75], /* (36 + 20) / 4; 30 / 3, on 3 of 4 */
  ['PMS', 8, 11, '', null, null], /* one holding: its own */
  ['Debt', 7, 5.75, 'xb', 75, null], /* 10.5 / 1.5, on 1.5 of 2; (1.5x6 + 0.5x5) / 2 */
  ['Mutual Funds', 7, 5.75, 'xb', 75, null],
  ['Grand Total', 10.37, 9.5, 'xb', 95, 90], /* (88 + 10.5) / 9.5, on 9.5 of 10; (74 + 11.5) / 9, on 9 of 10 */
];
const WANT_Q: Total[] = [['Equity', 8, 7.5, 'xb', null, null], ['Mutual Funds', 8, 7.5, 'xb', null, null], ['Grand Total', 8, 7.5, 'xb', null, null]]; /* (1x5 + 3x9) / 4; (1x6 + 3x8) / 4 */
const W_BASE = "* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.";
const PART = '* An average counts only what has a figure:';

describe('CR-0085: the total rows averaged by market value, on both dashboards', () => {
  const base = run(null, false);

  test('the base file alone: the hand answers, the notes word for word, each holding as the file states it', () => {
    assert.deepEqual(totals(base, P), WANT_P);
    assert.deepEqual(totals(base, Q), WANT_Q);
    assert.equal(wNotes(base, P), `${W_BASE} ${PART} Equity BMXIRR on 87%; Equity / Mutual Funds BMXIRR on 75%; Debt on 75% (BMXIRR on 100%); Debt / Mutual Funds on 75% (BMXIRR on 100%); Grand Total on 95% (BMXIRR on 90%) of its value.`);
    assert.equal(wNotes(base, Q), W_BASE);
    for (const c of [P, Q]) assert.equal(wNotes(base, c), liveOf(base, c).covNote);
    const items = of(base, P).sheet.rows.filter((r) => r.level === 'item');
    assert.deepEqual(items.map((r) => [r.label, val(r.xirr), val(r.bmXirr)]), liveOf(base, P).rows.filter((r: Any) => r.level === 'item').map((r: Any) => [r.label, r2(r.xirr), r2(r.bmxirr)]));
    assert.ok(items.every((r) => !r.xirrAverage && !r.bmXirrAverage));
  });

  test('CR-0086: XIRR by category: the same lines, figures, marks and shares on both, with the report, without it and under 90% cover', () => {
    for (const [report, change] of [[false, null], [true, null], [true, none('b', 'e')], [true, none('f', 'g')]] as const) {
      const b = run(change, report);
      for (const c of [P, Q]) {
        const mine = of(b, c).sheet.categories.map(({ assetLabel, row: r }, i) => { const cells = of(b, c).byCategory.rows[i]!.cells;
          return [assetLabel, r.label, r2((r.cmv as Any).v), val(r.xirr), val(r.bmXirr), val(r.xirrCoveragePct), val(r.bmXirrCoveragePct), cells.xirr.marker !== null, cells.bmXirr.marker !== null]; });
        const l = liveOf(b, c).byCategory;
        assert.ok(mine.length > 0);
        assert.deepEqual(l.rows.map((r: Any) => [r.asset, r.category, r2(r.cmv), r2(r.xirr), r2(r.bmxirr), r2(r.xcov), r2(r.bcov), r.xnote, r.bnote]), mine, c);
        if (!report) assert.deepEqual(l.notes, of(b, c).byCategory.notes);
      }
    }
  });

  test('any share above zero shows; NA only where nothing worth more than zero has a figure, with the reason', () => {
    const m = run((p) => { p.a.base[0].x = null; p.c.base[0].x = null; p.d.base[0].x = null; for (const k of ['a', 'c', 'd', 'e']) p[k].base[0].b = null; }, false);
    assert.deepEqual(totals(m, P), [['Equity', 20, null, 'x', 12.5, null], ['Mutual Funds', 20, null, 'x', 25, null], ['PMS', null, null, '', null, null], ['Debt', null, null, '', null, null], ['Mutual Funds', null, null, '', null, null], ['Grand Total', 20, null, 'x', 10, null]]);
    const notes = of(m, P).notes;
    assert.ok(notes.includes('Debt, Debt / Mutual Funds: XIRR and BMXIRR are NA. No holding on it with a market value above zero has an XIRR or a BMXIRR in the base file.'), JSON.stringify(notes));
    assert.ok(notes.includes('Equity, Equity / Mutual Funds, Grand Total: BMXIRR is NA. No holding on it with a market value above zero has a BMXIRR in the base file.'), JSON.stringify(notes));
    const z = run((p) => { p.a.base[0].mv = 0; }, false);
    assert.deepEqual(totals(z, P).slice(0, 3).map((r) => r.slice(0, 4)), [['Equity', 10.4, 11, 'xb'], ['PMS', 8, 11, ''], ['Mutual Funds', 20, null, 'x']], '(1x20 + 4x8) / 5');
    const w = run((p) => { p.f.base[0].mv = 0; p.g.base[0].mv = 0; }, false);
    assert.deepEqual(totals(w, Q).map((r) => r.slice(1, 3)), [[null, null], [null, null], [null, null]]);
  });

  test('a fund on two rows of the file counts by the file\'s rows (D552)', () => {
    const m = run((p) => { const r = p.g.base[0]; p.g.base = [{ ...r, inv: r.inv / 3, mv: CR, x: 6, b: 4 }, { ...r, inv: r.inv * 2 / 3, mv: 2 * CR, x: 12, b: 10 }]; }, false);
    assert.deepEqual(totals(m, Q).map((r) => r.slice(0, 4)), WANT_Q.map((r) => [r[0], 8.75, 7.5, 'xb'])); /* (1x5 + 1x6 + 2x12) / 4; (1x6 + 1x4 + 2x10) / 4 */
  });

  test('a report for one client only: that client calculated from the transactions, no average; the other as with the base file alone', () => {
    const m = run(none('f', 'g'), true), t = totals(m, P);
    /* all bought on one day a year ago: the rate of the whole is value / invested. Debt: 2 / (1.5 / 1.07 + 0.5 / 1.05) - 1 = 6.49% */
    assert.deepEqual(t[3], ['Debt', 6.49, 5.75, '', null, null]);
    assert.ok(t.every((r) => r[3] === '' && r[1] !== null && r[2] !== null));
    assert.ok(!of(m, P).notes.some((x) => /average/.test(x)), JSON.stringify(of(m, P).notes));
    assert.deepEqual(totals(m, Q), WANT_Q);
    assert.equal(wNotes(m, Q), W_BASE);
  });

  test('a report under 90% cover: the holding\'s own transactions in the average, the reason in the note (D550)', () => {
    const m = run(none('b', 'e'), true), t = totals(m, P);
    assert.deepEqual(t[0], ['Equity', 22.5, 15.71, 'xb', null, 87.5]); /* (3x20 + 1x20 + 4x25) / 8; (3x10 + 4x20) / 7 */
    assert.deepEqual(t[1], ['Mutual Funds', 20, 10, 'xb', null, 75]);
    assert.deepEqual(t[5], ['Grand Total', 20.05, 13.5, 'xb', 95, 90]); /* (180 + 10.5) / 9.5; (110 + 9 + 2.5) / 9 */
    assert.ok(wNotes(m, P).startsWith("* Equity, Equity / Mutual Funds, Debt, Debt / Mutual Funds, Grand Total: XIRR and BMXIRR are averages weighted by market value, from the XIRR of each holding: its transactions' where the report has them, else the base file's XIRR; a holding whose transactions give none is left out; BMXIRR the same way. Not calculated from transactions for Equity: its holdings with transactions hold 87% of its value, under 90%;"), wNotes(m, P));
    const lead = (s: string): string => s.slice(s.indexOf('from the XIRR of each'), s.indexOf(PART)).trim();
    assert.ok(liveOf(m, P).covNote.includes(lead(wNotes(m, P))), 'word for word');
  });

  test('a holding whose transactions give no rate is left out; the base file\'s figure does not stand in', () => {
    const m = run((p) => { none('e')(p); p.b.fund = p.b.fund.filter((l: Any) => !/closing/i.test(JSON.stringify(l))); }, true);
    assert.deepEqual([totals(m, P)[0]![1], totals(m, P)[0]![4]], [22.86, 87.5]); /* (3x20 + 4x25) / 7 = 160 / 7, on 7 of 8 */
  });

  test('V-277 F1: both sides averaged for different reasons: the BMXIRR\'s own reason is printed too', () => {
    const m = run((p) => { none('e', 'b')(p); p.a.bench = []; }, true);
    totals(m, P);
    assert.match(wNotes(m, P), /Equity: its holdings with transactions hold 87% of its value, under 90%;/);
    assert.match(wNotes(m, P), /Equity \(BMXIRR\): its holdings with benchmark flows hold 50% of its value, under 90%/);
  });

  test('V-280 M1: an XIRR on part of the value beside an averaged BMXIRR: its share is said of the XIRR alone', async () => {
    const m = run((p) => { none('e')(p); p.a.bench = []; }, true);
    const g = totals(m, P)[5]!;
    assert.deepEqual([g[0], g[3], g[4]], ['Grand Total', 'b', 95]); /* 9.5 of 10 with transactions; 6.5 of 10 with a benchmark series */
    const said = 'of the holdings with transactions only: Grand Total XIRR on 95% of its value.';
    assert.ok(of(m, P).notes.includes(`* XIRR and BMXIRR ${said}`), JSON.stringify(of(m, P).notes));
    assert.ok(liveOf(m, P).covNote.includes(`* XIRR and BMXIRR ${said}`), liveOf(m, P).covNote);
    const foot = (await deckOf((p: never) => renderC21(p, buildHoldingsVM(m.review, { returns: m.returns, deck: true }), { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }))).inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(foot.includes(`* XIRR and benchmark XIRR ${said}`) || foot.includes('* Some figures count only part of their row; beside a name, 90% or more of the value.'), foot);
  });

  test('V-281 M3: a figure calculated on part of a row\'s value never stands on the slide without its mark and a sentence for it', async () => {
    /* one client: Equity 6 + 3.2 of 10 with transactions, the 3.2 with no benchmark series; the note has three rows and no room */
    const m = run((p) => {
      for (const k of ['c', 'd', 'e', 'f', 'g']) delete p[k];
      p.a = hold(P, FUND.flexi, 6, 20, 10, 12, 10);
      p.b = { ...hold(P, FUND.mid, 3.2, 25, 15, 20, 9), bench: [] };
      p.e = { ...hold(P, FUND.value, 0.8, 5, 5, 7, 5), fund: [], bench: [] };
    }, true);
    assert.deepEqual(totals(m, P).map((r) => [r[0], r[3], r[4]]), [['Equity', 'b', 92], ['Mutual Funds', 'b', 92], ['Grand Total', 'b', 92]]);
    const s = (await deckOf((p: never) => renderC21(p, buildHoldingsVM(m.review, { returns: m.returns, deck: true }), { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }))).inv.slides[0]!;
    const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(foot.includes('* Some figures count only part of their row; beside a name, 90% or more of the value.'), foot);
    const names = s.tables[0]!.rows.map((r) => r.cells[0]!.text);
    for (const n of ['Equity', 'Mutual Funds', 'Grand Total']) assert.ok(names.some((x) => x.startsWith(`${n}*`)), JSON.stringify(names));
  });

  test('V-282 M4: nor beside a fund computed from the file\'s rows (absolute, or an XIRR), whose note takes its own room', async () => {
    /* the same Equity rows; the two holdings outside the report are on several rows of the file, each with its own XIRR, so the page computes theirs;
       the others state their true XIRR, as the page reads the file's valuation date off them */
    const long = (name: string, mv: number, rate: number, bench: number): Any => T.held(P, name, 'alpha', mv * CR / (1 + rate / 100) ** 3, rate, bench);
    const lots = (kind: 'a' | 'c', shift: number, name: string): Any => {
      const h = long(name, 0.4, 8, 5), r = h.base[0];
      const days = kind === 'a' ? [200, 150, 90] : [700, 400], xs = [8, 14, 5];
      return { ...h, fund: [], bench: [], base: days.map((d, i) => ({ ...r, days: d, mv: 0.4 * CR / days.length, x: xs[i], b: xs[i]! - 3, inv: 0.4 * CR / days.length / (kind === 'a' ? 1 + xs[i]! / 100 : (1 + xs[i]! / 100) ** ((d - shift) / 365)) })) };
    };
    for (const [kind, shift] of [['a', 0], ['c', 0], ['c', 3]] as const) {
      const m = run((p) => {
        for (const k of ['c', 'd', 'e', 'f', 'g']) delete p[k];
        p.a = long(FUND.flexi, 6, 20, 10);
        p.b = { ...long(FUND.mid, 3.2, 25, 15), bench: [] };
        p.d = long(FUND.debt, 2, 7, 6);
        p.e = lots(kind, shift, FUND.value);
        p.f = lots(kind, shift, 'Zinnia Flexi Cap Fund - Regular Plan - Growth');
      }, true, Date.UTC(2026, 10, 30) / 86400000);
      const s = (await deckOf((p: never) => renderC21(p, buildHoldingsVM(m.review, { returns: m.returns, deck: true }), { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }))).inv.slides[0]!;
      const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
      const rows = s.tables[0]!.rows.map((r) => r.cells.map((c) => c.text));
      const at = `${kind} ${shift}: ${foot}`;
      assert.ok(rows.some((r) => r[0]!.endsWith('Growth*')) && foot.includes(kind === 'a' ? "* Absolute returns (held under one year), from the portfolio file's rows" : "from the portfolio file's rows"), at);
      for (const n of ['Equity', 'Mutual Funds', 'Grand Total']) assert.ok(rows.some((r) => r[0]!.startsWith(`${n}*`) && r.some((x) => x.endsWith('%*'))), at);
      assert.ok(foot.includes('* Some figures count only part of their row; beside a name, 90% or more of the value.'), at);
      assert.ok(rows.some((r) => r.includes('NA')) && foot.includes('NA: not available.'), at);
    }
  });

  test('V-280 M2: the workbook names no basis for a total row with no figure', () => {
    const m = run((p) => { p.f.base[0].mv = 0; p.g.base[0].mv = 0; }, false);
    const t = sheetTable(sheetByName(readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(m.review, buildOverviewVM(m.review)), clientHoldings: buildHoldingsVM(m.review) })), Q)) as Any[][];
    const sheet = t.filter((r) => ['Asset class', 'Product', 'Grand Total'].includes(r[0]) && r[1] !== 'Category');
    assert.deepEqual(sheet.map((r) => ['XIRR (%)', 'BMXIRR (%)', 'XIRR Basis'].map((k) => r[t[0]!.indexOf(k)] ?? null)), [[null, null, null], [null, null, null], [null, null, null]]);
  });

  test('the slide and the workbook: the same figures, each marked', async () => {
    const vm = buildHoldingsVM(base.review, { deck: true });
    const { inv } = await deckOf((p: never) => renderC21(p, vm, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }));
    const say = (v: number | null, w: boolean, c: number | null): string => `${v!.toFixed(2)}%${w || c !== null ? '*' : ''}`;
    const rows = inv.slides[0]!.tables[0]!.rows.map((r) => r.cells.map((c) => c.text)).filter((c) => /^(Equity|Debt|Mutual Funds|PMS|Grand Total)$/.test(c[0]!));
    assert.deepEqual(rows.map((c) => [c[0], c[7], c[8]]), WANT_P.map((r) => [r[0], say(r[1], r[3] !== '', r[4]), say(r[2], r[3] !== '', r[5])]));
    const foot = inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
assert.ok(foot.includes("is their average weighted by market value. The file's XIRR also counts units sold earlier, so it can differ in sign from the unrealised gain. * Total rows: XIRR and benchmark XIRR are averages of the portfolio file's figures, weighted by market value. * An average counts only what has a figure."), foot);
    /* with a report the long note on the averages has no room: a shorter one stands, and the note on a part wherever a figure is one */
    const part = run(none('b', 'e'), true);
    const irr = (await deckOf((p: never) => renderC21(p, buildHoldingsVM(part.review, { returns: part.returns, deck: true }), { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }))).inv.slides[0]!;
    assert.ok(irr.tables[0]!.rows.some((r) => r.cells.some((c) => c.text.endsWith('%*'))));
    const irrFoot = irr.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(/average,? weighted by market value/.test(irrFoot) && /\* (?:An average counts only what has a figure|Some figures count only part of their row)/.test(irrFoot), irrFoot);
    const t = sheetTable(sheetByName(readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(base.review, buildOverviewVM(base.review)), clientHoldings: buildHoldingsVM(base.review) })), P)) as Any[][];
    const at = (k: string): number => t[0]!.indexOf(k);
    const sheet = t.filter((r) => ['Asset class', 'Product', 'Grand Total'].includes(r[0]) && r[1] !== 'Category');
    assert.deepEqual(sheet.map((r) => [r[1], r2(r[at('XIRR (%)')]), r2(r[at('BMXIRR (%)')])]), WANT_P.map((r) => r.slice(0, 3)));
    assert.deepEqual(sheet.map((r) => r[at('Note')]), WANT_P.map((r) => (r[3] === '' ? null : `Average weighted by market value${r[4] !== null || r[5] !== null ? ', on part of its value' : ''}`)));
    assert.ok(t.some((r) => r[0] === 'Note' && r[1] === W_BASE.slice(2)));
  });
});
