// CIO-F2 (rule bank DEBT-01/02/04, W-208 stage 2): debt not doing the job of debt, on credit quality. FRAMEWORK a: the
// rating mix of the debt the book holds through funds and bonds (the debt look-through's seven-group detail, the same
// groups the current page's debtAnalytics.ratings prints), relevant when the debt look-through is at least 10% of the book.
// Fires when the source's "AA & Below" group is at least 10% of the debt exposure, or when any paper is in default. The
// share is of the DEBT EXPOSURE (the named base), and the group's Crore are also given as a share of the book.
// Could mislead (FRAMEWORK, "unrated is not junk"): unrated paper is reported on its own line and never counted as low
// grade; a label the rating map does not carry, or debt with no rating line, is out of the coverage, never placed by guess.
// "Return far above yield" is CIO-D5's check: the holdings it flags are carried here by id, not counted again. "Yield v
// rating" needs market yields by rating, which neither dashboard holds: not built.

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { D030, STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { returnIssues } from '../return-checks.ts';
import { NOT_RATINGS } from '../../engine/lookthrough/ratings.ts';
import { absent, asOfOf, bookOf, clean, derived, missingFact, RUPEES_PER_CR, shareSeverity } from '../shared.ts';

export type F2Figures = {
  exposureCr: number; debtShareOfBook: number;
  /** The seven-group detail's lines, Crore and share of the debt exposure. */
  lowGradeCr: number; lowGradePctOfDebt: number; lowGradeShareOfBook: number;
  aaPlusCr: number; unratedCr: number; sovereignAndAaaCr: number;
  /** W-217: null when the source does not carry the default amount (a named gap, never 0). */
  inDefaultCr: number | null;
  /** Not classified: labels not in the map, ratings not given, the labels that are no credit rating (the group NOT_RATINGS names). */
  notClassifiedCr: number; coverage: number;
  /** Holdings CIO-D5 flags for a debt return far above the debt yields. */
  returnFlags: string[];
  mapApproved: boolean;
  caveats: Stage2Caveat[];
};

const group = (label: string): string => label.trim().toLowerCase().replace(/\s+/g, ' ');

export const CIO_F2: CioTest = {
  id: 'CIO-F2', version: 2, section: 'risk', family: 'debt',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    if (s2.debtQuality.kind === 'missing') return { kind: 'missing', missing: [missingFact('stage2.debtQuality', s2.debtQuality)] };
    const q = s2.debtQuality.v;
    const d = STAGE2_DEFAULTS;
    if (!(q.exposureCr > 0)) return { kind: 'missing', missing: [absent('stage2.debtQuality', 'the debt look-through has no exposure', 'NOT APPLICABLE')] };
    if (q.exposureCr / book.cr < d.f2MinDebtShare) return { kind: 'silent', reason: `the debt looked through is under ${d.f2MinDebtShare * 100}% of the book` };
    const g = (re: RegExp): number => clean(q.groups.filter((x) => re.test(group(x.label))).reduce((t, x) => t + x.cr, 0));
    const low = g(/^aa & below$/);
    const others = clean(q.groups.filter((x) => group(x.label) === group(NOT_RATINGS)).reduce((t, x) => t + x.cr, 0));
    // W-217: a part the source does not carry (null) is not counted; the source's own groups are the whole exposure
    const notClassified = clean((q.unmappedCr ?? 0) + (q.notRatedCr ?? 0) + others);
    const def = q.inDefaultCr ?? 0;
    const coverage = Math.max(0, Math.min(1, (q.exposureCr - notClassified) / q.exposureCr));
    const flags = [...new Set(returnIssues(facts).filter((i) => i.code === 'debt-above-yield' || i.code === 'sleeve-above-yield').flatMap((i) => i.holdingIds))].sort();
    const caveats: Stage2Caveat[] = [{ code: 'unrated-not-junk', subjects: ['UNRATED'], effect: 'excluded' }];
    if (flags.length > 0) caveats.push({ code: 'return-checked-by-d5', subjects: flags, effect: 'noted' });
    if (!q.mapApproved) caveats.push({ code: 'rating-map-default', subjects: [q.mapVersion], effect: 'noted' });
    const figures: F2Figures = {
      exposureCr: q.exposureCr, debtShareOfBook: clean(q.exposureCr / book.cr), lowGradeCr: low, lowGradePctOfDebt: clean((low / q.exposureCr) * 100),
      lowGradeShareOfBook: clean(low / book.cr), aaPlusCr: g(/^aa\+$/), unratedCr: g(/^unrated$/), sovereignAndAaaCr: g(/^(sov|aaa\/a1\+|cash & equivalents?)$/),
      inDefaultCr: q.inDefaultCr, notClassifiedCr: notClassified, coverage: clean(coverage), returnFlags: flags, mapApproved: q.mapApproved, caveats,
    };
    if (figures.lowGradePctOfDebt < d.f2LowGradeMinPctOfDebt && !(def > 0)) {
      return { kind: 'silent', reason: `the "AA & Below" group is under ${d.f2LowGradeMinPctOfDebt}% of the debt exposure and ${q.inDefaultCr === null ? 'the amount in default is not on file' : 'no paper is in default'}` };
    }
    const asOf = asOfOf(s2.debtQuality, facts.asOf);
    const cls = evidenceClassOf({ coverage, asOfs: [asOf], reviewAsOf: facts.asOf, proxies: q.mapApproved ? [] : ['the rating map is a default awaiting the owner'] });
    const atStake = clean(Math.max(low, def));
    // round 2 (D252): a default leads only from D-030's 1% of the book or the attention floor in rupees; a smaller one is listed
    const bigDefault = def > 0 && ((def / book.cr) * 100 >= D030.materialityMinWeightPct || def * RUPEES_PER_CR >= d.f2DefaultAttentionRupees);
    const lowFires = figures.lowGradePctOfDebt >= d.f2LowGradeMinPctOfDebt;
    return {
      kind: 'findings', findings: [draft({
        subjects: ['book:debt'], valueCr: atStake, bookCr: book.cr, severity: bigDefault ? 'attention' : shareSeverity(low / book.cr), material: bigDefault || lowFires, cls, coverage, figures,
        evidence: [
          derived(facts, 'f2.exposureCr', q.exposureCr, 'cr', coverage), derived(facts, 'f2.lowGradePctOfDebt', figures.lowGradePctOfDebt, 'pct', coverage),
          derived(facts, 'f2.lowGradeCr', low, 'cr'), derived(facts, 'f2.unratedCr', figures.unratedCr, 'cr'), ...(q.inDefaultCr === null ? [] : [derived(facts, 'f2.inDefaultCr', q.inDefaultCr, 'cr')]),
        ],
      })],
    };
  },
};
