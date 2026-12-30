// covers: AC-20 E-23
// CR-0064 (D462), review V-278: a portfolio service and a mutual fund whose names say the same words are two holdings with two keys. The
// invented large book holds the fund "ICICI Pru Large Cap Fund(G)" and the PMS "ICICI Prudential Large Cap": with one key a plan that sold
// the one marked both "reduced" in Portfolio Analytics, and the fund took the PMS's name after the plan. No deck is built: the view the slides read.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exchange, storeOf } from '../helpers/deck-books-run.ts';
import { NODE_BUILD, nodeWiring } from '../helpers/node-wiring.ts';
import { largeBook } from '../fixtures/deck-books.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';
import { weightedBeforeAfter, type AnalyticsSide } from '../../app/src/views/weighted-analytics.ts';

const FUND = 'ICICI Pru Large Cap Fund(G)', PMS = 'ICICI Prudential Large Cap', INTO = 'HDFC Flexi Cap Fund(G)';
const fundLine = (move: string | null): unknown[] => ['ICICI Pru Large Cap', true, 4.5, move], pmsLine = (move: string | null): unknown[] => [PMS, false, 12, move];
for (const [what, sold, before, after] of [
  ['the fund is sold whole, the portfolio service is not touched', FUND, [fundLine('exit'), pmsLine(null)], [pmsLine(null)]],
  ['the portfolio service is sold whole, the fund is not touched', PMS, [fundLine(null), pmsLine('exit')], [fundLine(null)]],
  ['neither is touched', 'SBI Large Cap Fund-Reg(G)', [fundLine(null), pmsLine(null)], [fundLine(null), pmsLine(null)]],
] as const) {
  test(`a fund and a portfolio service of the same words: ${what}`, () => {
    const store = storeOf(largeBook(), nodeWiring(NODE_BUILD));
    exchange(sold, INTO)(store);
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    const inp = deckInputsOf(store.get(), 'compute')!, x = weightedBeforeAfter(inp, inp.scenario!.after!);
    const pair = (s: AnalyticsSide): unknown[] => s.a.funds.filter((f) => /^ICICI Pru(?:dential)? Large Cap\b/.test(f.name)).map((f) => [f.name, f.fund, Math.round(f.cr * 100) / 100, f.move]).sort((a, b) => Number(a[2]) - Number(b[2]));
    assert.deepEqual([pair(x.before), pair(x.after!)], [before, after]);
  });
}
