// covers: E-58 DA-16 BR-6.3 AC-07 AC-08
// C-16 debt analytics on one slide (CR-0038). Known answers by hand:
//   AC-07 (tests/helpers/lookthrough-debt-book.ts, Lambda and Iota): issuers 40, 30, 20, 2.00, 1.50, 1.00, 0.50, each by name: the
//   table is the largest lines and never the engine's fold; the ratings keep the engine's fold line under 2%.
//   A yield the view-model gives as missing prints NA and its reason in the footnote, never 0.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IOTA, LAMBDA, MF_DATE, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import { buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel } from '../../../app/src/engine/lookthrough/others-rule.ts';
import type { DebtVM } from '../../../app/src/views/lookthrough-vm.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { foldNoteText, TOP_LINES } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { c16Included, c16Renderer, renderC16, topIssuers } from '../../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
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

describe('C-16 debt analytics', () => {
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

  test('no debt look-through: no slide', () => {
    const vm = vmOf();
    const empty = { ...vm.buckets, rows: [], total: null };
    assert.equal(c16Included({ ...vm, buckets: empty, ratings: empty, issuers: empty }), false);
    assert.equal(c16Included(null), false);
  });
});
