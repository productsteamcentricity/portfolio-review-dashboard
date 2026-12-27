// covers: E-58 DA-16 BR-6.3 AC-07 AC-08
// C-16 debt analytics on one slide (CR-0038). Known answers by hand:
//   AC-07 (tests/helpers/lookthrough-debt-book.ts, Lambda and Iota): issuers 40, 30, 20, 2.00, 1.50, 1.00, 0.50, each by name: the
//   table is the largest lines and never the engine's fold; the ratings keep the engine's fold line under 2%.
//   A yield the view-model gives as missing prints NA and its reason in the footnote, never 0.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IOTA, LAMBDA, MF_DATE, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import { NOT_RATINGS } from '../../../app/src/engine/lookthrough/ratings.ts';
import { buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel } from '../../../app/src/engine/lookthrough/others-rule.ts';
import type { DebtVM } from '../../../app/src/views/lookthrough-vm.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { foldNoteText, TOP_LINES } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { c16Included, c16Renderer, renderC16, topIssuers } from '../../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { deckPct } from '../../../app/src/exports/pptx/deck-format.ts';
import { CHART_OTHERS } from '../../../app/src/exports/pptx/native-objects.ts';
import { chartDetail, type Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const { scope, opts } = debtScope([LAMBDA, IOTA]);
const vmOf = (): DebtVM => debtVM(scope, { ...opts, mfAsOn: MF_DATE });
const draw = (vm: DebtVM) => deckOf((pptx) => renderC16(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const texts = (sl: Slide, name: string): string[][] => sl.tables.find((t) => t.name === name)!.rows.map((r) => r.cells.map((c) => c.text));
const kpisOf = (sl: Slide): string[] => sl.tables.find((t) => t.name === 'C-16 kpi strip')!.rows[0]!.cells.filter((c) => c.text !== '').map((c) => c.runs[0]!.text);
/** The issuer series built by the engine's own fold (the debt rule: under 2%) over a debt exposure of 1 Crore. */
const withIssuers = (amounts: Array<{ key: string; label: string; cr: number }>): DebtVM => debtVM({ ...scope, debt: { ...scope.debt, issuers: buildSeries({
  dimension: 'issuer', basis: 'debt-exposure', exposure: 1, amounts, rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT },
  foldedLabel: underLabel('issuers', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not listed', prov: { sources: [], method: 'test' },
}) } }, { ...opts, mfAsOn: MF_DATE });

/** The labels beside a doughnut's ring, by hand from the chart's XML: a label's own place is the middle of its slice, half way through the ring; the offset is a share of the chart. */
function ringLabels(c: Slide['charts'][number], frame: { w: number; h: number }): Array<{ name: string; share: number; text: string; left: number; right: number; of: number; y: number; h: number }> {
  const plot = /<c:plotArea>[\s\S]*?<\/c:layout>/.exec(c.xml)![0];
  const num = (tag: string): number => Number(new RegExp(`<c:${tag}\\s+val="([^"]+)"`).exec(plot)![1]);
  const [cx, cy, r] = [(num('x') + num('w') / 2) * frame.w, (num('y') + num('h') / 2) * frame.h, (num('w') * frame.w) / 2];
  const start = Number(/<c:firstSliceAng val="(\d+)"/.exec(c.xml)![1]);
  const labels = chartDetail(c.xml).series[0]?.labels ?? c.labels;
  return [...c.xml.matchAll(/<c:dLbl><c:idx val="(\d+)"\/><c:layout><c:manualLayout><c:x val="([-\d.]+)"\/><c:y val="([-\d.]+)"\/>/g)].map((m) => {
    const i = Number(m[1]), share = c.values[i] as number, text = c.labels[i]?.text ?? labels[i]!.text!;
    const before = c.values.slice(0, i).reduce((a: number, v) => a + (v as number), 0) + share / 2;
    const turn = ((start + before * 3.6) * Math.PI) / 180;
    const at = cx + r * 0.775 * Math.sin(turn) + Number(m[2]) * frame.w;
    const w = cambria.width(text, 10, false);
    return { name: c.categories[i]!, share, text, left: at - w / 2, right: at + w / 2, of: frame.w, y: cy - r * 0.775 * Math.cos(turn) + Number(m[3]) * frame.h, h: frame.h };
  });
}

describe('C-16 debt analytics', () => {
  test('CR-0040: a part that prints as 0.00% is in neither the ring nor its legend, folded or not; the non-credit part has its own name', async () => {
    const ring = async (amounts: Array<{ key: string; label: string; cr: number }>, hedge: number): Promise<string[]> => {
      const ratings = buildSeries({ dimension: 'credit-rating', basis: 'debt-exposure', exposure: 1, amounts, beside: [{ key: 'not-credit', label: NOT_RATINGS, cr: hedge }], foldSmallBeside: true,
        rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT }, foldedLabel: underLabel('ratings', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not listed', prov: { sources: [], method: 'test' } });
      const { inv } = await draw(debtVM({ ...scope, debt: { ...scope.debt, ratings } }, { ...opts, mfAsOn: MF_DATE }));
      return chartDetail(inv.slides[0]!.charts[0]!.xml).series[0]!.categories;
    };
    const [sov, aaa, small] = [{ key: 'SOV', label: 'SOV', cr: 0.6 }, { key: 'AAA', label: 'AAA', cr: 0.38 }, { key: 'AA+', label: 'AA+', cr: 0.01 }];
    assert.deepEqual(await ring([sov, { ...aaa, cr: 0.39 }, small], 0.00004), ['SOV', 'AAA', 'Other ratings (each under 2%)']);
    assert.deepEqual(await ring([sov, { ...aaa, cr: 0.39996 }], 0.00004), ['SOV', 'AAA']);
    assert.deepEqual(await ring([sov, { ...aaa, cr: 0.35 }, small], 0.04), ['SOV', 'AAA', 'Non-credit items', 'Other ratings (each under 2%)']);
  });
  test('W-62b follow-up 3: fold notes read with right plurals: "209 companies", "1 issuer"', () => {
    assert.equal(foldNoteText('Other companies: 209 companys together, 5.00%.'), 'Other companies: 209 companies together, 5.00%.');
    assert.equal(foldNoteText('Other issuers under 2%: 1 issuer together, 1.50%.'), 'Other issuers under 2%: 1 issuer, 1.50%.');
    assert.equal(foldNoteText('Other issuers under 2%: 3 issuers together, 3.00%.'), 'Other issuers under 2%: 3 issuers together, 3.00%.');
  });

  test('AC-07: one slide; the issuers by name, the folded ones too, largest first; the ratings as a native doughnut', async () => {
    const vm = vmOf();
    assert.ok(c16Included(vm));
    const { inv, result } = await draw(vm);
    assert.deepEqual([result.pages, inv.slides.length], [1, 1]);
    const sl = inv.slides[0]!;
    assert.equal(sl.shapes.find((o) => o.name === 'chrome title')!.text, 'DEBT ANALYTICS');
    const t = texts(sl, 'C-16 issuers table');
    assert.deepEqual(t[0], [`Top ${t.length - 1} Issuers`, '% of debt']);
    assert.deepEqual(t.slice(1).map((r) => r[1]), ['40.00%', '30.00%', '20.00%', '2.00%', '1.50%', '1.00%', '0.50%']);
    assert.deepEqual(t.slice(-3).map((r) => r[0]), ['Lambda Issuer E Ltd.', 'Lambda Issuer F Ltd.', 'Lambda Issuer G Ltd.']);
    const c = sl.charts[0]!;
    assert.deepEqual([sl.charts.length, c.type], [1, 'doughnutChart']);
    assert.deepEqual([...c.categories].sort(), vm.ratings.rows.filter((r) => r.pct.display.text !== '0.00%').map((r) => r.label).sort());
    assert.deepEqual(sl.tables.map((x) => x.name).sort(), ['C-16 issuers table', 'C-16 kpi strip'], 'no credit-bucket table');
    assert.ok(!/together|Folded|Issuer|Family\.|Coverage/.test(footOf(sl)), footOf(sl));
    assert.equal(sl.notes, '');
    assertContentArea(sl);
    assertLint(sl);
    assert.ok(sl.xml.includes(MARKER));
    const byKey = new Map([...vm.ratings.rows, ...vm.issuers.rows, ...vm.issuers.foldedRows].map((r) => [r.pct.key, r.pct.display.text]));
    for (const f of result.figures.filter((x) => x.table !== 'key')) assert.equal(f.text, byKey.get(f.key), f.key);
  });

  test('through the engine: 60, 30, 8, 1.5, 0.5 lists five issuers, never "Other issuers under 2%"', async () => {
    const vm = withIssuers([60, 30, 8, 1.5, 0.5].map((p, k) => ({ key: `i${k}`, label: `Issuer ${String.fromCharCode(65 + k)} Ltd.`, cr: p / 100 })));
    assert.equal(vm.issuers.rows.at(-1)!.label, 'Other issuers under 2%', 'the view-model folds, as its screen shows');
    const t = texts((await draw(vm)).inv.slides[0]!, 'C-16 issuers table');
    assert.deepEqual(t.slice(1), [['Issuer A Ltd.', '60.00%'], ['Issuer B Ltd.', '30.00%'], ['Issuer C Ltd.', '8.00%'], ['Issuer D Ltd.', '1.50%'], ['Issuer E Ltd.', '0.50%']]);
  });

  test('500 small issuers: the twenty largest, one slide, a footnote of two lines, no list of names', async () => {
    const vm = withIssuers([{ key: 'big', label: 'Issuer Big Ltd.', cr: 0.7 }, ...Array.from({ length: 500 }, (_x, k) => ({ key: `s${k}`, label: `Small Issuer ${k + 1} Ltd.`, cr: 0.3 / 500 }))]);
    assert.equal(vm.issuers.foldedRows.length, 500);
    assert.equal(topIssuers(vm).length, TOP_LINES);
    const { inv } = await draw(vm);
    const sl = inv.slides[0]!;
    assert.equal(inv.slides.length, 1);
    assert.deepEqual([texts(sl, 'C-16 issuers table').length, texts(sl, 'C-16 issuers table')[1]![0]], [21, 'Issuer Big Ltd.']);
    assert.ok(cambria.lines(footOf(sl), 8, false, 931) <= 2 && !footOf(sl).includes('Small Issuer'));
    assertContentArea(sl);
  });

  test('a missing yield prints NA and says why, never 0', async () => {
    const vm = vmOf();
    const f = vm.ytm.figure;
    const missing = { ...f, value: { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: 'test' }, display: { text: MISSING_MARKER, marker: null, footnoteStatus: STATUS.NOT_AVAILABLE, negative: false }, notes: ['no-yield'] };
    const { inv } = await draw({ ...vm, ytm: { ...vm.ytm, figure: missing }, notes: [...vm.notes, { id: 'no-yield', text: 'Why a dash: no synthetic yield is given.' }] });
    assert.equal(kpisOf(inv.slides[0]!)[1], 'NA');
    assert.ok(footOf(inv.slides[0]!).includes('Why NA: no synthetic yield is given.'), footOf(inv.slides[0]!));
  });

  test('a rating below zero is no part of a ring: bars, every line with its figure', async () => {
    const vm = vmOf();
    const r0 = vm.ratings.rows[0]!;
    const neg = { ...r0, key: 'lt.debt.ratings.neg', label: 'Net current assets', pct: { ...r0.pct, key: 'lt.debt.ratings.neg.pct', shown: { ...r0.pct.shown, v: -1 } as never, value: { ...r0.pct.value, v: -1 } as never, display: { ...r0.pct.display, text: '-1.00%' } } };
    const c = (await draw({ ...vm, ratings: { ...vm.ratings, rows: [...vm.ratings.rows, neg] } })).inv.slides[0]!.charts[0]!;
    assert.equal(c.type, 'barChart');
    assert.ok(c.values.includes(-1));
  });

  test('the proposed portfolio: the same slide, "(PROPOSED)" in the title, a chart name of its own', async () => {
    const { inv } = await deckOf((pptx) => c16Renderer(vmOf(), 'Family', cambria, { title: '', lead: ['Synthetic lead sentence.'] } as never)(pptx, { id: 'C-16:post' } as never, { logo: null, previewMarker: MARKER } as never));
    const sl = inv.slides[0]!;
    assert.deepEqual([inv.slides.length, sl.shapes.find((o) => o.name === 'chrome title')!.text, sl.charts[0]!.name], [1, 'DEBT ANALYTICS (PROPOSED)', 'C-16 ratings chart proposed']);
    assert.ok(footOf(sl).startsWith('Synthetic lead sentence.'));
  });

  test('the basis sentence: the known part by value of the investments that hold debt, hybrid funds named, no amount; never "pure debt funds"', async () => {
    const vm = vmOf();
    const share = vm.coverage.share.display.text;
    const foot = async (x: DebtVM): Promise<string> => footOf((await draw(x)).inv.slides[0]!);
    const plain = await foot(vm);
    assert.ok(plain.includes(`Holdings are known for ${share} by value of the investments that hold debt, any hybrid fund included; the shares are of the debt in that part, and the source gives no date for it.`), plain);
    assert.doesNotMatch(plain, /pure debt fund|unknown|Crore|Lakh/);
    const text = '2 of 2 pure debt funds and 1 of 1 hybrid fund';
    const mixed = await foot({ ...vm, ytm: { ...vm.ytm, figure: vm.coverage.share, text }, modifiedDuration: { ...vm.modifiedDuration, figure: vm.coverage.share, text }, contributors: vm.contributors.map((c, i) => (i === 0 ? { ...c, provider: 'hybrid-vendor' as const } : c)) });
    assert.ok(mixed.includes('from 2 of 2 debt funds and 1 of 1 hybrid fund; the debt of hybrid funds is included.'), mixed);
    assert.doesNotMatch(mixed, /pure debt/);
    assert.ok(mixed.includes('the investments that hold debt, hybrid funds included; the shares'), mixed);
  });

  test('the ratings folded under 2% say "each": together they can be more than 2%', async () => {
    const vm = vmOf();
    assert.ok(vm.ratings.rows.length > 0);
    const r0 = vm.ratings.rows[0]!;
    const c = (await draw({ ...vm, ratings: { ...vm.ratings, rows: [r0, { ...r0, key: 'lt.debt.ratings.fold', kind: 'folded', label: underLabel('ratings', DEBT_OTHERS_THRESHOLD_PCT), pct: { ...r0.pct, key: 'lt.debt.ratings.fold.pct' } }] } })).inv.slides[0]!.charts[0]!;
    assert.deepEqual(c.categories, [r0.label, 'Other ratings (each under 2%)']);
  });

  // CR-0042: thirteen ratings, two of them gathered, the ones under 12% together 62% of the debt; amounts made up
  const MANY: Array<[string, number]> = [['AAA', 38], ['A1+', 11.7], ['SOV', 11.1], ['AA', 10.6], ['AA+', 9.4], ['AA-', 6.3], ['Cash & Equivalent', 3.2], ['Mutual Fund Units', 2.6], ['REITs & InvITs', 2.3], ['A+', 2.1], ['Unrated', 2.05], ['A', 0.4], ['A-', 0.25]];
  const withRatings = (rows: Array<[string, number]>): DebtVM => debtVM({ ...scope, debt: { ...scope.debt, ratings: buildSeries({
    dimension: 'rating', basis: 'debt-exposure', exposure: 1, amounts: rows.map(([label, pct], k) => ({ key: `r${k}`, label, cr: pct / 100 })), rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT },
    foldedLabel: underLabel('ratings', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not listed', prov: { sources: [], method: 'test' },
  }) } }, { ...opts, mfAsOn: MF_DATE });

  test('CR-0042: many small ratings: twelve parts, twelve colours, the gathered one its own; every label inside the chart, a share on each', async () => {
    for (const rows of [MANY, MANY.map(([l], i): [string, number] => [l, i < 9 ? 10.9 - i * 0.2 : i === 9 ? 5.8 : i === 10 ? 2.1 : 0.6])]) {
      const vm = withRatings(rows);
      const sl = (await draw(vm)).inv.slides[0]!;
      const c = sl.charts[0]!;
      assert.equal(c.type, 'doughnutChart');
      assert.equal(new Set(c.pointColours).size, c.categories.length, c.pointColours.join());
      assert.equal(c.pointColours[c.categories.indexOf('Other ratings (each under 2%)')], colour(CHART_OTHERS));
      const spots = ringLabels(c, sl.shapes.find((x) => x.name === 'C-16 ratings chart')!);
      assert.equal(spots.length, c.categories.length - c.values.filter((v) => (v as number) >= 12).length);
      for (const l of spots) {
        assert.ok(l.left >= 0 && l.right <= l.of, `"${l.text}" from ${l.left} to ${l.right} of ${l.of}`);
        assert.ok(l.text.endsWith(deckPct(l.share)), l.text);
        assert.ok(l.text === deckPct(l.share) || l.text === `${l.name} ${deckPct(l.share)}`, l.text);
      }
      // the column on the right: a line apart, and above the legend, whose columns PowerPoint makes as wide as the longest name
      const col = spots.filter((l) => l.right > l.of / 2).map((l) => l.y).sort((a, b) => a - b);
      col.forEach((y, k) => { if (k > 0) assert.ok(y - col[k - 1]! >= 12.9, `labels ${k - 1} and ${k}: ${y - col[k - 1]!}`); });
      const lines = Math.ceil(c.categories.length / Math.floor((spots[0]!.of * 0.9) / Math.max(...c.categories.map((x) => cambria.width(x, 10, false) + 18))));
      assert.ok(col.at(-1)! + 6 <= spots[0]!.h - lines * 18 && col[0]! >= 6, `from ${col[0]} to ${col.at(-1)} of ${spots[0]!.h}, ${lines} legend lines`);
      assert.ok(spots.filter((l) => l.text !== deckPct(l.share)).length >= spots.length - 3, 'nearly every label keeps its name');
    }
  });

  test('no debt look-through: no slide', () => {
    const vm = vmOf();
    const empty = { ...vm.buckets, rows: [], total: null };
    assert.equal(c16Included({ ...vm, buckets: empty, ratings: empty, issuers: empty }), false);
    assert.equal(c16Included(null), false);
  });
});
