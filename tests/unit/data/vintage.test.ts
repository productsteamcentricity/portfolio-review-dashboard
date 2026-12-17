// covers: E-107 KI-083 (DATA_DATES as the VINTAGE block's per-block as-on dates; asOnOf in app/src/data/refdata.ts)
// The matrix names unit/model/vintage.test.ts; the code is data/refdata.ts, so the test sits at tests/unit/data/.
// Already tested (re-pointed): tests/unit/data/refdata.test.ts asOnOf, against the committed file's own values.
// New: a SYNTHETIC VINTAGE page with hand-worked day numbers, and the KI-083 rule on one page where the MF date and an
// undated PMS block both exist: an undated block is missing and never takes the MF date.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { asOnOf, tableDateOf, type BlockText } from '../../../app/src/data/refdata.ts';
import { parseDayText, ymdToDay } from '../../../app/src/engine/dates.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { REPO } from '../../helpers/pptxgenjs.ts';

const NOT_DATED = 'the embedded data records no as-on date for this block';
const entry = (asOn: string | null, sha: string, extra: object = {}) => ({ asOn, class: 'P', file: 'X.json', records: 1, sha256: sha, source: 'synthetic', ...extra });
/** A fresh page (the loader keeps its parse per page, so each test builds its own). */
const synthetic = (): BlockText => {
  const text = JSON.stringify({
    dataMonth: '2026-10',
    blocks: {
      MF_PERF: entry('2026-10-31', 'sha-mf', { asOnFrom: 'DATA_DATES.performance' }),
      FUND_RANKS_CODES: entry('2026-08-15', 'sha-ranks', { asOnFrom: 'DATA_DATES.ranks' }),
      PMS_PERF: entry(null, 'sha-pms', { asOnStatus: STATUS.NOT_AVAILABLE, asOnReason: NOT_DATED }),
      AIF_PERF: entry(null, 'sha-aif', { asOnStatus: STATUS.NOT_AVAILABLE, asOnReason: NOT_DATED }),
    },
  });
  return (id) => (id === 'refdata-VINTAGE' ? text : null);
};

describe('asOnOf on a synthetic VINTAGE (E-107)', () => {
  test('2026-10-31 is day number 20757 (hand-worked), equal to ymdToDay and parseDayText', () => {
    // 1970 to 2025 is 56 years; leap years in it: 1972, 76, 80, 84, 88, 92, 96, 2000, 04, 08, 12, 16, 20, 24 = 14.
    // Days to 1 Jan 2026 = 56 x 365 + 14 = 20440 + 14 = 20454.
    // Days of Jan to Sep 2026 = 31 + 28 + 31 + 30 + 31 + 30 + 31 + 31 + 30 = 273, so 1 Oct is 20454 + 273 = 20727.
    // 31 Oct is 30 days later: 20757.
    const got = asOnOf('MF_PERF', synthetic());
    assert.equal(got.kind, 'value');
    assert.equal(got.kind === 'value' && got.v, 20757);
    assert.equal(ymdToDay(2026, 10, 31), 20757);
    assert.equal(parseDayText('2026-10-31'), 20757);
  });
  test('the provenance names the block\'s sha256, the data month and the date key', () => {
    const got = asOnOf('MF_PERF', synthetic());
    assert.ok(got.kind === 'value');
    assert.deepEqual(got.prov.sources, ['sha-mf']);
    assert.equal(got.prov.vintage, '2026-10');
    assert.equal(got.prov.asOf, '2026-10-31');
    assert.equal(got.prov.method, 'refdata vintage (DATA_DATES.performance)');
  });
  test('a block at another date keeps its own date: FUND_RANKS_CODES 2026-08-15 is day 20680', () => {
    // 1 Aug 2026 = 20454 + (31 + 28 + 31 + 30 + 31 + 30 + 31 = 212) = 20666; 15 Aug is 14 days later: 20680.
    const page = synthetic();
    const ranks = asOnOf('FUND_RANKS_CODES', page);
    assert.ok(ranks.kind === 'value');
    assert.equal(ranks.v, 20680);
    assert.deepEqual(ranks.prov.sources, ['sha-ranks']);
    // and the MF date is untouched by it: 20757 - 20680 = 77 days apart
    const mf = asOnOf('MF_PERF', page);
    assert.ok(mf.kind === 'value');
    assert.equal(mf.v - ranks.v, 77);
  });
  test('KI-083: PMS and AIF data are missing with NOT AVAILABLE IN SUPPLIED DATA, never the MF date', () => {
    const page = synthetic();
    const mf = asOnOf('MF_PERF', page);
    assert.ok(mf.kind === 'value');
    for (const name of ['PMS_PERF', 'AIF_PERF'] as const) {
      const got = asOnOf(name, page);
      assert.equal(got.kind, 'missing', name);
      assert.ok(got.kind === 'missing');
      assert.equal(got.status, 'NOT AVAILABLE IN SUPPLIED DATA');
      assert.equal(got.reason, NOT_DATED);
      assert.notDeepEqual(got, mf, name);
      assert.equal(got.prov?.asOf, undefined, `${name} carries no date`);
    }
    // and a block the VINTAGE does not list at all is not given the MF date either
    const none = asOnOf('STOCK_RET', page);
    assert.ok(none.kind === 'missing');
    assert.equal(none.reason, 'no vintage record for STOCK_RET');
  });
  test('CR-0018: the PMS and AIF tables take DATA_DATES.pms and .aif; without one, the block\'s missing value; an unreadable one is invalid', () => {
    const page = (legacyDataDates: object): BlockText => {
      const v = { ...JSON.parse(synthetic()('refdata-VINTAGE')!), legacyDataDates };
      return (id) => (id === 'refdata-VINTAGE' ? JSON.stringify(v) : null);
    };
    const p = page({ pms: '30 Nov 2026', aif: 'soon' });
    const pms = tableDateOf('PMS_PERF', p);
    assert.ok(pms.kind === 'value' && pms.v === 20787, '31 Oct is 20757; 30 Nov is 30 days later');
    const aif = tableDateOf('AIF_PERF', p);
    assert.ok(aif.kind === 'missing' && aif.status === STATUS.INVALID_SOURCE);
    const none = page({});
    assert.deepEqual(tableDateOf('PMS_PERF', none), asOnOf('PMS_PERF', none));
  });
});

describe('the committed VINTAGE (E-107)', () => {
  const v = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'VINTAGE.json'), 'utf8')) as {
    dataMonth: string; blocks: Record<string, { asOn: string | null }>; legacyDataDates: Record<string, string>;
  };
  test('PMS_PERF and AIF_PERF have no single date (their tables have one), and no block\'s date is later than the end of the data month', () => {
    assert.equal(v.blocks.PMS_PERF!.asOn, null);
    assert.equal(v.blocks.AIF_PERF!.asOn, null);
    // CR-0018: entries of more than one date; the tables' dates are in legacyDataDates, the benchmark rows' is theirs
    assert.equal(parseDayText(v.legacyDataDates.pms!), parseDayText(v.blocks.PA_BENCH!.asOn!));
    assert.ok(parseDayText(v.legacyDataDates.aif!) !== null);
    // the data month is 2026-12 (read from the file); its last day is 31 Dec 2026 = day 20757 + 30 + 31 = 20818 (31 Oct
    // worked above; November has 30 days, December 31)
    assert.equal(v.dataMonth, '2026-12');
    const monthEnd = 20818;
    for (const [name, b] of Object.entries(v.blocks)) {
      if (b.asOn === null) continue;
      const d = parseDayText(b.asOn);
      assert.ok(d !== null && d <= monthEnd, `${name} ${b.asOn}`);
    }
  });
});
