// CIO-B4 (rule bank CON-01/02+): fund-house and manager concentration. FRAMEWORK a: each house's share of the mutual-fund
// book (the engine's AmcConcentration, its house cap and breaches, copied), and each manager's share of the equity funds'
// value across the funds the fund-manager history marks the manager current on. Relevant: a house above the cap; a manager
// running at least 15% of the equity funds' value across two or more funds (defaults awaiting the owner). The history marks
// no lead manager: every current manager is counted (guard noted). Positive: no house above the cap, with the largest.

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { PAGE1_DEFAULTS, PART2_DEFAULTS } from '../defaults.ts';
import { draft, positiveAllowed } from '../draft.ts';
import { aboveIpsMax, detailOf, profileOf } from '../exposure.ts';
import { asOfOf, bookOf, byValueThenKey, clean, derived, fundCr, fundRow, isEquityFund, missingFact, shareSeverity } from '../shared.ts';

export type B4HouseFigures = {
  kind: 'house'; house: string; cr: number; pctOfMfBook: number; capPct: number; mfBookCr: number; houses: number;
  /** D264 (a): every house above the cap, largest first (the first is house, cr, pctOfMfBook above): several houses above
   * the cap are one finding, one page-1 item that names each with its share and rupees. */
  over: Array<{ key: string; house: string; cr: number; pctOfMfBook: number }>;
};
export type B4ManagerFigures = { kind: 'manager'; manager: string; funds: number; cr: number; shareOfEquityFunds: number; equityFundsCr: number; coverage: number };
export type B4PositiveFigures = { kind: 'houses-inside-cap'; largest: { house: string; pct: number } | null; capPct: number; houses: number; mfBookCr: number };

export const CIO_B4: CioTest = {
  id: 'CIO-B4', version: 1, section: 'risk', family: 'concentration',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const fh = det.d.fundHouses;
    if (fh.kind === 'missing') return { kind: 'missing', missing: [missingFact('detail.fundHouses', fh)] };
    const p = PART2_DEFAULTS;
    const findings: DraftFinding[] = [];
    const houseCls = evidenceClassOf({ coverage: fh.v.bookCr > 0 ? 1 - fh.v.notGivenCr / fh.v.bookCr : 0, asOfs: [], reviewAsOf: facts.asOf });
    // W-205 (D243.1, review item 4): one cap, the IPS profile's single-AMC row, judged as that row judges it; the overlap
    // section's 20% cap (AmcConcentration.capPct) only when no profile is chosen
    const prof = profileOf(det.d);
    const cap = 'missing' in prof ? fh.v.capPct : prof.p.singleAmcPct;
    // W-247 (review V-212, the owner on 22 Dec 2026: only above is a breach): with no profile chosen too, the overlap section's
    // cap is judged by the one rule of the five limits (the share at four decimals above the cap), so verdict and print agree
    const breach = (h: { pct: number }): boolean => aboveIpsMax(h.pct, cap!);
    // D264 (a): the houses above the cap, largest first, are one finding (one item on page 1 naming each)
    const over = cap === null ? [] : [...fh.v.houses].filter(breach).sort((a, b) => b.cr - a.cr || b.pct - a.pct || (a.key < b.key ? -1 : 1));
    if (cap !== null && over.length > 0) {
      const h = over[0]!;
      const cr = clean(over.reduce((t, x) => t + x.cr, 0));
      const figures: B4HouseFigures = { kind: 'house', house: h.name, cr: h.cr, pctOfMfBook: h.pct, capPct: cap, mfBookCr: fh.v.bookCr, houses: fh.v.houses.length,
        over: over.map((x) => ({ key: x.key, house: x.name, cr: x.cr, pctOfMfBook: x.pct })) };
      findings.push(draft({ subjects: over.map((x) => `house:${x.key}`), valueCr: cr, bookCr: book.cr, severity: shareSeverity(cr / book.cr), material: true, cls: houseCls, coverage: fh.v.bookCr > 0 ? 1 - fh.v.notGivenCr / fh.v.bookCr : 0, figures,
        evidence: over.flatMap((x, i) => [derived(facts, `b4.house.${x.key}.pct`, x.pct, 'pct'), ...(i === 0 ? [derived(facts, 'b4.capPct', cap, 'pct')] : []), derived(facts, `b4.house.${x.key}.cr`, x.cr, 'cr')]) }));
    }
    const eq = facts.funds.filter(isEquityFund).sort(byValueThenKey);
    const eqCr = eq.reduce((t, f) => t + fundCr(f), 0);
    const known = eq.filter((f) => det.d.funds[f.key]?.managers.kind === 'value');
    if (eqCr > 0 && known.length > 0) {
      const coverage = known.reduce((t, f) => t + fundCr(f), 0) / eqCr;
      const by = new Map<string, typeof eq>();
      for (const f of known) {
        const m = det.d.funds[f.key]!.managers;
        if (m.kind !== 'value') continue;
        for (const name of m.v) by.set(name, [...(by.get(name) ?? []), f]);
      }
      const asOfs = [...new Set(known.map((f) => asOfOf(det.d.funds[f.key]!.managers, facts.asOf)))];
      const cls = evidenceClassOf({ coverage, asOfs, reviewAsOf: facts.asOf });
      for (const [name, fs] of [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
        const cr = clean(fs.reduce((t, f) => t + fundCr(f), 0));
        if (fs.length < p.b4ManagerMinFunds || cr / eqCr < p.b4ManagerMinShare) continue;
        const figures: B4ManagerFigures = { kind: 'manager', manager: name, funds: fs.length, cr, shareOfEquityFunds: clean(cr / eqCr), equityFundsCr: clean(eqCr), coverage: clean(coverage) };
        // D237.2: supporting only (never "needs attention") until the data marks a lead manager
        findings.push(draft({ subjects: fs.map((f) => f.key), valueCr: cr, bookCr: book.cr, severity: shareSeverity(cr / book.cr), material: !PAGE1_DEFAULTS.b4ManagerSupportingOnly, cls, coverage, figures,
          evidence: [derived(facts, 'b4.manager.funds', fs.length, 'count'), derived(facts, 'b4.manager.shareOfEquityFunds', cr / eqCr, 'ratio', coverage)],
          rows: { funds: fs.map((f) => fundRow(f, book.cr)) }, guards: [{ code: 'manager-not-lead', subjects: fs.map((f) => f.key), effect: 'noted' }] }));
      }
    }
    if (cap !== null && !findings.some((f) => (f.figures as { kind?: string }).kind === 'house') && fh.v.houses.length > 0 && positiveAllowed(houseCls.cls)) {
      const top = fh.v.houses[0]!;
      const figures: B4PositiveFigures = { kind: 'houses-inside-cap', largest: { house: top.name, pct: top.pct }, capPct: cap, houses: fh.v.houses.length, mfBookCr: fh.v.bookCr };
      findings.push(draft({ subjects: ['book:houses'], valueCr: fh.v.bookCr, bookCr: book.cr, severity: 'positive', material: true, cls: houseCls, coverage: 1, figures,
        evidence: [derived(facts, 'b4.largestHousePct', top.pct, 'pct'), derived(facts, 'b4.capPct', cap, 'pct')] }));
    }
    if (findings.length === 0) return { kind: 'silent', reason: 'no house above the cap and no manager over the floor' };
    return { kind: 'findings', findings };
  },
};
