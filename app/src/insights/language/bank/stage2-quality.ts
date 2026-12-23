// Clauses of CIO-D3, return earned for the risk (W-208 round 3; the owner's part D, D237, D246, D252, D255). The reading is
// the fund's three-year alpha against its category (the MF Analysis universe's figure) and its downside capture; the
// sentences never give a fund a label of their own (the seven readings stay D2's), and they never call a fund good or bad
// from one metric: they state the two figures and what they show together. A positive is said on the eligible money; with
// the coverage short it is a neutral statement and says so. Views pick the finding's figures; the alpha gap in percent is
// printed in basis points (a unit change).

import type { InsightFinding } from '../../finding.ts';
import type { D3Figures, D3Row } from '../../tests/cio-d3.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { date, fundName } from '../format.ts';
import { caveatsOf, houseRupees, named, namesOf, STAGE2_LABELS } from './stage2-common.ts';
import { positive } from './views.ts';

type Fund = { name: string; cr: number; gap: number; dc: number };
type Nm = Array<{ nm: string }>;

export type D3View = {
  statement: D3Figures['statement']; one: boolean; many: boolean; n: number; top: Fund; funds: Nm;
  cr: number; shareElig: number; eligibleCr: number; readCr: number; coverage: number; short: boolean; shareRead: number;
  rupees: number | null; vs: string; asOf: string | null;
  idx: Nm | null; idxAre: string; narrow: Nm | null; narrowAre: string; young: Nm | null; youngCr: number | null; youngHas: string; hold: string;
  absolute: Nm | null; names: string[];
};

const verb = (xs: readonly unknown[] | null, one: string, many: string): string => (xs && xs.length === 1 ? one : many);

export const d3View = (f: InsightFinding): D3View => {
  const x = f.figures as unknown as D3Figures;
  const pick = x.statement === 'finding' ? 'not-paid' : 'earned';
  const rows: D3Row[] = x.rows.filter((r) => r.reading === pick).sort((a, b) => b.valueCr - a.valueCr || (a.fund < b.fund ? -1 : 1));
  const fund = (r: D3Row): Fund => ({ name: fundName(r.fund), cr: r.valueCr, gap: Math.abs(r.readAlpha) * 100, dc: r.downCapture });
  const cav = caveatsOf(f);
  const list = (code: Parameters<typeof cav.get>[0]): Nm | null => { const ks = cav.get(code); const ns = ks ? namesOf(f, ks) : []; return ns.length > 0 ? named(ns) : null; };
  const idx = list('index-not-read'); const narrow = list('not-diversified'); const young = list('young-fund-masked');
  const relative = rows.every((r) => r.categoryAlpha !== null);
  const fs = rows.map(fund);
  const cr = pick === 'not-paid' ? x.notPaidCr : x.earnedCr;
  return {
    statement: x.statement, one: fs.length === 1, many: fs.length > 1, n: fs.length, top: fs[0] ?? { name: '', cr: 0, gap: 0, dc: 0 }, funds: named(fs.map((r) => r.name)),
    cr, shareElig: pick === 'not-paid' ? x.notPaidShareOfEligible : x.earnedShareOfEligible, eligibleCr: x.eligibleCr, readCr: x.readCr, coverage: x.coverage,
    short: x.coverage < 0.995, shareRead: x.earnedShareOfRead, rupees: positive(x.rupeesPerYear) === null ? null : houseRupees(x.rupeesPerYear), vs: relative ? 'its category' : 'its benchmark',
    asOf: x.riskAsOf ? date(x.riskAsOf) : null,
    idx, idxAre: verb(idx, 'is an index fund and is', 'are index funds and are'), narrow, narrowAre: verb(narrow, 'is a sector, thematic or overseas fund, which a broad index does not measure, so it is left out', 'are sector, thematic or overseas funds, which a broad index does not measure, so they are left out'),
    young, youngCr: positive(x.unread.reduce((t, u) => t + u.valueCr, 0)), youngHas: verb(young, 'has no three-year risk record yet and is not counted either way', 'have no three-year risk record yet and are not counted either way'),
    hold: fs.length === 1 ? 'holds' : 'hold',
    absolute: relative ? null : named(fs.map((r) => r.name)),
    names: [...fs.map((r) => r.name), ...(idx ?? []).map((n) => n.nm), ...(narrow ?? []).map((n) => n.nm), ...(young ?? []).map((n) => n.nm)],
  };
};

const finding = (v: D3View): boolean => v.statement === 'finding';

export const D3_CLAUSES: ClauseSet<D3View> = {
  testId: 'CIO-D3', shape: 'pattern', view: d3View, names: (v) => v.names,
  headline: { kind: 'money', path: 'cr', label: 'in funds read on their risk' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'd3.c.less', fits: (v) => finding(v) && v.one, sentences: ['{name:top.name}, {money:top.cr}, has produced {bps:top.gap} a year less alpha than {text:vs} over three years while taking {sharepct:top.dc} of its benchmark\'s falls.'] },
    { id: 'd3.c.falls', fits: (v) => finding(v) && v.one, sentences: ['In falling markets {name:top.name} has gone down {sharepct:top.dc} as far as its benchmark, yet its three-year alpha trails {text:vs} by {bps:top.gap} a year.'] },
    { id: 'd3.c.notpaid', fits: (v) => finding(v) && v.one, sentences: ['Over three years the risk in {name:top.name}, {money:top.cr}, has not been paid: alpha {bps:top.gap} a year behind {text:vs}, with {sharepct:top.dc} of the benchmark\'s falls taken.'] },
    { id: 'd3.c.many', fits: (v) => finding(v) && v.many, sentences: ['{list:funds:nm} trail {text:vs} on three-year alpha while taking at least their benchmarks\' falls, {money:cr} or {share:shareElig} of the money in actively managed diversified equity funds.'] },
    { id: 'd3.c.pattern', fits: (v) => finding(v) && v.many, sentences: ['{money:cr}, {share:shareElig} of the actively managed diversified equity money, sits in {count:n} funds whose three-year alpha is behind {text:vs} and whose downside is the benchmark\'s or worse: {list:funds:nm}.'] },
    { id: 'd3.c.pos', fits: (v) => v.statement === 'positive', sentences: ['{list:funds:nm} {text:hold} {share:shareElig} of the {money:eligibleCr} in actively managed diversified equity funds, ahead of their categories on three-year alpha while falling less than their benchmarks.'] },
    { id: 'd3.c.pos2', fits: (v) => v.statement === 'positive', sentences: ['On three-year risk records, {share:shareElig} of the actively managed diversified equity money, {money:cr}, is in funds ahead of their categories on alpha and lower on downside: {list:funds:nm}.'] },
    { id: 'd3.c.neutral', fits: (v) => v.statement === 'neutral', sentences: ['Funds ahead of their categories on three-year alpha with lower downside hold {share:shareRead} of the {money:readCr} read, but the risk records cover {share:coverage} of the {money:eligibleCr} eligible, so no verdict is drawn.'] },
    { id: 'd3.c.neutral2', fits: (v) => v.statement === 'neutral', sentences: ['On the {money:readCr} with a three-year risk record, {share:shareRead} is in funds ahead of their categories with less downside; the records cover {share:coverage} of the eligible {money:eligibleCr}, too little for a verdict on the equity funds.'] },
  ],
  evidence: [
    { id: 'd3.e.rupees', fits: (v) => finding(v) && v.rupees !== null, sentences: ['On today\'s value the shortfall in alpha comes to about {inr:rupees} a year[, read on the risk records as of {text:asOf}].'] },
    { id: 'd3.e.cost', fits: (v) => finding(v) && v.rupees !== null, sentences: ['At today\'s value that alpha gap is worth about {inr:rupees} a year[, on the three-year records as of {text:asOf}].'] },
  ],
  notes: [
    { id: 'd3.n.cover', fits: (v) => v.statement !== 'neutral' && v.short, sentences: ['The three-year records cover {share:coverage} of the {money:eligibleCr} in eligible funds[, as of {text:asOf}].'] },
    { id: 'd3.n.idx', fits: (v) => v.idx !== null, sentences: ['{list:idx:nm} {text:idxAre} not read here: an index fund\'s alpha below zero is its cost.'] },
    { id: 'd3.n.narrow', fits: (v) => v.narrow !== null, sentences: ['{list:narrow:nm} {text:narrowAre}.'] },
    { id: 'd3.n.young', fits: (v) => v.young !== null, sentences: ['{list:young:nm}[, {money:youngCr},] {text:youngHas}.'] },
    { id: 'd3.n.abs', fits: (v) => v.absolute !== null, sentences: ['No category figure is on file for {list:absolute:nm}, so alpha is read against the benchmark.'] },
    { id: 'd3.n.approx', fits: (v) => finding(v) && v.rupees !== null, sentences: ['The rupee figure applies a three-year annual alpha to the {money:cr} held today and is approximate.'] },
  ],
  implication: [
    { id: 'd3.i.cost', fits: (v) => finding(v) && v.one, sentences: ['On {share:shareElig} of the actively managed diversified equity money, active risk has cost return over the period read rather than added it.'] },
    { id: 'd3.i.many', fits: (v) => finding(v) && v.many, sentences: ['For the {money:cr} in these funds, active risk has cost return over the period read rather than added it.'] },
    { id: 'd3.i.pos', fits: (v) => v.statement === 'positive', sentences: ['Across the {money:readCr} read, no fund trails its category while taking its benchmark\'s full falls.'] },
  ],
  discussion: [
    { id: 'd3.q.role', fits: (v) => finding(v) && v.one, sentences: ['Is the role {name:top.name} was chosen for visible in its three-year record?'] },
    { id: 'd3.q.roles', fits: (v) => finding(v) && v.many, sentences: ['Are the roles of {list:funds:nm} visible in their three-year records?'] },
  ],
  dataLimited: [
    { id: 'd3.d.cover', sentences: ['Only {share:coverage} of the {money:eligibleCr} in eligible funds has a three-year risk record, so this reading is to be confirmed.'] },
  ],
};

/** Every stage-2 caveat code of D3 and the phrasing that voices it (a test checks each is registered). */
export const D3_CAVEAT_CLAUSES = {
  'window-three-years': 'd3.e.rupees', 'index-not-read': 'd3.n.idx', 'not-diversified': 'd3.n.narrow', 'young-fund-masked': 'd3.n.young',
  'alpha-not-category-relative': 'd3.n.abs', 'alpha-is-approximate': 'd3.n.approx',
} as const;

STAGE2_LABELS['CIO-D3'] = {
  asOf: (f) => (f.figures as unknown as D3Figures).riskAsOf,
  figures: {
    eligibleCr: { label: 'Money in actively managed diversified equity funds of 2% of the portfolio or more', base: 'the portfolio', source: 'holdings report', kind: 'money' },
    readCr: { label: 'Of it, money with a three-year risk record', base: 'the eligible money', source: 'MF Analysis risk records', kind: 'money' },
    notPaidCr: { label: 'Money in funds behind their category on alpha with full downside', base: 'the eligible money', source: 'MF Analysis risk records', kind: 'money' },
    notPaidShareOfEligible: { label: 'Share of the eligible money in those funds', base: 'the eligible money', source: 'MF Analysis risk records', kind: 'share' },
    rupeesPerYear: { label: 'Alpha shortfall in rupees a year, approximate', base: 'today\'s value of those funds', source: 'MF Analysis risk records', kind: 'inr' },
    earnedCr: { label: 'Money in funds ahead of their category with lower downside', base: 'the eligible money', source: 'MF Analysis risk records', kind: 'money' },
    earnedShareOfEligible: { label: 'Share of the eligible money in those funds', base: 'the eligible money', source: 'MF Analysis risk records', kind: 'share' },
    earnedShareOfRead: { label: 'Share of the money read in those funds', base: 'the money with a risk record', source: 'MF Analysis risk records', kind: 'share' },
  },
  perSubject: [
    { suffix: 'readAlpha', label: (n) => `${n}: three-year alpha against its category`, base: 'the category\'s funds on average', source: 'MF Analysis risk records', kind: 'pctToBps' },
    { suffix: 'downCapture', label: (n) => `${n}: share of the benchmark's falls taken`, base: 'the benchmark', source: 'MF Analysis risk records', kind: 'sharepct' },
  ],
};

registerClauses(D3_CLAUSES);
