// Stage 3, page 14 "Recommendations and Priorities" for Review Only (W-215; the owner's Part H section 16 page 14; FRAMEWORK
// d "Discussion points": "Review Only as questions"). The findings of stages 1 to 3, merged by subject and ranked by the ONE
// selection of select.ts (selectAll: the gate, the evidence class, the floors, the same-job, company, sleeve and cost
// merges, then materiality, section order, test id and subject). Each point is a record, never a sentence: its subject,
// the rupees at stake on a named base, its evidence class, the findings behind it and what would confirm it.
//
// Nothing here is not already a finding. Advice is no part of a record (no buy, sell, switch, "should", "consider",
// "recommend"): a discussion point is a question for the client; its wording is a later piece. The ranking rule decides what
// a data-limited finding does: FRAMEWORK b.2, select.ts step 2, "a data-limited finding goes to 'to confirm' only". So every
// data-limited point comes after every confirmed point, whatever its rupees; it can never rank first while a confirmed point
// exists. Positives ("what is right") and supporting findings (below the floors) are no discussion points; they are counted.
// Beyond select.ts, one merge: points of one tier with the same subject key (one fund, one company) are one point, in the
// place of its first finding (never a new order).
//
// W-225 (V-206 items 3 and 4, D265): the order is page 1's own, called and not re-derived: the confirmed points in
// select.ts attentionOrder (breaches by their rupees beyond the limit, then D237.1's groups, priced items by their rupees a
// year), the data-limited ones in the order of select.ts's "to confirm" list. No materiality of its own. A point's size is
// ONE measure named in the record, chosen by the kind of point and never by the book: a cost point is sized by the rupees a
// year above the profile's ceiling (CIO-H2C), else by the Regular-plan premium (CIO-H1), else by the expense ratios paid
// (CIO-H2), never by the whole book; every other point by the rupees of its subject on the portfolio. Each priced figure of
// its findings is listed under its own name.

import type { PortfolioFacts } from '../facts.ts';
import type { CioTestId, EvidenceClass, InsightFinding, TestResult } from '../finding.ts';
import { attentionOrder, excessCrOf, familyOf, selectAll } from '../select.ts';
import { ALL_CIO_TESTS } from '../tests/index.ts';
import { STAGE2_TESTS } from '../tests/stage2.ts';
import { clean } from '../shared.ts';
import { gapInputOf } from './defaults.ts';
import { gapCodesOf } from './methodology.ts';

/** The one size of a point: what it measures, its Crore (a year for the yearly measures) and the base it is on. */
export type PointSize =
  | { measure: 'cost above the ceiling a year'; perYear: true; cr: number; base: 'the profile\'s cost ceiling'; testId: CioTestId }
  | { measure: 'Regular-plan premium a year'; perYear: true; cr: number; base: 'the Regular-plan holdings'; testId: CioTestId }
  | { measure: 'expense ratios paid a year'; perYear: true; cr: number; base: 'the holdings with an expense ratio on file'; testId: CioTestId }
  | { measure: 'value of the subject'; perYear: false; cr: number; base: 'the portfolio'; testId: null }
  | { measure: 'not priced'; perYear: false; cr: null; base: null; testId: null };

export type DiscussionPoint = {
  /** 1 is first. */
  rank: number;
  /** 'confirmed': evidence high or moderate; 'to-confirm': data limited, after every confirmed point. */
  tier: 'confirmed' | 'to-confirm';
  subject: { key: string; labels: string[] };
  /** The one size of the point (its rank is page 1's order, never this figure). */
  size: PointSize;
  atStake: {
    /** The rupees of the subject on the portfolio, and their share; null for a cost point (a cost spans the book: the
     * whole book is no amount at stake). */
    subjectCr: number | null; shareOfPortfolio: number | null; base: 'the portfolio'; bookCr: number | null;
    /** Every priced figure of the point's findings, each under its own name ('<test>.<figure>'), rupees a year. */
    perYear: Array<{ measure: string; testId: CioTestId; rupees: number }>;
    /** Crore beyond a stated limit of the profile (select.ts excessCrOf, page 1's figure), where it breaches one, else null. */
    beyondLimitCr: number | null;
  };
  evidenceClass: EvidenceClass; severity: string;
  /** The findings behind it as the selection holds them (a merge by its own id), and each finding flattened. */
  selected: string[];
  findings: Array<{ id: string; testId: CioTestId; stage: 1 | 2 | 3 }>;
  /** The inputs that would confirm it (the gaps its findings carry), and why its class is not high. */
  needed: string[];
};

export type Priorities = {
  points: DiscussionPoint[];
  /** What is not a discussion point, counted: positives, supporting findings, tests not evaluated or in error. */
  leftOut: { positives: number; supporting: number; notEvaluated: number; errors: number };
};

const STAGE1 = new Set<string>(ALL_CIO_TESTS.map((t) => t.id));
const STAGE2 = new Set<string>(STAGE2_TESTS.map((t) => t.id));
const stageOf = (id: string): 1 | 2 | 3 => (STAGE1.has(id) ? 1 : STAGE2.has(id) ? 2 : 3);

function labelsOf(facts: PortfolioFacts, f: InsightFinding): string[] {
  const funds = new Map(facts.funds.map((x) => [x.key, x.label]));
  const holdings = new Map(facts.holdings.map((x) => [x.id, x.name]));
  const fig = f.figures as Record<string, unknown>;
  const named = (o: unknown): string | null => (o && typeof o === 'object' && typeof (o as { label?: unknown }).label === 'string' ? (o as { label: string }).label : null);
  return f.subjects.map((s) => {
    if (funds.has(s)) return funds.get(s)!;
    if (holdings.has(s)) return holdings.get(s)!;
    if (s.startsWith('holding:') && holdings.has(s.slice(8))) return holdings.get(s.slice(8))!;
    if (s.startsWith('company:') || s.startsWith('sector:')) return named(fig.company) ?? named(fig.issuer) ?? named(fig.subject) ?? s.slice(s.indexOf(':') + 1);
    // W-236: several houses above the cap are one finding: each house subject is named as that house, never as the lead
    if (s.startsWith('house:')) {
      const own = (Array.isArray(fig.over) ? fig.over as Array<{ key?: unknown; house?: unknown }> : []).find((h) => `house:${String(h.key)}` === s);
      if (own && typeof own.house === 'string') return own.house;
      if (typeof fig.house === 'string') return fig.house;
    }
    // W-231 (V-206 check at 8b4b953c, follow-up 1): a subject that is a part of the portfolio is named as that part, never
    // "the portfolio": the debt (the debt funds whose duration is read, the debt in the credit band at issue), the money
    // locked or with no stated exit, an asset class against its band
    if (s === 'book:debt') {
      if ((f.testId as string) === 'CIO-I2') return 'the debt funds';
      if ((f.testId as string) === 'CIO-F2') return Number(fig.inDefaultCr ?? 0) > Number(fig.lowGradeCr ?? 0) ? 'the debt in paper marked in default' : 'the debt rated AA or below';
      return 'the debt';
    }
    if (s === 'book:liquidity') return 'the money locked or with no stated exit';
    if (s.startsWith('allocation:')) {
      const row = (Array.isArray(fig.rows) ? fig.rows as Array<{ key?: unknown; label?: unknown }> : []).find((r) => r.key === s.slice(11));
      if (row && typeof row.label === 'string') return row.label;
    }
    if (s.startsWith('book')) return 'the portfolio';
    return s;
  });
}

/** The findings behind a point: a merged finding (select.ts) is a container of its children, the lead among them. */
const flat = (f: InsightFinding): InsightFinding[] => (f.children && f.children.length > 0 ? f.children.flatMap(flat) : [f]);

function neededOf(fs: readonly InsightFinding[]): string[] {
  const out: string[] = [];
  const add = (x: string): void => { if (!out.includes(x)) out.push(x); };
  for (const f of fs.flatMap(flat)) {
    for (const c of gapCodesOf(f)) add(gapInputOf(c.code));
    if (f.evidenceClass !== 'high') for (const w of f.classWhy) add(w);
  }
  return out;
}

/** The priced figures (rupees a year) of a finding and its merged children, each under its own name. */
const PRICED: ReadonlyArray<[string, string]> = [
  ['CIO-H2C', 'rupeesOverPerYear'], ['CIO-H1', 'rupeesPerYear'], ['CIO-H2', 'rupeesPerYear'], ['CIO-D1', 'rupeesPerYear'], ['CIO-C3', 'rupeesPerYear'],
  ['CIO-D3', 'rupeesPerYear'], ['CIO-D6', 'rupeesPerYear'],
];
function perYearOf(fs: readonly InsightFinding[]): DiscussionPoint['atStake']['perYear'] {
  const out: DiscussionPoint['atStake']['perYear'] = [];
  for (const f of fs.flatMap(flat)) for (const [t, k] of PRICED) {
    const v = (f.figures as Record<string, unknown>)[k];
    if (f.testId === t && typeof v === 'number' && v > 0) out.push({ measure: `${t}.${k}`, testId: f.testId, rupees: v });
  }
  return out;
}

/** W-229 (W2): a CIO-B7 sector finding beyond the limit for one sector (the profile's, or B3's FRAMEWORK figure when no profile
 * is chosen, as CIO-B3 reads it) carries that excess as select.ts excessCrOf does for CIO-B3: the share above the limit, of
 * the equity base the share is of. A company finding's floor is the test's own (no limit of the profile): none. */
export function b7ExcessCr(f: InsightFinding): number {
  if ((f.testId as string) !== 'CIO-B7') return 0;
  const x = f.figures as { kind?: string; pctOfEquity?: number; equityBaseCr?: number; floor?: { pct: number; base: string } };
  if (x.kind !== 'sector' || !x.floor || x.floor.base !== 'equity' || typeof x.pctOfEquity !== 'number' || typeof x.equityBaseCr !== 'number') return 0;
  return x.pctOfEquity > x.floor.pct ? ((x.pctOfEquity - x.floor.pct) / 100) * x.equityBaseCr : 0;
}

const isCost = (fs: readonly InsightFinding[]): boolean => fs.flatMap(flat).some((f) => familyOf(f) === 'cost');

function sizeOf(fs: readonly InsightFinding[], perYear: DiscussionPoint['atStake']['perYear']): PointSize {
  if (isCost(fs)) {
    const pick = (m: string) => perYear.filter((x) => x.measure === m).sort((a, b) => b.rupees - a.rupees)[0];
    const h2c = pick('CIO-H2C.rupeesOverPerYear');
    if (h2c) return { measure: 'cost above the ceiling a year', perYear: true, cr: clean(h2c.rupees / 1e7), base: 'the profile\'s cost ceiling', testId: h2c.testId };
    const h1 = pick('CIO-H1.rupeesPerYear');
    if (h1) return { measure: 'Regular-plan premium a year', perYear: true, cr: clean(h1.rupees / 1e7), base: 'the Regular-plan holdings', testId: h1.testId };
    const h2 = pick('CIO-H2.rupeesPerYear');
    if (h2) return { measure: 'expense ratios paid a year', perYear: true, cr: clean(h2.rupees / 1e7), base: 'the holdings with an expense ratio on file', testId: h2.testId };
    return { measure: 'not priced', perYear: false, cr: null, base: null, testId: null };
  }
  return { measure: 'value of the subject', perYear: false, cr: clean(fs[0]!.affectedValueCr), base: 'the portfolio', testId: null };
}

export function prioritiesOf(facts: PortfolioFacts, results: readonly TestResult[]): Priorities {
  const sel = selectAll(results);
  const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  const tiers: Array<['confirmed' | 'to-confirm', InsightFinding[]]> = [
    // page 1's order (select.ts attentionOrder), called
    ['confirmed', attentionOrder(sel.ranked.filter((f) => f.severity !== 'positive'))],
    // page 1's "to confirm" list, in its order
    ['to-confirm', sel.toConfirm.filter((f) => f.severity !== 'positive')],
  ];
  const points: DiscussionPoint[] = [];
  for (const [tier, fs] of tiers) {
    const groups: InsightFinding[][] = [];
    const at = new Map<string, number>();
    for (const f of fs) {
      // a subject of the whole book ('book', 'book:...') names no one line: such findings stay apart
      const k = f.subjectKey.startsWith('book') ? null : f.subjectKey;
      if (k !== null && at.has(k)) { groups[at.get(k)!]!.push(f); continue; }
      if (k !== null) at.set(k, groups.length);
      groups.push([f]);
    }
    for (const g of groups) {
      const lead = g[0]!;
      const beyond = Math.max(0, ...g.map(excessCrOf), ...g.flatMap(flat).map(b7ExcessCr));
      const perYear = perYearOf(g);
      const cost = isCost(g);
      points.push({
        rank: points.length + 1, tier,
        subject: { key: lead.subjectKey, labels: [...new Set(g.flatMap((f) => labelsOf(facts, f)))] },
        size: sizeOf(g, perYear),
        atStake: {
          subjectCr: cost ? null : clean(lead.affectedValueCr), shareOfPortfolio: cost ? null : lead.affectedShare, base: 'the portfolio', bookCr: book,
          perYear, beyondLimitCr: beyond > 0 ? clean(beyond) : null,
        },
        evidenceClass: lead.evidenceClass, severity: lead.severity,
        selected: g.map((f) => f.id),
        findings: g.flatMap(flat).map((f) => ({ id: f.id, testId: f.testId, stage: stageOf(f.testId) })),
        needed: neededOf(g),
      });
    }
  }
  return {
    points,
    leftOut: {
      positives: [...sel.ranked, ...sel.toConfirm, ...sel.supporting].filter((f) => f.severity === 'positive').length,
      supporting: sel.supporting.filter((f) => f.severity !== 'positive').length,
      notEvaluated: sel.notEvaluated.length, errors: sel.errors.length,
    },
  };
}

/** The words a discussion point never carries (the house rule for Review Only). */
export const ADVICE_WORDS = /\b(?:buy|buying|sell|selling|switch|switching|should|consider|recommend\w*)\b/i;
