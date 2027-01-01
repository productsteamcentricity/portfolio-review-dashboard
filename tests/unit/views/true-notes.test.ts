// covers: E-25 E-57 E-80 CR-0020 CR-0087
// CR-0087: notes and sentences that say what is so, on invented books (tests/fixtures/irr-join-book.cjs, valued to 30 Nov 2026):
//   - the transactions of a client that no row carries (a fund wholly sold; a distributor sold out of a fund still held) are said once under the
//     holdings table, in the current page's words with its amounts: on the screen, the client's slide and the client's sheet; no slide more for it;
//   - rows of one fund whose transactions cannot be told apart are marked, and one note names the fund;
//   - such rows say nothing of "every purchase";
//   - a reason of a CIO table is a note only where a cell of the table carries its mark.
// The amounts by hand: a sale is worth invested x (1 + r) ^ years.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { h } from 'preact';
import type { EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { applyHoldingReturns } from '../../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { sharedFlowHoldings } from '../../../app/src/engine/returns/sleeve-xirr.ts';
import { clientSheetNames } from '../../../app/src/exports/xlsx/sheet-names.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { buildOverviewVM } from '../../../app/src/views/overview.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { renderC21 } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { tableVM } from '../../../app/src/views/cio-stage2-vm.ts';
import { buildHoldingsVM, rowNoteWords } from '../../../app/src/views/holdings.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the fixture is JavaScript
const T = createRequire(import.meta.url)('../../fixtures/irr-join-book.cjs') as Any;
const { P, Q, FUND } = T as { P: string; Q: string; FUND: Record<string, string> };

function load(book: Any, o?: Any) {
  const f = T.files(loadSheetJS(), book, o), w = nodeWiring(), l = w.loadIrrFile!(f.irr, 'irr.xlsx');
  if (!('irr' in l)) throw new Error(l.kind);
  const loaded = reviewOf(w, { id: 'true-notes', bytes: f.base }, { asOn: ymdToDay(2026, 11, 30)! } as never).review;
  const review = applyHoldingReturns(loaded, l.irr), returns = returnsForReview(loaded, l.irr);
  const client = (name: string, deck = false) => buildHoldingsVM(review, { returns, deck }).clients.find((c) => c.title === name)!;
  const slides = async (name: string): Promise<{ pages: number; cells: string[]; texts: string[] }> => {
    const vm = buildHoldingsVM(review, { returns, deck: true });
    let pages = 0;
    const d = await deckOf((p) => { pages = renderC21(p, { ...vm, clients: vm.clients.filter((c) => c.title === name) }, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Nov 2026' }).pages; }) as Any;
    return { pages, cells: d.inv.slides.flatMap((s: Any) => s.tables.flatMap((t: Any) => t.rows.map((r: Any) => String(r.cells[0]?.text)))), texts: d.inv.slides.flatMap((s: Any) => s.shapes.map((x: Any) => String(x.text ?? ''))) };
  };
  const sheet = (name: string): string[] => {
    const wb = readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(review, buildOverviewVM(review)), clientHoldings: buildHoldingsVM(review, { returns }) }));
    return sheetTable(sheetByName(wb, clientSheetNames([name])[0]!)).filter((r) => r[0] === 'Note').map((r) => String(r[1]));
  };
  return { review, returns, client, slides, sheet };
}
const outsideOf = (notes: readonly string[]): string[] => notes.filter((n) => n.startsWith('Transaction-based'));

describe('CR-0087: the transactions that no row carries', () => {
  /* P sold the IDCW option (50 L, -10% for two years: 40.5 L), the regular liquid fund (30 L, 5% for one: 31.5 L) and, through Gamma, the midcap fund
     it still holds through two others (20 L, 10% for two: 24.2 L); Q sold the growth option (20 L, 20% for two: 28.8 L) */
  const x = load(T.book());
  test('the amounts by hand, once under the table, by client', () => {
    assert.deepEqual(outsideOf(x.client(P).notes), ['Transaction-based XIRR/BMXIRR: 2 instruments not held or not matched to a holding are in no row (₹0.80 Cr invested, ₹0.72 Cr redeemed or closing value); the transactions of 1 distributor of a held fund that no row carries are in no row (₹0.20 Cr invested, ₹0.24 Cr redeemed or closing value).']);
    assert.deepEqual(outsideOf(x.client(Q).notes), ['Transaction-based XIRR/BMXIRR: 1 instrument not held or not matched to a holding is in no row (₹0.20 Cr invested, ₹0.29 Cr redeemed or closing value).']);
    assert.deepEqual(outsideOf(x.client(P).byCategory.notes), [], 'once');
  });
  test('the client\'s sheet says it in the same words', () => {
    for (const name of [P, Q]) assert.deepEqual(outsideOf(x.sheet(name)), outsideOf(x.client(name).notes));
  });
  test('the slide says it, with the amounts, and takes no page more', async () => {
    // P's footnote has most of its room taken by the notes of its marks: the two amounts together
    for (const [name, amounts] of [[P, ['Transactions in no row: ₹1.00 Cr invested, ₹0.96 Cr redeemed or closing value.']], [Q, ['₹0.20 Cr invested, ₹0.29 Cr']]] as const) {
      const s = await x.slides(name), foot = s.texts.filter((t) => /in no row/i.test(t));
      assert.equal(s.pages, 1);
      assert.equal(foot.length, 1, s.texts.join(' / '));
      for (const a of amounts) assert.ok(foot[0]!.includes(a), foot[0]);
    }
  });
  test('a book whose every transaction is a row\'s says nothing of it', () => {
    const y = load(T.join([T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9)]));
    assert.equal(y.returns.holdingFlows!.outside, undefined);
    assert.deepEqual(outsideOf(y.client(P).notes), []);
  });
});

describe('CR-0087: rows that share the fund\'s figure', () => {
  const two = T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11)]);
  const shared = load(two, { drop: 'DISTRIBUTOR' }), apart = load(two);
  const NOTE = `* XIRR and BMXIRR of the whole fund on each of its rows, as their transactions cannot be told apart: ${FUND.mid}.`;
  test('marked, with one note that names the fund; the other fund is not marked', () => {
    const c = shared.client(P), marks = c.rows.filter((r) => r.markers.length > 0);
    assert.deepEqual(marks.map((r) => [r.level, r.name, r.markers]), [['item', FUND.mid, ['shared']], ['item', FUND.mid, ['shared']]]);
    assert.deepEqual(c.notes.filter((n) => n.includes('told apart')), [NOTE]);
    assert.equal(rowNoteWords(c.sheet.rows.find((r) => r.label === FUND.mid)!, ['shared']), 'XIRR of transactions shared with its other rows');
  });
  test('the slide: the mark on both rows and its note', async () => {
    const s = await shared.slides(P), foot = s.texts.filter((t) => t.includes('told apart'));
    assert.equal(foot.length, 1);
    assert.ok(foot[0]!.includes(NOTE.replace('BMXIRR', 'benchmark XIRR')), foot[0]);
    assert.deepEqual(s.cells.filter((t) => t.includes(FUND.mid!) || t.includes(FUND.flexi!)), [`${FUND.mid}*`, `${FUND.mid}*`, FUND.flexi]);
  });
  test('rows that can be told apart have neither', () => {
    assert.equal(sharedFlowHoldings(apart.review.holdings.map((h) => h.id as string), apart.returns.holdingFlows).size, 0);
    assert.ok(apart.client(P).rows.every((r) => r.markers.length === 0));
    assert.ok(!apart.client(P).notes.some((n) => n.includes('told apart')));
  });
});

describe('CR-0087: the notes of a CIO table', () => {
  test('a reason whose cells are all in a column left out of the table is no note', () => {
    const col = (key: string, header: string) => ({ key, header, unit: 'text', base: '' });
    const t = {
      id: 'cost.lines', title: 'Fees', columns: [col('line', 'Holding'), col('ratio', 'Ratio'), col('plan', 'Plan held')],
      rows: [{ cells: { line: { t: 'Sample Fund' }, ratio: { gap: 'no ratio on file', code: 'a' }, plan: { gap: 'not a mutual fund', code: 'b' } } }],
      reasons: [{ code: 'a', text: 'no ratio on file' }, { code: 'b', text: 'not a mutual fund' }],
    } as unknown as EvidenceTable;
    assert.deepEqual(tableVM(t).notes.map((n) => [n.who, n.text]), [['Sample Fund', 'Not a mutual fund']]);
    assert.equal(tableVM({ ...t, id: 'other' } as EvidenceTable).notes.length, 2, 'the column is shown: both');
  });
  test('a reason marked in "More columns" only is printed there, the other under the table', async () => {
    const keys = ['line', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
    const cells = { ...Object.fromEntries(keys.map((k) => [k, { t: 'x' }])), line: { t: 'Sample Fund' }, c1: { gap: 'near', code: 'a' }, c8: { gap: 'far', code: 'b' } };
    const vm = tableVM({ id: 'other', title: 'Fees', columns: keys.map((k) => ({ key: k, header: k, unit: 'text', base: '' })), rows: [{ cells }], reasons: [{ code: 'a', text: 'near' }, { code: 'b', text: 'far' }] } as unknown as EvidenceTable);
    const S2Table = (await loadTsx(path.resolve(import.meta.dirname, '../../../app/src/ui/components/cio-reading.tsx')))['S2Table'] as never;
    const { text: all } = render(h(S2Table, { t: vm, page: 'quality' })), fold = all.indexOf('More columns (');
    assert.ok(fold > 0, all);
    assert.ok(all.indexOf('Far') > fold && all.indexOf('Near') > all.indexOf('Far'), all);
    assert.deepEqual([all.split('Far').length, all.split('Near').length], [2, 2], 'each once');
  });
});
