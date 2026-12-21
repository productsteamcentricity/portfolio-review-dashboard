// Clauses of CIO-H3, the second layer of fees in a fund of funds (W-208 round 3). What is on file is the fund of funds' own
// ratio at the plan held; the ratios of the schemes beneath it are not, so the finding is always to be confirmed and says
// which input is missing and on how much money. The own layer is already in the portfolio's disclosed cost (CIO-H2 and the
// cost row): it is never added again, and the sentences say so.

import type { InsightFinding } from '../../finding.ts';
import type { H3Figures } from '../../tests/cio-h3.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { fundName } from '../format.ts';
import { caveatsOf, houseRupees, named, STAGE2_LABELS } from './stage2-common.ts';
import { positive } from './views.ts';

type Nm = Array<{ nm: string }>;
export type H3View = {
  one: boolean; many: boolean; n: number; top: string; funds: Nm; fof: number; own: number | null; bp: number | null; priced: number | null;
  unpriced: number | null; inH2: boolean; names: string[]; allPriced: boolean; sh: number;
};

export const h3View = (f: InsightFinding): H3View => {
  const x = f.figures as unknown as H3Figures;
  const fs = [...x.funds].sort((a, b) => b.valueCr - a.valueCr || (a.fund < b.fund ? -1 : 1)).map((r) => fundName(r.fund));
  return {
    one: fs.length === 1, many: fs.length > 1, n: fs.length, top: fs[0] ?? '', funds: named(fs), fof: x.fofCr,
    // W-208 round 4 (D257 3c): a small rupee figure is printed rounded, after "about"
    own: positive(x.ownLayerRupeesPerYear) === null ? null : houseRupees(x.ownLayerRupeesPerYear), bp: x.ownLayerBp, priced: positive(x.ownPricedCr), unpriced: positive(x.ownUnpricedCr),
    inH2: caveatsOf(f).has('own-layer-in-h2'), names: fs, allPriced: !(x.ownUnpricedCr > 0), sh: f.affectedShare,
  };
};

// W-208 round 4 (D257 3b, 3d): a fund is named once in an item (then "it", "them", "the two funds"); what is not on file is
// said plainly, with what is to be confirmed.
export const H3_CLAUSES: ClauseSet<H3View> = {
  testId: 'CIO-H3', shape: 'cost', view: h3View, names: (v) => v.names,
  headline: { kind: 'money', path: 'fof', label: 'in funds of funds' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'h3.c.one', fits: (v) => v.one, sentences: ['{name:top}, {money:fof}, is a fund of funds: it charges its own expense ratio and, inside it, carries the ratios of the schemes it holds.'] },
    { id: 'h3.c.layer', fits: (v) => v.one, sentences: ['The {money:fof} in {name:top} pays two layers of fund cost, its own ratio and that of the schemes beneath it.'] },
    { id: 'h3.c.many', fits: (v) => v.many, sentences: ['{money:fof} sits in {count:n} funds of funds, {list:funds:nm}, each carrying the fees of the schemes it holds inside its own.'] },
    { id: 'h3.c.through', fits: (v) => v.many, sentences: ['Through {list:funds:nm}, {money:fof} of the portfolio pays two layers of fund cost.'] },
  ],
  evidence: [
    { id: 'h3.e.own', fits: (v) => v.own !== null && v.allPriced && v.many, sentences: ['Their own layer is about {inr:own} a year[, {bps:bp} on their value], at the plan each holds.'] },
    { id: 'h3.e.own1', fits: (v) => v.own !== null && v.allPriced && v.one, sentences: ['Its own layer, about {inr:own} a year[, {bps:bp} on its value], is already in the portfolio\'s disclosed cost.'] },
    { id: 'h3.e.ownpart', fits: (v) => v.own !== null && !v.allPriced, sentences: ['The own layer is about {inr:own} a year[, {bps:bp} on the {money:priced} whose plan is on file]; the plan of the rest is not on file.'] },
    { id: 'h3.e.unpriced', fits: (v) => v.own === null && v.unpriced !== null, sentences: ['The plan held is not on file for {share:sh} of the portfolio in these funds, so their own expense ratio is not known yet either.'] },
  ],
  notes: [
    { id: 'h3.n.inh2', fits: (v) => v.inH2 && v.many && !(v.own !== null && v.allPriced && v.one), sentences: ['The own layers of the {count:n} funds are already in the portfolio\'s disclosed cost and are not added again.'] },
  ],
  implication: [
    { id: 'h3.i.more', fits: (v) => v.many, sentences: ['What the {count:n} funds cost in all is more than their own ratios show, by an amount the files do not give.'] },
  ],
  dataLimited: [
    { id: 'h3.d.under', fits: (v) => v.many, sentences: ['The expense ratios of the schemes they hold are not on file, so the full cost of this {share:sh} of the portfolio is to be confirmed.'] },
    { id: 'h3.d.under1', fits: (v) => v.one, sentences: ['The expense ratios of the schemes it holds are not on file, so the full cost of this {share:sh} of the portfolio is to be confirmed.'] },
    { id: 'h3.d.under2', fits: (v) => v.many, sentences: ['The second layer, the expense ratios of the schemes inside, is not on file: for this {share:sh} of the portfolio the full cost is to be confirmed.'] },
  ],
};

export const H3_CAVEAT_CLAUSES = { 'own-layer-in-h2': 'h3.n.inh2', 'underlying-fee-not-on-file': 'h3.d.under' } as const;

STAGE2_LABELS['CIO-H3'] = {
  figures: {
    fofCr: { label: 'Money in funds of funds of 1% of the portfolio or more', base: 'the portfolio', source: 'holdings report', kind: 'money' },
    ownLayerRupeesPerYear: { label: 'Their own expense ratio in rupees a year', base: 'the holdings with a plan and ratio on file', source: 'Expense Ratio file', kind: 'inr' },
  },
};

registerClauses(H3_CLAUSES);
