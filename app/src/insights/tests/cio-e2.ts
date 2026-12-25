// CIO-E2 (W-205, the Moderator's D243.3; the owner's section 7.E "actual versus strategic allocation"): the asset allocation
// against the IPS profile's bands, read from the IPS table's own allocation rows (Equity, Debt, REITs and InvITs,
// Commodities: engine/ips.ts, equity and debt effective, the hybrids' sleeves counted, OD-13), so the page and the table
// agree row for row. A row outside its band is a breach of a stated limit (it leads "needs attention" under D240): the
// finding states the rows outside, each with the rupees to the nearest edge of its band on the scope's book, as a fact and
// never as an action. When the equity above its band comes with the hybrid funds' equity sleeves (CIO-E1 fired), E2 carries
// E1's figures and E1 folds into it (one item, not two). Inside every band: a positive naming the tightest margin. Without
// the IPS facts or a profile: not evaluated.

import type { CioTest } from '../finding.ts';
import type { IpsRowFact } from '../facts.ts';
import { draft } from '../draft.ts';
import { detailOf, ipsOf } from '../exposure.ts';
import { absent, bookOf, clean, derived } from '../shared.ts';
import { CIO_E1, type E1Figures } from './cio-e1.ts';

/** The IPS table's allocation rows (its "Asset Class" section), in the table's order. */
export const E2_ROWS: readonly string[] = ['effEq', 'effDebt', 'reit', 'commodity'];
export const E2_LABEL: Readonly<Record<string, string>> = { effEq: 'equity', effDebt: 'debt', reit: 'REITs and InvITs', commodity: 'commodities' };

export type E2Row = {
  key: string; label: string; pct: number; minPct: number; maxPct: number; band: string;
  /** Outside the band: 'above' its top or 'below' its bottom; inside: null. */
  side: 'above' | 'below' | null;
  /** Rupees (Crore) to the nearest edge of the band: beyond it when outside, inside it when within. */
  edgeCr: number; edgePct: number;
};
export type E2Figures = {
  profile: string; bookCr: number; rows: E2Row[]; breach: boolean;
  /** The rows outside their band, largest distance first; inside every band: the row nearest an edge. */
  out: E2Row[]; tightest: E2Row | null;
  /** CIO-E1's figures when the hybrids' equity sleeves lift the equity row and equity is above its band. */
  e1: E1Figures | null;
};

const bandText = (r: IpsRowFact): string => (r.min === 0 && r.max === 0 ? 'nil' : `${r.min}% to ${r.max}%`);

export const CIO_E2: CioTest = {
  id: 'CIO-E2', version: 1, section: 'risk', family: 'allocation',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const ips = ipsOf(det.d);
    if (!ips) return { kind: 'missing', missing: [absent('detail.ips', det.d.ips && det.d.ips.kind === 'missing' ? det.d.ips.reason : 'the adapter gives no IPS rows')] };
    const rows: E2Row[] = [];
    for (const key of E2_ROWS) {
      const r = ips.rows.find((x) => x.key === key);
      if (!r || r.actual === null || r.unit !== 'pct') continue;
      const side = r.breach ? (r.actual > r.max ? 'above' : 'below') : null;
      const edgePct = side === 'above' ? r.actual - r.max : side === 'below' ? r.min - r.actual : Math.max(0, Math.min(r.max - r.actual, r.min > 0 ? r.actual - r.min : Infinity)); // a share the four-decimal verdict puts on an edge has no distance, never a negative one
      rows.push({ key, label: E2_LABEL[key]!, pct: clean(r.actual), minPct: r.min, maxPct: r.max, band: bandText(r), side, edgePct: clean(edgePct), edgeCr: clean((edgePct / 100) * book.cr) });
    }
    if (rows.length === 0) return { kind: 'missing', missing: [absent('detail.ips.rows', 'the IPS table computes no allocation row for this scope')] };
    const out = rows.filter((r) => r.side !== null).sort((a, b) => b.edgePct - a.edgePct || E2_ROWS.indexOf(a.key) - E2_ROWS.indexOf(b.key));
    // W-205 round 2 (D246 N5): a nil band (the profile allows none) has no margin to name: never the tightest
    const inside = rows.filter((r) => r.side === null && Number.isFinite(r.edgePct) && r.maxPct > 0);
    const tightest = out.length > 0 ? null : [...inside].sort((a, b) => a.edgePct - b.edgePct || E2_ROWS.indexOf(a.key) - E2_ROWS.indexOf(b.key))[0] ?? null;
    const eqAbove = out.some((r) => r.key === 'effEq' && r.side === 'above');
    const e1r = eqAbove ? CIO_E1.evaluate(facts) : null;
    const e1 = e1r && e1r.kind === 'findings' ? (e1r.findings[0]!.figures as unknown as E1Figures) : null;
    const figures: E2Figures = { profile: ips.profile, bookCr: book.cr, rows, breach: out.length > 0, out, tightest, e1 };
    const evidence = rows.map((r) => derived(facts, `e2.${r.key}.pct`, r.pct, 'pct'));
    const cls = { cls: 'high' as const, why: [] };
    if (out.length > 0) {
      const cr = clean(out[0]!.edgeCr);
      return { kind: 'findings', findings: [draft({ subjects: out.map((r) => `allocation:${r.key}`), valueCr: cr, bookCr: book.cr, severity: 'attention', material: true, cls, coverage: 1, figures,
        evidence: [...evidence, ...out.map((r) => derived(facts, `e2.${r.key}.edgeCr`, r.edgeCr, 'cr'))] })] };
    }
    if (!tightest) return { kind: 'silent', reason: 'no allocation row with a band that has an edge' };
    return { kind: 'findings', findings: [draft({ subjects: ['book:allocation'], valueCr: book.cr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage: 1, figures,
      evidence: [...evidence, derived(facts, `e2.${tightest.key}.edgeCr`, tightest.edgeCr, 'cr')] })] };
  },
};
