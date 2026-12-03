// covers: E-149 M12a
// The index series set and its pack part (ingest/index-series-set.ts; the owner's ruling "Keep private" of 3 Dec
// 2026; D-026), on synthetic series only: a set with public (Nifty 500) and private (CRISIL, gold) series goes through
// the part form as JSON text and back unchanged; every malformed form is refused whole, naming the series and the
// point; a public part never carries a private series; the drawdown map takes its series from the set read back.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INDEX_SERIES_CLASS,
  INDEX_SERIES_KEYS,
  INDEX_SERIES_PART_FILE,
  IndexSeriesPartError,
  makeIndexSeriesSet,
  readIndexSeriesPart,
  writeIndexSeriesPart,
  type IndexSeriesPartErrorReason,
} from '../../../app/src/ingest/index-series-set.ts';
import { CONTRACT_VERSION } from '../../../app/src/ingest/screener-pack/contract.ts';
import { compareClassDrawdowns } from '../../../app/src/engine/drawdown-map.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { IndexPoint, IndexSeriesSet } from '../../../app/src/model/index-series.ts';

const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const ME = [day(2026, 1, 31), day(2026, 2, 28), day(2026, 3, 31)];
const AS_ON = ME[2]!;
const CYCLE = '2026-03-31';
const pts = (levels: number[]): IndexPoint[] => levels.map((level, i) => ({ day: ME[i]!, level }));
const SET: IndexSeriesSet = {
  asOn: AS_ON,
  series: { NIFTY_500_TRI: pts([100, 75, 75.125]), CRISIL_COMPOSITE_BOND: pts([1000, 1100.5, 1100.5]), GOLD: pts([100, 120, 120]) },
};
const refused = (reason: IndexSeriesPartErrorReason, where?: RegExp) => (e: unknown): boolean =>
  e instanceof IndexSeriesPartError && e.reason === reason && (where === undefined || where.test(e.message));
/** The part as text and back, as a pack carries it. */
const viaText = (v: unknown): Record<string, any> => JSON.parse(JSON.stringify(v));

describe('the set', () => {
  test('every key has a data class; the five Index TRI series are P, the rest C (owner, "Keep private")', () => {
    assert.equal(INDEX_SERIES_KEYS.length, 11);
    assert.deepEqual(INDEX_SERIES_KEYS.filter((k) => INDEX_SERIES_CLASS[k] === 'P'), ['NIFTY_50_TRI', 'NIFTY_100_TRI', 'NIFTY_500_TRI', 'NIFTY_MIDCAP_150_TRI', 'NIFTY_SMALLCAP_250_TRI']);
  });

  test('makeIndexSeriesSet checks series as the file readers do', () => {
    assert.deepEqual(makeIndexSeriesSet(AS_ON, SET.series), SET);
    assert.throws(() => makeIndexSeriesSet(AS_ON, { NIFTY_9_TRI: pts([1, 2]) }), refused('unknown-series', /NIFTY_9_TRI/));
    assert.throws(() => makeIndexSeriesSet(AS_ON, { GOLD: [] }), refused('no-points'));
    assert.throws(() => makeIndexSeriesSet(AS_ON, { GOLD: pts([1, 0, 1]) }), refused('bad-point', /^point 2 of series GOLD/));
    assert.throws(() => makeIndexSeriesSet(AS_ON, { GOLD: [ME[1], ME[0]].map((d) => ({ day: d!, level: 1 })) }), refused('not-ascending', /^point 2 /));
    assert.throws(() => makeIndexSeriesSet(ME[1]!, { GOLD: pts([1, 1, 1]) }), refused('after-as-on', /^point 3 /));
  });

  test('L2: an as-on date that is not a whole day is refused', () => {
    for (const bad of [NaN, Infinity, 20543.5]) assert.throws(() => makeIndexSeriesSet(bad, SET.series), refused('bad-as-on'), String(bad));
    assert.throws(() => writeIndexSeriesPart({ asOn: NaN, series: {} }, 'public'), refused('bad-as-on'));
  });
});

describe('the pack part', () => {
  test('round trip: a set goes through the part form as JSON text and back unchanged', () => {
    const part = writeIndexSeriesPart(SET, 'pack', CYCLE);
    assert.equal(INDEX_SERIES_PART_FILE, 'index_series.json');
    assert.equal(part.contract_version, CONTRACT_VERSION);
    assert.equal(part.cycle_date, CYCLE);
    assert.equal(part.as_on_date, '2026-03-31');
    assert.deepEqual(Object.keys(part.records), ['NIFTY_500_TRI', 'CRISIL_COMPOSITE_BOND', 'GOLD']);
    assert.deepEqual(part.records.GOLD, {
      series_id: 'GOLD', data_class: 'C', first_date: '2026-01-31', last_date: '2026-03-31', points_count: 3,
      points: [{ point_date: '2026-01-31', level: 100 }, { point_date: '2026-02-28', level: 120 }, { point_date: '2026-03-31', level: 120 }],
    });
    const back = readIndexSeriesPart(viaText(part), 'pack', CYCLE);
    assert.deepEqual(back, SET);
    // and the drawdown map takes its series from the set read back (Nifty 500 -25%, then +1/600: not recovered)
    const r = compareClassDrawdowns(back, { equity: 1, equityMarketCap: null, debt: [], hybrid: 0, gold: 0, silver: 0, reitsInvits: 0 });
    assert.ok(Math.abs(r.comparison!.blend!.result.maxDrawdown! + 0.25) < 1e-12);
  });

  test('a malformed part is refused whole, naming the series and the point', () => {
    const good = (): Record<string, any> => viaText(writeIndexSeriesPart(SET, 'pack', CYCLE));
    const cases: Array<[string, (p: Record<string, any>) => void, IndexSeriesPartErrorReason, RegExp?]> = [
      ['points out of order', (p) => p.records.GOLD.points.reverse(), 'not-ascending', /^point 2 of series GOLD/],
      ['a level of 0', (p) => { p.records.GOLD.points[1].level = 0; }, 'bad-point', /^point 2 of series GOLD/],
      ['a level as text', (p) => { p.records.GOLD.points[1].level = '120'; }, 'bad-point'],
      ['an impossible date', (p) => { p.records.GOLD.points[1].point_date = '2026-02-30'; }, 'bad-point'],
      ['a point after the as-on date', (p) => { p.as_on_date = '2026-03-30'; }, 'after-as-on', /^point 3 /],
      ['a count that differs', (p) => { p.records.GOLD.points_count = 4; }, 'count-mismatch', /series GOLD/],
      ['a last date that differs', (p) => { p.records.GOLD.last_date = '2026-03-30'; }, 'ends-mismatch'],
      ['an unknown series', (p) => { p.records.NIFTY_9_TRI = p.records.GOLD; }, 'unknown-series', /NIFTY_9_TRI/],
      ['a series under another key', (p) => { p.records.SILVER = p.records.GOLD; }, 'id-mismatch', /series SILVER/],
      ['a private series stated public', (p) => { p.records.GOLD.data_class = 'P'; }, 'wrong-class'],
      ['an extra field in a point', (p) => { p.records.GOLD.points[0].currency = 'x'; }, 'extra-field', /^point 1 of series GOLD/],
      ['an extra field in a series', (p) => { p.records.GOLD.name = 'x'; }, 'extra-field', /series GOLD/],
      ['an extra header field', (p) => { p.note = 'x'; }, 'extra-field'],
      ['a missing field', (p) => { delete p.records.GOLD.first_date; }, 'missing-field'],
      ['no points', (p) => { p.records.GOLD.points = []; p.records.GOLD.points_count = 0; }, 'no-points'],
      ['records as a list', (p) => { p.records = []; }, 'records-not-keyed'],
      ['another part', (p) => { p.part = 'funds'; }, 'wrong-part'],
      ['another version', (p) => { p.part_version = 2; }, 'wrong-part'],
      ['another contract', (p) => { p.contract_version = 'other-v1'; }, 'wrong-contract'],
      ['another cycle', (p) => { p.cycle_date = '2026-02-28'; }, 'wrong-cycle'],
      ['no as-on date', (p) => { p.as_on_date = '31/03/2026'; }, 'bad-as-on'],
      // L3: a date in the form of a date that is not a calendar day gets its own reason
      ['an impossible first date', (p) => { p.records.GOLD.first_date = '2026-02-30'; }, 'bad-date', /series GOLD/],
      ['an impossible last date', (p) => { p.records.GOLD.last_date = '2026-13-01'; }, 'bad-date', /series GOLD/],
      ['a first date that is not a date at all', (p) => { p.records.GOLD.first_date = 20260131; }, 'missing-field'],
      // M2: the as-on date is no later than the pack's cycle date
      ['an as-on date after the cycle', (p) => { p.as_on_date = '2026-04-30'; p.records.GOLD.points.push({ point_date: '2026-04-30', level: 1 }); p.records.GOLD.points_count = 4; p.records.GOLD.last_date = '2026-04-30'; }, 'as-on-after-cycle'],
    ];
    for (const [what, spoil, reason, where] of cases) {
      const p = good();
      spoil(p);
      assert.throws(() => readIndexSeriesPart(p, 'pack', CYCLE), refused(reason, where), what);
    }
    assert.throws(() => readIndexSeriesPart([], 'pack', CYCLE), refused('not-an-object'));
    assert.throws(() => writeIndexSeriesPart(SET, 'pack', 'March'), refused('wrong-cycle'));
    // M2: as-on equal to the cycle date is read (above); a far later as-on is refused on writing too, and on the public route
    // (no cycle there) nothing bounds it: a bound against today needs a clock, which the module does not have
    assert.throws(() => writeIndexSeriesPart({ asOn: day(2099, 12, 31), series: {} }, 'pack', CYCLE), refused('as-on-after-cycle'));
    assert.equal(writeIndexSeriesPart({ asOn: day(2099, 12, 31), series: { NIFTY_500_TRI: [{ day: day(2099, 12, 31), level: 1 }] } }, 'public').as_on_date, '2099-12-31');
    // an as-on date before the cycle date is fine
    assert.equal(readIndexSeriesPart(viaText(writeIndexSeriesPart({ asOn: ME[1]!, series: { GOLD: pts([100, 120]) } }, 'pack', CYCLE)), 'pack', CYCLE).asOn, ME[1]);
  });

  test('the public form carries class P only, and no pack header', () => {
    assert.throws(() => writeIndexSeriesPart(SET, 'public'), refused('private-series-in-public', /CRISIL_COMPOSITE_BOND/));
    const pub: IndexSeriesSet = { asOn: AS_ON, series: { NIFTY_50_TRI: pts([1, 2, 3]), NIFTY_500_TRI: pts([100, 75, 75.125]) } };
    const part = viaText(writeIndexSeriesPart(pub, 'public'));
    assert.ok(!('contract_version' in part) && !('cycle_date' in part));
    assert.deepEqual(readIndexSeriesPart(part, 'public'), pub);
    // a private series slipped into a public part, or a pack part read as public: refused
    const spoilt = viaText(part);
    spoilt.records.GOLD = viaText(writeIndexSeriesPart(SET, 'pack', CYCLE)).records.GOLD;
    assert.throws(() => readIndexSeriesPart(spoilt, 'public'), refused('private-series-in-public', /GOLD/));
    assert.throws(() => readIndexSeriesPart(viaText(writeIndexSeriesPart(pub, 'pack', CYCLE)), 'public'), refused('pack-header-in-public'));
    // a public part is no pack part
    assert.throws(() => readIndexSeriesPart(part, 'pack', CYCLE), refused('wrong-contract'));
  });
});
