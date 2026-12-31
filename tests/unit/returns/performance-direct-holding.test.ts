// covers: E-31 E-32 E-71 E-84 KI-054
// CR-0036 (the owner's brief of 26 Dec 2026, item 10: "Regular plan figures for every fund by default, and the slide says so
// truthfully"): in the Regular-plans list (section 5's default table, the Performance slide C-22 and the workbook's
// Performance sheet) a scheme has ONE row, at the Regular plan's figures, whichever plan is held; a row standing for a holding
// of the Direct plan is marked "d" and one note says whose figures they are. It replaces W-150 (D136 (3), D137 (6), D142: a
// Direct holding on its own row at its own plan's figures). The Direct list, Portfolio Quants and E-147 keep the plan held.
// Hand-worked known answers on invented figures: Alpha Flexi Regular 4.40 / 6.60 / 7.70, its Direct twin 4.00 / 6.00 /
// 7.00; Alpha Liquid Regular 1Y 6.90 and no Direct record. E-147 of a book holding only the Direct plan: 3Y 6.00%,
// 5Y 7.00% (one fund, weight 1). All names invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { BenchRecord, FundRow, PerformanceResult, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import type { FundReturnSource } from '../../../app/src/engine/returns/portfolio-returns.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { buildPerformanceVM, DIRECT_HOLDING_KIND, directPlanNotes } from '../../../app/src/views/performance.ts';
import { performanceSheet } from '../../../app/src/exports/xlsx/sheets/performance.ts';
import { dayToExcelSerial } from '../../../app/src/engine/dates.ts';
import { displayPct } from '../../../app/src/views/format.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C22_LAYOUT, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757; // 31 Oct 2026
const SEP30 = OCT31 - 31;
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, cmv: number, client: string, key: string | null, category = 'Flexi Cap Fund', assetClass = 'Equity'): Holding {
  n += 1;
  return {
    id: `w${n}`, instrumentName: name, product: 'Mutual Funds', assetClass, categoryLabel: category, inclusion: { status: 'included' },
    clientId: client, clientLabel: null,
    cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan';
const BF = 'Beta Flexi Cap Fund-Reg(G)';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const DDO = 'Delta Direct Only Fund(G)-Direct Plan', GDO = 'Gamma Direct Only Fund(G)-Direct Plan';
const MF: Record<string, PerfRecord> = {
  [AF]: rec({ '1Y': 4.4, '3Y': 6.6, '5Y': 7.7 }),
  [BF]: rec({ '1Y': 5.5, '3Y': 6.5, '5Y': 7.5 }),
  [ALR]: rec({ '1Y': 6.9, '3Y': null, '5Y': null }),
  [DDO]: rec({ '1Y': 5, '3Y': 8, '5Y': 9 }),
};
const MF_DIRECT: Record<string, PerfRecord> = { [AFD]: rec({ '1Y': 4, '3Y': 6, '5Y': 7 }) };
const BENCH: Record<string, BenchRecord> = { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 5, '3Y': 7, '5Y': 8 } } };
const src = (o: { direct?: Record<string, PerfRecord> | null; directAsOn?: number } = {}): PerformanceSources => ({
  MF, MF_DIRECT: o.direct === undefined ? MF_DIRECT : o.direct, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), MF_DIRECT: day(o.directAsOn ?? OCT31), BENCH: day(OCT31) }, rules: RULES,
});
const fundSrc = (s: PerformanceSources): FundReturnSource[] => [{
  source: 'embedded-mf-monitor',
  plans: { regular: { asOn: s.asOn.MF!, funds: s.MF as never }, ...(s.MF_DIRECT ? { direct: { asOn: s.asOn.MF_DIRECT!, funds: s.MF_DIRECT as never } } : {}) },
}];
const perfOf = (H: Holding[], s = src()): PerformanceResult => computePerformance(H, s, { fundSources: fundSrc(s) });
const txt = (x: Value<number> | undefined): string => { const d = displayPct(x!); return d.text + (d.marker ?? ''); };
const mfRows = (p: PerformanceResult, list: 'regular' | 'direct' = 'regular'): FundRow[] => (p[list] ?? []).filter((b) => b.key.endsWith(' MF')).flatMap((b) => b.groups.flatMap((g) => g.funds));
const brief = (f: FundRow): [string, string, string | null, string, string, string, number] => [f.name, f.plan, f.key, txt(f.r['1Y']), txt(f.r['3Y']), txt(f.r['5Y']), f.holdingIds.length];
const held = (p: PerformanceResult): boolean[] => mfRows(p).map((f) => f.heldDirect === true);
const NOTE = `* Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table.`;
const vmRows = (p: PerformanceResult, deck = false) => buildPerformanceVM(p, 'regular', deck ? { deck: true } : {}).buckets.flatMap((b) => b.rows.filter((r) => r.kind === 'fund').map((r) => `${r.name}${r.kind === 'fund' && r.marker === DIRECT_HOLDING_KIND ? '*' : ''} | ${Object.values(r.cells).map((c) => c!.text).join(' | ')}`));
const vmNotes = (p: PerformanceResult) => buildPerformanceVM(p, 'regular').buckets.flatMap((b) => b.notes);

describe('CR-0036 engine: a Direct-plan holding in the Regular list', () => {
  test('only the Direct plan: its row at the Regular 4.40 / 6.60 / 7.70, marked; E-147 keeps the plan held, 6.00% | 7.00%', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AFD, 'regular', AF, '4.40%', '6.60%', '7.70%', 1]]);
    assert.deepEqual(held(p), [true]);
    const e = p.weighted!.find((r) => r.scope === 'family')!;
    assert.deepEqual([txt(e.byTenor['3y'].figure!.value), txt(e.byTenor['5y'].figure!.value)], ['6.00%', '7.00%']);
    // the Direct list is unchanged: the holding's Direct twin, plan 'direct'
    assert.deepEqual(mfRows(p, 'direct').map(brief), [[AFD, 'direct', AFD, '4.00%', '6.00%', '7.00%', 1]]);
  });

  test('both plans of one scheme, one client (Regular 1 Cr first): one row for both, marked', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 2]]);
    assert.deepEqual(held(p), [true]);
  });

  test('both plans, two clients: each client\'s own outputs carry the mark only for a plan of its own', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c2', AF), h(AF, 2, 'c2', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 3]]);
    assert.deepEqual([held(p), held(perfOf(H.slice(0, 1))), held(perfOf(H.slice(1)))], [[true], [false], [true]]);
    assert.deepEqual(mfRows(perfOf(H.filter((x) => x.clientId === 'c1'))).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 1]]);
    assert.deepEqual(mfRows(perfOf(H.filter((x) => x.clientId === 'c2'))).map(brief), [[AFD, 'regular', AF, '4.40%', '6.60%', '7.70%', 2]]);
  });

  test('a scheme has one row, at its first place: Regular, Beta, Direct gives Alpha, Beta; Portfolio Quants keeps the plans apart', () => {
    const H = [h(AF, 1, 'c1', AF), h(BF, 1, 'c1', BF), h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map((f) => f.name), [AF, BF]);
    const q = portfolioQuants(H, p, { scope: 'family' as never });
    assert.deepEqual(q.funds.map((f) => [f.name, f.key]), [[AF, AF], [AFD, AFD], [BF, BF]]);
  });

  test('a Direct holding with no Direct record: the Regular figures, marked; the Direct list stays, blank, and names it once', () => {
    const H = [h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt')];
    const p = perfOf(H);
    const rows = mfRows(p);
    assert.deepEqual(rows.map((f) => [f.name, f.plan, f.key]), [[ALD, 'regular', ALR]]);
    assert.ok(vmRows(p).some((r) => r.startsWith(`${ALD}* `) && r.includes('6.90%')));
    for (const v of Object.values(mfRows(p, 'direct')[0]!.r)) assert.deepEqual(v!.kind === 'missing' ? v!.reason : 'value', 'no Direct plan of this scheme in the Direct data');
    // amendment 1: the Direct list does not vanish; amendment 2: the Direct list's names are not counted twice
    assert.notEqual(p.direct, null);
    assert.deepEqual(p.noDirectTwin, [ALD]);
    assert.ok(vmNotes(p).includes(NOTE));
    // Portfolio Quants is as before (W-108c's key, no figure)
    assert.deepEqual(portfolioQuants(H, p, { scope: 'family' as never }).funds.map((f) => [f.name, f.key]), [[ALD, `direct-no-record:${ALR}`]]);
  });

  test('no Direct block at all: the Regular figures, marked; no Direct list', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const p = computePerformance(H, src({ direct: null }));
    assert.equal(p.direct, null);
    assert.deepEqual(mfRows(p).map((f) => [f.name, f.plan, txt(f.r['1Y'])]), [[AFD, 'regular', '4.40%']]);
    assert.deepEqual(held(p), [true]);
  });

  test('unchanged: a key that names a Direct plan is its single plan (S3, dagger); a Direct-named holding with no record is unmatched', () => {
    const p = perfOf([h(DDO, 1, 'c1', DDO), h(GDO, 1, 'c1', null)]);
    assert.deepEqual(mfRows(p).map((f) => [f.name, f.plan, f.key]), [[DDO, 'single-plan', DDO], [GDO, 'not-applicable', null]]);
    assert.deepEqual(held(p), [false, false]);
  });

  test('a book with no Direct-plan holding: the Regular list has no marked row and no note', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(BF, 2, 'c2', BF)]);
    assert.deepEqual(mfRows(p).map((f) => f.plan), ['regular', 'regular']);
    assert.deepEqual(held(p), [false, false]);
    assert.ok(!vmNotes(p).some((x) => x.startsWith('* ')));
  });
});

describe('CR-0036 view and sheet: the mark, the one note, Plan / As On / Note', () => {
  test('screen and deck: the row marked, one note; the title is unchanged', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF), h(AFD, 2, 'c2', AF)]);
    for (const deck of [false, true]) {
      const vm = buildPerformanceVM(p, 'regular', deck ? { deck: true } : {});
      const b = vm.buckets.find((x) => x.key === 'Equity MF')!;
      assert.equal(b.title, 'Equity MF, Regular plans, as on 31 Oct 2026');
      assert.deepEqual(vmRows(p, deck), [`${AF}* | — | — | 4.40% | 6.60% | 7.70% | — | —`], deck ? 'deck' : 'screen');
      assert.equal(b.notes.filter((x) => x === NOTE).length, 1);
    }
  });

  test('the Direct block a month apart (L2-like): the title and the figures are the Regular plan\'s, and no Direct date is named', () => {
    const p = perfOf([h(AFD, 3, 'c1', AF)], src({ directAsOn: SEP30 }));
    const b = buildPerformanceVM(p, 'regular').buckets.find((x) => x.key === 'Equity MF')!;
    assert.equal(b.title, 'Equity MF, Regular plans, as on 31 Oct 2026');
    assert.ok(b.notes.includes(NOTE) && !b.notes.some((x) => x.includes('30 Sep 2026')));
  });

  test('"d" marks nothing else in the performance tables (the single plan keeps its dagger, "a" stays the absolute return)', () => {
    const p = perfOf([h(DDO, 1, 'c1', DDO), h(AF, 1, 'c1', AF)]);
    const vm = buildPerformanceVM(p, 'regular');
    assert.ok(!vm.buckets.some((b) => b.rows.some((r) => r.kind === 'fund' && r.marker === DIRECT_HOLDING_KIND)));
  });

  test('sheet: the row\'s Plan is Regular, As On the Regular date, and the note says the Direct plan is held', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF), h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt')], src({ directAsOn: SEP30 }));
    const sh = performanceSheet(p, {});
    const cols = sh.columns.map((c) => c.key);
    const at = (r: readonly unknown[], k: string): unknown => { const c = r[cols.indexOf(k as never)] as { v?: unknown } | null; return c && typeof c === 'object' ? c.v : c; };
    const fund = sh.rows.filter((r) => at(r, 'row') === 'Fund' && /Regular|Direct \(/.test(String(at(r, 'plan'))));
    const pick = (name: string) => fund.find((r) => at(r, 'name') === name)!;
    assert.equal(at(pick(AF), 'plan'), 'Regular');
    assert.equal(at(pick(AF), 'asOn'), dayToExcelSerial(OCT31 as DayNumber));
    assert.match(String(at(pick(AF), 'note')), /^Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table\./);
    assert.equal(at(pick(AF), '3Y'), 6.6);
    assert.equal(at(pick(ALD), 'plan'), 'Regular');
    assert.equal(at(pick(ALD), '1Y'), 6.9);
  });
});

describe('CR-0036 C-22: the marked row and its note on the slide; a split page carries the note only where the mark prints', () => {
  test('40 Regular funds then one Direct-plan holding: the page with the "d" row has the note, the other page has none; within the text-box budget a page', async () => {
    const many: Record<string, PerfRecord> = { ...MF };
    const H: Holding[] = [];
    for (let i = 1; i <= 40; i += 1) { const k = `Orion Invented Fund ${i}-Reg(G)`; many[k] = rec({ '1Y': i / 10, '3Y': 1, '5Y': 2 }); H.push(h(k, 1, 'c1', k)); }
    H.push(h(AFD, 3, 'c1', AF));
    const p = perfOf(H, { ...src(), MF: many });
    const vm = buildPerformanceVM(p, 'regular', { deck: true });
    const { inv, result } = await deckOf((pp) => renderC22(pp, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(result.pages >= 2, `pages ${result.pages}`);
    const foot = (i: number): string => inv.slides[i]!.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
    const withMark = inv.slides.map((sl, i) => (sl.tables.some((t) => t.rows.some((r) => r.cells[0]!.text === `${AFD}*`)) ? i : -1)).filter((i) => i >= 0);
    assert.equal(withMark.length, 1);
    inv.slides.forEach((sl, i) => {
      const has = foot(i).replace(/\s+/g, ' ').includes(NOTE);
      assert.equal(has, withMark.includes(i), `page ${i + 1}`);
      assert.ok(sl.shapes.filter((o) => o.kind === 'shape' && o.hasText).length <= C22_LAYOUT.textBoxes.table, `page ${i + 1} text boxes`);
    });
  });
});

test('CR-0086: a table with both kinds of Direct plan has one note, which names the funds of the shorter list; with one kind, that kind\'s own', () => {
  const both = directPlanNotes([DDO], [AFD, ALD], { all: false });
  assert.deepEqual(both, [{ text: `* Direct plans: the figures shown are the Regular plan's; for ${DDO} (only a Direct plan) that plan's.`, short: "* Direct plans: the Regular plan's figures; for Delta Direct Only Fund that plan's." }]);
  assert.deepEqual(directPlanNotes([DDO, GDO], [AFD], { all: false, bought: ', as on 30 Sep 2026' }), [
    { text: `* Direct plans: the figures shown are that plan's, as on 30 Sep 2026; for ${AFD} the Regular plan's.`, short: "* Direct plans: that plan's figures, as on 30 Sep 2026; for Alpha Flexi Cap Fund the Regular plan's." }]);
  assert.deepEqual([directPlanNotes([DDO], [], { all: false }), directPlanNotes([], [AFD], { all: true }), directPlanNotes([], [], { all: true })].map((x) => x.map((n) => n.text)), [
    ["* Only a Direct plan (1 scheme): the figures are that plan's."], [NOTE], []]);
});
