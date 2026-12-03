// CON-08 Same scheme across accounts (rule bank docs/new-build/observation-rule-bank.md:408-409):
//   line 409 "Trigger: a scheme held in 2 or more accounts. Text: "{scheme_list} each sit in {n} of the {n_accounts}
//            accounts." Severity watch."
// Driver risk, SWOT W (§6.10, line 586).
// UNREGISTERED (rules/unregistered.ts): no engine gives the schemes merged across accounts (§2 `schemes[j]` with
// `cmvPct` and `accounts`) or the number of accounts of the scope. Typed inputs (contract requests): `schemes` = per
// scheme {key, label, accounts (the number of accounts holding it), cmvPct (share of the scope's value)};
// `scope.accounts` = the number of accounts of the scope (a new path; §2 has none).
// "2 or more" is the bank's own trigger, not a threshold of the table. One observation per distinct {n}, the schemes held
// in exactly n accounts, largest first, so "each sit in {n}" is true of every scheme listed; the subject is the n.
// Wording: default awaiting the owner for {scheme_list}: "A, B and C" (shared.ts nameList).
// Default awaiting the owner: affected share = the listed schemes' shares together (materiality only, never printed).

import { defineRule } from '../framework.ts';
import { isCount, isFiniteNum, isObj, isText, nameList } from './shared.ts';

type Scheme = { key: string; label: string; accounts: number; cmvPct: number };
const isSchemes = (v: unknown): v is readonly Scheme[] => Array.isArray(v)
  && v.every((x) => isObj(x) && isText(x.key) && isText(x.label) && isCount(x.accounts) && isFiniteNum(x.cmvPct));

/** The bank's trigger: "a scheme held in 2 or more accounts" (line 409). */
const MIN_ACCOUNTS = 2;

export const CON_08 = defineRule({
  id: 'CON-08',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W'],
  inputs: {
    schemes: { path: 'schemes', is: isSchemes },
    nAccounts: { path: 'scope.accounts', is: isCount },
  },
  thresholds: [],
  templates: {
    RO: { diagnosis: '{scheme_list} each sit in {n} of the {n_accounts} accounts.', evidence: '', implication: '' },
  },
  evaluate(ctx) {
    const byN = new Map<number, Scheme[]>();
    for (const s of ctx.values.schemes) {
      if (s.accounts < MIN_ACCOUNTS) continue;
      byN.set(s.accounts, [...(byN.get(s.accounts) ?? []), s]);
    }
    const nAccounts = ctx.values.nAccounts;
    return [...byN].sort((a, b) => b[0] - a[0]).map(([n, list]) => {
      const sorted = [...list].sort((a, b) => b.cmvPct - a.cmvPct || (a.key < b.key ? -1 : 1));
      return {
        severity: 'watch' as const,
        subject: `accounts:${n}`,
        affectedShare: Math.min(1, Math.max(0, sorted.reduce((t, s) => t + s.cmvPct, 0) / 100)),
        evidence: [
          ...sorted.map((s) => ctx.evidence('schemes', { metric: `schemes[${s.key}].accounts`, value: s.accounts, unit: 'count' })),
          ctx.evidence('nAccounts', { unit: 'count' }),
        ],
        fills: { scheme_list: nameList(sorted.map((s) => s.label)), n: String(n), n_accounts: String(nAccounts) },
      };
    });
  },
});
