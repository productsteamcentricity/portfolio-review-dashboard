// covers: KI-577 CIO-F1 A-21
// CR-0040 (the owner's ruling of 27 Dec 2026: government bonds and Treasury Bills count toward the single-issuer limit): a CIO page
// says that no issuer passes the limit only where the IPS single-issuer row of the same scope is within it, on both dashboards.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isLargestIssuerRow, singleIssuerWithin } from '../../app/src/insights/exposure.ts';
import type { DetailFacts } from '../../app/src/insights/facts.ts';
import { LIMIT_BOOKS, limitScopes, type LimitScope } from '../helpers/cio-issuer-limit.ts';

test('the one condition: the IPS row\'s verdict, or without a row the same count of the issuer lines, government debt among them', () => {
  const at = (row: { actual: number | null; breach: boolean } | null, lines: Array<[string, number]> | null): boolean => singleIssuerWithin({
    ips: row ? { kind: 'value', v: { rows: [{ key: 'snIssuer', ...row }] } } : { kind: 'missing' }, profile: { kind: 'missing' },
    debt: lines ? { kind: 'value', v: { issuers: lines.map(([label, pct]) => ({ key: label, label, pct })) } } : { kind: 'missing' },
  } as unknown as DetailFacts);
  assert.deepEqual([at({ actual: 15, breach: false }, null), at({ actual: 15.01, breach: true }, null), at({ actual: null, breach: false }, null)], [true, false, false]);
  assert.deepEqual([at(null, [['Treasury Bills', 15]]), at(null, [['Treasury Bills', 15.01]]), at(null, [['Government of India', 40]]), at(null, [['TREPS', 40]]), at(null, null)], [true, false, false, true, false]);
});

test('V-234 D3: the largest issuer is the first row of the issuer table, at the share stated; with no table, the IPS row\'s figure', () => {
  const at = (label: string, pct: number, lines: Array<[string, number]>, actual: number | null = null): boolean => isLargestIssuerRow({
    ips: { kind: 'value', v: { rows: [{ key: 'snIssuer', actual, breach: false }] } },
    debt: lines.length > 0 ? { kind: 'value', v: { issuers: lines.map(([l, p]) => ({ key: l, label: l, pct: p })) } } : { kind: 'missing' },
  } as unknown as DetailFacts, label, pct);
  const S = 'Sigma Bank Ltd.', REIT = 'Embassy Office Parks REIT';
  assert.deepEqual([at(S, 8, [['Government of India', 14], [S, 8]]), at(S, 8, [['Treasury Bills', 9], [S, 8]]), at(S, 8, [['TREPS', 30], [S, 8]]), at(S, 8, [[S, 8], ['Omega Finance Ltd.', 8]]), at(S, 8, [[S, 9]]), at(REIT, 8, [[REIT, 8]])], [false, false, true, false, false, false]);
  assert.deepEqual([at(S, 100, [], 100), at(S, 60, [], 100), at(S, 100, [])], [true, false, false]);
});

describe('KI-577: the CIO pages and the IPS single-issuer row agree, at every family, client and adviser scope of the 13 books', () => {
  const seen: LimitScope[] = [];
  for (const id of LIMIT_BOOKS) {
    test(`${id}: no sentence says that no issuer passes the limit beside a row outside it, or beside a sentence that names one above it`, async () => {
      const all = await limitScopes(id);
      seen.push(...all);
      const at = (x: LimitScope): string => `${x.side}, ${x.scope}: ${x.actual?.toFixed(2)}%: ${[...x.positive, ...x.above].join(' | ')}`;
      assert.deepEqual(all.filter((x) => x.positive.length > 0 && !x.within).map(at), []);
      assert.deepEqual(all.filter((x) => x.positive.length > 0 && x.above.length > 0).map(at), []);
      assert.deepEqual(all.filter((x) => x.above.length > 0 && x.within).map(at), []);
      for (const n of all.filter((x) => x.side === 'new')) { // the row's verdict is the same on both
        const p = all.find((x) => x.side === 'page' && x.scope === n.scope);
        if (p) assert.equal(p.within, n.within, n.scope);
      }
      if (id === 'family-a') for (const side of ['page', 'new']) {
        const b = all.find((x) => x.side === side && x.scope === 'client Sample Client B')!;
        assert.deepEqual([b.actual!.toFixed(2), b.within, b.positive], ['17.87', false, []], side);
        assert.ok(b.above.some((s) => s.startsWith('Treasury Bills paper is 17.9%')), side);
      }
    });
  }
  test('both cases are among the scopes, on both dashboards', () => {
    for (const side of ['page', 'new']) {
      const xs = seen.filter((x) => x.side === side);
      assert.ok(xs.length >= 60 && xs.some((x) => x.positive.length > 0) && xs.some((x) => !x.within), side);
    }
  });
});
