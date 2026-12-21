// CIO-D2 (rule bank PERF-08, AI Analyst): a reading per fund and the quality split by value (insights/readings.ts). Always
// relevant when equity funds exist; not evaluated when no equity fund has anything to read (no rank, no comparable return:
// never a split of unscored money). Could mislead: unscored is not weak (its value is its own bucket, guard noted); the
// rank's date (guard noted when a rank is used). Severity: 'attention' when the "review" funds hold a quarter of the book or
// more, 'positive' when none needs review, else 'watch'.

import type { CioTest, Guard } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PAGE1_DEFAULTS, INSIGHT_DEFAULTS } from '../defaults.ts';
import { readingsOf, type Reading, type ReadingRow } from '../readings.ts';
import { absent, asOfOf, bookOf, clean, derived, fundCr, fundRow } from '../shared.ts';

export type D2Figures = {
  funds: number; fundsCr: number;
  /** Value (Crore) and share of the equity funds' value in each reading. */
  byReading: Record<Reading, { funds: number; cr: number; share: number }>;
  readings: ReadingRow[];
};

const READINGS: readonly Reading[] = ['earns-its-place', 'average', 'review', 'role', 'unscored'];

export const CIO_D2: CioTest = {
  id: 'CIO-D2', version: 1, section: 'return', family: 'quality',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const rows = readingsOf(facts, book.cr);
    if (rows.length === 0) return { kind: 'missing', missing: [absent('funds', 'the scope holds no equity fund', 'NOT APPLICABLE')] };
    if (rows.every((r) => r.reading === 'unscored' || r.reading === 'role')) {
      return { kind: 'missing', missing: [absent('funds[].reading', 'no active equity fund has a rank in category or a return comparable with its benchmark')] };
    }
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    const total = clean(rows.reduce((t, r) => t + fundCr(funds.get(r.fund)!), 0));
    const byReading = Object.fromEntries(READINGS.map((k) => {
      const xs = rows.filter((r) => r.reading === k);
      const cr = clean(xs.reduce((t, r) => t + fundCr(funds.get(r.fund)!), 0));
      return [k, { funds: xs.length, cr, share: clean(total > 0 ? cr / total : 0) }];
    })) as D2Figures['byReading'];
    const guards: Guard[] = [];
    const unscored = rows.filter((r) => r.reading === 'unscored').map((r) => r.fund);
    if (unscored.length > 0) guards.push({ code: 'unscored-not-weak', subjects: unscored, effect: 'noted' });
    const ranked = rows.filter((r) => r.basis === 'rank').map((r) => r.fund);
    if (ranked.length > 0) guards.push({ code: 'rank-date', subjects: ranked, effect: 'noted' });
    const reviewShareOfBook = byReading.review.cr / book.cr;
    // W-201 round 2 (the Moderator's 3): the poorer reading needs attention only when its money is material, at least
    // PAGE1_DEFAULTS.d2PoorMinShare of the equity fund money or more than the money in the better reading; otherwise the
    // split is favourable and is a positive, written from the better side
    const poorMatters = byReading.review.share >= PAGE1_DEFAULTS.d2PoorMinShare || byReading.review.cr > byReading['earns-its-place'].cr;
    const severity = byReading.review.funds === 0 || !poorMatters ? 'positive' : reviewShareOfBook >= INSIGHT_DEFAULTS.attentionShare ? 'attention' : 'watch';
    const scoredCr = total - byReading.unscored.cr - byReading.role.cr;
    const coverage = total > 0 ? (total - byReading.unscored.cr) / total : 0;
    const asOfs = rows.flatMap((r) => { const f = funds.get(r.fund)!; return r.basis === 'rank' ? [asOfOf(f.reading.rank, facts.asOf)] : r.basis === 'returns' ? [asOfOf(f.perf, facts.asOf)] : []; });
    const cls = evidenceClassOf({ coverage, asOfs, reviewAsOf: facts.asOf });
    const subjects = severity === 'positive' ? rows.map((r) => r.fund) : rows.filter((r) => r.reading === 'review').map((r) => r.fund);
    const affected = severity === 'positive' ? scoredCr : byReading.review.cr;
    return {
      kind: 'findings', findings: [{
        subjects, affectedValueCr: clean(affected), affectedShare: clean(affected / book.cr), severity, material: true,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(coverage), figures: { funds: rows.length, fundsCr: total, byReading, readings: rows } satisfies D2Figures,
        // the reading of each fund and the value in each reading; never a rank (D-026, decision 8a)
        evidence: READINGS.map((k) => derived(facts, `d2.${k}.cr`, byReading[k].cr, 'cr', coverage)),
        rows: { funds: rows.map((r) => fundRow(funds.get(r.fund)!, book.cr)), pairs: [], companies: [], holdings: [] },
        guards,
      }],
    };
  },
};
