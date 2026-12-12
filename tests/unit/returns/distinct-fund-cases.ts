// The invented fund names of the guarded-join tests (W-143): T-24's 44 pairs, TC-20's open case, respellings and extra
// cases, TC-23's registrar shapes and V-147b's shapes and risk cases, as join cases with the expected IRR name per holding.
// Shared by distinct-fund-join.test.ts and distinct-fund-join-cases.test.ts. Not a test file itself. Every name is invented.

const MERIDIAN = 'Invented Meridian Mutual Fund';

export const FILL = ['Long', 'Horizon', 'Equity', 'Savings', 'Strategy', 'Scheme', 'Quantitative', 'Allocation', 'Programme', 'Wealth', 'Builder', 'Portfolio', 'Selection', 'Prime', 'Value', 'Discovery', 'Leaders', 'Momentum', 'Quality', 'Focus'];
export const KINDS: Record<string, [string, string, string]> = {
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
export function pair(kind: string, L: number): [string, string] {
  const [head, a, b] = KINDS[kind]!;
  const longer = Math.max(a.length, b.length);
  let mid = ''; let i = 0;
  while (head.length + mid.length + longer + 2 < L && i < 40) { mid += ' ' + FILL[i % FILL.length]; i++; }
  return [`${head}${mid} ${a}`, `${head}${mid} ${b}`];
}
export const PAIRS = Object.keys(KINDS).flatMap((k) => [60, 90, 120, 150].map((L) => ({ kind: k, L, ab: pair(k, L) })));
export const respell = (s: string): string => s.replace(/ Plan/g, '').replace(/ Option/g, '').replace(/ - /g, ' ');

export const OPEN: [string, string][] = [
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
export const HOUSES: [string, string][] = [['Zephyr', 'Zephyr Mutual Fund'], ['Quill Harbour', 'Quill Harbour Mutual Fund']];
export const openName = (house: string, s: string): string => `${house} ${s}${/Fund of Fund|Plan$/.test(s) ? ' - Direct Plan - Growth' : ' Fund - Direct Plan - Growth'}`;

export const Z = 'Zephyr Mutual Fund'; const Q = 'Quill Harbour Mutual Fund', S = 'Sample Mutual Fund', M = MERIDIAN;
export const RESP: [string, string, string][] = [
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

export type Case = [string, [string, string][], [string, 'A' | 'B'][], Record<string, string[]>];
export const ZF = 'Zephyr Flexi Cap Fund';
export const EXTRA: Case[] = [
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
// ---- Join cases: { g: group, id, hold: [id, name, amc, client], irr: [name, client], exp: holding id -> IRR name | null } ----
export type JoinCase = { g: string; id: string; hold: [string, string, string | null, string][]; irr: [string, string][]; exp: Record<string, string | null> };
const PLACEMENTS = ['one-client-both-flows', 'one-client-B-first-in-file', 'one-client-B-without-flows', 'one-client-irr-respelt', 'two-clients-both-flows', 'two-clients-B-without-flows'];
const SIB = (amc: string): string => `${amc.split(' Mutual')[0]} Liquid Overnight Plus Fund - Direct Plan - Growth`;
const F0 = 'Zephyr Flexi Cap Fund - Direct Plan - Growth';
/** TC-23's registrar and platform shapes of ONE fund, each beside a sibling with its own flows. */
export const MORE20: [string, string, string][] = [
  [F0, 'Zephyr Flexi Cap Fund-Direct-Growth', Z],
  [F0, 'Zephyr Flexi Cap Fund Direct-Growth (Non-Demat)', Z],
  [F0, 'Zephyr Flexi Cap Fund - DP - GR', Z],
  [F0, 'Zephyr Flexi Cap Fund Dir-G', Z],
  [F0, 'Zephyr Flexi Cap Fund (formerly Zephyr Multi Cap Fund) - Direct Plan - Growth', Z],
  [F0, 'ZFCDG - Zephyr Flexi Cap Fund Direct Growth', Z],
  [F0, 'Zephyr Flexi Cap Fund - Growth', Z],
  ['Zephyr Small Cap Fund - Growth', 'Zephyr Small Cap Fund - Regular Plan - Growth', Z],
  ['Zephyr Balanced Advantage Fund - Direct Plan - IDCW', 'Zephyr Balanced Advantage Fund - Direct Plan - Dividend', Z],
  ['Zephyr Balanced Advantage Fund - Direct Plan - IDCW', 'Zephyr Balanced Advantage Fund - Direct Plan - IDCW Payout', Z],
  ['Zephyr Nifty 50 Index Fund - Direct Plan - Growth', 'Zephyr Nifty50 Index Fund Direct Growth', Z],
  ['Zephyr US Equity Fund of Fund - Direct Plan - Growth', 'Zephyr US Equity FOF Direct Growth', Z],
  ['Zephyr ELSS Tax Saver Fund - Direct Plan - Growth', 'Zephyr Tax Saver (ELSS) Fund Direct Growth', Z],
  ['Quill Harbour Large Cap Fund - Direct Plan - Growth', 'Quill Large Cap Fund - Direct Growth', 'QH Mutual Fund'],
  ['Quill Harbour Large Cap Fund - Direct Plan - Growth', 'Quill Harbour Large Cap Fund Direct Growth', 'Quill Harbour Asset Management Company Limited'],
  ['Zephyr Large Cap Fund - Direct Plan - Growth', 'Zephyr Bluechip Fund - Direct Plan - Growth', Z],
  ['Zephyr Gilt Fund - Direct Plan - Growth', 'Zephyr Gilt Fund - Direct Plan - Growth - Bonus', Z],
  ['Zephyr Corporate Bond Fund - Direct Plan - Monthly IDCW', 'Zephyr Corporate Bond Fund Direct Monthly Dividend', Z],
  ['Zephyr Liquid Fund - Direct Plan - Daily IDCW Reinvestment', 'Zephyr Liquid Fund Direct Daily Dividend Reinvest', Z],
  ['Zephyr Midcap 150 Index Fund - Direct Plan - Growth', 'Zephyr Nifty Midcap 150 Index Fund Direct Growth', Z],
];
/** "Growth - Bonus" names the Bonus option, a different instrument: refusing it is the right answer (TC-23 expected a join). */
const BONUS = 'Zephyr Gilt Fund - Direct Plan - Growth - Bonus';
const OD = 'Invented Orion Flexi Cap Fund - Direct Plan - Growth', OP = 'Invented Orion Balanced Advantage Fund - Regular Plan - IDCW Payout';
const ON = 'Invented Orion Nifty 50 Index Fund - Direct Plan - Growth', OA = 'Invented Orion Mutual Fund';
/** V-147b's 22 shapes of one fund (holding, IRR spelling), each in four placements. */
export const SHAPES: [string, string, string][] = [
  ['Dir Gr', OD, 'Invented Orion Flexi Cap Fund Dir Gr'],
  ['Dir-G', OD, 'Invented Orion Flexi Cap Fund - Dir - G'],
  ['upper + Growth Option', OD, 'INVENTED ORION FLEXI CAP FUND - DIRECT PLAN - GROWTH OPTION'],
  ['no spaces at dashes', OD, 'Invented Orion Flexi Cap Fund-DIRECT PLAN-GROWTH'],
  ['(Demat) suffix', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth (Demat)'],
  ['- Non Demat suffix', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth - Non Demat'],
  ['ISIN suffix', OD, 'Invented Orion Flexi Cap Fund - Direct Growth - INF000A01AB2'],
  ['ISIN prefix', OD, 'INF000A01AB2 Invented Orion Flexi Cap Fund Direct Growth'],
  ['ISIN after slash', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth / INF000A01AB2'],
  ['folio in name', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth (Folio 12345678)'],
  ['scheme code bracket', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth (OFCDG)'],
  ['scheme code prefix', OD, 'OFCDG - Invented Orion Flexi Cap Fund Direct Growth'],
  ['(Erstwhile ...)', OD, 'Invented Orion Flexi Cap Fund (Erstwhile Invented Orion Multicap Fund) - Direct Growth'],
  ['(formerly ...) word-only', OD, 'Invented Orion Flexi Cap Fund (formerly known as Invented Orion Equity Fund) - Direct Plan - Growth'],
  ['house first word dropped', OD, 'Orion Flexi Cap Fund - Direct Plan - Growth'],
  ['Flexicap joined', OD, 'Invented Orion Flexicap Fund - Direct Plan - Growth'],
  ['Growth Plan tail', OD, 'Invented Orion Flexi Cap Fund - Direct Plan - Growth Plan'],
  ['Reg IDCW-P', OP, 'Invented Orion Balanced Advantage Fund Reg IDCW-P'],
  ['Dividend Payout (old)', OP, 'Invented Orion Balanced Advantage Fund - Regular Plan - Dividend Payout'],
  ['Reg Div Payout short', OP, 'Invented Orion Balanced Advantage Fund Reg Div Payout'],
  ['Nifty index (formerly ...) with no number', ON, 'Invented Orion Nifty 50 Index Fund - Direct Plan - Growth (formerly Invented Orion Index Fund Nifty Plan)'],
  ['Nifty Index Fund word order', ON, 'Invented Orion Index Fund - Nifty 50 Plan - Direct Growth'],
];
/** V-147b's ten risk cases: two DIFFERENT funds (or two spellings of one) beside a cleaned part. */
const RISK: [string, [string, string][], string[], Record<string, string | null>][] = [
  ['IDCW-P vs held Reinvestment no flows', [['r', 'Invented Orion Balanced Advantage Fund - Regular Plan - IDCW Reinvestment']], ['Invented Orion Balanced Advantage Fund Reg IDCW-P'], { r: null }],
  ['IDCW-R vs held Payout no flows', [['p', OP]], ['Invented Orion Balanced Advantage Fund Reg IDCW-R'], { p: null }],
  ['ISIN differs', [['h', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth INF000A01AB2']], ['Invented Orion Flexi Cap Fund - Direct Plan - Growth INF000A01AC9'], { h: null }],
  ['ISIN differs, plan-less', [['h', 'Invented Orion Flexi Cap Fund Growth (INF000A01AB2)']], ['Invented Orion Flexi Cap Fund Growth (INF000A01ZZ1)'], { h: null }],
  ['formerly names a different held fund', [['m', 'Invented Orion Multi Cap Fund - Direct Plan - Growth']], ['Invented Orion Flexi Cap Fund (formerly Invented Orion Multi Cap Fund) - Direct Plan - Growth'], { m: null }],
  ['formerly bracket hides Mid in Large and Mid', [['l', 'Invented Orion Large Cap Fund - Direct Plan - Growth']], ['Invented Orion Large and Mid Cap Fund (formerly Invented Orion Large Cap Fund) - Direct Plan - Growth'], { l: null }],
  ['demat Regular vs held Direct no flows', [['d', OD]], ['Invented Orion Flexi Cap Fund - Regular Plan - Growth (Demat)'], { d: null }],
  ['folio vs Nifty 50 / Next 50', [['n', ON]], ['Invented Orion Nifty Next 50 Index Fund - Direct Plan - Growth (Folio 50123)'], { n: null }],
  ['two demat spellings, plan pair, both held', [['d', OD], ['r', 'Invented Orion Flexi Cap Fund - Regular Plan - Growth']], ['Invented Orion Flexi Cap Fund Direct Growth (Non-Demat)', 'Invented Orion Flexi Cap Fund Regular Growth (Non-Demat)'], { d: 'Invented Orion Flexi Cap Fund Direct Growth (Non-Demat)', r: 'Invented Orion Flexi Cap Fund Regular Growth (Non-Demat)' }],
  ['demat + non-demat same fund, both IRR names, one holding', [['d', OD]], ['Invented Orion Flexi Cap Fund Direct Growth (Demat)', 'Invented Orion Flexi Cap Fund Direct Growth (Non-Demat)'], { d: null }],
];

/** V-147b's 26 adversarial cases of its re-check (amc "Invented Lyra Mutual Fund"): [id, holdings, IRR names, expected]. */
export const ADV: [string, [string, string][], string[], Record<string, string | null>][] = [
  ["1 two ISINs, same words", [["h", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth INF100L01AB3"]], ["Invented Lyra Flexi Cap Fund - Direct Plan - Growth INF100L01CD5"], {"h":null}],
  ["2 two ISINs in brackets, plan-less", [["h", "Invented Lyra Flexi Cap Fund Growth (INF100L01AB3)"]], ["Invented Lyra Flexi Cap Fund Growth (INF100L01ZZ7)"], {"h":null}],
  ["3 ISIN on holding, IRR other plan with ISIN", [["h", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth - INF100L01AB3"]], ["Invented Lyra Flexi Cap Fund - Regular Plan - Growth - INF100L01AC1"], {"h":null}],
  ["4 ISIN-lookalike word hides the fund word", [["h", "Invented Lyra Technology INFOTECH2025 Fund - Direct Plan - Growth"]], ["Invented Lyra Technology Fund - Direct Plan - Growth"], {"h":null}],
  ["5 ISIN-lookalike word in IRR name", [["h", "Invented Lyra Technology Fund - Direct Plan - Growth"]], ["Invented Lyra Technology INFOTECH2025 Fund - Direct Plan - Growth"], {"h":null}],
  ["6 formerly X where X is held, no flows", [["m", "Invented Lyra Multi Cap Fund - Direct Plan - Growth"]], ["Invented Lyra Flexi Cap Fund (formerly Invented Lyra Multi Cap Fund) - Direct Plan - Growth"], {"m":null}],
  ["7 formerly X held; both names held, only renamed has flows", [["m", "Invented Lyra Multi Cap Fund - Direct Plan - Growth"], ["f", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth"]], ["Invented Lyra Flexi Cap Fund (formerly Invented Lyra Multi Cap Fund) - Direct Plan - Growth"], {"m":null,"f":"Invented Lyra Flexi Cap Fund (formerly Invented Lyra Multi Cap Fund) - Direct Plan - Growth"}],
  ["8 option only inside formerly bracket vs held Growth", [["g", "Invented Lyra Balanced Advantage Fund - Direct Plan - Growth"]], ["Invented Lyra Balanced Advantage Fund - Direct Plan (formerly Dividend Option)"], {"g":null}],
  ["9 option only inside erstwhile bracket vs held IDCW", [["i", "Invented Lyra Balanced Advantage Fund - Direct Plan - IDCW"]], ["Invented Lyra Balanced Advantage Fund - Direct Plan (Erstwhile Growth Option)"], {"i":null}],
  ["10 plan only inside formerly bracket vs held Regular", [["r", "Invented Lyra Liquid Fund - Regular Plan - Growth"]], ["Invented Lyra Liquid Fund (formerly Direct Plan) - Growth"], {"r":null}],
  ["11 numbers only inside formerly bracket", [["n", "Invented Lyra Nifty Index Fund - Direct Plan - Growth"]], ["Invented Lyra Nifty Index Fund (formerly Nifty Next 50) - Direct Plan - Growth"], {"n":null}],
  ["12 Demat Regular beside Direct no flows", [["d", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth"]], ["Invented Lyra Flexi Cap Fund - Regular Plan - Growth (Demat)"], {"d":null}],
  ["13 Non-Demat IDCW beside Growth no flows", [["g", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth"]], ["Invented Lyra Flexi Cap Fund - Direct Plan - IDCW (Non-Demat)"], {"g":null}],
  ["14 Demat Large and Mid beside Large Cap", [["l", "Invented Lyra Large Cap Fund - Direct Plan - Growth"]], ["Invented Lyra Large and Mid Cap Fund - Direct Plan - Growth (Demat)"], {"l":null}],
  ["15 folio beside Next 50", [["n", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth"]], ["Invented Lyra Nifty Next 50 Index Fund - Direct Plan - Growth (Folio 50123)"], {"n":null}],
  ["16 folio number equals index number", [["n", "Invented Lyra Nifty 100 Index Fund - Direct Plan - Growth"]], ["Invented Lyra Nifty Index Fund - Direct Plan - Growth Folio 100"], {"n":null}],
  ["17 folio hides series number", [["s", "Invented Lyra Fixed Term Plan Series 12 - Direct Plan - Growth"]], ["Invented Lyra Fixed Term Plan Series - Direct Plan - Growth (Folio No. 12)"], {"s":null}],
  ["18 IDCW-P beside held Reinvestment", [["r", "Invented Lyra Balanced Advantage Fund - Regular Plan - IDCW Reinvestment"]], ["Invented Lyra Balanced Advantage Fund Reg IDCW-P"], {"r":null}],
  ["19 Div-R beside held Payout", [["p", "Invented Lyra Balanced Advantage Fund - Regular Plan - IDCW Payout"]], ["Invented Lyra Balanced Advantage Fund Reg Div - R"], {"p":null}],
  ["20 IDCW-P beside held Growth", [["g", "Invented Lyra Balanced Advantage Fund - Regular Plan - Growth"]], ["Invented Lyra Balanced Advantage Fund Reg IDCW-P"], {"g":null}],
  ["21 both P and R spellings, held Payout and Reinvest, only P flows", [["p", "Invented Lyra Equity Savings Fund - Direct Plan - IDCW Payout"], ["r", "Invented Lyra Equity Savings Fund - Direct Plan - IDCW Reinvestment"]], ["Invented Lyra Equity Savings Fund Dir IDCW-P"], {"p":"Invented Lyra Equity Savings Fund Dir IDCW-P","r":null}],
  ["22 DP read as plan stays refused vs Regular", [["r", "Invented Lyra Flexi Cap Fund - Regular Plan - Growth"]], ["Invented Lyra Flexi Cap Fund - DP - GR"], {"r":null}],
  ["23 plan-less IRR vs held Direct + held Regular (Regular no flows)", [["d", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth"], ["r", "Invented Lyra Flexi Cap Fund - Regular Plan - Growth"]], ["Invented Lyra Flexi Cap Fund - Direct Plan - Growth", "Invented Lyra Flexi Cap Fund - Growth"], {"d":"Invented Lyra Flexi Cap Fund - Direct Plan - Growth","r":null}],
  ["24 Midcap 150 vs Nifty Midcap 150 stays refused", [["m", "Invented Lyra Midcap 150 Index Fund - Direct Plan - Growth"]], ["Invented Lyra Nifty Midcap 150 Index Fund Direct Growth"], {"m":null}],
  ["25 scheme-code prefix stays refused", [["h", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth"]], ["LFCDG - Invented Lyra Flexi Cap Fund Direct Growth"], {"h":null}],
  ["26 Demat + ISIN differ, two IRR forms", [["h", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth (Demat) INF100L01AB3"]], ["Invented Lyra Flexi Cap Fund - Direct Plan - Growth INF100L01AB3", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth INF100L01XY9"], {"h":"Invented Lyra Flexi Cap Fund - Direct Plan - Growth INF100L01AB3"}],
];
/** The financial re-check's five wrong joins at the fix round's head (15450da), by id in ADV. */
export const ADV_WRONG_AT_FIX_ROUND = ['4 ISIN-lookalike word hides the fund word', '5 ISIN-lookalike word in IRR name', '8 option only inside formerly bracket vs held Growth', '10 plan only inside formerly bracket vs held Regular', '11 numbers only inside formerly bracket'];
/** Fix 2's own adversarial cases: two DIFFERENT funds that differ only by, or beside, a cleaned part: [rule: why, holding, IRR name]. */
export const OWN_ADVERSARIAL: [string, string, string][] = [
  ["R1: plan beside the marker", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth", "Invented Lyra Flexi Cap Fund (Demat - Regular Plan) - Growth"],
  ["R1: option beside the marker", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth", "Invented Lyra Flexi Cap Fund - Direct Plan - Demat IDCW"],
  ["R1: index words beside the marker", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth", "Invented Lyra Nifty Next 50 Index Fund Demat - Direct Plan - Growth"],
  ["R1: Fund of Fund beside the marker", "Invented Lyra Gold ETF - Direct Plan - Growth", "Invented Lyra Gold ETF Fund of Fund (Non-Demat) - Direct Plan - Growth"],
  ["R1: series beside the marker", "Invented Lyra Fixed Maturity Plan Series 7 - Direct Plan - Growth", "Invented Lyra Fixed Maturity Plan Series 8 (Demat) - Direct Plan - Growth"],
  ["R2: plan inside an earlier bracket", "Invented Lyra Liquid Fund - Direct Plan - Growth", "Invented Lyra Liquid Fund (earlier Regular Plan) - Growth"],
  ["R2: option inside an erstwhile bracket", "Invented Lyra Liquid Fund - Direct Plan - IDCW", "Invented Lyra Liquid Fund - Direct Plan (erstwhile Bonus Option)"],
  ["R2: year inside a formerly bracket", "Invented Lyra Target Maturity Fund 2028 - Direct Plan - Growth", "Invented Lyra Target Maturity Fund (formerly 2027 Series) - Direct Plan - Growth"],
  ["R2: Fund of Fund inside a formerly bracket", "Invented Lyra Global Equity Fund - Direct Plan - Growth", "Invented Lyra Global Equity Fund (formerly Invented Lyra Global Equity Fund of Fund) - Direct Plan - Growth"],
  ["R2: payout inside a formerly bracket", "Invented Lyra Balanced Advantage Fund - Direct Plan - IDCW Payout", "Invented Lyra Balanced Advantage Fund - Direct Plan - IDCW (formerly Dividend Reinvestment)"],
  ["R2: old name is the held fund beside a wider one", "Invented Lyra Large Cap Fund - Direct Plan - Growth", "Invented Lyra Large and Mid Cap Fund (formerly Invented Lyra Large Cap Fund) - Direct Plan - Growth"],
  ["R2: Gr inside a formerly bracket", "Invented Lyra Liquid Fund - Direct Plan - IDCW", "Invented Lyra Liquid Fund - Direct Plan (formerly Gr)"],
  ["R3: 12-character lookalike INEQUITY2025", "Invented Lyra Equity Fund - Direct Plan - Growth", "Invented Lyra INEQUITY2025 Fund - Direct Plan - Growth"],
  ["R3: 12-character lookalike INFRA2030ABC", "Invented Lyra Infra Fund - Direct Plan - Growth", "Invented Lyra INFRA2030AB1 Fund - Direct Plan - Growth"],
  ["R3: two valid ISINs differ by the check digit", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth INF100L01AB3", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth (INF100L01AB4)"],
  ["R3: valid ISIN beside the other plan", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth", "Invented Lyra Flexi Cap Fund - Regular Growth INF100L01AB3"],
  ["R3: ISIN beside a missing index size", "Invented Lyra Nifty 100 Index Fund - Direct Plan - Growth", "Invented Lyra Nifty Index Fund INF100L01AB3 - Direct Plan - Growth"],
  ["R4: two-digit folio equals the index size", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth", "Invented Lyra Nifty Index Fund - Direct Plan - Growth (Folio 50)"],
  ["R4: folio equals the series number", "Invented Lyra Fixed Term Plan Series 12 - Direct Plan - Growth", "Invented Lyra Fixed Term Plan Series - Direct Plan - Growth (Folio No. 12)"],
  ["R4: three-digit folio equals the index size", "Invented Lyra Nifty 500 Index Fund - Direct Plan - Growth", "Invented Lyra Nifty Index Fund - Direct Plan - Growth Folio 500"],
  ["R4: four-digit folio equals the maturity year", "Invented Lyra Target Maturity 2030 Fund - Direct Plan - Growth", "Invented Lyra Target Maturity Fund - Direct Plan - Growth (Folio 2030)"],
  ["R4: long folio beside Next 50", "Invented Lyra Nifty 50 Index Fund - Direct Plan - Growth", "Invented Lyra Nifty Next 50 Index Fund - Direct Plan - Growth Folio 12345678"],
  ["R4: long folio beside the other plan", "Invented Lyra Flexi Cap Fund - Direct Plan - Growth", "Invented Lyra Flexi Cap Fund - Regular Plan - Growth (Folio 98765432)"],
  ["R5: IDCW-R beside a held payout", "Invented Lyra Balanced Advantage Fund - Regular Plan - IDCW Payout", "Invented Lyra Balanced Advantage Fund Reg IDCW-R"],
  ["R5: Div-P beside a held reinvestment", "Invented Lyra Value Fund - Regular Plan - IDCW Reinvestment", "Invented Lyra Value Fund Reg Div-P"],
  ["R5: -P after a word that is not IDCW", "Invented Lyra Liquid Fund - Direct Plan - Growth", "Invented Lyra Liquid Fund Direct Series-P Growth"],
  ["R5: -P after Growth beside a held IDCW", "Invented Lyra Balanced Advantage Fund - Regular Plan - IDCW", "Invented Lyra Balanced Advantage Fund - Regular Plan - Growth-P"],
  ["R5: Div-R beside a held Bonus", "Invented Lyra Balanced Advantage Fund - Regular Plan - Bonus", "Invented Lyra Balanced Advantage Fund Reg Div-R"],
];

/** The 523 cases of V-147b (TC-23's 399, V-147b's 88 shapes, its 10 risk and 26 adversarial cases), with the expected IRR name per holding. */
export function joinCases(): JoinCase[] {
  const out: JoinCase[] = [];
  for (const [house, amc] of HOUSES) for (const [held, gone] of OPEN) {
    out.push({ g: 'open72', id: `${house}: ${held} <- ${gone}`, hold: [['hB', openName(house, held), amc, 'C1']], irr: [[openName(house, gone), 'C1']], exp: { hB: null } });
  }
  for (const p of PAIRS) for (const s of PLACEMENTS) {
    const [A, B] = p.ab; const cA = 'C1', cB = s.startsWith('two') ? 'C2' : 'C1';
    const hold: JoinCase['hold'] = [['hA', A, MERIDIAN, cA], ['hB', B, MERIDIAN, cB]];
    let irr: [string, string][]; let exp: Record<string, string | null>;
    if (s === 'one-client-B-first-in-file') { irr = [[B, cB], [A, cA]]; exp = { hA: A, hB: B }; }
    else if (s === 'one-client-irr-respelt') { irr = [[respell(A), cA], [respell(B), cB]]; exp = { hA: respell(A), hB: respell(B) }; }
    else if (s.endsWith('without-flows')) { irr = [[A, cA], ...(cB !== cA ? [['Invented Other House Gold Fund', cB] as [string, string]] : [])]; exp = { hA: A, hB: null }; }
    else { irr = [[A, cA], [B, cB]]; exp = { hA: A, hB: B }; }
    out.push({ g: 'pairs264', id: `${p.kind} | ${s} | ${B}`, hold, irr, exp });
  }
  for (const [b, i, amc] of RESP) out.push({ g: 'resp34', id: `${b} ~ ${i}`, hold: [['h', b, amc, 'C1'], ['s', SIB(amc), amc, 'C1']], irr: [[i, 'C1'], [SIB(amc), 'C1']], exp: { h: i, s: SIB(amc) } });
  // TC-20's six extra cases as TC-23 wrote them (the unstated-plan holding's own respelt name expected to join)
  for (const [desc, hs, fs, ex] of EXTRA.slice(0, 6)) {
    const exp: Record<string, string | null> = {}; for (const [id] of hs) exp[id] = null;
    for (const [n, ids] of Object.entries(ex)) for (const id of ids) exp[id] = n;
    if (desc.startsWith('(h)')) exp.h = 'ZEPHYR FLEXI CAP FUND GROWTH';
    out.push({ g: 'extra6', id: desc, hold: hs.map(([id, n]) => [id, n, Z, 'C1'] as [string, string, string, string]), irr: fs.map(([n]) => [n, 'C1'] as [string, string]), exp });
  }
  const sib = 'Zephyr Liquid Overnight Plus Fund - Direct Plan - Growth';
  for (const [b, i, amc] of MORE20) out.push({ g: 'more20', id: `${b} ~ ${i} [${amc}]`, hold: [['h', b, amc, 'C1'], ['s', sib, amc, 'C1']], irr: [[i, 'C1'], [sib, 'C1']], exp: { h: i === BONUS ? null : i, s: sib } });
  for (const [id, u] of [['plan-less spelling', 'Zephyr Flexi Cap Fund - Growth'], ['"Dir Gr" spelling', 'Zephyr Flexi Cap Fund Dir Gr'], ['"Direct Plan Growth Option" spelling', 'Zephyr Flexi Cap Fund - Direct Plan - Growth Option']]) {
    out.push({ g: 'folio', id: `two folios: exact Direct + ${id}, one IRR name`, hold: [['d', F0, Z, 'C1'], ['u', u!, Z, 'C1']], irr: [[F0, 'C1']], exp: { d: F0, u: F0 } });
  }
  for (const [id, h, irr] of SHAPES) {
    const s = h.includes('Direct') ? h.replace('Direct', 'Regular') : h.replace('Regular', 'Direct');
    out.push({ g: 'shape-alone', id, hold: [['h', h, OA, 'C1']], irr: [[irr, 'C1']], exp: { h: irr } });
    out.push({ g: 'shape-sibling-own-flows', id, hold: [['h', h, OA, 'C1'], ['s', s, OA, 'C1']], irr: [[irr, 'C1'], [s, 'C1']], exp: { h: irr, s } });
    out.push({ g: 'shape-sibling-no-flows', id, hold: [['h', h, OA, 'C1'], ['s', s, OA, 'C1']], irr: [[irr, 'C1']], exp: { h: irr, s: null } });
    out.push({ g: 'shape-is-other-plan', id, hold: [['s', s, OA, 'C1']], irr: [[irr, 'C1']], exp: { s: null } });
  }
  for (const [id, hs, irr, exp] of RISK) out.push({ g: 'risk', id, hold: hs.map(([i, n]) => [i, n, OA, 'C1'] as [string, string, string, string]), irr: irr.map((n) => [n, 'C1'] as [string, string]), exp });
  for (const [id, hs, irr, exp] of ADV) out.push({ g: 'adv', id, hold: hs.map(([i, n]) => [i, n, 'Invented Lyra Mutual Fund', 'C1'] as [string, string, string, string]), irr: irr.map((n) => [n, 'C1'] as [string, string]), exp });
  return out;
}

/** V-147a's three books whose answer depended on the order at 5415fe3: [holding name, client, amc][] and [IRR name, client][]. */
export const ORDER_BOOKS: { h: [string, string, string | null][]; f: [string, string][] }[] = [
  {"h":[["Zephyr - Large and Mid Cap - Fund - Regular - Gr","C0","Zephyr Mutual Fund"],["Zephyr Large Cap Fund Regular Growth","C0","Zephyr Mutual Fund"],["Zephyr - Liquid - Fund - Dividend","C0","Zephyr Mutual Fund"],["Zephyr - Gold ETF - Dir - Income Distribution cum Capital Withdrawal","C0","Zephyr Mutual Fund"],["Zephyr - Large and Mid Cap - Fund - Regular - Gr","C0","Zephyr Mutual Fund"],["ZEPHYR BLUE CHIP FUND DP IDCW REINVESTMENT","C0","Zephyr Mutual Fund"],["Zephyr Series 8 FMP 1100 Days Fund Reg Bonus","C0","Zephyr Mutual Fund"],["X","C1","Nimbus Capital Mutual Fund"],["Nimbus Capital - Large and Mid Cap - Fund - Regular - IDCW Reinvestment","C1","Nimbus Capital Mutual Fund"],["Nimbus Capital Bluechip DP","C1","Nimbus Capital Mutual Fund"],["Fund","C1","Nimbus Capital Mutual Fund"],["Nimbus Capital Bluechip DP","C1","Nimbus Capital Mutual Fund"],["Nimbus Capital Large Cap Regular Plan Bonus","C1","Nimbus Capital Mutual Fund"],["Nimbus Capital - Short Duration - Fund - Direct","C1","Nimbus Capital Mutual Fund"]],"f":[["Zephyr Short Duration Fund DP IDCW","C0"],["Zephyr - Liquid - Fund - Dividend","C0"],["Zephyr - Large and Mid Cap - Fund - Reg - Growth","C0"],["Zephyr - Mid Cap - Fund - Reg - Gr","C0"],["Zephyr - Flexi Cap - Fund - Regular Plan - Gr","C0"],["Zephyr Gold ETF Fund Reg Dividend","C0"],["Nifty Next 50 Index Fund IDCW Reinvestment","C1"],["Nimbus Capital Bluechip DP","C1"],["Nimbus Capital - Short Duration - Fund - Direct","C1"]]},
  {"h":[["Nimbus Capital Nifty 50 Index Fund Dir IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Nifty 50 Index Fund Dir IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Nifty Midcap 150 Index Fund Income Distribution cum Capital Withdrawal","C0","Nimbus Capital Mutual Fund"],["Nifty Next 50 Index Fund Reg IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0",null],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0","Nimbus Capital Mutual Fund"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0","Nimbus Capital Mutual Fund"],["NIMBUS CAPITAL - NIFTY MIDCAP 150 INDEX - FUND","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Flexi Cap Fund IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Series 7 FMP 1100 Days Fund Dir IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Series 7 FMP 1100 Days Fund Dir IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0","Nimbus Capital Mutual Fund"],["Aster - Blue Chip - Fund - DP - IDCW Reinvestment","C1","Aster Mutual Fund"],["ASTER - LARGE AND MID CAP - DIRECT PLAN","C1",null],["Aster Banking and PSU Debt Fund Dividend","C1","Aster Mutual Fund"],["Aster Nifty 50 Index Fund Direct Plan Dividend","C1","Aster Mutual Fund"],["Aster Banking and PSU Debt Fund Dividend","C1","Aster Mutual Fund"],["Aster - Series 8 FMP 1100 Days - Fund - Regular Plan - IDCW Reinvestment","C1","Aster Mutual Fund"],["ASTER - LARGE AND MID CAP - DIRECT PLAN","C1","Aster Mutual Fund"],["Aster Nifty 50 Index Fund Direct Plan Dividend","C1","Aster Mutual Fund"],["Aster Flexi Cap Fund Reg IDCW","C1","Aster Mutual Fund"],["Aster - Series 8 FMP 1100 Days - Fund - Regular Plan - IDCW Reinvestment","C1","Aster Mutual Fund"]],"f":[["Nimbus Capital Nifty 50 Index Fund Dir IDCW Reinvestment","C0"],["Nimbus Capital - Liquid - Fund - Regular Plan - Gr","C0"],["Nimbus Capital - Ultra Short Duration - Fund - Regular Plan - Bonus","C0"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0"],["Nimbus Capital - Nifty Next 50 Index - Dividend","C0"],["NIMBUS CAPITAL NIFTY 50 INDEX FUND IDCW","C0"],["Nimbus Capital Series 7 FMP 1100 Days Fund Dir IDCW Reinvestment","C0"],["NIMBUS CAPITAL LARGE AND MID CAP FUND REGULAR PLAN IDCW","C0"],["Nimbus Capital - Large Cap - Fund - Dividend","C0"],["Nimbus Capital - Multi Cap - Fund - Direct - Dividend","C0"],["Aster - Blue Chip - Fund - DP - IDCW Reinvestment","C1"],["Aster - Large Cap - Fund - Direct - Income Distribution cum Capital Withdrawal","C1"],["Aster Nifty 50 Index Fund Direct Plan Dividend","C1"],["Aster Banking and PSU Debt Fund Dividend","C1"],["Aster - Series 8 FMP 1100 Days - Fund - Regular Plan - IDCW Reinvestment","C1"],["ASTER LARGE AND MID CAP FUND DIRECT PLAN INCOME DISTRIBUTION CUM CAPITAL WITHDRAWAL","C1"],["Aster - Bluechip - Fund - Regular Plan - Growth","C1"],["Aster Flexi Cap Fund Reg Gr","C1"]]},
  {"h":[["Nimbus Capital Liquid Fund Dir IDCW","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Corporate Bond Fund Gr","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Liquid - Fund - Reg - Bonus","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Nifty Next 50 Index - Fund - Reg - Dividend","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Series 7 FMP 1100 Days - Fund - Regular - Bonus","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Liquid - Fund - Reg - Bonus","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Corporate Bond Fund Gr","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital Corporate Bond Fund Gr","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Banking and PSU Debt - Direct - Growth","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Nifty Midcap 150 Index - Regular - Dividend","C0","Nimbus Capital Mutual Fund"],["Nimbus Capital - Nifty Midcap 150 Index - Fund - Reg - IDCW Reinvestment","C0","Nimbus Capital Mutual Fund"]],"f":[["Nimbus Capital Large Cap Fund Dir IDCW","C0"],["Nimbus Capital - Nifty Next 50 Index - Fund - Reg - Dividend","C0"],["Nimbus Capital Banking and PSU Debt Fund Direct Income Distribution cum Capital Withdrawal","C0"],["NIMBUS CAPITAL LARGE CAP FUND IDCW PAYOUT","C0"],["Nimbus Capital Corporate Bond Fund Gr","C0"],["Nimbus Capital - Gold ETF - Reg - Bonus","C0"],["Nimbus Capital - Nifty Midcap 150 Index - Fund - Reg - IDCW Reinvestment","C0"],["Nimbus Capital - Liquid - Fund - Income Distribution cum Capital Withdrawal","C0"],["Nimbus Capital Large and Mid Cap Gr","C0"]]},
];
