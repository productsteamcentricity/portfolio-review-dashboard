// Findings to observations (W-200; FRAMEWORK c "Structure" and items 2 to 5; the owner's 9.2). An observation is one
// paragraph: conclusion, the figures that establish it, the guards and caveats, the inference marker its class needs, why
// it matters, and (where the set has one) the matter it leads to. A merged finding writes one paragraph: the parent's
// claim, the children's evidence as one list, one implication. The clauses come from the registry (clauses.ts,
// bank/index.ts): a test without clauses is listed as unwritten, never given a generic sentence.

import type { CioTestId, EvidenceClass, InsightFinding } from '../finding.ts';
import type { Selection } from '../select.ts';
import { page1Input } from '../select.ts';
import type { Page2Data } from '../pages.ts';
import './bank/index.ts';
import { allFitting, choose, clausesOf, GUARD_AUDIBLE, type Chosen, type ClauseSet, type Common, type MergeSetId, type Phrasing } from './clauses.ts';
import { bps, bpsBeside, countDigits, inrToCr, money, ratio, share } from './format.ts';
import { countNumbers, firstWord, INFERENCE_MARKERS, MAX_NUMBERS } from './lint.ts';
import { renderSentence, type Rendered, type RenderContext } from './template.ts';

export type ObservationSentence = { text: string; tests: CioTestId[]; role: string; phrasing: string };

export type Observation = {
  /** The finding's id and, for a merged finding, each child's: the link to the tests that produced the text. */
  findingIds: string[];
  testId: CioTestId;
  /** The key an analyst's edit is kept under: the finding's id without its fingerprint, and its subject. */
  key: string;
  /** The evidence fingerprint the text was composed on. */
  fingerprint: string;
  evidenceClass: EvidenceClass;
  paragraphs: string[];
  headline: { text: string; label: string; value: number };
  sentences: ObservationSentence[];
  /** The client names the text may carry (a number inside one is no figure). */
  names: string[];
  /** The findings whose clauses the text voices (a merged finding's other children stay in findingIds and on page 2). */
  voiced: string[];
};

/** What one page has used: phrasings (moved on from when repeated) and opening words (never two alike). */
export type PageState = { used: Set<string>; openers: Set<string> };
export const newPage = (): PageState => ({ used: new Set(), openers: new Set() });

const GENERIC_MODERATE: ReadonlyArray<Phrasing<Common>> = [
  { id: 'g.moderate', sentences: ['The figures are as reported and cover {share:coverage} of the value concerned.'] },
];
const GENERIC_LIMITED: ReadonlyArray<Phrasing<Common>> = [
  { id: 'g.limited', sentences: ['Only {share:coverage} of the value concerned carries the input, so the finding is to be confirmed.'] },
];

const commonOf = (f: InsightFinding): Common => ({ cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr });
/** The figures a sentence prints: shares, rupee amounts and basis points (counts and names are no figures here). */
export const figureTokens = (t: string): string[] => [...t.matchAll(/Rs [\d,]+(?:\.\d+)? (?:Cr|lakh)|\d[\d,]*(?:\.\d+)?%|\d[\d,]* basis points?/g)].map((m) => m[0]);
const shortId = (t: string): string => t.replace(/^CIO-/, '').toLowerCase();
const marked = (texts: readonly string[]): boolean => INFERENCE_MARKERS.some((re) => re.test(texts.join(' ')));

/** The merged set of a finding merged by select.ts mergeByKey (its id carries '+company:', '+sleeve:' or '+cost:'). */
export function mergeSetOf(f: InsightFinding): MergeSetId | null {
  const m = /\+(company|sleeve|cost):/.exec(f.id);
  return m && f.children && f.children.length > 0 ? (`MERGE-${m[1]}` as MergeSetId) : null;
}

export function editKeyOf(f: InsightFinding): string {
  return `${f.id.slice(0, f.id.lastIndexOf(':'))}:${f.subjectKey}`;
}

function headlineOf(set: ClauseSet<object>, view: object): Observation['headline'] {
  const v = set.headline.path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], view);
  const n = typeof v === 'number' ? v : NaN;
  const text = !Number.isFinite(n) ? '' : set.headline.kind === 'money' ? money(n) : set.headline.kind === 'inr' ? money(inrToCr(n))
    : set.headline.kind === 'share' ? share(n) : set.headline.kind === 'bps' ? (set.headline.beside ? bpsBeside(n, set.headline.beside.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], view)) : bps(n)) : set.headline.kind === 'ratio' ? ratio(n) : countDigits(n);
  return { text, label: set.headline.label, value: n };
}

/** The writer of one observation: collects sentences with their role and tests, and records phrasings on the page. */
class Writer {
  readonly sentences: ObservationSentence[] = [];
  private readonly page: PageState;
  constructor(page: PageState) { this.page = page; }
  add(c: Chosen | null, role: string, tests: CioTestId[]): void {
    if (!c) return;
    this.page.used.add(c.id);
    for (const r of c.sentences) this.sentences.push({ text: r.text, tests, role, phrasing: c.id });
  }
  texts(test?: CioTestId): string[] { return this.sentences.filter((s) => !test || s.tests.includes(test)).map((s) => s.text); }
  /** Notes: a caveat prints when it renders; a guard's note only when the finding carries the guard and the text does not
   * voice it yet (a merged paragraph voices a shared guard once). */
  notes(cs: Chosen[], f: InsightFinding): void {
    for (const c of cs) {
      if (c.guard && (!f.guards.some((g) => g.code === c.guard) || GUARD_AUDIBLE[c.guard].test(this.texts().join(' ')))) continue;
      this.add(c, 'notes', [f.testId]);
    }
  }
  fresh = (c: Chosen): boolean => !this.page.used.has(c.id);
  /** W-201 round 2 (the Moderator's 2): a sentence that repeats a figure (a share, an amount, basis points) already printed
   * in this observation restates it; an implication or a matter to weigh must add a figure or a consequence instead. */
  novel = (c: Chosen): boolean => { const seen = new Set(this.sentences.flatMap((x) => figureTokens(x.text))); return c.sentences.every((r) => figureTokens(r.text).every((t) => !seen.has(t))); };
  /** The phrasing for a role that must add something: fresh and novel, else novel, else none (the role is left out). */
  pickNovel = <V,>(ps: ReadonlyArray<Phrasing<V>> | undefined, view: V, seed: string, ctx: RenderContext): Chosen | null => {
    const c = choose(ps, view, seed, ctx, (x) => this.fresh(x) && this.novel(x));
    return c && this.novel(c) ? c : null;
  };
  opener = (c: Chosen): boolean => this.fresh(c) && (this.sentences.length > 0 || !this.page.openers.has(firstWord(c.sentences[0]!.text)));
}

/** The class marker of one finding when its sentences do not carry one yet. */
function markClass(w: Writer, set: ClauseSet<object>, view: object & Common, f: InsightFinding, ctx: RenderContext): void {
  if (f.evidenceClass === 'high') return;
  const own = w.texts(f.testId);
  const limited = f.evidenceClass === 'data-limited';
  if (limited ? /\bto be confirmed\b/i.test(own.join(' ')) : marked(own)) return;
  const seed = `${f.testId}|${f.subjectKey}|class`;
  const own2 = limited ? null : choose(set.moderate, view, seed, ctx);
  // W-205 (sentences): the generic marker of moderate evidence is a clause of the last sentence, and names the coverage only
  // when it is under 100% as printed ("cover 100.0% of the value concerned" says nothing)
  if (!limited && !own2 && w.sentences.length > 0) {
    const last = w.sentences[w.sentences.length - 1]!;
    const cov = share(f.coverage);
    const clause = cov === share(1) ? ', as reported' : `, as reported for ${cov} of the value concerned`;
    last.text = last.text.replace(/\.$/, `${clause}.`);
    return;
  }
  const c = limited
    ? choose(set.dataLimited, view, seed, ctx) ?? choose(GENERIC_LIMITED, commonOf(f), seed, ctx)
    : own2 ?? choose(GENERIC_MODERATE, commonOf(f), seed, ctx);
  w.add(c, 'class', [f.testId]);
}

function single(f: InsightFinding, set: ClauseSet<object>, page: PageState): Observation {
  const view = { ...set.view(f), ...commonOf(f) };
  const names = set.names(view);
  const ctx: RenderContext = { items: set.items ?? {}, names };
  const seed = `${f.testId}|${f.subjectKey}`;
  const w = new Writer(page);
  w.add(choose(set.claim, view, `${seed}|claim`, ctx, w.opener), 'claim', [f.testId]);
  w.add(choose(set.evidence, view, `${seed}|evidence`, ctx, w.fresh), 'evidence', [f.testId]);
  w.notes(allFitting(set.notes, view, ctx), f);
  markClass(w, set, view, f, ctx);
  w.add(w.pickNovel(set.implication, view, `${seed}|implication`, ctx), 'implication', [f.testId]);
  w.add(w.pickNovel(set.discussion, view, `${seed}|discussion`, ctx), 'discussion', [f.testId]);
  return finish(f, set, view, w, names, [f.id], [f.id], page);
}

/** Paths of a child's template, moved under `children.<key>` of the merged view. */
const underChild = (tpl: string, key: string): string =>
  tpl.replace(/\{(\w+):([\w.]+)/g, (_m, k: string, p: string) => `{${k}:children.${key}.${p}`).replace(/\[\?([\w.]+)/g, (_m, p: string) => `[?children.${key}.${p}`);

function merged(f: InsightFinding, set: ClauseSet<object>, page: PageState): Observation {
  const kids = f.children!;
  const head = kids.find((c) => c.testId === f.testId) ?? f;
  const pv = { ...set.view(head), ...commonOf(head) };
  const children: Record<string, Record<string, unknown>> = {};
  const parts: Array<{ f: InsightFinding; set: ClauseSet<object>; key: string; view: Record<string, unknown> & Common }> = [];
  const subjectsOf = (x: InsightFinding): string => [...x.subjects].sort().join('|');
  // per test, its most material child first (then the most money): it takes the plain key ('a2') and speaks for the test
  const firstAt = (t: string): number => kids.findIndex((k) => k.testId === t);
  const ordered = kids.filter((c) => c !== head).map((c, i) => ({ c, i }))
    .sort((x, y) => firstAt(x.c.testId) - firstAt(y.c.testId) || y.c.materiality - x.c.materiality || y.c.affectedValueCr - x.c.affectedValueCr || x.i - y.i)
    .map((x) => x.c);
  for (const c of ordered) {
    const cs = clausesOf(c.testId);
    if (!cs) continue;
    let key = shortId(c.testId);
    for (let i = 2; children[key]; i++) key = `${shortId(c.testId)}_${i}`;
    const view: Record<string, unknown> & Common = { ...cs.view(c), ...commonOf(c), inAll: subjectsOf(c) === subjectsOf(head), partOnly: subjectsOf(c) !== subjectsOf(head) };
    children[key] = view;
    parts.push({ f: c, set: cs, key, view });
  }
  const mv = { ...pv, children };
  const names = [...new Set([...set.names(pv), ...parts.flatMap((p) => p.set.names(p.view))])];
  const items = Object.assign({}, set.items, ...parts.map((p) => p.set.items ?? {})) as Record<string, string>;
  const ctx: RenderContext = { items, names };
  const seed = `${f.testId}|${f.subjectKey}`;
  const w = new Writer(page);
  const allTests = [head.testId, ...parts.map((p) => p.f.testId)];
  w.add(choose(set.claim, pv, `${seed}|claim`, ctx, w.opener), 'claim', [head.testId]);

  // the children's evidence as one list: an item phrasing per child, joined under the parent's lead-in
  // one item per test (the first of its children in that order); the others stay in the finding and on page 2
  const lead1 = parts.filter((p, i) => parts.findIndex((q) => q.f.testId === p.f.testId) === i);
  const listed = lead1.map((p) => ({ p, c: choose(p.set.child?.item, p.view, `${p.f.testId}|${p.f.subjectKey}|item`, { items, names }, w.fresh) }))
    .filter((x): x is { p: (typeof parts)[number]; c: Chosen } => x.c !== null);
  if (listed.length > 0) {
    const ids = listed.map((x) => x.c.id);
    const tpls = listed.map((x) => underChild(phrasingOf(x.p.set.child!.item!, x.c.id).sentences[0]!, x.p.key));
    const lead = choose(set.parent!.lead, mv, `${seed}|lead`, ctx, w.fresh);
    const joined = tpls.join('; ');
    const one = renderSentence(`${lead ? `${lead.sentences[0]!.text} ` : ''}${joined}.`, mv, ctx);
    const tests = listed.map((x) => x.p.f.testId);
    const fits = one !== null && one.trace.length > 0 && !tooMany(one, names);
    const rendered: Rendered[] = fits ? [one!] : tpls.map((t) => renderSentence(`${t}.`, mv, ctx)).filter((r): r is Rendered => r !== null);
    if (lead && fits) page.used.add(lead.id);
    w.add({ id: ids.join('+'), sentences: rendered }, 'evidence', tests);
    for (const id of ids) page.used.add(id);
  }
  w.notes(allFitting(set.notes, mv, ctx), head);
  for (const p of lead1) w.notes(allFitting(p.set.notes, p.view, { items, names }), p.f);
  for (const p of lead1) {
    w.add(choose(p.set.child?.sentences, p.view, `${p.f.testId}|${p.f.subjectKey}|sentence`, { items, names }, w.fresh), 'evidence', [p.f.testId]);
  }
  markClass(w, set, pv, head, ctx);
  for (const p of lead1) markClass(w, p.set, p.view, p.f, { items, names });
  w.add(w.pickNovel(set.parent!.implication, mv, `${seed}|implication`, ctx), 'implication', allTests);
  // the matter to weigh is left out of a paragraph already six sentences long (the owner: do not force all four parts)
  if (w.sentences.length < 6) w.add(w.pickNovel(set.parent!.discussion, mv, `${seed}|discussion`, ctx), 'discussion', allTests);
  const voiced = [head.id, ...lead1.filter((p) => w.sentences.some((s) => s.tests.includes(p.f.testId))).map((p) => p.f.id)];
  return finish(f, set, pv, w, names, [f.id, ...kids.map((c) => c.id)], voiced, page);
}

const phrasingOf = <V>(ps: ReadonlyArray<Phrasing<V>>, id: string): Phrasing<V> => ps.find((p) => p.id === id)!;
const tooMany = (r: Rendered, names: readonly string[]): boolean => countNumbers(r.text, names) > MAX_NUMBERS;

function finish(f: InsightFinding, set: ClauseSet<object>, view: object, w: Writer, names: string[], findingIds: string[], voiced: string[], page: PageState): Observation {
  const text = w.sentences.map((s) => s.text).join(' ');
  page.openers.add(firstWord(text));
  return {
    findingIds, testId: f.testId, key: editKeyOf(f), fingerprint: f.fingerprint, evidenceClass: f.evidenceClass,
    paragraphs: [text], headline: headlineOf(set, view), sentences: w.sentences, names, voiced,
  };
}

/** One finding's observation on a page; null when its test has no clauses registered. */
export function composeObservation(f: InsightFinding, page: PageState = newPage()): Observation | null {
  // W-201: a company, sleeve or cost merge is written by its own set, as one paragraph from its children's figures
  const ms = mergeSetOf(f);
  const mset = ms ? clausesOf(ms) : undefined;
  if (mset) return single(f, mset, page);
  const set = clausesOf(f.testId);
  if (!set) return null;
  return f.children && f.children.length > 0 && set.parent ? merged(f, set, page) : single(f, set, page);
}

export type ComposedPage = { observations: Observation[]; unwritten: Array<{ findingId: string; testId: CioTestId }> };

/** The observations of one page, in the order given: one page state, so phrasings and openers do not repeat. */
export function composePage(findings: readonly InsightFinding[], page: PageState = newPage()): ComposedPage {
  const out: ComposedPage = { observations: [], unwritten: [] };
  for (const f of findings) {
    const o = composeObservation(f, page);
    if (o) out.observations.push(o);
    else out.unwritten.push({ findingId: f.id, testId: f.testId });
  }
  return out;
}

/** Page 1's items for the findings that exist (FRAMEWORK b item 7 through select.ts page1Input): needs attention, what is
 * working, to confirm; the families that must appear and did not fire are listed for a neutral line (page2.ts). */
export type Page1Items = {
  attention: Observation[]; positives: Observation[]; toConfirm: Observation[];
  quietFamilies: string[];
  /** The neutral line of each family that must appear and did not fire, from page 2's data (none without it). */
  neutral: string[];
  unwritten: ComposedPage['unwritten'];
};

/** The neutral lines of the quiet families; page2.ts supplies them (injected to keep the modules acyclic). */
export type NeutralWriter = (family: string, p: Page2Data) => string | null;


export function page1Items(sel: Selection, page2?: Page2Data | null, neutralOf?: NeutralWriter): Page1Items {
  const input = page1Input(sel);
  const page = newPage();
  const a = composePage(input.attention, page);
  const p = composePage(input.positives, page);
  const t = composePage(input.toConfirm, page);
  return {
    attention: a.observations, positives: p.observations, toConfirm: t.observations,
    quietFamilies: input.families.filter((x) => !x.fired).map((x) => x.family),
    neutral: page2 && neutralOf ? input.families.filter((x) => !x.fired).map((x) => neutralOf(x.family, page2)).filter((s): s is string => s !== null) : [],
    unwritten: [...a.unwritten, ...p.unwritten, ...t.unwritten],
  };
}
