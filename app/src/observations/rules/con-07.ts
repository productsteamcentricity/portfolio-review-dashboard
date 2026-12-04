// CON-07 Entity concentration (rule bank docs/new-build/observation-rule-bank.md:404-406):
//   line 405 "Trigger: 2 or more clients and one holds at least `entity_dominance_pct`, or one entity holds a single asset
//            class only."
//   line 406 "Text: "{entity_label} holds {pct} of the family book{mix_note}; the other accounts hold {rest_pct}." Labels
//            only (Q-68)."
// Driver risk, SWOT W (§6.10, line 586).
// UNREGISTERED (rules/unregistered.ts): no engine gives {rest_pct}, the other entities' share of the family book (§2
// `clients[c].sharePct, .assetMix` exist in the entity matrix, the rest does not; 100 minus a share is a new figure, which
// a rule never makes). Typed input (new metric path, a contract request): `clients.rows` = per entity of the family
// {key, label (the analyst's label, Q-68), sharePct (of the family book), restPct (the other entities' share), assetMix:
// [{key, label, pct}] (asset classes the entity holds, pct of its own value)}.
// Read as written: the "2 or more clients" condition is applied to both triggers, because the text speaks of "the other
// accounts" (owner question: the single-asset-class trigger for a one-client family). Family scope only (the text says
// "the family book"): a client's or an advisor's scope is silent.
// A single asset class = exactly one line of assetMix above 0.
// Wording: default awaiting the owner for {mix_note}: ", all of it in {asset}" when the entity holds one asset class,
// else '' (dropped).
// Default awaiting the owner: severity 'attention'; affected share = the entity's share of the family book.

import { defineRule } from '../framework.ts';
import { fillTemplate } from '../compose.ts';
import { fmtPct, isFiniteNum, isObj, isText } from './shared.ts';

type MixLine = { key: string; label: string; pct: number };
type Entity = { key: string; label: string; sharePct: number; restPct: number; assetMix: readonly MixLine[] };

const isMix = (v: unknown): v is MixLine => isObj(v) && isText(v.key) && isText(v.label) && isFiniteNum(v.pct);
const isEntities = (v: unknown): v is readonly Entity[] => Array.isArray(v) && v.every((x) => isObj(x) && isText(x.key)
  && isText(x.label) && isFiniteNum(x.sharePct) && isFiniteNum(x.restPct) && Array.isArray(x.assetMix) && x.assetMix.every(isMix));

/** wording: default awaiting the owner. */
const MIX_NOTE = ', all of it in {asset}';

export const CON_07 = defineRule({
  id: 'CON-07',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  scopes: ['family'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W'],
  inputs: {
    entities: { path: 'clients.rows', is: isEntities },
  },
  thresholds: ['entity_dominance_pct'],
  templates: {
    RO: {
      diagnosis: '{entity_label} holds {pct} of the family book{mix_note}; the other accounts hold {rest_pct}.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    if (ctx.scopeKey !== 'family') return [];
    const rows = ctx.values.entities;
    if (rows.length < 2) return [];
    const bar = ctx.t.entity_dominance_pct;
    const out = [];
    for (const e of rows) {
      const held = e.assetMix.filter((m) => m.pct > 0);
      const single = held.length === 1 ? held[0]! : undefined;
      if (!(e.sharePct >= bar || single !== undefined)) continue;
      const note = single === undefined ? { text: '' } : fillTemplate(MIX_NOTE, { asset: single.label });
      out.push({
        severity: 'attention' as const,
        subject: e.key,
        affectedShare: Math.min(1, Math.max(0, e.sharePct / 100)),
        evidence: [
          ctx.evidence('entities', { metric: `clients[${e.key}].sharePct`, value: e.sharePct, unit: 'pct' }),
          ctx.evidence('entities', { metric: `clients[${e.key}].restPct`, value: e.restPct, unit: 'pct' }),
          ...(single ? [ctx.evidence('entities', { metric: `clients[${e.key}].assetMix[${single.key}].pct`, value: single.pct, unit: 'pct' })] : []),
        ],
        fills: { entity_label: e.label, pct: fmtPct(e.sharePct), rest_pct: fmtPct(e.restPct), mix_note: 'text' in note ? note.text : '' },
      });
    }
    return out;
  },
});
