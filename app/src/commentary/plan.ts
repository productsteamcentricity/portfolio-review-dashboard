// CR-0047: what the plans shown in a deck do with each holding: the adviser's (C-27) and the AI Analyst's draft (C-40). A sentence of the
// commentary that advises something a plan of the same deck does not do states what the plan does instead: `advise` gives one or the
// other. It gives no reason for the plan and judges none. Only a deck passes plans; the screen and the workbook show the words as before.

import type { PortfolioFacts } from '../insights/facts.ts';
import type { HoldingId } from '../model/ids.ts';
import { joinList, type Said } from './say.ts';

/** What a plan does with a holding: takes money out (`out`: the whole of it), puts money in, or neither. */
export type Move = { less: boolean; more: boolean; out: boolean };
export type PlanOnDeck = {
  /** How a sentence names it. */
  name: string;
  /** By holding; a holding the plan gives no view on (the AI Analyst could not assess it) is absent. */
  moves: ReadonlyMap<string, Move>;
  /** The fund houses of the funds it adds to the portfolio, by key and by name. */
  newHouses: ReadonlySet<string>;
};
export const ADVISER_PLAN = "The adviser's plan", ANALYST_PLAN = "The AI Analyst's plan";

type Fund = { kind: string; holdingIds?: readonly HoldingId[] };
type Row = { action: string; holdingIds?: readonly HoldingId[]; destinations?: ReadonlyArray<{ fund: Fund }>; fund?: Fund };
type Rec = { action: string; members: ReadonlyArray<{ id: string }>; destinations: ReadonlyArray<{ kind: string; holdingIds: readonly string[]; amcKey: string; amc: string }> };

const REDUCES: ReadonlySet<string> = new Set(['Exit', 'Partial Rebalance']);
const still = (): Move => ({ less: false, more: false, out: false });
function recorder(ids: Iterable<string>): { moves: Map<string, Move>; take: (ids: readonly string[], action: string) => void; give: (ids: readonly string[]) => void } {
  const moves = new Map<string, Move>([...ids].map((id) => [id, still()]));
  const at = (id: string): Move => { let m = moves.get(id); if (!m) moves.set(id, m = still()); return m; };
  return {
    moves,
    take: (xs, action) => { if (REDUCES.has(action)) for (const id of xs) { const m = at(id); m.less = true; if (action === 'Exit') m.out = true; } },
    give: (xs) => { for (const id of xs) at(id).more = true; },
  };
}

/** The adviser's plan: a holding it has no row for stays as it is. `sold`: the holdings of which nothing is left after it, whatever the
 * action is called. */
export function adviserPlan(rows: readonly Row[], holdingIds: readonly string[], newHouses: Iterable<string>, sold: ReadonlySet<string> = new Set()): PlanOnDeck {
  const r = recorder(holdingIds);
  for (const x of rows) {
    r.take(x.holdingIds ?? [], x.action);
    if (x.action === 'Top-Up') r.give(x.holdingIds ?? []);
    for (const f of [...(x.destinations ?? []).map((d) => d.fund), ...(x.fund ? [x.fund] : [])]) if (f.kind === 'held') r.give(f.holdingIds ?? []);
  }
  for (const id of sold) { const m = r.moves.get(id); if (m?.less) m.out = true; }
  return { name: ADVISER_PLAN, moves: r.moves, newHouses: new Set(newHouses) };
}
/** The AI Analyst's draft: every holding it assessed has a line, "Retain" too. */
export function analystPlan(recs: readonly Rec[]): PlanOnDeck {
  const r = recorder(recs.flatMap((x) => x.members.map((m) => m.id)));
  const houses = new Set<string>();
  for (const x of recs) {
    r.take(x.members.map((m) => m.id), x.action);
    for (const d of x.destinations) { if (d.kind === 'Top-Up') r.give(d.holdingIds); else { houses.add(d.amcKey); houses.add(d.amc); } }
  }
  return { name: ANALYST_PLAN, moves: r.moves, newHouses: houses };
}

/** A fund, line or house a sentence advises on; `houses`: a fund house's key and name, for the funds a plan would add there. */
export type Target = { label: string; ids: readonly string[]; houses?: readonly string[] };
/** What the plan does with a target as a whole, or null when it has no view on any of it. */
export function moveOf(p: PlanOnDeck, t: Target): Move | null {
  const ms = t.ids.flatMap((id) => { const m = p.moves.get(id); return m ? [m] : []; });
  const added = (t.houses ?? []).some((h) => p.newHouses.has(h));
  return ms.length === 0 && !added ? null : { less: ms.some((m) => m.less), more: added || ms.some((m) => m.more), out: ms.length > 0 && !added && ms.every((m) => m.out && !m.more) };
}

/** Whether a plan does what the sentence advises, from its moves on the targets it has a view on; `at`: each one's place in the targets. */
export type Agrees = (moves: readonly Move[], at: readonly number[]) => boolean;
/** "Bring it down in steps": every one is reduced, none left at once and none added to. */
export const LOWERED: Agrees = (ms) => ms.every((m) => m.less && !m.more && !m.out);
/** "Look into it first": the plan does nothing with it yet. */
export const LEFT_ALONE: Agrees = (ms) => ms.every((m) => !m.less && !m.more);
/** "Keep it": some of it stays. */
export const KEPT: Agrees = (ms) => ms.every((m) => !m.out);
export const NOT_ADDED_TO: Agrees = (ms) => ms.every((m) => !m.more);
/** "Close the ones that do no job of their own": some leave, and none is added to. */
export const SOME_LEAVE: Agrees = (ms) => ms.some((m) => m.out) && ms.every((m) => !m.more);
/** "Keep one or two of them": the others leave. */
export const FEW_STAY: Agrees = (ms) => { const n = ms.filter((m) => !m.out).length; return n >= 1 && n <= 2; };
/** "Keep one of each group and let the others go"; `groups`: the places of the targets that belong together. */
export const oneOfEach = (groups: ReadonlyArray<readonly number[]>): Agrees => (ms, at) => groups.every((g) => {
  const own = ms.filter((_m, i) => g.includes(at[i]!));
  return own.length < 2 || own.filter((m) => !m.out).length === 1;
});

/** "Keep one of the two." */
export const ONE_STAYS: Agrees = oneOfEach([[0, 1]]);

/** `of`: how many things the text counts (the targets, when left out); `what`: how it calls them, where "them" could be misread. */
export type Naming = { of?: number; what?: string };
const verbOf = (m: Move): string => (m.out ? 'exits' : m.less && m.more ? 'reduces and adds to' : m.less ? 'reduces' : m.more ? 'adds to' : 'keeps');
const VERBS = ['exits', 'reduces', 'reduces and adds to', 'adds to', 'keeps'] as const;

/** "exits Sample A and keeps the other three". */
function doing(p: PlanOnDeck, targets: readonly Target[], said: Said, { of = targets.length, what }: Naming): string {
  const seen = targets.flatMap((t) => { const m = moveOf(p, t); return m ? [{ label: t.label, verb: verbOf(m) }] : []; });
  const all = seen.length === of;
  if (of === 1) return `${seen[0]!.verb} ${what ? said.fund(seen[0]!.label) : 'it'}${seen[0]!.verb === 'keeps' ? ' as it is' : ''}`;
  const groups = VERBS.flatMap((verb) => { const xs = seen.filter((x) => x.verb === verb); return xs.length > 0 ? [{ verb, xs }] : []; });
  if (groups.length === 1 && all) return `${groups[0]!.verb} ${of === 2 ? 'both' : `all ${said.count(of, 'count')}`}${what ? ` ${what}` : ''}`;
  return joinList(groups.map(({ verb, xs }) => {
    if (verb === 'keeps' && all) return `keeps the other${xs.length === 1 ? '' : ` ${said.count(xs.length, 'count')}`}`;
    return `${verb} ${xs.length <= 2 ? joinList(xs.map((x) => said.fund(x.label))) : `${said.count(xs.length, 'count')} of ${what ? `the ${what}` : 'them'}`}`;
  }));
}

/** A plan's moves on the targets it has a view on, and the place of each. */
export function movesOf(p: PlanOnDeck, targets: readonly Target[]): { ms: Move[]; at: number[] } {
  const all = targets.map((t) => moveOf(p, t));
  return { ms: all.filter((m) => m !== null), at: all.flatMap((m, i) => (m ? [i] : [])) };
}
/** `advice`, unless a plan of the deck does otherwise with the targets: then what each plan does with them. */
export function advise(plans: readonly PlanOnDeck[], said: Said, advice: string, agrees: Agrees, targets: readonly Target[], naming: Naming = {}): string {
  const seen = plans.map((p) => ({ p, ...movesOf(p, targets) })).filter((x) => x.ms.length > 0);
  if (seen.every((x) => agrees(x.ms, x.at))) return advice;
  const xs = seen.map(({ p }) => ({ name: p.name, does: doing(p, targets, said, naming) }));
  return xs.length === 2 && xs[0]!.does === xs[1]!.does ? `${xs[0]!.name} ${xs[0]!.does}, and so does ${xs[1]!.name.replace(/^The/, () => 'the')}.` : seen.map(({ p }, i) => `${p.name} ${i > 0 && targets.length === 1 && (naming.of ?? 1) === 1 ? doing(p, targets, said, {}) : xs[i]!.does}.`).join(' ');
}
/** Where the closing sentence of a text begins (the advice, or what a plan does), after the full stop before it; -1: it has none. */
export function closingAt(text: string): number {
  const plan = [ADVISER_PLAN, ANALYST_PLAN].map((x) => text.indexOf(`. ${x} `)).filter((i) => i >= 0);
  return plan.length > 0 ? Math.min(...plan) : text.lastIndexOf('. We would ');
}

/** A line of the findings (a fund's key, a scheme's, or "holding:" and an id) as a target. */
export function lineTarget(facts: PortfolioFacts, key: string): Target {
  const f = facts.funds.find((x) => x.key === key);
  const h = facts.holdings.filter((x) => `holding:${x.id}` === key || (!f && (x.id === key || x.schemeKey === key)));
  return { label: f?.label ?? h[0]?.name ?? key, ids: f ? f.holdingIds : h.map((x) => x.id) };
}
/** A fund house: the holdings it runs, and its key and name. */
export function houseTarget(facts: PortfolioFacts, name: string, key: string): Target {
  return { label: name, ids: facts.holdings.filter((h) => h.fundHouse === name).map((h) => h.id), houses: [name, key] };
}
/** The shares held directly, or those of the companies of `keys` only. */
export function shareTargets(facts: PortfolioFacts, keys: ReadonlySet<string> | null): Target[] {
  return facts.holdings.flatMap((h) => {
    const c = facts.detail?.holdings[h.id]?.company;
    return c?.kind === 'value' && (keys === null || keys.has(c.v.key)) ? [{ label: h.name, ids: [h.id] }] : [];
  });
}

/** Whether every plan that has a view on the targets does what the sentence advises. */
export const everyPlan = (plans: readonly PlanOnDeck[], agrees: Agrees, targets: readonly Target[]): boolean =>
  plans.every((p) => { const m = movesOf(p, targets); return m.ms.length === 0 || agrees(m.ms, m.at); });

/** The at-a-glance sentence of C-13 on trimming the houses above the cap and putting the money into other houses held: what the plans
 * do, where one does not trim each of them, adds to one of them, or takes from one of the others. */
export function glanceOnHouses(text: string, houses: readonly Target[], cap: string, plans: readonly PlanOnDeck[], said: Said): string {
  const at = /^Trimming (.+) back toward the .+? cap and redeploying into other quality houses already held \((.+)\) would /.exec(text);
  if (!at) return text;
  const above = houses.filter((h) => at[1]!.split(' and ').includes(h.label)), into = houses.filter((h) => at[2]!.split(', ').includes(h.label));
  const agrees: Agrees = (ms, i) => ms.every((m, k) => (i[k]! < above.length ? m.less && !m.more : !m.less));
  if (above.length === 0 || everyPlan(plans, agrees, [...above, ...into])) return text;
  const does = advise(plans, said, '', () => false, above);
  return `${joinList(above.map((h) => h.label))} ${above.length === 1 ? 'is' : 'are each'} above the ${cap} cap for one house. ${does}`.trim();
}

type Card = { text: string | null; edit?: unknown; parts: readonly { label: string; text: string }[] };
/** The cards of C-13 beside a plan: the clause on sending new money to other houses goes where a plan adds to one of the two houses it
 * is said of, and the clause on a switch review where a plan adds to one of its funds. The finding stays; an edit is never cut. */
export function cardsBesidePlans<C extends Card, G extends { items: readonly C[] }, V extends { groups: readonly G[] }>(vm: V, plans: readonly PlanOnDeck[], targets: readonly Target[]): V {
  if (plans.length === 0) return vm;
  const card = (c: C): C => {
    const m = c.text === null || c.edit ? null : /, so (?:new money is better directed to other houses|(?:it warrants|they warrant) a switch review rather than continued monitoring)\./.exec(c.text);
    if (!m) return c;
    // of the sentence it closes, not of the whole card
    const from = Math.max(0, ...[...c.text!.slice(0, m.index).matchAll(/[.;] (?=\S)/g)].map((x) => x.index));
    if (everyPlan(plans, NOT_ADDED_TO, targets.filter((t) => c.text!.slice(from, m.index).includes(t.label)))) return c;
    const cut = (t: string): string => t.replace(m[0], () => '.');
    const parts = c.parts.map((q) => ({ ...q, text: cut(q.text) }));
    // the clause may be a part of its own, after a comma
    const own = parts.findIndex((q) => q.text === m[0].slice(2));
    if (own > 0) { parts[own - 1]!.text = parts[own - 1]!.text.replace(/,$/, () => '.'); parts.splice(own, 1); }
    return { ...c, text: cut(c.text!), parts };
  };
  return { ...vm, groups: vm.groups.map((g) => ({ ...g, items: g.items.map(card) })) };
}
