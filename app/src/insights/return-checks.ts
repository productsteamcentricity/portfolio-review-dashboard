// The return-data checks of CIO-D5 (W-199), written once: CIO-D5 lists what they find, and every test that reads a holding's
// XIRR (CIO-C3, CIO-D4) downgrades a finding resting on a flagged holding to data limited ("to confirm"). FRAMEWORK D5: debt
// XIRR far above debt yields; an asset measured against an index of another kind (gold against a money-market index);
// a short period annualised. The benchmark test reads the benchmark's NAME (a name rule: a proxy, said so in the guard).

import type { PortfolioFacts } from './facts.ts';
import { PART2_DEFAULTS } from './defaults.ts';
import { clean, val } from './shared.ts';

export type ReturnIssueCode = 'debt-above-yield' | 'benchmark-mismatch' | 'short-period' | 'sleeve-above-yield';
export type ReturnIssue = {
  code: ReturnIssueCode;
  /** Holding ids (one for a holding check; the sleeve's holdings for a sleeve check). */
  holdingIds: string[];
  subject: string;
  valueCr: number;
  xirr: number | null; bmXirr: number | null; referencePct: number | null; excessBp: number | null;
  holdingDays: number | null; benchmarkName: string | null;
  /** W-218: a sleeve check above a client's scope: the client whose sleeve it is, as the page labels the client (one client's
   * pooled flows are never one family's return). Null on a client scope and on a holding check. */
  client?: string | null;
};

const MONEY_MARKET = /liquid|money\s*market|overnight|t-?bill|treasury|call\s*money|\bcp\b|commercial paper|1d rate|repo/i;
const EQUITY_INDEX = /nifty|sensex|bse\s*\d|msci|s&p|nasdaq|midcap|smallcap|large\s*cap/i;
const DEBT_WORD = /debt|bond|gilt|g-?sec|duration|credit|composite|liquid|money|t-?bill|treasury|sdl|psu|banking & psu|corporate/i;
const GOLD = /gold|silver|commodit/i;

/** The kind of asset a holding is, from its class and its name: 'commodity', 'debt', 'equity' or null. */
function assetKind(assetClass: string | null, name: string): 'commodity' | 'debt' | 'equity' | null {
  if (assetClass === 'Commodity' || GOLD.test(name)) return 'commodity';
  if (assetClass === 'Debt') return 'debt';
  if (assetClass === 'Equity') return 'equity';
  return null;
}

/** True when the benchmark's name is of another kind than the asset (the FRAMEWORK D5 and D4 "asset/benchmark fit"). */
export function benchmarkMismatch(assetClass: string | null, name: string, bench: string): boolean {
  const kind = assetKind(assetClass, name);
  if (kind === 'commodity') return MONEY_MARKET.test(bench) || (EQUITY_INDEX.test(bench) && !GOLD.test(bench));
  if (kind === 'debt') return EQUITY_INDEX.test(bench) && !DEBT_WORD.test(bench);
  if (kind === 'equity') return MONEY_MARKET.test(bench) && !EQUITY_INDEX.test(bench);
  return false;
}

/** Every return-data issue of the book, in a stated order (code, then subject). Empty without the part-2 facts. */
export function returnIssues(facts: PortfolioFacts): ReturnIssue[] {
  const d = facts.detail;
  if (!d) return [];
  const p = PART2_DEFAULTS;
  const ytm = d.debt.kind === 'value' ? d.debt.v.ytmPct : null;
  const out: ReturnIssue[] = [];
  for (const h of facts.holdings) {
    const r = d.holdings[h.id]?.returns;
    if (!r) continue;
    const x = val(r.xirr);
    const bm = val(r.bmXirr);
    const days = val(r.holdingDays);
    const cr = val(h.valueCr) ?? 0;
    const bench = r.benchmarkName.kind === 'value' ? r.benchmarkName.v : null;
    const base = { holdingIds: [h.id], subject: h.id, valueCr: cr, xirr: x, bmXirr: bm, holdingDays: days, benchmarkName: bench };
    if (x !== null && h.assetClass === 'Debt') {
      const refs = [bm, ytm].filter((y): y is number => y !== null);
      if (refs.length > 0) {
        const ref = Math.max(...refs);
        const excess = clean((x - ref) * 100);
        if (excess >= p.d5DebtExcessBp) out.push({ code: 'debt-above-yield', ...base, referencePct: ref, excessBp: excess });
      }
    }
    if (bench !== null && benchmarkMismatch(h.assetClass, h.name, bench)) out.push({ code: 'benchmark-mismatch', ...base, referencePct: null, excessBp: null });
    if (x !== null && bm !== null && days !== null && days < p.d5ShortDays) {
      const gap = clean(Math.abs(x - bm) * 100);
      if (gap >= p.d5ShortGapBp) out.push({ code: 'short-period', ...base, referencePct: bm, excessBp: gap });
    }
  }
  if (d.sleeveReturns.kind === 'value' && ytm !== null) {
    for (const s of d.sleeveReturns.v) {
      if (s.sleeve !== 'Debt' || s.xirr === null) continue;
      const excess = clean((s.xirr - ytm) * 100);
      if (excess < p.d5DebtExcessBp) continue;
      const cr = clean(facts.holdings.filter((h) => s.holdingIds.includes(h.id)).reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
      // W-218 (W-216): above a client's scope each client's node is its own sleeve, its own subject and its own money
      const byClient = !facts.scopeKey.startsWith('client:') && s.clientId ? s.clientId : null;
      out.push({ code: 'sleeve-above-yield', holdingIds: [...s.holdingIds].sort(), subject: byClient ? `sleeve:${byClient}:${s.sleeve}` : `sleeve:${s.sleeve}`, valueCr: cr, xirr: s.xirr, bmXirr: s.bmXirr, referencePct: ytm, excessBp: excess, holdingDays: null, benchmarkName: s.benchmarkName, client: byClient ? s.client ?? null : null });
    }
  }
  const order = ['debt-above-yield', 'sleeve-above-yield', 'benchmark-mismatch', 'short-period'];
  return out.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code) || (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0));
}

/** The holdings whose return data is to be confirmed. */
export const flaggedHoldings = (facts: PortfolioFacts): Set<string> => new Set(returnIssues(facts).flatMap((i) => i.holdingIds));
