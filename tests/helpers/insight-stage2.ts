// Hand-built stage-2 facts for the insight engine's known-answer tests (W-208): adds Stage2Facts to a book of
// tests/helpers/insight-facts.ts. Synthetic names and money only. Every fact not given is missing with a reason, never 0.

import type { Value } from '../../app/src/model/value.ts';
import type { DebtQualityFacts, DurationFacts, FundRiskFacts, HoldingTaxFacts, PortfolioFacts, Stage2Facts, TaxPartFacts, TaxYearFacts } from '../../app/src/insights/facts.ts';

/** Tax year 2026-27 as engine/tax/rules.ts gives it: cess 4%, special-rate surcharge capped at 15%, highest slab surcharge
 * 37% (old regime). The adapter's own reading is pinned in the stage-2 known answers (taxYearOf). */
export const TAX_YEAR_2026: TaxYearFacts = { fy: 2026, cess: 0.04, slabSurchargeMax: 0.37, slabSurchargeRegime: 'old', flatSurchargeMax: 0.15, flatSurchargeCapped: true, uncappedSurchargeMax: 0.37, ratesMissing: null };
import { gap, v } from './insight-facts.ts';

export type Stage2Spec = {
  /** By fund key: [alpha, downCapture, beta?]; a string is the reason the record is missing. */
  /** [alpha, downCapture, beta?, categoryAlpha?] */
  risk?: { asOf?: string | null; funds: Record<string, [number | null, number | null, number?, number?] | string> } | null;
  debtQuality?: Partial<DebtQualityFacts> & { exposureCr: number; groups?: Array<[string, number, number]> } | null;
  duration?: (Omit<DurationFacts, 'coverageOfDebtFunds'> & { coverageOfDebtFunds?: number }) | null;
  fundOfFunds?: string[];
  /** By holding id: one lot record, or its parts. */
  tax?: Record<string, Partial<TaxPartFacts> & { parts?: Array<Partial<TaxPartFacts>> }> | null;
  taxYear?: Partial<TaxYearFacts>;
  /** W-208 round 5: the index returns table: [name, 1Y, 3Y] (percent a year), at `asOf` (default: the book's date). */
  indexReturns?: { asOf?: string | null; indexes: Array<[string, number | null, number | null]>;
    /** W-217: the fund returns tables' index funds and ETFs: [name, table, 1Y, 3Y, own ratio bp], at the index table's date. */
    peers?: Array<[string, 'regular' | 'direct', number | null, number | null, number | null]> } | null;
};

export function withStage2Facts(facts: PortfolioFacts, s: Stage2Spec): PortfolioFacts {
  const risk: Stage2Facts['risk'] = s.risk ? v({
    asOf: s.risk.asOf === undefined ? '2026-11-30' : s.risk.asOf,
    funds: Object.fromEntries(Object.entries(s.risk.funds).map(([k, x]): [string, Value<FundRiskFacts>] => [k, typeof x === 'string' ? gap(x)
      : v({ alpha: x[0], downCapture: x[1], beta: x[2] ?? null, sd: null, sharpe: null, riskCategory: null, categoryAlpha: x[3] ?? null, categoryDownCapture: null }, 'pct')])),
  }, 'pct') : gap('no MF Analysis');
  const dq = s.debtQuality;
  const debtQuality: Stage2Facts['debtQuality'] = dq ? v({
    exposureCr: dq.exposureCr, creditCr: dq.creditCr ?? dq.exposureCr, highGradeCr: dq.highGradeCr === undefined ? 0 : dq.highGradeCr, unratedCr: dq.unratedCr ?? 0, lowerGradeCr: dq.lowerGradeCr === undefined ? 0 : dq.lowerGradeCr,
    groups: (dq.groups ?? []).map(([k, cr, pct]) => ({ key: k, label: k, cr, pct })), inDefaultCr: dq.inDefaultCr === undefined ? 0 : dq.inDefaultCr, unmappedCr: dq.unmappedCr === undefined ? 0 : dq.unmappedCr, notRatedCr: dq.notRatedCr === undefined ? 0 : dq.notRatedCr,
    mapVersion: 'test', mapApproved: false,
  }, 'cr') : gap('no debt look-through');
  const part = (t: Partial<TaxPartFacts>): TaxPartFacts => ({
    splitPart: t.splitPart ?? null, taxRule: t.taxRule ?? 'Equity Mutual Funds', ltGain: t.ltGain === undefined ? null : t.ltGain, stGain: t.stGain === undefined ? null : t.stGain,
    unclassifiedGain: t.unclassifiedGain ?? 0, ltRate: t.ltRate === undefined ? 0.125 : t.ltRate, stRate: t.stRate === undefined ? 0.2 : t.stRate, status: t.status ?? 'ok',
    fundLevel: t.fundLevel ?? false, passThrough: t.passThrough ?? false, capitalGains: t.capitalGains ?? true,
  });
  const sum = (xs: Array<number | null>): number | null => (xs.some((x) => x === null) ? null : (xs as number[]).reduce((a, b) => a + b, 0));
  const tax: Stage2Facts['tax'] = s.tax ? v({
    year: { ...TAX_YEAR_2026, ...(s.taxYear ?? {}) },
    holdings: Object.fromEntries(Object.entries(s.tax).map(([id, t]) => {
      const parts = (t.parts ?? [t]).map(part);
      return [id, v({ cmvRupees: 0, ltGain: sum(parts.map((x) => x.ltGain)), stGain: sum(parts.map((x) => x.stGain)), unclassifiedGain: sum(parts.map((x) => x.unclassifiedGain)), parts } as HoldingTaxFacts, 'label')];
    })),
  }, 'label') : gap('no IRR file');
  return {
    ...facts,
    stage2: {
      risk, debtQuality, duration: s.duration ? v({ coverageOfDebtFunds: 1, ...s.duration }, 'pct') : gap('no duration'), fundOfFunds: s.fundOfFunds ?? [], tax,
      ...(s.indexReturns !== undefined ? { indexReturns: s.indexReturns === null ? gap('no index returns table') : v({
        asOf: s.indexReturns.asOf === undefined ? facts.asOf : s.indexReturns.asOf,
        indexes: s.indexReturns.indexes.map(([name, r1y, r3y], i) => ({ key: `ix${i}`, name, totalReturn: /\btri\b/i.test(name), r1y, r3y })),
        ...(s.indexReturns.peers ? { peers: s.indexReturns.peers.map(([name, table, r1y, r3y, terBp]) => ({ key: name, name, table, r1y, r3y, terBp, asOf: s.indexReturns!.asOf === undefined ? facts.asOf : s.indexReturns!.asOf })) } : {}),
      }, 'pct') } : {}),
    },
  };
}
