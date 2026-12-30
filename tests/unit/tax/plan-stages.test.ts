// covers: DA-12 E-43 E-154
// CR-0067 (D465, D470): the sales of a rebalancing plan in stages (engine/tax/plan-stages.ts): the dates, which units of a fund go on
// which, in units, the oldest first, and the tax of that beside the tax of selling everything now. Every figure is checked
// against answers worked by hand on synthetic books (tests/helpers/plan-stages-book.ts; the record CR-0067 shows the steps);
// none is taken from the engine. Invented names, amounts and dates.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { parseBaseFile } from '../../../app/src/ingest/base-file.ts';
import { parseIrrFile } from '../../../app/src/ingest/irr-file.ts';
import { dayToYmd, formatDay, ymdToDay } from '../../../app/src/engine/dates.ts';
import { INST, TAX_RULES_I21, i21ByInst } from '../../../app/src/engine/tax/classify.ts';
import { computeTaxLots, lotTerm } from '../../../app/src/engine/tax/lots.ts';
import { planTax, type PlanChange } from '../../../app/src/engine/tax/plan-tax.ts';
import { isDealingDay, longTermFrom, marchDayOf, planStages, stageDays, taxByHolding, type PlanStages, type StagedSale } from '../../../app/src/engine/tax/plan-stages.ts';
import { financialYearOf } from '../../../app/src/engine/tax/rules.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { SaleWhen } from '../../../app/src/model/scenario.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookBytes, type BookRow } from '../../fixtures/make-books.ts';
import { FUND_HEADER, toWorkbook, type Cell } from '../../fixtures/make-irr-files.ts';
import { flow, hold } from '../../helpers/tax-tab-book.ts';
import { BAND_ALONE, BAND_BOOK, BAND_TWO, COSTS_MORE, COSTS_MORE_BAND, ETF, ETF_BOOK, FUND, ONE, PARTS, SLAB, SLAB_BOOK, SLAB_MIXED, SOLD, STAGES_BOOK, TAX, TWO } from '../../helpers/plan-stages-book.ts';

const xlsx = loadSheetJS();
const day = (y: number, m: number, d: number): DayNumber => ymdToDay(y, m, d)!;
const AS_ON = day(2026, 9, 30);
const MF = 'Mutual Funds';
const near = (a: number | null | undefined, b: number, what: string, by = 0.01): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) <= by, `${what}: ${String(a)} is not ${b}`); };

type Sale = { part?: number; when?: SaleWhen };
/** A plan over a book: the named funds sold, whole or `part` of them in hundredths of a percent, each with the adviser's word if it has one. A product "ETF" is matched as the store would match it. */
function setup(book: { book: BookRow[]; flows: Cell[][] }, sales: Readonly<Record<string, Sale>>, asOn: DayNumber = AS_ON, /** The surcharge rate entered, percent, by investor (D469). */ rates: Readonly<Record<string, number>> = {}) {
  const now = (): string => '2026-12-30T00:00:00.000Z';
  const base = parseBaseFile(readWorkbook(xlsx, bookBytes(xlsx, book.book)), { sourceId: 'b'.repeat(64) as SourceFileId, now });
  const irr = parseIrrFile(readWorkbook(xlsx, toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...book.flows] }])), { sourceId: 'c'.repeat(64) as SourceFileId, now });
  const matched = { productClass: 'MF', resolution: { confidence: 'none' } } as unknown as NonNullable<Holding['instrument']>;
  const holdings = base.holdings.map((h): Holding => (h.product === 'ETF' ? { ...h, instrument: matched } : h)), lots = computeTaxLots(holdings, irr.fund, { asOn }), fy = financialYearOf(asOn);
  const changes: PlanChange[] = holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9), part = sales[h.instrumentName] === undefined ? 0 : sales[h.instrumentName]!.part ?? 10000;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const people = [...new Set(holdings.map((h) => h.clientId).filter((c): c is ClientId => c !== null))];
  const inputs = {
    personYear: people.map((clientId) => ({ clientId, fy, slabPct: 30, surchargePct: rates[holdings.find((h) => h.clientId === clientId)?.clientLabel ?? ''] ?? null, regime: null, assesseeMark: null, personKey: clientId as string, personSource: null })),
    exemptionUsed: people.map((clientId) => ({ clientId, fy, amount: 'unused-confirmed' as const })),
  };
  const when = new Map<HoldingId, SaleWhen>(holdings.flatMap((h) => { const w = sales[h.instrumentName]?.when; return w === undefined ? [] : [[h.id, w] as const]; }));
  const ctx = { asOn, inputs, when };
  const run = planStages(lots, holdings, changes, ctx);
  return { run, holdings, lots, changes, ctx, sale: (name: string): StagedSale => run.sales.find((s) => s.name === name)!, client: (label: string) => run.clients.find((c) => c.clientLabel === label)! };
}
const one = (name: string, cat: string, units: number | null, invested: number, mv: number, flows: ReadonlyArray<readonly [ymd: [number, number, number], price: number | null, amount: number]>, o: Partial<BookRow> = {}, asset = 'Equity'): { book: BookRow[]; flows: Cell[][] } =>
  ({ book: [hold(ONE, name, cat, asset, MF, units, invested, mv, o)], flows: flows.map(([ymd, price, amount]) => flow(ONE, name, ymd, 'Purchase', price, -amount)) });
const dates = (r: PlanStages): string[] => r.dates.map((d) => `${d.key} ${formatDay(d.day)}`);
const parts = (s: StagedSale): Array<[string, number | null]> => s.parts.map((p) => [p.key, p.units === null ? null : Math.round(p.units * 1000) / 1000]);
/** A sale's tax and its gains at the slab rate, the years added up. */
const taxOf = (s: StagedSale): number | null => (s.taxes.length === 0 || s.taxes.some((x) => x.tax === null) ? null : s.taxes.reduce((a, x) => a + (x.tax as number), 0));
const F = FUND.flexi;

describe('the dates', () => {
  test('March: the last dealing day on or before 26 March, week-ends and Good Friday by rule, 2026 to 2030', () => {
    // 26 March: 2026 Thursday; 2027 Good Friday, so the Thursday before; 2028 a Sunday, so the Friday; 2029 Monday; 2030 Tuesday
    assert.deepEqual([2025, 2026, 2027, 2028, 2029].map((fy) => formatDay(marchDayOf(fy))), ['26 Mar 2026', '25 Mar 2027', '24 Mar 2028', '26 Mar 2029', '26 Mar 2030']);
  });
  test('Good Friday of 2026 to 2030 is no dealing day, the days around it are', () => {
    for (const [y, m, d] of [[2026, 4, 3], [2027, 3, 26], [2028, 4, 14], [2029, 3, 30], [2030, 4, 19]] as const) {
      const g = day(y, m, d);
      assert.deepEqual([g - 1, g, g + 1, g + 2, g + 3].map(isDealingDay), [true, false, false, false, true], `${y}`);
    }
  });
  test('March is a date only while it is ahead, and the next financial year is the one after the review\'s', () => {
    const at = (d: DayNumber): string[] => { const s = stageDays(d); return [s.march === null ? 'over' : formatDay(s.march), formatDay(s.nextFrom), formatDay(s.nextTo)]; };
    assert.deepEqual(at(AS_ON), ['25 Mar 2027', '1 Apr 2027', '31 Mar 2028']);
    assert.deepEqual(at(day(2027, 3, 24)), ['25 Mar 2027', '1 Apr 2027', '31 Mar 2028']);
    assert.deepEqual(at(day(2027, 3, 25)), ['over', '1 Apr 2027', '31 Mar 2028']);
    assert.deepEqual(at(day(2027, 4, 1)), ['24 Mar 2028', '1 Apr 2028', '31 Mar 2029']);
  });
  test('the first long-term day of a lot is the day lots.ts turns it long term, for every class of the table', () => {
    let read = 0;
    for (const rule of TAX_RULES_I21) for (const etf of [false, true]) for (const buy of [day(2021, 4, 1), day(2023, 6, 30), day(2024, 2, 29), day(2025, 8, 31), day(2026, 9, 30)]) {
      const from = longTermFrom(rule, buy, etf);
      if (from === null) { assert.notEqual(lotTerm(rule, buy, day(2040, 1, 1), etf), 'long', `${rule.inst} is never long term`); continue; }
      // From 1 Apr 2025 on a sale is read by today's definitions (classify.ts I21_PERIODS_GATES); every review here is later.
      if (from < day(2025, 4, 1)) continue;
      assert.deepEqual([lotTerm(rule, buy, from - 1, etf), lotTerm(rule, buy, from, etf)], ['short', 'long'], `${rule.inst}, bought ${formatDay(buy)}`);
      read++;
    }
    assert.ok(read > 100, `${read} cases read`);
  });
});

describe('the plan of the synthetic book, against the answers worked by hand', () => {
  const { run, sale, client, lots, holdings, changes, ctx } = setup(STAGES_BOOK, Object.fromEntries(SOLD.map((f) => [f, {}])));
  test('three dates: the review\'s, 25 March, and the day the last units turn long term', () => {
    assert.deepEqual(dates(run), ['now 30 Sep 2026', 'march 25 Mar 2027', 'later 6 May 2027']);
    assert.deepEqual(run.dates.map((d) => d.fy), [2026, 2026, 2027]);
  });
  test('each fund: the units and the value on each date, and the gain', () => {
    for (const [name, want] of Object.entries(PARTS)) {
      const s = sale(name);
      assert.deepEqual(s.parts.map((p) => p.key), want.map((w) => w[0]), name);
      want.forEach(([, units, value, gain], i) => {
        const p = s.parts[i]!;
        near(p.units, units, `${name} units`); near(p.value, value, `${name} value`);
        if (gain === null) assert.equal(p.gain, null); else near(p.gain, gain, `${name} gain`);
        near(p.value, p.units! * s.perUnit!, `${name}: the value is the units at the review's value per unit`);
      });
    }
    assert.equal(run.sales.length, SOLD.length, 'the fund that is kept has no row');
  });
  test('the day the waiting units turn long term is given: the day after twelve months', () => {
    assert.deepEqual(sale(F).parts.map((p) => (p.longFrom === null ? null : formatDay(p.longFrom))), [null, '11 Mar 2027', '6 May 2027']);
  });
  test('why units go before they are long term: at a loss, or no date helps', () => {
    assert.deepEqual([FUND.flexi, FUND.small, FUND.bond, FUND.value, FUND.mid].map((f) => sale(f).early), [[], ['loss'], ['no-date'], ['loss'], []]);
  });
  test('the tax of each investor and year, and what the stages change', () => {
    for (const [label, k] of [[ONE, TAX.one], [TWO, TAX.two]] as const) {
      const c = client(label), at = run.years.map((y) => y.tax.clients.find((x) => x.clientLabel === label)!.total);
      near(c.allNow, k.allNow, `${label} all now`); near(c.staged, k.staged, `${label} in stages`); near(c.less, k.less, `${label} less`);
      assert.deepEqual(at.map((v) => (v.kind === 'value' ? Math.round(v.v) : null)), [k.thisYear, k.later], label);
      assert.equal(c.ways, 'compared');
    }
    // the bond fund's 2,50,000 less the losses of 1,05,000 are at the slab rate whichever way it is sold; 7,500 x 10% x 1.04 of the difference is surcharge alone
    assert.deepEqual([run.family.slab.allNow, run.family.slab.staged].map((x) => Math.round(x as number)), [145000, 145000]);
    assert.deepEqual([run.family.turned, client(TWO).slab], [{ gain: 0, tax: 0 }, { allNow: 0, staged: 0 }]);
    near(run.family.band, 780, 'surcharge alone'); near(client(TWO).band, 0, 'none of it for Two');
    near(run.family.allNow, TAX.family.allNow, 'all now'); near(run.family.staged, TAX.family.staged, 'in stages'); near(run.family.less, TAX.family.less, 'less');
  });
  test('the later year is at this year\'s rates with no exemption, and its own gains decide its surcharge', () => {
    assert.deepEqual(run.years.map((y) => [y.fy, y.rates, y.keys]), [[2026, 'own', ['now', 'march']], [2027, 'this-year', ['later']]]);
    const later = run.years[1]!.tax.clients.find((c) => c.clientLabel === ONE)!;
    near(later.exemptionUsed, 0, 'no exemption'); assert.equal(later.step!.rate, 0);
    near(run.years[0]!.tax.clients.find((c) => c.clientLabel === ONE)!.step!.rate, 0.1, 'this year reaches the first band');
  });
  test('the value sold in each year, and units still in a lock-in in neither figure', () => {
    // 2026-27: One 1,00,00,000 + 20,00,000 + 15,00,000 + 12,50,000 + 9,00,000; Two 22,00,000 + 4,50,000 + 7,00,000
    assert.deepEqual(run.years.map((y) => Math.round(y.value)), [19000000, 2050000]);
    const e = sale(FUND.elss);
    near(e.locked.units, 4000, 'units inside the lock-in'); near(e.locked.value, 360000, 'their value'); near(e.units, 5000, 'units sold');
  });
  test('all now is the plan\'s own tax, as the slide Cost and Tax Impact prints it', () => {
    assert.deepEqual(run.allNow, planTax(lots, holdings, changes, ctx));
  });
  test('the tax by fund adds up to each investor\'s tax; a loss bears none; a gain at the slab rate is apart', () => {
    for (const [label, k] of [[ONE, TAX.one], [TWO, TAX.two]] as const) near(run.sales.filter((s) => s.clientId === client(label).clientId).reduce((a, s) => a + (taxOf(s) ?? 0), 0), k.staged, label);
    // One, 2026-27: 8,97,325 over long-term gains of 62,00,000 (flexi cap) and 2,00,000 (small cap); 2027-28: 7,800 on the flexi cap
    assert.deepEqual(sale(F).taxes.map((x) => [x.fy, Math.round(x.tax as number)]), [[2026, Math.round((897325 * 62) / 64)], [2027, 7800]], 'flexi cap, by year');
    near(taxOf(sale(FUND.small)), (897325 * 2) / 64, 'small cap');
    assert.deepEqual([FUND.value, FUND.bond, FUND.focused].map((f) => sale(f).taxes.map((x) => [x.fy, x.tax, Math.round(x.slabGain)])), [[[2026, 0, 0]], [[2026, 0, 250000]], []], 'a loss, a gain at the slab rate, a sale left out');
    near([...taxByHolding(run.allNow).values()].reduce((a, x) => a + (x.tax ?? 0), 0), TAX.family.allNow, 'all now by fund');
  });
});

describe('gains at the slab rate, which have no tax figure (V-260): the two ways are compared over the same gains only', () => {
  const at = (book: { book: BookRow[]; flows: Cell[][] }, names: readonly string[], when: Readonly<Record<string, SaleWhen>> = {}): PlanStages => setup(book, Object.fromEntries(names.map((n) => [n, when[n] ? { when: when[n] } : {}]))).run;
  /** The ways, both taxes, the slab-rate gains each way, those that are long term on their date with their tax there, and the difference: whole rupees. */
  const read = (r: PlanStages): unknown[] => { const f = r.family, n = (x: number | null): number | null => (x === null ? null : Math.round(x)); return [f.ways, n(f.allNow), n(f.staged), [n(f.slab.allNow), n(f.slab.staged)], [n(f.turned.gain), n(f.turned.tax)], n(f.less)]; };
  test('a gold fund alone: no figure if sold now, 39,000 on its date, and no difference between them', () => {
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.gold])), ['not-now', null, 39000, [300000, 0], [300000, 39000], null]);
  });
  test('beside a taxed fund: its gain and its 39,000 are in neither side, so the dates do not look dearer', () => {
    // the mid cap fund: 1,50,150 all now, 1,39,750 + 6,500 on the dates; the two taxes as they stand would say 35,100 more
    const r = at(SLAB_BOOK, [SLAB.mid, SLAB.gold]);
    assert.deepEqual(read(r), ['compared', 150150, 185250, [300000, 0], [300000, 39000], 3900]);
    near(r.family.less, TAX.two.less, 'the difference of the mid cap fund');
  });
  test('beside a debt fund, at the slab rate on every date: that gain stays in no figure, whichever way', () => {
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.gold, SLAB.bond])), ['not-now', null, 39000, [500000, 200000], [300000, 39000], null]);
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.mid, SLAB.gold, SLAB.bond])), ['compared', 150150, 185250, [500000, 200000], [300000, 39000], 3900]);
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.bond])), ['slab', null, null, [200000, 200000], [0, 0], null], 'a debt fund alone has no figure either way');
  });
  test('two investors: the family\'s difference is theirs added up, the surcharge part too', () => {
    // One's flexi cap fund alone: 8,99,613 all now, 8,76,525 on the dates, 23,088 between them, 780 of it surcharge
    const r = at(SLAB_BOOK, [FUND.flexi, SLAB.mid, SLAB.gold]);
    assert.deepEqual(read(r), ['compared', 1049763, 1061775, [300000, 0], [300000, 39000], 26988]);
    near(r.family.band, 780, 'surcharge alone');
    assert.deepEqual(r.clients.map((c) => [c.clientLabel, c.ways, Math.round(c.less as number)]).sort(), [[ONE, 'compared', 23088], [TWO, 'compared', 3900]]);
    // the gold fund of one investor alone has no figure if sold now; the family has the other's
    assert.deepEqual([read(at(SLAB_BOOK, [FUND.flexi, SLAB.gold])), at(SLAB_BOOK, [FUND.flexi, SLAB.gold]).clients.map((c) => c.less === null)], [['compared', 899613, 915525, [300000, 0], [300000, 39000], 23088], [true, false]]);
  });
  test('a loss that takes a part of the gain now: only the rest of the gain has no figure, and its share of the tax stands apart', () => {
    // 3,00,000 less the loss of 1,00,000 now; on the dates the loss finds no gain of the gold fund: 39,000, two thirds of it on the 2,00,000
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.gold, SLAB.loss])), ['not-now', null, 39000, [200000, 0], [200000, 26000], null]);
    // with the mid cap fund the loss takes its long-term gain in this year: (11,00,000 - 1,25,000) x 12.5% and cess, 1,26,750; then 6,500 and 39,000
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.mid, SLAB.gold, SLAB.loss])), ['compared', 150150, 172250, [200000, 0], [200000, 26000], 3900]);
  });
  test('a loss that takes all of the gain now: nil is then the tax of selling now, and the dates do cost more', () => {
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.gold, SLAB.deep])), ['compared', 0, 39000, [0, 0], [0, 0], -39000]);
  });
  test('gains at the slab rate that differ for another reason: both taxes stand and are not compared', () => {
    // a quarter of the gold fund is short term even in May 2027: now the loss takes its 1,00,000, on the dates it finds nothing to take
    assert.deepEqual(read(at(SLAB_MIXED, [SLAB.gold, SLAB.deep])), ['apart', 0, 39000, [0, 100000], [0, 0], null]);
    assert.deepEqual(read(at(SLAB_MIXED, [SLAB.gold])), ['not-now', null, 39000, [400000, 100000], [300000, 39000], null], 'without the loss that part is at the slab rate both ways');
  });
  test('every gain on the dates at the slab rate and a loss alone in the other year: no figure, never nil', () => {
    const next = { [SLAB.bond]: 'later' as const };
    // the debt fund goes a year later: the loss of 1,00,000 takes half of its 2,00,000 now, and finds nothing in 2026-27
    assert.deepEqual(read(at(SLAB_BOOK, [SLAB.bond, SLAB.loss], next)), ['apart', null, null, [100000, 200000], [0, 0], null]);
    // a long-term loss takes no gain at the slab rate: the same 2,00,000 both ways, and no figure on either side
    const long = { book: SLAB_BOOK.book, flows: [flow(TWO, SLAB.loss, [2022, 1, 5], 'Purchase', 50, -1000000), ...SLAB_BOOK.flows.filter((f) => !f.includes(SLAB.loss))] };
    assert.deepEqual(read(at(long, [SLAB.bond, SLAB.loss], next)), ['slab', null, null, [200000, 200000], [0, 0], null]);
    // a gain with a rate, nil under the exemption of 2026-27, is a figure: 1,20,000 long term
    const small = { book: SLAB_BOOK.book.map((r) => (r.name === SLAB.mid ? { ...r, units: 4000, invested: 100000, mv: 220000 } : r)), flows: [flow(TWO, SLAB.mid, [2022, 2, 10], 'Purchase', 25, -100000), ...SLAB_BOOK.flows.filter((f) => !f.includes(SLAB.mid))] };
    assert.deepEqual(read(at(small, [SLAB.bond, SLAB.mid], next)), ['compared', 0, 0, [200000, 200000], [0, 0], 0]);
  });
  test('whatever the slab rate is, the whole difference is `less`, and that rate on the gains that stand apart less their tax on the dates', () => {
    for (const names of [[SLAB.mid, SLAB.gold], [SLAB.mid, SLAB.gold, SLAB.loss], [SLAB.mid, SLAB.gold, SLAB.bond], [SLAB.gold, SLAB.deep]]) {
      const f = at(SLAB_BOOK, names).family;
      for (const rate of [0, 0.05, 0.2, 0.312]) {
        const now = (f.allNow as number) + rate * (f.slab.allNow as number), then = (f.staged as number) + rate * (f.slab.staged as number);
        near(now - then, (f.less as number) + rate * f.turned.gain - f.turned.tax, `${names.length} sales at ${rate}`);
      }
    }
  });
});

describe('the part of the difference that is surcharge alone (V-260): the band is read on the gains of the plan alone', () => {
  const at = (book: { book: BookRow[]; flows: Cell[][] }, sales: Readonly<Record<string, Sale>>): number[] => { const f = setup(book, sales).run.family; return [f.allNow, f.staged, f.less, f.band].map((x) => Math.round(x as number)); };
  test('gains over 50,00,000 now, under it in each year: 6,71,875 x 10% x 1.04 of the 2,41,475', () => assert.deepEqual(at(BAND_BOOK, { [F]: {} }), [940225, 698750, 241475, 69875]));
  test('a long-term fund that waits a year changes the surcharge and nothing else', () => assert.deepEqual(at(BAND_ALONE, { [F]: {}, [FUND.mid]: { when: 'later' } }), [840125, 763750, 76375, 76375]));
  test('a higher band on the dates: the part is below zero', () => assert.deepEqual(at(COSTS_MORE_BAND, { [F]: {}, [FUND.value]: {} }), [104000, 858000, -754000, -78000]));
  test('no band reached either way: none of it', () => assert.deepEqual(at(COSTS_MORE, { [F]: {}, [FUND.value]: {} }), [0, 52000, -52000, 0]));
});

describe('a surcharge rate entered for an investor (D469, D512): that rate if everything is sold now and on every date', () => {
  const run = (book: { book: BookRow[]; flows: Cell[][] }, sales: Readonly<Record<string, Sale>>, rates: Readonly<Record<string, number>>, asOn?: DayNumber): PlanStages => setup(book, sales, asOn, rates).run;
  const figures = (f: PlanStages['family']): number[] => [f.allNow, f.staged, f.less, f.band].map((x) => Math.round(x as number));
  const ONCE = { [F]: {} }, YEAR_LATER = { [F]: {}, [FUND.mid]: { when: 'later' as const } };
  test('15% both ways: 8,21,875 x 1.15 x 1.04 now; 4,21,875 and 2,50,000 with the same on the dates; nothing of the difference is surcharge alone', () => {
    const r = run(BAND_BOOK, ONCE, { [ONE]: 15 });
    near(r.family.allNow, 982962.5, 'now'); near(r.years[0]!.total, 504562.5, '2026-27'); near(r.years[1]!.total, 299000, '2027-28, at the same rate');
    near(r.family.staged, 803562.5, 'on the dates'); near(r.family.less, 179400, 'less: 1,50,000 x 1.15 x 1.04'); near(r.family.band, 0, 'surcharge alone');
    assert.deepEqual([r.allNow, ...r.years.map((y) => y.tax)].map((t) => t.clients[0]!.step!.rate), [0.15, 0.15, 0.15]);
    assert.equal(r.clients[0]!.surcharge, 'entered');
  });
  test('a long-term fund that waits a year changes nothing once the rate is one: 58,75,000 x 12.5% x 1.15 x 1.04 either way', () => {
    const f = run(BAND_ALONE, YEAR_LATER, { [ONE]: 15 }).family;
    near(f.allNow, 878312.5, 'now'); near(f.staged, 878312.5, 'on the dates'); near(f.less, 0, 'less'); near(f.band, 0, 'surcharge alone');
  });
  test('dates that cost more at one rate: 1,00,000 and 7,50,000, each x 1.15 x 1.04', () => assert.deepEqual(figures(run(COSTS_MORE_BAND, { [F]: {}, [FUND.value]: {} }, { [ONE]: 15 }).family), [119600, 897000, -777400, 0]));
  test('nil entered: cess alone, though the gains of selling everything now reach the first band', () => {
    const r = run(BAND_BOOK, ONCE, { [ONE]: 0 });
    assert.deepEqual([figures(r.family), r.clients[0]!.surcharge], [[854750, 698750, 156000, 0], 'entered']);
  });
  test('a rate above the law\'s cap is held to it, both ways', () => {
    const r = run(BAND_BOOK, ONCE, { [ONE]: 25 });
    near(r.family.allNow, 982962.5, 'now'); near(r.family.staged, 803562.5, 'on the dates'); near(r.family.band, 0, 'surcharge alone');
    assert.equal(r.clients[0]!.surcharge, 'capped');
  });
  test('an entry that is no rate is no entry: by the gains, as without one', () => {
    for (const pct of [-1, 101, Number.NaN]) { const r = run(BAND_BOOK, ONCE, { [ONE]: pct }); assert.deepEqual([figures(r.family), r.clients[0]!.surcharge], [[940225, 698750, 241475, 69875], 'by-gains'], String(pct)); }
  });
  test('a next year with rules of its own: the rate holds there too', () => {
    // as on 30 Sep 2025, bought 5 May 2025: from 6 May 2026 (10,00,000 - 1,25,000) x 12.5% x 1.15 x 1.04; now 10,00,000 x 20% x 1.15 x 1.04
    const r = run(one(F, 'Flexi Cap Fund', 100000, 4000000, 5000000, [[[2025, 5, 5], 40, 4000000]]), ONCE, { [ONE]: 15 }, day(2025, 9, 30));
    assert.deepEqual(r.years.map((y) => [y.fy, y.rates]), [[2026, 'own']]);
    near(r.family.allNow, 239200, 'now'); near(r.family.staged, 130812.5, 'on the date'); near(r.family.band, 0, 'surcharge alone');
  });
  test('gains at the slab rate now, long term on their date: the rate is on the tax there', () => {
    // the gold fund alone: no figure now; 3,00,000 x 12.5% x 1.15 x 1.04 from 6 May 2027
    const alone = run(SLAB_BOOK, { [SLAB.gold]: {} }, { [TWO]: 15 });
    assert.equal(alone.family.ways, 'not-now'); near(alone.family.staged, 44850, 'on the date'); assert.equal(alone.clients[0]!.surcharge, 'entered');
    // beside the mid cap fund: 1,44,375 now and 1,34,375 + 6,250 on the dates, and the gold fund's 37,500 apart, each x 1.15 x 1.04
    const both = run(SLAB_BOOK, { [SLAB.gold]: {}, [SLAB.mid]: {} }, { [TWO]: 15 }).family;
    near(both.allNow, 172672.5, 'now'); near(both.turned.tax, 44850, 'the gold fund\'s'); near((both.staged as number) - both.turned.tax, 168187.5, 'on the dates'); near(both.less, 4485, 'less'); near(both.band, 0, 'surcharge alone');
  });
  test('two investors, one with a rate entered: only the other has a part that is surcharge alone', () => {
    const at = (rates: Readonly<Record<string, number>>) => { const s = setup(BAND_TWO, { [F]: {}, [FUND.mid]: {} }, AS_ON, rates); return [s.client(ONE), s.client(TWO), s.run.family].map((c) => [Math.round(c.less as number), Math.round(c.band as number)]); };
    assert.deepEqual(at({}), [[241475, 69875], [241475, 69875], [482950, 139750]]);
    assert.deepEqual(at({ [ONE]: 15 }), [[179400, 0], [241475, 69875], [420875, 69875]]);
    assert.deepEqual(at({ [ONE]: 15, [TWO]: 10 }), [[179400, 0], [171600, 0], [351000, 0]]);
  });
});

describe('which units go when', () => {
  test('the units held back to the later date go in March with those before them, when they stand at a loss', () => {
    // 1,000 u at 50 (long term by March, gain 10,000) and 500 u at 66 (long term in August 2027, loss 3,000), at 60 a unit
    const s = setup(one(F, 'Flexi Cap Fund', 1500, 83000, 90000, [[[2026, 2, 2], 50, 50000], [[2026, 8, 3], 66, 33000]]), { [F]: {} });
    assert.deepEqual([parts(s.sale(F)), s.sale(F).early, dates(s.run)], [[['march', 1500]], ['loss'], ['march 25 Mar 2027']]);
    // the units at a loss are still short term on the day: the loss is a short-term one
    near(s.sale(F).parts[0]!.lt, 10000, 'long'); near(s.sale(F).parts[0]!.st, -3000, 'short');
  });
  test('units at a loss go now, and newer units at a gain still wait', () => {
    // 1,000 u at 70 (loss 10,000; long term by March) and 500 u at 40 (gain 10,000; August 2027), and 1,000 long-term u at 30
    const s = setup(one(F, 'Flexi Cap Fund', 2500, 120000, 150000, [[[2022, 1, 5], 30, 30000], [[2026, 2, 2], 70, 70000], [[2026, 8, 3], 40, 20000]]), { [F]: {} });
    assert.deepEqual([parts(s.sale(F)), s.sale(F).early, dates(s.run)], [[['now', 2000], ['later', 500]], ['loss'], ['now 30 Sep 2026', 'later 4 Aug 2027']]);
  });
  test('a fund no date makes long term goes now: bought after 1 Apr 2023 in debt, or too recent for its 24 months', () => {
    const debt = setup(one(FUND.bond, 'Corporate Bond Fund', 1000, 10000, 12000, [[[2026, 8, 3], 10, 10000]], {}, 'Debt'), { [FUND.bond]: {} });
    assert.deepEqual([parts(debt.sale(FUND.bond)), debt.sale(FUND.bond).early], [[['now', 1000]], ['no-date']]);
    // A commodity fund is long term after 24 months: 600 u of May 2025 wait for 6 May 2027; 400 u of August 2026 (long term in 2028) go with them
    const gold = 'Sample Sigma Gold Fund - Regular Plan - Growth';
    const g = setup(one(gold, 'Gold', 1000, 10000, 15000, [[[2025, 5, 5], 10, 6000], [[2026, 8, 3], 10, 4000]], {}, 'Commodity'), { [gold]: {} });
    assert.equal(g.lots.positions[0]?.taxRule, INST.commodityMf);
    assert.deepEqual([parts(g.sale(gold)), g.sale(gold).early, dates(g.run)], [[['later', 1000]], ['no-date'], ['later 6 May 2027']]);
    near(g.sale(gold).parts[0]!.st, 2000, 'the recent units are short term on the day');
  });
  test('units long term between March and the year\'s end wait for its first dealing day', () => {
    // bought 28 Mar 2026: long term from 29 March 2027, after the March date
    const s = setup(one(F, 'Flexi Cap Fund', 100, 5000, 6000, [[[2026, 3, 28], 50, 5000]]), { [F]: {} });
    assert.deepEqual([parts(s.sale(F)), dates(s.run)], [[['later', 100]], ['later 1 Apr 2027']]);
  });
  test('a later day that is a week-end moves to the Monday', () => {
    // bought 14 May 2026: long term from Saturday 15 May 2027
    const s = setup(one(F, 'Flexi Cap Fund', 100, 5000, 6000, [[[2026, 5, 14], 50, 5000]]), { [F]: {} });
    assert.deepEqual(dates(s.run), ['later 17 May 2027']);
  });
  test('the adviser\'s word: all now; nothing before March; all in the next year', () => {
    const at = (when: SaleWhen): PlanStages => setup(STAGES_BOOK, { [F]: { when } }).run;
    const now = at('now'), march = at('march'), later = at('later');
    assert.deepEqual([parts(now.sales[0]!), now.sales[0]!.early, dates(now)], [[['now', 270000]], ['word'], ['now 30 Sep 2026']]);
    near(now.family.less, 0, 'sold now both ways: no difference');
    assert.deepEqual([parts(march.sales[0]!), dates(march)], [[['march', 240000], ['later', 30000]], ['march 25 Mar 2027', 'later 6 May 2027']]);
    assert.deepEqual([parts(later.sales[0]!), dates(later)], [[['later', 270000]], ['later 6 May 2027']]);
    assert.deepEqual([now, march, later].map((r) => r.sales[0]!.when), ['now', 'march', 'later']);
    // the word stands above the loss: a fund at a loss waits for the date the adviser sets
    assert.deepEqual(parts(setup(STAGES_BOOK, { [FUND.value]: { when: 'march' } }).sale(FUND.value)), [['march', 20000]]);
  });
  test('all in the next year, with every unit long term already: its first dealing day', () => {
    assert.deepEqual(dates(setup(one(F, 'Flexi Cap Fund', 100, 5000, 6000, [[[2022, 1, 5], 50, 5000]]), { [F]: { when: 'later' } }).run), ['later 1 Apr 2027']);
  });
});

describe('the units', () => {
  test('a stage ends on a whole 0.001 unit, never on a part that is still short term, and the stages add up', () => {
    // the file holds 1,000.777 units against 1,000 bought: each lot is scaled by 1.000777, so 600 u are 600.4662 and 400 u 400.3108
    const s = setup(one(F, 'Flexi Cap Fund', 1000.777, 40000, 60046.62, [[[2022, 1, 5], 40, 24000], [[2026, 2, 2], 40, 16000]]), { [F]: {} }).sale(F);
    assert.deepEqual(parts(s), [['now', 600.466], ['march', 400.311]]);
    near(s.parts[0]!.units, 600.466, 'three decimals', 1e-9); near(s.units, 1000.777, 'every unit on file', 1e-9);
    assert.deepEqual(s.parts[0]!.lots.map((l) => l.term), ['long']);
    near(s.parts[0]!.value, 600.466 * 60, 'units at the value per unit', 1e-6); near(s.value, 60046.62, 'the whole value');
    // the gain of a lot is its units x (value per unit less its cost per unit): 60 less 40 scaled to the file's invested value
    near(s.parts[0]!.gain, 600.466 * (60 - 40000 / 1000.777), 'gain', 1e-6);
  });
  test('part of a holding: the oldest units first, so half of the flexi cap fund is long-term units alone', () => {
    const s = setup(STAGES_BOOK, { [F]: { part: 5000 } });
    assert.deepEqual([parts(s.sale(F)), dates(s.run)], [[['now', 135000]], ['now 30 Sep 2026']]);
    near(s.run.family.less, 0, 'one date: nothing changes');
  });
  test('the units of a sale are the plan\'s own (HoldingChange), never worked back from its amount', () => {
    // the plan keeps 29,999.75 units and gives 15,00,000 as what is left of 1,35,00,000: by the amount that would be 30,000 units
    const { lots, holdings, changes, ctx, sale } = setup(STAGES_BOOK, { [F]: {} }), id = sale(F).holdingId;
    const own = changes.map((c) => (c.holdingId === id ? { ...c, after: 150000000, units: { before: 270000, after: 29999.75 } } : c));
    const run = planStages(lots, holdings, own, ctx), s = run.sales[0]!;
    assert.deepEqual([parts(s), s.units, s.perUnit, s.inUnits], [[['now', 200000], ['march', 40000], ['later', 0.25]], 240000.25, 50, true]);
    near(s.value, 240000.25 * 50, 'the value of those units');
    // each year's tax is worked on the units sold in it, handed on as units
    assert.deepEqual(run.years.map((y) => y.tax.sales.map((x) => [x.units, x.whole])), [[[240000, true]], [[0.25, true]]]);
  });
  test('a purchase without a price: the lots are in rupees, and each date sells the units its value stands for', () => {
    // 30,000 of the 50,000 invested is long term now: three fifths of the value, so of the 1,000 units at 60
    const book = one(F, 'Flexi Cap Fund', 1000, 50000, 60000, [[[2022, 1, 5], null, 30000], [[2026, 2, 2], null, 20000]]);
    const s = setup(book, { [F]: {} }).sale(F), part = setup(book, { [F]: { part: 7500 } }).sale(F);
    assert.deepEqual([parts(s), s.units, s.perUnit, s.inUnits], [[['now', 600], ['march', 400]], 1000, 60, false]);
    near(s.parts[0]!.value, 36000, 'three fifths of the value'); near(s.parts[1]!.value, 24000, 'two fifths');
    assert.deepEqual([parts(part), part.units], [[['now', 600], ['march', 150]], 750], 'three quarters of the holding');
  });
  test('a holding without units on file is worked in rupees and gives no unit', () => {
    const s = setup(one(F, 'Flexi Cap Fund', null, 50000, 60000, [[[2022, 1, 5], null, 30000], [[2026, 2, 2], null, 20000]]), { [F]: {} }).sale(F);
    assert.deepEqual([parts(s), s.units, s.perUnit, s.inUnits], [[['now', null], ['march', null]], null, null, false]);
    near(s.parts[0]!.value, 36000, 'three fifths of the value'); near(s.parts[1]!.value, 24000, 'two fifths');
  });
  test('a sale whose lots are not known keeps its units and value, on the date the adviser sets, and has no gain and no tax', () => {
    const s = setup(STAGES_BOOK, { [FUND.focused]: { part: 2500, when: 'march' }, [F]: {} }), x = s.sale(FUND.focused);
    assert.deepEqual([x.leftOut, parts(x), x.gain, x.taxes], ['not-reconciled', [['march', 2500]], null, []]);
    near(x.value, 175000, 'a quarter of 7,00,000');
    assert.equal(s.run.years[0]!.tax.leftOut.length, 1, 'the year names it as left out');
  });
});

describe('whole units of what trades on an exchange (D487)', () => {
  const s = (book: { book: BookRow[]; flows: Cell[][] }, sale: Sale = {}): StagedSale => setup(book, { [ETF]: sale }).sale(ETF);
  test('an exchange-traded fund bought in three lots, sold across March and the next financial year: each date sells whole units, and they add up to the sale', () => {
    const x = s(ETF_BOOK);
    assert.deepEqual([parts(x), x.units, x.perUnit, x.early], [[['now', 100], ['march', 60], ['later', 41]], 201, 250, []]);
    assert.ok(x.parts.every((p) => Number.isInteger(p.units)), 'whole units, exactly');
    // gains: 100 x 100; 0.4 x 100 + 59.6 x 50; 0.7 x 50 + 40.3 x 30; no unit goes before it is long term
    x.parts.forEach((p, i) => { near(p.gain, [10000, 3020, 1244][i]!, `gain ${p.key}`); near(p.value, (p.units as number) * 250, `value ${p.key}`, 1e-6); near(p.st, 0, `${p.key}: nothing short term`); });
  });
  test('a sale of a part of it: whole units too', () => {
    assert.deepEqual(parts(s(ETF_BOOK, { part: 7500 })), [['now', 100], ['march', 51]]); // three quarters of 201 units is 150.75
  });
  test('the unit a date falls inside goes with the first date where its younger part would wait for no gain', () => {
    // 100.4 units long term now; 20.3 bought at 260, a loss of 10 a unit, and 40.3 bought at 200, both long term by March and together at a gain
    const book = one(ETF, 'Index Fund', 161, 15060 + 5278 + 8060, 40250, [[[2022, 1, 5], 150, 15060], [[2026, 2, 2], 260, 5278], [[2026, 2, 9], 200, 8060]], { product: 'ETF' });
    const x = s(book);
    assert.deepEqual([parts(x), x.units], [[['now', 101], ['march', 60]], 161]);
    near(x.parts[0]!.gain, 100.4 * 100 - 0.6 * 10, 'the gain of the first date');
  });
  test('a part of a unit on file goes with the last date, so that nothing of the holding is left', () => {
    const book = one(ETF, 'Index Fund', 150.5, 100 * 150 + 50.5 * 200, 150.5 * 250, [[[2022, 1, 5], 150, 15000], [[2026, 2, 2], 200, 10100]], { product: 'ETF' });
    assert.deepEqual(parts(s(book)), [['now', 100], ['march', 50.5]]);
  });
  test('a purchase without a price, the lots in rupees: whole units all the same', () => {
    // 20,000 of the 36,000 invested is long term now: 111.67 of the 201 units by value
    const book = one(ETF, 'Index Fund', 201, 36000, 50250, [[[2022, 1, 5], null, 20000], [[2026, 2, 2], null, 16000]], { product: 'ETF' });
    const x = s(book);
    assert.deepEqual([parts(x), x.inUnits], [[['now', 111], ['march', 90]], false]);
    near(x.parts[0]!.value, 111 * 250, 'the value of whole units', 1e-6);
  });
  test('a mutual fund of the same lots goes to three decimals', () => {
    const book = { book: ETF_BOOK.book.map((r) => ({ ...r, product: MF })), flows: ETF_BOOK.flows }; // what is kept is a mutual fund already
    assert.deepEqual(parts(s(book)), [['now', 100.4], ['march', 60.3], ['later', 40.3]]);
  });
});

describe('the years', () => {
  test('a next year the rule table holds goes by its own rules, with its own exemption', () => {
    // as on 30 Sep 2025: 2026-27 is in the table. 1,00,000 u bought 5 May 2025 at 40, at 50 a unit: a gain of 10,00,000
    const s = setup(one(F, 'Flexi Cap Fund', 100000, 4000000, 5000000, [[[2025, 5, 5], 40, 4000000]]), { [F]: {} }, day(2025, 9, 30));
    assert.deepEqual([dates(s.run), s.run.years.map((y) => [y.fy, y.rates])], [['later 6 May 2026'], [[2026, 'own']]]);
    // all now: 10,00,000 x 20% and cess; in stages: (10,00,000 - 1,25,000) x 12.5% and cess
    near(s.run.family.allNow, 208000, 'all now'); near(s.run.family.staged, 113750, 'in stages');
  });
  test('from the March date on there are two dates at most', () => {
    const s = setup(one(F, 'Flexi Cap Fund', 200, 8000, 10000, [[[2022, 1, 5], 40, 4000], [[2026, 3, 29], 40, 4000]]), { [F]: { when: 'march' } }, day(2027, 3, 29));
    assert.deepEqual([parts(s.sale(F)), dates(s.run), s.sale(F).when], [[['now', 100], ['later', 100]], ['now 29 Mar 2027', 'later 1 Apr 2027'], null]);
  });
  test('no tax figure where the review\'s own year is not in the rule table: the units and the gains stand', () => {
    const s = setup(one(F, 'Flexi Cap Fund', 200, 8000, 10000, [[[2022, 1, 5], 40, 4000], [[2027, 6, 1], 40, 4000]]), { [F]: {} }, day(2027, 9, 30));
    assert.deepEqual([s.run.family, s.sale(F).taxes.map((x) => x.tax)], [{ ways: 'unknown', allNow: null, staged: null, slab: { allNow: null, staged: null }, turned: { gain: 0, tax: 0 }, less: null, band: null }, [null, null]]);
    assert.deepEqual([parts(s.sale(F)), dayToYmd(s.run.dates[1]!.day).y], [[['now', 100], ['later', 100]], 2028]);
    near(s.sale(F).gain, 2000, 'the gain');
  });
});

describe('whatever the lots are: forty funds of invented lots, exchange-traded ones among them, part or whole, three times over', () => {
  // a small generator with a fixed seed: the same books in every run
  const book = (seed: number) => {
    let x = seed;
    const next = (n: number): number => { x = (x * 48271) % 2147483647; return x % n; };
    const kinds = [['Flexi Cap Fund', 'Equity', MF], ['Mid Cap Fund', 'Equity', MF], ['Corporate Bond Fund', 'Debt', MF], ['Gold', 'Commodity', MF], ['ELSS', 'Equity', MF], ['Index Fund', 'Equity', 'ETF']] as const;
    const rows: BookRow[] = [], flows: Cell[][] = [], sales: Record<string, Sale> = {};
    for (let i = 0; i < 40; i++) {
      const name = `Sample Tau ${i} Fund - Regular Plan - Growth`, [cat, asset, product] = kinds[next(6)]!, who = i % 3 === 0 ? TWO : ONE, nav = 20 + next(9000) / 100;
      const lots = Array.from({ length: 1 + next(5) }, () => ({ units: 1 + next(900000) / 1000, price: nav * (0.5 + next(600) / 1000), ymd: [[2021, 2024, 2025, 2026, 2026, 2026][next(6)]!, 1 + next(8), 1 + next(28)] as [number, number, number] }));
      const units = lots.reduce((s, l) => s + l.units, 0);
      rows.push(hold(who, name, cat, asset, product, Math.round(units * 1000) / 1000, lots.reduce((s, l) => s + l.units * l.price, 0), units * nav));
      for (const l of lots) flows.push(flow(who, name, l.ymd, 'Purchase', l.price, -l.units * l.price));
      sales[name] = next(3) === 0 ? { part: 500 + next(9000) } : {};
    }
    return setup({ book: rows, flows }, sales);
  };
  for (const seed of [11, 2027, 90210]) test(`seed ${seed}: the units add up, the oldest go first, and no unit waits for nothing`, () => {
    const { run, holdings } = book(seed), days = new Map(run.dates.map((d) => [d.key, d.day])), step = new Map(holdings.map((h) => [h.id, h.product === 'ETF' ? 1 : 0.001]));
    assert.equal(run.sales.length, 40);
    assert.ok(run.dates.length <= 3 && run.dates.every((d) => isDealingDay(d.day)));
    let waited = 0, listed = 0;
    for (const s of run.sales) {
      if (s.leftOut !== null || s.parts.length === 0) continue;
      const whole = step.get(s.holdingId)!;
      if (whole === 1 && s.parts.length > 1) listed++;
      const at = s.parts.flatMap((p) => p.lots.map((l) => ({ l, key: p.key })));
      near(s.parts.reduce((z, p) => z + (p.units as number), 0), s.units as number, `${s.name}: the units of its dates`, 1e-6);
      near(s.parts.reduce((z, p) => z + p.value, 0), s.value, `${s.name}: the value of its dates`, 1e-6);
      s.parts.forEach((p, i) => {
        near(p.value, (p.units as number) * (s.perUnit as number), `${s.name}: units at the value of one unit`, 1e-4);
        if (i < s.parts.length - 1) near((p.units as number) / whole, Math.round((p.units as number) / whole), `${s.name}: a whole step of ${whole} unit`, 1e-6);
      });
      for (let i = 1; i < at.length; i++) assert.ok(at[i - 1]!.l.day <= at[i]!.l.day, `${s.name}: the oldest units first`);
      const helped = !s.early.includes('no-date') && !s.early.includes('loss'), later = at.filter((x) => x.key !== 'now');
      waited += later.length;
      // a unit a date falls inside can go with the first date, where its younger part would wait for no gain: less than one step
      if (helped) assert.ok(later.filter((x) => x.l.term !== 'long').reduce((z, x) => z + x.l.units, 0) < whole, `${s.name}: what waits is long term on its date`);
      // what is sold on a later date holds a unit that was not long term on the review's date, unless it only follows older units
      s.parts.forEach((p, i) => { if (p.key !== 'now' && i === 0) assert.ok(p.longFrom !== null && p.longFrom > AS_ON && p.longFrom <= days.get(p.key)!, `${s.name}: it waits for a reason`); });
      if ((s.gain as number) <= 0) assert.deepEqual(s.parts.map((p) => p.key), ['now'], `${s.name}: at a loss, now`);
    }
    assert.ok(waited > 10 && listed > 0, `${waited} lots wait, ${listed} exchange-traded funds go on two dates or more`);
    // the tax of the funds is the tax of their investors, year by year, and all now is the plan's own
    for (const y of run.years) for (const c of y.tax.clients) near(run.sales.filter((s) => s.clientId === c.clientId).reduce((z, s) => z + (s.taxes.find((x) => x.fy === y.fy)?.tax ?? 0), 0), c.total.kind === 'value' ? c.total.v : 0, `${c.clientLabel} ${y.fy}`);
    near(run.clients.reduce((z, c) => z + (c.allNow as number), 0), run.family.allNow as number, 'all now');
  });
});

describe('the classes the stages read', () => {
  test('every row has its holding period in the class table, and an equity fund turns long term after twelve months', () => {
    const eq = i21ByInst().get(INST.equityMf)!;
    assert.equal(formatDay(longTermFrom(eq, day(2026, 5, 5), false)!), '6 May 2027');
    assert.equal(formatDay(longTermFrom(i21ByInst().get(INST.commodityMf)!, day(2026, 5, 5), false)!), '6 May 2028');
  });
});
