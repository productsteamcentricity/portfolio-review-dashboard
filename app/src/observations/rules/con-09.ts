// CON-09 An account's largest position is a weak fund (rule bank docs/new-build/observation-rule-bank.md:411-413):
//   line 412 "Trigger: the largest position of an account is at least `account_largest_pct` of it and trails its
//            benchmark by at least `account_laggard_gap_pp`."
//   line 413 "Text: "In {account_label}, the single largest position, at {pct}, is {fund}, which trails its own benchmark
//            by about {gap_bps} basis points since purchase.""
// Driver return, SWOT W (§6.10, line 591). Needs the IRR file (v1, IRR file).
// UNREGISTERED (rules/unregistered.ts): no engine gives an account's largest position with its gap to its benchmark
// since purchase. Typed input (a new metric path, a contract request): `irr.accounts` = per account {key, label (the
// analyst's label), largest: {key, fund, pct (share of the account's value), gapBp (benchmark XIRR minus the fund's
// XIRR since purchase, basis points: positive = trails)}}.
// The gap is read once, in basis points, as the text prints it; the threshold (pp) is compared as gapBp >= key x 100
// (a unit of the comparison, never a printed figure). {gap_bps} prints the engine's figure to whole basis points
// ("about", excelFixed 0 places).
// Default awaiting the owner: severity 'attention'; affected share = the position's share of its account.

import { defineRule } from '../framework.ts';
import { excelFixed } from '../../views/format.ts';
import { fmtPct, isFiniteNum, isObj, isText } from './shared.ts';

type Account = { key: string; label: string; largest: { key: string; fund: string; pct: number; gapBp: number } };
const isAccounts = (v: unknown): v is readonly Account[] => Array.isArray(v) && v.every((x) => isObj(x) && isText(x.key)
  && isText(x.label) && isObj(x.largest) && isText(x.largest.key) && isText(x.largest.fund) && isFiniteNum(x.largest.pct)
  && isFiniteNum(x.largest.gapBp));

const BP_PER_PP = 100;

export const CON_09 = defineRule({
  id: 'CON-09',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'return',
  swot: ['W'],
  inputs: {
    accounts: { path: 'irr.accounts', is: isAccounts },
  },
  thresholds: ['account_largest_pct', 'account_laggard_gap_pp'],
  templates: {
    RO: {
      diagnosis: 'In {account_label}, the single largest position, at {pct}, is {fund}, which trails its own benchmark by about {gap_bps} basis points since purchase.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { account_largest_pct: largestBar, account_laggard_gap_pp: gapBar } = ctx.t;
    const out = [];
    for (const a of ctx.values.accounts) {
      const p = a.largest;
      if (!(p.pct >= largestBar && p.gapBp >= gapBar * BP_PER_PP)) continue;
      out.push({
        severity: 'attention' as const,
        subject: a.key,
        affectedShare: Math.min(1, Math.max(0, p.pct / 100)),
        evidence: [
          ctx.evidence('accounts', { metric: `irr.accounts[${a.key}].largest[${p.key}].pct`, value: p.pct, unit: 'pct' }),
          ctx.evidence('accounts', { metric: `irr.accounts[${a.key}].largest[${p.key}].gapBp`, value: p.gapBp, unit: 'bp' }),
        ],
        fills: { account_label: a.label, pct: fmtPct(p.pct), fund: p.fund, gap_bps: excelFixed(p.gapBp, 0) },
      });
    }
    return out;
  },
});
