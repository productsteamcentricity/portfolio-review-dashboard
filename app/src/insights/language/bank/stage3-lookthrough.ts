// Clauses of CIO-B7, a hidden concentration (W-227; stage 3, page 3 "Economic look-through"). A company of at least
// STAGE3_DEFAULTS.b7CompanyMinShare of the portfolio, or a sector at the profile's single-sector limit of the equity net of
// hedges, that reaches the client mostly through actively managed products, where CIO-B1 and CIO-B3 have not already made it
// an item. The view picks the finding's own figures (stage3/lookthrough.ts B7Figures); nothing is computed here.
//
// The words "looked through" are an inference marker of the house (lint.ts INFERENCE_MARKERS): a finding of high evidence
// never carries them, so its sentences say "held through the funds"; the moderate marker names the share looked through, and
// a data-limited finding says what would settle it.

import type { InsightFinding } from '../../finding.ts';
import type { B7Figures } from '../../stage3/lookthrough.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { positive } from './views.ts';

export type B7View = {
  company: boolean; sector: boolean; label: string; cr: number; pctP: number; pctE: number; active: number; products: number; pw: string;
  direct: number | null; floor: number; nl: number | null; names: string[];
  /** W-229: the sector floor is the profile's own limit (else B3's FRAMEWORK figure, with no profile chosen). */
  profile: boolean;
};

export const b7View = (f: InsightFinding): B7View => {
  const x = f.figures as unknown as B7Figures;
  return {
    company: x.kind === 'company', sector: x.kind === 'sector', label: x.subject.label, cr: x.cr, pctP: x.pctOfPortfolio, pctE: x.pctOfEquity, active: x.activeShare,
    products: x.products, pw: x.products === 1 ? 'product' : 'products', direct: positive(x.directCr), floor: x.floor.pct, nl: positive(x.notLookedThroughCr), names: [x.subject.label],
    profile: x.floor.from === 'the profile\'s single-sector limit',
  };
};

export const B7_CLAUSES: ClauseSet<B7View> = {
  testId: 'CIO-B7' as never, shape: 'share', view: b7View, names: (v) => v.names,
  headline: { kind: 'money', path: 'cr', label: 'held through the funds' },
  claim: [
    // KI-562: a sector's share prints beside the limit it is above, on the verdict's side (format.ts sharePctBeside)
    { id: 'b7.c.co', fits: (v) => v.company, sentences: ['{name:label} is {sharepct:pctP} of the portfolio, {money:cr}, and {share:active} of it is held through actively managed funds rather than in the client\'s own name.'] },
    { id: 'b7.c.co2', fits: (v) => v.company, sentences: ['Through actively managed funds the portfolio owns {money:cr} of {name:label}, {sharepct:pctP} of the portfolio, with {share:active} of it in their hands.'] },
    { id: 'b7.c.sec', fits: (v) => v.sector, sentences: ['{name:label} is {sharepct:pctE:floor} of the equity net of hedges, {money:cr}, and {share:active} of it is held through actively managed funds.'] },
    { id: 'b7.c.sec2', fits: (v) => v.sector, sentences: ['Actively managed funds carry {share:active} of the {money:cr} in {name:label}, {sharepct:pctE:floor} of the equity net of hedges.'] },
  ],
  evidence: [
    { id: 'b7.e.via', fits: (v) => v.direct !== null, sentences: ['It reaches the portfolio through {count:products} {text:pw}, {money:direct} of it held directly.'] },
    { id: 'b7.e.via0', fits: (v) => v.direct === null && v.company, sentences: ['None of it is held directly: it arrives through {count:products} {text:pw}.'] },
    { id: 'b7.e.floor', fits: (v) => v.direct === null && v.sector && v.profile, sentences: ['The profile\'s limit for one sector is {sharepct:floor} of the equity, and {count:products} {text:pw} carry it.'] },
    // W-229: with no profile chosen the limit is the framework's figure, not the profile's
    { id: 'b7.e.floor0', fits: (v) => v.direct === null && v.sector && !v.profile, sentences: ['The limit for one sector is {sharepct:floor} of the equity, with no profile chosen, and {count:products} {text:pw} carry it.'] },
  ],
  notes: [
    { id: 'b7.n.nolist', guard: 'not-looked-through', fits: (v) => v.nl !== null, sentences: ['{money:nl} of equity with no holdings statement is not counted in it.'] },
  ],
  implication: [
    // W-229 (W7): by count; a single product's statement does show it, so there is no such sentence
    { id: 'b7.i.two', fits: (v) => v.products === 2, sentences: ['Neither of the {count:products} statements shows it at this size: the figure is the sum of the funds\' own weights.'] },
    { id: 'b7.i.sum', fits: (v) => v.products > 2, sentences: ['None of the {count:products} statements shows it at this size: the figure is the sum of the funds\' own weights.'] },
  ],
  moderate: [
    { id: 'b7.m.cover', sentences: ['The figure is on the {share:coverage} of equity looked through.'] },
  ],
  dataLimited: [
    { id: 'b7.d.cover', sentences: ['With {share:coverage} of the equity looked through, the size of {name:label} is to be confirmed once the rest has a company list.'] },
  ],
};

registerClauses(B7_CLAUSES);
