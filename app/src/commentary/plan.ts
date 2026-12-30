// CR-0047: what the plans shown in a deck do with each holding: the adviser's (C-27) and the AI Analyst's draft (C-40). A sentence of the
// commentary that advises something a plan of the same deck does not do states what the plan does instead: `advise` gives one or the
// other. It gives no reason for the plan and judges none. Only a deck passes plans; the screen and the workbook show the words as before.

import type { PortfolioFacts } from '../insights/facts.ts';
import type { HoldingId } from '../model/ids.ts';
import { companyName, joinList, type Said } from './say.ts';

/** What a plan does with a holding: takes money out (`out`: the whole of it), puts money in, or neither. */
export type Move = { less: boolean; more: boolean; out: boolean; /** CR-0064: none of the three: the scheme stays, and its money goes into this plan of it. */ to?: 'direct' | 'regular'; /** With `to`: a part of it stays in the plan it leaves. */ part?: true };
export type PlanOnDeck = {
  /** How a sentence names it. */
  name: string;
  /** By holding; a holding the plan gives no view on (the AI Analyst could not assess it) is absent. */
  moves: ReadonlyMap<string, Move>;
  /** CR-0064 (D462): the holdings of a scheme whose plan changes, with what happens to the whole scheme (scheme-switch.ts). A sentence on
   * the scheme goes by it; one that sets the plans or the accounts of one scheme side by side goes by the holdings' own moves. */
  switches?: ReadonlyMap<string, { key: string; move: Move }>;
  /** The funds it adds to the portfolio, by their house's key and by its name. */
  newHouses: ReadonlyMap<string, readonly string[]>;
  /** CR-0059 (D450, D451): set where the house of a fund held after the plan is not known (net-equity.ts fundBookKnownOf): what the plan puts
   * into the known lines of a house, less what it takes out of them, paise. The fund may be of any house and can only add to it: the plan is
   * said to add to a house where this is above zero, and nothing is said of any other house. */
  housesUnknown?: (house: Target) => number;
  /** What it does to the asset classes and the sectors; absent: not known. */
  shift?: Shift;
  /** CR-0058 (D424, D425): what it leaves the portfolio with of each company; absent: not known (the AI Analyst's draft). */
  company?: CompanyAfter;
};
/** CR-0058 (D424): what the portfolio holds of a company through every line (its shares, the funds' shares of it and its debt), as shares
 * of the portfolio and of the debt, now and after the plan; `adds`: one of the three ways holds more of it. Null when not known. */
export type CompanyAfter = (key: string) => { ofBook: { now: number; then: number }; ofDebt: { now: number; then: number }; adds: boolean } | null;
/** A plan's outcome for the whole portfolio. */
export type Shift = {
  /** By asset class in lower case: its share of the portfolio now and after the plan, percent, and the money that comes in (below zero:
   * goes out), Crore. Empty for the AI Analyst's draft, which moves money within a class only (engine/ai-analyst/plan.ts). */
  classes: ReadonlyMap<string, { from: number; to: number; cr: number }>;
  /** CR-0058 (D436): a line has no known equity content, now or after the plan: no share of a class after it is stated. */
  unknown?: boolean;
  /** CR-0059 (D443): the portfolio is worth less after the plan than before: money is taken out, and a share after it is of what stays. */
  takenOut?: boolean;
  /** CR-0064 (D475): nothing stays invested after the plan: there is no share of it, of a class or of anything else. */
  none?: boolean;
  /** Whether the equity holds more of the sector after the plan, or the plan adds to a holding with more of it than the equity has. */
  leansTo: (sector: string) => boolean;
};
export const ADVISER_PLAN = "The adviser's plan", ANALYST_PLAN = "The AI Analyst's plan";

type Fund = { kind: string; holdingIds?: readonly HoldingId[] };
type Row = { action: string; holdingIds?: readonly HoldingId[]; destinations?: ReadonlyArray<{ fund: Fund }>; fund?: Fund };
type Rec = { action: string; members: ReadonlyArray<{ id: string }>; destinations: ReadonlyArray<{ kind: string; name: string; holdingIds: readonly string[]; amcKey: string; amc: string }> };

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
export function adviserPlan(rows: readonly Row[], holdingIds: readonly string[], newHouses: ReadonlyMap<string, readonly string[]>, sold: ReadonlySet<string> = new Set(), shift?: Shift): PlanOnDeck {
  const r = recorder(holdingIds);
  for (const x of rows) {
    r.take(x.holdingIds ?? [], x.action);
    if (x.action === 'Top-Up') r.give(x.holdingIds ?? []);
    for (const f of [...(x.destinations ?? []).map((d) => d.fund), ...(x.fund ? [x.fund] : [])]) if (f.kind === 'held') r.give(f.holdingIds ?? []);
  }
  for (const id of sold) { const m = r.moves.get(id); if (m?.less) m.out = true; }
  return { name: ADVISER_PLAN, moves: r.moves, newHouses, ...(shift ? { shift } : {}) };
}
/** The AI Analyst's draft: every holding it assessed has a line, "Retain" too. */
export function analystPlan(recs: readonly Rec[], shift?: Shift): PlanOnDeck {
  const r = recorder(recs.flatMap((x) => x.members.map((m) => m.id)));
  const houses = new Map<string, string[]>();
  for (const x of recs) {
    r.take(x.members.map((m) => m.id), x.action);
    for (const d of x.destinations) { if (d.kind === 'Top-Up') r.give(d.holdingIds); else for (const h of new Set([d.amcKey, d.amc])) houses.set(h, [...(houses.get(h) ?? []), d.name]); }
  }
  return { name: ANALYST_PLAN, moves: r.moves, newHouses: houses, ...(shift ? { shift } : {}) };
}
/** The shift of a plan from the value of each holding before and after it, Crore; `leansTo`: as in Shift. */
export function shiftOf(lines: ReadonlyArray<{ cls: string | null; before: number; after: number }>, leansTo: Shift['leansTo']): Shift {
  const sum = (f: (l: (typeof lines)[number]) => number, of = lines): number => of.reduce((t, l) => t + f(l), 0);
  const [now, then] = [sum((l) => l.before), sum((l) => l.after)];
  const share = (x: number, whole: number): number => (whole > 0 ? (x / whole) * 100 : 0);
  return { leansTo, takenOut: leavesLess(now, then), ...(then <= NOTHING ? { none: true, unknown: true } : {}), classes: new Map([...new Set(lines.map((l) => l.cls ?? ''))].map((c) => {
    const own = lines.filter((l) => (l.cls ?? '') === c), a = sum((l) => l.before, own), b = sum((l) => l.after, own);
    return [c.toLowerCase(), { from: share(a, now), to: share(b, then), cr: b - a }];
  })) };
}
/** Less than a rupee, in Crore: the sum of two halves of one amount. */
const NOTHING = 1e-7;
/** D443: money is taken out: the portfolio is worth less after the plan than before it, in Crore. */
export const leavesLess = (now: number, then: number): boolean => then < now - NOTHING;
/** What a share after the plan is a share of, in the words of C-54:post. */
export const partOf = (x: { takenOut?: boolean } | undefined): string => (x?.takenOut ? 'what stays invested' : 'the portfolio');
const printsMore = (a: number, b: number): boolean => Number(a.toFixed(2)) > Number(b.toFixed(2));
/** Money is added to the class, or its share as the slides print it grows. */
export const classGrows = (p: PlanOnDeck, c: string): boolean => { const x = p.shift?.classes.get(c); return x !== undefined && (x.cr > NOTHING || printsMore(x.to, x.from)); };
export const classIsCut = (p: PlanOnDeck, c: string): boolean => (p.shift?.classes.get(c)?.cr ?? 0) < -NOTHING;
export const shareGrows = (p: PlanOnDeck, c: string): boolean => { const x = p.shift?.classes.get(c); return x !== undefined && printsMore(x.to, x.from); };
export const shareFalls = (p: PlanOnDeck, c: string): boolean => { const x = p.shift?.classes.get(c); return x !== undefined && printsMore(x.from, x.to); };
/** CR-0059 (D447): the share of a class after the plan on the basis on which its row prints it now, percent; null where that is not known.
 * The profile's row counts the hybrid funds: for equity its share after the plan is known on that basis (views/rebalancing-analytics-vm.ts
 * equityLooked); the plan's shift does not count them, so it speaks only where the two are one figure. */
export function classAfter(shift: Shift | undefined, looked: { now: number; then: number } | null, key: string, pct: number): number | null {
  const same = (a: number): boolean => a.toFixed(2) === pct.toFixed(2);
  if (shift?.none) return null;
  if (key === 'equity' && looked && same(looked.now)) return looked.then;
  const own = shift?.classes.get(key), hybrid = shift?.classes.get('hybrid');
  return !own || shift!.unknown || !same(own.from) || (hybrid !== undefined && hybrid.cr > 0) ? null : own.to;
}
export const mixMoves = (p: PlanOnDeck): boolean => [...(p.shift?.classes.keys() ?? [])].some((c) => shareGrows(p, c) || shareFalls(p, c));

/** A fund, line or house a sentence advises on; `houses`: a fund house's key and name, for the funds a plan would add there. */
export type Target = { label: string; ids: readonly string[]; houses?: readonly string[]; /** A house's own funds. */ parts?: ReadonlyArray<{ label: string; ids: readonly string[] }> };
/** Whether `t` is one of several parts of one scheme among the targets of a sentence: "one of the two plans". */
const isPart = (p: PlanOnDeck, t: Target, all: readonly Target[]): boolean => {
  const keys = new Set(t.ids.flatMap((id) => p.switches?.get(id)?.key ?? []));
  return keys.size > 0 && all.some((o) => o !== t && o.ids.some((id) => { const k = p.switches!.get(id)?.key; return k !== undefined && keys.has(k); }));
};
/** What the plan does with a target as a whole, or null when it has no view on any of it. `all`: the targets it is one of. */
export function moveOf(p: PlanOnDeck, t: Target, all: readonly Target[] = []): Move | null {
  if (t.houses && p.housesUnknown) return Math.round(p.housesUnknown(t)) > 0 ? { less: false, more: true, out: false } : null;
  const part = isPart(p, t, all);
  const ms = t.ids.flatMap((id) => { const m = (part ? undefined : p.switches?.get(id)?.move) ?? p.moves.get(id); return m ? [m] : []; });
  const added = (t.houses ?? []).some((h) => p.newHouses.has(h));
  if (ms.length === 0 && !added) return null;
  const less = ms.some((m) => m.less), more = added || ms.some((m) => m.more), to = less || more || t.houses ? undefined : ms.find((m) => m.to)?.to, some = to !== undefined && (ms.some((m) => m.part || !m.to) || ms.length < t.ids.length);
  return { less, more, out: ms.length > 0 && !added && ms.every((m) => m.out && !m.more), ...(to ? { to } : {}), ...(some ? { part: true as const } : {}) };
}

/** Whether a plan does what the sentence advises, from its moves on the targets it has a view on; `at`: each one's place in the targets. */
export type Agrees = (moves: readonly Move[], at: readonly number[]) => boolean;
/** "Bring it down in steps": every one is reduced, none left at once and none added to. */
export const LOWERED: Agrees = (ms) => ms.every((m) => m.less && !m.more && !m.out);
/** "Look into it first": the plan does nothing with it yet. */
export const LEFT_ALONE: Agrees = (ms) => ms.every((m) => !m.less && !m.more && !m.to);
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
/** CR-0064: a scheme that changes its plan; its house, which has no plans, is kept. */
const TO = { direct: 'to the Direct plan', regular: 'to the Regular plan' } as const;
const verbOf = (m: Move): string => (m.out ? 'exits' : m.less && m.more ? 'reduces and adds to' : m.less ? 'reduces' : m.more ? 'adds to' : m.to ? `moves ${m.part ? 'part of ' : ''}... ${TO[m.to]}` : 'keeps');
const VERBS = ['exits', 'reduces', 'reduces and adds to', 'adds to', `moves ... ${TO.direct}`, `moves part of ... ${TO.direct}`, `moves ... ${TO.regular}`, `moves part of ... ${TO.regular}`, 'keeps'] as const;
/** The verb with what it is done to. */
const done = (verb: string, what: string): string => (verb.includes(' ... ') ? verb.replace('...', () => what) : `${verb} ${what}`);

/** A name with no legal form at its end, whose full stop would close the sentence. */
const named = (said: Said, label: string): string => (companyName(label) === label ? said.fund(label) : said.company(label));
/** Where a plan both reduces and adds to a house, "both" would say little: its funds, by what the plan does with each ("exits A,
 * reduces B and adds to C"). Null when no target is such a house. */
function byFund(p: PlanOnDeck, targets: readonly Target[], said: Said): string | null {
  const mixed = targets.filter((t) => { const m = moveOf(p, t); return t.parts !== undefined && m !== null && m.less && m.more; });
  if (mixed.length === 0) return null;
  const all: Array<{ label: string; verb: string }> = [];
  const take = (label: string, verb: string): void => { if (!all.some((x) => x.label === label && x.verb === verb)) all.push({ label, verb }); };
  for (const t of targets) {
    if (!mixed.includes(t)) { const m = moveOf(p, t); if (m) take(t.label, verbOf(m)); continue; }
    for (const f of t.parts!) { const m = moveOf(p, f); if (m && (m.less || m.more)) take(f.label, verbOf(m)); }
    for (const n of new Set((t.houses ?? []).flatMap((h) => p.newHouses.get(h) ?? []))) take(n, 'adds to');
  }
  return joinList(VERBS.flatMap((verb) => {
    const xs = all.filter((x) => x.verb === verb);
    return xs.length === 0 ? [] : [done(verb, xs.length <= 2 ? joinList(xs.map((x) => named(said, x.label))) : `${said.count(xs.length, 'count')} of ${mixed.length === 1 && targets.length === 1 ? 'its' : 'their'} funds`)];
  }));
}

/** "exits Sample A and keeps the other three". */
function doing(p: PlanOnDeck, targets: readonly Target[], said: Said, { of = targets.length, what }: Naming): string {
  const split = byFund(p, targets, said);
  if (split !== null) return split;
  const seen = targets.flatMap((t) => { const m = moveOf(p, t, targets); return m ? [{ label: t.label, verb: verbOf(m) }] : []; });
  const all = seen.length === of;
  if (of === 1) return `${done(seen[0]!.verb, what ? named(said, seen[0]!.label) : 'it')}${seen[0]!.verb === 'keeps' ? ' as it is' : ''}`;
  const groups = VERBS.flatMap((verb) => { const xs = seen.filter((x) => x.verb === verb); return xs.length > 0 ? [{ verb, xs }] : []; });
  if (groups.length === 1 && all) return done(groups[0]!.verb, `${of === 2 ? 'both' : `all ${said.count(of, 'count')}`}${what ? ` ${what}` : ''}`);
  return joinList(groups.map(({ verb, xs }) => {
    if (verb === 'keeps' && all) return `keeps the other${xs.length === 1 ? '' : ` ${said.count(xs.length, 'count')}`}`;
    return done(verb, xs.length <= 2 ? joinList(xs.map((x) => named(said, x.label))) : `${said.count(xs.length, 'count')} of ${what ? `the ${what}` : 'them'}`);
  }));
}

/** A plan's moves on the targets it has a view on, and the place of each. */
export function movesOf(p: PlanOnDeck, targets: readonly Target[]): { ms: Move[]; at: number[] } {
  const all = targets.map((t) => moveOf(p, t, targets));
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
  return plan.length > 0 ? Math.min(...plan) : text.lastIndexOf('. We recommend ');
}

/** A line of the findings (a fund's key, a scheme's, or "holding:" and an id) as a target. */
export function lineTarget(facts: PortfolioFacts, key: string): Target {
  const f = facts.funds.find((x) => x.key === key);
  const h = facts.holdings.filter((x) => `holding:${x.id}` === key || (!f && (x.id === key || x.schemeKey === key)));
  return { label: f?.label ?? h[0]?.name ?? key, ids: f ? f.holdingIds : h.map((x) => x.id) };
}
/** A fund house: the holdings it runs, and its key and name. */
export function houseTarget(facts: PortfolioFacts, name: string, key: string): Target {
  const own = facts.holdings.filter((h) => h.fundHouse === name);
  return { label: name, ids: own.map((h) => h.id), houses: [name, key], parts: partsOf(own) };
}
/** Holdings as funds, each name once. */
export const partsOf = (hs: ReadonlyArray<{ id: string; name: string }>): Array<{ label: string; ids: string[] }> =>
  [...new Set(hs.map((h) => h.name))].map((n) => ({ label: n, ids: hs.filter((h) => h.name === n).map((h) => h.id) }));
/** A company: its shares and its bonds held directly. `lines`: the finding's own list of the lines that reach it. */
export function companyTarget(facts: PortfolioFacts, x: { key: string; label: string }, lines: readonly string[]): Target {
  return { label: x.label, ids: facts.holdings.filter((h) => {
    const c = facts.detail?.holdings[h.id]?.company, p = h.product.kind === 'value' ? String(h.product.v) : '';
    return (c?.kind === 'value' && c.v.key === x.key) || (lines.includes(`holding:${h.id}`) && !['MF', 'SIF', 'PMS', 'AIF'].includes(p));
  }).map((h) => h.id) };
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
 * do, where one does not trim each of them, adds to one of them, or takes from one of the others. `said44`: the texts of the Portfolio
 * Observations of the deck; what they say the plans do with these houses is not said twice (CR-0058). */
export function glanceOnHouses(text: string, houses: readonly Target[], cap: string, plans: readonly PlanOnDeck[], said: Said, said44: readonly string[] = []): string {
  const at = /^Trimming (.+) back toward the .+? cap and redeploying into other quality houses already held \((.+)\) would /.exec(text);
  if (!at) return text;
  const above = houses.filter((h) => at[1]!.split(' and ').includes(h.label)), into = houses.filter((h) => at[2]!.split(', ').includes(h.label));
  const agrees: Agrees = (ms, i) => ms.every((m, k) => (i[k]! < above.length ? m.less && !m.more : !m.less));
  if (above.length === 0 || everyPlan(plans, agrees, [...above, ...into])) return text;
  const does = advise(plans, said, '', () => false, above);
  return `${joinList(above.map((h) => h.label))} ${above.length === 1 ? 'is' : 'are each'} above the ${cap} cap for one house. ${said44.some((t) => t.includes(does)) ? '' : does}`.trim();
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
