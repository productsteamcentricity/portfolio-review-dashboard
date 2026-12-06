// covers: M5b D-039 E-131
// W-60 item 6: every figure a DIV-08 or DIV-09 card prints is the engine's own, rounded once for the text (no arithmetic in the
// rule beyond the comparison and the unit change of a 0-to-1 share to a percent); a figure above 100 or below 0 can never be
// printed. Synthetic rows; every percentage in the composed text is checked against the row's figures, and the input guard
// refuses a row outside 0 to 100 (the rule is then "not evaluated").

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { DIV_08, pctText } from '../../../app/src/observations/rules/div-08.ts';
import { DIV_09 } from '../../../app/src/observations/rules/div-09.ts';
import { FUNDS_BY_CATEGORY_INDEX, SLEEVES_BY_CATEGORY_INDEX } from '../../../app/src/observations/adapter.ts';
import type { Value } from '../../../app/src/model/value.ts';

const val = (v: unknown): Value<unknown> => ({ kind: 'value', v, unit: 'pct', prov: { sources: [], method: 't' } });
const PCTS = /-?\d+(?:\.\d+)?%/g;
const pcts = (t: string): number[] => [...t.matchAll(PCTS)].map((m) => Number(m[0].slice(0, -1)));

const fund = { key: 'R', label: 'R Fund', kind: 'fund', funds: 1, category: 'Value / Contra Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31', activeShare: 34.996, overlap: 65.004, coverage: 0.70001, unkeyedShare: 0.12874, proxyUnkeyedShare: 0.30001 };
const sleeve = {
  key: 'S', label: 'Flexi Cap Fund', kind: 'sleeve', funds: 2, category: 'Flexi Cap Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31',
  activeShare: 42.874, overlap: 57.126, coverage: 0.73563, unkeyedShare: 0.26437,
  members: [{ key: 'a', label: 'A Fund', activeShare: 35, overlap: 65 }, { key: 'b', label: 'B Fund', activeShare: 72.874, overlap: 27.126 }],
};

describe('W-60 item 6: printed figures', () => {
  test('DIV-08: every percentage printed is one of the row\'s figures, rounded once (35.00, 65.00, 12.87, 30.00)', () => {
    const c = composeRun(evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: val([fund]) } }), [DIV_08]);
    const t = c.shown[0]!.text!.full;
    // W-60c B3 (a): the proxy's part is the engine's unkeyed.proxy (30.00%), never the combined coverage (70.00%)
    const allowed = new Set([fund.activeShare, fund.overlap, fund.unkeyedShare * 100, fund.proxyUnkeyedShare * 100].map((x) => pctText(x)));
    for (const m of t.match(PCTS)!) assert.ok(allowed.has(m), `${m} in ${t}`);
    assert.deepEqual([...new Set(t.match(PCTS))].sort(), ['12.87%', '30.00%', '35.00%', '65.00%']);
    assert.equal(c.shown[0]!.observation.evidence[0]!.value, fund.activeShare, 'the evidence is the engine\'s figure, unrounded');
  });

  test('DIV-09: every percentage printed is the sleeve\'s, a fund\'s, the book\'s or a share of them; all within 0 to 100', () => {
    const metrics = { [SLEEVES_BY_CATEGORY_INDEX]: val([sleeve]), 'index.overlap[Nifty 500]': val(61.5), 'index.scopeUnkeyed[Nifty 500]': val({ book: 0.2, proxy: 0 }) };
    const c = composeRun(evaluateRules([DIV_09], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics }), [DIV_09]);
    const t = c.shown[0]!.text!.full;
    const allowed = new Set([sleeve.activeShare, sleeve.overlap, 35, 72.874, 61.5, 20, sleeve.unkeyedShare * 100, sleeve.coverage * 100].map((x) => pctText(x)));
    for (const m of t.match(PCTS)!) assert.ok(allowed.has(m), `${m} in ${t}`);
    for (const x of pcts(t)) assert.ok(x >= 0 && x <= 100, `${x} in ${t}`);
  });

  test('a row outside 0 to 100 never prints: the input is refused and both rules are not evaluated', () => {
    for (const [rule, path, row] of [
      [DIV_08, FUNDS_BY_CATEGORY_INDEX, { ...fund, activeShare: 100.01, overlap: -0.01 }],
      [DIV_08, FUNDS_BY_CATEGORY_INDEX, { ...fund, activeShare: -3, overlap: 103 }],
      [DIV_09, SLEEVES_BY_CATEGORY_INDEX, { ...sleeve, members: [sleeve.members[0], { key: 'b', label: 'B Fund', activeShare: 120, overlap: -20 }] }],
      [DIV_09, SLEEVES_BY_CATEGORY_INDEX, { ...sleeve, coverage: 1.5 }],
    ] as const) {
      const r = evaluateRules([rule], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [path]: val([row]) } }).results[0]!;
      assert.equal(r.kind, 'not-evaluated', `${rule.id} ${JSON.stringify(row).slice(0, 80)}`);
    }
  });

  test('an active share of exactly 0.00 or 100.00 prints as it is (the ends are figures, not errors)', () => {
    const c = composeRun(evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: val([{ ...fund, activeShare: 0, overlap: 100, coverage: undefined, unkeyedShare: 0, proxyUnkeyedShare: 0 }]) } }), [DIV_08]);
    const t = c.shown[0]!.text!.full;
    assert.match(t, /holds about 100\.00% of its portfolio in line/);
    assert.match(t, /active share 0\.00% of its portfolio against/);
    assert.doesNotMatch(t, /cannot be matched/, 'nothing uncompared: the clause is dropped');
  });
});
