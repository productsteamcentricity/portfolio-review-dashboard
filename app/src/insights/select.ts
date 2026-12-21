// Selection (W-198; FRAMEWORK b, the owner's section 18): gate, merge by subject, de-duplicate, rank. Pure and
// deterministic: the same results give the same selection in the same order.
//   1. Gate: a test not evaluated or in error gives no finding; it is listed with its reason.
//   2. Evidence: a data-limited finding goes to "to confirm" only.
//   3. Implication: a finding below its rupee and share floors (material false) is supporting information.
//   4. Merge: CIO-A2, A3 and H1 findings on the same equity funds as CIO-A1 (at least mergeOverlapShare of their value in
//      A1's funds, a default awaiting the owner) become one "same job" finding that keeps every child whole, the highest
//      materiality and the most severe severity.
//   5. De-duplicate: one finding per id (test, version, scope and evidence fingerprint).
//   6. Rank: materiality, then section order (risk, return, cost, construction, data), then test id and subject.
// Page 1's assembly (text) is a later ticket: page1Input is its hook.

import type { ObservationSeverity } from '../model/observation.ts';
import { SEVERITY_WEIGHT } from '../observations/compose.ts';
import { observationFingerprint } from '../observations/fingerprint.ts';
import type { CioTestId, InsightFinding, MissingFact, TestResult } from './finding.ts';
import { SECTION_ORDER } from './finding.ts';
import { INSIGHT_DEFAULTS } from './defaults.ts';
import { CIO_TESTS } from './tests/index.ts';
import { clean } from './shared.ts';
import { PAGE1_DEFAULTS, PART2_DEFAULTS } from './defaults.ts'; // W-199 (part 2), W-201 (D237)
import { ALL_CIO_TESTS } from './tests/index.ts'; // W-199 (part 2)

export type Selection = {
  /** Material findings of class high or moderate, merged, ranked. */
  ranked: InsightFinding[];
  /** Below the floors: their page only, never page 1. */
  supporting: InsightFinding[];
  /** Data limited: "to confirm", with the input that would settle it. */
  toConfirm: InsightFinding[];
  notEvaluated: Array<{ testId: CioTestId; reason: string; missing: MissingFact[] }>;
  silent: Array<{ testId: CioTestId; reason: string }>;
  errors: Array<{ testId: CioTestId; reason: string }>;
};

const SAME_JOB_CHILDREN: ReadonlySet<CioTestId> = new Set(['CIO-A2', 'CIO-A3', 'CIO-H1']);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sev = (s: ObservationSeverity): number => SEVERITY_WEIGHT[s];

export function rankOrder(a: InsightFinding, b: InsightFinding): number {
  return b.materiality - a.materiality
    || SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section)
    || byText(a.testId, b.testId) || byText(a.subjectKey, b.subjectKey);
}

/** Share (0 to 1) of a child's value that lies in the parent's funds, from the child's own rows. */
function shareIn(child: InsightFinding, parentFunds: ReadonlySet<string>): number {
  const rows = child.rows.funds.length > 0
    ? child.rows.funds.map((r) => ({ key: r.key, v: r.valueCr }))
    : child.rows.holdings.map((r) => ({ key: r.fundKey ?? '', v: r.valueCr }));
  const total = rows.reduce((t, r) => t + r.v, 0);
  return total > 0 ? rows.filter((r) => parentFunds.has(r.key)).reduce((t, r) => t + r.v, 0) / total : 0;
}

/** The "same job" merge (FRAMEWORK b item 4). Returns the findings with the merged children replaced by one parent. */
/** W-201 (addendum, item 9): a merged finding ranks by the materiality of its members that are no cost finding (the cost
 * keeps its own figures and its place on page 1, D237.1); a merge of cost findings only ranks by them all. */
export function mergedMateriality(all: readonly InsightFinding[]): number {
  const own = all.filter((f) => f.section !== 'cost');
  return Math.max(...(own.length > 0 ? own : all).map((f) => f.materiality));
}

export function mergeSameJob(findings: readonly InsightFinding[]): InsightFinding[] {
  // W-201 (review item 10): when A1 is silent, the most material A2 cluster is the parent
  const parent = findings.find((f) => f.testId === 'CIO-A1') ?? [...findings].filter((f) => f.testId === 'CIO-A2').sort(rankOrder)[0];
  if (!parent) return [...findings];
  const funds = new Set(parent.subjects);
  const children = findings.filter((f) => f !== parent && SAME_JOB_CHILDREN.has(f.testId) && f.testId !== parent.testId && shareIn(f, funds) >= INSIGHT_DEFAULTS.mergeOverlapShare);
  if (children.length === 0) return [...findings];
  const all = [parent, ...children];
  const severity = all.reduce((m, f) => (sev(f.severity) > sev(m) ? f.severity : m), parent.severity);
  const subjects = [...new Set(all.flatMap((f) => f.rows.funds.map((r) => r.key)).concat(parent.subjects))].sort();
  const evidence = all.flatMap((f) => f.evidence);
  const fingerprint = observationFingerprint(evidence, `same-job:${parent.subjectKey}`);
  const merged: InsightFinding = {
    ...parent,
    id: `${parent.testId}@${parent.version}+same-job:${parent.id.slice(parent.id.indexOf(':') + 1, parent.id.lastIndexOf(':'))}:${fingerprint}`,
    subjects, subjectKey: subjects.join('|'),
    affectedValueCr: Math.max(...all.map((f) => f.affectedValueCr)),
    affectedShare: clean(Math.max(...all.map((f) => f.affectedShare))),
    severity, materiality: mergedMateriality(all), material: all.some((f) => f.material),
    evidence, fingerprint, children: all.map((f) => ({ ...f })),
    guards: all.flatMap((f) => f.guards),
  };
  const out = findings.filter((f) => f !== parent && !children.includes(f));
  return [merged, ...out];
}

export function select(results: readonly TestResult[]): Selection {
  const sel: Selection = { ranked: [], supporting: [], toConfirm: [], notEvaluated: [], silent: [], errors: [] };
  const fired: InsightFinding[] = [];
  for (const r of results) {
    if (r.kind === 'fired') fired.push(...r.findings);
    else if (r.kind === 'not-evaluated') sel.notEvaluated.push({ testId: r.testId, reason: r.reason, missing: r.missing });
    else if (r.kind === 'silent') sel.silent.push({ testId: r.testId, reason: r.reason });
    else sel.errors.push({ testId: r.testId, reason: r.reason });
  }
  const seen = new Set<string>();
  const unique = fired.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  const confirmed = unique.filter((f) => f.evidenceClass !== 'data-limited');
  sel.toConfirm = unique.filter((f) => f.evidenceClass === 'data-limited').sort(rankOrder);
  const merged = mergeSameJob(confirmed.filter((f) => f.material));
  sel.ranked = merged.sort(rankOrder);
  sel.supporting = confirmed.filter((f) => !f.material).sort(rankOrder);
  return sel;
}

const FAMILY: ReadonlyMap<CioTestId, string> = new Map(CIO_TESTS.map((t) => [t.id, t.family]));

/** The hook for page 1's assembly (a later ticket): up to six "needs attention" (no more than two of one family) and up to
 * five positives, from the ranked findings; the families that must appear (FRAMEWORK b item 7) with whether one fired. */
export type Page1Input = {
  attention: InsightFinding[];
  positives: InsightFinding[];
  toConfirm: InsightFinding[];
  families: Array<{ family: string; fired: boolean }>;
};

export function page1Input(sel: Selection): Page1Input {
  const attention: InsightFinding[] = [];
  const perFamily = new Map<string, number>();
  for (const f of sel.ranked) {
    if (f.severity === 'positive' || attention.length >= 6) continue;
    const fam = FAMILY.get(f.testId) ?? f.testId;
    if ((perFamily.get(fam) ?? 0) >= 2) continue;
    perFamily.set(fam, (perFamily.get(fam) ?? 0) + 1);
    attention.push(f);
  }
  const fams = ['same-job', 'quality'];
  return {
    attention,
    positives: sel.ranked.filter((f) => f.severity === 'positive').slice(0, 5),
    toConfirm: sel.toConfirm,
    families: fams.map((family) => ({ family, fired: sel.ranked.some((f) => FAMILY.get(f.testId) === family) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): the merges by company and by sleeve (FRAMEWORK b.4), and page 1's selection exactly as FRAMEWORK b.7.
//   - Company: CIO-B1 (one company), CIO-F1 (one issuer, keyed by the same company identity) and CIO-C2 (its largest
//     overlapped company) on the same company become one finding; the parent is the one of highest materiality.
//   - Sleeve: CIO-D1 (one sleeve) and CIO-C3 (a line's sleeve) of one asset class merge (W-201: D4 stands alone).
//   - Cost: CIO-H1 left standing by the same-job merge and CIO-H2C above the ceiling merge (one cost observation).
//   - A positive never merges. A merged finding keeps every child whole, the highest materiality, the most severe severity.
//   - Page 1: one overall view (as data: the ranked facts it rests on), up to five "what is right" (at least one return
//     and one construction positive when they exist), up to six "needs attention" with at most two of one family,
//     "to confirm" (data limited), and a neutral fact line for a must-appear family where nothing fired.

const FAMILY2: ReadonlyMap<CioTestId, string> = new Map(ALL_CIO_TESTS.map((t) => [t.id, t.family]));
export const familyOf = (f: InsightFinding): string => FAMILY2.get(f.testId) ?? f.testId;

/** The merge key of a finding, or null. */
export function mergeKeyOf(f: InsightFinding): string | null {
  if (f.severity === 'positive') return null;
  const x = f.figures as Record<string, unknown>;
  if (f.testId === 'CIO-B1') return `company:${(x.company as { key: string }).key}`;
  if (f.testId === 'CIO-F1') return `company:${(x.issuer as { key: string }).key}`;
  if (f.testId === 'CIO-C2') { const l = x.largest as { key: string } | null; return l ? `company:${l.key}` : null; }
  // W-201 (review item 12): the sleeve merge joins D1 and C3 only; D4 (a winner) stands alone
  // W-205 (sentences): a share or a bond held directly is no fund of the sleeve: its C3 item stands alone
  if (f.testId === 'CIO-C3' && String((x.line as { key: string }).key).startsWith('holding:')) return null;
  if (f.testId === 'CIO-D1' || f.testId === 'CIO-C3') return `sleeve:${String(x.sleeve)}`;
  // the cost of the structure: the Regular-plan gap (when part 1 did not merge it into the same job) and the cost above
  // the profile's ceiling are one cost observation on the same funds
  if (f.testId === 'CIO-H1' || f.testId === 'CIO-H2C') return 'cost:book';
  return null;
}

/** Merges findings of one key into the one of highest materiality (FRAMEWORK b.4). */
export function mergeByKey(findings: readonly InsightFinding[]): InsightFinding[] {
  const groups = new Map<string, InsightFinding[]>();
  for (const f of findings) { const k = mergeKeyOf(f); if (k !== null) groups.set(k, [...(groups.get(k) ?? []), f]); }
  const drop = new Set<InsightFinding>();
  const add: InsightFinding[] = [];
  for (const [key, g] of [...groups.entries()].sort((a, b) => byText(a[0], b[0]))) {
    if (g.length < 2) continue;
    const all = [...g].sort(rankOrder);
    const top = all[0]!;
    const severity = all.reduce((m, f) => (sev(f.severity) > sev(m) ? f.severity : m), top.severity);
    const evidence = all.flatMap((f) => f.evidence);
    const fingerprint = observationFingerprint(evidence, `merge:${key}`);
    const subjects = [...new Set(all.flatMap((f) => f.subjects))].sort();
    add.push({
      ...top, id: `${top.testId}@${top.version}+${key}:${fingerprint}`, subjects, subjectKey: subjects.join('|'), severity, materiality: mergedMateriality(all),
      affectedValueCr: Math.max(...all.map((f) => f.affectedValueCr)), affectedShare: clean(Math.max(...all.map((f) => f.affectedShare))),
      evidence, fingerprint, children: all.map((f) => ({ ...f })), guards: all.flatMap((f) => f.guards), material: all.some((f) => f.material),
    });
    for (const f of g) drop.add(f);
  }
  return [...findings.filter((f) => !drop.has(f)), ...add].sort(rankOrder);
}

/** select() and then the part-2 merges of the ranked findings. */
export function selectAll(results: readonly TestResult[]): Selection {
  const sel = select(results);
  // W-201 round 2: a supporting finding that shares a merge key with a ranked one joins the merge (a company inside the
  // stock limit is supporting alone, but read with its debt above the issuer limit it is one observation)
  // W-205 (review item 5): only into a host that breaches a stated limit; a company inside its limits never reaches
  // "needs attention" or the overall view through a host that breaches nothing (it stays an evidence row of its page)
  const keys = new Set(sel.ranked.filter(breachesLimit).map(mergeKeyOf).filter((k): k is string => k !== null));
  const pulled = sel.supporting.filter((f) => { const k = mergeKeyOf(f); return k !== null && keys.has(k); });
  return { ...sel, ranked: mergeByKey([...sel.ranked, ...pulled]), supporting: sel.supporting.filter((f) => !pulled.includes(f)) };
}

export type NeutralLine = { family: string; tests: Array<{ testId: CioTestId; kind: TestResult['kind']; reason: string }> };
export type Page1Selection = {
  /** The ranked facts the overall view rests on (finding ids; attention first, then positives when nothing needs it). */
  overall: InsightFinding[];
  positives: InsightFinding[];
  attention: InsightFinding[];
  toConfirm: InsightFinding[];
  neutral: NeutralLine[];
  /** Round 2: items folded into another page-1 item (one sentence there), with the id of the item they fold into. */
  folded?: Array<{ f: InsightFinding; into: string }>;
};

/** FRAMEWORK b.7: the families that always appear on page 1 (a neutral fact line when nothing of theirs fired). */
export const PAGE1_FAMILIES: readonly string[] = ['concentration', 'same-job', 'quality'];

/** A company exposure (CIO-B1 alone, or a company merge): D237.3 lets at most two of them onto page 1. */
export const isCompanyItem = (f: InsightFinding): boolean => f.testId === 'CIO-B1' || /\+company:/.test(f.id);
const isCostItem = (f: InsightFinding): boolean => familyOf(f) === 'cost';

/** D237.1: the group of a page-1 item (risk and concentration, same job, return, cost, data). */
export function attentionGroupOf(f: InsightFinding): number {
  const g = PAGE1_DEFAULTS.attentionGroups.findIndex((fs) => fs.includes(familyOf(f)));
  return g < 0 ? PAGE1_DEFAULTS.attentionGroups.length : g;
}

/** D240 and D243.4: the finding (or a merged child) breaches a stated limit of the profile, as the IPS table reads it: a
 * company's shares above the single-stock limit, an issuer above the debt limit, a sector above its limit, a fund house above
 * the profile's single-AMC limit, one scheme above the single-scheme limit (W-205), an asset class outside its band (CIO-E2),
 * or the portfolio cost above the ceiling (the IPS row's own figure; without it, PAGE1_DEFAULTS.costBreachBp above). */
export function breachesLimit(f: InsightFinding): boolean {
  return [f, ...(f.children ?? [])].some((x) => {
    if (x.severity === 'positive') return false;
    const fig = x.figures as Record<string, unknown>;
    switch (x.testId) {
      case 'CIO-B1': return fig.aboveLimit === true;
      case 'CIO-F1': case 'CIO-B3': return true;
      case 'CIO-B4': return fig.kind === 'house';
      // W-205 (D243.4): every breached IPS row is a breach, the single-scheme limit and the allocation bands included
      case 'CIO-B5': return fig.rule === 'line';
      case 'CIO-E2': return fig.breach === true;
      case 'CIO-H2C': {
        const ips = fig.ips as { breach?: boolean } | null | undefined;
        return ips ? ips.breach === true : typeof fig.overBp === 'number' && fig.overBp >= PAGE1_DEFAULTS.costBreachBp;
      }
      default: return false;
    }
  });
}

/** W-205 round 2 (D246 N2): the rupees (Crore) beyond the limit a breach carries, the largest of a merge's breaching
 * children: a share beyond its limit is valued on its own base (a fund house on the mutual fund book, a stock on the equity
 * looked through, an issuer on the debt, a scheme on the portfolio); a band by the rupees to its edge; a cost by its rupees a
 * year above the ceiling. 0 for a finding that breaches nothing. The one order of the breaches on page 1, larger first. */
const beyondCr = (pct: number, limit: number, baseCr: number): number => (pct > limit ? ((pct - limit) / 100) * baseCr : 0);

/** W-236: the houses of a CIO-B4 house finding above the cap, each with its own share, its money and its own Crore beyond the
 * cap (on the mutual fund book, as excessCrOf values it), largest first; excessCrOf adds these, house by house. Empty for any
 * other finding. */
export function b4HousesBeyond(f: InsightFinding): Array<{ key: string; house: string; cr: number; pctOfMfBook: number; beyondCr: number }> {
  if ((f.testId as string) !== 'CIO-B4') return [];
  const fig = f.figures as Record<string, any>;
  if (fig.kind !== 'house') return [];
  return ((fig.over ?? [fig]) as Array<{ key?: string; house: string; cr: number; pctOfMfBook: number }>)
    .map((h) => ({ key: h.key ?? '', house: h.house, cr: h.cr, pctOfMfBook: h.pctOfMfBook, beyondCr: beyondCr(h.pctOfMfBook, fig.capPct, fig.mfBookCr) }));
}

export function excessCrOf(f: InsightFinding): number {
  const beyond = beyondCr;
  const xs = [f, ...(f.children ?? [])].filter((x) => breachesLimit({ ...x, children: [] })).map((x) => {
    const fig = x.figures as Record<string, any>;
    switch (x.testId) {
      case 'CIO-B1': return beyond(fig.pctOfEquity, fig.limitPct ?? Infinity, fig.equityCr);
      case 'CIO-B3': return beyond(fig.pctOfEquity, fig.limitPct, fig.equityExposureCr);
      case 'CIO-F1': return beyond(fig.pctOfDebt, fig.limitPct, fig.debtCr);
      // D264 (a): one item for every house above the cap: the mutual fund money above the cap, house by house, added
      case 'CIO-B4': return b4HousesBeyond(x).reduce((t, h) => t + h.beyondCr, 0);
      case 'CIO-B5': { const l = (fig.largestNonLiquid ?? fig.largest) as { valueCr: number; pct: number }; return l.pct > fig.limitPct ? l.valueCr * (1 - fig.limitPct / l.pct) : 0; }
      case 'CIO-E2': return Math.max(0, ...((fig.out ?? []) as Array<{ edgeCr: number }>).map((o) => o.edgeCr));
      case 'CIO-H2C': return typeof fig.rupeesOverPerYear === 'number' && fig.rupeesOverPerYear > 0 ? fig.rupeesOverPerYear / 1e7 : 0;
      default: return 0;
    }
  }).filter((v) => Number.isFinite(v));
  return xs.length > 0 ? Math.max(...xs) : 0;
}

/** D240: the rupees a year a priced finding carries (the largest of a merge's children), or null. */
export function rupeesOf(f: InsightFinding): number | null {
  const xs = [f, ...(f.children ?? [])].map((x) => {
    const fig = x.figures as Record<string, unknown>;
    if (x.testId === 'CIO-H2C') return typeof fig.rupeesOverPerYear === 'number' && fig.rupeesOverPerYear > 0 ? fig.rupeesOverPerYear : null;
    if (['CIO-D1', 'CIO-C3', 'CIO-H1'].includes(x.testId)) return typeof fig.rupeesPerYear === 'number' ? fig.rupeesPerYear : null;
    return null;
  }).filter((v): v is number => v !== null);
  return xs.length > 0 ? Math.max(...xs) : null;
}

/** D240: the order of "needs attention": breaches first; then D237.1's groups, a concentration item that breaches nothing
 * (a large diversified line, a company inside its limits) after the return and cost groups; within each class the priced items in
 * the order of their rupees a year, keeping the places the unpriced items hold. */
export function attentionOrder(xs: readonly InsightFinding[]): InsightFinding[] {
  const groupOf = (f: InsightFinding): number => { const g = attentionGroupOf(f); return g === 0 && !breachesLimit(f) ? 3.5 : g; };
  // W-205 round 2 (D246 N2): the breaches in the order of their rupees beyond the limit, larger first
  const sorted = [...xs].sort((a, b) => Number(breachesLimit(b)) - Number(breachesLimit(a))
    || (breachesLimit(a) ? excessCrOf(b) - excessCrOf(a) : groupOf(a) - groupOf(b)) || rankOrder(a, b));
  for (const cls of [false]) {
    const slots = sorted.map((f, i) => (breachesLimit(f) === cls && rupeesOf(f) !== null ? i : -1)).filter((i) => i >= 0);
    const priced = slots.map((i) => sorted[i]!).sort((a, b) => rupeesOf(b)! - rupeesOf(a)! || rankOrder(a, b));
    slots.forEach((i, k) => { sorted[i] = priced[k]!; });
  }
  return sorted;
}

/** The funds and lines a page-1 item speaks of (its merged children included). */
export function subjectsOf(f: InsightFinding): { lag: Set<string>; review: Set<string>; lines: Set<string> } {
  const out = { lag: new Set<string>(), review: new Set<string>(), lines: new Set<string>() };
  for (const x of [f, ...(f.children ?? [])]) {
    const fig = x.figures as Record<string, unknown>;
    if (x.testId === 'CIO-D1') for (const l of (fig.laggards as Array<{ fund: string }>)) { out.lag.add(l.fund); out.lines.add(l.fund); }
    if (x.testId === 'CIO-C3') out.lines.add((fig.line as { key: string }).key);
    if (x.testId === 'CIO-D2' && x.severity !== 'positive') for (const r of (fig.readings as Array<{ fund: string; reading: string }>)) if (r.reading === 'review') out.review.add(r.fund);
    // a company's own lines (its shares and its paper), not the funds that hold it
    if (x.testId === 'CIO-B1' || x.testId === 'CIO-F1') { const viaFunds = new Set(x.rows.funds.map((r) => r.key)); for (const c of x.rows.companies) for (const v of c.via) if (!viaFunds.has(v.fund)) out.lines.add(v.fund); }
  }
  return out;
}

/** W-201 round 2 (sentence 11, the Moderator's 2): an item that only names again a fund or line another item already
 * speaks of is folded into that item as one sentence: the largest fund read Persistent underperformer (X1), the reading
 * of funds that already trail their benchmarks (D2), and a large line (B5) that is a laggard or a route of a company on
 * the page. Returns, per index, the index of the item it folds into. */
export function foldsOf(fs: readonly InsightFinding[]): Map<number, number> {
  const subj = fs.map(subjectsOf);
  const folds = new Map<number, number>();
  const hostOf = (j: number, test: (k: number) => boolean): number => fs.findIndex((_, k) => k !== j && !folds.has(k) && test(k));
  fs.forEach((f, j) => {
    if (f.children && f.children.length > 0) return;
    const fig = f.figures as Record<string, unknown>;
    let h = -1;
    if (f.testId === 'CIO-X1' && fig.pattern === 'largest-is-review') { const k = fig.largest as string; h = hostOf(j, (i) => subj[i]!.lag.has(k) || subj[i]!.review.has(k)); }
    if (f.testId === 'CIO-D2' && f.severity !== 'positive') { const r = [...subj[j]!.review]; h = r.length > 0 ? hostOf(j, (i) => r.every((k) => subj[i]!.lag.has(k))) : -1; }
    // W-205 (D243.3): the hybrids' equity (E1) folds into the allocation breach (E2) that carries its figures
    if (f.testId === 'CIO-E1') h = hostOf(j, (i) => fs[i]!.testId === 'CIO-E2' && (fs[i]!.figures as { e1?: unknown }).e1 != null);
    if (f.testId === 'CIO-B5' && fig.rule === 'line') {
      const top = (fig.largestNonLiquid ?? fig.largest) as { key: string; pct: number };
      h = hostOf(j, (i) => subj[i]!.lines.has(top.key));
      // W-205 round 2 (D246 N3): a line that is the whole of an asset class outside its band (book 8: one gold ETF is all
      // the commodities) is one fact: the single-scheme reading goes to the allocation item's evidence
      if (h < 0) h = hostOf(j, (i) => fs[i]!.testId === 'CIO-E2' && ((fs[i]!.figures as { out?: Array<{ pct: number }> }).out ?? []).some((o) => Math.abs(o.pct - top.pct) < 0.05));
    }
    if (h >= 0) folds.set(j, h);
  });
  return folds;
}

export function page1Select(sel: Selection, results: readonly TestResult[]): Page1Selection {
  const d = PART2_DEFAULTS;
  const attention: InsightFinding[] = [];
  const perFamily = new Map<string, number>();
  let companies = 0;
  // chosen by materiality (FRAMEWORK b.7, two of one family, D237.3 two companies), then ordered by group (D237.1)
  // W-205 (review item 1): breaches are seated first and are never held back by the family or company cap; the caps apply
  // to what follows them
  const order = [...sel.ranked.filter(breachesLimit), ...sel.ranked.filter((f) => !breachesLimit(f))];
  for (const f of order) {
    if (f.severity === 'positive' || attention.length >= d.page1Attention) continue;
    const fam = familyOf(f);
    const b = breachesLimit(f);
    if (!b && (perFamily.get(fam) ?? 0) >= d.page1PerFamily) continue;
    if (!b && isCompanyItem(f) && companies >= PAGE1_DEFAULTS.page1Companies) continue;
    if (isCostItem(f) && attention.some(isCostItem)) continue;
    perFamily.set(fam, (perFamily.get(fam) ?? 0) + 1);
    if (isCompanyItem(f)) companies++;
    attention.push(f);
  }
  // round 2: an item that folds into another on the page (sentence 11) frees its place for the next ranked finding
  const folded: Array<{ f: InsightFinding; into: string }> = [];
  for (let pass = 0; pass < 3; pass++) {
    const fm = foldsOf(attention);
    if (fm.size === 0) break;
    for (const [j, h] of [...fm.entries()].sort((x, y) => y[0] - x[0])) { folded.push({ f: attention[j]!, into: attention[h]!.id }); }
    const gone = new Set([...fm.keys()].map((j) => attention[j]!));
    attention.splice(0, attention.length, ...attention.filter((f) => !gone.has(f)));
    for (const f of order) {
      if (attention.length >= d.page1Attention) break;
      if (f.severity === 'positive' || attention.includes(f) || folded.some((x) => x.f === f)) continue;
      const fam = familyOf(f);
      const b = breachesLimit(f);
      if (!b && attention.filter((x) => familyOf(x) === fam).length >= d.page1PerFamily) continue;
      if (!b && isCompanyItem(f) && attention.filter(isCompanyItem).length >= PAGE1_DEFAULTS.page1Companies) continue;
      if (isCostItem(f) && attention.some(isCostItem)) continue;
      attention.push(f);
    }
  }
  // D237.1: a cost finding that needs attention keeps a place; it takes the place of the least material item
  const cost = sel.ranked.find((f) => isCostItem(f) && f.severity !== 'positive');
  if (PAGE1_DEFAULTS.costKeepsPlace && cost && !attention.includes(cost)) {
    // W-205: the place is never a breach's
    const free = attention.length < d.page1Attention ? -1 : attention.map((f, i) => (breachesLimit(f) ? -1 : i)).filter((i) => i >= 0).pop() ?? -2;
    if (free >= 0) attention.splice(free, 1);
    if (free !== -2) attention.push(cost);
  }
  const ordered = attentionOrder(attention);
  attention.splice(0, attention.length, ...ordered);
  const allPos = sel.ranked.filter((f) => f.severity === 'positive');
  const positives: InsightFinding[] = [];
  // W-205 (D243.3): the allocation inside its bands is the first fact a CIO reads: it always has a place
  const alloc = allPos.find((f) => f.testId === 'CIO-E2');
  if (alloc) positives.push(alloc);
  for (const section of ['return', 'construction'] as const) {
    const first = allPos.find((f) => f.section === section);
    if (first && !positives.includes(first)) positives.push(first);
  }
  for (const f of allPos) if (positives.length < d.page1Positives && !positives.includes(f)) positives.push(f);
  positives.sort((a, b) => Number(b === alloc) - Number(a === alloc) || rankOrder(a, b)).splice(d.page1Positives);
  const fired = new Set([...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).map(familyOf));
  const neutral: NeutralLine[] = PAGE1_FAMILIES.filter((fam) => !sel.ranked.some((f) => familyOf(f) === fam && f.severity !== 'positive') && !attention.some((f) => familyOf(f) === fam))
    .map((family) => ({
      family,
      tests: results.filter((r) => (FAMILY2.get(r.testId) ?? '') === family)
        .map((r) => ({ testId: r.testId, kind: r.kind, reason: r.kind === 'fired' ? (fired.has(family) ? 'fired below page 1 (supporting, positive or to confirm)' : 'fired') : r.reason })),
    }));
  // the overall view (FRAMEWORK b.7; W-201): it opens on the first item of the page's order (D237.1) whose severity is
  // attention, so a breach of a stated limit leads before a cost that is material only because it spans the whole book;
  // what follows it is the next facts by materiality
  // round 2 (the Moderator's 6): the second fact enters only when it needs attention, and a cost only when it breaches
  // a cost against the ceiling (H2C) enters only when it breaches (D240); the Regular-plan premium alone may
  // W-205: a cost leads the overall view only from PAGE1_DEFAULTS.costBreachBp above the ceiling (round 2's rule, kept for
  // the overall view; for the order of the items every breach of the IPS row counts, D243.4)
  const costBlocked = (f: InsightFinding): boolean => [f, ...(f.children ?? [])].some((x) => x.testId === 'CIO-H2C' && !((x.figures as { overBp?: number }).overBp! >= PAGE1_DEFAULTS.costBreachBp))
    && ![f, ...(f.children ?? [])].some((x) => x.testId !== 'CIO-H2C' && x.testId !== 'CIO-H1' && breachesLimit({ ...x, children: [] }));
  // W-205 round 2 (D246 N2): the overall view leads on item 1 of "needs attention", always (one rule, here)
  const lead = attention[0];
  // a two-fund overlap is not the second fact: its own item would only repeat it (the Moderator's 7)
  const twoFundOverlap = (f: InsightFinding): boolean => f.testId === 'CIO-A2' && (f.figures as { funds?: number }).funds === 2;
  const second = attention.find((f) => f !== lead && f.severity === 'attention' && !costBlocked(f) && !twoFundOverlap(f));
  const overall = lead ? [lead, ...(second ? [second] : [])] : attention.length > 0 ? [attention[0]!] : positives.slice(0, 1);
  // W-205 (D243.2, sentences): with the IPS cost row's figure on the page (CIO-H2C), the disclosed-only figure of CIO-H2 is
  // the same cost on another base: it stays on its page and never makes a second cost item with other figures
  const h2c = [...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).some((f) => f.testId === 'CIO-H2C' && (f.figures as { ips?: unknown }).ips != null);
  const toConfirm = h2c ? sel.toConfirm.filter((f) => f.testId !== 'CIO-H2') : sel.toConfirm;
  return { overall, positives, attention, toConfirm, neutral, folded };
}
