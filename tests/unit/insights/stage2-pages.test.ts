// covers: CR-0020 D257 CIO-D3 CIO-F2 CIO-G1 CIO-G3 CIO-H3 CIO-I2 CIO-X4 insights stage 2 page texts on synthetic books
// Known texts of the four stage-2 pages (pages-stage2.ts) on small synthetic books, one per page at least, read by hand
// against the findings' figures: book D (fund quality, a fund not paid for its risk, with the tax of redeeming it attached),
// book H (cost: funds of funds), books I and F (debt: duration beyond the band, lower-rated paper) and books A and V (PMS and
// AIF). Every page also passes the stage-2 page lints; the caveat clauses cover every stage-2 caveat code.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, line, v as present, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { withStage2Facts, type Stage2Spec } from '../../helpers/insight-stage2.ts';
import { lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { InsightFinding, Stage2GuardCode } from '../../../app/src/insights/finding.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { stage2Pages, type Stage2Page } from '../../../app/src/insights/pages-stage2.ts';
import { printPage } from '../../../app/src/insights/language/pages-text.ts';
import { clausesOf } from '../../../app/src/insights/language/clauses.ts';
import { D3_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-quality.ts';
import { D6_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-tracking.ts';
import { H3_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-cost.ts';
import { DEBT_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-debt.ts';
import { ALTERNATES_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-alternates.ts';
import { TAX_CAVEAT_CLAUSES } from '../../../app/src/insights/language/bank/stage2-tax.ts';

const pagesOf = (f: PortfolioFacts): { pages: Stage2Page[]; s2: InsightFinding[] } => {
  const s2r = runStage2Insights(f);
  return { pages: stage2Pages({ run: runAllInsights(f), stage2: s2r, facts: f }), s2: s2r.flatMap((r) => (r.kind === 'fired' ? r.findings : [])) };
};
const pageText = (ps: Stage2Page[], id: Stage2Page['id']): string => printPage(ps.find((p) => p.id === id)!.text);

// book D: Alpha (10 Cr of 100) has alpha -1.5 and downside capture 104%: CIO-D3 "not paid"; its lots give Rs 2 Cr long-term
// and Rs 50 lakh short-term gain, so CIO-X4 prices redeeming it at up to Rs 41,86,000 (round 2's known answer)
const D_SPECS: FundSpec[] = [
  { key: 'Alpha', cr: 10, cat: 'Flexi Cap' }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Gamma', cr: 6, cat: 'Mid Cap' },
  { key: 'Index', cr: 12, cat: 'Index Funds', passive: true }, { key: 'Small', cr: 1.5, cat: 'Small Cap' }, { key: 'Debt', cr: 62.5, cls: 'Debt', cat: 'Corporate Bond' },
];
const D_RISK: Stage2Spec['risk'] = { asOf: '2026-11-30', funds: { Alpha: [-1.5, 104, 1.05], Beta: [2.0, 88], Gamma: [1.0, 99], Index: [-0.8, 101], Small: [-3.0, 110] } };
const bookD = (): PortfolioFacts => withStage2Facts(book(D_SPECS), { risk: D_RISK, tax: { 'Alpha#1': { ltGain: 2e7, stGain: 5e6 } } });

const H_SPECS: FundSpec[] = [
  { key: 'FoF_US', cr: 3, cat: 'FoF Overseas', ter: [60, 20], holdings: [{ cr: 3, plan: 'regular' }] },
  { key: 'FoF_Gold', cr: 1, cls: 'Commodity', cat: 'FoF Domestic', ter: [25, 10], holdings: [{ cr: 1, plan: 'direct' }] },
  { key: 'Equity', cr: 46, cat: 'Flexi Cap', ter: [150, 60] },
];
const bookH = (): PortfolioFacts => withStage2Facts(book(H_SPECS), { fundOfFunds: ['FoF_Gold', 'FoF_US'] });

const bookI = (years: number): PortfolioFacts => {
  const f = withDetail(book([{ key: 'DebtI', cr: 20, cls: 'Debt', cat: 'Gilt' }, { key: 'EqI', cr: 30 }]), {});
  const rows = [{ key: 'modDur', particulars: 'Modified duration (years)', band: '0-3', min: 0, max: 3, unit: 'yrs' as const, actual: years, why: null, breach: years > 3, deviation: null }];
  const withIps = { ...f, detail: { ...f.detail!, ips: present({ profile: 'Balanced', rows, cost: null }) } };
  return withStage2Facts(withIps, { duration: { years, baseCr: 20, lookedThrough: 1, fundsWith: 1, fundsWithout: 0 } });
};

const A_ALT: FundSpec[] = [
  { key: 'PMS_A', cr: 2.0, product: 'PMS', house: 'Alpha AMC' }, { key: 'PMS_B', cr: 0.4, product: 'PMS', house: 'Beta AMC' },
  { key: 'AIF_C', cr: 3.0, product: 'AIF', house: 'Gamma' }, { key: 'AIF_D', cr: 0.8, product: 'AIF', house: 'Delta' },
];

import { composeObservation, newPage } from '../../../app/src/insights/language/compose.ts';
import { x4Line } from '../../../app/src/insights/language/bank/stage2-tax.ts';

const F_SPECS: FundSpec[] = [{ key: 'DebtF', cr: 16, cls: 'Debt', cat: 'Credit Risk' }, { key: 'EqF', cr: 24, cat: 'Flexi Cap' }];
const groupsF = (low: number, unrated: number): Array<[string, number, number]> => [['SOV', 4, 25], ['AAA/A1+', 6, 37.5], ['AA+', 2, 12.5], ['AA & Below', low, (low / 16) * 100], ['UNRATED', unrated, (unrated / 16) * 100]];
const bookF = (): PortfolioFacts => withStage2Facts(book(F_SPECS), { debtQuality: { exposureCr: 16, groups: groupsF(3.2, 0.8) } });
const bond = (name: string, cr: number, cls = 'Debt') => ({ ...line(name, cr, 'BOND', cls) });
const bookB = (): PortfolioFacts => book([{ key: 'EqB', cr: 34 }], { extra: [bond('8.80% Bajaj Finance NCD 2029', 6), bond('7.18% GOI 2033', 4), bond('9.10% Shriram Finance NCD 2029', 3), bond('HDFC Bank NCD Series 2024-29', 2), bond('SBI 7.72% Perp Bond Call 2028', 1)] });
const withPurchase = (f: PortfolioFacts, dates: Record<string, string>): PortfolioFacts => {
  const holdings = { ...f.detail!.holdings };
  for (const [id, iso] of Object.entries(dates)) holdings[id] = { ...holdings[id]!, returns: { ...holdings[id]!.returns, purchaseDate: present(iso) } };
  return { ...f, detail: { ...f.detail!, holdings } };
};
const bookV = (): PortfolioFacts => {
  const b = book([{ key: 'AIF_X', cr: 2.0, product: 'AIF', cat: 'AIF Cat II' }, { key: 'AIF_W', cr: 1.2, product: 'AIF', cat: 'AIF Cat II' }, { key: 'EqV', cr: 46.8 }]);
  const det = withDetail(b, { holdings: { 'AIF_X#1': { ret: { inv: 3.0, x: -8.2 } }, 'AIF_W#1': { ret: { inv: 2.0 } } } });
  return withPurchase(det, { 'AIF_X#1': '2021-06-15', 'AIF_W#1': '2022-02-01' });
};
const bookT = (): PortfolioFacts => {
  const det = withDetail(book([{ key: 'T1', cr: 5 }, { key: 'T2', cr: 3 }, { key: 'T3', cr: 8 }, { key: 'T4', cr: 4 }]), { holdings: { 'T1#1': { ret: { inv: 4, x: 25 } }, 'T2#1': { ret: { inv: 3 } }, 'T3#1': { ret: { inv: 6, x: 12 } }, 'T4#1': { ret: { inv: 2, x: 14 } } } });
  return withPurchase(det, { 'T1#1': '2026-06-01', 'T2#1': '2026-02-15', 'T3#1': '2022-01-10', 'T4#1': '2019-05-05' });
};

const BOOKS = (): Array<[string, PortfolioFacts]> => [['D', bookD()], ['H', bookH()], ['I', bookI(5.2)], ['I small', bookI(3.1)], ['A', book([...A_ALT, { key: 'EqA', cr: 73.8 }])], ['F', bookF()], ['B', bookB()], ['V', bookV()], ['T', bookT()]];

describe('stage-2 page texts on synthetic books: lint clean on every page', () => {
  for (const [name, f] of BOOKS()) {
    test(`book ${name}`, () => {
      const { pages, s2 } = pagesOf(f);
      if (process.env.STAGE2_DUMP) {
        console.log(`#### ${name}`); console.log(pages.map((p) => printPage(p.text)).join('\n'));
        for (const g of s2) { const o = composeObservation(g, newPage()); console.log(`>>> ${g.testId} [${g.evidenceClass}] ${o?.paragraphs[0]}`); if (g.testId === 'CIO-X4') console.log(`>>> X4LINE ${x4Line(g).sentences.join(' ')}`); }
      }
      assert.deepEqual(lintStage2Pages(pages, s2).map((l) => `${l.page}: ${l.finding.rule}: ${l.finding.message} | ${l.item}`), []);
    });
  }
});

// Known texts, read by hand against the figures (comments give the arithmetic the sentences print)
describe('stage-2 page texts: known texts, one book per page at least', () => {
  test('Fund quality and risk, book D: D3 "not paid" on Alpha with the tax of redeeming it attached (never an item of its own)', () => {
    // alpha -1.5 (no category figure: read against the benchmark) = 150 bp; 10 Cr x 1.5% = Rs 15.0 lakh a year; Alpha is 10 of
    // the 24 Cr eligible = 41.7%; round 4: four sentences of the page's own, so the tax line keeps its first sentence;
    // X4 (round 2): upper Rs 41,86,000 = 4.186% of Rs 10 Cr; lower 35,00,000 x 1.04 = Rs 36.4 lakh
    assert.equal(pageText(pagesOf(bookD()).pages, 'quality'), [
      'FUND QUALITY AND RISK', '', 'Needs attention',
      "1. Over three years the risk in Alpha, Rs 10.00 Cr, has not been paid: alpha 150 basis points a year behind its benchmark, with 104.0% of the benchmark's falls taken. At today's value that alpha gap is worth about Rs 15.0 lakh a year, on the three-year records as of 30 Nov 2026. On 41.7% of the actively managed diversified equity money, active risk has cost return over the period read rather than added it. Redeeming the holding would realise tax of up to Rs 41.9 lakh, 4.2% of the value redeemed.",
      '',
    ].join('\n'));
  });
  test('Cost efficiency, book H: the funds of funds to confirm (3 Cr Regular at 60 bp + 1 Cr Direct at 10 bp = Rs 1.9 lakh, 48 bp)', () => {
    const t = pageText(pagesOf(bookH()).pages, 'cost');
    // round 4: four sentences of the page's own (the Regular plans take two); the own layer (3 Cr Regular at 60 bp + 1 Cr Direct
    // at 10 bp = Rs 1.9 lakh, 48 bp) moves to the item's evidence rows; 4 of 50 Cr = 8.0%
    const h3 = pagesOf(bookH()).pages.find((p) => p.id === 'cost')!.text.sections.find((x) => x.heading === 'To confirm')!.items[0]!;
    assert.ok(h3.evidence.includes('Their own layer is about Rs 1.9 lakh a year, 48 basis points on their value, at the plan each holds.'), h3.evidence.join(' | '));
    assert.ok(t.includes('To confirm\n- Rs 4.00 Cr sits in two funds of funds, FoF_US and FoF_Gold, each carrying the fees of the schemes it holds inside its own. The expense ratios of the schemes they hold are not on file, so the full cost of this 8.0% of the portfolio is to be confirmed.'), t);
  });
  test('Debt portfolio, book I: 5.20 years against 3.00; 20 Cr x 5.2% = Rs 1.04 Cr; the excess 2.2 years = Rs 44.0 lakh', () => {
    assert.equal(pageText(pagesOf(bookI(5.2)).pages, 'debt'), [
      'DEBT PORTFOLIO', '', 'Needs attention',
      "1. Rate sensitivity is above the IPS profile's limit: a modified duration of 5.20 years against a ceiling of 3.00 years. Yields 100 basis points higher would cost the debt held through funds about Rs 1.04 Cr, 2.1% of the portfolio. The estimate, 5.2% of the value of the debt held through funds, moves yields by the same amount at every maturity. Of that loss, about Rs 44.0 lakh comes from the years above the band.",
      '',
    ].join('\n'));
  });
  test('Debt portfolio, book I at 3.10 years: under the 0.25-year floor, one supporting line (20 Cr x 0.10% = Rs 2.0 lakh), no item', () => {
    assert.equal(pageText(pagesOf(bookI(3.1)).pages, 'debt'), ['DEBT PORTFOLIO', '', 'For information', "- Modified duration is 3.10 years, just over the IPS profile's 3.00; the part beyond it costs about Rs 2.0 lakh for a rise of 100 basis points.", ''].join('\n'));
  });
  test('PMS and AIF, book A: four strategies, Rs 6.20 Cr, Rs 1.55 Cr on average, two under the ticket (0.4 + 0.8 = Rs 1.20 Cr)', () => {
    assert.equal(pageText(pagesOf(book([...A_ALT, { key: 'EqA', cr: 73.8 }])).pages, 'alternates'), [
      'PMS AND AIF', '', 'Needs attention',
      "1. Four PMS and AIF strategies hold Rs 6.20 Cr between them, Rs 1.55 Cr a line on average. Two of them, Rs 1.20 Cr, are below the minimum ticket a new investment in that product needs. The four lines are classed from their product and name as reported; the minimum tickets are the regulator's. None of the four is large enough on its own to move the portfolio, while each carries its own fees and reporting.",
      '',
    ].join('\n'));
  });
  test('PMS and AIF, book V: AIF_X below cost with an XIRR (attention list) and AIF_W to confirm (no XIRR)', () => {
    const t = pageText(pagesOf(bookV()).pages, 'alternates');
    assert.ok(t.includes('AIF_X, held 5.5 years, is worth Rs 2.00 Cr against Rs 3.00 Cr put in, with an XIRR of -8.2%.'), t);
    assert.ok(t.includes('To confirm\n- AIF_W is valued Rs 0.80 Cr below the Rs 2.00 Cr invested after 4.8 years.'), t);
    assert.ok(t.includes('is its whole return is to be confirmed'), t);
  });
  test('a page with nothing to say is one line with what it read', () => {
    const t = pageText(pagesOf(bookH()).pages, 'debt');
    assert.equal(t, ['DEBT PORTFOLIO', '', 'Nothing to report', '- Nothing to report on debt: the Rs 50.00 Cr portfolio holds none.', ''].join('\n'));
  });
});

describe('stage-2 caveat clauses', () => {
  test('every stage-2 caveat code has a clause, and that clause is registered', () => {
    const all: Record<string, string> = { ...D3_CAVEAT_CLAUSES, ...D6_CAVEAT_CLAUSES, ...H3_CAVEAT_CLAUSES, ...DEBT_CAVEAT_CLAUSES, ...ALTERNATES_CAVEAT_CLAUSES, ...TAX_CAVEAT_CLAUSES };
    const codes: Stage2GuardCode[] = ['index-not-read', 'young-fund-masked', 'window-three-years', 'alpha-is-approximate', 'not-diversified', 'alpha-not-category-relative',
      'perpetual-no-maturity', 'call-date-not-maturity', 'duration-not-on-file', 'unrated-not-junk', 'return-checked-by-d5', 'rating-map-default', 'maturity-from-name',
      'name-ambiguous', 'gold-bond-excluded', 'commitment-not-drawn', 'vintage-from-purchase', 'distributions-in-xirr', 'cat3-open-ended', 'own-layer-in-h2',
      'underlying-fee-not-on-file', 'direct-bonds-no-duration', 'parallel-shift', 'purchase-first-row', 'top-ups-unseen', 'exemption-not-applied', 'slab-rate-not-on-file', 'lots-not-split',
      'etf-read-on-nav', 'smart-beta-own-index', 'index-not-identified', 'index-return-not-on-file', 'peers-too-few', 'peers-trail-alike', 'peers-beyond-one-period'];
    assert.deepEqual(codes.filter((c) => !all[c]), []);
    const ids = new Set(['CIO-D3', 'CIO-D6', 'CIO-H3', 'CIO-F2', 'CIO-F3', 'CIO-I2', 'CIO-G1', 'CIO-G3', 'CIO-X2', 'CIO-X4'].flatMap((t) => {
      const set = clausesOf(t)!;
      return [set.claim, set.evidence, set.notes, set.implication, set.discussion, set.moderate, set.dataLimited].flatMap((ps) => (ps ?? []).map((p) => p.id));
    }));
    assert.deepEqual(Object.values(all).filter((id) => !ids.has(id)), []);
  });
});
