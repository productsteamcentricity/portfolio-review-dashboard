// covers: E-147 M10u (W-67: the MF Screener data pack as the last source of fund returns on section 5)
// Item 1, the name-to-code map the pack join uses (data/performance-sources.ts packCodesByName), checked over the
// embedded FUND_RANKS_CODES: every name kept is a Regular-plan name and every code kept is one scheme code, given for
// no other name. On the October 2026 data: 1,262 names; 13 name a Direct plan (Direct-only schemes) and are left out;
// no code is shared and every code is one number, so 1,249 names are kept.
// Items 2 to 5 (below): synthetic packs built here with the pack's returns and dates only (no score, rank or other
// Screener field, D-026); codes 700001 upward are outside the AMFI range.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { packCodesByName } from '../../../app/src/data/performance-sources.ts';
import { isDirectKey } from '../../../app/src/engine/match/rekey.ts';
import { readBlock } from '../../../app/src/data/refdata.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

describe('item 1: the name-to-code map over the embedded FUND_RANKS_CODES', () => {
  const block = readBlock('FUND_RANKS_CODES', FILE_BLOCK_TEXT) as Record<string, unknown>;
  const map = packCodesByName(FILE_BLOCK_TEXT);

  test('the counts: 1,262 names, 13 Direct-plan names left out, 1,249 kept', () => {
    assert.equal(Object.keys(block).length, 1262);
    assert.equal(map.total, 1262);
    assert.equal(Object.keys(map.codesByName).length, 1249);
    assert.equal(map.leftOut.length, 13);
    assert.equal(Object.keys(map.codesByName).length + map.leftOut.length, map.total);
    assert.ok(map.leftOut.every((x) => x.reason === 'the name is a Direct plan' && isDirectKey(x.name)));
  });

  test('every name kept is a Regular-plan name; every code kept is one number and belongs to that name only', () => {
    const codes = Object.values(map.codesByName);
    assert.ok(Object.keys(map.codesByName).every((n) => !isDirectKey(n)));
    assert.ok(codes.every((c) => /^\d+$/.test(c)));
    assert.equal(new Set(codes).size, codes.length);
    for (const [n, c] of Object.entries(map.codesByName)) assert.equal(String(block[n]), c);
  });

  test('a shared code, a code that is not one number and a Direct name are each left out with the reason', () => {
    const text = (id: string): string | null => (id.includes('FUND_RANKS_CODES')
      ? JSON.stringify({ 'Alpha Fund-Reg(G)': '700001', 'Alpha Fund (G)': '700001', 'Beta Fund-Reg(G)': '700002;700003', 'Gamma Fund(G)-Direct Plan': '700004', 'Delta Fund-Reg(G)': 700005 })
      : null);
    const m = packCodesByName(text);
    assert.deepEqual(m.codesByName, { 'Delta Fund-Reg(G)': '700005' });
    assert.deepEqual(m.leftOut, [
      { name: 'Alpha Fund-Reg(G)', reason: 'its scheme code is also given for another name' },
      { name: 'Alpha Fund (G)', reason: 'its scheme code is also given for another name' },
      { name: 'Beta Fund-Reg(G)', reason: 'its scheme code is not one number' },
      { name: 'Gamma Fund(G)-Direct Plan', reason: 'the name is a Direct plan' },
    ]);
    assert.equal(m.total, 5);
  });
});
