// covers: U-71 E-141 E-151 E-153 E-156 D-036
// CR-0069 (W-297): what section 1 says of a capital gains report (app/src/views/cg-slot.ts) and the sales it counts
// (engine/tax/sales-check.ts reportSales). The counts and sums are worked by hand from the synthetic statements' case list
// (tests/fixtures/make-cg-statements.ts), never from the code under test.
//
// cg-statement by hand: its 25 rows are 11 sales (one investor, one scheme, one date each):
//   A Flexi 31 Mar 2025; A Flexi 1 Apr 2025; A Bond 31 Mar 2026; A Large 1 Apr 2026; B Liquid 30 Jun 2025; B Flexi 14 Aug 2024
//   (one row written twice); A ELSS 15 Sep 2025 (two rows written three times); B Bond 20 Nov 2023 (one row four times);
//   A Large 2 Dec 2024 (three rows, one of them twice); A Flexi 10 Oct 2025 (two rows, 40 and 60 units); B Liquid 2 Feb 2026
//   (one row twice). So A has 7 and B 4; FY 2023-24 has 1, FY 2024-25 has 3, FY 2025-26 has 6 and Tax year 2026-27 has 1.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { isLoadedCg, loadCgFile, type LoadedCgFile } from '../../../app/src/ingest/load-cg.ts';
import type { CgOptions } from '../../../app/src/ingest/capital-gains.ts';
import { reportSales, reportYears } from '../../../app/src/engine/tax/sales-check.ts';
import {
  buildCgImportVM, canAcceptCg, CG_SLOT_HELP, CG_SLOT_TITLE, CG_WAITING, cgSlotView, reportWords, type CgImportVM, type CgSlotInput,
} from '../../../app/src/views/cg-slot.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { cgFixtures, CLIENT_A, CLIENT_B, panToken } from '../../fixtures/make-cg-statements.ts';
import { NOW, REVIEW } from '../../fixtures/make-cg-tax-lots.ts';

const xlsx = loadSheetJS();
const files = new Map(cgFixtures(xlsx).map((f) => [f.id, f.bytes]));
const AS_ON = ymdToDay(2026, 9, 30)!;
function load(id: string, extra: Partial<CgOptions> = {}): LoadedCgFile {
  const out = loadCgFile(files.get(id)!, `${id}.xlsx`, xlsx, { review: REVIEW, now: NOW, ...extra });
  assert.ok(isLoadedCg(out), JSON.stringify(out));
  return out;
}
const vmOf = (id: string, extra: Partial<CgOptions> = {}): CgImportVM => buildCgImportVM(load(id, extra), { asOnDay: AS_ON });
const near = (a: number | null, b: number): void => { assert.ok(a !== null && Math.abs(a - b) < 1e-6, `${a} is not ${b}`); };

describe('one sale is one investor, one scheme and one date', () => {
  const sales = reportSales(load('cg-statement').cg);
  test('25 rows are 11 sales, in the order of the file; the years, newest first', () => {
    assert.equal(sales.length, 11);
    assert.deepEqual([sales.filter((s) => s.investor === CLIENT_A).length, sales.filter((s) => s.investor === CLIENT_B).length], [7, 4]);
    assert.equal(sales.reduce((a, s) => a + s.figures.rows, 0), 25);
    assert.deepEqual(reportYears(sales).map((y) => [y.label, y.sales]), [['Tax year 2026-27', 1], ['FY 2025-26', 6], ['FY 2024-25', 3], ['FY 2023-24', 1]]);
  });
  test('several lots of one sale are one sale: 40 + 60 units at 88 are 100 units, Rs 8,800, cost 6,500, gain 2,300', () => {
    const s = sales.find((x) => x.day === ymdToDay(2025, 10, 10))!;
    assert.deepEqual([s.figures.rows, s.figures.units, s.figures.amount, s.figures.cost, s.figures.gain, s.once], [2, 100, 8800, 6500, 2300, null]);
  });
  test('an open question about repeated rows gives both readings, nothing chosen', () => {
    // One X row: 120 x 98.5 = 11,820 less 120 x 45 = 5,400; one Y row: 80 x 98.5 = 7,880 less 80 x 44.2 = 3,536. Three of each.
    const s = sales.find((x) => x.scheme.includes('ELSS'))!;
    assert.deepEqual([s.figures.rows, s.once?.rows], [6, 2]);
    near(s.figures.units, 600); near(s.figures.amount, 59100); near(s.figures.cost, 26808); near(s.figures.gain, 32292);
    near(s.once!.units, 200); near(s.once!.amount, 19700); near(s.once!.cost, 8936); near(s.once!.gain, 10764);
  });
  test('answered "once", the repeated rows are out and the sale has one reading; answered "as stated", every row counts', () => {
    const once = reportSales(load('cg-statement', { repeatAnswers: { all: 'once' } }).cg);
    assert.equal(once.length, 11, 'the number of sales does not change');
    const s = once.find((x) => x.scheme.includes('ELSS'))!;
    assert.deepEqual([s.figures.rows, s.repeatsLeftOut, s.once], [2, 4, null]);
    near(s.figures.units, 200);
    const all = reportSales(load('cg-statement', { repeatAnswers: { all: 'as-stated' } }).cg).find((x) => x.scheme.includes('ELSS'))!;
    assert.deepEqual([all.figures.rows, all.repeatsLeftOut, all.once], [6, 0, null]);
    near(all.figures.units, 600);
  });
  test('a figure a row does not state is not known, never a partial sum', () => {
    // cg-statement-bad-cells: the row whose Invested Value is text, and the row whose Sale Unit is blank, share a sale date and scheme.
    const s = reportSales(load('cg-statement-bad-cells').cg).find((x) => x.investor === CLIENT_A && x.day === ymdToDay(2025, 6, 2))!;
    assert.deepEqual([s.figures.units, s.figures.cost, s.figures.gain], [null, null, null]);
    assert.ok(s.figures.amount !== null);
  });
});

describe('what the read found, in plain words', () => {
  const vm = vmOf('cg-statement');
  test('the sales, the investors and the years', () => {
    assert.equal(vm.lead, 'Read: 11 sales in 25 rows, for 2 investors, in FY 2023-24, FY 2024-25, FY 2025-26 and Tax year 2026-27.');
    assert.deepEqual(vm.investors, [`${CLIENT_A}: 7 sales.`, `${CLIENT_B}: 4 sales.`]);
    assert.deepEqual(vm.years, ['Tax year 2026-27: 1 sale.', 'FY 2025-26: 6 sales.', 'FY 2024-25: 3 sales.', 'FY 2023-24: 1 sale.']);
    assert.equal(vm.later, null, 'no sale after 30 Sep 2026');
  });
  test('the rows agree with the report\'s own totals: the columns by the report\'s headings, an all-zero one not named', () => {
    assert.deepEqual(vm.totals, { tone: 'ok', text: 'The rows agree with the report’s own totals (row 27) in "Sell Amount", "Invested Value", "Realized G/L", "LTCG G/L" and "STCG G/L".' });
  });
  test('what was left out and why, the PAN among it; no PAN-shaped text anywhere', () => {
    // the blank row under the totals row belongs to the text below it (the reader counts it there)
    assert.deepEqual(vm.leftOut, ['The text below the last sale.', 'The PAN of each investor: removed as the file was read, and not kept.']);
    const all = JSON.stringify(vm);
    for (const n of [1, 2, 3, 7]) assert.ok(!all.includes(panToken(n)), 'no PAN');
    assert.ok(!/[A-Za-z]{5}\d{4}[A-Za-z]/.test(all));
  });
  test('the repeated rows: a question for each of the five sales; the reader\'s own line about them is not said twice', () => {
    assert.equal(vm.questions.length, 5);
    assert.equal(vm.open, 5);
    const q = vm.questions.find((x) => x.title.includes('ELSS'))!;
    assert.equal(q.title, 'Sample ELSS Tax Saver Fund - Regular Plan - Growth, Sample Client A, sold on 15 Sep 2025');
    assert.equal(q.text, 'The report writes this sale in 6 rows; 4 rows repeat an earlier row exactly (the whole sale is written more than once). Count every row as stated, or each repeated row once?');
    assert.deepEqual([q.answer, q.evidence], [null, null]);
    const part = vm.questions.find((x) => x.title.includes('Large Cap'))!;
    assert.match(part.text, /in 4 rows; 1 row repeats an earlier row exactly\. Count/);
    assert.ok(!vm.issues.some((i) => /repeated rows/.test(i.message)));
    const answered = vmOf('cg-statement', { repeatAnswers: { all: 'once' } });
    assert.equal(answered.open, 0);
    assert.ok(answered.questions.every((x) => x.answer === 'once'));
    // 1 + 4 + 3 + 1 + 1 repeats
    assert.ok(answered.leftOut.includes('10 repeated rows, as you count them once.'), answered.leftOut.join(' | '));
  });
  test('a total that differs is said with both sums and the difference: Rs 100.00 too high in the report', () => {
    const v = vmOf('cg-statement-footer-mismatch');
    assert.equal(v.totals.tone, 'warn');
    assert.match(v.totals.text, /^The rows do not add up to the report’s own totals \(row \d+\)\. "Sell Amount": the rows add up to Rs [\d,]+\.\d\d, the report’s total is Rs [\d,]+\.\d\d, a difference of Rs 100\.00\. They agree in "Invested Value", "Realized G\/L", "LTCG G\/L" and "STCG G\/L"\.$/);
    assert.ok(v.leftOut.some((t) => /^1 row holds amounts but no sale date \(row 27\): not a sale that can be placed in a year\.$/.test(t)), v.leftOut.join(' | '));
    assert.ok(v.leftOut.some((t) => /^1 row is a subtotal \(row 28\)\.$/.test(t)), v.leftOut.join(' | '));
  });
  test('no totals row is said; a sale after the review\'s date is said; an investor outside the review is shown apart', () => {
    const v = vmOf('cg-statement-bad-cells');
    assert.deepEqual(v.totals, { tone: 'none', text: 'The report has no totals row, so its rows cannot be checked against its own total.' });
    assert.equal(v.later, '1 sale is dated after 30 Sep 2026, the date of this review, and is left out of every figure.');
    assert.ok(v.investors.includes('Other Client Z: 1 sale; not an investor of this review, shown apart and never added to the family.'), v.investors.join(' | '));
    assert.ok(v.investors.some((t) => /give the investor that name under Review inputs and load the report again/.test(t)));
    assert.ok(!v.issues.some((i) => /match no client/.test(i.message)), 'said once, in the line of the investor');
    assert.ok(v.leftOut.some((t) => /^1 blank row and 1 repeated header row\.$/.test(t)), v.leftOut.join(' | '));
  });
  test('a report with none of the review\u2019s investors still says that it may belong to another family', () => {
    const v = vmOf('cg-statement', { review: { clients: [], familyLabel: null } });
    const said = v.issues.filter((i) => i.severity === 'High');
    assert.deepEqual(said.length, 1);
    assert.match(said[0]!.message, /the report may belong to another family/);
  });
  test('the screen says "report", never the reader\'s "statement"; no em or en dash; no internal code', () => {
    for (const id of ['cg-statement', 'cg-statement-bad-cells', 'cg-statement-footer-mismatch', 'cg-statement-pan-persons', 'cg-statement-reordered']) {
      const v = vmOf(id);
      const text = [v.lead, ...v.investors, ...v.years, ...v.leftOut, v.totals.text, v.later ?? '', ...v.questions.flatMap((q) => [q.title, q.text]), ...v.issues.map((i) => i.message)].join('\n');
      assert.doesNotMatch(text, /[–—]/, id);
      assert.doesNotMatch(text, /\bstatement\b/i, id);
      assert.doesNotMatch(text, /\((?:Q|PD|KI|OD|D|E|U)-\d+\)/, id);
    }
    assert.equal(reportWords('Capital-gains statement read: the statement’s totals'), 'Capital gains report read: the report’s totals');
  });
});

describe('the slot: its words and state', () => {
  const ok = load('cg-statement');
  const at = (over: Partial<CgSlotInput>): CgSlotInput => ({ stage: null, loaded: null, error: null, ...over });
  test('waiting, empty, read, accepted', () => {
    assert.deepEqual(cgSlotView(at({}), false), { disabled: true, disabledReason: CG_WAITING, tone: 'idle', chip: 'Waiting for the base file', refusal: null, canAccept: false, acceptReason: CG_WAITING, stage: null });
    assert.deepEqual([cgSlotView(at({}), true).chip, cgSlotView(at({}), true).disabled], ['No file', false]);
    const read = cgSlotView(at({ stage: 'validate', loaded: ok }), true);
    assert.deepEqual([read.tone, read.chip, read.stage, read.canAccept], ['warn', 'Read, waiting for Accept', 'preview', true]);
    const done = cgSlotView(at({ stage: 'review', loaded: ok }), true);
    assert.deepEqual([done.tone, done.chip, done.stage, done.canAccept], ['ok', 'Accepted', 'review', false]);
    assert.match(done.acceptReason, /section 7 shows the year’s realised gains and the check of its sales/);
  });
  test('refused: no header, a column twice, no sale; the reason in the slot\'s words, and nothing to accept', () => {
    for (const [id, want] of [
      ['cg-statement-not-template', /^Refused: /], ['cg-statement-duplicate-column', /^Refused: .*Sale Date/], ['cg-template-blank', /^Refused: the file is blank: the sheet "Capital Gains" has its column headings and no row under them\.$/],
    ] as const) {
      const u = at({ stage: 'validate', loaded: load(id) });
      const v = cgSlotView(u, true);
      assert.deepEqual([v.tone, v.chip, v.stage, v.canAccept], ['crit', 'Refused', 'validate', false], id);
      assert.match(v.refusal ?? '', want, id);
      assert.doesNotMatch(v.refusal ?? '', /statement/i, id);
      assert.equal(canAcceptCg(u, true), false);
    }
    const failed = cgSlotView(at({ stage: 'upload', error: { kind: 'too-large', message: 'x' } }), true);
    assert.deepEqual([failed.tone, failed.chip, failed.canAccept], ['crit', 'Refused', false]);
    assert.equal(cgSlotView(at({ stage: 'upload', error: { kind: 'review-failed', message: 'x' } }), true).chip, 'Not read');
  });
  test('the blank template filled as its Read Me says is read and can be accepted', () => {
    const u = at({ stage: 'validate', loaded: load('cg-template-filled') });
    assert.equal(cgSlotView(u, true).canAccept, true);
    const v = buildCgImportVM(u.loaded!, { asOnDay: AS_ON });
    assert.match(v.lead, /^Read: 6 sales in 6 rows, for 2 investors/);
  });
  test('the title says it is optional and the help what it is for', () => {
    assert.equal(CG_SLOT_TITLE, 'Capital gains report (optional)');
    assert.match(CG_SLOT_HELP, /^For the tax of the year, and to check the year’s sales against the transactions file\./);
    assert.match(CG_SLOT_HELP, /Read in this browser only; a PAN in it is removed as it is read and never kept\./);
  });
});

describe('the block under the slot, drawn', async () => {
  const T = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cg-slot.tsx')) as { CgFound: (p: unknown) => unknown };
  type El = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
  const flat = (n: unknown, out: El[] = []): El[] => {
    if (Array.isArray(n)) { n.forEach((x) => flat(x, out)); return out; }
    if (n === null || typeof n !== 'object') return out;
    const v = n as El;
    if (typeof v.type === 'function') return flat((v.type as (p: unknown) => unknown)(v.props), out);
    out.push(v);
    return flat(v.props.children, out);
  };
  test('everything the read found is on screen, and each question has two answers that say which is chosen', () => {
    const said: unknown[] = [];
    const vm = vmOf('cg-statement', { repeatAnswers: { byEvent: { [load('cg-statement').cg.events[0]!.id]: 'once' } } });
    const tree = T.CgFound({ found: vm, onAnswer: (id: string | null, answer: string) => said.push([id, answer]) });
    const text = render(tree).text;
    for (const t of [vm.lead, vm.totals.text, ...vm.investors, ...vm.years, ...vm.leftOut]) assert.ok(text.includes(t), t);
    assert.match(text, /Answer the 4 sales below without an answer: until then section 7 gives no realised total for their year\./);
    const els = flat(tree);
    const groups = els.filter((e) => e.props.role === 'group');
    assert.equal(groups.length, 6, 'five sales and one for all');
    for (const g of groups) assert.ok(typeof g.props['aria-label'] === 'string');
    const pressed = els.filter((e) => e.type === 'button' && e.props['aria-pressed'] !== undefined).map((e) => e.props['aria-pressed']);
    assert.equal(pressed.length, 10);
    assert.equal(pressed.filter((p) => p === 'true').length, 1, 'one answer given');
    const buttons = els.filter((e) => e.type === 'button');
    (buttons.find((b) => render(b).text === 'Each repeated row once, in every sale')!.props.onClick as () => void)();
    (buttons.filter((b) => render(b).text === 'Every row as stated')[2]!.props.onClick as () => void)();
    assert.deepEqual(said, [[null, 'once'], [vm.questions[2]!.eventId, 'as-stated']]);
    assert.ok(buttons.every((b) => b.props.type === 'button'));
  });
  test('markup in the file\'s own text stays text', () => {
    const vm = { ...vmOf('cg-statement'), leftOut: ['1 column the app does not read: "<img src=x>".'] };
    const tree = T.CgFound({ found: vm, onAnswer: () => undefined });
    assert.ok(render(tree).text.includes('"<img src=x>"'));
    assert.ok(!flat(tree).some((e) => e.type === 'img' || e.props.dangerouslySetInnerHTML !== undefined));
  });
});
