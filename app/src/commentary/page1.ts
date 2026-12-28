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
import { checked, Said } from './say.ts';
import type { E2Figures } from '../insights/tests/cio-e2.ts';
import type { PlanOnDeck } from './plan.ts';
import { concentrated, itemText, LEFT_OFF, overallText, tidy, type Scene, type Tenor } from './observations.ts';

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

/** Page 1 with its items' texts written by the rules; `perf`: the returns the deck's Performance sheet prints; `plan`: what the deck
 * proposes; `keep` is given the figures of each text; `deck`: the plans the deck shows (CR-0047), for the slide's own words. */
export function wordedPage1(r: Ran, perf: PerformanceResult | null, plan: PlanRead | null = null, keep?: Map<string, ReadonlyArray<{ text: string; source: string }>>, deck?: Scene['deck']): PageText | null {
  const page = r.run.text.page1;
  if (!page) return null;
  const { facts } = r;
  const unit = slideUnit(facts.totalValueCr.kind === 'value' ? [facts.totalValueCr.v] : []);
  const byId = findingsOf(r.run);
  const onItems = page.sections.flatMap((x) => (x.heading === 'To confirm' ? [] : x.items.flatMap((it) => it.findingIds.map((id) => byId.get(id)).filter((f): f is InsightFinding => f !== undefined))));
  const equityFull = onItems.some((f) => f.testId === 'CIO-E2' && ((f.figures as unknown as Partial<E2Figures>).out ?? []).some((o) => o.side === 'above' && /equity/i.test(o.label)));
  const foldedOnto = (r.run.page1?.folded ?? []).map((x) => byId.get(x.findingId)).filter((f): f is InsightFinding => f !== undefined);
  const fixed = { facts, regularGap: regularGaps(perf, facts), reduced: reducedBy(plan), onPage: new Set<string>(onItems.map((f) => f.testId)), equityFull, oneName: concentrated([...onItems, ...foldedOnto]) };
  const scene = (own = deck): Scene => ({ ...fixed, said: new Said(unit), ...(own ? { deck: own } : {}) });
  const foldedInto = new Map<string, InsightFinding[]>();
  for (const x of r.run.page1?.folded ?? []) { const f = byId.get(x.findingId); if (f) foldedInto.set(x.into, [...(foldedInto.get(x.into) ?? []), f]); }
  const said = new Set<string>();
  const once = (t: string | null): string | null => (t === null || said.has(t) ? null : (said.add(t), t));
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
      const ok = t === null ? null : once(checked(t, s.said));
      if (ok !== null) keep?.set(ok, s.said.facts);
      // a sentence the slide's words cannot say is left off it, never printed in the engine's, which read no plan
      if (ok === null && deck && t !== null) return [];
      if (ok === null) return [{ ...it, text: tidy(it.text, unit) }];
      const names = s.said.facts.filter((f) => f.source === 'name').map((f) => f.text);
      return [{ ...it, text: ok, evidence: it.evidence.map((x) => tidy(x, unit)), names: [...new Set([...it.names, ...names])] }];
    }),
  })).filter((sec) => sec.items.length > 0);
  return { ...page, sections };
}

const memo = new WeakMap<InsightRun, { perf: PerformanceResult | null; plan: PlanRead | null; out: Ran }>();
/** What a worded run was made from, for the slide's own words. */
const madeFrom = new WeakMap<InsightRun, { r: Ran; perf: PerformanceResult | null; plan: PlanRead | null }>();
const saidBy = new WeakMap<InsightRun, SaidOf>();
/** The figures of the texts of a worded run; empty for any other. */
export const saidOf = (r: CioRun | null): SaidOf => (r && !('why' in r) ? saidBy.get(r.run) : undefined) ?? new Map();
const samePlan = (a: PlanRead | null, b: PlanRead | null): boolean => (a?.analyst ?? null) === (b?.analyst ?? null) && (a?.scenario ?? null) === (b?.scenario ?? null);
/** The run with page 1 in these words; the same object for the same run, returns and plan. */
export function wordedRun(r: CioRun, perf: PerformanceResult | null, plan: PlanRead | null = null): CioRun {
  if ('why' in r) return r;
  const hit = memo.get(r.run);
  if (hit && hit.perf === perf && samePlan(hit.plan, plan)) return hit.out;
  const said = new Map<string, ReadonlyArray<{ text: string; source: string }>>();
  const out: Ran = { ...r, run: { ...r.run, text: { ...r.run.text, page1: wordedPage1(r, perf, plan, said) } } };
  saidBy.set(out.run, said);
  memo.set(r.run, { perf, plan, out });
  madeFrom.set(out.run, { r, perf, plan });
  return out;
}
/** CR-0047: a worded run in the words of ONE deck: beside the plans that deck shows, and with the basis of each reading named. The
 * items, their keys, the ticks and the analyst's edits are the screen's. A run that was not worded is left as it is. */
export function deckRun(r: CioRun, plans: readonly PlanOnDeck[]): CioRun {
  const m = 'why' in r ? undefined : madeFrom.get(r.run);
  if (!m || 'why' in r) return r;
  const said = new Map<string, ReadonlyArray<{ text: string; source: string }>>();
  const out: Ran = { ...r, run: { ...r.run, text: { ...r.run.text, page1: wordedPage1(m.r, m.perf, m.plan, said, { plans, told: new Set() }) } } };
  saidBy.set(out.run, said);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// What the slide holds: the order and the number of the bullets

/** Bullets on the slide by default (the owner's brief: six to eight). */
export const MOST_BULLETS = 8;

/** The owner's order: asset allocation, concentration, true diversification, performance, liquidity and debt, implementation. */
const ORDER: Readonly<Record<string, number>> = {
  'CIO-E2': 1, 'CIO-E1': 1, 'CIO-B4': 2, 'CIO-B5': 2, 'CIO-B1': 2, 'CIO-B3': 2, 'CIO-A1': 3, 'CIO-A2': 3, 'CIO-A3': 3, 'CIO-C2': 3, 'CIO-A4': 3,
  'CIO-D1': 4, 'CIO-D1P': 4, 'CIO-D2': 4, 'CIO-D4': 4, 'CIO-C3': 4, 'CIO-X1': 4, 'CIO-F1': 5, 'CIO-H1': 6, 'CIO-H2': 6, 'CIO-H2C': 6, 'CIO-A5': 6, 'CIO-A7': 6,
};
type Kinded = { kind: string; testIds: readonly string[] };
export const topicOf = (i: Kinded): number => (i.kind === 'overall' ? 0 : i.kind === 'nothing' || i.kind === 'confirm' ? 8 : ORDER[i.testIds[0] ?? ''] ?? 7);
export const inDeckOrder = <T extends Kinded>(items: readonly T[]): T[] => items.map((x, i) => ({ x, i })).sort((a, b) => topicOf(a.x) - topicOf(b.x) || a.i - b.i).map(({ x }) => x);

/** The items no rule worded (a figure missing, a sentence `checked` refused, a sentence said already): the engine's own sentence stays
 * on the page for the analyst, but is not put on the slide unless he ticks it. A run that was not worded has none. */
function unworded(r: Ran, st: CioState): string[] {
  const said = saidBy.get(r.run);
  if (!said) return [];
  return (cioPage1VM(r, { ...st, ticks: {} })?.sections ?? []).flatMap((s) => s.items)
    .filter((i) => i.inDeck && i.edit === null && (i.kind === 'overall' || i.kind === 'attention' || i.kind === 'right') && !said.has(i.generated)).map((i) => i.key);
}

/** The analyst's state with the default ticks of the items no rule worded taken off, and those beyond MOST_BULLETS: a second finding of one kind first, then the strengths
 * ranked last, then the findings ranked last. A tick the analyst set himself always stands. */
export function capped(r: CioRun | null, st: CioState): CioState {
  if (!r || 'why' in r) return st;
  // one object for one state and run: the store compares what a file was made from by identity
  const hit = cappedMemo.get(st);
  if (hit && hit.run === r.run) return hit.out;
  const out = cappedOf(r, st);
  cappedMemo.set(st, { run: r.run, out });
  return out;
}
const cappedMemo = new WeakMap<CioState, { run: InsightRun; out: CioState }>();
function cappedOf(r: Ran, st: CioState): CioState {
  const raw = new Set(unworded(r, st));
  const on = (cioPage1VM(r, { ...st, ticks: {} })?.sections ?? []).flatMap((s) => s.items).filter((i) => i.inDeck && !raw.has(i.key));
  let over = on.length - MOST_BULLETS;
  if (over <= 0 && raw.size === 0) return st;
  const open = on.filter((i) => i.kind !== 'overall');
  const kinds = new Set<string>();
  const cost = open.map((i, n) => {
    // B1 and C2 both speak of one company held by several routes
    const k = i.testIds[0] === 'CIO-B1' ? 'CIO-C2' : i.testIds[0] ?? i.key;
    const again = kinds.has(k);
    kinds.add(k);
    return { key: i.key, rank: (again ? 0 : i.kind === 'right' ? 1 : 2) * 1000 - n };
  }).sort((a, b) => a.rank - b.rank);
  const off: Record<string, boolean> = Object.fromEntries([...raw].map((k) => [k, false]));
  for (const c of cost) { if (over <= 0) break; off[c.key] = false; over--; }
  return { ...st, ticks: { ...off, ...st.ticks } };
}
