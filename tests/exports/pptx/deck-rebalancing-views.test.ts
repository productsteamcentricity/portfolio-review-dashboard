// covers: CR-0043 KI-582
// CR-0043: the rebalancing views and the layout follow-ups of the deck: the exit tint of the performance sheet, the footnote on hybrid
// funds of C-12, a colour of its own for every rating, the labels of the Market Update charts, a ring of very many small parts, the
// matrix of a few funds, the difference words the deck checks look for. Invented values only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IPS_PROFILES, IPS_ROWS, type IpsActual, type IpsKey } from '../../../app/src/engine/ips.ts';
import { buildIpsVM, HYBRID_SPLIT_NOTE } from '../../../app/src/views/ips-vm.ts';
import { C12_RANGE_NOTE, renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { C22_EXIT_NOTE, c22Groups, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { lineLabels, stackLabels } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { costNote } from '../../../app/src/exports/pptx/components/C-25-cost-analysis.ts';
import { movePointLabels } from '../../../app/src/exports/pptx/postprocess.ts';
import { addNativeChart } from '../../../app/src/exports/pptx/native-objects.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckShares } from '../../../app/src/views/cio-stage2-vm.ts';
import type { PerformanceBucketVM, PerformanceVM } from '../../../app/src/views/performance.ts';
import type { CellDisplay } from '../../../app/src/views/format.ts';
import { C27_EXIT_NOTE, c27Lead, c27Rows, c29Lead, c29Rows, renderC27, soldWhole, type ProposalVM } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { c26Text } from '../../../app/src/exports/pptx/components/C-26-current-vs-sample.ts';
import { deckChange } from '../../../app/src/exports/pptx/deck-format.ts';
import { deckText } from '../../../app/src/exports/pptx/client-table.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { performanceWithPack, type PerformanceWithPack } from '../../../app/src/data/performance-sources.ts';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { FundRow } from '../../../app/src/engine/returns/performance.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { DIFFERENCE } from '../../helpers/deck-checks.ts';
import { deckOf } from './sheet-deck.ts';
import { planned } from '../../helpers/rebalancing-plan.ts';
import { proposedDeckVM, proposedSlideVM } from '../../../app/src/views/rebalancing-after-screen.ts';
import { proposedFundsHeads, proposedFundsRows } from '../../../app/src/exports/xlsx/sheets/proposed-funds.ts';

const opts = { logo: null, measure: cambria, previewMarker: null };

test('C-22: the row of a fund the plan sells whole is tinted and the footnote says so, on its own slide only; without a plan nothing changes', async () => {
  const d = (text: string): CellDisplay => ({ text, negative: false }) as unknown as CellDisplay;
  const fund = (name: string) => ({ kind: 'fund' as const, name, marker: null, cells: { '1Y': d('5.00%') }, lead: [], tail: [], holdingIds: [`${name} of A`, `${name} of B`] });
  const vm = { buckets: [{ key: 'Equity MF', title: 'Regular plans', cols: ['1Y'], leadHeads: [], tailHeads: [], notes: [],
    rows: [{ kind: 'group', name: 'Large Cap' }, ...Array.from({ length: 40 }, (_x, i) => fund(`Fund ${i}`)), { kind: 'bench', name: 'Fund 1', cells: { '1Y': d('4.00%') } }] }], notes: [] } as unknown as PerformanceVM;
  const plain = await deckOf((pptx) => renderC22(pptx, vm, opts));
  const sold = await deckOf((pptx) => renderC22(pptx, vm, { ...opts, exited: new Set(['Fund 1 of A', 'Fund 1 of B', 'Fund 2 of A', 'Fund 3'] as HoldingId[]) }));
  const tinted = (x: typeof plain): string[] => x.inv.slides.flatMap((s) => s.tables.flatMap((t) => t.rows.filter((r) => r.cells.every((c) => c.fill === 'FBE5D6')).map((r) => r.cells[0]!.text)));
  const said = (x: typeof plain): boolean[] => x.inv.slides.map((s) => s.shapes.some((o) => o.name === 'chrome footnote' && o.text.includes(C22_EXIT_NOTE)));
  assert.deepEqual(tinted(plain), []);
  assert.ok(said(plain).every((x) => !x));
  assert.deepEqual(tinted(sold), ['Fund 1'], 'the fund, not the benchmark of the same name, nor a fund of which one holding stays, nor a printed name');
  assert.ok(sold.inv.slides.length > 1);
  assert.deepEqual(said(sold), said(sold).map((_x, i) => i === 0));
  assert.deepEqual(sold.result.figures, plain.result.figures);
});

test('C-12: a book with a hybrid fund split into its parts says so, in a footnote of two lines; another book does not', async () => {
  const actuals = Object.fromEntries(IPS_ROWS.map((r): [IpsKey, IpsActual] => [r[4], { v: r[5] === 'yrs' ? 1.25 : 0.0125, why: null }])) as Record<IpsKey, IpsActual>;
  const vm = buildIpsVM(actuals, IPS_PROFILES.indexOf('Balanced'), 'regular');
  const none = await deckOf((pptx) => renderC12(pptx, vm, opts));
  const some = await deckOf((pptx) => renderC12(pptx, { ...vm, hybridSplit: true }, opts));
  assert.ok(none.result.footnotes.every((t) => !t.includes(HYBRID_SPLIT_NOTE)));
  for (const t of some.result.footnotes) {
    assert.ok(t.includes(HYBRID_SPLIT_NOTE) && t.includes(C12_RANGE_NOTE), t);
    assert.ok(cambria.lines(t, 9, false, 700) <= 3, t);
  }
});

test('C-04: a line\'s figures stand above a peak, under a dip, and to the outer side of a slope; a short segment\'s stands past its bar', () => {
  assert.deepEqual(lineLabels([1, 3, 5, 2, 1, 4], 0.02), [
    { position: 'b' }, { position: 't', offset: { x: -0.02, y: 0 } }, { position: 't' }, { position: 't', offset: { x: 0.02, y: 0 } }, { position: 'b' }, { position: 't' }]);
  const s = stackLabels([[-50, -2, 0, 40], [60, 70, 1, 1]], 400);
  assert.deepEqual([s[0]![0], s[0]![2], s[0]![3], s[1]![0], s[1]![1]], [null, null, null, null, null], 'tall segments and empty ones stay');
  assert.ok(s[0]![1]!.offset!.y > 0 && s[1]![2]!.offset!.y < 0, 'an outflow below its bar, an inflow above it');
  assert.equal(stackLabels([[2], [70]], 400)[0]![0], null, 'another segment stands on it: it keeps its place');
});

test('the label of a moved point keeps the series\' format, in the order of the schema; labels that do not match are refused', () => {
  const xml = '<c:lineChart><c:ser><c:dLbls><c:numFmt formatCode="0.0" sourceLinked="0"/><c:txPr/><c:dLblPos val="t"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showLeaderLines val="0"/></c:dLbls>'
    + '<c:val><c:numRef><c:numCache><c:ptCount val="2"/></c:numCache></c:numRef></c:val></c:ser></c:lineChart>';
  const out = movePointLabels(xml, { kind: 'points', objectName: 'X', series: [[null, { position: 'b', offset: { x: 0.1, y: 0 } }]] });
  assert.match(out, /<c:dLbls><c:dLbl><c:idx val="1"\/><c:layout><c:manualLayout><c:x val="0.1"\/><c:y val="0"\/><\/c:manualLayout><\/c:layout><c:numFmt formatCode="0.0" sourceLinked="0"\/><c:txPr\/><c:dLblPos val="b"\/><c:showLegendKey val="0"\/><c:showVal val="1"\/><\/c:dLbl><c:numFmt/);
  assert.throws(() => movePointLabels(xml, { kind: 'points', objectName: 'X', series: [[null]] }), /do not match/);
});

test('a ring of thirty small parts: every label inside the chart, none on another', async () => {
  const box = { x: 13, y: 100, w: 458, h: 330 };
  const values = [40, ...Array.from({ length: 30 }, () => 2)];
  const { inv } = await deckOf((pptx) => ({ charts: [addNativeChart(pptx.addSlide(), { kind: 'doughnut', objectName: 'T-01 chart', altText: 't', box, labelSize: 10,
    categories: values.map((_v, i) => `Part ${i}`), series: [{ name: 'S', values }] })] }) as never);
  const xml = inv.slides[0]!.charts[0]!.xml;
  const start = Number(/<c:firstSliceAng val="(\d+)"/.exec(xml)![1]);
  // the small parts stand half on each side of the foot of the ring
  const mid = (start + 40 * 3.6 + 30 * 2 * 3.6 / 2) % 360;
  assert.ok(Math.abs(mid - 180) <= 1, `${mid}`);
});

test('KI-582: the shares of C-48 and C-49 print two decimals from the unrounded value; another page is as it was', () => {
  const page = (id: string) => ({
    id, charts: [{ id: 'debt.ratings', bars: [{ label: 'AAA', value: 12.465, text: '12.5%' }] }],
    tables: [
      { id: 'debt.issuers', keys: ['name', 'share', 'limit'], rows: [{ cells: [{ text: 'An issuer' }, { text: '7.6%' }, { text: '15.0004%' }] }] },
      { id: 'debt.maturities', keys: ['year', 'share'], rows: [{ cells: [{ text: '2031' }, { text: '33.3%' }] }] },
    ],
    fullTables: [
      { id: 'debt.issuers', rows: [{ cells: { name: { t: 'An issuer' }, share: { n: 7.5678 }, limit: { n: 15.0004 } } }] },
      { id: 'debt.maturities', rows: [{ cells: { year: { t: '2031' }, share: { n: 1 / 3 } } }] },
    ],
  });
  const texts = (id: string): unknown => { const r = deckShares(page(id) as never); return [r.tables.map((t) => t.rows.map((x) => x.cells.map((c) => c.text))), (r.charts[0] as unknown as { bars: Array<{ text: string }> }).bars[0]!.text]; };
  assert.deepEqual(texts('debt'), [[[['An issuer', '7.57%', '15.0004%']], [['2031', '33.33%']]], '12.47%']);
  assert.deepEqual(texts('cost'), [[[['An issuer', '7.6%', '15.0004%']], [['2031', '33.3%']]], '12.5%']);
});

test('C-25: the sentence on an assumed fee does not contradict a PMS that has none', () => {
  assert.equal(costNote('PMS default = 150 bps, AIF default = 250 bps.'), 'A PMS in the reference data is taken at 150 bps, an AIF at 250 bps.');
});

test('the difference check knows every way of writing points, and no type size', () => {
  for (const t of ['0.5pp', '1.2 ppt', '3 pps', '1 p.p.', '1 p.p', '2 %-pts', '4% points', 'percentage points', 'pct points', '2.5-point gap', '2.5\u00a0points', '3 pts']) assert.ok(DIFFERENCE.test(t), t);
  for (const t of ['120 basis points', 'PPFAS', 'a point of view']) assert.ok(!DIFFERENCE.test(t), t);
});

test('C-22: the deck\'s Debt MF has the 2Y return on file of each fund and benchmark; the screen\'s table and the other tables do not change', () => {
  const { review } = reviewOf(nodeWiring(), fixtureById('family-a'));
  const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
  const res = performanceWithPack(holdings, { blocks: {}, dates: {} }, null, FILE_BLOCK_TEXT);
  const MF = JSON.parse(FILE_BLOCK_TEXT('refdata-MF_PERF')!) as Record<string, { r: Record<string, number | null> }>;
  const screen = buildPerformanceVM(res).buckets.find((b) => b.key === 'Debt MF')!;
  const deck = buildPerformanceVM(res, 'regular', { deck: true }).buckets.find((b) => b.key === 'Debt MF')!;
  assert.ok(!screen.cols.includes('2Y'));
  assert.deepEqual(deck.cols, ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', 'SI']);
  const funds = res.regular.find((b) => b.key === 'Debt MF')!.groups.flatMap((g) => g.funds);
  let seen = 0;
  for (const r of deck.rows) {
    if (r.kind !== 'fund') continue;
    const x = MF[funds.find((f) => f.name === r.name)!.key!]!.r['2Y'];
    assert.equal(r.cells['2Y']!.text, x === null || x === undefined ? '\u2014' : `${x.toFixed(2)}%`, r.name);
    if (typeof x === 'number') seen++;
  }
  assert.ok(seen > 0);
  // with the column taken away the deck's rows are the screen's: nothing else moved
  const bare = (b: typeof deck) => b.rows.map((r) => (r.kind === 'group' ? r.name : [r.name, ...screen.cols.map((c) => r.cells[c]!.text)]));
  assert.deepEqual(bare(deck), bare(screen));
  // no fund with a 2Y figure on file: no column of nothing
  const none: PerformanceWithPack = { ...res, deck: { ...res.deck!, debt2Y: { funds: {}, benchmarks: {} } } };
  assert.deepEqual(buildPerformanceVM(none, 'regular', { deck: true }).buckets.find((b) => b.key === 'Debt MF')!.cols, screen.cols);
});

test('C-22: Value and ELSS funds stand under their own headings after the thematic funds, each with its own benchmark; every fund once', () => {
  const pct = (v: number) => present(v, 'pct', { sources: ['synthetic'], method: 'test' });
  const bm = (name: string, v: number) => ({ name, r: { '1Y': pct(v) } });
  const [flexi, lmc] = [bm('Index A', 4), bm('Index B', 5)];
  const fund = (id: string, bench: typeof flexi | undefined): FundRow => ({ name: `Fund ${id}`, key: id, holdingIds: [id], plan: 'regular', inception: null, aum: pct(1), r: { '1Y': pct(3) }, mcap: {}, debt: {}, ...(bench ? { bench } : { indexFund: true }) }) as unknown as FundRow;
  const group = (label: string, funds: FundRow[], benchmarks: Array<typeof flexi>) => ({ label, funds, benchmarks, missingBenchmarks: [], noBenchmarkNamed: false, noBenchmarkReason: null });
  const res = {
    regular: [{ key: 'Equity MF', cols: ['1Y'], mcap: false, debt: false, hasBenchmarks: true, asOn: pct(1), benchAsOn: null, groups: [
      group('Diversified Funds', [fund('v', flexi), fund('m', lmc), fund('e', flexi)], [flexi, lmc]), group('Thematic and Sectoral Funds', [fund('t', flexi)], [flexi]), group('Global Funds', [fund('g', undefined)], [])] }],
    direct: null, noDirectTwin: [], leftOut: [],
    deck: { debt2Y: { funds: {}, benchmarks: {} }, ownHeading: { v: 'Value Funds', e: 'ELSS Funds' } },
  } as unknown as PerformanceWithPack;
  const names = (deck: boolean) => buildPerformanceVM(res, 'regular', deck ? { deck: true } : {}).buckets[0]!.rows.map((r) => r.name);
  assert.deepEqual(names(true), ['Diversified Funds', 'Fund m', 'Index B', 'Thematic and Sectoral Funds', 'Fund t', 'Index A', 'Value Funds', 'Fund v', 'Index A', 'ELSS Funds', 'Fund e', 'Index A', 'Global Funds', 'Fund g']);
  assert.deepEqual(names(false).slice(0, 6), ['Diversified Funds', 'Fund v', 'Fund m', 'Fund e', 'Index A', 'Index B']);
  // CR-0047: an index fund alone under a heading of its own has no benchmark row, and the note says why; beside an active fund it has one
  const NOTE = 'No benchmark is shown for ELSS Funds: index funds are not compared with active funds.';
  const notes = (elss: FundRow[], deck = true): string[] => {
    const one = res.regular[0]!, g = one.groups[0]!;
    const own = { ...res, regular: [{ ...one, groups: [{ ...g, funds: [...g.funds.filter((f) => f.key !== 'e'), ...elss] }, ...one.groups.slice(1)] }], deck: { ...res.deck, ownHeading: { v: 'Value Funds', e: 'ELSS Funds', x: 'ELSS Funds' } } } as unknown as PerformanceWithPack;
    return buildPerformanceVM(own, 'regular', deck ? { deck: true } : {}).buckets[0]!.notes.filter((x) => x.includes('index funds'));
  };
  assert.deepEqual([notes([fund('x', undefined)]), notes([fund('x', undefined), fund('e', flexi)]), notes([fund('e', flexi)]), notes([fund('x', undefined)], false)], [[NOTE], [], [], []]);
});

test('a change of a share: under 1% in bps, no sign and so no colour on a nil change; "Others" lines close a table of the impact slide', () => {
  assert.deepEqual(['+0.71', '-6.34', '+7.89%', '-0.45%', '+0.00', '0.00%', 'NA'].map(deckChange), ['+71 bps', '-6.34%', '+7.89%', '-45 bps', '0 bps', '0 bps', 'NA']);
  assert.deepEqual(['+0.00%', '+0.0 Cr', '-0.00%', '+0.4 Cr', '\u2014'].map(c26Text), ['0.00%', '0.0 Cr', '0.00%', '+0.4 Cr', 'NA']);
  const row = (label: string, cur: string) => ({ key: label, label, cur, post: cur, change: '+0.00', negative: false, positive: false });
  const rows = [row('Other issuers under 2%', '40.00'), row('Cash, repo and other lines that are not issuers', '35.00'), row('Issuer A', '30.00'), row('Issuer B', '20.00'), row('Issuer C', '10.00')];
  assert.deepEqual(c29Rows(rows, 14).map((r) => r[0]), ['Issuer A', 'Issuer B', 'Issuer C', 'Other issuers under 2%', 'Cash, repo and other lines that are not issuers']);
  assert.deepEqual(c29Rows(rows, 4).map((r) => r[0]), ['Issuer A', 'Issuer B', 'Other issuers under 2%', 'Cash, repo and other lines that are not issuers']);
});

test('a client slide spells the engine\'s label and the data\'s category as the others are', () => {
  assert.equal(deckText('Closed Ended Investements (Closed Ended Funds, MLDs, FMPs)'), 'Closed Ended Investments (Closed Ended Funds, MLDs, FMPs)');
  assert.deepEqual(['Small cap Fund', 'Mid Cap Fund', 'Small caps, 26.18% small-cap', 'Large cap Funds'].map(deckText), ['Small Cap Fund', 'Mid Cap Fund', 'Small caps, 26.18% small-cap', 'Large Cap Funds']);
});

test('C-22: a short table is not left alone after a run of several slides; the tables under the run\'s first one go to it', () => {
  const table = (key: string, rows: number) => ({ key, notes: [`${key} note`], rows: Array.from({ length: rows }, (_x, i) => ({ kind: 'fund', name: `${key} ${i}` })) }) as unknown as PerformanceBucketVM;
  const keys = (bs: PerformanceBucketVM[]): string[] => c22Groups(bs).map((g) => g.tables.map((b) => b.key).join('+'));
  assert.deepEqual(keys([table('A', 24), table('B', 6), table('C', 2), table('D', 3)]), ['A', 'B+C+D']);
  assert.deepEqual(keys([table('A', 24), table('B', 6), table('C', 2)]), ['A+B+C'], 'nothing left alone: as before');
  assert.deepEqual(keys([table('A', 8), table('B', 3), table('C', 2), table('D', 3)]), ['A+B+C', 'D'], 'a run of one slide keeps its tables');
  assert.deepEqual(c22Groups([table('A', 24), table('B', 6), table('C', 2), table('D', 3)])[1]!.notes, ['B note', 'C note', 'D note']);
});

test('the workbook\'s Proposed Funds sheet keeps the engine\'s groups and has no 2Y on a debt fund; slide C-23 has both', () => {
  const pct = (v: number) => present(v, 'pct', { sources: ['synthetic'], method: 'test' });
  const index = { name: 'Index A', r: { '1Y': pct(4.25) } };
  const fund = (id: string, y1: number, bench?: typeof index): FundRow => ({ name: `Fund ${id}`, key: id, holdingIds: [id], plan: 'regular', inception: null, aum: pct(1), r: { '1Y': pct(y1) }, mcap: {}, debt: {}, ...(bench ? { bench } : {}) }) as unknown as FundRow;
  const group = (label: string, funds: FundRow[], benchmarks: unknown[]) => ({ label, funds, benchmarks, missingBenchmarks: [], noBenchmarkNamed: false, noBenchmarkReason: null });
  const bucket = (key: string, groups: unknown[]) => ({ key, cols: ['1Y'], mcap: false, debt: false, hasBenchmarks: true, asOn: pct(1), benchAsOn: null, groups });
  const debtIndex = { name: 'Index D', r: { '1Y': pct(6.25) } };
  const proposedPerformance = {
    regular: [bucket('Equity MF', [group('Diversified Funds', [fund('v', 7.25, index), fund('e', 8.25, index), fund('m', 9.37, index)], [index])]), bucket('Debt MF', [group('Liquid', [fund('d', 5.31)], [debtIndex])])],
    direct: null, noDirectTwin: [], leftOut: [],
    deck: { debt2Y: { funds: { d: pct(5.83) }, benchmarks: { 'Index D': pct(6.75) } }, ownHeading: { v: 'Value Funds', e: 'ELSS Funds' } },
  } as unknown as PerformanceWithPack;
  const after = { proposedPerformance, proposed: ['v', 'e', 'm', 'd'].map((id) => ({ name: `Fund ${id}`, paise: 10_000_000, holdingIds: [id], existing: true, from: [] })) } as unknown as Parameters<typeof proposedDeckVM>[0];
  const H = proposedFundsHeads('crore');
  const sheet = (vm: ReturnType<typeof proposedDeckVM>): unknown[][] => proposedFundsRows({ proposed: vm, unit: 'crore' }).filter((r) => r.length === H.length)
    .map((r) => ['Group', 'Row', 'Name', '1Y', '2Y'].map((h) => (r[H.indexOf(h)] as { v: unknown } | null)?.v ?? null));
  // the sheet as it was before CR-0043, written out by hand
  assert.deepEqual(sheet(proposedDeckVM(after, 'crore')), [
    ['Diversified Funds', 'Fund', 'Fund v', 7.25, null], ['Diversified Funds', 'Fund', 'Fund e', 8.25, null], ['Diversified Funds', 'Fund', 'Fund m', 9.37, null],
    ['Diversified Funds', 'Benchmark', 'Index A', 4.25, null], ['Liquid', 'Fund', 'Fund d', 5.31, null], ['Liquid', 'Benchmark', 'Index D', 6.25, null]]);
  const slide = proposedSlideVM(after, 'crore').vm!;
  assert.deepEqual(slide.buckets[0]!.rows.filter((r) => r.kind === 'group').map((r) => r.name), ['Diversified Funds', 'Value Funds', 'ELSS Funds']);
  assert.deepEqual(slide.buckets[1]!.cols, ['1Y', '2Y']);
});

test('C-22: a benchmark with no figures is still named when its fund has its own heading, and that heading borrows no other benchmark', () => {
  const pct = (v: number) => present(v, 'pct', { sources: ['synthetic'], method: 'test' });
  const other = { name: 'Index B', r: { '1Y': pct(4) } };
  const fund = (id: string): FundRow => ({ name: `Fund ${id}`, key: id, holdingIds: [id], plan: 'regular', inception: null, aum: pct(1), r: { '1Y': pct(3) }, mcap: {}, debt: {} }) as unknown as FundRow;
  const vm = (ids: string[]) => buildPerformanceVM({
    regular: [{ key: 'Equity MF', cols: ['1Y'], mcap: false, debt: false, hasBenchmarks: true, asOn: pct(1), benchAsOn: null, groups: [{ label: 'Diversified Funds', funds: ids.map(fund), benchmarks: [other], missingBenchmarks: ['Index Z'], noBenchmarkNamed: false, noBenchmarkReason: null }] }],
    direct: null, noDirectTwin: [], leftOut: [], deck: { debt2Y: { funds: {}, benchmarks: {} }, ownHeading: { v: 'Value Funds' } },
  } as unknown as PerformanceWithPack, 'regular', { deck: true }).buckets[0]!;
  for (const ids of [['v'], ['v', 'm']]) {
    const b = vm(ids);
    assert.equal(b.notes.filter((n) => n.includes('Index Z')).length, 1, b.notes.join(' | '));
    assert.deepEqual(b.rows.slice(b.rows.findIndex((r) => r.name === 'Value Funds')).map((r) => r.name), ['Value Funds', 'Fund v']);
  }
});

test('C-27: each amount stands in the row of its own fund, however long the names; the long rationale is left to the workbook', async () => {
  const vm = planned().get().afterPlan!.worksheet as ProposalVM;
  const one = vm.rows[0]!;
  const names = ['Synthetic Banking and Public Sector Undertaking Debt Opportunities and Income Fund-Regular Plan(G)', 'Synthetic Short Duration Fund-Reg(G)', 'Synthetic Large and Mid Cap Equity Growth Opportunities Series Seven Fund-Regular Plan(G)'];
  const dest = one.dests![0]!;
  const dests = names.map((name, i) => ({ ...dest, name, worked: `0.${i + 1}1`, share: `${i + 1}1.00`, cell: { ...dest.cell, amount: `0.${i + 1}2`, pct: `${i + 1}2.00` } })); // never the pair typed
  const draw = (rationale: string) => deckOf((pptx) => renderC27(pptx, { ...vm, rows: [{ ...one, dests, rationale }, ...vm.rows.slice(1).map((r) => ({ ...r, rationale }))] } as ProposalVM, { asOnText: '30 Sep 2026', ...opts }));
  for (const rationale of ['', 'word '.repeat(60).trim()]) {
    const { inv } = await draw(rationale);
    const t = inv.slides[0]!.tables[0]!;
    assert.deepEqual(names.map((n) => t.rows.filter((r) => r.cells.some((c) => c.text === n)).map((r) => r.cells.map((c) => c.text).filter((x) => /^0\.\d1 \/ /.test(x)))), names.map((_n, i) => [[`0.${i + 1}1 / ${i + 1}1.00%`]]));
    // each name fits the height of its own row, and the table the slide
    const size = t.rows[1]!.cells[0]!.runs[0]!.size!;
    for (const n of names) assert.ok(t.rows.find((r) => r.cells.some((c) => c.text === n))!.h >= cambria.lines(n, size, false, t.colW[4]! - 14.4) * size * 1.17, n);
    const frame = inv.slides[0]!.shapes.find((x) => x.name === 'C-27 table')!;
    assert.ok(frame.y + frame.h <= 496, `${frame.y + frame.h}`);
    assert.ok(t.colW.length === 6 && t.colW[1]! >= 139.9 && t.colW[3]! >= 119.9, t.colW.join());
    assert.ok(!t.rows.some((r) => r.cells.some((c) => /word word/.test(c.text))));
    assert.equal(inv.slides[0]!.shapes.some((x) => x.text.includes('The full rationale of each row is in the workbook.')), rationale !== '');
  }
  assert.deepEqual(c27Rows(vm)[0]!.funds.map((x) => x[0]).join('\n'), c27Rows(vm)[0]!.cells[4]);
  // CR-0070: the money of the units, to two decimals, rounded and grouped as the totals under it are
  const said = (worked: string) => c27Rows({ ...vm, rows: [{ ...one, dests: [{ ...dest, worked }] }] } as ProposalVM)[0]!.funds[0]![1].split(' / ')[0];
  assert.deepEqual(['0.075', '0.0750001', '0.07', '1234.5678', '0.0910'].map(said), ['0.08', '0.08', '0.07', '1,234.57', '0.09']);
});

test('CR-0047: a holding sold whole is tinted on C-27 as on C-22, whatever its action is called; one of which some is left is not', async () => {
  const store = planned();
  const row = store.get().scenario.plan.rows.find((r) => r.action === 'Partial Rebalance')!;
  assert.ok(row.action === 'Partial Rebalance');
  const draw = async (bp: number) => {
    const { id, ...rest } = row;
    store.dispatch({ type: 'plan-row-change', id, row: { ...rest, redeem: { basis: 'pct', bp } } as never });
    const after = store.get().afterPlan!, sold = soldWhole(after.outcome);
    const { inv } = await deckOf((pptx) => renderC27(pptx, after.worksheet as ProposalVM, { asOnText: null, logo: null, measure: cambria, previewMarker: null, sold }));
    const s0 = inv.slides[0]!, at = s0.tables[0]!.rows.find((r) => r.cells[1]!.text.startsWith('Aditya Birla SL Small Cap'))!;
    return { fills: at.cells.slice(0, 3).map((c) => c.fill), tinted: row.holdingIds.every((x) => sold.has(x)), of: at.cells.map((c) => c.text) };
  };
  const [whole, part] = [await draw(10000), await draw(9900)];
  assert.deepEqual([whole.tinted, part.tinted], [true, false], 'the holdings C-22 tints');
  assert.deepEqual(whole.fills, Array(3).fill('FDE9D9'));
  assert.ok(part.fills.every((f) => f !== 'FDE9D9'), String(part.fills));
  // the note stands when the only row sold whole is not called an exit
  const vm = store.get().afterPlan!.worksheet as ProposalVM;
  assert.ok(!c27Lead({ ...vm, rows: vm.rows.filter((r) => r.action !== 'Exit') }, null).includes(C27_EXIT_NOTE));
  assert.ok(c27Lead({ ...vm, rows: vm.rows.filter((r) => r.action !== 'Exit') }, null, new Set(row.holdingIds)).includes(C27_EXIT_NOTE));
});

test('C-29: the footnote says what the shares are of, and what the lines of a table that leaves some out add to', () => {
  const full = { title: 'Sector', rows: [['A', '60.01', '50.00', ''], ['Others', '39.99', '50.01', '']] };
  const cut = { title: 'Top Issuers', rows: [['A', '40.10', '30.20', ''], ['B', '20.20', '30.30', '']] };
  assert.deepEqual(c29Lead('Debt', [full, cut]), ['Shares are of the debt part of the portfolio, now and after the plan.', 'Top Issuers: the lines shown add to 60.30% now and 60.50% after the plan; the smaller ones are left out.', 'A change reflects a shift in mix, not in value.']);
  assert.equal(c29Lead('Equity', [full]).length, 2);
});

test('CR-0062, C-27: the actions of two pages stand on one slide when they fit at the floor for a table; a row more, and they take two', async () => {
  const vm = planned().get().afterPlan!.worksheet as ProposalVM;
  const base = vm.rows[0]!;
  const draw = async (n: number) => (await deckOf((pptx) => renderC27(pptx, { ...vm, rows: Array.from({ length: n }, (_x, i) => ({ ...base, key: `${base.key}-${i}`, name: `Synthetic Sample Fund ${String(i + 1).padStart(2, '0')}`, dests: (base.dests ?? []).slice(0, 1), rationale: '' })) } as ProposalVM, { asOnText: '30 Sep 2026', ...opts }))).inv.slides;
  // each action sells into one fund: the most actions that stand on one slide
  let most = 0;
  while (most < 30 && (await draw(most + 1)).length === 1) most += 1;
  assert.ok(most >= 1 && most < 30, `one slide up to a length: ${most}`);
  const [one] = await draw(most);
  const t = one!.tables[0]!;
  const rows = t.rows.slice(1).filter((r) => /^Synthetic Sample Fund/.test(r.cells[1]!.text.split('\n')[0]!));
  assert.equal(rows.length, most, 'every action once');
  assert.deepEqual([...new Set(t.rows.flatMap((r) => r.cells.flatMap((c) => c.runs.map((u) => u.size))))], [9], 'at the floor: 9 pt');
  // the floor: a point above and below a line; a row of an action has two lines at least (the holding, and what it is)
  assert.ok(rows.every((r) => r.h >= 2 * 9 * 1.2 + 2 - 0.01), 'no row under the floor');
  const frame = one!.shapes.find((x) => x.name === 'C-27 table')!;
  assert.ok(frame.y + t.rows.reduce((a, r) => a + r.h, 0) <= 495.36 + 0.05, 'the table ends in the content area');
  // the same rows took two slides at the tight rows, the least before this rule: 3 pt above and below, so 27.6 pt for two lines, and
  // 16.8 pt at least for the header and the total
  assert.ok(most * (2 * 9 * 1.2 + 6) + 2 * 16.8 > 423.36, `${most} actions do not fit one slide at the tight rows`);
  assert.deepEqual((await draw(most + 1)).map((s) => s.shapes.find((x) => x.name === 'chrome title')!.text), ['PORTFOLIO ACTIONS (1/2)', 'PORTFOLIO ACTIONS (2/2)']);
});
