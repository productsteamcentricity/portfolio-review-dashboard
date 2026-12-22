// CIO-D4 (rule bank PERF-01/02/03): a headline flattered by one holding, and the asset against its benchmark. FRAMEWORK a:
// the book's gain (each line's market value less invested, OD-18's gain, over the lines that have both) and the share of it
// one line gives; relevant when the largest gain is at least 40% of the book's gain. The rest is stated as its own gain on
// its own invested value (not annualised: no rate is made up from holdings' returns, the owner's section 11). The top
// line's benchmark fit is carried (return-checks.ts, a name rule). Could mislead: contribution is not attribution (guard
// noted); a holding whose return data CIO-D5 flags makes the finding data limited.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PAGE1_DEFAULTS, PART2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { detailOf } from '../exposure.ts';
import { benchmarkMismatch, flaggedHoldings } from '../return-checks.ts';
import { bookOf, clean, derived, holdingRow, linesOf, shareSeverity, val } from '../shared.ts';

export type D4Figures = {
  top: { key: string; label: string; valueCr: number; investedCr: number; gainCr: number; gainShare: number; xirr: number | null; bmXirr: number | null; benchmarkName: string | null };
  sleeve: string; totalGainCr: number; restGainCr: number; restInvestedCr: number; restGainOnInvested: number | null;
  linesWithGain: number; coverage: number; benchmarkFit: 'fits' | 'mismatch' | 'unknown';
};

export const CIO_D4: CioTest = {
  id: 'CIO-D4', version: 1, section: 'return', family: 'performance',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const rows = linesOf(facts).map((l) => {
      const inv = l.holdings.map((h) => val(det.d.holdings[h.id]?.returns.investedCr ?? { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: '' }));
      const invested = inv.every((x) => x !== null) ? clean((inv as number[]).reduce((t, x) => t + x, 0)) : null;
      return { l, invested, gain: invested === null ? null : clean(l.valueCr - invested) };
    }).filter((x) => x.gain !== null) as Array<{ l: ReturnType<typeof linesOf>[number]; invested: number; gain: number }>;
    if (rows.length === 0) return { kind: 'missing', missing: [{ fact: 'detail.holdings[].returns.investedCr', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no line has both its market value and its invested value' }] };
    const total = clean(rows.reduce((t, x) => t + x.gain, 0));
    if (!(total > 0)) return { kind: 'silent', reason: 'the book shows no gain over its invested value' };
    const investedAll = rows.reduce((t, x) => t + x.invested, 0);
    if (investedAll > 0 && total / investedAll < PAGE1_DEFAULTS.d4MinBookGainShare) return { kind: 'silent', reason: `the book's gain is under ${PAGE1_DEFAULTS.d4MinBookGainShare * 100}% of its invested value` };
    const top = [...rows].sort((a, b) => b.gain - a.gain || (a.l.key < b.l.key ? -1 : 1))[0]!;
    const share = top.gain / total;
    if (share < PART2_DEFAULTS.d4TopGainShare) return { kind: 'silent', reason: `no line gives ${PART2_DEFAULTS.d4TopGainShare * 100}% of the book's gain` };
    if (top.gain < PAGE1_DEFAULTS.d4MinLineGainCr) return { kind: 'silent', reason: 'the largest gain is under Rs 10 lakh' };
    const one = top.l.holdings.length === 1 ? det.d.holdings[top.l.holdings[0]!.id]?.returns : undefined;
    const benches = top.l.holdings.map((h) => det.d.holdings[h.id]?.returns.benchmarkName).filter((b) => b && b.kind === 'value').map((b) => (b as { v: string }).v);
    const fit: D4Figures['benchmarkFit'] = benches.length === 0 ? 'unknown' : top.l.holdings.some((h) => benches.some((b) => benchmarkMismatch(h.assetClass, h.name, b))) ? 'mismatch' : 'fits';
    const restInv = clean(rows.filter((x) => x !== top).reduce((t, x) => t + x.invested, 0));
    const restGain = clean(total - top.gain);
    const coverage = rows.reduce((t, x) => t + x.l.valueCr, 0) / book.cr;
    const flagged = flaggedHoldings(facts);
    const bad = top.l.holdings.filter((h) => flagged.has(h.id)).map((h) => h.id);
    const cls = bad.length > 0 ? { cls: 'data-limited' as const, why: [`return data to confirm (CIO-D5): ${bad.join(', ')}`] } : evidenceClassOf({ coverage: Math.min(1, coverage), asOfs: [], reviewAsOf: facts.asOf });
    const figures: D4Figures = {
      top: { key: top.l.key, label: top.l.label, valueCr: top.l.valueCr, investedCr: top.invested, gainCr: top.gain, gainShare: clean(share), xirr: one ? val(one.xirr) : null, bmXirr: one ? val(one.bmXirr) : null, benchmarkName: benches[0] ?? null },
      sleeve: top.l.holdings[0]!.assetClass ?? 'Unknown', totalGainCr: total, restGainCr: restGain, restInvestedCr: restInv,
      restGainOnInvested: restInv > 0 ? clean(restGain / restInv) : null, linesWithGain: rows.length, coverage: clean(Math.min(1, coverage)), benchmarkFit: fit,
    };
    return {
      kind: 'findings', findings: [draft({
        subjects: [top.l.key], valueCr: top.l.valueCr, bookCr: book.cr, severity: fit === 'mismatch' || bad.length > 0 ? shareSeverity(share) : 'watch', material: true, cls, coverage: Math.min(1, coverage), figures,
        evidence: [derived(facts, 'd4.top.gainCr', top.gain, 'cr'), derived(facts, 'd4.totalGainCr', total, 'cr', Math.min(1, coverage)), derived(facts, 'd4.top.gainShare', share, 'ratio'), derived(facts, 'd4.restGainCr', restGain, 'cr')],
        rows: { holdings: top.l.holdings.map((h) => holdingRow(h, book.cr)) },
        guards: [{ code: 'contribution-not-attribution', subjects: [top.l.key], effect: 'noted' }, ...(bad.length > 0 ? [{ code: 'return-data-to-confirm' as const, subjects: bad, effect: 'downgraded' as const }] : [])],
      })],
    };
  },
};
