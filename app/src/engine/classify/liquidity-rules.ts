// Liquidity from a rules table (E-18): tables/liquidity-rules.json. The close-ended rules are the live page's, so for
// every product they cover the answer equals liquidity.ts's liquidityClass. Product types the documents never decided
// (fixed deposits, SIFs, unlisted NCDs) get no label and a reason, never a guess. The file's own label still wins
// (liquidity.ts liquidityLabel): this module is the rule only.

import { withShortKinds } from '../match/product-class.ts';
import rulesTable from './tables/liquidity-rules.json' with { type: 'json' };

export type LiquidityRule = { field: 'product' | 'category'; pattern: string; note?: string; reason?: string };
export type LiquidityRules = { closeEnded: LiquidityRule[]; undecided: LiquidityRule[]; otherwise: string };
export type LiquidityReading =
  | { label: 'Open Ended' | 'Close Ended'; how: 'rule' | 'default' }
  | { label: null; how: 'undecided'; reason: string };

const hit = (r: LiquidityRule, product: string, category: string): boolean =>
  new RegExp(r.pattern, 'i').test(r.field === 'product' ? product : category);

export function readLiquidity(product: unknown, category: unknown, rules: LiquidityRules = rulesTable as LiquidityRules): LiquidityReading {
  const p = withShortKinds(product); // KI-599, as liquidity.ts
  const k = String(category ?? '');
  if (rules.closeEnded.some((r) => hit(r, p, k))) return { label: 'Close Ended', how: 'rule' };
  const u = rules.undecided.find((r) => hit(r, p, k));
  if (u) return { label: null, how: 'undecided', reason: u.reason ?? 'liquidity not decided' };
  return { label: rules.otherwise as 'Open Ended', how: 'default' };
}
