// The clause bank's types, its registry and the choice of a phrasing (W-200; FRAMEWORK c, "How a deterministic, offline
// layer avoids sounding like a template"). A test's clauses are a ClauseSet: a view that picks the finding's figures
// (never computes one) and phrasings per role. A phrasing fits by the evidence (its `fits`); among the phrasings that fit,
// the first tried is the stable hash of test id and subject, moved on while that phrasing is already used on the page (or,
// for a claim, while its first word already opens another observation there). Same findings, same text.
//
// Registration refuses a set that could print a sentence with no client figure or name (a sentence template whose fixed
// slots hold none), or whose own words break a static lint (advice, filler, a label not the owner's, a dash, "pp").

import type { CioTestId, InsightFinding, Guard } from '../finding.ts';
import { lintStatic } from './lint.ts';
import { CLIENT_KINDS, fixedSlots, parseTemplate, renderSentence, staticWords, type Rendered, type RenderContext } from './template.ts';

export type Role = 'claim' | 'evidence' | 'notes' | 'implication' | 'discussion';

/** One way of saying a role's part: one or more sentence templates (template.ts). */
export type Phrasing<V> = {
  id: string; fits?: (v: V) => boolean; sentences: readonly string[];
  /** A note that voices a guard: printed only when the finding carries the guard and the text does not voice it yet. */
  guard?: Guard['code'];
};

/** The common fields every view carries (compose.ts adds them): the class, coverage and the affected value. */
export type Common = {
  cls: InsightFinding['evidenceClass']; coverage: number; affectedShare: number; affectedCr: number;
  /** In a merged paragraph: true when this child is about the same funds as the parent. */
  inAll?: boolean;
};

/** W-201: the clause sets of the merged findings (select.ts mergeByKey): one company, one sleeve, the cost. */
export type MergeSetId = 'MERGE-company' | 'MERGE-sleeve' | 'MERGE-cost';

export type ClauseSet<V extends object = Record<string, unknown>> = {
  testId: CioTestId | MergeSetId;
  /** The evidence shape the phrasings are written for (FRAMEWORK c item 1). */
  shape: 'count' | 'cluster' | 'category' | 'share' | 'gap' | 'pair' | 'split' | 'cost' | 'pattern';
  view: (f: InsightFinding) => V;
  /** The client names the view carries (funds, categories, benchmarks): a number inside one is no figure. */
  names: (v: V) => string[];
  /** The figure a headline shows: a slot of the view (template.ts kinds). */
  headline: { kind: 'money' | 'inr' | 'share' | 'bps' | 'ratio' | 'count'; path: string; label: string; /** W-247 (KI-539): the view's { limit, above } a bps figure is printed beside (format.ts bpsBeside). */ beside?: string };
  claim: ReadonlyArray<Phrasing<V & Common>>;
  evidence?: ReadonlyArray<Phrasing<V & Common>>;
  /** Guards and caveats: every phrasing that renders is printed (so each guard of the finding is audible). */
  notes?: ReadonlyArray<Phrasing<V & Common>>;
  implication?: ReadonlyArray<Phrasing<V & Common>>;
  discussion?: ReadonlyArray<Phrasing<V & Common>>;
  /** Printed when the class is moderate (or data limited) and no sentence carries an inference marker yet. */
  moderate?: ReadonlyArray<Phrasing<V & Common>>;
  dataLimited?: ReadonlyArray<Phrasing<V & Common>>;
  /** As a child of a merged finding: a list item (a fragment without its full stop), or sentences of its own. */
  child?: { item?: ReadonlyArray<Phrasing<V & Common>>; sentences?: ReadonlyArray<Phrasing<V & Common>> };
  /** As the parent of a merged finding: the lead-in of the children's list, the one implication, the discussion. The view
   * then carries `children`, each child's view keyed by its short id ('a2', 'h1'). */
  parent?: {
    lead: ReadonlyArray<Phrasing<V & Common & Kids>>;
    implication: ReadonlyArray<Phrasing<V & Common & Kids>>;
    discussion?: ReadonlyArray<Phrasing<V & Common & Kids>>;
  };
  /** Item templates of the set's list slots ({list:path:item}). */
  items?: Readonly<Record<string, string>>;
};

export type Kids = { children: Record<string, Record<string, unknown> | undefined> };

/** A regular expression per guard: the words that make it audible in the text (tested over every book). */
export const GUARD_AUDIBLE: Readonly<Record<Guard['code'], RegExp>> = Object.freeze({
  'index-active-pair': /\bsame market\b/i, 'hybrid-equity-pair': /\bwhole-fund weights\b/i, 'index-inflates': /\bindex funds (?:account|do not explain)\b/i,
  'hybrid-excluded': /\bhybrid funds?\b/i, 'satellite-not-clutter': /\bsatellite\b/i, 'unscored-not-weak': /\bInsufficient history\b/i,
  'category-as-written': /\bstated categor(?:y|ies)\b|\bstate their categor|\bcategory (?:as|the schemes?) state/i, 'plan-from-name': /\bscheme names?\b/i, 'joint-holders': /\bholders\b/i,
  'benchmark-choice': /\bbenchmark\b/i, 'rank-date': /\bcategory comparison\b/i, 'no-fee-on-file': /\bno fee on file\b/i,
  // W-201: the part-2 guards
  'not-looked-through': /\blooked through\b|\bno holdings statement\b/i, 'liquid-at-top': /\ba liquid fund, held as cash\b/i, // W-247 round 3 (V-219 F1): the note's own words, never a liquid fund's name
  'manager-not-lead': /\bevery current manager\b/i, 'sovereign-excluded': /\bgovernment (?:paper|securities)\b/i,
  'sector-label-match': /\bdebt\b/i, 'return-data-to-confirm': /\bto be confirmed\b/i, 'hybrid-no-split': /\bno split\b/i,
  'contribution-not-attribution': /\bgain\b/i, 'name-rule': /\bindex of another kind\b/i, 'hedged-net': /\bnet of (?:the )?hedges?\b/i,
});

// ------------------------------------------------------------------------------------------------------------------
// The registry: a new test's clauses are added with registerClauses (bank/index.ts), never by editing compose.ts.

const REGISTRY = new Map<CioTestId | MergeSetId, ClauseSet<object>>();

export type ClauseProblem = { testId: string; phrasing: string; sentence: string; problem: string };

/** The problems of a clause set; [] when it may be registered. */
export function clauseProblems(set: ClauseSet<object>): ClauseProblem[] {
  const out: ClauseProblem[] = [];
  const ids = new Map<string, Phrasing<never>>();
  const roles: Array<[string, ReadonlyArray<Phrasing<never>> | undefined, boolean]> = [
    ['claim', set.claim, true], ['evidence', set.evidence, true], ['notes', set.notes, true], ['implication', set.implication, true],
    ['discussion', set.discussion, true], ['moderate', set.moderate, true], ['dataLimited', set.dataLimited, true],
    ['child.item', set.child?.item, true], ['child.sentences', set.child?.sentences, true],
    ['parent.lead', set.parent?.lead, false], ['parent.implication', set.parent?.implication, true], ['parent.discussion', set.parent?.discussion, true],
  ];
  if (set.claim.length === 0) out.push({ testId: set.testId, phrasing: '', sentence: '', problem: 'no claim phrasing' });
  for (const [role, ps, needsFigure] of roles) {
    for (const p of ps ?? []) {
      if (ids.has(p.id) && ids.get(p.id) !== p) out.push({ testId: set.testId, phrasing: p.id, sentence: '', problem: `phrasing id used twice (${role})` });
      ids.set(p.id, p);
      for (const s of p.sentences) {
        try { parseTemplate(s); } catch (e) { out.push({ testId: set.testId, phrasing: p.id, sentence: s, problem: String(e) }); continue; }
        if (needsFigure && !fixedSlots(s).some((x) => CLIENT_KINDS.has(x.kind))) {
          out.push({ testId: set.testId, phrasing: p.id, sentence: s, problem: 'can print a sentence with no client figure or name' });
        }
        for (const l of lintStatic(staticWords(s))) out.push({ testId: set.testId, phrasing: p.id, sentence: s, problem: `${l.rule}: ${l.message}` });
        for (const m of s.matchAll(/\{list:[\w.]+:(\w+)\}/g)) if (!set.items?.[m[1]!]) out.push({ testId: set.testId, phrasing: p.id, sentence: s, problem: `no item template ${m[1]}` });
      }
    }
  }
  for (const [k, t] of Object.entries(set.items ?? {})) for (const l of lintStatic(staticWords(t))) out.push({ testId: set.testId, phrasing: `item ${k}`, sentence: t, problem: `${l.rule}: ${l.message}` });
  return out;
}

/** Registers a test's clauses; throws when the set could print a sentence with no client figure or name, or breaks a lint. */
export function registerClauses<V extends object>(set: ClauseSet<V>): void {
  const problems = clauseProblems(set as unknown as ClauseSet<object>);
  if (problems.length > 0) throw new Error(`clauses of ${set.testId} refused: ${problems.map((p) => `${p.phrasing}: ${p.problem}`).join('; ')}`);
  REGISTRY.set(set.testId, set as unknown as ClauseSet<object>);
}

export const clausesOf = (testId: string): ClauseSet<object> | undefined => REGISTRY.get(testId as CioTestId);
export const registeredTests = (): Array<CioTestId | MergeSetId> => [...REGISTRY.keys()];

// ------------------------------------------------------------------------------------------------------------------
// Choosing a phrasing

/** FNV-1a, 32 bits: the stable seed of a choice. */
export function hashOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

export type Chosen = { id: string; sentences: Rendered[]; guard?: Guard['code'] };

/**
 * The phrasing of one role: those that fit and render, tried from hash(seed) on; the first that `accept` takes, else the
 * first tried (the page lint then reports the clash). Null when none fits.
 */
export function choose<V>(ps: ReadonlyArray<Phrasing<V>> | undefined, view: V, seed: string, ctx: RenderContext, accept: (c: Chosen) => boolean = () => true): Chosen | null {
  const fit: Chosen[] = [];
  for (const p of ps ?? []) {
    if (p.fits && !p.fits(view)) continue;
    const rs = p.sentences.map((s) => renderSentence(s, view, ctx));
    if (rs.some((r) => r === null)) continue;
    fit.push({ id: p.id, sentences: rs as Rendered[] });
  }
  if (fit.length === 0) return null;
  const start = hashOf(seed) % fit.length;
  const order = fit.map((_, i) => fit[(start + i) % fit.length]!);
  return order.find(accept) ?? order[0]!;
}

/** Every phrasing of a role that fits and renders, in order (notes print all of theirs). */
export function allFitting<V>(ps: ReadonlyArray<Phrasing<V>> | undefined, view: V, ctx: RenderContext): Chosen[] {
  const out: Chosen[] = [];
  for (const p of ps ?? []) {
    if (p.fits && !p.fits(view)) continue;
    const rs = p.sentences.map((s) => renderSentence(s, view, ctx));
    if (rs.every((r) => r !== null)) out.push({ id: p.id, sentences: rs as Rendered[], guard: p.guard });
  }
  return out;
}
