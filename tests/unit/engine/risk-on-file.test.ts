// covers: E-29 E-30
// CR-0036 round 2: the rule by which a risk record is read as not on file (app/src/engine/risk-on-file.ts), on the committed
// monthly table. A monthly file that puts a record inside one of the gaps the cuts stand in fails here: the rule is then read
// again before the file is used.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RISK_RULE, riskCategory, riskMedians, riskOnFile } from '../../../app/src/engine/risk-on-file.ts';
import type { MfRiskTable, RiskRecord } from '../../../app/src/engine/mf-analysis.ts';

const RAW = JSON.parse(readFileSync(new URL('../../../data/refdata/MF_RISK.json', import.meta.url), 'utf8')) as MfRiskTable;
const kept = riskOnFile(RAW);
const med = riskMedians(RAW);
const n = (x: unknown): number | null => (x === null || x === undefined || x === '' ? null : Number(x));

describe('a risk record that is not on file', () => {
  test('the committed table: the records left out are ETFs, and the ones whose rolling return alone is left out', () => {
    const out = Object.keys(RAW).filter((k) => !(k in kept));
    const roll = Object.keys(kept).filter((k) => n((RAW[k] as RiskRecord).r3y) !== null && n((kept[k] as RiskRecord).r3y) === null);
    assert.equal(out.length, 23);
    assert.ok(out.every((k) => /\bETF$/.test(k)), out.join(', '));
    assert.deepEqual(roll.sort(), ['ICICI Pru Nifty Bank ETF', 'ICICI Pru Nifty IT ETF', 'Kotak BSE Sensex ETF', 'UTI Nifty 50 ETF']);
  });

  test('nothing lies near a cut: the two figures pick the same records, with room on both sides', () => {
    for (const k of Object.keys(RAW)) {
      const r = RAW[k] as RiskRecord, m = med[riskCategory(r)]!, sd = n(r.sd), al = n(r.alpha), roll = n(r.r3y);
      if (sd !== null && m.sd !== null && al !== null && m.alpha !== null) {
        const times = sd / m.sd, below = m.alpha - al;
        assert.equal(times > RISK_RULE.sdTimes, below > RISK_RULE.alphaBelow, k);
        assert.ok(times < 2.6 || times > 3.1, `${k}: ${times.toFixed(2)} times its category's median`);
        assert.ok(below < 30 || below > 50, `${k}: ${below.toFixed(1)} points below its category's median`);
      }
      if (roll !== null && m.r3y !== null && k in kept) assert.ok(m.r3y - roll < 0.13 || m.r3y - roll > 0.22, `${k}: ${roll}`);
    }
  });

  test('a high but true figure stays, a table without a broken record is unchanged, and a second pass changes nothing', () => {
    assert.ok('Nippon India Taiwan Equity Fund-Reg(G)' in kept);
    assert.equal(riskOnFile(kept), kept);
    const rec = (sd: number, alpha: number): RiskRecord => ({ cat: 'Invented', sd, alpha }) as RiskRecord;
    const t = { A: rec(10, 0), B: rec(11, 1), C: rec(12, -1), D: rec(35, 2), E: rec(12, -60), F: rec(35, -60) } as unknown as MfRiskTable;
    assert.deepEqual(Object.keys(riskOnFile(t)), ['A', 'B', 'C', 'D', 'E'], 'both figures must fail, never one alone');
  });
});
