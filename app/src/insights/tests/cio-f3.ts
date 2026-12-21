// CIO-F3 (new, W-208 stage 2): a maturity wall in the bonds held directly. FRAMEWORK a: the bonds' values laddered by the
// year they mature; relevant when one year holds at least 30% of the bonds dated. Neither dashboard carries a maturity
// field: the year is read from the bond's name as the base file writes it (FRAMEWORK: "names parse"), a name rule, so the
// evidence is moderate at best. Strict: exactly one four-digit year from the review's year on; a name with a range of years
// (an issue and a maturity, "2024-29"), with no year, with a past year or naming a perpetual bond is not dated and is listed
// with its value, never guessed. Sovereign gold bonds are a commodity holding whose name carries the issue series, not a
// maturity: left out. Not a finding on a count: the year's value must be at least D-030's 1% of the book.
// Round 2 (D252): a perpetual, AT-1 or Tier I bond ("Perp", "AT-1", "Additional Tier 1") has no maturity: its own line
// (`perpetual`), never dated by a call date or a year in its name; a name with "Call" gives a call date, named as such
// (`calls`), never read as a maturity.

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact } from '../facts.ts';
import { D030, STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { absent, bookOf, clean, derived, holdingRow, shareSeverity, val } from '../shared.ts';

export type F3Figures = {
  bondsCr: number; datedCr: number; coverage: number;
  ladder: Array<{ year: number; cr: number; pctOfDated: number }>;
  top: { year: number; cr: number; pctOfDated: number; shareOfBook: number; yearsAway: number };
  undated: Array<{ id: string; cr: number; reason: string }>;
  /** Bonds with no maturity (perpetual, AT-1, Tier I), and bonds whose name gives a call date (not a maturity). */
  perpetual: Array<{ id: string; cr: number }>; perpetualCr: number;
  calls: Array<{ id: string; cr: number; callYear: number | null }>;
  caveats: Stage2Caveat[];
};

const GOLD_BOND = /sovereign\s+gold|\bsgb\b/i;

/** The maturity year a bond's name states, or why none is read (exported for the known-answer tests). */
export const PERPETUAL = /perpetual|\bperp\b|\bat\s*-?\s*1\b|additional\s+tier\s*-?\s*(?:i|1)\b|\btier\s*-?\s*(?:i|1)\b/i;
export function maturityYearOf(name: string, fromYear: number): { year: number } | { why: string; perpetual?: true; callYear?: number | null } {
  if (PERPETUAL.test(name)) return { why: 'a perpetual bond: no maturity', perpetual: true };
  const call = /\bcall(?:able)?\b\D{0,12}(20\d\d)?/i.exec(name);
  if (call) return { why: 'the name gives a call date, not a maturity', callYear: call[1] ? Number(call[1]) : null };
  if (/\b(?:19|20)\d\d\s*[-/\u2013]\s*\d{2,4}\b/.test(name)) return { why: 'the name gives a range of years' };
  const years = [...new Set((name.match(/\b20\d\d\b/g) ?? []).map(Number))];
  if (years.length === 0) return { why: 'the name gives no year' };
  if (years.length > 1) return { why: 'the name gives more than one year' };
  if (years[0]! < fromYear) return { why: 'the year in the name is before the review' };
  return { year: years[0]! };
}

const isBond = (h: HoldingFact): boolean => h.product.kind === 'value' && h.product.v === 'BOND';
/** W-208 round 4: the bonds held directly that the test dates (gold bonds apart), for the debt page's maturity table. */
export const datableBondsOf = (facts: { holdings: readonly HoldingFact[] }): HoldingFact[] =>
  facts.holdings.filter((h) => isBond(h) && !(h.assetClass === 'Commodity' || GOLD_BOND.test(h.name)) && (val(h.valueCr) ?? 0) > 0);

export const CIO_F3: CioTest = {
  id: 'CIO-F3', version: 2, section: 'risk', family: 'debt',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const fromYear = Number(facts.asOf.slice(0, 4));
    const caveats: Stage2Caveat[] = [];
    const gold = facts.holdings.filter((h) => isBond(h) && (h.assetClass === 'Commodity' || GOLD_BOND.test(h.name)));
    if (gold.length > 0) caveats.push({ code: 'gold-bond-excluded', subjects: gold.map((h) => h.id), effect: 'excluded' });
    const bonds = facts.holdings.filter((h) => isBond(h) && !gold.includes(h) && (val(h.valueCr) ?? 0) > 0);
    if (bonds.length === 0) return { kind: 'missing', missing: [absent('holdings (bonds)', 'the scope holds no bond directly', 'NOT APPLICABLE')] };
    const by = new Map<number, number>();
    const undated: F3Figures['undated'] = [];
    const perpetual: F3Figures['perpetual'] = [];
    const calls: F3Figures['calls'] = [];
    const dated: HoldingFact[] = [];
    for (const h of bonds) {
      const r = maturityYearOf(h.name, fromYear);
      const cr = val(h.valueCr)!;
      if ('why' in r) {
        if (r.perpetual) { perpetual.push({ id: h.id, cr }); continue; }
        if (r.callYear !== undefined) calls.push({ id: h.id, cr, callYear: r.callYear });
        undated.push({ id: h.id, cr, reason: r.why });
        continue;
      }
      dated.push(h);
      by.set(r.year, clean((by.get(r.year) ?? 0) + cr));
    }
    const bondsCr = clean(bonds.reduce((t, h) => t + val(h.valueCr)!, 0));
    const datedCr = clean([...by.values()].reduce((t, x) => t + x, 0));
    if (perpetual.length > 0) caveats.push({ code: 'perpetual-no-maturity', subjects: perpetual.map((p) => p.id), effect: 'excluded' });
    if (calls.length > 0) caveats.push({ code: 'call-date-not-maturity', subjects: calls.map((c) => c.id), effect: 'excluded' });
    if (datedCr === 0) return { kind: 'missing', missing: [absent('holdings[].name (maturity year)', `no bond name gives one maturity year (${undated[0]?.reason ?? 'perpetual bonds only: no maturity'})`)] };
    if (undated.some((u) => u.reason === 'the name gives a range of years' || u.reason === 'the name gives more than one year')) {
      caveats.push({ code: 'name-ambiguous', subjects: undated.filter((u) => /range|more than one/.test(u.reason)).map((u) => u.id), effect: 'excluded' });
    }
    caveats.push({ code: 'maturity-from-name', subjects: dated.map((h) => h.id), effect: 'downgraded' });
    const ladder = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([year, cr]) => ({ year, cr, pctOfDated: clean((cr / datedCr) * 100) }));
    const topRow = [...ladder].sort((a, b) => b.cr - a.cr || a.year - b.year)[0]!;
    const coverage = datedCr / bondsCr;
    const figures: F3Figures = {
      bondsCr, datedCr, coverage: clean(coverage), ladder,
      top: { year: topRow.year, cr: topRow.cr, pctOfDated: topRow.pctOfDated, shareOfBook: clean(topRow.cr / book.cr), yearsAway: topRow.year - fromYear },
      undated, perpetual, perpetualCr: clean(perpetual.reduce((t, p) => t + p.cr, 0)), calls, caveats,
    };
    const d = STAGE2_DEFAULTS;
    if (topRow.pctOfDated < d.f3YearMinPctOfBonds) return { kind: 'silent', reason: `no year holds ${d.f3YearMinPctOfBonds}% of the bonds dated` };
    if ((topRow.cr / book.cr) * 100 < D030.materialityMinWeightPct) return { kind: 'silent', reason: `the largest maturity year is under ${D030.materialityMinWeightPct}% of the book` };
    const cls = evidenceClassOf({ coverage, asOfs: [], reviewAsOf: facts.asOf, proxies: ['maturity year read from the bond name'] });
    const inYear = dated.filter((h) => { const r = maturityYearOf(h.name, fromYear); return 'year' in r && r.year === topRow.year; });
    return {
      kind: 'findings', findings: [draft({
        subjects: inYear.map((h) => h.id), valueCr: topRow.cr, bookCr: book.cr, severity: shareSeverity(topRow.cr / book.cr), material: true, cls, coverage, figures,
        evidence: [derived(facts, 'f3.top.cr', topRow.cr, 'cr'), derived(facts, 'f3.top.pctOfDated', topRow.pctOfDated, 'pct', coverage), derived(facts, 'f3.top.year', topRow.year, 'count')],
        rows: { holdings: inYear.map((h) => holdingRow(h, book.cr)) },
      })],
    };
  },
};
