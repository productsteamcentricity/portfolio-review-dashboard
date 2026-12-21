// CIO-X4 (new, W-208 stage 2; round 2, D252): the tax cost of acting on a finding that implies a sale. FRAMEWORK a: for the
// lines the sale-implying findings name (CIO-D1 persistent laggards, CIO-C3 large lines behind their benchmark, CIO-D3 risk
// not paid), the unrealised gain by tax term from the tax lots (engine/tax/lots.ts over the IRR file's flows, the port of
// the current page's TAXATION section), each LOT RECORD priced under its own I-21 row (a fund bought on both sides of
// 1 Apr 2023 has two). Two figures, each saying what it assumes:
//   - upperTax, a true upper bound: special-rate gains at their rate with the year's surcharge on such gains (the cap where
//     the year caps every capital-gains category) and cess; every gain without a flat rate (the investor's slab, a
//     pass-through AIF) at the highest slab rate (STAGE2_DEFAULTS.x4TopSlabRate) with the year's highest surcharge over both
//     regimes and cess. No exemption and no set-off are applied (both would only lower it).
//   - lowerTax: the special-rate gains at their base rate plus cess only: no surcharge (income under the surcharge
//     threshold), no exemption and no set-off applied, and the slab-rate gains left out (their tax is unknown below the top).
//     Round 3 (D255): it is NOT a floor and is never presented as one; its name travels in the figures (lowerTaxIs); the
//     headline is the upper bound, read "up to". The surcharge cap applies to capital-gains rows only: a flat row of another
//     kind (Crypto) bears the year's uncapped maximum.
// Losses on the named lines are listed beside it as available set-off, never netted. A Category III AIF's gain is taxed at
// the fund: listed, no investor tax. The year's rules are named (fy). It is a ONE-OFF cost: graded on the upper bound
// against one-off floors (rupees and a share of the value sold), never the annual-cost floors. Could mislead (FRAMEWORK,
// "lots unknown"): a holding the lots do not split has its gain in neither figure; it is listed and lowers the coverage.

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf, runTests } from '../finding.ts';
import type { ObservationSeverity } from '../../model/observation.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { CIO_C3 } from './cio-c3.ts';
import { CIO_D1 } from './cio-d1.ts';
import { CIO_D3 } from './cio-d3.ts';
import { absent, bookOf, clean, derived, holdingRow, missingFact, RUPEES_PER_CR, val } from '../shared.ts';

/** The tests whose findings name lines to review for a sale. */
export const SALE_IMPLYING = [CIO_D1, CIO_C3, CIO_D3] as const;

/** What the lower figure is (D255): never a floor. */
export const X4_LOWER_IS = 'base rates plus cess, before exemption and set-off, slab gains not included' as const;

export type X4Figures = {
  /** The named lines by the test that named them. */
  named: Array<{ testId: string; subjects: string[] }>;
  holdings: number; valueCr: number;
  /** The rules' year: start year of the financial year (2026 = FY 2026-27), and the rates used. */
  fy: number; cess: number; flatSurcharge: number; flatSurchargeCapped: boolean; slabRate: number; slabSurcharge: number; slabSurchargeRegime: string | null;
  /** Gains in rupees: at a flat (special) rate; without a flat rate (priced at the highest slab rate); at fund level. */
  specialGain: number; slabGain: number; fundLevelGain: number;
  /** Losses on the named lines: the set-off available, not netted. */
  lossesAvailable: number;
  upperTax: number; lowerTax: number;
  /** The headline is the upper bound ("up to"); the lower figure's name, word for word (D255). */
  headline: 'upperTax'; lowerTaxIs: typeof X4_LOWER_IS;
  /** The upper bound as a share of the value of the named lines. */
  upperShareOfValue: number;
  unsplitGain: number; unsplitCr: number; noLotsCr: number;
  coverage: number;
  caveats: Stage2Caveat[];
};

export const CIO_X4: CioTest = {
  id: 'CIO-X4', version: 3, section: 'cost', family: 'tax',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    if (s2.tax.kind === 'missing') return { kind: 'missing', missing: [missingFact('stage2.tax', s2.tax)] };
    const yr = s2.tax.v.year;
    if (yr.ratesMissing) return { kind: 'missing', missing: [absent('stage2.tax.year', yr.ratesMissing)] };
    if (yr.cess === null || yr.flatSurchargeMax === null || yr.slabSurchargeMax === null) {
      return { kind: 'missing', missing: [absent('stage2.tax.year', `the tax rules give no cess or surcharge for the financial year starting ${yr.fy}`)] };
    }
    const named: X4Figures['named'] = [];
    for (const r of runTests(SALE_IMPLYING, facts)) {
      if (r.kind !== 'fired') continue;
      // a positive, or D3's neutral statement on the funds it reads as "earned", names no line to sell
      const sells = r.findings.filter((f) => f.severity !== 'positive' && (f.figures as { statement?: string }).statement !== 'neutral');
      const subjects = [...new Set(sells.flatMap((f) => f.subjects))].sort();
      if (subjects.length > 0) named.push({ testId: r.testId, subjects });
    }
    if (named.length === 0) return { kind: 'silent', reason: 'no finding implies a sale (CIO-D1, CIO-C3 and CIO-D3 name no line)' };
    const ids = new Set<string>();
    for (const s of named.flatMap((n) => n.subjects)) {
      if (s.startsWith('holding:')) ids.add(s.slice('holding:'.length));
      else for (const h of facts.holdings) if (h.fundKey === s || h.id === s) ids.add(h.id);
    }
    const d = STAGE2_DEFAULTS;
    const flatMult = (1 + yr.flatSurchargeMax) * (1 + yr.cess);
    const otherFlatMult = (1 + (yr.uncappedSurchargeMax ?? yr.slabSurchargeMax)) * (1 + yr.cess);
    const slabMult = d.x4TopSlabRate * (1 + yr.slabSurchargeMax) * (1 + yr.cess);
    const hs = facts.holdings.filter((h) => ids.has(h.id) && val(h.valueCr) !== null);
    let special = 0, slab = 0, fundLevel = 0, losses = 0, upper = 0, lower = 0, unsplit = 0, unsplitCr = 0, noLotsCr = 0, knownCr = 0;
    const unsplitIds: string[] = [];
    for (const h of hs) {
      const t = s2.tax.v.holdings[h.id];
      const cr = val(h.valueCr)!;
      if (!t || t.kind === 'missing') { noLotsCr += cr; unsplitIds.push(h.id); continue; }
      let known = true;
      for (const p of t.v.parts) {
        if (p.unclassifiedGain !== null && p.unclassifiedGain !== 0) unsplit += p.unclassifiedGain;
        if (p.ltGain === null || p.stGain === null) { known = false; continue; }
        for (const [g, rate] of [[p.ltGain, p.ltRate], [p.stGain, p.stRate]] as const) {
          if (g < 0) { losses += g; continue; }
          if (g === 0) continue;
          if (p.fundLevel) { fundLevel += g; continue; }
          if (rate === null) { slab += g; upper += g * slabMult; continue; }
          special += g; upper += g * rate * (p.capitalGains ? flatMult : otherFlatMult); lower += g * rate * (1 + yr.cess);
        }
      }
      if (known) knownCr += cr; else { unsplitCr += cr; unsplitIds.push(h.id); }
    }
    const valueCr = clean(hs.reduce((t, h) => t + val(h.valueCr)!, 0));
    const caveats: Stage2Caveat[] = [{ code: 'exemption-not-applied', subjects: ['book'], effect: 'noted' }];
    if (slab > 0) caveats.push({ code: 'slab-rate-not-on-file', subjects: hs.map((h) => h.id), effect: 'noted' });
    if (unsplitIds.length > 0 || unsplit !== 0) caveats.push({ code: 'lots-not-split', subjects: unsplitIds, effect: 'downgraded' });
    const coverage = valueCr > 0 ? knownCr / valueCr : 0;
    const valueRupees = valueCr * RUPEES_PER_CR;
    const figures: X4Figures = {
      named, holdings: hs.length, valueCr, fy: yr.fy, cess: yr.cess, flatSurcharge: yr.flatSurchargeMax, flatSurchargeCapped: yr.flatSurchargeCapped,
      slabRate: d.x4TopSlabRate, slabSurcharge: yr.slabSurchargeMax, slabSurchargeRegime: yr.slabSurchargeRegime,
      specialGain: clean(special), slabGain: clean(slab), fundLevelGain: clean(fundLevel), lossesAvailable: clean(losses),
      upperTax: clean(upper), lowerTax: clean(lower), headline: 'upperTax', lowerTaxIs: X4_LOWER_IS, upperShareOfValue: valueRupees > 0 ? clean(upper / valueRupees) : 0,
      unsplitGain: clean(unsplit), unsplitCr: clean(unsplitCr), noLotsCr: clean(noLotsCr), coverage: clean(coverage), caveats,
    };
    const cls = evidenceClassOf({ coverage, asOfs: [], reviewAsOf: facts.asOf, proxies: ['a range: no exemption or set-off applied', ...(slab > 0 ? ['the gains without a flat rate priced at the highest slab rate'] : [])] });
    const material = upper >= d.x4MinRupees && figures.upperShareOfValue >= d.x4MinShareOfValue;
    const severity: ObservationSeverity = upper >= d.x4AttentionRupees && figures.upperShareOfValue >= d.x4AttentionShareOfValue ? 'attention' : 'watch';
    return {
      kind: 'findings', findings: [draft({
        subjects: hs.map((h) => h.id), valueCr, bookCr: book.cr, severity, material, cls, coverage, figures,
        evidence: [derived(facts, 'x4.upperTax', figures.upperTax, 'inr', coverage), derived(facts, 'x4.lowerTax', figures.lowerTax, 'inr', coverage),
          derived(facts, 'x4.slabGain', figures.slabGain, 'inr'), derived(facts, 'x4.lossesAvailable', figures.lossesAvailable, 'inr'),
          derived(facts, 'x4.valueCr', valueCr, 'cr'), derived(facts, 'x4.fy', yr.fy, 'count')],
        rows: { holdings: hs.map((h) => holdingRow(h, book.cr)) },
      })],
    };
  },
};
