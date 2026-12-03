// covers: E-149 M12a
// The class-to-index map of the drawdown comparison (engine/drawdown-map.ts; the owner's rulings of 3 Dec 2026) on
// synthetic series. Every figure is worked by hand:
// - all classes, month-end points 31 Jan, 28 Feb, 31 Mar 2026, weights equity 50 (large / mid / small 60 / 30 / 10, so
//   30 / 15 / 5), debt 30 (Composite), hybrid 10, gold 5, REITs and InvITs 5; February returns -20%, -40%, -60%, +10%,
//   -10%, +20%, 0%: 0.3 x 0.8 + 0.15 x 0.6 + 0.05 x 0.4 + 0.3 x 1.1 + 0.1 x 0.9 + 0.05 x 1.2 + 0.05 x 1 = 0.88, so the
//   blend falls 12% and, flat in March, has not recovered;
// - gold with no series: left out, the rest scaled by 1 / 0.95: (0.88 - 0.06) / 0.95 - 1 = -0.13 / 0.95;
// - debt Gilt Fund 1, Long Duration Fund 1, Medium to Long Duration Fund 1, Corporate Bond Fund 1: gilt 0.5, Composite
//   0.5; gilt -10%, Composite flat: -5%;
// - equity alone, market cap 6 / 3 / 1: 0.6 x 0.8 + 0.3 x 0.6 + 0.1 x 0.4 = 0.70: -30%;
// - a hole: Nifty 100 on 1 to 5 Jan at 100, 50, 80, 80, 100 and Composite on 1, 3, 4, 5 Jan at 100 (no 2 Jan), 50 / 50,
//   daily points: the blend uses 1, 3, 4, 5 Jan only (2 Jan never filled): 0.5 x 0.8 + 0.5 = 0.9, so -10%;
// - a row after the as-on date: dropped before anything is measured.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASS_LABEL,
  compareClassDrawdowns,
  DRAWDOWN_CLASS_MAP,
  DRAWDOWN_SERIES,
  GILT_LONG_RANKS,
  isGiltOrLongDuration,
  mapClassWeights,
  NOTE_TEXT,
  type DrawdownClassInput,
  type DrawdownSeriesId,
} from '../../../app/src/engine/drawdown-map.ts';
import { IndexFileError, LAYOUT_HEADERS, readIndexFile } from '../../../app/src/ingest/index-series-files.ts';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { dayToExcelSerial, ymdToDay } from '../../../app/src/engine/dates.ts';
import type { IndexPoint } from '../../../app/src/model/index-series.ts';
import { loadSheetJS, writeXlsx } from '../../helpers/sheetjs.ts';
import config from '../../../app/src/config/performance.json' with { type: 'json' };

const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const ME = [day(2026, 1, 31), day(2026, 2, 28), day(2026, 3, 31)];
const pts = (levels: number[], days: number[] = ME): IndexPoint[] => levels.map((level, i) => ({ day: days[i]!, level }));
const AS_ON = day(2026, 3, 31);
const close = (a: number | null | undefined, b: number): void => assert.ok(a !== null && a !== undefined && Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

const ALL: Partial<Record<DrawdownSeriesId, IndexPoint[]>> = {
  NIFTY_100_TRI: pts([100, 80, 80]),
  NIFTY_MIDCAP_150_TRI: pts([100, 60, 60]),
  NIFTY_SMALLCAP_250_TRI: pts([100, 40, 40]),
  CRISIL_10Y_GILT: pts([100, 90, 90]),
  CRISIL_COMPOSITE_BOND: pts([1000, 1100, 1100]),
  CRISIL_HYBRID_50_50_MODERATE: pts([1000, 900, 900]),
  GOLD: pts([100, 120, 120]),
  SILVER: pts([100, 100, 100]),
  NIFTY_REITS_INVITS: pts([1000, 1000, 1000]),
};
const NONE: DrawdownClassInput = { equity: 0, equityMarketCap: null, debt: [], hybrid: 0, gold: 0, silver: 0, reitsInvits: 0 };
const MIX: DrawdownClassInput = {
  equity: 50,
  equityMarketCap: { large: 60, mid: 30, small: 10 },
  debt: [{ category: 'Corporate Bond Fund', weight: 30 }],
  hybrid: 10,
  gold: 5,
  silver: 0,
  reitsInvits: 5,
};

describe('the map', () => {
  test('one line per sleeve, each with the owner\'s ruling and a series that exists', () => {
    const ids = new Set(DRAWDOWN_SERIES.map((s) => s.id));
    assert.equal(new Set(DRAWDOWN_CLASS_MAP.map((l) => l.sleeve)).size, DRAWDOWN_CLASS_MAP.length);
    for (const l of DRAWDOWN_CLASS_MAP) {
      assert.ok(ids.has(l.series), l.sleeve);
      assert.ok(l.ruling.length > 0, l.sleeve);
    }
    // CRISIL files fill PR only; equity and REITs and InvITs read total return like the Index TRI files
    for (const s of DRAWDOWN_SERIES) {
      if (s.publisher === 'CRISIL') assert.equal(s.file.column, 'PR Prices');
      if (s.publisher === 'NSE Indices') assert.equal(s.file.column, 'TR Prices');
      if (s.id === 'GOLD' || s.id === 'SILVER') assert.equal(s.ownRow, false);
    }
  });

  test('gilt and long duration are the category table\'s debt ranks 15 and 16, first match', () => {
    assert.deepEqual([...GILT_LONG_RANKS], [15, 16]);
    const ranks = (config as unknown as { debt: Array<{ match: string; rank: number }> }).debt.filter((m) => GILT_LONG_RANKS.has(m.rank)).map((m) => m.match);
    assert.deepEqual(ranks, ['constant', 'gilt|g ?sec', 'long ?duration']);
    for (const c of ['Gilt Fund', 'Gilt Fund with 10 year constant duration', 'Gilt Fund with 10 year constan', 'Long Duration Fund', 'Debt: Gilt']) assert.equal(isGiltOrLongDuration(c), true, c);
    for (const c of ['Medium to Long Duration Fund', 'Corporate Bond Fund', 'Dynamic Bond', 'Liquid Fund', 'Medium Duration Fund', '', null]) assert.equal(isGiltOrLongDuration(c), false, String(c));
  });
});

describe('the blend', () => {
  test('all classes: -12%, not recovered; gold has no row of its own', () => {
    const r = compareClassDrawdowns(ALL, MIX, AS_ON);
    const w = Object.fromEntries(r.weights.legs.map((l) => [l.series, l.weight]));
    close(w.NIFTY_100_TRI, 0.3);
    close(w.NIFTY_MIDCAP_150_TRI, 0.15);
    close(w.NIFTY_SMALLCAP_250_TRI, 0.05);
    close(w.CRISIL_COMPOSITE_BOND, 0.3);
    close(w.CRISIL_HYBRID_50_50_MODERATE, 0.1);
    close(w.GOLD, 0.05);
    close(w.NIFTY_REITS_INVITS, 0.05);
    assert.deepEqual(r.weights.leftOut, []);
    close(r.comparison!.blend!.result.maxDrawdown, -0.12);
    assert.equal(r.comparison!.blend!.result.recovered, false);
    assert.ok(!r.comparison!.indices.some((ix) => ix.id === 'GOLD' || ix.id === 'SILVER'));
    assert.equal(r.comparison!.indices.length, 6);
    assert.deepEqual(r.notes.map((n) => n.code), ['index-data-only', 'crisil-as-published']);
  });

  test('a class with no series is left out and the rest scaled to 100%, with a note', () => {
    const { GOLD: _g, ...noGold } = ALL;
    const r = compareClassDrawdowns(noGold, MIX, AS_ON);
    assert.deepEqual(r.weights.leftOut, [{ assetClass: 'gold', share: 0.05, reason: 'no-series-for-period' }]);
    close(r.weights.legs.reduce((s, l) => s + l.weight, 0), 1);
    close(r.comparison!.blend!.result.maxDrawdown, -0.13 / 0.95);
    assert.equal(r.notes[1]!.code, 'class-left-out');
    assert.equal(r.notes[1]!.text, 'Gold is left out of the blend because no index series covers the period; the other classes are scaled to 100%.');
    // one point in the period is no series either
    const short = compareClassDrawdowns({ ...ALL, GOLD: pts([100]) }, MIX, AS_ON);
    assert.equal(short.weights.leftOut[0]!.assetClass, 'gold');
  });

  test('a missing part leaves the whole class out; no market-cap split leaves equity out', () => {
    const { NIFTY_SMALLCAP_250_TRI: _s, ...noSmall } = ALL;
    const r = compareClassDrawdowns(noSmall, MIX, AS_ON);
    assert.deepEqual(r.weights.leftOut.map((l) => [l.assetClass, l.reason]), [['equity', 'no-series-for-period']]);
    assert.ok(!r.weights.legs.some((l) => l.sleeve.startsWith('equity')));
    const noCap = compareClassDrawdowns(ALL, { ...MIX, equityMarketCap: null }, AS_ON);
    assert.deepEqual(noCap.weights.leftOut.map((l) => [l.assetClass, l.reason]), [['equity', 'no-market-cap-split']]);
    assert.match(noCap.notes[1]!.text, /^Equity is left out of the blend because its large, mid and small cap split is not available/);
    // a part weighted 0 needs no series
    const largeOnly = mapClassWeights({ ...NONE, equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 } }, (id) => id === 'NIFTY_100_TRI');
    assert.deepEqual(largeOnly.legs, [{ sleeve: 'equity-large', series: 'NIFTY_100_TRI', weight: 1 }]);
  });

  test('gilt and Composite split: -5%', () => {
    const debt = [
      { category: 'Gilt Fund', weight: 1 },
      { category: 'Long Duration Fund', weight: 1 },
      { category: 'Medium to Long Duration Fund', weight: 1 },
      { category: 'Corporate Bond Fund', weight: 1 },
    ];
    const r = compareClassDrawdowns({ ...ALL, CRISIL_COMPOSITE_BOND: pts([1000, 1000, 1000]) }, { ...NONE, debt }, AS_ON);
    assert.deepEqual(r.weights.legs, [
      { sleeve: 'debt-gilt-long', series: 'CRISIL_10Y_GILT', weight: 0.5 },
      { sleeve: 'debt-other', series: 'CRISIL_COMPOSITE_BOND', weight: 0.5 },
    ]);
    close(r.comparison!.blend!.result.maxDrawdown, -0.05);
  });

  test('market-cap split 6 / 3 / 1: -30%', () => {
    const r = compareClassDrawdowns(ALL, { ...NONE, equity: 7, equityMarketCap: { large: 6, mid: 3, small: 1 } }, AS_ON);
    assert.deepEqual(r.weights.legs.map((l) => [l.series, Math.round(l.weight * 1e12) / 1e12]), [['NIFTY_100_TRI', 0.6], ['NIFTY_MIDCAP_150_TRI', 0.3], ['NIFTY_SMALLCAP_250_TRI', 0.1]]);
    close(r.comparison!.blend!.result.maxDrawdown, -0.3);
    assert.deepEqual(r.notes.map((n) => n.code), ['index-data-only']);
  });

  test('a hole in one series: the blend uses common days only, never a filled one', () => {
    const jan = [1, 2, 3, 4, 5].map((d) => day(2026, 1, d));
    const series = {
      NIFTY_100_TRI: pts([100, 50, 80, 80, 100], jan),
      CRISIL_COMPOSITE_BOND: pts([100, 100, 100, 100], [jan[0]!, jan[2]!, jan[3]!, jan[4]!]),
    };
    const r = compareClassDrawdowns(series, { ...NONE, equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 }, debt: [{ category: null, weight: 1 }] }, day(2026, 1, 5), { sampling: 'daily' });
    close(r.comparison!.blend!.result.maxDrawdown, -0.1);
    assert.equal(r.comparison!.blend!.daysDropped, 1);
  });

  test('a row after the as-on date is ignored, and a late series moves the start with a note', () => {
    const later = { ...ALL, NIFTY_100_TRI: [...ALL.NIFTY_100_TRI!, { day: day(2026, 4, 30), level: 1 }] };
    const r = compareClassDrawdowns(later, MIX, AS_ON);
    close(r.comparison!.blend!.result.maxDrawdown, -0.12);
    assert.equal(r.comparison!.window!.to, AS_ON);
    const late = compareClassDrawdowns({ ...ALL, NIFTY_REITS_INVITS: pts([1000, 1000], ME.slice(1)) }, MIX, AS_ON);
    assert.equal(late.comparison!.window!.from, ME[1]);
    assert.equal(late.notes.at(-1)!.text, 'The comparison starts on 28 Feb 2026, the first day for which every index used has data.');
  });

  test('nothing held or nothing usable: no blend, a note', () => {
    const r = compareClassDrawdowns({}, MIX, AS_ON);
    assert.equal(r.comparison, null);
    assert.equal(r.notes.at(-1)!.code, 'nothing-to-blend');
    assert.throws(() => mapClassWeights({ ...NONE, hybrid: -1 }, () => true), /at least 0/);
  });
});

describe('no currency wording and no dash in any string the module can emit', () => {
  const BANNED = [/usd/i, /us\$/i, /\$/, /dollar/i, /xau/i, /xag/i];
  const DASHES = /[–—]/;

  function emitted(): string[] {
    const out: string[] = [];
    out.push(JSON.stringify(DRAWDOWN_SERIES), JSON.stringify(DRAWDOWN_CLASS_MAP), JSON.stringify(CLASS_LABEL));
    out.push(NOTE_TEXT['index-data-only'](), NOTE_TEXT['crisil-as-published'](), NOTE_TEXT['nothing-to-blend'](), NOTE_TEXT['late-start'](AS_ON));
    const classes = Object.keys(CLASS_LABEL) as Array<keyof typeof CLASS_LABEL>;
    for (const reason of ['no-series-for-period', 'no-market-cap-split'] as const) {
      out.push(NOTE_TEXT['class-left-out'](classes, reason), NOTE_TEXT['class-left-out'](['gold'], reason), NOTE_TEXT['class-left-out'](['silver', 'gold'], reason));
    }
    // whole results, with gold and silver held, kept and left out
    const both = { ...MIX, silver: 5 };
    out.push(JSON.stringify(compareClassDrawdowns(ALL, both, AS_ON)));
    out.push(JSON.stringify(compareClassDrawdowns({}, both, AS_ON)));
    // the reader on a gold or silver style sheet, and each of its errors
    const xlsx = loadSheetJS();
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([LAYOUT_HEADERS['price-history'], [dayToExcelSerial(AS_ON), 1, 1, 1, 1, null, 0]]), 'XAU_USD Historical Data');
    const book = readWorkbook(xlsx, writeXlsx(xlsx, wb));
    const read = readIndexFile(book, { layout: 'price-history', column: 'Price', asOn: AS_ON });
    out.push(JSON.stringify({ ...read, points: [] })); // levels are numbers; every text of the result is scanned
    for (const spec of [
      { layout: 'index-table', column: 'PR Prices' },
      { layout: 'price-history', column: 'TR Prices' },
    ] as const) {
      try {
        readIndexFile(book, { ...spec, asOn: AS_ON });
        assert.fail('expected an error');
      } catch (e) {
        assert.ok(e instanceof IndexFileError);
        out.push(e.message);
      }
    }
    return out;
  }

  test('scan', () => {
    const texts = emitted();
    assert.ok(texts.length > 10);
    for (const t of texts) {
      for (const b of BANNED) assert.ok(!b.test(t), `${b} in: ${t.slice(0, 200)}`);
      assert.ok(!DASHES.test(t), `a dash in: ${t.slice(0, 200)}`);
    }
  });
});
