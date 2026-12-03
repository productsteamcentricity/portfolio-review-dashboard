// The observation rules of the rule bank (docs/new-build/observation-rule-bank.md §6), one file per rule in this folder.
// A rule joins the run by one import and one entry below, in the rule bank's order; the framework (../framework.ts) is
// never edited for it. No rule is shipped yet: the first ones come in their own pieces.

import type { AnyRule } from '../framework.ts';
import { createRegistry } from '../framework.ts';
import type { RuleRegistry } from '../framework.ts';

export const RULES: readonly AnyRule[] = [];

/** The registry of the shipped rules; it refuses a malformed rule or a repeated id. */
export function shippedRules(): RuleRegistry {
  return createRegistry(RULES);
}
