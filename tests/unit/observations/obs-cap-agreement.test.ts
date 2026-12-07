// covers: I-34 M5b D-030 OD-1
// W-75c: section 3's cap sentences agree with the page's fund-house table and slide C-11 in the verdict and in the figure. The
// verdict is the engine's (engine/aggregate/amc.ts, unrounded, tolerance 1e-9, the `breach` flag the table reads); the house's
// share is printed with the table's decimals rule (views/amc.ts capDecimals, copied as observations/rules/shared.ts
// capShareDecimals, the parity pinned below). Through the real engine, adapter, rules, composer and fund-house view-model.
// Synthetic houses and funds only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { observationInputOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { capShareText } from '../../../app/src/observations/rules/shared.ts';
import { buildAmcVM } from '../../../app/src/views/amc.ts';

let n = 0;
/** House A at `a` of a book of exactly 100 Cr (whole rupees); B 18, C, D and E 15 each, F the rest (about 17). */
const book = (a: number): BookRow[] => {
  const row = (amc: string, rupees: number): BookRow => bookRow({ name: `Made Up ${amc} Fund ${++n}-Reg(G)`, asset: 'Equity', amc, mv: rupees, folio: `W${n}` });
  const aR = Math.round(a * 1e7);
  return [row('House A', aR), row('House B', 18e7), row('House C', 15e7), row('House D', 15e7), row('House E', 15e7), row('House F', 37e7 - aR)];
};
const family = (a: number) => lookthroughForReview(reviewOf(book(a)), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;

describe('W-75c fix C: section 3, the fund-house table and C-11 agree on House A', () => {
  const cases: Array<[number, string, 'above' | 'within', string]> = [
    [19.995, '19.995%', 'within', 'CON-02: House A at 19.995% and House B at 18.00%: neither breaches the cap, but together they are more than a third of the mutual fund book, so new money is better directed to other houses.'],
    [20, '20.00%', 'within', 'CON-02: House A at 20.00% and House B at 18.00%: neither breaches the cap, but together they are more than a third of the mutual fund book, so new money is better directed to other houses.'],
    [20.004, '20.004%', 'above', 'CON-01: House A runs 20.004% of the mutual fund book, past the 20% per-house cap.'],
    [20.005, '20.01%', 'above', 'CON-01: House A runs 20.01% of the mutual fund book, past the 20% per-house cap.'],
    [20.05, '20.05%', 'above', 'CON-01: House A runs 20.05% of the mutual fund book, past the 20% per-house cap.'],
  ];
  for (const [a, figure, verdict, line] of cases) {
    test(`${a}: table "${figure}" ${verdict}; section 3 "${line.slice(0, 40)}..."`, () => {
      const f = family(a);
      const vm = buildAmcVM({ amc: f.amc, holdings: [] });
      const row = vm.rows.find((r) => r.name === 'House A')!;
      assert.equal(row.pct.display.text, figure, 'the table cell (and C-11, which prints the same figure cell)');
      assert.equal(row.capStatus, verdict);
      assert.equal(vm.capSentence, verdict === 'above' ? 'Above the 20.00% cap: House A.' : 'No fund house is above the 20.00% cap.');
      const c = composeRun(evaluateRules(RULES.filter((r) => r.id === 'CON-01' || r.id === 'CON-02'), observationInputOf(f, 'RO', '2026-09-30')), RULES);
      const said = c.shown.map((x) => `${x.observation.ruleId}: ${x.text!.parts.diagnosis}`);
      const expected = line.startsWith('CON-01') ? line : line.replace(/, so new money is better directed to other houses\.$/, ',');
      assert.deepEqual(said, [expected]);
      assert.ok(said[0]!.includes(figure), 'section 3 prints the table\'s figure');
    });
  }
});

describe('W-75c: the decimals rule is the table\'s (copy in shared.ts, parity with views/amc.ts over a grid)', () => {
  const grid = [19.9949, 19.995, 19.996, 19.9999, 20, 20.0001, 20.004, 20.005, 20.05, 24.9951, 25, 25.0004, 9.9951, 10.0004];
  for (const cap of [20, 25, 10]) {
    test(`cap ${cap}: every share prints the same in the table and in section 3`, () => {
      for (const s of grid) {
        const rupees = Math.round(s * 1e7);
        const hs = reviewOf([
          bookRow({ name: `Made Up Grid Fund A-Reg(G)`, asset: 'Equity', amc: 'House A', mv: rupees, folio: 'GA' }),
          bookRow({ name: `Made Up Grid Fund B-Reg(G)`, asset: 'Equity', amc: 'House B', mv: 100e7 - rupees, folio: 'GB' }),
        ]).holdings.filter((h) => h.inclusion.status === 'included');
        const amc = computeAmc(hs, cap, amcHouseNames(hs));
        const vm = buildAmcVM({ amc, holdings: [] });
        for (const h of amc.houses) {
          const r = vm.rows.find((x) => x.key === `amc.house.${h.key}`)!;
          const v = (h.pct as { v: number }).v;
          assert.equal(capShareText(v, cap, h.breach === true), r.pct.display.text, `share ${v} cap ${cap}`);
        }
      }
    });
  }
});
