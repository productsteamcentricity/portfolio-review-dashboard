// covers: E-31 E-32 E-71 E-84 KI-054
// W-150: in the Regular-plans list (section 5's default table, the Performance slide C-22 and the workbook's Performance
// sheet) a holding of a Direct plan has its OWN row at its OWN plan's figures, marked "d", with one note; with no Direct
// record the blank row; never the Regular plan's figure under a Direct name, never folded into the Regular row
// (CLAUDE.md rule 3). D136 (3), D137 (6) and D142, the Moderator's decisions under the owner's delegation of 10 Dec 2026
// (he can overturn them); the plan is W-108c's mfPlanRead (one decision), the date the Direct block's (returnDataDay).
// The owner's open question 57 (Regular plans only) is not decided here: no Direct-plans table is added, no title moves.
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
import { buildPerformanceVM, DIRECT_HOLDING_MARKER } from '../../../app/src/views/performance.ts';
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
const NOTE_OCT = `${DIRECT_HOLDING_MARKER} Held in the Direct plan: the figures are the Direct plan's, from the Direct plans' data, as on 31 Oct 2026.`;
const vmRows = (p: PerformanceResult, deck = false) => buildPerformanceVM(p, 'regular', deck ? { deck: true } : {}).buckets.flatMap((b) => b.rows.filter((r) => r.kind === 'fund').map((r) => `${r.name}${r.kind === 'fund' ? r.marker ?? '' : ''} | ${Object.values(r.cells).map((c) => c!.text).join(' | ')}`));
const vmNotes = (p: PerformanceResult) => buildPerformanceVM(p, 'regular').buckets.flatMap((b) => b.notes);

describe('W-150 engine: a Direct-plan holding in the Regular list', () => {
  test('only the Direct plan: its own row at 4.00 / 6.00 / 7.00 (was the Regular 4.40 / 6.60 / 7.70), equal to E-147 6.00% | 7.00%', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AFD, 'direct-holding', AFD, '4.00%', '6.00%', '7.00%', 1]]);
    const e = p.weighted!.find((r) => r.scope === 'family')!;
    assert.deepEqual([txt(mfRows(p)[0]!.r['3Y']), txt(mfRows(p)[0]!.r['5Y'])], [txt(e.byTenor['3y'].figure!.value), txt(e.byTenor['5y'].figure!.value)]);
    assert.deepEqual(p.regular.find((b) => b.key === 'Equity MF')!.directHoldingAsOn, day(OCT31));
    // the Direct list is unchanged: the holding's Direct twin, plan 'direct'
    assert.deepEqual(mfRows(p, 'direct').map(brief), [[AFD, 'direct', AFD, '4.00%', '6.00%', '7.00%', 1]]);
  });

  test('both plans of one scheme, one client (Regular 1 Cr first): two rows, never merged', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 1], [AFD, 'direct-holding', AFD, '4.00%', '6.00%', '7.00%', 1]]);
  });

  test('both plans, two clients: each client\'s own outputs carry only its own plan', () => {
    const H = [h(AF, 1, 'c1', AF), h(AFD, 3, 'c2', AF), h(AF, 2, 'c2', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 2], [AFD, 'direct-holding', AFD, '4.00%', '6.00%', '7.00%', 1]]);
    assert.deepEqual(mfRows(perfOf(H.filter((x) => x.clientId === 'c1'))).map(brief), [[AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 1]]);
    assert.deepEqual(mfRows(perfOf(H.filter((x) => x.clientId === 'c2'))).map(brief), [[AFD, 'direct-holding', AFD, '4.00%', '6.00%', '7.00%', 1], [AF, 'regular', AF, '4.40%', '6.60%', '7.70%', 1]]);
  });

  test('a scheme\'s rows stand together at its first place: Regular, Beta, Direct gives Alpha Regular, Alpha Direct, Beta; Portfolio Quants keeps its order', () => {
    const H = [h(AF, 1, 'c1', AF), h(BF, 1, 'c1', BF), h(AFD, 3, 'c1', AF)];
    const p = perfOf(H);
    assert.deepEqual(mfRows(p).map((f) => f.name), [AF, AFD, BF]);
    const q = portfolioQuants(H, p, { scope: 'family' as never });
    assert.deepEqual(q.funds.map((f) => [f.name, f.key]), [[AF, AF], [AFD, AFD], [BF, BF]]);
  });

  test('a Direct holding with no Direct record: the blank row, every tenor "no Direct plan of this scheme in the Direct data"; the Direct list stays and names it once', () => {
    const H = [h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt')];
    const p = perfOf(H);
    const rows = mfRows(p);
    assert.deepEqual(rows.map((f) => [f.name, f.plan, f.key]), [[ALD, 'no-direct-twin', ALR]]);
    for (const v of Object.values(rows[0]!.r)) assert.deepEqual(v!.kind === 'missing' ? v!.reason : 'value', 'no Direct plan of this scheme in the Direct data');
    // amendment 1: the Direct list does not vanish; amendment 2: the Direct list's names are not counted twice
    assert.notEqual(p.direct, null);
    assert.deepEqual(p.noDirectTwin, [ALD]);
    assert.ok(vmNotes(p).includes(`1 fund has no Direct plan in the Direct data, so the row is blank: ${ALD}.`));
    assert.ok(!vmRows(p).some((r) => r.includes('6.90%')), 'never the Regular 6.90% under the Direct name');
    // Portfolio Quants is as before (W-108c's key, no figure)
    assert.deepEqual(portfolioQuants(H, p, { scope: 'family' as never }).funds.map((f) => [f.name, f.key]), [[ALD, `direct-no-record:${ALR}`]]);
  });

  test('no Direct block at all: a Direct holding is the blank row, never the Regular figure; no Direct list', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const p = computePerformance(H, src({ direct: null }));
    assert.equal(p.direct, null);
    assert.deepEqual(mfRows(p).map((f) => [f.name, f.plan, txt(f.r['1Y'])]), [[AFD, 'no-direct-twin', '—']]);
  });

  test('unchanged: a key that names a Direct plan is its single plan (S3, dagger); a Direct-named holding with no record is unmatched', () => {
    const p = perfOf([h(DDO, 1, 'c1', DDO), h(GDO, 1, 'c1', null)]);
    assert.deepEqual(mfRows(p).map((f) => [f.name, f.plan, f.key]), [[DDO, 'single-plan', DDO], [GDO, 'not-applicable', null]]);
    assert.equal(p.regular.find((b) => b.key === 'Equity MF')!.directHoldingAsOn, undefined);
  });

  test('a book with no Direct-plan holding: the Regular list has no marked row, no Direct date and no new note', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(BF, 2, 'c2', BF)]);
    assert.deepEqual(mfRows(p).map((f) => f.plan), ['regular', 'regular']);
    assert.ok(p.regular.every((b) => b.directHoldingAsOn === undefined));
    assert.ok(!vmNotes(p).some((x) => x.startsWith(`${DIRECT_HOLDING_MARKER} `)));
  });
});

describe('W-150 view and sheet: the mark, the one note, Plan / As On / Note', () => {
  test('screen and deck: the row marked "d", one note (D137 (6) word for word); the title is unchanged', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF), h(AFD, 2, 'c2', AF)]);
    for (const deck of [false, true]) {
      const vm = buildPerformanceVM(p, 'regular', deck ? { deck: true } : {});
      const b = vm.buckets.find((x) => x.key === 'Equity MF')!;
      assert.equal(b.title, 'Equity MF, Regular plans, as on 31 Oct 2026');
      assert.deepEqual(vmRows(p, deck), [`${AF} | — | — | 4.40% | 6.60% | 7.70% | — | —`, `${AFD}d | — | — | 4.00% | 6.00% | 7.00% | — | —`], deck ? 'deck' : 'screen');
      assert.equal(b.notes.filter((x) => x === NOTE_OCT).length, 1);
    }
  });

  test('the Direct block a month apart (L2-like): the title keeps the Regular date and the note says the Direct one', () => {
    const p = perfOf([h(AFD, 3, 'c1', AF)], src({ directAsOn: SEP30 }));
    const b = buildPerformanceVM(p, 'regular').buckets.find((x) => x.key === 'Equity MF')!;
    assert.equal(b.title, 'Equity MF, Regular plans, as on 31 Oct 2026');
    assert.ok(b.notes.includes(`${DIRECT_HOLDING_MARKER} Held in the Direct plan: the figures are the Direct plan's, from the Direct plans' data, as on 30 Sep 2026.`));
  });

  test('"d" marks nothing else in the performance tables (the single plan keeps its dagger, "a" stays the absolute return)', () => {
    const p = perfOf([h(DDO, 1, 'c1', DDO), h(AF, 1, 'c1', AF)]);
    const vm = buildPerformanceVM(p, 'regular');
    assert.ok(!vm.buckets.some((b) => b.rows.some((r) => r.kind === 'fund' && r.marker === DIRECT_HOLDING_MARKER)));
  });

  test('sheet: the marked row\'s Plan "Direct (the holding\'s plan)", As On the Direct date and the note; the blank row\'s Plan too (amendment 3)', () => {
    const p = perfOf([h(AF, 1, 'c1', AF), h(AFD, 3, 'c1', AF), h(ALD, 0.6, 'c1', ALR, 'Liquid Fund', 'Debt')], src({ directAsOn: SEP30 }));
    const sh = performanceSheet(p, {});
    const cols = sh.columns.map((c) => c.key);
    const at = (r: readonly unknown[], k: string): unknown => { const c = r[cols.indexOf(k as never)] as { v?: unknown } | null; return c && typeof c === 'object' ? c.v : c; };
    const fund = sh.rows.filter((r) => at(r, 'row') === 'Fund' && /Regular|Direct \(/.test(String(at(r, 'plan'))));
    const pick = (name: string) => fund.find((r) => at(r, 'name') === name)!;
    assert.equal(at(pick(AF), 'plan'), 'Regular');
    assert.equal(at(pick(AFD), 'plan'), 'Direct (the holding\'s plan)');
    assert.equal(at(pick(AFD), 'asOn'), dayToExcelSerial(SEP30 as DayNumber));
    assert.equal(at(pick(AF), 'asOn'), dayToExcelSerial(OCT31 as DayNumber));
    assert.equal(at(pick(AFD), 'note'), 'Held in the Direct plan: the figures are the Direct plan\'s, from the Direct plans\' data, as on 30 Sep 2026. No 3M, 6M, 10Y, SI figure in the data.');
    assert.equal(at(pick(AFD), '3Y'), 6);
    assert.equal(at(pick(ALD), 'plan'), 'Direct (the holding\'s plan)');
    assert.equal(at(pick(ALD), 'note'), 'no Direct plan of this scheme in the Direct data');
  });
});

describe('W-150 C-22: the marked row and its note on the slide; a split page carries the note only where the mark prints', () => {
  test('40 Regular funds then one Direct-plan holding: the page with the "d" row protects the note, the other page has none; within the text-box budget a page', async () => {
    const many: Record<string, PerfRecord> = { ...MF };
    const H: Holding[] = [];
    for (let i = 1; i <= 40; i += 1) { const k = `Orion Invented Fund ${i}-Reg(G)`; many[k] = rec({ '1Y': i / 10, '3Y': 1, '5Y': 2 }); H.push(h(k, 1, 'c1', k)); }
    H.push(h(AFD, 3, 'c1', AF));
    const p = perfOf(H, { ...src(), MF: many });
    const vm = buildPerformanceVM(p, 'regular', { deck: true });
    const { inv, result } = await deckOf((pp) => renderC22(pp, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(result.pages >= 2, `pages ${result.pages}`);
    const foot = (i: number): string => inv.slides[i]!.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
    const withMark = inv.slides.map((sl, i) => (sl.tables.some((t) => t.rows.some((r) => r.cells[0]!.text === AFD + DIRECT_HOLDING_MARKER)) ? i : -1)).filter((i) => i >= 0);
    assert.equal(withMark.length, 1);
    inv.slides.forEach((sl, i) => {
      const has = foot(i).replace(/\s+/g, ' ').includes(NOTE_OCT);
      assert.equal(has, withMark.includes(i), `page ${i + 1}`);
      assert.ok(sl.shapes.filter((o) => o.kind === 'shape' && o.hasText).length <= C22_LAYOUT.textBoxes.table, `page ${i + 1} text boxes`);
    });
  });
});
