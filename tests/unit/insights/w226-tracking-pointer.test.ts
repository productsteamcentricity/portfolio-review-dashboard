// covers: CR-0020 D257 D259 CIO-D6 insights stage 2 tracking table pointer
// W-226 (V-201's follow-up of its recheck): when several index-fund readings land on the quality page and its four
// sentences leave one out or shorten one, the screen, the slide and the sheet point to the tracking table, and that table
// carries each fund's standing against the other funds of its index (beyond them on both periods, on one period, with
// them, too few of them) with the fund's own gaps beyond its fee and the peers' medians. Known answers on W-222's book of
// the four kinds (every fund 50 and 70 basis points beyond its fee): UTI beyond its peers by 40 and 60; SBI with them;
// ICICI beyond them over three years only (80 against -10); HDFC with two peers only. Each test fails before the change.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withStage2Facts } from '../../helpers/insight-stage2.ts';
import { runStage2Insights, runAllInsights } from '../../../app/src/insights/run-all.ts';
import { stage2Pages, TRACKING_TABLE_TITLE } from '../../../app/src/insights/pages-stage2.ts';
import { trackingTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { cioStage2PageVM, s2DeckPage, s2Texts, s2IdLint, type CioStage2 } from '../../../app/src/views/cio-stage2-vm.ts';
import { cioStage2Sheet } from '../../../app/src/exports/xlsx/sheets/cio-stage2.ts';
import { NO_CIO } from '../../../app/src/views/cio-pages-vm.ts';
import { renderC46 } from '../../../app/src/exports/pptx/components/C-46-cio-reading.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { lintText } from '../../../app/src/exports/pptx/text-lint.ts';
import { deckOf, MARKER } from '../../exports/pptx/sheet-deck.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';

const IX: Array<[string, number | null, number | null]> = [['NIFTY 50 - TRI', 10.0, 12.0], ['Nifty Smallcap 250 - TRI', 10.0, 12.0], ['Nifty Midcap 150 - TRI', 10.0, 12.0], ['Nifty Bank - TRI', 10.0, 12.0]];
const fund = (key: string, cr: number, r1y: number, r3y: number): FundSpec => ({ key, cr, cat: 'Index Funds', passive: true, ter: [50, 20], perf: { bench: null, r1y, r3y } });
type Peer = [string, 'regular' | 'direct', number | null, number | null, number | null];
const bookOf = (funds: FundSpec[], peers: Peer[]): PortfolioFacts => withStage2Facts(book([...funds, { key: 'Active', cr: 100 - funds.reduce((t, f) => t + f.cr, 0), cat: 'Flexi Cap' }]), { indexReturns: { indexes: IX, peers } });
const three = (index: string, r1y: number, r3y: number, ter: number): Peer[] => ['A', 'B', 'C'].map((p) => [`${p} ${index} Index Fund-Reg(G)`, 'regular', r1y, r3y, ter]);
const FOUR = (): PortfolioFacts => bookOf(
  [fund('UTI Nifty 50 Index', 5, 9.0, 10.8), fund('SBI Nifty Smallcap 250 Index', 5, 9.0, 10.8), fund('ICICI Nifty Midcap 150 Index', 4, 9.0, 10.8), fund('HDFC Nifty Bank Index', 3, 9.0, 10.8)],
  [...three('Nifty 50', 9.7, 11.7, 20), ...three('Nifty Smallcap 250', 9.1, 10.9, 40), ...three('Nifty Midcap 150', 9.1, 11.7, 40), ...three('Nifty Bank', 9.7, 11.7, 20).slice(0, 2)]);
const ROOM = (): PortfolioFacts => bookOf([fund('SBI Nifty Smallcap 250 Index', 5, 9.0, 10.8)], three('Nifty Smallcap 250', 9.1, 10.9, 40));

/** The four pages of a synthetic book as the view-model takes them (the store's bundle, without a store). */
function bundleOf(f: PortfolioFacts): CioStage2 {
  const run = runAllInsights(f);
  const s2 = runStage2Insights(f);
  const pages = stage2Pages({ run, stage2: s2, facts: f });
  const byId = new Map<string, InsightFinding>();
  const add = (x: InsightFinding): void => { byId.set(x.id, x); for (const c of x.children ?? []) add(c); };
  for (const r of [...run.results, ...s2]) if (r.kind === 'fired') for (const x of r.findings) add(x);
  return { pages, facts: f, byId, pool: [...byId.values()], scopeKey: 'family', asOf: f.asOf } as unknown as CioStage2;
}
const POINTER = `One more index-fund reading is not printed here and three index-fund readings above are shortened to fit: the table below, ${TRACKING_TABLE_TITLE}, gives each fund's own figures and its standing against the other funds of its index.`;
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;

describe('the tracking table carries each fund\'s standing against the other funds of its index', () => {
  test('the four kinds: the status in words with the counts read, the fund\'s own gaps beyond its fee and the peers\' medians', () => {
    const t = trackingTable(FOUR())!;
    assert.equal(t.title, TRACKING_TABLE_TITLE);
    const col = (k: string) => t.columns.find((c) => c.key === k)!;
    assert.equal(col('peers').header, 'Against the other funds of its index');
    assert.match(col('peers').base, /more than 25 basis points beyond their median gap; at least 3 of them on each period/);
    const row = (nm: string) => t.rows.find((r) => JSON.stringify(r.cells.fund) === JSON.stringify({ t: nm }))!.cells;
    const n = (c: unknown): number => (c as { n: number }).n;
    assert.deepEqual(row('UTI Nifty 50 Index').peers, { t: 'beyond them on both periods (3 read over one year, 3 over three)' });
    assert.deepEqual(row('SBI Nifty Smallcap 250 Index').peers, { t: 'with them on both periods (3 read over one year, 3 over three)' });
    assert.deepEqual(row('ICICI Nifty Midcap 150 Index').peers, { t: 'beyond them over three years only (3 read over one year, 3 over three)' });
    assert.deepEqual(row('HDFC Nifty Bank Index').peers, { t: 'too few of them to say (2 read over one year, 2 over three)' });
    // own gaps beyond the fee: 50 and 70 for every fund; the peers' medians: UTI 10 and 10, SBI 50 and 70, ICICI 50 and -10
    for (const nm of ['UTI Nifty 50 Index', 'SBI Nifty Smallcap 250 Index', 'ICICI Nifty Midcap 150 Index', 'HDFC Nifty Bank Index']) assert.deepEqual([n(row(nm).own1y), n(row(nm).own3y)], [50, 70], nm);
    assert.deepEqual([n(row('UTI Nifty 50 Index').peer1y), n(row('UTI Nifty 50 Index').peer3y)], [10, 10]);
    assert.deepEqual([n(row('SBI Nifty Smallcap 250 Index').peer1y), n(row('SBI Nifty Smallcap 250 Index').peer3y)], [50, 70]);
    assert.deepEqual([n(row('ICICI Nifty Midcap 150 Index').peer1y), n(row('ICICI Nifty Midcap 150 Index').peer3y)], [50, -10]);
  });
  test('on screen the status is among the seven columns; every column is in the full table the sheet writes', () => {
    const vm = cioStage2PageVM(bundleOf(FOUR()), 'quality');
    const t = vm.tables.find((x) => x.id === 'quality.tracking')!;
    assert.ok(t.keys.indexOf('peers') >= 0 && t.keys.indexOf('peers') < t.visible, t.keys.join(','));
    const sheet = cioStage2Sheet(bundleOf(FOUR()), NO_CIO, 'quality', 'Family');
    const header = sheet.rows.find((r, i) => i > 0 && JSON.stringify(r).includes('Against the other funds of its index'));
    assert.ok(header, 'the sheet writes the column');
    for (const h of ['Gap beyond its own fee, one year, positive when behind (basis points)', 'Other funds of its index, median gap beyond their fees, three years, positive when behind (basis points a year)', 'Returns as of (date)']) assert.ok(JSON.stringify(header).includes(h), h);
  });
});

describe('the pointer to the tracking table', () => {
  test('a reading left out and one shortened: the page, the screen, the slide and the sheet point to the table', async () => {
    const b = bundleOf(FOUR());
    const q = b.pages.find((p) => p.id === 'quality')!;
    assert.equal(q.pointer, POINTER);
    for (const p of b.pages.filter((x) => x.id !== 'quality')) assert.equal(p.pointer, undefined, p.id);
    const vm = cioStage2PageVM(b, 'quality');
    assert.equal(vm.pointer, POINTER);
    assert.ok(s2Texts(vm).includes(POINTER));
    assert.deepEqual(s2IdLint(vm), []);
    assert.ok(clean(POINTER), 'the deck text lint passes');
    // the slide: under the sentences, in the text box
    const page = s2DeckPage(vm, clean)!;
    assert.equal(page.pointer, POINTER);
    const { inv } = await deckOf((p) => renderC46(p, 'C-46', page, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' }));
    const text = inv.slides[0]!.shapes.find((o) => o.name === 'C-46 text')!.text;
    assert.ok(text.endsWith(POINTER) || text.includes(POINTER), text);
    // the sheet: a Note row after the items
    const rows = cioStage2Sheet(b, NO_CIO, 'quality', 'Family').rows.map((r) => JSON.stringify(r));
    const at = rows.findIndex((r) => r.includes(POINTER));
    assert.ok(at > 0 && rows[at]!.includes('Note'));
    assert.ok(rows.slice(0, at).some((r) => r.includes('"Item"')) && !rows.slice(at).some((r) => r.includes('"Item"')));
  });
  test('every index-fund reading printed whole: no pointer anywhere', async () => {
    const b = bundleOf(ROOM());
    assert.ok(b.pages.every((p) => p.pointer === undefined));
    const vm = cioStage2PageVM(b, 'quality');
    assert.equal(vm.pointer, null);
    assert.ok(!cioStage2Sheet(b, NO_CIO, 'quality', 'Family').rows.some((r) => JSON.stringify(r).includes(TRACKING_TABLE_TITLE) && JSON.stringify(r).includes('Note')));
  });
});
