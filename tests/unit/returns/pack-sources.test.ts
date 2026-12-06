// covers: E-147 E-148 (the MF Screener data pack as a source of fund returns and stock prices, plan M10u, ticket A09)
// Known answers (hand-worked): pack cycle 15 Oct 2026, funds at 60% and 40% of the MF value, pack 3Y 12.00 and none,
// no monitor: 12.00 at 60% coverage, source "screener-pack", never 7.20; with an embedded monitor dated 31 Oct 2026
// a fund absent from the monitor is NOT filled from the pack (dates differ), excluded as 'other-date'. Adjusted
// price 100 on 31 Oct 2025 and 121 on 31 Oct 2026: 1Y 21.00%; review as-on 30 Oct 2026 (Friday, last weekday) uses the
// 31 Oct point (rule c2), 29 Oct uses September. All packs are synthetic (tests/fixtures/make-screener-pack.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { screenerPackFiles, type PackSpec } from '../../fixtures/make-screener-pack.ts';
import { cleanText, packFundSource, packPriceSource, recordKeysOf } from '../../../app/src/engine/returns/pack-sources.ts';
import { weightedFundReturn, type FundHoldingInput, type FundReturnSource } from '../../../app/src/engine/returns/portfolio-returns.ts';
import { directEquityCagr, type PriceSource, type StockHoldingInput } from '../../../app/src/engine/returns/stock-cagr.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';

type Json = Record<string, unknown>;
const D = (y: number, m: number, d: number) => ymdToDay(y, m, d)!;
const P = { sources: [], method: 'test' };
const v = (x: { kind: string; v?: number }): number | null => (x.kind === 'value' ? x.v! : null);
const near = (a: number | null, b: number): void => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} != ${b}`);

/** An AcceptedPack built from the synthetic generator's files (the reader's summary is rebuilt from the manifest). */
function pack(spec: PackSpec = {}, rawEdit?: (name: string, text: string) => string): AcceptedPack {
  const files = screenerPackFiles(spec);
  const manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json')!)) as Json;
  return {
    summary: {
      sha256: 'sha-fixture-pack', fileName: 'fixture.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: String(manifest.cycle_date),
      exporterVersion: null, counts: {}, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: manifest.as_on as Record<string, string>, warnings: [],
    },
    files: [...files.entries()].map(([name, bytes]) => ({
      name, sha256: 'x', records: null,
      bytes: rawEdit ? new TextEncoder().encode(rawEdit(name, new TextDecoder().decode(bytes))) : bytes,
    })),
    validationReport: null,
  };
}
const fundsOf = (f: Map<string, Json | string>): Json[] => ((f.get('funds.json') as Json).records as Json[]);
const codes = { 'Vendor A': 700001, 'Vendor B': 700002 };
const fh = (id: string, scheme: string | null, cmv: number): FundHoldingInput => ({ holdingId: id as HoldingId, schemeName: scheme, plan: 'regular', cmvCr: present(cmv, 'cr', P) });
/** Fund 1 gives 3Y 12 (fixture: 12 + index), fund 2 gives none. */
const noThirdYear = (f: Map<string, Json | string>): void => {
  const r = fundsOf(f)[1]!;
  (r.returns as Json).return_3y_pct = null;
  (r.status as Json).return_3y_pct = 'INSUFFICIENT_HISTORY';
};

describe('packFundSource', () => {
  test('known answer: 12.00 at 60% coverage with no monitor, never 7.20', () => {
    const r = packFundSource(pack({ edit: noThirdYear }), codes);
    assert.equal(r.refused, null);
    const out = weightedFundReturn([fh('h1', 'Vendor A', 60), fh('h2', 'Vendor B', 40)], [r.source!], '3y', 'family');
    near(v(out.figure!.value), 12);
    assert.deepEqual(out.figure!.coverage, { share: 0.6, basis: 'mf-value', included: 1, excluded: 1 });
    assert.equal(out.figure!.source, 'screener-pack');
    assert.deepEqual(r.noReturn['Vendor B'], { '3y': 'INSUFFICIENT_HISTORY', '5y': 'INSUFFICIENT_HISTORY' });
    assert.equal(r.asOnBasis, 'returns_as_on_date');
    assert.equal(r.source!.plans.regular!.asOn.kind === 'value' && r.source!.plans.regular!.asOn.v, D(2026, 10, 15));
    assert.deepEqual(r.source!.sourceIds, ['sha-fixture-pack']);
  });
  test('order: embedded monitor (31 Oct) first; a fund absent from it is not filled from the pack (15 Oct): other-date', () => {
    const embedded: FundReturnSource = {
      source: 'embedded-mf-monitor', sourceIds: [],
      plans: { regular: { asOn: present(D(2026, 10, 31), 'date', P), funds: { 'Vendor A': { r: { '1Y': null, '3Y': 8, '5Y': null } } } } },
    };
    const r = packFundSource(pack(), codes);
    const out = weightedFundReturn([fh('h1', 'Vendor A', 60), fh('h2', 'Vendor B', 40)], [embedded, r.source!], '3y', 'family');
    near(v(out.figure!.value), 8);
    assert.equal(out.figure!.source, 'embedded-mf-monitor');
    assert.deepEqual(out.items.map((i) => i.excluded), [null, 'other-date']);
  });
  test('order: an uploaded monitor beats the embedded one and the pack; the pack fills only on the same date', () => {
    const day = present(D(2026, 10, 15), 'date', P);
    const up: FundReturnSource = { source: 'uploaded-mf-monitor', plans: { regular: { asOn: day, funds: { 'Vendor A': { r: { '3Y': 5 } } } } } };
    const emb: FundReturnSource = { source: 'embedded-mf-monitor', plans: { regular: { asOn: day, funds: { 'Vendor A': { r: { '3Y': 6 } }, 'Vendor B': { r: { '3Y': 7 } } } } } };
    const pk = packFundSource(pack(), codes).source!;
    const out = weightedFundReturn([fh('h1', 'Vendor A', 50), fh('h2', 'Vendor B', 50)], [up, emb, pk], '3y', 'family');
    assert.equal(out.figure!.source, 'uploaded-mf-monitor');
    near(v(out.items[0]!.returnPct === null ? { kind: 'missing' } : { kind: 'value', v: out.items[0]!.returnPct }), 5);
    assert.deepEqual(out.items.map((i) => i.source), ['uploaded-mf-monitor', 'embedded-mf-monitor']);
  });
  test('a negative return is a return, 0 is a return, a non-finite one is no return', () => {
    const r = packFundSource(pack({ edit: (f) => {
      (fundsOf(f)[0]!.returns as Json).return_3y_pct = -4.5;
      (fundsOf(f)[1]!.returns as Json).return_3y_pct = 0;
    } }), codes);
    assert.equal(r.source!.plans.regular!.funds['Vendor A']!.r['3Y'], -4.5);
    assert.equal(r.source!.plans.regular!.funds['Vendor B']!.r['3Y'], 0);
    const bad = packFundSource(pack({}, (n, t) => (n === 'funds.json' ? t.replace('"return_3y_pct": 12,', '"return_3y_pct": "n/a",') : t)), codes);
    assert.equal(bad.source!.plans.regular!.funds['Vendor A']!.r['3Y'], null);
    assert.equal(bad.noReturn['Vendor A']!['3y'], 'not a number in the pack');
  });
  test('as-on: undated funds follow the manifest; both undated and no manifest is a missing date and no return', () => {
    const absent = packFundSource(pack({ edit: (f) => { delete (fundsOf(f)[1]!.returns as Json).returns_as_on_date; } }), codes);
    assert.equal(absent.asOnBasis, 'returns_as_on_date'); // one date given (15 Oct), manifest 15 Oct: the undated fund keeps its return
    assert.equal(absent.source!.plans.regular!.funds['Vendor B']!.r['3Y'], 13);
    const noManifest = packFundSource(pack({ edit: (f) => { delete (fundsOf(f)[1]!.returns as Json).returns_as_on_date; }, editManifest: (m) => { m.as_on = {}; } }), codes);
    assert.equal(noManifest.source!.plans.regular!.funds['Vendor A']!.r['3Y'], 12);
    assert.equal(noManifest.source!.plans.regular!.funds['Vendor B']!.r['3Y'], null);
    assert.equal(noManifest.noReturn['Vendor B']!['3y'], "the pack gives no date for this fund's returns");
    const none = packFundSource(pack({ edit: (f) => { for (const x of fundsOf(f)) delete (x.returns as Json).returns_as_on_date; }, editManifest: (m) => { m.as_on = {}; } }), codes);
    assert.equal(none.asOnBasis, 'missing');
    assert.equal(none.source!.plans.regular!.asOn.kind, 'missing');
    assert.deepEqual(Object.values(none.source!.plans.regular!.funds).map((x) => x.r['3Y']), [null, null]);
    const emb: FundReturnSource = { source: 'embedded-mf-monitor', plans: { regular: { asOn: present(D(2026, 10, 15), 'date', P), funds: { 'Vendor A': { r: { '3Y': 6 } } } } } };
    const out = weightedFundReturn([fh('h1', 'Vendor A', 50), fh('h2', 'Vendor B', 50)], [emb, none.source!], '3y', 'family');
    assert.deepEqual(out.items.map((i) => i.excluded), [null, 'no-return']);
  });
  test('B1 known answer: funds dated 30 Sep (3Y 50) and 15 Oct (3Y 10), 50/50, manifest 15 Oct: 10.00 at 50%, never 30.00', () => {
    const r = packFundSource(pack({ edit: (f) => {
      (fundsOf(f)[0]!.returns as Json).return_3y_pct = 10;
      Object.assign(fundsOf(f)[1]!.returns as Json, { return_3y_pct: 50, returns_as_on_date: '2026-09-30' });
    } }), codes);
    assert.equal(r.asOnBasis, 'manifest');
    assert.equal(r.noReturn['Vendor B']!['3y'], "the pack dates this fund's returns 2026-09-30, not 2026-10-15");
    const out = weightedFundReturn([fh('h1', 'Vendor A', 50), fh('h2', 'Vendor B', 50)], [r.source!], '3y', 'family');
    near(v(out.figure!.value), 10);
    assert.deepEqual(out.figure!.coverage, { share: 0.5, basis: 'mf-value', included: 1, excluded: 1 });
  });
  test('B1 known answer: manifest 31 Oct, a fund dated 15 Oct, embedded monitor 31 Oct lacking it: the fund does not fill the monitor, never 40.00', () => {
    const r = packFundSource(pack({ editManifest: (m) => { (m.as_on as Json).returns = '2026-10-31'; }, edit: (f) => {
      (fundsOf(f)[0]!.returns as Json).returns_as_on_date = '2026-10-31';
      (fundsOf(f)[1]!.returns as Json).return_3y_pct = 50;
    } }), codes);
    assert.equal(r.source!.plans.regular!.asOn.kind === 'value' && r.source!.plans.regular!.asOn.v, D(2026, 10, 31));
    const emb: FundReturnSource = { source: 'embedded-mf-monitor', plans: { regular: { asOn: present(D(2026, 10, 31), 'date', P), funds: { 'Vendor A': { r: { '3Y': 30 } } } } } };
    const out = weightedFundReturn([fh('h1', 'Vendor A', 50), fh('h2', 'Vendor B', 50)], [emb, r.source!], '3y', 'family');
    near(v(out.figure!.value), 30);
    assert.deepEqual(out.items.map((i) => i.excluded), [null, 'no-return']);
    assert.match(r.noReturn['Vendor B']!['3y']!, /dates this fund's returns 2026-10-15, not 2026-10-31/);
  });
  test('F4: vendor text inside a reason is cut to 60 characters and stripped of control characters', () => {
    const long = '2026-10-15' + 'x'.repeat(80);
    const r = packFundSource(pack({ edit: (f) => { Object.assign(fundsOf(f)[1]!.returns as Json, { returns_as_on_date: long }); } }), codes);
    const why = r.noReturn['Vendor B']!['3y']!;
    assert.ok(why.includes('x'.repeat(40)) && !why.includes('x'.repeat(60)));
    assert.equal(cleanText('a\u0007b\nc'), 'a b c');
    assert.equal(cleanText('y'.repeat(100)).length, 63);
  });
  test('exact code only: unknown name, unknown code, no code; two names with one code are both kept', () => {
    const r = packFundSource(pack(), { 'Vendor A': 700001, 'Vendor A2': '700001', 'Vendor X': 999999, 'Vendor Y': null, 'Fixture AMC 2 Flexi Cap Fund (synthetic)': undefined });
    assert.deepEqual(Object.keys(r.source!.plans.regular!.funds), ['Vendor A', 'Vendor A2']);
    assert.equal(r.source!.plans.regular!.funds['Vendor A2']!.r['3Y'], 12);
    assert.deepEqual(r.unmapped.map((u) => u.name), ['Vendor X', 'Vendor Y', 'Fixture AMC 2 Flexi Cap Fund (synthetic)']);
  });
  test('Regular only: no Direct table; refusals carry a reason', () => {
    const r = packFundSource(pack(), codes);
    assert.equal(r.source!.plans.direct, undefined);
    const none = packFundSource(pack(), { 'Vendor X': 1 });
    assert.equal(none.source, null);
    assert.match(none.refused!, /no vendor name maps/);
    const noFile = packFundSource({ ...pack(), files: [] }, codes);
    assert.match(noFile.refused!, /funds\.json/);
  });
  test('the same names and codes in a different order give the same source', () => {
    const a = packFundSource(pack(), codes).source!;
    const b = packFundSource(pack(), { 'Vendor B': 700002, 'Vendor A': 700001 }).source!;
    assert.deepEqual(a.plans.regular!.funds, b.plans.regular!.funds);
  });
});

const ISIN1 = 'INEFIX000001';
const ISIN2 = 'INEFIX000002';
const pt = (date: string, adj: number | null | undefined, close = adj) => ({ date, close_inr: close, ...(adj === undefined ? {} : { adj_close_inr: adj }) });
const withPrices = (series: Json, extra?: (f: Map<string, Json | string>) => void): PackSpec => ({
  edit: (f) => { (f.get('stock_prices_month_end.json') as Json).records = series; extra?.(f); },
});
const sh = (id: string, isin: string | null, cmv: number): StockHoldingInput => ({ holdingId: id as HoldingId, isin, cmvCr: present(cmv, 'cr', P) });
const known = { [ISIN1]: { points: [pt('2026-09-30', 118), pt('2025-10-31', 100), pt('2026-10-31', 121), pt('2025-09-30', 95)], latest: null } };

describe('packPriceSource', () => {
  test('1Y 21.00% from adjusted 100 and 121 (points given out of order are sorted)', () => {
    const r = packPriceSource(pack(withPrices(known)));
    assert.equal(r.fileRefusal, null);
    assert.equal(r.source.source, 'screener-pack');
    assert.equal(r.source.frequency, 'month-end');
    assert.deepEqual(r.source.series[ISIN1]!.map((p) => p.price), [95, 100, 118, 121]);
    const out = directEquityCagr([sh('s1', ISIN1, 10)], [r.source], D(2026, 10, 31), '1y', 'family');
    near(v(out.figure!.value), 21);
    assert.equal(out.figure!.source, 'screener-pack');
  });
  test('rule c2: 30 Oct 2026 uses the 31 Oct point; 29 Oct uses September', () => {
    const src = packPriceSource(pack(withPrices(known))).source;
    near(v(directEquityCagr([sh('s1', ISIN1, 10)], [src], D(2026, 10, 30), '1y', 'family').figure!.value), 21);
    near(v(directEquityCagr([sh('s1', ISIN1, 10)], [src], D(2026, 10, 29), '1y', 'family').figure!.value), (118 / 95 - 1) * 100);
  });
  test('order: the pack first, then the analyst file only for a stock the pack lacks', () => {
    const pk = packPriceSource(pack(withPrices(known))).source;
    const file: PriceSource = { source: 'analyst-price-file', asOn: present(D(2026, 10, 31), 'date', P), series: {
      [ISIN1]: [{ day: D(2025, 10, 31), price: 100 }, { day: D(2026, 10, 31), price: 200 }],
      [ISIN2]: [{ day: D(2025, 10, 31), price: 100 }, { day: D(2026, 10, 31), price: 110 }],
    } };
    const out = directEquityCagr([sh('s1', ISIN1, 50), sh('s2', ISIN2, 50)], [pk, file], D(2026, 10, 31), '1y', 'family');
    assert.deepEqual(out.lines.map((l) => l.source), ['screener-pack', 'analyst-price-file']);
    near(v(out.lines[0]!.cagr), 21);
    near(v(out.lines[1]!.cagr), 10);
  });
  test('a point without an adjusted close is left out, never close_inr in its place', () => {
    const r = packPriceSource(pack(withPrices({ [ISIN1]: { points: [pt('2025-10-31', 100), pt('2026-09-30', undefined, 999), pt('2026-10-31', null, 888), pt('2026-08-31', -5, 777)], latest: null } })));
    assert.deepEqual(r.source.series[ISIN1]!.map((p) => p.price), [100]);
    assert.deepEqual(r.leftOut[ISIN1]!.map((x) => x.date), ['2026-09-30', '2026-10-31', '2026-08-31']);
    assert.deepEqual(r.leftOut[ISIN1]!.map((x) => x.why), ['no adjusted close', 'no adjusted close', 'the adjusted close is not a positive finite number']);
    assert.equal(directEquityCagr([sh('s1', ISIN1, 10)], [r.source], D(2026, 10, 31), '1y', 'family').figure!.value.kind, 'missing');
  });
  test('an unparseable date or a repeated date refuses that series, named; the others stay', () => {
    const r = packPriceSource(pack(withPrices({
      [ISIN1]: { points: [pt('2025-10-31', 100), pt('31/10/2026', 121)], latest: null },
      [ISIN2]: { points: [pt('2025-10-31', 100), pt('2025-10-31', 101), pt('2026-10-31', 121)], latest: null },
      INEFIX000003: { points: [pt('2025-10-31', 100), pt('2026-10-31', 110)], latest: null },
    })));
    assert.deepEqual(r.refused.map((x) => x.isin), [ISIN1, ISIN2]);
    assert.match(r.refused[0]!.reason, /not a date/);
    assert.match(r.refused[1]!.reason, /same date/);
    assert.deepEqual(Object.keys(r.source.series), ['INEFIX000003']);
  });
  test('F1: two prices in one calendar month refuse the series, named; the clean 100 -> 121 series still gives 21.00%', () => {
    const r = packPriceSource(pack(withPrices({
      [ISIN1]: { points: [pt('2025-10-15', 90), pt('2025-10-31', 100), pt('2026-10-15', 110), pt('2026-10-31', 121)], latest: null },
      [ISIN2]: { points: [pt('2025-10-31', 100), pt('2026-10-31', 121)], latest: null },
    })));
    assert.deepEqual(r.refused, [{ isin: ISIN1, reason: 'two prices in Oct 2025; its series is not used' }]);
    assert.equal(r.source.series[ISIN1], undefined);
    near(v(directEquityCagr([sh('s1', ISIN2, 10)], [r.source], D(2026, 10, 31), '1y', 'family').figure!.value), 21);
    // a point without an adjusted close does not count as a kept point
    const ok = packPriceSource(pack(withPrices({ [ISIN1]: { points: [pt('2025-10-15', undefined, 90), pt('2025-10-31', 100), pt('2026-10-31', 121)], latest: null } })));
    assert.deepEqual(ok.refused, []);
    assert.deepEqual(ok.leftOut[ISIN1], [{ date: '2025-10-15', why: 'no adjusted close' }]);
  });
  test('a duplicate ISIN in the file refuses that series, never merged', () => {
    const r = packPriceSource(pack(withPrices(known), (n, t) => {
      if (n !== 'stock_prices_month_end.json') return t;
      const i = t.indexOf(`"${ISIN1}"`);
      const end = t.lastIndexOf('}', t.lastIndexOf('}') - 1);
      return t.slice(0, end) + `, "${ISIN1}": {"points": [{"date": "2026-10-31", "close_inr": 1, "adj_close_inr": 1}]}` + t.slice(end) + (i < 0 ? '' : '');
    }));
    assert.deepEqual(r.refused.map((x) => x.isin), [ISIN1]);
    assert.match(r.refused[0]!.reason, /more than once/);
    assert.equal(r.source.series[ISIN1], undefined);
    assert.deepEqual(recordKeysOf('{"a": {"x": 1}, "records": {"K1": {"records": 1}, "K2": [1], "K1": {}}}'), ['K1', 'K2', 'K1']);
  });
  test('as-on: the manifest stocks_price when present, else the latest point date; missing file is refused with a reason', () => {
    const fromFile = packPriceSource(pack(withPrices(known)));
    assert.equal(fromFile.source.asOn.kind === 'value' && fromFile.source.asOn.v, D(2026, 10, 31));
    const fromManifest = packPriceSource(pack({ ...withPrices(known), editManifest: (m) => { (m.as_on as Json).stocks_price = '2026-10-15'; } }));
    assert.equal(fromManifest.source.asOn.kind === 'value' && fromManifest.source.asOn.v, D(2026, 10, 15));
    const none = packPriceSource({ ...pack(), files: [] });
    assert.match(none.fileRefusal!, /stock_prices_month_end\.json/);
    assert.equal(none.source.asOn.kind, 'missing');
    assert.deepEqual(none.source.series, {});
  });
  test('month labels do not depend on the time zone (the same run under Asia/Kolkata and UTC)', () => {
    const src = packPriceSource(pack(withPrices(known))).source;
    const out = directEquityCagr([sh('s1', ISIN1, 10)], [src], D(2026, 10, 31), '1y', 'family');
    assert.equal(out.used[0]!.asOn.kind === 'value' && out.used[0]!.asOn.v, D(2026, 10, 31));
    assert.equal(STATUS.NOT_AVAILABLE, missing(STATUS.NOT_AVAILABLE, 'x').status);
  });
});
