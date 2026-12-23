// CIO-G3 (new, W-208 stage 2): closed funds below cost after years. FRAMEWORK a: an AIF holding first bought at least three
// years before the review (FRAMEWORK; earlier, a value under cost is the J-curve of a closed fund drawing and investing its
// commitments) whose market value is below its invested value AND whose own XIRR is below zero. The XIRR is the test of
// the distributions: a closed fund that has paid money back can be worth less than was paid in and still have returned
// more than its cost, so value against cost alone is never the finding (FRAMEWORK, "could mislead"). A line without an
// XIRR is listed apart, data limited ("distributions not known"). The vintage is the first purchase's year, a proxy for the
// fund's own vintage (caveat noted). Not on a count: material only from D-030's 1% of the book.

// Round 2 (V-195): the finding of lines with no XIRR is data limited and never above watch.
import type { CioTest, DraftFinding, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { HoldingFact } from '../facts.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { detailOf } from '../exposure.ts';
import { daysBetween } from '../../observations/framework.ts';
import { absent, bookOf, clean, countMaterial, derived, holdingRow, shareSeverity, val } from '../shared.ts';

export type G3Line = { id: string; name: string; vintage: number; yearsHeld: number; valueCr: number; investedCr: number; shortfallCr: number; xirr: number | null };
export type G3Figures = { lines: G3Line[]; valueCr: number; investedCr: number; shortfallCr: number; aifCr: number; caveats: Stage2Caveat[] };

const CAT3 = /cat(?:egory)?\s*-?\s*iii|\blisted\b|long\s*short/i;

export const CIO_G3: CioTest = {
  id: 'CIO-G3', version: 2, section: 'return', family: 'alternates',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const aif = facts.holdings.filter((h) => h.product.kind === 'value' && h.product.v === 'AIF' && (val(h.valueCr) ?? 0) > 0);
    if (aif.length === 0) return { kind: 'silent', reason: 'the scope holds no AIF' };
    const d = STAGE2_DEFAULTS;
    const read: Array<{ h: HoldingFact; l: G3Line }> = [];
    for (const h of aif) {
      const r = det.d.holdings[h.id]?.returns;
      if (!r || r.purchaseDate.kind === 'missing' || r.investedCr.kind === 'missing') continue;
      const days = daysBetween(r.purchaseDate.v, facts.asOf);
      if (days === null) continue;
      const value = val(h.valueCr)!;
      const invested = r.investedCr.v;
      read.push({ h, l: { id: h.id, name: h.name, vintage: Number(r.purchaseDate.v.slice(0, 4)), yearsHeld: clean(days / 365.25), valueCr: value, investedCr: invested, shortfallCr: clean(invested - value), xirr: val(r.xirr) } });
    }
    if (read.length === 0) return { kind: 'missing', missing: [absent('detail.holdings[].returns', 'no AIF holding has both a purchase date and an invested value')] };
    const aged = read.filter((x) => x.l.yearsHeld >= d.g3MinYears && x.l.valueCr < x.l.investedCr);
    const sure = aged.filter((x) => x.l.xirr !== null && x.l.xirr < 0);
    const unsure = aged.filter((x) => x.l.xirr === null);
    const paidBack = aged.filter((x) => x.l.xirr !== null && x.l.xirr >= 0);
    const aifCr = clean(aif.reduce((t, h) => t + val(h.valueCr)!, 0));
    const make = (xs: typeof aged, cls: { cls: 'high' | 'moderate' | 'data-limited'; why: string[] }): DraftFinding => {
      const caveats: Stage2Caveat[] = [{ code: 'vintage-from-purchase', subjects: xs.map((x) => x.h.id), effect: 'noted' }];
      if (paidBack.length > 0) caveats.push({ code: 'distributions-in-xirr', subjects: paidBack.map((x) => x.h.id), effect: 'excluded' });
      const c3 = xs.filter((x) => CAT3.test(x.h.category ?? '') || CAT3.test(x.h.name));
      if (c3.length > 0) caveats.push({ code: 'cat3-open-ended', subjects: c3.map((x) => x.h.id), effect: 'noted' });
      const value = clean(xs.reduce((t, x) => t + x.l.valueCr, 0));
      const figures: G3Figures = {
        lines: xs.map((x) => x.l), valueCr: value, investedCr: clean(xs.reduce((t, x) => t + x.l.investedCr, 0)), shortfallCr: clean(xs.reduce((t, x) => t + x.l.shortfallCr, 0)), aifCr, caveats,
      };
      return draft({
        subjects: xs.map((x) => x.h.id), valueCr: value, bookCr: book.cr, severity: cls.cls === 'data-limited' ? 'watch' : shareSeverity(value / book.cr), material: countMaterial(value, book.cr), cls, coverage: cls.cls === 'data-limited' ? 0 : 1, figures,
        evidence: [derived(facts, 'g3.valueCr', value, 'cr'), derived(facts, 'g3.investedCr', figures.investedCr, 'cr'), derived(facts, 'g3.shortfallCr', figures.shortfallCr, 'cr'),
          ...xs.filter((x) => x.l.xirr !== null).map((x) => derived(facts, `g3.${x.h.id}.xirr`, x.l.xirr!, 'pct'))],
        rows: { holdings: xs.map((x) => holdingRow(x.h, book.cr)) },
      });
    };
    const findings: DraftFinding[] = [];
    if (sure.length > 0) findings.push(make(sure, evidenceClassOf({ coverage: 1, asOfs: [], reviewAsOf: facts.asOf, proxies: ['vintage from the first purchase'] })));
    if (unsure.length > 0) findings.push(make(unsure, { cls: 'data-limited', why: ['no XIRR: the distributions are not known'] }));
    if (findings.length === 0) return { kind: 'silent', reason: paidBack.length > 0 ? 'the AIF lines below cost after three years have a positive XIRR (money paid back)' : 'no AIF line held three years is below cost' };
    return { kind: 'findings', findings };
  },
};
