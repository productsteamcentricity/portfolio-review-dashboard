// covers: KI-342 E-38 E-134
// The vendor's negative rows of the hybrid schemes (data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json, built by
// buildtools/build_refresh.js buildNegativeRows from the October 2026 Hybrid Analytics and Other Funds Analytics files) and
// the owner's ruling of 3 Dec 2026 on them (app/src/engine/lookthrough/hybrid.ts). Known answers worked by hand from the
// vendor rows, independent of the engine: equity stays as held, a negative cash line comes off the debt and cash sleeve,
// short futures legs and sold options give net equity ("Net them like futures"). The file keeps codes, not names.
// The known answers and October counts read the October 2026 files frozen in tests/fixtures/refdata-2026-10/ (see its
// README), so they never move with the monthly refresh; the shape, the sign of every row and "codes, not names" also run
// on the committed month's file, with that month's counts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OTHER_KINDS, hedgedPctOfRows, hybridSleeves, readNegativeRows } from '../../../app/src/engine/lookthrough/hybrid.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { REPO } from '../../helpers/sheetjs.ts';

type Hy = Record<string, { eq?: { weight: number }; db?: { weight: number } }>;
// The committed month (data/refdata/).
const FILE = path.join(REPO, 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json');
const TEXT = fs.readFileSync(FILE, 'utf8');
const ROWS = JSON.parse(TEXT) as Record<string, Record<string, unknown>>;
const HY = refdataBlock('HYBRID_ANALYTICS') as Hy;
// October 2026, frozen (tests/fixtures/refdata-2026-10/): the records the owner's ruling was checked on.
const OCT = path.join(REPO, 'tests/fixtures/refdata-2026-10');
const ROWS_OCT = JSON.parse(fs.readFileSync(path.join(OCT, 'HYBRID_NEGATIVE_ROWS.json'), 'utf8')) as Record<string, Record<string, unknown>>;
const HY_OCT = JSON.parse(fs.readFileSync(path.join(OCT, 'HYBRID_ANALYTICS.json'), 'utf8')) as Hy;
const close = (a: number, b: number, tol = 1e-4, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

const split = (key: string) => {
  const h = HY_OCT[key]!;
  return hybridSleeves(h.eq?.weight ?? null, h.db?.weight ?? null, readNegativeRows(ROWS_OCT[key]));
};
const KEY = {
  quant: 'Quant Aggressive Hybrid Fund(G)',
  hsbc: 'HSBC Aggressive Hybrid Fund-Reg(G)',
  samcoArb: 'Samco Arbitrage Fund-Reg(G)',
  samcoDaa: 'Samco Dynamic Asset Allocation Fund-Reg(G)',
  baroda: 'Baroda BNP Paribas Balanced Advantage Fund-Reg(G)',
  altiva: 'Altiva Hybrid Long-Short Fund-Reg(G)',
  franklin: 'Franklin India Multi Asset Allocation Fund-Reg(G)',
  hdfcAh: 'HDFC Aggressive Hybrid Fund(G)',
};

describe('HYBRID_NEGATIVE_ROWS.json: shape', () => {
  test('one line per scheme, keys sorted, LF and a final newline; one entry for every hybrid record, and no other', () => {
    const lines = TEXT.split('\n');
    assert.equal(lines[0], '{');
    assert.ok(TEXT.endsWith('\n}\n') && !TEXT.includes('\r'));
    const keys = Object.keys(ROWS);
    assert.deepEqual(keys, [...keys].sort());
    assert.equal(lines.length, keys.length + 3);
    assert.deepEqual(keys, Object.keys(HY).sort());
  });
  const signs = (rows: Record<string, Record<string, unknown>>, asOn: string | ((e: Record<string, unknown>) => string)) => {
    const n = { cash: 0, futures: 0, other: 0 };
    const at = { cash: 0, futures: 1, other: 1 };
    for (const e of Object.values(rows)) {
      assert.equal(e.asOn, typeof asOn === 'string' ? asOn : asOn(e));
      for (const kind of ['cash', 'futures', 'other'] as const) {
        for (const r of (e[kind] ?? []) as unknown[][]) { assert.ok((r[at[kind]] as number) < 0); n[kind]++; }
      }
      const rd = readNegativeRows(e)!;
      assert.equal(rd.cash.length + rd.futures.length + rd.other.length, ((e.cash ?? []) as []).length + ((e.futures ?? []) as []).length + ((e.other ?? []) as []).length, 'every row reads');
    }
    return n;
  };
  test('every row is below 0; the kinds and their counts in October 2026: cash 46, short futures 1,253, other 179', () => {
    assert.deepEqual(signs(ROWS_OCT, '2026-10-31'), { cash: 46, futures: 1253, other: 179 });
  });
  test('the committed month (30 Nov 2026): every row is below 0 and reads; cash 74, short futures 1,333, other 191', () => {
    // every scheme carries the month's date: 204 from the month's hybrid file and 40 from the month's Other Funds file
    // (--rows-extra, file "other-funds"), which replaced the records carried at the October vintage (runbook step 7f).
    // The 40 are the schemes October's Other Funds file gave; 13 of them have different negative rows this month.
    assert.deepEqual(signs(ROWS, '2026-11-30'), { cash: 74, futures: 1333, other: 191 });
    const byFile: Record<string, number> = {};
    const others: string[] = [];
    for (const [k, e] of Object.entries(ROWS)) {
      byFile[String(e.file)] = (byFile[String(e.file)] ?? 0) + 1;
      if (e.file === 'other-funds') others.push(k);
    }
    assert.deepEqual([Object.keys(ROWS).length, byFile], [244, { hybrid: 204, 'other-funds': 40 }]);
    assert.deepEqual(others.sort(), Object.keys(ROWS_OCT).filter((k) => ROWS_OCT[k].file === 'other-funds').sort());
    const rowsOnly = (e: Record<string, unknown>) => JSON.stringify([e.cash ?? [], e.futures ?? [], e.other ?? []]);
    assert.equal(others.filter((k) => rowsOnly(ROWS[k]) !== rowsOnly(ROWS_OCT[k])).length, 13);
  });
  const codes = (rows: Record<string, Record<string, unknown>>, hy: Hy) => {
    const labels = { sector: new Set<string>(), rating: new Set<string>(), issuer: new Set<string>() };
    for (const h of Object.values(hy) as Array<{ db?: Record<string, unknown> }>) {
      for (const m of ['sector', 'rating', 'issuer'] as const) for (const l of Object.keys((h.db?.[m] ?? {}) as object)) labels[m].add(l);
    }
    const isin = (x: unknown) => x === null || (typeof x === 'string' && /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(x));
    const kinds = new Map<string, number>();
    for (const e of Object.values(rows)) {
      assert.deepEqual(Object.keys(e).filter((x) => !['asOn', 'file', 'cash', 'futures', 'other'].includes(x)), []);
      assert.ok(e.file === 'hybrid' || e.file === 'other-funds', String(e.file));
      for (const r of (e.cash ?? []) as unknown[][]) {
        assert.equal(r.length, 4);
        (['sector', 'rating', 'issuer'] as const).forEach((m, i) => assert.ok(r[i + 1] === null || labels[m].has(r[i + 1] as string), String(r[i + 1])));
      }
      for (const r of (e.futures ?? []) as unknown[][]) { assert.equal(r.length, 2); assert.ok(isin(r[0]), String(r[0])); }
      for (const r of (e.other ?? []) as unknown[][]) {
        assert.equal(r.length, 3); assert.ok(isin(r[2]), String(r[2]));
        assert.ok((OTHER_KINDS as readonly unknown[]).includes(r[0]), String(r[0])); kinds.set(r[0] as string, (kinds.get(r[0] as string) ?? 0) + 1);
      }
    }
    return Object.fromEntries([...kinds].sort());
  };
  test('codes, not names: every text is an ISIN, a kind, a source code, a date or a label the debt mixes already use', () => {
    assert.deepEqual(codes(ROWS, HY), { 'interest-rate-swap': 7, 'option-other': 91, 'option-written-call': 93 });
    assert.deepEqual(codes(ROWS_OCT, HY_OCT), { 'interest-rate-swap': 5, 'option-other': 110, 'option-written-call': 62, 'other-derivative': 2 });
  });
});

const at100 = (hy: Hy, rows: Record<string, Record<string, unknown>>) => {
  let both = 0, before = 0, ruledOr100 = 0;
  const marked: string[] = [];
  for (const [k, h] of Object.entries(hy)) {
    const s = hybridSleeves(h.eq?.weight ?? null, h.db?.weight ?? null, readNegativeRows(rows[k]));
    if (s.sleeveSum && s.sleeveSum.rule !== 'vendor-rows') marked.push(k);
    if (!h.eq || !h.db) continue;
    both++;
    if (Math.abs(h.eq.weight + h.db.weight - 100) <= 0.02) before++;
    const sum = s.sleeveSum;
    const total = (s.equityPct ?? 0) + (s.debt?.weightPct ?? 0) + (s.shortFuturesPct ?? 0) + (s.shortOptionsPct ?? 0) + (sum?.otherDerivativesPct ?? 0);
    if (Math.abs(total - 100) <= 0.02) ruledOr100++;
  }
  return [both, before, ruledOr100, marked];
};

describe("the owner's ruling of 3 Dec 2026 on the October 2026 records", () => {
  test('all 239 records with both weights add up to 100 within 0.02 (162 before the rows); none is marked as not ruled', () => {
    assert.deepEqual(at100(HY_OCT, ROWS_OCT), [239, 162, 239, []]);
  });
  test('Quant Aggressive Hybrid: equity 71.7586 as held, debt and cash 32.1394 - 3.8980 = 28.2414', () => {
    const s = split(KEY.quant);
    close(s.equityPct!, 71.7586);
    close(s.debt!.weightPct, 28.2414);
    close(s.sleeveSum!.cashPct!, -3.898);
    assert.equal(s.debt!.weightFrom, 'rows');
  });
  test('HSBC Aggressive Hybrid: equity 74.2048, debt and cash 25.9544 - 0.1592 = 25.7952', () => {
    const s = split(KEY.hsbc);
    close(s.equityPct!, 74.2048);
    close(s.debt!.weightPct, 25.7952);
  });
  test('Samco Arbitrage: gross equity 88.5370, 21 short legs -88.7353, net -0.1983 (about 0); debt and cash 100.1983', () => {
    const s = split(KEY.samcoArb);
    close(s.equityPct!, 88.537);
    close(s.shortFuturesPct!, -88.7353);
    close(s.equityPct! + s.shortFuturesPct!, -0.1983);
    close(s.debt!.weightPct, 100.1983);
    close(hedgedPctOfRows(s.equityPct!, s.shortFuturesPct!), (88.7353 / 88.537) * 100);
    assert.equal(readNegativeRows(ROWS_OCT[KEY.samcoArb])!.futures.length, 21);
  });
  test('Samco Dynamic Asset Allocation (cash and 26 legs): equity 44.8355, debt 80.6285 - 9.4911 = 71.1374, net 44.8355 - 15.9728 = 28.8627', () => {
    const s = split(KEY.samcoDaa);
    close(s.equityPct!, 44.8355);
    close(s.debt!.weightPct, 71.1374);
    close(s.equityPct! + s.shortFuturesPct!, 28.8627);
  });
  test('Baroda BNP Paribas Balanced Advantage (cash and one leg): equity 81.1994, debt 21.3584 - 1.9615 = 19.3969, net 81.1994 - 0.5963 = 80.6031', () => {
    const s = split(KEY.baroda);
    close(s.equityPct!, 81.1994);
    close(s.debt!.weightPct, 19.3969);
    close(s.equityPct! + s.shortFuturesPct!, 80.6031);
  });
  test('Altiva Hybrid Long-Short (94 sold options, "Options (Others)", no futures): gross 43.8432, options -1.723469, net 42.119731, hedged 3.9310%', () => {
    const s = split(KEY.altiva);
    assert.equal(readNegativeRows(ROWS_OCT[KEY.altiva])!.other.length, 94);
    close(s.equityPct!, 43.8432);
    close(s.debt!.weightPct, 57.8803);
    assert.equal(s.shortFuturesPct, 0);
    close(s.shortOptionsPct!, -1.723469, 1e-6);
    assert.equal(s.sleeveSum!.otherDerivativesPct, 0);
    close(s.equityPct! + s.shortFuturesPct! + s.shortOptionsPct!, 42.119731, 1e-6);
    close(hedgedPctOfRows(s.equityPct!, s.shortFuturesPct!, s.shortOptionsPct!), (1.723469 / 43.8432) * 100, 1e-6);
  });
  test('Franklin India Multi Asset Allocation (13 written calls): gross 67.7465, options -0.046984, net 67.699516; HDFC Aggressive Hybrid (9 sold options): net 73.578476, other 0', () => {
    const f = split(KEY.franklin);
    close(f.equityPct!, 67.7465);
    close(f.debt!.weightPct, 32.3005);
    close(f.shortOptionsPct!, -0.046984, 1e-6);
    close(f.equityPct! + f.shortFuturesPct! + f.shortOptionsPct!, 67.699516, 1e-6);
    assert.ok(readNegativeRows(ROWS_OCT[KEY.franklin])!.other.every((r) => r.kind === 'option-written-call'));
    const h = split(KEY.hdfcAh);
    close(h.debt!.weightPct, 26.421546, 1e-6);
    close(h.equityPct! + h.shortFuturesPct! + h.shortOptionsPct!, 73.578476, 1e-6);
    assert.equal(h.sleeveSum!.otherDerivativesPct, 0);
  });
});

describe('the same ruling on the committed month', () => {
  test('the committed month (30 Nov 2026): all 239 records with both weights add up to 100 within 0.02 (138 before the rows); none is marked as not ruled', () => {
    assert.deepEqual(at100(HY, ROWS), [239, 138, 239, []]);
  });
});

describe('edge cases of the rows', () => {
  test('debt less the negative cash at or below 0 (5 - 5 = 0): ruled, the debt sleeve is dropped (null), equity as held', () => {
    const rows = { cash: [{ pct: -5, sector: 'Others', rating: 'Cash & Equivalent', issuer: 'Net Current Asset' }], futures: [{ isin: null, pct: -10 }], other: [] };
    const s = hybridSleeves(110, 5, rows);
    assert.deepEqual([s.equityPct, s.debt, s.shortFuturesPct, s.shortOptionsPct, s.sleeveSum!.rule], [110, null, -10, 0, 'vendor-rows']);
  });
  test('a kind the engine does not know reads as other-derivative, not as an option; an interest-rate swap does not net equity', () => {
    const rd = readNegativeRows({ other: [['some-new-kind', -1, null], ['interest-rate-swap', -2, null], ['option-written-put', -3, 'INE009A01021']] })!;
    assert.deepEqual(rd.other.map((r) => r.kind), ['other-derivative', 'interest-rate-swap', 'option-written-put']);
    const s = hybridSleeves(60, 46, rd);
    assert.deepEqual([s.shortOptionsPct, s.sleeveSum!.otherDerivativesPct, s.sleeveSum!.rule], [-3, -3, 'vendor-rows']);
  });
});
