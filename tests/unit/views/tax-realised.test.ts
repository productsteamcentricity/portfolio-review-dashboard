// covers: U-72 E-150 E-151 E-154 E-155 AC-18 BR-7.1 D-036
// CR-0069 (W-297): section 7's block "Gains already realised in the year", from the capital gains report: the gains and
// losses per investor and term, the exemption used and left, and the indicative tax with the rates typed in place (engine
// app/src/engine/tax/report-year.ts over review-tax.ts, words app/src/views/realised-vm.ts, screen
// ui/components/realised-gains.tsx). The books and their figures are worked by hand in tests/fixtures/make-cg-sales.ts; the
// numbers here are copied from those comments, never from the code under test.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildRealisedVM, REALISED_LABEL, type RealisedRowVM, type RealisedVM } from '../../../app/src/views/realised-vm.ts';
import { NO_TAX, ratesKey, ratesOf, reportInputsOf, taxOfReport, withRates, type ReportRates, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import { cgYearOf } from '../../../app/src/views/cg-year.ts';
import { reportSales } from '../../../app/src/engine/tax/sales-check.ts';
import { clientsOfYear, reportYearOf } from '../../../app/src/engine/tax/report-year.ts';
import type { CgImport } from '../../../app/src/ingest/capital-gains.ts';
import type { Review } from '../../../app/src/model/review.ts';
import type { Figure } from '../../../app/src/views/overview-vm.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { AS_ON_DAY, CLIENT_IDS, parseLots, SRC } from '../../fixtures/make-cg-tax-lots.ts';
import { CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';
import { CLIENT_C, everyResultBook, SALE, taxYearBook, untaxedRowBook, workedBook, type SalesBook } from '../../fixtures/make-cg-sales.ts';
import type { MissedSales } from '../../../app/src/views/sales-check-vm.ts';

const xlsx = loadSheetJS();
const A = CLIENT_IDS[CLIENT_A]!, B = CLIENT_IDS[CLIENT_B]!;
// the analyst calls client B "Client Beta" on the review and typed no name for A: a review holds the typed names only
const review = {
  clients: [{ id: A, label: CLIENT_A }, { id: B, label: CLIENT_B }], labels: { clients: { [B]: 'Client Beta' } }, holdings: [],
} as unknown as Review;
type Opts = { choice?: TaxChoice; scopeKey?: string; year?: number | null; harvest?: boolean; missed?: MissedSales[] };
function vmOfReport(cg: CgImport, o: Opts = {}): RealisedVM {
  const choice = o.choice ?? NO_TAX;
  const { statement } = taxOfReport(review, cg, null, AS_ON_DAY, choice, () => null);
  return buildRealisedVM({ statement, cg, review, year: cgYearOf(reportSales(cg), AS_ON_DAY, o.year ?? null), asOnDay: AS_ON_DAY, choice, scopeKey: o.scopeKey ?? 'family', harvest: o.harvest ?? false, missed: o.missed ?? [] });
}
const cgOf = (book: SalesBook): CgImport => parseLots(book.lots, {}, xlsx);
const YEAR = cgOf(taxYearBook());
const vmOf = (o: Opts = {}): RealisedVM => vmOfReport(YEAR, o);
const row = (vm: RealisedVM, name: string): RealisedRowVM => { const r = vm.rows.find((x) => x.investor === name); assert.ok(r, name); return r; };
/** The rupees of a cell, unrounded; null for a missing one. */
const n = (f: Figure): number | null => (f.value.kind === 'value' ? Math.round(f.value.v * 1e6) / 1e6 : null);
const gains = (r: Pick<RealisedRowVM, 'shortGain' | 'shortLoss' | 'longGain' | 'longLoss' | 'net'>): Array<number | null> => [r.shortGain, r.shortLoss, r.longGain, r.longLoss, r.net].map(n);
const taxes = (r: Pick<RealisedRowVM, 'tax' | 'surcharge' | 'cess' | 'total'>): Array<number | null> => [r.tax, r.surcharge, r.cess, r.total].map(n);
const slabOf = (choice: TaxChoice, id: typeof A, v: number): TaxChoice => ({ ...choice, slab: { ...choice.slab, [`client:${id}`]: v } });
const who = (id: typeof A, fy = 2026): Pick<ReportRates, 'clientId' | 'personKey' | 'personSource' | 'fy'> => ({ clientId: id, personKey: id, personSource: null, fy });

describe('one investor\u2019s year, by hand', () => {
  const r = row(vmOf(), CLIENT_A);
  test('gains and losses by term, the net, the exemption used and left', () => {
    assert.deepEqual(gains(r), [6000, 0, 187000, -15000, 178000]);
    assert.deepEqual([n(r.exemptionUsed), n(r.exemptionLeft)], [125000, 0]);
    assert.deepEqual([r.longGain.display.text, r.longLoss.display.text, r.longLoss.display.negative], ['1,87,000', '-15,000', true]);
  });
  test('the tax: 1,200 on the short term and 5,875 on the long term gain; cess 4%; before surcharge, as no rate is typed', () => {
    assert.deepEqual([n(r.tax), n(r.cess), n(r.total), r.beforeSurcharge], [7075, 283, 7358, true]);
    assert.deepEqual(r.surchargeRate, { value: null, note: 'not typed' });
    assert.equal(r.slab, null, 'no gain of A is taxed at the slab rate: it is not asked');
    assert.equal(r.regime, null);
  });
  test('a surcharge of 15% typed: 1,061.25, and the cess on both', () => {
    const c = withRates(NO_TAX, { ...ratesOf(NO_TAX, who(A), true), surcharge: 15 }, true);
    const x = row(vmOf({ choice: c }), CLIENT_A);
    assert.deepEqual([taxes(x), x.beforeSurcharge, x.surchargeRate], [[7075, 1061.25, 325.45, 8461.7], false, { value: 15, note: null }]);
  });
  test('how it is worked: each rate with its gain, the losses set off, the exemption and what is taxed', () => {
    const b = vmOf().buckets.filter((x) => x.investor === CLIENT_A).map((x) => [x.at, n(x.gain), n(x.setOff), n(x.exemption), n(x.taxable), n(x.tax)]);
    assert.deepEqual(b.sort(), [['Long term, at 12.5%', 187000, 15000, 125000, 47000, 5875], ['Short term, at 20%', 6000, 0, 0, 6000, 1200]]);
  });
});

describe('a rate only the analyst can give', () => {
  test('gains at the slab rate and none typed: the tax and the exemption are a dash, the box says what waits; the gains are shown', () => {
    const vm = vmOf();
    const r = row(vm, 'Client Beta');
    assert.deepEqual(gains(r), [10000, -1000, 30000, 0, 39000]);
    assert.deepEqual(r.slab, { value: null, note: '\u20b910,000 of gains are taxed at it' });
    assert.deepEqual([r.tax, r.cess, r.total, r.exemptionUsed, r.exemptionLeft].map((f) => f.display.text), ['\u2014', '\u2014', '\u2014', '\u2014', '\u2014']);
    // the family's tax is then on part of the gains, and says so
    assert.equal(vm.headline, 'Net gain of \u20b92,17,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b97,358, before surcharge, on part of the gains.');
    assert.equal(vmOf({ scopeKey: `client:${B}` }).headline, 'Net gain of \u20b939,000 realised in Tax year 2026-27, to 30 Sep 2026; the tax waits for the slab rate of Client Beta.');
  });
  test('typed, 30%: the loss goes to the slab gain, 9,000 is taxed, 30,000 of the exemption is used', () => {
    const vm = vmOf({ choice: slabOf(NO_TAX, B, 30) });
    const r = row(vm, 'Client Beta');
    assert.deepEqual([n(r.tax), n(r.cess), n(r.total), n(r.exemptionUsed), n(r.exemptionLeft), r.slab], [2700, 108, 2808, 30000, 95000, { value: 30, note: null }]);
    assert.equal(vm.headline, 'Net gain of \u20b92,17,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b910,166, before surcharge.');
  });
  test('the family is the sum of the investors, each worked alone; the exemption left is no sum', () => {
    const t = vmOf({ choice: slabOf(NO_TAX, B, 30) }).total!;
    assert.deepEqual([gains(t), n(t.exemptionUsed)], [[16000, -1000, 217000, -15000, 217000], 155000]);
    assert.deepEqual([n(t.tax), n(t.surcharge), n(t.cess), n(t.total), t.beforeSurcharge], [9775, null, 391, 10166, true]);
    assert.equal('exemptionLeft' in t, false);
    // both surcharges typed: 1,061.25 and 270 at 10%; cess 4% of 9,775 + 1,331.25 = 444.25
    let c = slabOf(NO_TAX, B, 30);
    c = withRates(c, { ...ratesOf(c, who(A), true), surcharge: 15 }, true);
    c = withRates(c, { ...ratesOf(c, who(B), true), surcharge: 10 }, true);
    assert.deepEqual([taxes(vmOf({ choice: c }).total!), vmOf({ choice: c }).total!.beforeSurcharge], [[9775, 1331.25, 444.25, 11550.5], false]);
  });
  test('one surcharge typed of two: the family\u2019s total holds that one, and the line and the row name whose it leaves out', () => {
    // A at 15%: 8,461.70; B at the slab rate of 30% without a surcharge rate: 2,808; together 11,269.70, cess 433.45
    const c = withRates(slabOf(NO_TAX, B, 30), { ...ratesOf(NO_TAX, who(A), true), surcharge: 15 }, true);
    const vm = vmOf({ choice: c });
    const t = vm.total!;
    assert.deepEqual([n(t.tax), n(t.surcharge), n(t.cess), n(t.total), t.beforeSurcharge, t.surchargeNotOf], [9775, null, 433.45, 11269.7, true, ['Client Beta']]);
    assert.match(vm.headline, /; indicative tax \u20b911,270, before the surcharge of Client Beta\.$/);
    assert.deepEqual(vmOf().total!.surchargeNotOf, [], 'none typed: "before surcharge" says it');
    // B's slab rate not typed: the total is A's alone, whole, on part of the gains
    const alone = vmOf({ choice: withRates(NO_TAX, { ...ratesOf(NO_TAX, who(A), true), surcharge: 15 }, true) });
    assert.match(alone.headline, /; indicative tax \u20b98,462, on part of the gains\.$/);
    assert.deepEqual([alone.total!.beforeSurcharge, n(alone.total!.surcharge), alone.total!.surcharge.display.marker], [false, 1061.25, 'p']);
  });
  test('a surcharge above 25% waits for the tax regime; with it the capital gains rates are capped at 15%', () => {
    const with37 = withRates(NO_TAX, { ...ratesOf(NO_TAX, who(A), true), surcharge: 37 }, true);
    const held = row(vmOf({ choice: with37 }), CLIENT_A);
    assert.deepEqual([held.surchargeRate, held.regime, held.beforeSurcharge, n(held.total)], [{ value: 37, note: 'waits for the tax regime' }, { value: null, note: 'a rate above 25% depends on it' }, true, 7358]);
    const old = row(vmOf({ choice: withRates(with37, { ...ratesOf(with37, who(A), true), regime: 'old' }, true) }), CLIENT_A);
    assert.deepEqual([old.surchargeRate, old.regime, n(old.surcharge)], [{ value: 37, note: 'limited to 15% on the tax at 12.5% and 20%' }, { value: 'old', note: null }, 1061.25]);
    const now = row(vmOf({ choice: withRates(with37, { ...ratesOf(with37, who(A), true), regime: 'new' }, true) }), CLIENT_A);
    assert.deepEqual([now.surchargeRate, n(now.surcharge)], [{ value: 37, note: 'limited to 25%, and to 15% on the tax at 12.5% and 20%' }, 1061.25]);
  });
  test('the cap of 15% is said where it holds the typed rate back, and on which tax; gains at the slab rate have none (V-262)', () => {
    const typed = (id: typeof A, surcharge: number): TaxChoice => { const c = slabOf(NO_TAX, id, 30); return withRates(c, { ...ratesOf(c, who(id), true), surcharge }, true); };
    // A also sells the bond fund of the year's book: 10,000 at the slab rate of 30% is 3,000 of tax, on which 25% is 750; the
    // 1,200 and 5,875 at 20% and 12.5% take 15%: 1,061.25. Together 1,811.25 on 10,075 of tax
    const mixed = parseLots([...workedBook().lots, { ...taxYearBook().lots[4]!, client: CLIENT_A }], {}, xlsx);
    const a = row(vmOfReport(mixed, { choice: typed(A, 25) }), CLIENT_A);
    assert.deepEqual([a.surchargeRate, n(a.tax), n(a.surcharge)], [{ value: 25, note: 'limited to 15% on the tax at 12.5% and 20%' }, 10075, 1811.25]);
    // B's long term gain is inside the exemption, so all of B's tax is at the slab rate: 25% on 2,700, and no cap to speak of
    const b = row(vmOf({ choice: typed(B, 25) }), 'Client Beta');
    assert.deepEqual([b.surchargeRate, n(b.surcharge)], [{ value: 25, note: null }, 675]);
    for (const pct of [10, 15]) assert.equal(row(vmOf({ choice: typed(A, pct) }), CLIENT_A).surchargeRate!.note, null, `${pct}%`);
  });
  test('a slab rate above 30% is held to 30%, and says so', () => {
    const r = row(vmOf({ choice: slabOf(NO_TAX, B, 45) }), 'Client Beta');
    assert.deepEqual([r.slab, n(r.tax)], [{ value: 45, note: 'limited to 30%' }, 2700]);
  });
});

describe('where the entries are kept', () => {
  test('the slab rate of the review\u2019s own year is the harvest\u2019s; another year has its own; a blank clears it', () => {
    const own = withRates(NO_TAX, { ...ratesOf(NO_TAX, who(B), true), slab: 20 }, true);
    assert.deepEqual([own.slab, own.report], [{ [`client:${B}`]: 20 }, {}]);
    const other = withRates(own, { ...ratesOf(own, who(B, 2025), false), slab: 10 }, false);
    assert.deepEqual([other.slab, other.report![ratesKey(who(B, 2025))]!.slab], [{ [`client:${B}`]: 20 }, 10]);
    assert.deepEqual([ratesOf(other, who(B), true).slab, ratesOf(other, who(B, 2025), false).slab], [20, 10]);
    assert.deepEqual(withRates(own, { ...ratesOf(own, who(B), true), slab: null }, true).slab, {});
  });
  test('only what is typed reaches the engine: nothing typed is no entry, never a default', () => {
    assert.deepEqual([reportInputsOf(NO_TAX, review, AS_ON_DAY, SRC).personYear, reportInputsOf(NO_TAX, review, AS_ON_DAY, SRC).exemptionUsed], [[], []]);
    const c = withRates(NO_TAX, { ...ratesOf(NO_TAX, who(A), true), surcharge: 10 }, true);
    assert.deepEqual(reportInputsOf(c, review, AS_ON_DAY, SRC).personYear.map((e) => [e.clientId, e.fy, e.slabPct, e.surchargePct, e.regime]), [[A, 2026, null, 10, null]]);
  });
  test('a rate typed for a person of another file is given to nobody', () => {
    const r: ReportRates = { clientId: null, personKey: 'person:1', personSource: 'e'.repeat(64) as ReportRates['personSource'], fy: 2026, slab: 30, surcharge: 10, regime: null };
    const c = withRates(NO_TAX, r, true);
    assert.equal(Object.keys(c.report!).length, 1);
    assert.deepEqual(reportInputsOf(c, review, AS_ON_DAY, SRC).personYear, []);
    assert.equal(reportInputsOf(c, review, AS_ON_DAY, r.personSource!).personYear.length, 1);
  });
});

describe('the year, the scope and who is outside the review', () => {
  test('an investor outside the review is apart, in no sum, and asked for no rate', () => {
    const vm = vmOf();
    assert.deepEqual(vm.outside.map((r) => [r.investor, gains(r), r.slab, r.surchargeRate]), [[CLIENT_C, [0, 0, 170, 0, 170], null, null]]);
    assert.equal(vm.rows.length, 2);
  });
  test('one investor\u2019s scope has that investor alone and no family row', () => {
    const vm = vmOf({ scopeKey: `client:${A}` });
    assert.deepEqual([vm.rows.map((r) => r.investor), vm.total, vm.outside], [[CLIENT_A], null, []]);
    assert.equal(vm.headline, 'Net gain of \u20b91,78,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b97,358, before surcharge.');
  });
  test('another year picked: its own exemption and tax; who sold nothing in it is said', () => {
    const vm = vmOf({ year: 2025 });
    const r = row(vm, CLIENT_A);
    assert.deepEqual([vm.period, gains(r), n(r.exemptionUsed), n(r.tax), n(r.cess), n(r.total)], ['FY 2025-26', [0, 0, 200000, 0, 200000], 125000, 9375, 375, 9750]);
    assert.ok(vm.lines.includes('No sale in the report this year for Client Beta.'), vm.lines.join(' | '));
  });
  test('the investors of a year, for the exemption the harvest reads', () => {
    const { statement } = taxOfReport(review, YEAR, null, AS_ON_DAY, NO_TAX, () => null);
    assert.deepEqual([[...clientsOfYear(statement, YEAR, 2026)].sort(), [...clientsOfYear(statement, YEAR, 2025)], [...clientsOfYear(statement, YEAR, 2020)]], [[A, B].sort(), [A], []]);
    assert.equal(reportYearOf(statement, YEAR, 2020), null);
    assert.equal(vmOf({ year: 2026, scopeKey: 'client:nobody' }).headline, 'The report holds no sale in Tax year 2026-27, to 30 Sep 2026.');
  });
  test('sales that the report does not hold whole are said first: their gains are in no figure, or perhaps are (V-262)', () => {
    const by = (missed: MissedSales['missed'], investor: string, sales: number): MissedSales => ({ investor, missed, sales });
    const lines = (...missed: MissedSales[]): string[] => vmOf({ missed }).lines.filter((l) => l.includes('transactions file'));
    assert.deepEqual(lines(by('sale', CLIENT_A, 1)), ['1 sale of Sample Client A is only in the transactions file: its gain is not in these figures.']);
    assert.deepEqual(lines(by('sale', CLIENT_A, 2), by('sale', 'Client Beta', 1)), ['3 sales of Sample Client A and Client Beta are only in the transactions file: their gains are not in these figures.']);
    assert.deepEqual(lines(by('units', CLIENT_A, 1)), ['1 sale of Sample Client A has more units in the transactions file than in the report: the gain on the rest is not in these figures.']);
    assert.deepEqual(lines(by('units', CLIENT_A, 2)), ['2 sales of Sample Client A have more units in the transactions file than in the report: the gain on the rest is not in these figures.']);
    assert.deepEqual(lines(by('other-date', CLIENT_A, 1)),
      ['1 sale of Sample Client A in the transactions file is perhaps one that the report has under another date: if it is another sale, its gain is not in these figures.']);
    assert.deepEqual(lines(by('other-date', CLIENT_A, 2)),
      ['2 sales of Sample Client A in the transactions file are perhaps sales that the report has under another date: if they are other sales, their gains are not in these figures.']);
    assert.deepEqual([lines(by('other-name', CLIENT_A, 1)), lines(by('other-name', CLIENT_A, 2))], [ // V-262, F16: a scheme renamed
      ['1 sale of Sample Client A in the transactions file is perhaps one that the report has under another name: if it is another sale, its gain is not in these figures.'],
      ['2 sales of Sample Client A in the transactions file are perhaps sales that the report has under another name: if they are other sales, their gains are not in these figures.'],
    ]);
    const all = vmOf({ missed: [by('other-name', CLIENT_A, 1), by('other-date', CLIENT_A, 1), by('units', CLIENT_A, 1), by('sale', CLIENT_A, 1)] }).lines.slice(0, 4);
    assert.deepEqual(all.map((l) => /is only in|more units|another (?:date|name)/.exec(l)?.[0]), ['is only in', 'more units', 'another date', 'another name'], 'a line each, what is certain first');
    assert.deepEqual([lines(), vmOf().warning], [[], null], 'nothing missed, and the rows add up to the totals');
  });
  test('losses left after set-off are said, with what can still be done with them', () => {
    // A sold only the loser: 15,000 long term loss, nothing to set it against
    const vm = vmOfReport(parseLots([taxYearBook().lots[3]!], {}, xlsx), { harvest: true });
    assert.equal(vm.headline, 'Net loss of \u20b915,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b90.');
    assert.ok(vm.lines.includes('Losses left after set-off: Sample Client A, \u20b915,000 long term. They can still be set off against gains later in the year; the harvest below sets them off first.'), vm.lines.join(' | '));
    assert.deepEqual([vm.rows[0]!.surchargeRate, n(vm.rows[0]!.surcharge), vm.rows[0]!.beforeSurcharge], [null, 0, false], 'no tax: no surcharge rate is asked');
    // where no harvest stands under the block, as in the workbook, none is spoken of (V-262, F17)
    const alone = vmOfReport(parseLots([taxYearBook().lots[3]!], {}, xlsx), { harvest: false });
    assert.ok(alone.lines.includes('Losses left after set-off: Sample Client A, \u20b915,000 long term. They can still be set off against gains later in the year.'), alone.lines.join(' | '));
  });
});

describe('what is not known stays not known', () => {
  test('rows written more than once and not answered: every figure of the year waits, and the line says for what', () => {
    const vm = vmOfReport(cgOf(everyResultBook()));
    assert.equal(vm.headline, 'The gains of Tax year 2026-27, to 30 Sep 2026 wait for your answer in section 1: the report writes rows of a sale more than once.');
    const r = row(vm, CLIENT_A);
    assert.ok([r.shortGain, r.longGain, r.net, r.exemptionUsed, r.tax, r.total].every((f) => f.display.text === '\u2014'));
    assert.deepEqual([r.slab, r.surchargeRate, vm.buckets, vm.confirm], [null, null, [], []]);
  });
  test('a row whose tax class is not known: whole in the net gain, out of the tax, which is marked partial', () => {
    const vm = vmOfReport(cgOf(untaxedRowBook()));
    const r = row(vm, CLIENT_A);
    assert.deepEqual([n(r.net), r.net.display.marker, n(r.tax), r.tax.display.marker, r.exemptionUsed.display.marker], [205000, null, 9375, 'p', 'p']);
    assert.ok(vm.lines.includes('Sample Client A: 1 row is in the net figure only, as the term is not known (a gain of \u20b95,000).'), vm.lines.join(' | '));
    assert.ok(vm.confirm.includes(`${SALE.BALANCED.replace(/ - /g, ' - ')}: its tax class is not known, so the row is not in the tax. The fund house\u2019s year-end tax classification gives it.`), vm.confirm.join(' | '));
    assert.match(vm.headline, /, on part of the gains\.$/);
  });
});

describe('the block, drawn', async () => {
  const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'realised-gains.tsx'));
  const RealisedGains = mod['RealisedGains'] as (p: unknown) => unknown;
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- vnodes of the rendered tree
  function elements(node: unknown, out: Any[] = []): Any[] {
    if (node === null || node === undefined || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((x) => elements(x, out)); return out; }
    const v = node as Any;
    if (typeof v.type === 'function') return elements(v.type(v.props), out);
    out.push(v);
    elements(v.props?.children, out);
    return out;
  }
  const draw = (vm: RealisedVM, o: Record<string, unknown> = {}): unknown => RealisedGains({ vm, onYear: () => undefined, onRate: () => undefined, ...o });
  test('the answer first, the source, the two tables; each box has its own name and gives what is typed', () => {
    const got: unknown[] = [];
    const tree = draw(vmOf(), { onRate: (r: ReportRates, field: string, raw: string) => got.push([r.clientId, r.fy, field, raw]) });
    const { text, byId } = render(tree);
    assert.match(byId.get('cg-realised-line')!, /^Net gain of/);
    assert.match(text, /From the capital gains report, in rupees/);
    const boxes = elements(tree).filter((e) => e.type === 'input');
    assert.deepEqual(boxes.map((b) => b.props['aria-label']), ['Surcharge rate on the realised gains of Sample Client A', 'Slab rate on the realised gains of Client Beta', 'Surcharge rate on the realised gains of Client Beta']);
    boxes[1]!.props.onChange({ currentTarget: { value: '30%' } });
    assert.deepEqual(got, [[B, 2026, 'slab', '30%']]);
    assert.ok(elements(tree).filter((e) => e.props?.class === 'table-scroll').every((e) => e.props.tabIndex === 0 && e.props.role === 'region' && e.props['aria-label']));
  });
  test('the regime is asked only when a rate waits for it', () => {
    const c = withRates(NO_TAX, { ...ratesOf(NO_TAX, who(A), true), surcharge: 37 }, true);
    assert.deepEqual(elements(draw(vmOf({ choice: c }))).filter((e) => e.type === 'select').map((e) => e.props['aria-label']), ['Tax regime for the realised gains of Sample Client A']);
    assert.equal(elements(draw(vmOf())).filter((e) => e.type === 'select').length, 0);
  });
  test('no sentence holds an en or em dash or an internal code; the label stands under the figures', () => {
    for (const vm of [vmOf(), vmOf({ year: 2025 }), vmOfReport(cgOf(everyResultBook())), vmOfReport(cgOf(untaxedRowBook()))]) {
      for (const t of [vm.title, vm.period, vm.headline, vm.source, ...vm.lines, ...vm.confirm, ...vm.notes]) assert.doesNotMatch(t, /[\u2013\u2014]|\b(?:Q|PD|KI|OD|CR|D|EQ|NE)-(?:\d|[A-Z])/, t);
      assert.equal(vm.notes.at(-1), REALISED_LABEL);
      assert.doesNotMatch(render(draw(vm)).text, /undefined|NaN|\bnull\b/);
    }
    assert.equal(REALISED_LABEL, 'Indicative, not tax advice; rules as in the tax-rule table of 27 Oct 2026; resident individual assumed.');
  });
});
