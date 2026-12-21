// Clauses of CIO-E3, money with no stated exit or locked long (W-227; stage 3, page 12 "Liquidity and cash flow"). The
// finding fires when the money with no stated exit, or a lock or maturity ending more than STAGE3_DEFAULTS.e3LockedYears
// years after the review, is at least e3LockedMinShare of the portfolio. Data only: nothing here speaks of the client's
// needs, which need the client's input. The view picks the finding's own figures (stage3/liquidity.ts E3Figures).

import type { InsightFinding } from '../../finding.ts';
import { addYears, type E3Figures } from '../../stage3/liquidity.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { date, fundName } from '../format.ts';
import { positive } from './views.ts';

export type E3View = {
  locked: number; sh: number; past: string; n: number; lw: string; top: string; topCr: number | null; np: number | null; coverage: number; names: string[];
};

export const e3View = (f: InsightFinding): E3View => {
  const x = f.figures as unknown as E3Figures;
  const ls = [...x.locked].sort((a, b) => b.cr - a.cr || (a.name < b.name ? -1 : 1));
  const top = ls[0] ? fundName(ls[0].name) : '';
  return {
    locked: x.lockedCr, sh: x.lockedShare, past: date(addYears(f.evidence[0]?.asOf ?? '', x.years)), n: ls.length, lw: ls.length === 1 ? 'holding' : 'holdings',
    top, topCr: ls[0] ? ls[0].cr : null, np: positive(x.notPlacedCr), coverage: x.coverage, names: top ? [top] : [],
  };
};

export const E3_CLAUSES: ClauseSet<E3View> = {
  testId: 'CIO-E3' as never, shape: 'share', view: e3View, names: (v) => v.names,
  headline: { kind: 'money', path: 'locked', label: 'with no stated exit or locked long' },
  claim: [
    { id: 'e3.c.locked', sentences: ['{money:locked}, {share:sh} of the portfolio, has no stated exit or a lock or maturity ending after {text:past}.'] },
    { id: 'e3.c.term', sentences: ['Under their own terms, {count:n} {text:lw} worth {money:locked}, {share:sh} of the portfolio, give no exit before {text:past}.'] },
  ],
  evidence: [
    { id: 'e3.e.top', fits: (v) => v.topCr !== null && v.n > 1, sentences: ['The largest of them is {name:top}, {money:topCr}.'] },
    { id: 'e3.e.one', fits: (v) => v.topCr !== null && v.n === 1, sentences: ['It is one holding, {name:top}.'] },
  ],
  notes: [
    { id: 'e3.n.np', fits: (v) => v.np !== null, sentences: ['A further {money:np} is not placed: its redemption terms are not on file.'] },
  ],
  moderate: [
    { id: 'e3.m.cover', sentences: ['The buckets cover {share:coverage} of the portfolio by value.'] },
  ],
  dataLimited: [
    { id: 'e3.d.np', fits: (v) => v.np !== null, sentences: ['With {money:np} not placed, the share is to be confirmed once those terms are on file.'] },
  ],
};

registerClauses(E3_CLAUSES);
