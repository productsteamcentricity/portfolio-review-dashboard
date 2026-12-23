// CIO-D3 (new, W-208 stage 2; round 2, D252): return earned for the risk. FRAMEWORK a: an active, diversified equity fund
// of at least 2% of the book, read on its 3Y risk record as the MF Analysis section reads it (MF_RISK behind the section's
// five-year age gate; one window, one as-on date, so no return of another period is mixed in). The alpha is read RELATIVE
// to the fund's own category (the category universe's average alpha, the section's own comparison) where the records give
// one, else as it stands (caveat noted). Ahead of the category by at least the band (1 point) while falling clearly less
// than its benchmark (downside capture at most 95%) is "earned"; behind by the band while falling at least as much (100% or
// more) is "risk not paid"; anything else "mixed", no verdict. Never read: index funds (alpha below zero is their cost, the
// house rule), sector or thematic funds, international funds, funds of funds and hybrids (their broad-index alpha says
// nothing of the manager's choice). The finding is the "risk not paid" funds, by value; the rupees a year are each fund's
// value x its own alpha shortfall (an approximation: a 3Y annualised figure on today's value, caveat noted).
// The positive is judged on the ELIGIBLE money (a fund too young to be read is no evidence of risk earned): the "earned"
// funds hold at least half of the eligible money AND the funds read cover at least 90% of it; where the earned funds hold
// half of the money read but the coverage is short, a neutral statement with its coverage (`statement: 'neutral'`,
// material false). Both bases are carried: the money read and the money eligible.

import type { CioTest, DraftFinding, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { FundFact, FundRiskFacts } from '../facts.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { absent, bookOf, byValueThenKey, clean, derived, fundCr, fundRow, isEquityFund, missingFact, RUPEES_PER_CR, rupeeTest } from '../shared.ts';

export type D3Reading = 'earned' | 'not-paid' | 'mixed';
export type D3Row = {
  fund: string; valueCr: number; alpha: number; categoryAlpha: number | null;
  /** The alpha the reading uses: relative to the category's average where given, else as it stands. */
  readAlpha: number; downCapture: number; beta: number | null; reading: D3Reading;
};
export type D3Figures = {
  /** Active diversified equity funds of at least 2% of the book, and of them those with a risk record read. */
  eligibleCr: number; readCr: number; coverage: number;
  notPaidCr: number; earnedCr: number; mixedCr: number;
  /** Shares (0 to 1) of the money READ and of the money ELIGIBLE: both bases named. */
  notPaidShareOfRead: number; earnedShareOfRead: number; notPaidShareOfEligible: number; earnedShareOfEligible: number;
  /** Sum of value x alpha shortfall over the "not paid" funds, rupees a year (approximate). */
  rupeesPerYear: number;
  riskAsOf: string | null;
  /** 'finding' (risk not paid), 'positive', or 'neutral' (earned on the money read, coverage of the eligible money short). */
  statement: 'finding' | 'positive' | 'neutral';
  rows: D3Row[];
  /** Funds of the size not read, with the reason (no record, a young fund, a ratio missing). */
  unread: Array<{ fund: string; valueCr: number; reason: string }>;
  caveats: Stage2Caveat[];
};

const NOT_DIVERSIFIED = /sector|thematic|banking|pharma|healthcare|infra|technology|\bit\b|consumption|\bpsu\b|\besg\b|\bmnc\b|international|global|overseas|us equity|nasdaq/i;

/** A fund D3 reads: an active equity fund, not sector or thematic, not international, no fund of funds (exported for tests). */
export const d3Reads = (f: FundFact): boolean => isEquityFund(f) && f.passive === false && !f.satellite && !NOT_DIVERSIFIED.test(f.category ?? '') && !NOT_DIVERSIFIED.test(f.label);

/** The reading of one record (exported for the known-answer tests). */
export function d3Reading(r: Pick<FundRiskFacts, 'alpha' | 'downCapture'> & { categoryAlpha?: number | null }): D3Reading | null {
  if (r.alpha === null || r.downCapture === null) return null;
  const d = STAGE2_DEFAULTS;
  const a = r.alpha - (r.categoryAlpha ?? 0);
  if (a >= d.d3AlphaBandPct && r.downCapture <= d.d3LowCapturePct) return 'earned';
  if (a <= -d.d3AlphaBandPct && r.downCapture >= 100) return 'not-paid';
  return 'mixed';
}

export const CIO_D3: CioTest = {
  id: 'CIO-D3', version: 2, section: 'return', family: 'quality',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    if (s2.risk.kind === 'missing') return { kind: 'missing', missing: [missingFact('stage2.risk', s2.risk)] };
    const d = STAGE2_DEFAULTS;
    const big = (f: FundFact): boolean => (fundCr(f) / book.cr) * 100 >= d.d3MinFundPct;
    const passiveBig = facts.funds.filter((f) => isEquityFund(f) && f.passive !== false && big(f));
    const notDiversified = facts.funds.filter((f) => isEquityFund(f) && f.passive === false && big(f) && !d3Reads(f));
    const eligible = facts.funds.filter((f) => d3Reads(f) && big(f)).sort(byValueThenKey);
    if (eligible.length === 0) return { kind: 'silent', reason: `no active diversified equity fund is ${d.d3MinFundPct}% of the book` };
    const rows: D3Row[] = [];
    const unread: D3Figures['unread'] = [];
    for (const f of eligible) {
      const rec = s2.risk.v.funds[f.key];
      if (!rec || rec.kind === 'missing') { unread.push({ fund: f.key, valueCr: fundCr(f), reason: rec ? rec.reason : 'the MF Analysis section has no record for this fund' }); continue; }
      const reading = d3Reading(rec.v);
      if (reading === null) { unread.push({ fund: f.key, valueCr: fundCr(f), reason: 'the risk record gives no 3Y alpha or downside capture' }); continue; }
      rows.push({ fund: f.key, valueCr: fundCr(f), alpha: rec.v.alpha!, categoryAlpha: rec.v.categoryAlpha, readAlpha: clean(rec.v.alpha! - (rec.v.categoryAlpha ?? 0)), downCapture: rec.v.downCapture!, beta: rec.v.beta, reading });
    }
    if (rows.length === 0) {
      return { kind: 'missing', missing: [absent('stage2.risk.funds', `no active diversified equity fund of ${d.d3MinFundPct}% of the book has a 3Y risk record (${unread[0]!.reason})`)] };
    }
    const sum = (r: D3Reading): number => clean(rows.filter((x) => x.reading === r).reduce((t, x) => t + x.valueCr, 0));
    const eligibleCr = clean(eligible.reduce((t, f) => t + fundCr(f), 0));
    const readCr = clean(rows.reduce((t, x) => t + x.valueCr, 0));
    const notPaid = rows.filter((x) => x.reading === 'not-paid');
    const rupees = clean(notPaid.reduce((t, x) => t + (x.valueCr * RUPEES_PER_CR * -x.readAlpha) / 100, 0));
    const coverage = eligibleCr > 0 ? readCr / eligibleCr : 0;
    const caveats: Stage2Caveat[] = [{ code: 'window-three-years', subjects: rows.map((x) => x.fund), effect: 'noted' }];
    if (passiveBig.length > 0) caveats.push({ code: 'index-not-read', subjects: passiveBig.map((f) => f.key), effect: 'excluded' });
    if (notDiversified.length > 0) caveats.push({ code: 'not-diversified', subjects: notDiversified.map((f) => f.key), effect: 'excluded' });
    if (unread.length > 0) caveats.push({ code: 'young-fund-masked', subjects: unread.map((u) => u.fund), effect: 'excluded' });
    const absolute = rows.filter((x) => x.categoryAlpha === null);
    if (absolute.length > 0) caveats.push({ code: 'alpha-not-category-relative', subjects: absolute.map((x) => x.fund), effect: 'noted' });
    const figures: D3Figures = {
      eligibleCr, readCr, coverage: clean(coverage), notPaidCr: sum('not-paid'), earnedCr: sum('earned'), mixedCr: sum('mixed'),
      notPaidShareOfRead: clean(sum('not-paid') / readCr), earnedShareOfRead: clean(sum('earned') / readCr),
      notPaidShareOfEligible: clean(sum('not-paid') / eligibleCr), earnedShareOfEligible: clean(sum('earned') / eligibleCr), rupeesPerYear: rupees,
      riskAsOf: s2.risk.v.asOf, statement: 'finding', rows, unread, caveats,
    };
    const cls = evidenceClassOf({ coverage, asOfs: s2.risk.v.asOf ? [s2.risk.v.asOf] : [], reviewAsOf: facts.asOf });
    const byKey = new Map(facts.funds.map((f) => [f.key, f]));
    const base = [derived(facts, 'd3.eligibleCr', eligibleCr, 'cr'), derived(facts, 'd3.readCr', readCr, 'cr', coverage)];
    const findings: DraftFinding[] = [];
    if (notPaid.length > 0) {
      const t = rupeeTest(rupees, book.cr);
      caveats.push({ code: 'alpha-is-approximate', subjects: notPaid.map((x) => x.fund), effect: 'noted' });
      findings.push(draft({
        subjects: notPaid.map((x) => x.fund), valueCr: figures.notPaidCr, bookCr: book.cr, severity: t.severity, material: t.material, cls, coverage, figures,
        evidence: [...base, derived(facts, 'd3.notPaidCr', figures.notPaidCr, 'cr'), derived(facts, 'd3.notPaidShareOfEligible', figures.notPaidShareOfEligible, 'ratio'),
          derived(facts, 'd3.rupeesPerYear', rupees, 'inr'), ...notPaid.map((x) => derived(facts, `d3.${x.fund}.readAlpha`, x.readAlpha, 'pct')), ...notPaid.map((x) => derived(facts, `d3.${x.fund}.downCapture`, x.downCapture, 'pct'))],
        rows: { funds: notPaid.map((x) => fundRow(byKey.get(x.fund)!, book.cr)) },
      }));
    } else {
      const earned = rows.filter((x) => x.reading === 'earned');
      const positive = figures.earnedShareOfEligible >= d.d3PositiveMinShare && coverage >= d.d3PositiveMinCoverage && positiveAllowed(cls.cls);
      const neutral = !positive && figures.earnedShareOfRead >= d.d3PositiveMinShare;
      if (positive || neutral) {
        figures.statement = positive ? 'positive' : 'neutral';
        findings.push(draft({
          subjects: earned.map((x) => x.fund), valueCr: figures.earnedCr, bookCr: book.cr, severity: positive ? 'positive' : 'watch', material: positive, cls, coverage, figures,
          evidence: [...base, derived(facts, 'd3.earnedCr', figures.earnedCr, 'cr'), derived(facts, 'd3.earnedShareOfEligible', figures.earnedShareOfEligible, 'ratio'), derived(facts, 'd3.earnedShareOfRead', figures.earnedShareOfRead, 'ratio')],
          rows: { funds: earned.map((x) => fundRow(byKey.get(x.fund)!, book.cr)) },
        }));
      }
    }
    if (findings.length === 0) return { kind: 'silent', reason: 'no fund read is "risk not paid", and the "earned" funds hold under half of the money read' };
    return { kind: 'findings', findings };
  },
};
