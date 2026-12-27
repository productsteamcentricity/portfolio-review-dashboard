// Clauses of the debt findings of stage 2 (W-208 round 3): CIO-F2 (credit quality of the debt held through funds), CIO-F3
// (one maturity year among the bonds held directly) and CIO-I2 (modified duration against the IPS profile's band). Each
// sentence states the figure, its base and what it shows; none calls the debt safe or risky beyond its evidence. Years of
// duration print with two decimals (stage2-common years2): 3.05 against 3.00 must not read as 3.0 against 3.0.

import type { InsightFinding } from '../../finding.ts';
import type { F2Figures } from '../../tests/cio-f2.ts';
import type { F3Figures } from '../../tests/cio-f3.ts';
import type { I2Figures } from '../../tests/cio-i2.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { caveatsOf, houseCr, STAGE2_LABELS, years2 } from './stage2-common.ts';
import { positive } from './views.ts';
import { STAGE2_DEFAULTS } from '../../defaults.ts';

const s = (n: number, one: string, many: string): string => (n === 1 ? one : many);

// ---------------------------------------------------------------------------------------------------------- CIO-F2

export type F2View = {
  low: number | null; lowPct: number; lowBook: number; exposure: number; def: number | null; bigDefault: boolean; lowFires: boolean;
  unrated: number | null; nFlags: number | null; flagsAre: string; mapDefault: boolean; coverage: number; notClassified: number | null; sovAaa: number | null;
};

export const f2View = (f: InsightFinding): F2View => {
  const x = f.figures as unknown as F2Figures;
  const cav = caveatsOf(f);
  const nFlags = x.returnFlags.length;
  return {
    low: positive(x.lowGradeCr), lowPct: x.lowGradePctOfDebt, lowBook: x.lowGradeShareOfBook, exposure: x.exposureCr, def: positive(x.inDefaultCr),
    bigDefault: f.severity === 'attention' && (x.inDefaultCr ?? 0) > 0, lowFires: x.lowGradePctOfDebt >= STAGE2_DEFAULTS.f2LowGradeMinPctOfDebt,
    unrated: positive(x.unratedCr), nFlags: nFlags > 0 ? nFlags : null, flagsAre: s(nFlags, 'holding is', 'holdings are'), mapDefault: cav.has('rating-map-default'),
    coverage: x.coverage, notClassified: positive(x.notClassifiedCr), sovAaa: positive(x.sovereignAndAaaCr),
  };
};

export const F2_CLAUSES: ClauseSet<F2View> = {
  testId: 'CIO-F2', shape: 'share', view: f2View, names: () => [],
  headline: { kind: 'money', path: 'low', label: 'rated AA or below' },
  claim: [
    { id: 'f2.c.share', fits: (v) => v.lowFires && v.low !== null, sentences: ['Paper rated AA or below is {sharepct:lowPct} of the {money:exposure} of debt held through the funds, {money:low}.'] },
    { id: 'f2.c.lower', fits: (v) => v.lowFires && v.low !== null, sentences: ['{money:low} of the debt held through the funds is rated AA or lower, {sharepct:lowPct} of the {money:exposure} with a rating mix on file.'] },
    { id: 'f2.c.band', fits: (v) => v.lowFires && v.low !== null, sentences: ['Below AA+, the funds hold {money:low} of credit, {sharepct:lowPct} of their {money:exposure} of debt.'] },
    { id: 'f2.c.default', fits: (v) => !v.lowFires && v.bigDefault, sentences: ['{money:def} of the debt held through the funds is in paper marked in default.'] },
    { id: 'f2.c.small', fits: (v) => !v.lowFires && !v.bigDefault && v.def !== null, sentences: ['Paper marked in default inside the debt funds comes to {money:def}, below the size that changes the reading of the {money:exposure} of debt.'] },
  ],
  evidence: [
    { id: 'f2.e.default', fits: (v) => v.lowFires && v.def !== null, sentences: ['Of it, {money:def} is in paper marked in default.'] },
    { id: 'f2.e.book', fits: (v) => v.lowFires && v.low !== null, sentences: ['That band is {share:lowBook} of the portfolio.'] },
  ],
  notes: [
    { id: 'f2.n.unrated', fits: (v) => v.unrated !== null, sentences: ['A further {money:unrated} is unrated and is not counted as low grade.'] },
    { id: 'f2.n.flags', fits: (v) => v.nFlags !== null, sentences: ['{count:nFlags} debt {text:flagsAre} checked apart, for a return far above the debt yields.'] },
    { id: 'f2.n.map', fits: (v) => v.mapDefault && v.sovAaa !== null, sentences: ['The rating bands follow the house map, which awaits the owner\'s approval; {money:sovAaa} sits in sovereign or AAA paper.'] },
  ],
  implication: [
    { id: 'f2.i.downgrade', fits: (v) => v.lowFires && v.low !== null, sentences: ['A downgrade in that band would fall on {money:low}, the part of the debt where credit, not duration, sets the outcome.'] },
    { id: 'f2.i.credit', fits: (v) => v.lowFires && v.low !== null, sentences: ['On {money:low} the return depends on the issuers\' credit more than on rates.'] },
  ],
  dataLimited: [
    { id: 'f2.d.cover', sentences: ['Ratings are on file for {share:coverage} of the {money:exposure} of debt, so the credit reading is to be confirmed.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-F3

export type F3View = {
  year: string; cr: number; pct: number; book: number; away: number; bonds: number; dated: number; coverage: number;
  perp: number | null; nCalls: number | null; callsAre: string; nAmb: number | null; ambAre: string; nGold: number | null; goldAre: string;
  next: { year: string; pct: number } | null;
};

export const f3View = (f: InsightFinding): F3View => {
  const x = f.figures as unknown as F3Figures;
  const cav = caveatsOf(f);
  const n = (code: Parameters<typeof cav.get>[0]): number => cav.get(code)?.length ?? 0;
  const next = x.ladder.filter((l) => l.year !== x.top.year).sort((a, b) => b.cr - a.cr || a.year - b.year)[0];
  return {
    year: String(x.top.year), cr: x.top.cr, pct: x.top.pctOfDated, book: x.top.shareOfBook, away: x.top.yearsAway, bonds: x.bondsCr, dated: x.datedCr, coverage: x.coverage,
    perp: positive(x.perpetualCr), nCalls: x.calls.length > 0 ? x.calls.length : null, callsAre: s(x.calls.length, 'bond named with a call date is', 'bonds named with a call date are'),
    nAmb: n('name-ambiguous') > 0 ? n('name-ambiguous') : null, ambAre: s(n('name-ambiguous'), 'bond name gives no single year and is', 'bond names give no single year and are'),
    nGold: n('gold-bond-excluded') > 0 ? n('gold-bond-excluded') : null, goldAre: s(n('gold-bond-excluded'), 'sovereign gold bond is', 'sovereign gold bonds are'),
    next: next ? { year: String(next.year), pct: next.pctOfDated } : null,
  };
};

export const F3_CLAUSES: ClauseSet<F3View> = {
  testId: 'CIO-F3', shape: 'share', view: f3View, names: () => [],
  headline: { kind: 'money', path: 'cr', label: 'maturing in one year' },
  claim: [
    { id: 'f3.c.matures', sentences: ['{money:cr} of the bonds held directly, {sharepct:pct} of those with a maturity year, matures in {text:year}.'] },
    { id: 'f3.c.year', sentences: ['{text:year} carries {sharepct:pct} of the dated bonds, {money:cr}, {count:away} years from now.'] },
    { id: 'f3.c.one', sentences: ['One maturity year, {text:year}, holds {money:cr} of the {money:dated} in dated bonds.'] },
  ],
  evidence: [
    { id: 'f3.e.next', fits: (v) => v.next !== null, sentences: ['The next largest year, {text:next.year}, holds {sharepct:next.pct}.'] },
  ],
  notes: [
    { id: 'f3.n.names', sentences: ['Maturities are read from the bond names, for {money:dated} of the {money:bonds} held.'] },
    { id: 'f3.n.perp', fits: (v) => v.perp !== null, sentences: ['{money:perp} in perpetual bonds, AT-1 paper among them, has no maturity and is listed apart.'] },
    { id: 'f3.n.call', fits: (v) => v.nCalls !== null, sentences: ['{count:nCalls} {text:callsAre} not dated by it: a call is the issuer\'s option, not a maturity.'] },
    { id: 'f3.n.amb', fits: (v) => v.nAmb !== null, sentences: ['{count:nAmb} {text:ambAre} left undated.'] },
    { id: 'f3.n.gold', fits: (v) => v.nGold !== null, sentences: ['{count:nGold} {text:goldAre} left out: the return follows gold, not a coupon and a maturity.'] },
  ],
  implication: [
    { id: 'f3.i.reinvest', sentences: ['In {text:year} that {money:cr} comes back for reinvestment at the rates of that year.'] },
    { id: 'f3.i.rate', sentences: ['The yield on {money:cr} is therefore reset in a single year rather than spread across the ladder.'] },
  ],
  dataLimited: [
    { id: 'f3.d.cover', sentences: ['Only {share:coverage} of the {money:bonds} in bonds carries a maturity year in its name, so the ladder is to be confirmed.'] },
  ],
};

// ---------------------------------------------------------------------------------------------------------- CIO-I2

export type I2View = {
  years: string; max: string; excess: string; profile: string; base: number; loss: number; lossBook: number; excessLoss: number; excessBook: number;
  durShare: number; short: boolean; direct: number | null; supporting: boolean; attention: boolean; fundsWith: number; lossDebt: number;
};

export const i2View = (f: InsightFinding): I2View => {
  const x = f.figures as unknown as I2Figures;
  return {
    years: years2(x.years), max: years2(x.bandMax), excess: years2(x.excessYears), profile: x.profile ?? 'IPS', base: x.baseCr, loss: houseCr(x.lossCr), lossBook: x.lossPctOfBook,
    excessLoss: houseCr(x.excessLossCr), excessBook: x.excessLossPctOfBook, durShare: x.durationShareOfDebtFunds, short: x.durationShareOfDebtFunds < 0.995,
    direct: positive(x.directBondsCr), supporting: x.supportingOnly, attention: f.severity === 'attention', fundsWith: x.fundsWith, lossDebt: x.lossPctOfDebtBase,
  };
};

export const I2_CLAUSES: ClauseSet<I2View> = {
  testId: 'CIO-I2', shape: 'gap', view: i2View, names: (v) => [v.profile],
  headline: { kind: 'money', path: 'excessLoss', label: 'lost on the duration beyond the band, for a rise of 100 basis points' },
  claim: [
    { id: 'i2.c.beyond', fits: (v) => !v.supporting, sentences: ['The modified duration of the debt, counting the debt part of any hybrid fund, is {text:years} years, {text:excess} beyond the {text:max} the {name:profile} profile allows.'] },
    { id: 'i2.c.longer', fits: (v) => !v.supporting, sentences: ['At {text:years} years, the debt runs {text:excess} years longer than the {name:profile} profile\'s ceiling of {text:max}.'] },
    { id: 'i2.c.rate', fits: (v) => !v.supporting, sentences: ['Rate sensitivity is above the {name:profile} profile\'s limit: a modified duration of {text:years} years against a ceiling of {text:max} years.'] },
    { id: 'i2.c.just', fits: (v) => v.supporting, sentences: ['Modified duration is {text:years} years, just over the {name:profile} profile\'s {text:max}; the part beyond it costs about {money:excessLoss} for a rise of 100 basis points.'] },
  ],
  evidence: [
    { id: 'i2.e.loss', fits: (v) => !v.supporting, sentences: ['A rise of 100 basis points in yields would take about {money:loss} off the debt held through funds[, {sharepct:lossBook} of the portfolio].'] },
    { id: 'i2.e.loss2', fits: (v) => !v.supporting, sentences: ['Yields 100 basis points higher would cost the debt held through funds about {money:loss}[, {sharepct:lossBook} of the portfolio].'] },
  ],
  notes: [
    { id: 'i2.n.cover', fits: (v) => v.short, sentences: ['{share:durShare} of the debt held through funds has a duration figure; the rest is outside the estimate.'] },
    { id: 'i2.n.direct', fits: (v) => v.direct !== null, sentences: ['{money:direct} in bonds held directly has no duration figure and is outside the estimate.'] },
    { id: 'i2.n.shift', fits: (v) => !v.supporting, sentences: ['The estimate, {sharepct:lossDebt} of the value of the debt held through funds, moves yields by the same amount at every maturity.'] },
  ],
  implication: [
    { id: 'i2.i.excess', fits: (v) => !v.supporting, sentences: ['The duration beyond the band accounts for about {money:excessLoss} of that[, {sharepct:excessBook} of the portfolio].'] },
    { id: 'i2.i.part', fits: (v) => !v.supporting, sentences: ['Of that loss, about {money:excessLoss} comes from the years above the band.'] },
  ],
  dataLimited: [
    { id: 'i2.d.cover', sentences: ['Duration figures cover {share:durShare} of the debt held through funds, so the comparison with the {name:profile} band is to be confirmed.'] },
  ],
};

export const DEBT_CAVEAT_CLAUSES = {
  'unrated-not-junk': 'f2.n.unrated', 'return-checked-by-d5': 'f2.n.flags', 'rating-map-default': 'f2.n.map',
  'maturity-from-name': 'f3.n.names', 'name-ambiguous': 'f3.n.amb', 'gold-bond-excluded': 'f3.n.gold', 'perpetual-no-maturity': 'f3.n.perp', 'call-date-not-maturity': 'f3.n.call',
  'direct-bonds-no-duration': 'i2.n.direct', 'parallel-shift': 'i2.n.shift', 'duration-not-on-file': 'i2.n.cover',
} as const;

const ratings = 'rating mix of the debt funds\' holdings statements';
STAGE2_LABELS['CIO-F2'] = {
  figures: {
    exposureCr: { label: 'Debt held through the funds, with a rating mix on file', base: 'the portfolio', source: ratings, kind: 'money' },
    lowGradePctOfDebt: { label: 'Rated AA or below', base: 'the debt with a rating mix', source: ratings, kind: 'sharepct' },
    lowGradeCr: { label: 'Rated AA or below, in rupees', base: 'the debt with a rating mix', source: ratings, kind: 'money' },
    unratedCr: { label: 'Unrated paper', base: 'the debt with a rating mix', source: ratings, kind: 'money' },
    inDefaultCr: { label: 'Paper marked in default', base: 'the debt with a rating mix', source: ratings, kind: 'money' },
  },
};
STAGE2_LABELS['CIO-F3'] = {
  figures: {
    'top.year': { label: 'Largest maturity year', base: 'the bonds held directly with a maturity year', source: 'bond names in the holdings report', kind: 'year' },
    'top.cr': { label: 'Bonds maturing that year', base: 'the bonds held directly with a maturity year', source: 'bond names in the holdings report', kind: 'money' },
    'top.pctOfDated': { label: 'Share of the dated bonds maturing that year', base: 'the bonds held directly with a maturity year', source: 'bond names in the holdings report', kind: 'sharepct' },
  },
};
const mfMonitor = 'MF Monitor modified duration of each debt fund';
STAGE2_LABELS['CIO-I2'] = {
  figures: {
    years: { label: 'Modified duration of the debt', base: 'the debt funds and the debt part of hybrid funds with a duration figure, by value', source: mfMonitor, kind: 'years' },
    bandMax: { label: 'Ceiling of the profile\'s duration band', base: 'the IPS profile', source: 'IPS profile', kind: 'years' },
    lossCr: { label: 'Loss for a rise of 100 basis points in yields', base: 'the debt held through funds with a duration figure', source: mfMonitor, kind: 'money' },
    lossPctOfBook: { label: 'That loss as a share of the portfolio', base: 'the portfolio', source: mfMonitor, kind: 'sharepct' },
    excessYears: { label: 'Years beyond the band', base: 'the IPS profile\'s ceiling', source: mfMonitor, kind: 'years' },
    excessLossCr: { label: 'Loss on the years beyond the band, for a rise of 100 basis points', base: 'the debt held through funds with a duration figure', source: mfMonitor, kind: 'money' },
    durationShareOfDebtFunds: { label: 'Share of the debt held through funds with a duration figure', base: 'the debt held through funds', source: mfMonitor, kind: 'share' },
  },
};

registerClauses(F2_CLAUSES);
registerClauses(F3_CLAUSES);
registerClauses(I2_CLAUSES);
