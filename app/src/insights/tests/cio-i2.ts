// CIO-I2 (new, W-208 stage 2): rate sensitivity. FRAMEWORK a: the weighted modified duration of the debt funds (the debt
// look-through's DebtAverage, the figure the IPS "Interest Rate Risk" row prints) read against that row's band; relevant
// only when the duration is above the band's upper bound (the IPS table's rule: judged on the value as printed, two
// decimals). The size: a parallel rise of 100 basis points cuts about duration x 1% off the debt the average rests on
// (first order, no convexity), in Crore and as a share of the book. Could mislead (FRAMEWORK, "yield curve shape"): the
// move is a parallel shift (caveat noted); bonds held directly carry no duration figure, so they are not in the average and
// not in the loss (caveat noted, their value listed).
// Round 2 (D252): severity follows the SIZE OF THE BREACH: the years beyond the band and the first-order loss on the excess
// duration (base x excess / 100), in rupees and as a share of the book. Attention only from 0.25 years beyond the band with
// that loss at the attention floor (Rs 10 lakh or 10 bp of the book); else watch (3.01 against 0 to 3 is watch). Coverage
// counts the debt funds with no duration figure as not looked through (the DebtAverage's own coverage x the look-through
// share), and the figures state the share of the debt funds' exposure the duration covers. Liquid and overnight funds are
// pure debt funds of the average at their own duration (engine/lookthrough/debt.ts debtAverages).

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { draft } from '../draft.ts';
import { detailOf, ipsRowOf } from '../exposure.ts';
import { absent, asOfOf, bookOf, clean, derived, missingFact, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';

export type I2Figures = {
  years: number; bandMax: number; band: string; profile: string | null;
  /** The debt the average rests on, Crore; the loss for +100 bp on it, Crore; that loss as a share of the book, percent. */
  baseCr: number; lossCr: number; lossPctOfDebtBase: number; lossPctOfBook: number;
  lookedThrough: number; fundsWith: number; fundsWithout: number;
  /** The share (0 to 1) of the debt funds' exposure with a duration figure, and the coverage the class reads. */
  durationShareOfDebtFunds: number; coverage: number;
  /** Years beyond the band's upper bound; the first-order loss on that excess for +100 bp, Crore, rupees and share of the book. */
  excessYears: number; excessLossCr: number; excessLossRupees: number; excessLossPctOfBook: number;
  /** Round 3 (D255): a breach under the 0.25-year floor is supporting information (material false), never a finding of its
   * own: a page lists it beside the debt items, not as one. */
  supportingOnly: boolean;
  directBondsCr: number;
  caveats: Stage2Caveat[];
};

export const CIO_I2: CioTest = {
  id: 'CIO-I2', version: 3, section: 'risk', family: 'debt',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    if (s2.duration.kind === 'missing') return { kind: 'missing', missing: [missingFact('stage2.duration', s2.duration)] };
    const det = detailOf(facts);
    if ('missing' in det) return { kind: 'missing', missing: [det.missing] };
    const row = ipsRowOf(det.d, 'modDur');
    if (!row) return { kind: 'missing', missing: [absent('detail.ips (modDur)', 'no IPS profile row for the modified duration')] };
    const du = s2.duration.v;
    const directBonds = facts.holdings.filter((h) => h.product.kind === 'value' && h.product.v === 'BOND' && h.assetClass !== 'Commodity');
    const directBondsCr = clean(directBonds.reduce((t, h) => t + (val(h.valueCr) ?? 0), 0));
    const caveats: Stage2Caveat[] = [{ code: 'parallel-shift', subjects: ['book:debt'], effect: 'noted' }];
    if (directBondsCr > 0) caveats.push({ code: 'direct-bonds-no-duration', subjects: directBonds.map((h) => h.id), effect: 'excluded' });
    const lossCr = clean((du.baseCr * du.years) / 100);
    const excess = clean(Math.max(0, du.years - row.max));
    const excessLossCr = clean((du.baseCr * excess) / 100);
    const coverage = clean(du.coverageOfDebtFunds * du.lookedThrough);
    if (du.fundsWithout > 0) caveats.push({ code: 'duration-not-on-file', subjects: ['book:debt'], effect: 'downgraded' });
    const figures: I2Figures = {
      years: du.years, bandMax: row.max, band: row.band, profile: det.d.profile.kind === 'value' ? det.d.profile.v.profile : null,
      baseCr: du.baseCr, lossCr, lossPctOfDebtBase: clean(du.years), lossPctOfBook: clean((lossCr / book.cr) * 100),
      lookedThrough: du.lookedThrough, fundsWith: du.fundsWith, fundsWithout: du.fundsWithout, durationShareOfDebtFunds: du.coverageOfDebtFunds, coverage,
      excessYears: excess, excessLossCr, excessLossRupees: clean(excessLossCr * RUPEES_PER_CR), excessLossPctOfBook: clean((excessLossCr / book.cr) * 100), supportingOnly: excess < STAGE2_DEFAULTS.i2BreachFloorYears, directBondsCr, caveats,
    };
    if (!(Number(du.years.toFixed(2)) > row.max)) return { kind: 'silent', reason: `the modified duration ${du.years.toFixed(2)} years is inside the profile's band ${row.band}` };
    const cls = evidenceClassOf({ coverage, asOfs: [asOfOf(s2.duration, facts.asOf)], reviewAsOf: facts.asOf });
    return {
      kind: 'findings', findings: [draft({
        subjects: ['book:debt'], valueCr: du.baseCr, bookCr: book.cr, severity: excess >= STAGE2_DEFAULTS.i2BreachFloorYears && rupeeTest(figures.excessLossRupees, book.cr).severity === 'attention' ? 'attention' : 'watch', material: !figures.supportingOnly, cls, coverage, figures,
        evidence: [derived(facts, 'i2.years', du.years, 'years'), derived(facts, 'i2.bandMax', row.max, 'years'), derived(facts, 'i2.lossCr', lossCr, 'cr', coverage), derived(facts, 'i2.lossPctOfBook', figures.lossPctOfBook, 'pct'),
          derived(facts, 'i2.excessYears', excess, 'years'), derived(facts, 'i2.excessLossCr', excessLossCr, 'cr'), derived(facts, 'i2.durationShareOfDebtFunds', du.coverageOfDebtFunds, 'ratio')],
      })],
    };
  },
};
