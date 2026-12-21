// CIO-D5 (new, DQ): implausible or mismatched return data (return-checks.ts). FRAMEWORK a: a debt XIRR far above debt
// yields (above the higher of its benchmark XIRR and the debt funds' YTM by 400 basis points, a default awaiting the owner);
// the Debt sleeve's XIRR of the IRR file the same way; an asset measured against an index of another kind (gold against a
// money-market index: a name rule); a period under a year annualised with a gap of 1,000 basis points or more to its
// benchmark. Always relevant when found; one finding per kind of issue, class data limited: it goes to "to confirm" and
// downgrades every finding resting on the same holdings (CIO-C3, CIO-D4 read the same checks). W-218: a flagged sleeve
// above a client's scope is one client's, a finding of its own.

import type { CioTest } from '../finding.ts';
import { draft } from '../draft.ts';
import { detailOf } from '../exposure.ts';
import { returnIssues, type ReturnIssue, type ReturnIssueCode } from '../return-checks.ts';
import { bookOf, clean, derived, holdingRow } from '../shared.ts';

export type D5Figures = { code: ReturnIssueCode; issues: ReturnIssue[]; valueCr: number };

const NEEDS: Readonly<Record<ReturnIssueCode, string>> = {
  'debt-above-yield': 'the holding\'s transactions or the base file\'s XIRR', 'sleeve-above-yield': 'the IRR file\'s debt flows',
  'benchmark-mismatch': 'the benchmark the base or IRR file assigns', 'short-period': 'the holding period of the figure',
};

export const CIO_D5: CioTest = {
  id: 'CIO-D5', version: 1, section: 'data', family: 'data',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const any = facts.holdings.some((h) => { const r = det.d.holdings[h.id]?.returns; return r !== undefined && (r.xirr.kind === 'value' || r.benchmarkName.kind === 'value'); });
    if (!any) return { kind: 'missing', missing: [{ fact: 'detail.holdings[].returns', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no holding has an XIRR or a benchmark name' }] };
    const issues = returnIssues(facts);
    if (issues.length === 0) return { kind: 'silent', reason: 'no return figure is implausible or measured against an index of another kind' };
    const byId = new Map(facts.holdings.map((h) => [h.id, h]));
    const codes = [...new Set(issues.map((i) => i.code))];
    // W-218 (W-216): a sleeve is one client's node of the IRR tree: each flagged sleeve is its own finding, with its own return
    // and its own money (never one client's return beside several clients' money)
    const groups = codes.flatMap((code) => (code === 'sleeve-above-yield'
      ? issues.filter((i) => i.code === code).map((i) => [i])
      : [issues.filter((i) => i.code === code)]));
    return {
      kind: 'findings', findings: groups.map((xs) => {
        const code = xs[0]!.code;
        const ids = [...new Set(xs.flatMap((i) => i.holdingIds))].sort();
        const cr = clean(ids.reduce((t, id) => { const h = byId.get(id); return t + (h && h.valueCr.kind === 'value' ? h.valueCr.v : 0); }, 0));
        const figures: D5Figures = { code, issues: xs, valueCr: cr };
        return draft({
          subjects: ids, valueCr: cr, bookCr: book.cr, severity: 'watch', material: true,
          cls: { cls: 'data-limited', why: [`implausible: ${code}; would be settled by ${NEEDS[code]}`] }, coverage: 1, figures,
          evidence: [derived(facts, `d5.${code}.valueCr`, cr, 'cr'), ...xs.map((i) => derived(facts, `d5.${code}.${i.subject}`, i.excessBp ?? i.benchmarkName ?? 'mismatch', i.excessBp !== null ? 'bp' : 'label'))],
          rows: { holdings: ids.map((id) => byId.get(id)).filter((h) => h !== undefined).map((h) => holdingRow(h!, book.cr)) },
          guards: code === 'benchmark-mismatch' ? [{ code: 'name-rule', subjects: ids, effect: 'noted' }] : [],
        });
      }),
    };
  },
};
