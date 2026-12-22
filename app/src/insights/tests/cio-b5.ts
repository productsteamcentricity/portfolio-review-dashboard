// CIO-B5 (rule bank CON-04+): single-line and top-N concentration of the whole book. FRAMEWORK a: the share of the book in
// the largest 1, 5, 10 and 20 lines (a line is a fund, all plans and holders together, or a holding that is no fund:
// shared.ts linesOf). Relevant when the largest line is at least 10% of the book or the five largest at least 30%. Could
// mislead: a liquid, overnight or money-market fund at the top is cash waiting, not a risk: it is noted, and both triggers
// read the other lines. The value at stake is the largest line (or the five largest, then 'watch'). Positive: neither
// limit reached.

import type { CioTest } from '../finding.ts';
import { PAGE1_DEFAULTS, PART2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { bookOf, clean, derived, holdingRow, linesOf, shareSeverity, type Line } from '../shared.ts';
import { aboveIpsMax, detailOf, ipsRowOf, profileOf } from '../exposure.ts';

// W-205 (sentences): a PMS or AIF strategy holds many companies: it is no single-issuer line (only a share or a bond is)
const SINGLE_ISSUER = new Set(['EQUITY', 'BOND']);
/** A line that is one issuer (a share, a bond), not a diversified fund or strategy. */
const isSingleIssuer = (l: Line): boolean => l.holdings.every((h) => h.product.kind === 'value' && SINGLE_ISSUER.has(h.product.v));

export type B5Figures = {
  lines: number; top1Pct: number; top5Pct: number; top10Pct: number; top20Pct: number;
  largest: { key: string; label: string; valueCr: number; pct: number };
  /** The largest line that is no liquid fund, when the largest is one. */
  largestNonLiquid: { key: string; label: string; valueCr: number; pct: number } | null;
  liquidAtTop: boolean;
  /** W-201 (review item 6): the single-line limit (the profile's single-scheme row, else PART2_DEFAULTS.b5TopLinePct). */
  limitPct: number;
  /** The five largest single-issuer lines (shares, bonds, one PMS or AIF strategy), percent of the book, and their count. */
  top5SingleIssuerPct: number; singleIssuerLines: number;
  /** Which rule fired: one line, the single-issuer five, or the five largest of all lines at the diversified floor. */
  rule: 'line' | 'single-issuer' | 'all-lines' | null;
  /** W-205 (review item 1): the holdings the largest line is held on (a scheme on several folios or clients is one
   * exposure, so they are added together) and the IPS single-scheme row's own figure, which reads the largest scheme in
   * scope with its plans, options, folios and holders added (CR-0024). */
  topHoldings: number; ipsRowPct: number | null;
  /** W-205 round 2 (D246 N4), W-247 (KI-544): the line the IPS single-scheme row reads, by its largest holding's name. */
  ipsRowName?: string | null;
  /** W-205 round 3: the IPS row's line is one of the largest line's own holdings. */
  ipsRowOwn?: boolean;
  /** W-205 (sentences): the largest line is a fund (a "scheme"); a share or a bond is a "holding", never a scheme. */
  topIsFund: boolean;
};

const LIQUID = /liquid|overnight|money market/i;
export const isLiquidLine = (l: Line): boolean => LIQUID.test(l.role) || LIQUID.test(l.label);

export const CIO_B5: CioTest = {
  id: 'CIO-B5', version: 1, section: 'risk', family: 'concentration',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const lines = linesOf(facts).filter((l) => l.valueCr > 0);
    if (lines.length === 0) return { kind: 'missing', missing: [{ fact: 'holdings', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no line has a positive value' }] };
    const pct = (xs: Line[]): number => clean((xs.reduce((t, l) => t + l.valueCr, 0) / book.cr) * 100);
    const row = (l: Line) => ({ key: l.key, label: l.label, valueCr: l.valueCr, pct: pct([l]) });
    const liquidAtTop = isLiquidLine(lines[0]!);
    const nonLiquid = lines.find((l) => !isLiquidLine(l)) ?? null;
    const p = PART2_DEFAULTS;
    const det = detailOf(facts);
    const prof = 'missing' in det ? null : profileOf(det.d);
    const limitPct = prof && !('missing' in prof) ? prof.p.singleSchemePct : p.b5TopLinePct;
    // the triggers read the lines that are no liquid fund: cash waiting is not concentration
    const risky = lines.filter((l) => !isLiquidLine(l));
    const single = risky.length > 0 ? pct(risky.slice(0, 1)) : 0;
    const issuers = risky.filter(isSingleIssuer);
    const top5Issuers = pct(issuers.slice(0, 5));
    const top5Risky = pct(risky.slice(0, 5));
    // W-201 round 2: "above" the limit is strictly above (a line at exactly the IPS band's edge is inside it)
    const rule: B5Figures['rule'] = aboveIpsMax(single, limitPct) ? 'line' : top5Issuers > p.b5Top5Pct ? 'single-issuer' : top5Risky > PAGE1_DEFAULTS.b5Top5AllLinesPct ? 'all-lines' : null;
    const figures: B5Figures = {
      lines: lines.length, top1Pct: pct(lines.slice(0, 1)), top5Pct: pct(lines.slice(0, 5)), top10Pct: pct(lines.slice(0, 10)), top20Pct: pct(lines.slice(0, 20)),
      largest: row(lines[0]!), largestNonLiquid: liquidAtTop && nonLiquid ? row(nonLiquid) : null, liquidAtTop,
      limitPct, top5SingleIssuerPct: top5Issuers, singleIssuerLines: issuers.length, rule,
      topIsFund: risky[0] ? !risky[0].key.startsWith('holding:') : true, topHoldings: risky[0]?.holdings.length ?? 0, ipsRowPct: 'missing' in det ? null : (ipsRowOf(det.d, 'snScheme')?.actual ?? null), ipsRowName: 'missing' in det ? null : (ipsRowOf(det.d, 'snScheme')?.subject ?? null), ipsRowOwn: !('missing' in det) && (risky[0]?.holdings ?? []).some((h) => h.name === ipsRowOf(det.d, 'snScheme')?.subject),
    };
    const evidence = [derived(facts, 'b5.top1Pct', figures.top1Pct, 'pct'), derived(facts, 'b5.top5Pct', figures.top5Pct, 'pct'), derived(facts, 'b5.lines', lines.length, 'count'),
      ...(rule === 'single-issuer' ? [derived(facts, 'b5.top5SingleIssuerPct', top5Issuers, 'pct')] : [])];
    const guards = liquidAtTop ? [{ code: 'liquid-at-top' as const, subjects: [lines[0]!.key], effect: 'noted' as const }] : [];
    const cls = { cls: 'high' as const, why: [] };
    const rowsOf = (ls: Line[]) => ({ holdings: ls.flatMap((l) => l.holdings.map((h) => holdingRow(h, book.cr))) });
    // W-218 (V-199 item 5), one rule: the rows are the five lines the printed figure counts: the five largest of every line
    // (top5Pct, a liquid fund included), or for the single-issuer rule the five largest single-issuer lines (its own figure)
    // the value at stake (worker's default): the largest line when it alone reaches the floor; else the five largest,
    // whose severity stays 'watch' (each line under the single-line floor)
    if (rule === 'line') {
      const top = risky[0]!;
      return { kind: 'findings', findings: [draft({ subjects: [top.key], valueCr: top.valueCr, bookCr: book.cr, severity: shareSeverity(top.valueCr / book.cr), material: true, cls, coverage: 1, figures, evidence, rows: rowsOf(lines.slice(0, 5)), guards })] };
    }
    if (rule !== null) {
      const top5 = (rule === 'single-issuer' ? issuers : risky).slice(0, 5);
      const cr = clean(top5.reduce((t, l) => t + l.valueCr, 0));
      return { kind: 'findings', findings: [draft({ subjects: top5.map((l) => l.key), valueCr: cr, bookCr: book.cr, severity: 'watch', material: true, cls, coverage: 1, figures, evidence, rows: rowsOf(rule === 'single-issuer' ? top5 : lines.slice(0, 5)), guards })] };
    }
    return { kind: 'findings', findings: [draft({ subjects: ['book:lines'], valueCr: book.cr, bookCr: book.cr, severity: 'positive', material: true, cls, coverage: 1, figures, evidence, rows: rowsOf(lines.slice(0, 5)), guards })] };
  },
};
