// CR-0041: Portfolio Observations as the new dashboard shows it, on the screen, in the workbook and on the slide: the engine's page
// with each item's text written by the rules of observations.ts, its figures in the review's unit. The run itself is not changed:
// `wordedRun` gives a copy whose page 1 carries the new texts, so every reader of the page (views/cio-pages-vm.ts) prints the
// same words, keeps the same keys and evidence, and an analyst's edit stands as before. The current dashboard never calls this.

import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { InsightRun } from '../insights/index.ts';
import type { InsightFinding } from '../insights/finding.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { PageItem, PageText } from '../insights/language/pages-text.ts';
import { displayRounded } from '../views/format.ts';
import { cioPage1VM, type CioRun, type CioState } from '../views/cio-pages-vm.ts';
import { slideUnit } from '../exports/pptx/deck-format.ts';
import { checked, overOf, Said, tagOf } from './say.ts';
import type { E2Figures } from '../insights/tests/cio-e2.ts';
import type { PlanOnDeck } from './plan.ts';
import { hedgeOf } from './net-equity.ts';
import { concentrated, itemText, LEFT_OFF, NO_EXTRAS, overallText, tidy, type Extras, type Scene, type Tenor } from './observations.ts';
import { COMBINED, combined, type Combined } from './combined.ts';
import { breachOf, importanceOf, kindOf, leadAt, leadOf, PART_ORDER, type Lead } from './kinds.ts';
import { ADVISER_PLAN } from './plan.ts';
import { fnv1a64 } from '../engine/ids.ts';

type Ran = { run: InsightRun; facts: PortfolioFacts };
/** What the deck's plan does, by the holdings it touches: the AI Analyst's lines and the scenario's rows (the store's own objects). */
export type PlanRead = {
  analyst: { recs: ReadonlyArray<{ action: string; members: ReadonlyArray<{ id: string }> }> } | null;
  scenario: { rows: ReadonlyArray<{ action: string; holdingIds?: readonly string[] }> } | null;
};
const LESS: ReadonlySet<string> = new Set(['Exit', 'Partial Rebalance']);
/** The holdings a plan reduces or exits. */
export const reducedBy = (p: PlanRead | null): ReadonlySet<string> => new Set([
  ...(p?.analyst?.recs ?? []).filter((r) => LESS.has(r.action)).flatMap((r) => r.members.map((m) => m.id)),
  ...(p?.scenario?.rows ?? []).filter((r) => LESS.has(r.action)).flatMap((r) => r.holdingIds ?? []),
]);

/** The figures of each text a page was given, for the slide's references and the tests. */
export type SaidOf = ReadonlyMap<string, ReadonlyArray<{ text: string; source: string }>>;

/** The gap between a fund's Regular figure and its benchmark's, both as printed, for every fund of the scope (D293). */
export function regularGaps(perf: PerformanceResult | null, facts: PortfolioFacts): Scene['regularGap'] {
  if (!perf) return () => null;
  const rows = new Map(perf.regular.flatMap((b) => b.groups.flatMap((g) => g.funds.flatMap((r) => r.holdingIds.map((id) => [id as string, r] as const)))));
  const byFund = new Map(facts.funds.map((f) => [f.key, f.holdingIds]));
  return (fund: string, t: Tenor) => {
    const r = (byFund.get(fund) ?? []).map((id) => rows.get(id)).find((x) => x !== undefined);
    const own = r?.r[t], bench = r?.bench?.r[t];
    return own?.kind === 'value' && bench?.kind === 'value' ? (Math.round(displayRounded(bench.v) * 100) - Math.round(displayRounded(own.v) * 100)) / 100 : null;
  };
}

const findingsOf = (run: InsightRun): Map<string, InsightFinding> => new Map([...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm].map((f) => [f.id, f]));

/** A combined insight as a finding of the run, so that its key, its tick, an edit of it and its evidence work as any other item's. Its
 * fingerprint is of its figures: an edit goes stale when they change, and not because one deck shows a plan. */
function asFinding(c: Combined, figures: readonly { text: string }[], scopeKey: string): InsightFinding {
  const fingerprint = `fp1_${fnv1a64(JSON.stringify(figures.map((f) => f.text)))}`;
  return {
    id: `${c.id}@1:${scopeKey}:${fingerprint}`, testId: c.id as unknown as InsightFinding['testId'], version: 1, section: 'construction', subjectKey: c.id, subjects: [...c.subjects],
    affectedValueCr: 0, affectedShare: 0, severity: c.positive ? 'positive' : 'medium', materiality: 0, material: true, evidenceClass: 'high', classWhy: [], coverage: 1,
    figures: {}, evidence: [], rows: { funds: [], pairs: [], companies: [], holdings: [] }, guards: [], fingerprint,
  } as InsightFinding;
}

/** Page 1 with its items' texts written by the rules; `perf`: the returns the deck's Performance sheet prints; `plan`: what the deck
 * proposes; `keep` is given the figures of each text; `deck`: the plans the deck shows (CR-0047), for the slide's own words. */
export function wordedPage1(r: Ran, perf: PerformanceResult | null, plan: PlanRead | null = null, keep?: Map<string, ReadonlyArray<{ text: string; source: string }>>, deck?: Scene['deck'], extras: Extras = NO_EXTRAS, /** Given the combined insights of the page as findings. */ made?: InsightFinding[]): PageText | null {
  const page = r.run.text.page1;
  if (!page) return null;
  const { facts } = r;
  const unit = slideUnit(facts.totalValueCr.kind === 'value' ? [facts.totalValueCr.v] : []);
  const byId = findingsOf(r.run);
  const onItems = page.sections.flatMap((x) => (x.heading === 'To confirm' ? [] : x.items.flatMap((it) => it.findingIds.map((id) => byId.get(id)).filter((f): f is InsightFinding => f !== undefined))));
  const equityFull = onItems.some((f) => f.testId === 'CIO-E2' && ((f.figures as unknown as Partial<E2Figures>).out ?? []).some((o) => o.side === 'above' && /equity/i.test(o.label)));
  const foldedOnto = (r.run.page1?.folded ?? []).map((x) => byId.get(x.findingId)).filter((f): f is InsightFinding => f !== undefined);
  // a deck without the plan's slides says nothing of the plan
  const known = deck && !deck.plans.some((p) => p.name === ADVISER_PLAN) ? { ...extras, outcome: null } : extras;
  const fixed = { facts, extras: known, concerns: [] as InsightFinding[], regularGap: regularGaps(perf, facts), hedge: hedgeOf(facts), reduced: reducedBy(plan), onPage: new Set<string>(onItems.map((f) => f.testId)), equityFull, oneName: concentrated([...onItems, ...foldedOnto]) };
  const scene = (own = deck): Scene => ({ ...fixed, said: new Said(unit), ...(own ? { deck: own } : {}) });
  // the findings that need attention, as the page has them: what the plan's paragraph answers one by one
  fixed.concerns.push(...page.sections.filter((x) => x.heading === 'Needs attention').flatMap((x) => x.items.flatMap((it) => { const f = it.findingIds.map((id) => byId.get(id)).find((q) => q !== undefined); return f ? [f] : []; })));
  const foldedInto = new Map<string, InsightFinding[]>();
  for (const x of r.run.page1?.folded ?? []) { const f = byId.get(x.findingId); if (f) foldedInto.set(x.into, [...(foldedInto.get(x.into) ?? []), f]); }
  const said = new Set<string>();
  const once = (t: string | null): string | null => (t === null || said.has(t) ? null : (said.add(t), t));
  // CR-0051: the combined insights first: an item they already hold is left off, and a rule may ask which of the others stands on the page
  const all = [...byId.values()].flatMap((f) => [f, ...(f.children ?? [])]);
  const found = (test: string): InsightFinding | undefined => all.find((f) => f.testId === test);
  const added = COMBINED.flatMap((id): Array<{ positive: boolean; item: PageItem }> => {
    const s = scene(), c = combined(id, s, found), ok = c && once(checked(c.text, s.said));
    if (!c || !ok) return [];
    keep?.set(ok, s.said.facts);
    // the figures are the page's own, whatever a deck shows
    const own = deck ? { ...fixed, extras, said: new Said(unit) } : s;
    if (deck) combined(id, own, found);
    const f = asFinding(c, own.said.facts, r.run.scopeKey);
    made?.push(f);
    fixed.onPage.add(id);
    if (!c.positive) fixed.concerns.push(f);
    return [{ positive: c.positive, item: { text: ok, findingIds: [f.id, ...c.from.map((x) => x.id).filter((x) => byId.has(x))], evidence: [], links: [], names: [...new Set(s.said.facts.filter((x) => x.source === 'name').map((x) => x.text))] } }];
  });
  const band = page.sections.some((x) => x.heading !== 'Overall view' && x.items.some((it) => it.findingIds.some((id) => id.startsWith('CIO-E2@'))));
  const sections = page.sections.map((sec) => ({
    ...sec,
    items: sec.items.flatMap((it): PageItem[] => {
      const s = scene();
      if (sec.heading === 'Overall view') {
        const t = overallText(s, band);
        const ok = t === null ? null : once(checked(t, s.said));
        if (ok !== null) keep?.set(ok, s.said.facts);
        // the shape of the portfolio is no finding: it rests on the review's own values
        return ok === null ? [{ ...it, text: tidy(it.text, unit) }] : [{ ...it, text: ok, findingIds: [], links: [], evidence: [], names: s.said.facts.filter((f) => f.source === 'name').map((f) => f.text) }];
      }
      const parent = it.findingIds.map((id) => byId.get(id)).find((f) => f !== undefined);
      const t = parent && sec.heading !== 'To confirm' ? itemText(parent, foldedInto.get(parent.id) ?? [], s) : null;
      if (t === LEFT_OFF) return [];
      if (parent?.testId === 'CIO-A1' && all.some((x) => x.testId === 'CIO-A2' && x.severity !== 'positive')) s.said.tag('overlap');
      if (parent && parent.severity !== 'positive') s.said.over(breachOf(parent.testId, parent.figures));
      const ok = t === null ? null : once(checked(t, s.said));
      if (ok !== null) keep?.set(ok, s.said.facts);
      // a sentence the slide's words cannot say is left off it, never printed in the engine's, which read no plan
      if (ok === null && deck && t !== null) return [];
      if (ok === null) return [{ ...it, text: tidy(it.text, unit) }];
      const names = s.said.facts.filter((f) => f.source === 'name').map((f) => f.text);
      return [{ ...it, text: ok, evidence: it.evidence.map((x) => tidy(x, unit)), names: [...new Set([...it.names, ...names])] }];
    }),
  }));
  for (const [heading, positive] of [['Needs attention', false], ['What is right', true]] as const) {
    const items = added.filter((x) => x.positive === positive).map((x) => x.item);
    if (items.length === 0) continue;
    const at = sections.findIndex((x) => x.heading === heading);
    if (at >= 0) sections[at] = { ...sections[at]!, items: [...sections[at]!.items, ...items] };
    else sections.splice(positive ? sections.length : sections.findIndex((x) => x.heading === 'Overall view') + 1, 0, { heading, items });
  }
  return { ...page, sections: sections.filter((sec) => sec.items.length > 0) };
}
/** The run with the page and the findings of its combined insights. */
const withPage = (r: Ran, page1: PageText | null, made: readonly InsightFinding[]): Ran =>
  ({ ...r, run: { ...r.run, selection: made.length === 0 ? r.run.selection : { ...r.run.selection, supporting: [...r.run.selection.supporting, ...made] }, text: { ...r.run.text, page1 } } });

/** The figures of the combined insights and what they are read from, so that they are made only when one of `from` changed. */
export type ExtrasOf = { from: readonly unknown[]; make: () => Extras };
const sameFrom = (a: ExtrasOf | null, b: ExtrasOf | null): boolean => a === b || (a !== null && b !== null && a.from.length === b.from.length && a.from.every((x, i) => x === b.from[i]));
const memo = new WeakMap<InsightRun, { perf: PerformanceResult | null; plan: PlanRead | null; more: ExtrasOf | null; out: Ran }>();
/** What a worded run was made from, for the slide's own words. */
const madeFrom = new WeakMap<InsightRun, { r: Ran; perf: PerformanceResult | null; plan: PlanRead | null; extras: Extras }>();
const saidBy = new WeakMap<InsightRun, SaidOf>();
/** The figures of the texts of a worded run; empty for any other. */
export const saidOf = (r: CioRun | null): SaidOf => (r && !('why' in r) ? saidBy.get(r.run) : undefined) ?? new Map();
const samePlan = (a: PlanRead | null, b: PlanRead | null): boolean => (a?.analyst ?? null) === (b?.analyst ?? null) && (a?.scenario ?? null) === (b?.scenario ?? null);
/** The run with page 1 in these words; the same object for the same run, returns and plan. */
export function wordedRun(r: CioRun, perf: PerformanceResult | null, plan: PlanRead | null = null, more: ExtrasOf | null = null): CioRun {
  if ('why' in r) return r;
  const hit = memo.get(r.run);
  if (hit && hit.perf === perf && samePlan(hit.plan, plan) && sameFrom(hit.more, more)) return hit.out;
  const said = new Map<string, ReadonlyArray<{ text: string; source: string }>>(), extras = more?.make() ?? NO_EXTRAS, made: InsightFinding[] = [];
  const out = withPage(r, wordedPage1(r, perf, plan, said, undefined, extras, made), made);
  saidBy.set(out.run, said);
  memo.set(r.run, { perf, plan, more, out });
  madeFrom.set(out.run, { r, perf, plan, extras });
  return out;
}
/** CR-0047: a worded run in the words of ONE deck: beside the plans that deck shows. The items, their keys, the ticks and the analyst's
 * edits are the screen's. A run that was not worded is left as it is. */
export function deckRun(r: CioRun, plans: readonly PlanOnDeck[]): CioRun {
  const m = 'why' in r ? undefined : madeFrom.get(r.run);
  if (!m || 'why' in r) return r;
  const said = new Map<string, ReadonlyArray<{ text: string; source: string }>>();
  const made: InsightFinding[] = [];
  const out = withPage(m.r, wordedPage1(m.r, m.perf, m.plan, said, { plans, told: new Set() }, m.extras, made), made);
  saidBy.set(out.run, said);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// What the slide holds: the order and the number of the paragraphs

/** Paragraphs on the slides by default (CR-0051: as many as the argument needs; two to three full pages hold these). */
export const MOST_BULLETS = 16;

type Kinded = { kind: string; testIds: readonly string[]; /** The text of the rules, not the analyst's edit. */ generated?: string };
/** The id of an item in kinds.ts. */
export const kindIdOf = (i: Kinded): string => (i.kind === 'overall' ? 'overall' : i.testIds[0] ?? '');
const isFinding = (i: Kinded): boolean => i.kind === 'overall' || i.kind === 'attention' || i.kind === 'right';
const asLead = (i: Kinded, said: SaidOf) => { const f = said.get(i.generated ?? ''); return { id: kindIdOf(i), positive: i.kind === 'right', breach: overOf(f), noCushion: tagOf(f) === 'no-cushion', overlap: tagOf(f) === 'overlap' }; };
/** The finding the page opens with (kinds.ts leadAt), from the limits and tags kept with the texts. */
export function leadItem<T extends Kinded>(items: readonly T[], said: SaidOf = new Map()): T | null {
  const own = items.filter(isFinding);
  return own[leadAt(own.map((i) => asLead(i, said)))] ?? null;
}
/** CR-0051: the order of the argument: the lead, then the parts of the page and the ranks of kinds.ts; in the first part the strengths
 * follow the concerns, but for a sector's (CIO-B3), which is a risk shared by the equity and the debt. */
export function inDeckOrder<T extends Kinded>(items: readonly T[], said: SaidOf = new Map()): T[] {
  const lead = leadItem(items, said);
  const at = (i: T): number => { if (i === lead) return -1; const k = kindOf(kindIdOf(i)); return isFinding(i) ? PART_ORDER.indexOf(k.part) * 1000 + k.rank + (i.kind === 'right' && k.part === 'structure' && kindIdOf(i) !== 'CIO-B3' ? 500 : 0) : 9000; };
  return items.map((x, i) => ({ x, i })).sort((a, b) => at(a.x) - at(b.x) || a.i - b.i).map(({ x }) => x);
}
/** CR-0057: the finding that opens the Observations of a deck with these plans, for the Review Snapshot: of the items the slide prints, so one
 * the analyst unticks opens neither. Where no finding leads, the first that needs attention; null: there is none. */
export function openingOf(r: CioRun, state: CioState, plans: readonly PlanOnDeck[]): Lead | null {
  const own = deckRun(r, plans), said = saidOf(own);
  const items = inDeckOrder(('why' in own ? [] : cioPage1VM(own, state)?.sections ?? []).flatMap((s) => s.items).filter((i) => i.inDeck), said);
  const i = leadItem(items, said) ?? items.find((x) => x.kind === 'attention');
  if (!i) return null;
  // CR-0061: with what it is about, where one finding of the run is of its kind
  const lead = leadOf(asLead(i, said)), of = 'why' in own ? [] : [...own.run.selection.ranked, ...own.run.selection.supporting].filter((f) => f.testId === lead.id);
  return of.length === 1 ? { ...lead, subjects: of[0]!.subjects } : lead;
}

/** The items no rule worded (a figure missing, a sentence `checked` refused, a sentence said already): the engine's own sentence stays
 * on the page for the analyst, but is not put on the slide unless he ticks it. A run that was not worded has none. */
function unworded(r: Ran, st: CioState): string[] {
  const said = saidBy.get(r.run);
  if (!said) return [];
  return (cioPage1VM(r, { ...st, ticks: {} })?.sections ?? []).flatMap((s) => s.items)
    .filter((i) => i.inDeck && i.edit === null && (i.kind === 'overall' || i.kind === 'attention' || i.kind === 'right') && !said.has(i.generated)).map((i) => i.key);
}

/** The analyst's state with the default ticks of the items no rule worded taken off, and those beyond MOST_BULLETS: a second finding of one kind first, then by the rank of kinds.ts, the last
 * first. The lead, the principle and the plan's paragraph are never taken off. A tick the analyst set himself always stands. */
export function capped(r: CioRun | null, st: CioState): CioState {
  if (!r || 'why' in r) return st;
  // one object for one state and run: the store compares what a file was made from by identity
  const hit = cappedMemo.get(st);
  if (hit && hit.run === r.run) return hit.out;
  const out = cappedOf(r, st);
  cappedMemo.set(st, { run: r.run, out });
  return out;
}
/** The conclusion of the argument. */
const STAYS: ReadonlySet<string> = new Set(['OBS-PRINCIPLE', 'OBS-PLAN']);
const cappedMemo = new WeakMap<CioState, { run: InsightRun; out: CioState }>();
function cappedOf(r: Ran, st: CioState): CioState {
  const raw = new Set(unworded(r, st));
  const on = (cioPage1VM(r, { ...st, ticks: {} })?.sections ?? []).flatMap((s) => s.items).filter((i) => i.inDeck && !raw.has(i.key));
  let over = on.length - MOST_BULLETS;
  if (over <= 0 && raw.size === 0) return st;
  const said = saidBy.get(r.run), lead = leadItem(on, said), open = on.filter((i) => i.kind !== 'overall' && i !== lead && !STAYS.has(kindIdOf(i)));
  const kinds = new Set<string>();
  const cost = open.map((i) => {
    // B1 and C2 both speak of one company held by several routes
    const k = i.testIds[0] === 'CIO-B1' ? 'CIO-C2' : i.testIds[0] ?? i.key;
    const again = kinds.has(k);
    kinds.add(k);
    return { key: i.key, rank: (again ? 0 : 1) * 1000 - importanceOf(kindIdOf(i)) };
  }).sort((a, b) => a.rank - b.rank);
  const off: Record<string, boolean> = Object.fromEntries([...raw].map((k) => [k, false]));
  for (const c of cost) { if (over <= 0) break; off[c.key] = false; over--; }
  return { ...st, ticks: { ...off, ...st.ticks } };
}
