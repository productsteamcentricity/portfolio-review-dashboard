// covers: E-142 KI-048 OD-4 (the guarded holdings join)
// Worker piece W-143; the Moderator's decisions D121 and D127; ticket check TC-20.
// Two different funds of one client never share one IRR instrument's flows: where the join is not certain the holding
// keeps its base-file XIRR (marked "b", listed in the D11 note), never another fund's. Every name is invented.
// Known answers (closed form, 365-day year): flows A -1,00,000 on day 0 and +1,12,000 on day 365 give 12.00%; flows B
// -1,00,000 and +95,000 give -5.00%. Base-file XIRRs: A 11.11, B 22.22, so every figure says where it came from.
// Plan pair (A 2 Cr, B 1 Cr, both with flows): contributions 2/3 x 12 = 8.00 pp and 1/3 x -5 = -1.67 pp; the client's
// holdings Grand Total from both instruments' flows: -2,00,000 on day 0, +2,07,000 on day 365 = 3.50%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScopeReturns, exactNameJoin, matcherJoin } from '../../../app/src/engine/returns/scope.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { irrAggregateFor } from '../../../app/src/engine/returns/irr-aggregate.ts';
import { buildReturnsVM, holdingsWithoutFlowsNames } from '../../../app/src/views/returns.ts';
import { fundIrrSheet } from '../../../app/src/exports/xlsx/sheets/fund-irr.ts';
import { C24_NAMES, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { normaliseLabel } from '../../../app/src/engine/ids.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

type Any = any;
const SRC = 'c'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 3)!;
const MERIDIAN = 'Invented Meridian Mutual Fund';

function holding(id: string, name: string, cmv: number, x: number, client: string, amc: string | null = MERIDIAN): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: `Invented Client ${client}`, clientId: client,
    distributorLabel: null, distributorId: null, accountId: `ac_${client}`, productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: amc, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(name: string, days: number, amount: number, client: string): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: `Invented Client ${client}`, clientId: client, accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: null, distributorLabel: null, distributorId: null, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount,
    price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const flowsA = (n: string, c: string): Any[] => [tx(n, 0, -100000, c), tx(n, 365, 112000, c)];
const flowsB = (n: string, c: string): Any[] => [tx(n, 0, -100000, c), tx(n, 365, 95000, c)];
const irrOf = (fund: Any[]): Any => ({ sourceId: SRC, fund, bench: [], hasDistributor: false });
const reviewOf = (holdings: Any[]): Any => ({
  clients: [...new Set(holdings.map((h) => h.clientId))].map((id) => ({ id, label: `Invented Client ${id}`, displayLabel: null })),
  distributors: [], holdings, asOn: { kind: 'value', v: D0 + 365 },
});
const r2 = (v: Any): number | null => (v && v.kind === 'value' ? Math.round(v.v * 100) / 100 : null);
const FAMILY: Any = { kind: 'family' };

// ---- (a) T-24's 44 pairs: 11 kinds x 4 lengths (the investigation's generator) -------------------------------------
const FILL = ['Long', 'Horizon', 'Equity', 'Savings', 'Strategy', 'Scheme', 'Quantitative', 'Allocation', 'Programme', 'Wealth', 'Builder', 'Portfolio', 'Selection', 'Prime', 'Value', 'Discovery', 'Leaders', 'Momentum', 'Quality', 'Focus'];
const KINDS: Record<string, [string, string, string]> = {
  'plan Direct/Regular': ['Invented Meridian Flexi Cap', 'Fund - Direct Plan - Growth Option', 'Fund - Regular Plan - Growth Option'],
  'option Growth/IDCW': ['Invented Meridian Large Cap', 'Fund - Direct Plan - Growth Option', 'Fund - Direct Plan - IDCW Option'],
  'IDCW payout/reinvestment': ['Invented Meridian Balanced Advantage', 'Fund - Regular Plan - IDCW Payout', 'Fund - Regular Plan - IDCW Reinvestment'],
  'Growth/Bonus': ['Invented Meridian Liquid', 'Fund - Regular Plan - Growth', 'Fund - Regular Plan - Bonus'],
  'Direct Growth/Regular IDCW': ['Invented Meridian Small Cap', 'Fund - Direct Plan - Growth', 'Fund - Regular Plan - Income Distribution cum Capital Withdrawal'],
  'series number': ['Invented Meridian Fixed Maturity Plan', 'Series 7 - Direct Plan - Growth', 'Series 8 - Direct Plan - Growth'],
  'maturity year': ['Invented Meridian CRISIL IBX Gilt Index', 'April 2027 Fund - Direct Plan - Growth', 'April 2028 Fund - Direct Plan - Growth'],
  'index last word': ['Invented Meridian Nifty India', 'Consumption Index Fund - Direct Plan - Growth', 'Manufacturing Index Fund - Direct Plan - Growth'],
  'index number': ['Invented Meridian Nifty', '50 Index Fund - Direct Plan - Growth', '100 Index Fund - Direct Plan - Growth'],
  'Fund / Fund of Fund': ['Invented Meridian Global Innovation', 'Fund - Direct Plan - Growth', 'Fund of Fund - Direct Plan - Growth'],
  'coupon percent': ['Invented Meridian Target Maturity', 'Bond 7.25% Fund - Direct Plan - Growth', 'Bond 7.52% Fund - Direct Plan - Growth'],
};
function pair(kind: string, L: number): [string, string] {
  const [head, a, b] = KINDS[kind]!;
  const longer = Math.max(a.length, b.length);
  let mid = ''; let i = 0;
  while (head.length + mid.length + longer + 2 < L && i < 40) { mid += ' ' + FILL[i % FILL.length]; i++; }
  return [`${head}${mid} ${a}`, `${head}${mid} ${b}`];
}
const PAIRS = Object.keys(KINDS).flatMap((k) => [60, 90, 120, 150].map((L) => ({ kind: k, L, ab: pair(k, L) })));
const respell = (s: string): string => s.replace(/ Plan/g, '').replace(/ Option/g, '').replace(/ - /g, ' ');
const PLACEMENTS = ['one-client-both-flows', 'one-client-B-first-in-file', 'one-client-B-without-flows', 'one-client-irr-respelt', 'two-clients-both-flows', 'two-clients-B-without-flows'] as const;

function placement(s: (typeof PLACEMENTS)[number], A: string, B: string) {
  const cA = 'cl_1', cB = s.startsWith('two') ? 'cl_2' : 'cl_1';
  const holdings = [holding('hA', A, 2, 11.11, cA), holding('hB', B, 1, 22.22, cB)];
  const fund = s === 'one-client-B-first-in-file' ? [...flowsB(B, cB), ...flowsA(A, cA)]
    : s === 'one-client-irr-respelt' ? [...flowsA(respell(A), cA), ...flowsB(respell(B), cB)]
      : s.endsWith('without-flows') ? [...flowsA(A, cA), ...(cB !== cA ? flowsA('Invented Other House Gold Fund', cB) : [])]
        : [...flowsA(A, cA), ...flowsB(B, cB)];
  const review = reviewOf(holdings);
  const rr = returnsForReview(review, irrOf(fund));
  const vm = buildReturnsVM(rr, review);
  const fam = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
  const famVM: Any = vm.scopes.find((x: Any) => x.kind === 'family');
  const line = (n: string) => r2(fam.contributions.rows.find((x: Any) => x.label === n)?.xirr);
  const source = (n: string) => { for (const l of famVM.lists) { const r = l.rows.find((x: Any) => x.label === n); if (r) return r.xirrSource; } return null; };
  const withoutFlows = s.endsWith('without-flows');
  const own = new Set([A, B, respell(A), respell(B)].map(normaliseLabel));
  const heldAndRedeemed = fam.reconciliation.redeemed.filter((r: Any) => own.has(normaliseLabel(r.instrumentName)));
  // the headline (family and every client) is computed from all flows: it never depends on the join
  const ref = computeScopeReturns(FAMILY, irrOf(fund), holdings, { join: exactNameJoin(holdings) });
  const headlineSame = r2(fam.fund) === r2(ref.fund) && rr.scopes.every((x: Any) =>
    r2(x.result.fund) === r2(computeScopeReturns(x.scope, irrOf(fund), holdings, { join: exactNameJoin(holdings) }).fund));
  const right = line(A) === 12 && line(B) === (withoutFlows ? 22.22 : -5) && source(A) === 'irr' && source(B) === (withoutFlows ? 'base' : 'irr')
    && fam.reconciliation.holdingsWithoutFlows.includes('hB') === withoutFlows && heldAndRedeemed.length === 0;
  return { right, headlineSame, detail: `A ${line(A)} ${source(A)}, B ${line(B)} ${source(B)}, redeemed ${heldAndRedeemed.length}` };
}

describe('W-143 (a): T-24\'s 44 pairs in all 6 placements through returnsForReview and buildReturnsVM', () => {
  test('264 of 264 placements right: A 12.00% from its flows, B -5.00% from its own or its base 22.22% marked base', (t) => {
    const wrong: string[] = []; let headlineChanged = 0;
    for (const p of PAIRS) for (const s of PLACEMENTS) {
      const r = placement(s, p.ab[0], p.ab[1]);
      if (!r.right) wrong.push(`${p.kind} ${p.L} ${s}: ${r.detail}`);
      if (!r.headlineSame) headlineChanged++;
    }
    t.diagnostic(`placements right ${PAIRS.length * PLACEMENTS.length - wrong.length} of ${PAIRS.length * PLACEMENTS.length}; headline XIRRs changed by the join ${headlineChanged}`);
    assert.equal(PAIRS.length, 44);
    assert.deepEqual(wrong, []);
    assert.equal(headlineChanged, 0);
  });
});

// ---- (g) the open case: held B without flows, the IRR file holds only a similar fund A the client no longer holds ----
const OPEN: [string, string][] = [
  ['Large Cap', 'Large and Mid Cap'], ['Flexi Cap', 'Multi Cap'], ['Corporate Bond', 'Banking and PSU Debt'], ['Nifty Next 50 Index', 'Nifty Midcap 150 Index'],
  ['Nifty 50 Index', 'Nifty Next 50 Index'], ['Nifty Bank Index', 'Nifty IT Index'], ['Nifty Bank Index', 'Nifty Private Bank Index'], ['Mid Cap', 'Large and Mid Cap'],
  ['Large and Mid Cap', 'Mid Cap'], ['Short Duration', 'Ultra Short Duration'], ['Ultra Short Duration', 'Short Duration'], ['Medium Duration', 'Medium to Long Duration'],
  ['Low Duration', 'Short Duration'], ['Equity Savings', 'Equity Hybrid'], ['Dynamic Asset Allocation', 'Multi Asset Allocation'], ['Gold ETF Fund of Fund', 'Silver ETF Fund of Fund'],
  ['Equity', 'Focused Equity'], ['Emerging Opportunities', 'Special Opportunities'], ['Banking and Financial Services', 'Banking and PSU Debt'], ['Global Innovation Fund of Fund', 'Global Equity Opportunities Fund of Fund'],
  ['Aggressive Hybrid', 'Conservative Hybrid'], ['Retirement Fund Pure Equity Plan', 'Retirement Fund Hybrid Aggressive Plan'], ['Nifty India Consumption Index', 'Nifty India Manufacturing Index'],
  ['Housing Opportunities', 'Special Opportunities'], ['Equity Opportunities', 'Emerging Opportunities'], ['Nifty 50 Index', 'Nifty 50 Equal Weight Index'], ['Nifty Smallcap 250 Index', 'Nifty Midcap 150 Index'],
  ['Dynamic Bond', 'Corporate Bond'], ['Credit Risk', 'Medium Duration'], ['Value', 'Contra'], ['Large Cap', 'Large Cap Index'], ['Arbitrage', 'Equity Savings'],
  ['Nifty Bank ETF Fund of Fund', 'Nifty IT ETF Fund of Fund'], ['Business Cycle', 'Manufacturing'], ['Long Duration', 'Medium to Long Duration'], ['ELSS Tax Saver', 'Tax Saver Index'],
];
const HOUSES: [string, string][] = [['Zephyr', 'Zephyr Mutual Fund'], ['Quill Harbour', 'Quill Harbour Mutual Fund']];
const openName = (house: string, s: string): string => `${house} ${s}${/Fund of Fund|Plan$/.test(s) ? ' - Direct Plan - Growth' : ' Fund - Direct Plan - Growth'}`;

describe('W-143 (g): a held fund without flows never takes a redeemed similar fund\'s flows (72 pairs, one- and two-word houses)', () => {
  test('none of 72 joins: the holding keeps its base 22.22%, is listed without flows, the other fund stays redeemed', (t) => {
    const wrong: string[] = [];
    for (const [house, amc] of HOUSES) for (const [held, gone] of OPEN) {
      const B = openName(house, held), A = openName(house, gone);
      const H = [holding('hB', B, 1, 22.22, 'c', amc)];
      const r = computeScopeReturns(FAMILY, irrOf(flowsA(A, 'c')), H);
      const ok = r2(r.contributions.rows[0]!.xirr) === 22.22 && r.reconciliation.holdingsWithoutFlows.includes('hB' as Any)
        && r.reconciliation.redeemed.some((x: Any) => x.instrumentName === A);
      if (!ok) wrong.push(`${house}: ${held} <- ${gone}`);
    }
    t.diagnostic(`open case: wrong joins ${wrong.length} of ${OPEN.length * HOUSES.length}`);
    assert.equal(OPEN.length * HOUSES.length, 72);
    assert.deepEqual(wrong, []);
  });
});

// ---- (c), (m) one fund respelt in the IRR file still joins: the D9 name, T-24's three and TC-20's 30 ----------------
const Z = 'Zephyr Mutual Fund', Q = 'Quill Harbour Mutual Fund', S = 'Sample Mutual Fund', M = MERIDIAN;
const RESP: [string, string, string][] = [
  ['Sample Flexi Cap Fund - Regular Plan - Growth', 'SAMPLE FLEXI CAP FUND REGULAR PLAN GROWTH', S],
  ['Invented Meridian Flexi Cap Fund - Direct Plan - Growth', 'Invented Meridian Flexi Cap Fund Direct Growth', M],
  ['Invented Meridian Flexi Cap Fund - Direct Plan - Growth Option', 'INVENTED MERIDIAN FLEXI CAP FUND - DIRECT - GROWTH', M],
  ['Invented Meridian Opportunities Fund - Direct Plan - Growth', 'Invented Meridian Opp Fund Direct Growth', M],
  ['Zephyr Flexi Cap Fund - Direct Plan - Growth', 'ZEPHYR FLEXI CAP FUND DIRECT PLAN GROWTH', Z],
  ['Zephyr Flexi Cap Fund - Direct Plan - Growth', 'Zephyr Flexi Cap Fund Dir Gr', Z],
  ['Zephyr Flexi Cap Fund - Direct Plan - Growth', 'Zephyr Flexi Cap Fund - Direct - (G)', Z],
  ['Zephyr Flexi Cap Fund - Regular Plan - IDCW', 'Zephyr Flexi Cap Fund - Regular Plan - Income Distribution cum Capital Withdrawal', Z],
  ['Zephyr Flexi Cap Fund - Direct Plan - Growth', 'Zephyr Flexi Cap - Direct Plan - Growth', Z],
  ['Zephyr Emerging Opportunities Fund - Regular Plan - Growth', 'Zephyr Emerging Opp Fund Reg Growth', Z],
  ['Quill Harbour Large Cap Fund - Direct Plan - Growth', 'Quill Harbour Largecap Fund Direct Growth', Q],
  ['Quill Harbour Large Cap Fund - Direct Plan - Growth', 'Quill Large Cap Fund - Direct Growth', Q],
  ['Zephyr Large & Mid Cap Fund - Regular Plan - Growth', 'Zephyr Large and Mid Cap Fund Regular Growth', Z],
  ['Zephyr Banking & PSU Debt Fund - Direct Plan - Growth', 'ZEPHYR BANKING AND PSU DEBT FUND - DIRECT PLAN - GROWTH OPTION', Z],
  ['Zephyr Corporate Bond Fund - Regular Plan - Growth', 'Zephyr Corp Bond Fund Regular Growth', Z],
  ['Zephyr Nifty Next 50 Index Fund - Direct Plan - Growth', 'Zephyr Nifty Next 50 Index Fund Direct Growth', Z],
  ['Zephyr Gilt Fund - Direct Plan - Growth', 'Zephyr Gilt Fund-Direct Plan-Growth Option', Z],
  ['Zephyr Government Securities Fund - Regular Plan - Growth', 'Zephyr Govt Securities Fund Regular Growth', Z],
  ['Quill Harbour Balanced Advantage Fund - Direct Plan - IDCW Payout', 'Quill Harbour Balanced Advantage Fund Direct IDCW Payout', Q],
  ['Zephyr ELSS Tax Saver Fund - Regular Plan - Growth', 'Zephyr ELSS Tax Saver Fund Reg Gr', Z],
  ['Zephyr Multi Asset Allocation Fund - Direct Plan - Growth', 'Zephyr Multi Asset Alloc Fund Dir Growth', Z],
  ['Zephyr Small Cap Fund - Direct Plan - Growth', 'Zephyr Smallcap Fund (Direct) (Growth)', Z],
  ['Zephyr Focused Equity Fund - Regular Plan - Growth', 'Zephyr Focused Equity Fund - Regular Growth Plan', Z],
  ['Quill Harbour Global Innovation Fund of Fund - Direct Plan - Growth', 'Quill Harbour Global Innovation FoF Direct Growth', Q],
  ['Zephyr Infrastructure Fund - Regular Plan - Growth', 'Zephyr Infra Fund Regular Growth', Z],
  ['Zephyr Pharma and Healthcare Fund - Direct Plan - Growth', 'Zephyr Pharma & Healthcare Fund Direct Growth', Z],
  ['Zephyr Arbitrage Fund - Regular Plan - Growth', 'Zephyr Arbitrage Fund Regular Plan Growth Option', Z],
  ['Zephyr Flexi Cap Fund - Direct Plan - Growth', 'Zephyr Flexi Cap Direct Growth', Z],
  ['Zephyr Money Market Fund - Direct Plan - Growth', 'Zephyr Money Market Fund Dir Plan Gr', Z],
  ['Zephyr Value Fund - Regular Plan - IDCW Reinvestment', 'Zephyr Value Fund Regular IDCW Reinvest', Z],
  ['Zephyr Bluechip Fund - Direct Plan - Growth', 'Zephyr Blue Chip Fund Direct Growth', Z],
  ['Zephyr Liquid Fund - Direct Plan - Growth', 'Zephyr Liquid Fund - Growth - Direct Plan', Z],
  ['Zephyr Nifty 50 Index Fund - Regular Plan - Growth', 'ZEPHYR NIFTY 50 INDEX FUND REGULAR GROWTH', Z],
  ['Zephyr Overnight Fund - Direct Plan - Growth', 'Zephyr Overnight Fund Direct Plan Growth Option (G)', Z],
];
/** Refused by the legacy join and by this one alike (the matcher misses them; TC-20 item 2): the holding keeps its base. */
const STILL_REFUSED = new Set(['Zephyr Blue Chip Fund Direct Growth', 'Zephyr Govt Securities Fund Regular Growth']);

describe('W-143 (c), (m): one fund respelt in the IRR file still joins (34 respellings, each beside a sibling with its own flows)', () => {
  test('32 of 34 join their holding through the engine (12.00%, source irr); "Blue Chip" and "Govt Securities" stay refused, as today', (t) => {
    const wrong: string[] = []; let joined = 0;
    for (const [base, irrName, amc] of RESP) {
      const sib = `${amc.split(' Mutual')[0]} Liquid Overnight Plus Fund - Direct Plan - Growth`;
      const H = [holding('h', base, 1, 22.22, 'c', amc), holding('s', sib, 1, 1, 'c', amc)];
      const fund = [...flowsA(irrName, 'c'), ...flowsB(sib, 'c')];
      const ids = matcherJoin(H, fund)('c' as Any, irrName);
      const r = computeScopeReturns(FAMILY, irrOf(fund), H);
      const x = r2(r.contributions.rows.find((l: Any) => l.label === base)!.xirr);
      const isJoined = ids.length === 1 && ids[0] === 'h' && x === 12;
      if (isJoined) joined++;
      if (isJoined === STILL_REFUSED.has(irrName)) wrong.push(`${irrName}: joined ${isJoined}, XIRR ${x}`);
      if (!isJoined) assert.equal(x, 22.22, `${irrName} keeps its base XIRR`);
    }
    t.diagnostic(`respellings joined ${joined} of ${RESP.length}`);
    assert.equal(RESP.length, 34);
    assert.deepEqual(wrong, []);
    assert.equal(joined, 32);
  });
});

// ---- (h) to (l) TC-20's six extra cases, and the ticket's rule-4 case (d) ----------------------------------------------
type Case = [string, [string, string][], [string, 'A' | 'B'][], Record<string, string[]>];
const ZF = 'Zephyr Flexi Cap Fund';
const EXTRA: Case[] = [
  ['(h) unstated plan, its own flows respelt, the other plan\'s redeemed flows earlier in the file: none joins',
    [['h', `${ZF} - Growth`]], [[`${ZF} - Direct Plan - Growth`, 'A'], ['ZEPHYR FLEXI CAP FUND GROWTH', 'B']],
    { [`${ZF} - Direct Plan - Growth`]: [], 'ZEPHYR FLEXI CAP FUND GROWTH': [] }],
  ['(i) one fund in two folios spelt differently, one IRR name: both join',
    [['h1', `${ZF} - Direct Plan - Growth`], ['h2', `${ZF} Direct Growth`]], [[`${ZF} - Direct Plan - Growth`, 'A']],
    { [`${ZF} - Direct Plan - Growth`]: ['h1', 'h2'] }],
  ['(j) Direct (exact) and an unstated-plan holding without flows: the unstated one refuses',
    [['d', `${ZF} - Direct Plan - Growth`], ['u', `${ZF} - Growth`]], [[`${ZF} - Direct Plan - Growth`, 'A']],
    { [`${ZF} - Direct Plan - Growth`]: ['d'] }],
  ['(k) Direct and Regular held, the IRR file only "Dir Gr": Direct joins, Regular refuses',
    [['d', `${ZF} - Direct Plan - Growth`], ['r', `${ZF} - Regular Plan - Growth`]], [[`${ZF} Dir Gr`, 'A']],
    { [`${ZF} Dir Gr`]: ['d'] }],
  ['(l1) three holdings of one scheme (Direct G, Regular G without flows, Direct IDCW)',
    [['d', `${ZF} - Direct Plan - Growth`], ['r', `${ZF} - Regular Plan - Growth`], ['i', `${ZF} - Direct Plan - IDCW`]],
    [[`${ZF} - Direct Plan - Growth`, 'A'], [`${ZF} - Direct Plan - IDCW`, 'B']],
    { [`${ZF} - Direct Plan - Growth`]: ['d'], [`${ZF} - Direct Plan - IDCW`]: ['i'] }],
  ['(l2) the same three, every IRR name respelt',
    [['d', `${ZF} - Direct Plan - Growth`], ['r', `${ZF} - Regular Plan - Growth`], ['i', `${ZF} - Direct Plan - IDCW`]],
    [['ZEPHYR FLEXI CAP FUND REGULAR GROWTH', 'A'], ['ZEPHYR FLEXI CAP FUND DIRECT GROWTH', 'B'], ['ZEPHYR FLEXI CAP FUND DIRECT IDCW', 'A']],
    { 'ZEPHYR FLEXI CAP FUND REGULAR GROWTH': ['r'], 'ZEPHYR FLEXI CAP FUND DIRECT GROWTH': ['d'], 'ZEPHYR FLEXI CAP FUND DIRECT IDCW': ['i'] }],
  ['(d) two holdings of different names, neither in the IRR file, one unheld IRR name similar to both: neither joins',
    [['p', 'Zephyr Nifty India Consumption Index Fund - Direct Plan - Growth'], ['q', 'Zephyr Nifty India Manufacturing Index Fund - Direct Plan - Growth']],
    [['Zephyr Nifty India Digital Index Fund - Direct Plan - Growth', 'A']],
    { 'Zephyr Nifty India Digital Index Fund - Direct Plan - Growth': [] }],
];

describe('W-143 (d), (h) to (l): the extra cases through matcherJoin and computeScopeReturns', () => {
  for (const [what, hs, fs, expected] of EXTRA) {
    test(what, () => {
      const H = hs.map(([id, n]) => holding(id, n, 1, 22.22, 'c', Z));
      const fund = fs.flatMap(([n, k]) => (k === 'A' ? flowsA(n, 'c') : flowsB(n, 'c')));
      const j = matcherJoin(H, fund);
      for (const [n, ids] of Object.entries(expected)) assert.deepEqual([...j('c' as Any, n)].sort(), [...ids].sort(), n);
      const joined = new Set(Object.values(expected).flat());
      const r = computeScopeReturns(FAMILY, irrOf(fund), H);
      assert.deepEqual([...r.reconciliation.holdingsWithoutFlows].sort(), H.map((h) => h.id).filter((id) => !joined.has(id)).sort());
      for (const h of H) if (!joined.has(h.id)) assert.equal(r2(r.contributions.rows.find((l: Any) => l.holdingIds.includes(h.id))!.xirr), 22.22);
    });
  }
});

// ---- (b) the reviewers' two cases: every holding without flows keeps its base XIRR and the D11 note counts them all ----
describe('W-143 (b): the reviewers\' long-name families', () => {
  const check = (holdings: Any[], fund: Any[], expectWithout: string[]) => {
    const review = reviewOf(holdings);
    const rr = returnsForReview(review, irrOf(fund));
    const vm: Any = buildReturnsVM(rr, review);
    const fam = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    assert.deepEqual([...fam.reconciliation.holdingsWithoutFlows].sort(), [...expectWithout].sort());
    for (const id of expectWithout) {
      const h = holdings.find((x) => x.id === id)!;
      const line = fam.contributions.rows.find((l: Any) => l.holdingIds.includes(id))!;
      assert.equal(r2(line.xirr), h.xirr.v, `${h.instrumentName} keeps its base XIRR`);
    }
    const famVM = vm.scopes.find((x: Any) => x.kind === 'family');
    const baseKeys = new Set(fam.contributions.rows.filter((l: Any) => l.holdingIds.every((id: string) => expectWithout.includes(id))).map((l: Any) => l.key));
    for (const l of famVM.lists) for (const r of l.rows) assert.equal(r.xirrSource, baseKeys.has(r.key) ? 'base' : 'irr', r.label);
    const names = famVM.notes.map((n: Any) => holdingsWithoutFlowsNames(n)).find((x: Any) => x !== null);
    assert.ok(names, 'the D11 note is shown');
    assert.equal(names.length, expectWithout.length);
  };
  test('V-139b shape: Quartz with flows, Beryl and Agate without (long "Lantern ... Harbour Collection" names, no AMC label)', () => {
    const nm = (w: string) => `Invented ${w} Lantern ${w} Harbour Collection - Series ${w} - Variant ${w} Accumulating`;
    const H = [holding('q', nm('Quartz'), 3, 8.5, 'cl_1', null), holding('b', nm('Beryl'), 1, 8.75, 'cl_1', null), holding('a', nm('Agate'), 1, 27.3, 'cl_1', null)];
    check(H, flowsA(nm('Quartz'), 'cl_1'), ['b', 'a']);
  });
  test('V-137b shape: 15 ~97-character names, one covered, 14 without flows', () => {
    const W = ['Alder', 'Birch', 'Cedar', 'Holly', 'Larch', 'Maple', 'Olive', 'Hazel', 'Rowan', 'Aspen', 'Ebony', 'Lotus', 'Mango', 'Peach', 'Lemon'];
    const nm = (w: string) => `Sample ${w} Opportunities Fund - Regular Plan - Growth - Institutional Series Two Long Name Extra`;
    const H = W.map((w, i) => holding(`h${i}`, nm(w), 1, 10 + i, 'cl_A', null));
    check(H, [tx(nm('Alder'), 0, -100000, 'cl_A'), tx(nm('Alder'), 365, 105000, 'cl_A')], H.slice(1).map((h) => h.id));
  });
});

// ---- (e), (f) the plan pair on the screen's VM, the Contributors slide, the Fund IRR sheet and the holdings Grand Total ----
const PA = 'Invented Meridian Flexi Cap Long Horizon Equity Savings Strategy Scheme Quantitative Fund - Direct Plan - Growth Option';
const PB = 'Invented Meridian Flexi Cap Long Horizon Equity Savings Strategy Scheme Quantitative Fund - Regular Plan - Growth Option';

describe('W-143 (e), (f): the plan pair (Direct 2 Cr, Regular 1 Cr) on every output the join reaches', () => {
  const holdings = [holding('hA', PA, 2, 11.11, 'cl_1'), holding('hB', PB, 1, 22.22, 'cl_1')];
  const both = [...flowsA(PA, 'cl_1'), ...flowsB(PB, 'cl_1')];
  const review = reviewOf(holdings);
  const rr = returnsForReview(review, irrOf(both));
  const vm: Any = buildReturnsVM(rr, review);
  const fam = vm.scopes.find((s: Any) => s.kind === 'family');
  test('screen VM: Direct 12.00% (8.00 pp), Regular -5.00% (-1.67 pp), both from the IRR file', () => {
    const rows = fam.lists.flatMap((l: Any) => l.rows);
    const a = rows.find((r: Any) => r.label === PA), b = rows.find((r: Any) => r.label === PB);
    assert.equal(a.xirrSource, 'irr'); assert.equal(b.xirrSource, 'irr');
    const res = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    const line = (n: string) => res.contributions.rows.find((l: Any) => l.label === n)!;
    assert.equal(r2(line(PA).xirr), 12); assert.equal(r2(line(PB).xirr), -5);
    assert.equal(r2(line(PA).contributionPp), 8); assert.equal(r2(line(PB).contributionPp), -1.67);
    assert.deepEqual(res.reconciliation.redeemed, []);
  });
  test('Contributors and laggards slide (renderC24): the Regular row prints -5.00% and -1.67 pp', async () => {
    const { inv } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    const lines: string[] = [];
    for (const s of inv.slides) for (const id of ['contributors', 'laggards', 'drags'] as const) {
      const tb = s.tables.find((x: Any) => x.name === C24_NAMES.table(id));
      if (tb) for (const r of tb.rows.slice(1)) lines.push(r.cells.map((c: Any) => c.text).join(' | '));
    }
    const reg = lines.filter((l) => l.startsWith(PB) || l.includes('Regular Plan'));
    assert.ok(reg.length > 0, lines.join('\n'));
    for (const l of reg) { assert.match(l, /-5\.00%/); assert.match(l, /-1\.67 pp/); assert.doesNotMatch(l, /12\.00%/); }
  });
  test('Fund IRR sheet: each instrument node has Holdings 1 and nothing is "Redeemed"', () => {
    const sheet: Any = fundIrrSheet({ record() {} } as Any, vm);
    const col = (h: string) => sheet.columns.findIndex((c: Any) => c.header === h);
    const tree = sheet.rows.filter((r: Any) => r[col('Part')]?.v === 'Tree' && r[col('Level')]?.v === 'Instrument');
    assert.deepEqual(tree.map((r: Any) => [r[col('Label')].v, r[col('Holdings')]?.v, r[col('Redeemed')]]).sort(),
      [[PA, 1, null], [PA, 1, null], [PB, 1, null], [PB, 1, null]]);
    const res = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    const nodes = res.tree.filter((n: Any) => n.level === 'instrument');
    assert.deepEqual(nodes.map((n: Any) => [n.label, n.holdingIds.length, n.redeemed === true]).sort(), [[PA, 1, false], [PB, 1, false]]);
  });
  test('holdings table Grand Total (irrAggregateFor): both with flows 3.50%; Regular without flows: the partial-coverage dash', () => {
    const g = irrAggregateFor(rr, 'cl_1' as Any, { holdingIds: ['hA', 'hB'] as Any })!;
    assert.equal(r2(g.fund), 3.5);
    const rr2 = returnsForReview(review, irrOf(flowsA(PA, 'cl_1')));
    const g2 = irrAggregateFor(rr2, 'cl_1' as Any, { holdingIds: ['hA', 'hB'] as Any })!;
    assert.equal(g2.fund.kind, 'missing');
    assert.match(String((g2.fund as Any).reason), /covers 1 of 2 holdings/);
  });
});
