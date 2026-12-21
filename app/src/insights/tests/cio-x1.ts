// CIO-X1 (rule bank PERF-07+): weight against quality (insights/readings.ts). FRAMEWORK a: "the largest fund is weak, or the
// best fund is small". Fires when the largest equity fund reads 'review' (attention), or when every fund that earns its
// place sits below the median equity-fund value while a 'review' fund sits at or above it ("the strongest funds carry the
// smallest cheques", watch). Relevant when the funds named hold at least 1% of the book (D-030 materiality_min_weight_pct).
// Not evaluated when no fund has a reading. Could mislead: the rank's date (guard noted).

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { D030 } from '../defaults.ts';
import { readingsOf } from '../readings.ts';
import { absent, bookOf, clean, derived, fundCr, fundRow } from '../shared.ts';

export type X1Figures = { pattern: 'largest-is-review' | 'strong-funds-small'; largest: string; medianCr: number; strong: string[]; review: string[]; /** Funds with a reading (round 2). */ judged?: number };

export const CIO_X1: CioTest = {
  id: 'CIO-X1', version: 1, section: 'return', family: 'quality',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const rows = readingsOf(facts, book.cr);
    const judged = rows.filter((r) => r.reading === 'earns-its-place' || r.reading === 'average' || r.reading === 'review');
    if (judged.length === 0) return { kind: 'missing', missing: [absent('funds[].reading', 'no active equity fund has a reading')] };
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    const cr = (k: string): number => fundCr(funds.get(k)!);
    const values = rows.map((r) => cr(r.fund)).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    const medianCr = clean(values.length % 2 === 1 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2);
    const largest = rows[0]!;
    const strong = rows.filter((r) => r.reading === 'earns-its-place').map((r) => r.fund);
    const review = rows.filter((r) => r.reading === 'review').map((r) => r.fund);
    let pattern: X1Figures['pattern'] | null = null;
    let subjects: string[] = [];
    if (largest.reading === 'review') { pattern = 'largest-is-review'; subjects = [largest.fund]; }
    else if (strong.length > 0 && strong.every((k) => cr(k) < medianCr) && review.some((k) => cr(k) >= medianCr)) {
      pattern = 'strong-funds-small'; subjects = [...review.filter((k) => cr(k) >= medianCr), ...strong];
    }
    if (pattern === null) return { kind: 'silent', reason: 'the largest fund does not need review, and the strongest funds are not all small' };
    const affected = clean(subjects.reduce((t, k) => t + cr(k), 0));
    if ((affected / book.cr) * 100 < D030.materialityMinWeightPct) return { kind: 'silent', reason: `the funds named hold under ${D030.materialityMinWeightPct}% of the book` };
    const cls = evidenceClassOf({ coverage: 1, asOfs: [facts.asOf], reviewAsOf: facts.asOf });
    const figures: X1Figures = { pattern, largest: largest.fund, medianCr, strong, review, judged: rows.length };
    return {
      kind: 'findings', findings: [{
        subjects, affectedValueCr: affected, affectedShare: clean(affected / book.cr), severity: pattern === 'largest-is-review' ? 'attention' : 'watch', material: true,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: 1, figures,
        evidence: [derived(facts, 'x1.pattern', pattern, 'label'), derived(facts, 'x1.largest', largest.fund, 'label'), derived(facts, 'x1.affectedCr', affected, 'cr')],
        rows: { funds: subjects.map((k) => fundRow(funds.get(k)!, book.cr)), pairs: [], companies: [], holdings: [] },
        guards: rows.some((r) => r.basis === 'rank') ? [{ code: 'rank-date', subjects: rows.filter((r) => r.basis === 'rank').map((r) => r.fund), effect: 'noted' }] : [],
      }],
    };
  },
};
