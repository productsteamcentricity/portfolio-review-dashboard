// Rules built and tested on typed inputs but NOT registered (rule bank docs/new-build/observation-rule-bank.md §6.3):
// each reads a figure no engine produces yet, so in the run it could only ever be "not evaluated". A rule joins RULES
// (index.ts) when the engine gives its inputs and the metric adapter (../adapter.ts) copies them.

import type { AnyRule } from '../framework.ts';
import { CON_03 } from './con-03.ts';
import { CON_05 } from './con-05.ts';
import { CON_07 } from './con-07.ts';
import { CON_08 } from './con-08.ts';
import { CON_09 } from './con-09.ts';

export const UNREGISTERED_RULES: readonly { rule: AnyRule; reason: string }[] = [
  { rule: CON_03, reason: 'no engine gives alloc.product (share and scheme count per product structure) or alloc.assetBooks (product lines per asset class)' },
  { rule: CON_05, reason: 'no engine gives lookthrough.equity.top10Pct or .tailUnder1Pct; DIV-01 is not built and observations.DIV-01.fired has no producer' },
  { rule: CON_07, reason: 'no engine gives clients.rows with restPct (the other entities\' share of the family book)' },
  { rule: CON_08, reason: 'no engine gives schemes (merged across accounts, with the number of accounts) or scope.accounts' },
  { rule: CON_09, reason: 'no engine gives irr.accounts (an account\'s largest position and its gap to its benchmark since purchase)' },
];
