// covers: E-58 DA-16 BR-6.3 AC-07 AC-08
// C-16 debt analytics on one slide (CR-0038; laid out again by CR-0054). Known answers by hand:
//   AC-07 (tests/helpers/lookthrough-debt-book.ts, Lambda and Iota): issuers 40, 30, 20, 2.00, 1.50, 1.00, 0.50, each by name: the
//   table is the largest lines and never the engine's fold; the ratings are section 4's rating groups, a fixed colour to each (CR-0054).
//   A yield the view-model gives as missing prints NA and its reason in the footnote, never 0.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IOTA, LAMBDA, MF_DATE, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import { GROUP_ORDER, NOT_RATINGS, UNMAPPED_GROUP } from '../../../app/src/engine/lookthrough/ratings.ts';
import { buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel } from '../../../app/src/engine/lookthrough/others-rule.ts';
import type { DebtVM } from '../../../app/src/views/lookthrough-vm.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { debtAnalyticsSheet } from '../../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { LT_SHEET_HEADERS } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { foldNoteText, TOP_LINES } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { c16Included, c16Renderer, ratingRows, renderC16, topIssuers, topTypes, TOP_TYPES } from '../../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { deckPct } from '../../../app/src/exports/pptx/deck-format.ts';
import { CREDIT_ORDER, creditColour } from '../../../app/src/views/credit-colours.ts';
import { chartFaults, legendOf } from '../../helpers/credit-chart.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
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

/** The rating groups of a debt of 1 Crore, through the engine's own series. */
const withGroups = (rows: Array<[string, number]>): DebtVM => debtVM({ ...scope, debt: { ...scope.debt, ratingGroups: buildSeries({
  dimension: 'rating-group', basis: 'debt-exposure', exposure: 1, amounts: rows.map(([label, pct]) => ({ key: label, label, cr: pct / 100 })), order: GROUP_ORDER, rule: { kind: 'none' },
  restLabel: 'Not classified by the source', prov: { sources: [], method: 'test' },
}) } }, { ...opts, mfAsOn: MF_DATE });
const withTypes = (rows: Array<[string, number]>): DebtVM => debtVM({ ...scope, debt: { ...scope.debt, sectors: buildSeries({
  dimension: 'debt-sector', basis: 'debt-exposure', exposure: 1, amounts: rows.map(([label, pct]) => ({ key: label, label, cr: pct / 100 })), rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT },
  foldedLabel: underLabel('sectors', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not classified by the source', prov: { sources: [], method: 'test' },
}) } }, { ...opts, mfAsOn: MF_DATE });
const ringOf = (sl: Slide) => sl.charts.find((c) => c.name.startsWith('C-16 ratings chart'))!;
const barsOf = (sl: Slide) => sl.charts.find((c) => c.name.startsWith('C-16 types chart'))!;

/** Three books with different ratings, amounts made up; the third is the first the other way round with two more. */
const BOOKS: ReadonlyArray<Array<[string, number]>> = [
  [['SOV', 21.37], ['AAA/A1+', 46.18], ['AA+', 13.97], ['AA & Below', 9.48], ['Cash & Equivalents', 9]],
  [['AAA/A1+', 71.13], ['UNRATED', 12.62], [NOT_RATINGS, 4.27], ['Cash & Equivalents', 11.98]],
  [[UNMAPPED_GROUP, 3.5], ['Cash & Equivalents', 6.5], ['UNRATED', 2.75], ['AA & Below', 17.25], ['AA+', 20], ['AAA/A1+', 15], ['SOV', 35]],
];

describe('C-16 debt analytics', () => {
  test('CR-0054: three books of different ratings: each category in its own colour, the best credit first, the legend a line to each with its share', async () => {
    const seen = new Map<string, Set<string>>();
    for (const rows of BOOKS) {
      const vm = withGroups(rows);
      const sl = (await draw(vm)).inv.slides[0]!;
      const c = ringOf(sl);
      assert.equal(c.type, 'doughnutChart');
      assert.deepEqual(chartFaults(c), []);
      const lines = legendOf(c);
      const said: Record<string, string> = { UNRATED: 'Unrated', [UNMAPPED_GROUP]: 'Other ratings' };
      const want = CREDIT_ORDER.filter((g) => rows.some(([l]) => l === g)).map((g) => [said[g] ?? g, deckPct(rows.find(([l]) => l === g)![1])]);
      assert.deepEqual(lines.map((l) => [l.name, l.share]), want);
      assert.equal(lines.reduce((n, l) => n + Number(l.share.replace('%', '')), 0).toFixed(2), '100.00', 'the lines add up as printed');
      lines.forEach((l, i) => seen.set(l.name, (seen.get(l.name) ?? new Set()).add(c.pointColours[i]!)));
      assert.ok(c.legend && /<c:legendPos val="r"\/><c:layout><c:manualLayout>/.test(c.xml), 'the legend at the right');
      assert.equal(c.labels.filter((l) => l.text).length, 0, 'nothing on a slice');
      assertContentArea(sl);
      assertLint(sl);
    }
    for (const [name, colours] of seen) assert.equal(colours.size, 1, name);
    assert.equal(new Set([...seen.values()].flatMap((s) => [...s])).size, seen.size, 'no two share one');
    assert.equal(seen.size, 8);
  });

  test('CR-0054, seeded: two slices changed about keep their colours; colours by place, a legend that says another share and a lost line are found', async () => {
    const swap = (rows: Array<[string, number]>): Array<[string, number]> => rows.map(([l, v], i): [string, number] => [l, i === 0 ? rows[1]![1] : i === 1 ? rows[0]![1] : v]);
    const [a, b] = [ringOf((await draw(withGroups(BOOKS[0]!))).inv.slides[0]!), ringOf((await draw(withGroups(swap(BOOKS[0]!)))).inv.slides[0]!)];
    assert.notDeepEqual(a.values, b.values);
    assert.deepEqual(a.pointColours, b.pointColours);
    const turned = { ...a, pointColours: [a.pointColours[1]!, a.pointColours[0]!, ...a.pointColours.slice(2)] };
    assert.deepEqual(chartFaults(turned).map((x) => x.split(':')[0]), ['SOV', 'AAA/A1+']);
    assert.match(chartFaults({ ...a, categories: a.categories.map((k) => k.replace('21.37%', '21.38%')) }).join(), /SOV: the legend says 21\.38%, the slice is 21\.37%/);
    assert.match(chartFaults({ ...a, categories: [a.categories[1]!, a.categories[0]!, ...a.categories.slice(2)], values: [a.values[1]!, a.values[0]!, ...a.values.slice(2)], pointColours: turned.pointColours }).join(), /out of the order of credit quality/);
    assert.match(chartFaults({ ...a, categories: a.categories.slice(1), values: a.values.slice(1), pointColours: a.pointColours.slice(1) }).join(), /add up to 78\.63%/);
  });

  test('CR-0054: shares that round to 99.99% are printed as they are, and the footnote says so', async () => {
    const vm = withGroups([['SOV', 33.334], ['AAA/A1+', 33.333], ['AA+', 33.333]]);
    const sl = (await draw(vm)).inv.slides[0]!;
    assert.deepEqual(legendOf(ringOf(sl)).map((l) => l.share), ['33.33%', '33.33%', '33.33%']);
    assert.ok(footOf(sl).includes('The rating shares are rounded one by one and add up to 99.99%.'), footOf(sl));
    assert.ok(!footOf((await draw(withGroups(BOOKS[0]!))).inv.slides[0]!).includes('rounded one by one'));
  });

  test('CR-0040: a part that prints as 0.00% is in neither the ring nor its legend', () => {
    assert.deepEqual(ratingRows(withGroups([['SOV', 60], ['AAA/A1+', 39.996], [NOT_RATINGS, 0.004]])).map((r) => r.label), ['SOV', 'AAA/A1+']);
  });

  test('CR-0054: the largest issuer types by name, the folded ones too; the headings of the source that are no type stand last and the footnote names them', async () => {
    const vm = withTypes([['Others', 30], ['G-Sec', 25], ['Finance', 20], ['Bank', 14], ['Miscellaneous', 5], ['Power', 3], ['Telecom', 1.7], ['Realty', 1.3]]);
    assert.ok(vm.sectors.rows.some((r) => r.kind === 'folded'));
    const sl = (await draw(vm)).inv.slides[0]!;
    assert.equal(barsOf(sl).type, 'barChart');
    assert.deepEqual(barsOf(sl).categories, ['G-Sec', 'Finance', 'Bank', 'Power', 'Telecom', 'Realty', 'Others', 'Miscellaneous']);
    assert.deepEqual(barsOf(sl).values.map((v) => Number((v as number).toFixed(6))), [25, 20, 14, 3, 1.7, 1.3, 30, 5]);
    assert.ok(footOf(sl).includes('"Others" and "Miscellaneous" are headings of the source.'), footOf(sl));
    const many = topTypes(withTypes(Array.from({ length: 16 }, (_x, i): [string, number] => [i === 0 ? 'Others' : `Type ${i}`, 6.25])));
    assert.deepEqual([many.rows.length, many.rows.at(-1)!.label], [TOP_TYPES, 'Others']);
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
    assert.deepEqual(sl.charts.map((x) => [x.name, x.type]), [['C-16 types chart', 'barChart'], ['C-16 ratings chart', 'doughnutChart']]);
    assert.deepEqual(chartFaults(ringOf(sl)), []);
    // D382: the legend's shares are the screen's and the workbook's, to the printed digit, and are not forced to 100.00%
    const legend = legendOf(ringOf(sl));
    assert.deepEqual(legend.map((l) => l.share), ratingRows(vm).map((r) => r.pct.display.text), 'the shares of section 4');
    const sheet = debtAnalyticsSheet({ result: { scopes: [{ ...scope, basis: { ...scope.basis, scope: { kind: 'family' } } }] } as never, error: null }, (id) => id);
    const cells = sheet.rows.map((r) => r.map((c) => (c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v)));
    const pctAt = sheet.columns.findIndex((c) => c.header === LT_SHEET_HEADERS.pct);
    for (const l of legend) assert.equal(deckPct(cells.find((r) => r.includes('Rating group') && r.includes(l.group))![pctAt] as number), l.share, `${l.name} in the workbook`);
    assert.ok(Math.abs(legend.reduce((n, l) => n + Number(l.share.slice(0, -1)), 0) - 100) <= 0.0201);
    assert.deepEqual(sl.tables.map((x) => x.name).sort(), ['C-16 issuers table', 'C-16 kpi strip'], 'no credit-bucket table');
    assert.ok(!/together|Folded|Issuer|Family\.|Coverage/.test(footOf(sl)), footOf(sl));
    assert.equal(sl.notes, '');
    assertContentArea(sl);
    assertLint(sl);
    assert.ok(sl.xml.includes(MARKER));
    const byKey = new Map([...vm.ratingGroups.rows, ...vm.sectors.rows, ...vm.sectors.foldedRows, ...vm.issuers.rows, ...vm.issuers.foldedRows].map((r) => [r.pct.key, r.pct.display.text]));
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
    const r0 = vm.ratingGroups.rows[0]!;
    const neg = { ...r0, key: 'lt.debt.ratings.neg', label: 'Net current assets', pct: { ...r0.pct, key: 'lt.debt.ratings.neg.pct', shown: { ...r0.pct.shown, v: -1 } as never, value: { ...r0.pct.value, v: -1 } as never, display: { ...r0.pct.display, text: '-1.00%' } } };
    const c = ringOf((await draw({ ...vm, ratingGroups: { ...vm.ratingGroups, rows: [...vm.ratingGroups.rows, neg] } })).inv.slides[0]!);
    const known = c.categories.map((k, i) => [k, c.pointColours[i]] as const).filter(([k]) => k !== 'Net current assets');
    assert.ok(known.length >= 1);
    for (const [k, hex] of known) assert.equal(hex, creditColour(k)!.slice(1), `${k}: the bar has the slice's colour`);
    const groups = withGroups(BOOKS[2]!);
    const below = { ...groups, ratingGroups: { ...groups.ratingGroups, rows: groups.ratingGroups.rows.map((r) => (r.label === 'Cash & Equivalents' ? { ...r, pct: { ...r.pct, shown: { ...r.pct.shown, v: -6.5 } as never, value: { ...r.pct.value, v: -6.5 } as never } } : r)) } };
    const bars = ringOf((await draw(below)).inv.slides[0]!);
    assert.deepEqual([bars.type, bars.pointColours], ['barChart', ringOf((await draw(groups)).inv.slides[0]!).pointColours], 'bar for slice, the negative one too');
    assert.equal(c.type, 'barChart');
    assert.ok(c.values.includes(-1));
  });

  test('the proposed portfolio: the same slide, "(PROPOSED)" in the title, a chart name of its own', async () => {
    const { inv } = await deckOf((pptx) => c16Renderer(vmOf(), 'Family', cambria, { title: '', lead: ['Synthetic lead sentence.'] } as never)(pptx, { id: 'C-16:post' } as never, { logo: null, previewMarker: MARKER } as never));
    const sl = inv.slides[0]!;
    assert.deepEqual([inv.slides.length, sl.shapes.find((o) => o.name === 'chrome title')!.text, ...sl.charts.map((c) => c.name)], [1, 'DEBT ANALYTICS (PROPOSED)', 'C-16 types chart proposed', 'C-16 ratings chart proposed']);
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

  test('CR-0054: bonds held directly are in the issuers alone: the headings of both charts, the table\'s and the footnote say so; without one, no word of it', async () => {
    const vm = vmOf();
    const words = (sl: Slide): string[] => [...sl.shapes.filter((x) => / label$/.test(x.name)).map((x) => x.text), texts(sl, 'C-16 issuers table')[0]![0]!];
    assert.equal(vm.directBonds, null);
    assert.deepEqual(words((await draw(vm)).inv.slides[0]!), ['Top Issuer Types (% of debt)', 'Credit Rating Distribution (% of debt)', 'Top 7 Issuers']);
    const why = 'The issuer shares are of a larger total, with 2 bonds held directly.';
    const sl = (await draw({ ...vm, directBonds: why })).inv.slides[0]!;
    assert.deepEqual(words(sl), ['Top Issuer Types (% of debt, direct bonds left out)', 'Credit Rating Distribution (% of debt, direct bonds left out)', 'Top 7 Issuers, direct bonds included']);
    assert.ok(footOf(sl).includes(why), footOf(sl)); // the view-model's sentence, with the reason in it (CR-0068)
    assertContentArea(sl);
  });

  test('no debt look-through: no slide', () => {
    const vm = vmOf();
    const empty = { ...vm.buckets, rows: [], total: null };
    assert.equal(c16Included({ ...vm, buckets: empty, ratings: empty, ratingGroups: empty, issuers: empty }), false);
    assert.equal(c16Included(null), false);
  });
});
