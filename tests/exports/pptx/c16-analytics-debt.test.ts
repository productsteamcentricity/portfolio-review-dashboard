// covers: E-58 DA-16 BR-6.3 AC-07 AC-08
// C-16 debt analytics (A33, plan M4c). Known answers by hand:
//   AC-07 (tests/helpers/lookthrough-debt-book.ts, Lambda and Iota): issuers 40, 30, 20, 2.00 kept; 1.5 + 1 + 0.5 = 3.00%
//   folded with its note and its three components on the slide.
//   Ticket case: issuer lines 60, 30, 8, 1.5, 0.5: 1.5 and 0.5 are under 2% and fold into "Others 2.00%" with the note;
//   60, 30, 10: no fold, no note (AC-08). The fold is the engine's (the view-model's rows); the slide prints it as given.
//   A yield the view-model gives as missing prints the dash and its status in the footnote, never 0.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IOTA, LAMBDA, MF_DATE, debtScope } from '../../helpers/lookthrough-debt-book.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import { buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel } from '../../../app/src/engine/lookthrough/others-rule.ts';
import type { DebtVM, LtRow, LtTable } from '../../../app/src/views/lookthrough-vm.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { foldNoteText } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { c16Included, renderC16, C16_TITLE } from '../../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const { scope, opts } = debtScope([LAMBDA, IOTA]);
const vmOf = (): DebtVM => debtVM(scope, { ...opts, mfAsOn: MF_DATE });
const draw = (vm: DebtVM) => deckOf((pptx) => renderC16(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
type Inv = Awaited<ReturnType<typeof draw>>['inv'];
const cells = (inv: Inv): string[] => inv.slides.flatMap((s) => s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))));
const onSlideText = (inv: Inv): string => onSlide(inv);
const onSlide = (inv: Inv): string => inv.slides.flatMap((s) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-16 notes').map((o) => o.text)).join(' ');

/** An issuer table of the given shares (synthetic labels), folded as the engine folds under 2% when `fold` is given. */
function issuers(vm: DebtVM, kept: string[], fold: { pct: string; parts: string[] } | null): LtTable {
  const t0 = vm.issuers.rows[0]!;
  const line = (key: string, label: string, pct: string, kind: LtRow['kind']): LtRow => ({
    ...t0, key: `lt.debt.issuers.${key}`, label, kind, pct: { ...t0.pct, key: `lt.debt.issuers.${key}.pct`, display: { ...t0.pct.display, text: pct } }, cr: { ...t0.cr, key: `lt.debt.issuers.${key}.cr` },
  });
  const rows = kept.map((p, i) => line(`i${i}`, `Issuer ${String.fromCharCode(65 + i)} Ltd.`, p, 'component'));
  if (fold) rows.push(line('folded', 'Other issuers under 2%', fold.pct, 'folded'));
  return {
    ...vm.issuers, rows,
    foldNote: fold ? `Other issuers under 2%: ${fold.parts.length} issuers together, ${fold.pct}.` : null,
    foldedRows: fold ? fold.parts.map((p, i) => line(`f${i}`, `Small Issuer ${i + 1} Ltd.`, p, 'component')) : [],
  };
}

describe('C-16 debt analytics', () => {
  test('W-62b follow-up 3: fold notes read with right plurals: "209 companies", "1 issuer"', () => {
    assert.equal(foldNoteText('Other companies: 209 companys together, 5.00%.'), 'Other companies: 209 companies together, 5.00%.');
    assert.equal(foldNoteText('Other issuers under 2%: 1 issuer together, 1.50%.'), 'Other issuers under 2%: 1 issuer, 1.50%.');
    assert.equal(foldNoteText('Other issuers under 2%: 3 issuers together, 3.00%.'), 'Other issuers under 2%: 3 issuers together, 3.00%.');
  });

  test('AC-07: the folded issuer line, its note and its three components are on the slide', async () => {
    const vm = vmOf();
    assert.ok(c16Included(vm));
    const { inv } = await draw(vm);
    assert.ok(cells(inv).includes('3.00%'));
    const text = onSlide(inv);
    assert.ok(text.includes('Other issuers under 2%: 3 issuers together, 3.00%.'), text);
    for (const n of ['Lambda Issuer E Ltd. 1.50%', 'Lambda Issuer F Ltd. 1.00%', 'Lambda Issuer G Ltd. 0.50%']) assert.ok(text.includes(n), n);
  });

  test('ticket case, through the engine and the view-model: 60, 30, 8, 1.5, 0.5 -> "Other issuers under 2%" 2.00% with the note; 60, 30, 10 -> no fold, no note (AC-08)', async () => {
    // W-62b follow-up 6: the issuer series built by the engine's buildSeries (the debt rule: under 2%) over a debt exposure of
    // 1 Crore, put in the scope, then debtVM, then the slide.
    assert.equal(scope.debt.exposure.kind === 'value' && scope.debt.exposure.v, 1);
    const series = (shares: number[]) => buildSeries({
      dimension: 'issuer', basis: 'debt-exposure', exposure: 1, amounts: shares.map((p, k) => ({ key: `i${k}`, label: `Issuer ${String.fromCharCode(65 + k)} Ltd.`, cr: p / 100 })),
      rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT }, foldedLabel: underLabel('issuers', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not listed', prov: { sources: [], method: 'test' },
    });
    const vmFor = (shares: number[]): DebtVM => debtVM({ ...scope, debt: { ...scope.debt, issuers: series(shares) } }, { ...opts, mfAsOn: MF_DATE });
    const v1 = vmFor([60, 30, 8, 1.5, 0.5]);
    assert.deepEqual(v1.issuers.rows.map((r) => [r.label, r.pct.display.text]), [['Issuer A Ltd.', '60.00%'], ['Issuer B Ltd.', '30.00%'], ['Issuer C Ltd.', '8.00%'], ['Other issuers under 2%', '2.00%']]);
    const folded = await draw(v1);
    assert.ok(cells(folded.inv).includes('Other issuers under 2%') && cells(folded.inv).includes('2.00%'));
    assert.ok(onSlide(folded.inv).includes('Other issuers under 2%: 2 issuers together, 2.00%.'), onSlide(folded.inv));
    assert.ok(onSlide(folded.inv).includes('Folded: Issuer D Ltd. 1.50%; Issuer E Ltd. 0.50%.'), 'a short list is printed in full on the slide');
    const v2 = vmFor([60, 30, 10]);
    assert.equal(v2.issuers.foldNote, null);
    assert.equal(v2.ratings.foldNote, null);
    const none = await draw(v2);
    assert.ok(!cells(none.inv).some((t) => /under 2%/.test(t)));
    // (The Q-47 note "Folding lines under 2% ... is a default" stays: it names the rule, not a fold.)
    assert.ok(!/together, |Folded: /.test(onSlide(none.inv)));
  });

  test('a missing yield prints the dash and its status on the slide, never 0', async () => {
    const vm = vmOf();
    const f = vm.ytm.figure;
    const missing = { ...f, value: { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: 'test' }, display: { text: MISSING_MARKER, marker: null, footnoteStatus: STATUS.NOT_AVAILABLE, negative: false } };
    const { inv } = await draw({ ...vm, ytm: { ...vm.ytm, figure: missing } });
    const key = inv.slides[0]!.tables.find((t) => t.name === 'C-16 key table')!;
    assert.equal(key.rows[2]!.cells[1]!.text, MISSING_MARKER);
    assert.match(onSlide(inv), /A dash marks a figure that is missing/);
  });

  test('every slide: marker, title, content area, text rules; scope, date, coverage and the basis of yield and duration on the slide', async () => {
    const vm = vmOf();
    const { inv, result } = await draw(vm);
    assert.equal(inv.slides.length, result.pages);
    for (const s of inv.slides) {
      assert.ok(s.xml.includes(MARKER));
      assert.ok(s.shapes.some((o) => o.name === 'chrome title' && o.text.toUpperCase().startsWith(C16_TITLE.toUpperCase())));
      assertContentArea(s);
      assertLint(s);
      const t = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-16 notes').map((o) => o.text).join(' ');
      for (const x of ['Family.', `${vm.asOn}.`, `Coverage: ${vm.coverage.text}.`, `Yield: ${vm.ytm.basis}`, `Duration: ${vm.modifiedDuration.basis}`]) assert.ok(t.includes(x), `${x} on slide ${s.index}`);
    }
    // The lines beside the buckets are table lines of the bucket table, never in the three-bucket table.
    const credit = inv.slides.flatMap((s) => s.tables).find((t) => t.name === 'C-16 bucketsOfCredit table')!;
    assert.equal(credit.rows.length, 1 + vm.bucketsOfCredit.length);
  });

  test('W-62b follow-up 5: 500 folded issuers: the notes box keeps to its room, no table overlaps it, the long list goes to the slide notes', async () => {
    const vm = vmOf();
    const parts = Array.from({ length: 500 }, (_x, i) => `${(0.01 + i / 100000).toFixed(2)}%`);
    const { inv } = await draw({ ...vm, issuers: issuers(vm, ['60.00%', '30.00%'], { pct: '8.00%', parts }) });
    for (const s of inv.slides) {
      assertContentArea(s);
      const box = s.shapes.find((o) => o.name === 'C-16 notes');
      if (!box) continue;
      for (const t of s.tables) assert.ok(t.y + t.h <= box.y + 0.05, `slide ${s.index}: ${t.name} ends at ${t.y + t.h}, the notes box starts at ${box.y}`);
    }
    const onSlide = onSlideText(inv);
    assert.ok(onSlide.includes('Other issuers under 2%: 500 issuers together, 8.00%.'), 'the fold note itself stays on the slide');
    assert.ok(inv.slides.some((s) => s.notes.includes('Folded: Small Issuer 1 Ltd.')), 'the list of 500 is in the slide notes');
  });

  test('W-62c (a): 500 folded issuers through the engine and a missing yield: the dash, its reason and both default marks stay; the names go behind a pointer', async () => {
    const amounts = [{ key: 'big', label: 'Issuer Big Ltd.', cr: 0.7 }, ...Array.from({ length: 500 }, (_x, k) => ({ key: `s${k}`, label: `Small Issuer ${k + 1} Ltd.`, cr: 0.3 / 500 }))];
    const series = buildSeries({ dimension: 'issuer', basis: 'debt-exposure', exposure: 1, amounts, rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT }, foldedLabel: underLabel('issuers', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Not listed', prov: { sources: [], method: 'test' } });
    const vm = debtVM({ ...scope, debt: { ...scope.debt, issuers: series } }, { ...opts, mfAsOn: MF_DATE });
    assert.equal(vm.ytm.figure.display.text, MISSING_MARKER, 'the case has a missing yield');
    assert.equal(vm.issuers.foldedRows.length, 500);
    const { inv } = await draw(vm);
    const text = onSlide(inv);
    for (const t of ['A dash marks a figure that is missing', 'Why a dash: No pure debt or hybrid mutual fund of the scope has a yield to maturity',
      'The three credit buckets and the lines beside them are a default, not yet confirmed by the owner.',
      'Folding lines under 2% of the debt exposure is a default, not yet confirmed by the owner.',
      'Other issuers under 2%: 500 issuers together, 30.00%.', 'The names of the 500 issuers in "Other issuers under 2%" are in the notes under this slide.',
      'Family.', `Coverage: ${vm.coverage.text}.`, 'Each bar runs from 0 to 100%']) assert.ok(text.includes(t), `on the slide: ${t}`);
    assert.ok(!text.includes('Small Issuer 1 Ltd.'), 'the names are not on the slide');
    assert.ok(inv.slides.some((s) => s.notes.includes('Folded: Small Issuer 1 Ltd.')), 'the names are in the notes under the slide');
    assert.ok(cells(inv).includes('Other issuers under 2%') && cells(inv).includes('30.00%'), 'the Others line stays');
    for (const s of inv.slides) {
      assertContentArea(s);
      const box = s.shapes.find((o) => o.name === 'C-16 notes');
      if (box) for (const t of s.tables) assert.ok(t.y + t.h <= box.y + 0.05, `slide ${s.index}: ${t.name} overlaps the notes box`);
    }
  });

  test('W-62c: protected notes larger than the cap: the cap yields, the tables continue on a further page, nothing overlaps', async () => {
    const vm = vmOf();
    const extra = Array.from({ length: 14 }, (_x, k) => ({ id: `long-${k}`, text: `Synthetic protected note ${k}: it explains the debt exposure figure and must stay on the slide whatever its length, as the rule says.` }));
    const v2: DebtVM = { ...vm, exposure: { ...vm.exposure, notes: [...vm.exposure.notes, ...extra.map((e) => e.id)] }, notes: [...vm.notes, ...extra] };
    const { inv } = await draw(v2);
    const first = inv.slides[0]!;
    const t = first.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-16 notes').map((o) => o.text).join(' ');
    for (const e of extra) assert.ok(t.includes(e.text), e.id);
    for (const s of inv.slides) {
      assertContentArea(s);
      const box = s.shapes.find((o) => o.name === 'C-16 notes');
      if (box) for (const tb of s.tables) assert.ok(tb.y + tb.h <= box.y + 0.05, `slide ${s.index}: ${tb.name} overlaps the notes box`);
    }
  });

  test('no debt look-through: no slide', () => {
    const vm = vmOf();
    const empty = { ...vm.buckets, rows: [], total: null };
    assert.equal(c16Included({ ...vm, buckets: empty, ratings: empty, issuers: empty }), false);
    assert.equal(c16Included(null), false);
  });
});
