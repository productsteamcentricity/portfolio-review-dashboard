/* ============================================================================
   sleeve-xirr-book.js (CR-0028, W-246): a synthetic book whose clients are the
   hand-worked cases of the sleeve XIRR rule, as a base file and a
   transactions (IRR) file, for both dashboards (tools/regression/
   CR-0028-sleeve-xirr.js; tests/parity/sleeve-xirr.parity.test.ts) and the
   owner's preview. tests/unit/returns/sleeve-xirr.test.ts works the rule on
   hand-built flows, without this book.

   Every client holds Equity / Mutual Funds. Dates: D0 = 30 Sep 2024,
   D1 = 30 Sep 2025, D2 = 30 Sep 2026 (365 days apart, so actual/365 years are
   whole). Money in rupees; a Closing row is the value on D2.
     Sample Case Full      A: -1.00 Cr D0, +1.21 Cr D2; B: -1.00 Cr D1, +1.20 Cr D2
                           pooled: 100 x^2 + 100 x = 241, x = (-1 + sqrt(10.64)) / 2
     Sample Case Ninety    A and B as above, C (no transactions) CMV 0.18 Cr: 2.41 / 2.59
     Sample Case Eighty    A and B as above, C CMV 0.42 Cr: 2.41 / 2.83, under 90%
     Sample Case Single    A alone: its own XIRR (10%)
     Sample Case Young     A: -1.00 Cr on 31 Mar 2026, +1.05 Cr D2; B: -1.00 Cr on
                           30 Jun 2026, +1.03 Cr D2 (under a year: annualised)
     Sample Case Switch    A: -1.00 Cr D0, switch out +0.50 Cr D1, +0.66 Cr D2;
                           B: switch in -0.50 Cr D1, +0.60 Cr D2; pooled the switch
                           cancels: -1.00 D0, +1.26 D2, x = sqrt(1.26)
     Sample Case No Rate   A: -1.00 Cr D0, -0.50 Cr D1; B: -1.00 Cr D1; no
                           Closing row: every flow paid in, no rate
   Round 2 (review V-217):
     Sample Case Exact     A 0.01 Cr: -0.01 D0, +0.01 D2; B 0.26 Cr: -0.20 D1,
                           +0.26 D2; C 0.03 Cr, no transactions: exactly 90.00%,
                           shown: 0.01 y^2 + 0.20 y = 0.27, x = y - 1
     Sample Case Under     Full's A and B, C 0.26779 Cr: 2.41 / 2.67779 =
                           89.9996%, blank, the note says 89%
     Sample Case No Close  Full's A; B 1.20 Cr bought D1 with no Closing row: B's
                           own flows give no rate, so B is not covered (1.21 /
                           2.41 = 50%), blank with the reason
     Sample Case Bad Bench A 1.21 Cr as Full's; B 0.10 Cr: -0.08 D1, +0.10 D2;
                           B's benchmark has no Closing row (no rate: off the
                           pooled benchmark, OD-4 / D14). XIRR over A and B at
                           100%: y^2 + 0.08 y = 1.31; BMXIRR A's alone (10%) on
                           1.21 / 1.31 = 92.37% of the value
   Benchmark flows equal the fund flows (so each BMXIRR equals its XIRR) except
   where a case leaves out a benchmark Closing row (badBench).

   buildFamily (round 2): a family of two clients for the family scope and the
   two SWOT sleeve sentences. Each client holds one Equity scheme (Full's A,
   Full's B) and the same Debt scheme D 3.00 Cr (-2.85 Cr D1, +3.00 Cr D2:
   5.2632%). The Equity benchmark closes at 1.15 Cr for each. Family scope:
   Equity pools A and B across the two clients (13.0951%, benchmark
   y^2 + y = 2.30: 9.6872%), Debt pools the two D holdings (5.2632%).
   Synthetic data only. No network, no client data.
   ========================================================================== */
'use strict';

const NAMES = { A: 'Aditya Birla SL Large Cap Fund-Reg(G)', B: 'Aditya Birla SL Midcap Fund(G)', C: '360 ONE Flexicap Fund-Reg(G)', D: 'Aditya Birla SL Corporate Bond Fund(G)' };
const ASSET = { D: ['Debt', 'Corporate Bond Fund'] };
const assetOf = (k) => (ASSET[k] || ['Equity', 'Large Cap Fund']);
const D = { D0: [2024, 9, 30], D1: [2025, 9, 30], D2: [2026, 9, 30], M: [2026, 3, 31], J: [2026, 6, 30] };
const CR = 1e7;

/* the cases: holdings (key, CMV in Crore, base-file XIRR %) and flows (key, day, Crore, type) */
const CASES = [
  { client: 'Sample Case Full', hold: [['A', 1.21, 10], ['B', 1.20, 20]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -1], ['B', 'D2', 1.20, 'Closing']] },
  { client: 'Sample Case Ninety', hold: [['A', 1.21, 10], ['B', 1.20, 20], ['C', 0.18, 12]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -1], ['B', 'D2', 1.20, 'Closing']] },
  { client: 'Sample Case Eighty', hold: [['A', 1.21, 10], ['B', 1.20, 20], ['C', 0.42, 12]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -1], ['B', 'D2', 1.20, 'Closing']] },
  { client: 'Sample Case Single', hold: [['A', 1.21, 10]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing']] },
  { client: 'Sample Case Young', hold: [['A', 1.05, 10], ['B', 1.03, 12]],
    flows: [['A', 'M', -1], ['A', 'D2', 1.05, 'Closing'], ['B', 'J', -1], ['B', 'D2', 1.03, 'Closing']] },
  { client: 'Sample Case Switch', hold: [['A', 0.66, 11], ['B', 0.60, 13]],
    flows: [['A', 'D0', -1], ['A', 'D1', 0.5, 'Switch Out'], ['A', 'D2', 0.66, 'Closing'], ['B', 'D1', -0.5, 'Switch In'], ['B', 'D2', 0.60, 'Closing']] },
  { client: 'Sample Case No Rate', hold: [['A', 1.00, 9], ['B', 1.00, 8]],
    flows: [['A', 'D0', -1], ['A', 'D1', -0.5], ['B', 'D1', -1]] },
  { client: 'Sample Case Exact', hold: [['A', 0.01, 10], ['B', 0.26, 20], ['C', 0.03, 12]],
    flows: [['A', 'D0', -0.01], ['A', 'D2', 0.01, 'Closing'], ['B', 'D1', -0.2], ['B', 'D2', 0.26, 'Closing']] },
  { client: 'Sample Case Under', hold: [['A', 1.21, 10], ['B', 1.20, 20], ['C', 0.26779, 12]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -1], ['B', 'D2', 1.20, 'Closing']] },
  { client: 'Sample Case No Close', hold: [['A', 1.21, 10], ['B', 1.20, 20]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -1]] },
  { client: 'Sample Case Bad Bench', badBench: 'B', hold: [['A', 1.21, 10], ['B', 0.10, 20]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing'], ['B', 'D1', -0.08], ['B', 'D2', 0.10, 'Closing']] },
];

const day = (k) => { const [y, m, d] = D[k]; return new Date(Date.UTC(y, m - 1, d)); };

function build(XLSX, cases) {
  const CS = cases || CASES;
  const head = ['Client Name', 'Instrument Name', 'Category Name', 'Asset Name', 'AMC', 'Product Name', 'Distributor Name',
    'Invested Value (Cr.)', 'Current Market Value (Cr.)', 'XIRR (%)', 'BMXIRR (%)'];
  const base = [head];
  const fRows = [['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'TRXN_DATE', 'TRANSACTION TYPE', 'TYPE', 'AMOUNT']];
  const bRows = [['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'INDEX NAME', 'TRXN_DATE', 'BM_AMOUNT']];
  for (const c of CS) {
    for (const [k, cmv, x] of c.hold) base.push([c.client, NAMES[k], assetOf(k)[1], assetOf(k)[0], 'Aditya Birla Sun Life', 'Mutual Funds', 'Centricity', 1, cmv, x, x]);
    for (const [k, d, cr, type, bcr] of c.flows) {
      fRows.push([c.client, NAMES[k], assetOf(k)[0], 'Mutual Funds', day(d), type === 'Closing' ? 'Closing' : (type || (cr < 0 ? 'Purchase' : 'Redemption')), type === 'Closing' ? 'Closing' : 'Transaction', Math.round(cr * CR)]);
      if (!(c.badBench === k && type === 'Closing')) bRows.push([c.client, NAMES[k], assetOf(k)[0], 'Mutual Funds', assetOf(k)[0] === 'Debt' ? 'CRISIL Corporate Bond Index' : 'Nifty 500 TRI', day(d), Math.round((bcr === undefined ? cr : bcr) * CR)]);
    }
  }
  const wbB = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbB, XLSX.utils.aoa_to_sheet(base), 'Base File');
  const wbI = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbI, XLSX.utils.aoa_to_sheet(fRows, { cellDates: true }), 'SI Xirr');
  XLSX.utils.book_append_sheet(wbI, XLSX.utils.aoa_to_sheet(bRows, { cellDates: true }), 'SI Bmxirr');
  return { cases: CS, names: NAMES, baseBuf: XLSX.write(wbB, { type: 'buffer', bookType: 'xlsx' }), irrBuf: XLSX.write(wbI, { type: 'buffer', bookType: 'xlsx' }) };
}

/* An independent XIRR: actual/365 on whole days, plain bisection on [-0.99, 10] to a 1e-14 bracket. */
function bisectXirr(flows) {
  if (!flows.some((f) => f.a > 0) || !flows.some((f) => f.a < 0)) return null;
  const t0 = Math.min(...flows.map((f) => f.t));
  const npv = (r) => flows.reduce((s, f) => s + f.a / Math.pow(1 + r, (f.t - t0) / 86400000 / 365), 0);
  let lo = -0.99, hi = 10, flo = npv(lo);
  if ((flo < 0) === (npv(hi) < 0)) return null;
  for (let i = 0; i < 300 && hi - lo > 1e-14; i++) { const m = (lo + hi) / 2, fm = npv(m); if ((flo < 0) !== (fm < 0)) hi = m; else { lo = m; flo = fm; } }
  return (lo + hi) / 2;
}

/* The answers, in percent, worked by hand (closed forms) where the flows allow, else by bisectXirr. `bm` and `bcov` (the
   benchmark side) equal `xirr` and `cov` unless given. */
function answers() {
  const full = ((-1 + Math.sqrt(10.64)) / 2 - 1) * 100;
  const young = bisectXirr([{ t: +day('M'), a: -1 }, { t: +day('D2'), a: 1.05 }, { t: +day('J'), a: -1 }, { t: +day('D2'), a: 1.03 }]) * 100;
  return {
    'Sample Case Full': { xirr: full, cov: 1 },
    'Sample Case Ninety': { xirr: full, cov: 2.41 / 2.59 },
    'Sample Case Eighty': { xirr: null, cov: 2.41 / 2.83 },
    'Sample Case Single': { xirr: 10, cov: null },
    'Sample Case Young': { xirr: young, cov: 1 },
    'Sample Case Switch': { xirr: (Math.sqrt(1.26) - 1) * 100, cov: 1 },
    'Sample Case No Rate': { xirr: null, cov: 0 },
    'Sample Case Exact': { xirr: ((-0.2 + Math.sqrt(0.0508)) / 0.02 - 1) * 100, cov: 0.9 },
    'Sample Case Under': { xirr: null, cov: 2.41 / 2.67779 },
    'Sample Case No Close': { xirr: null, cov: 1.21 / 2.41 },
    'Sample Case Bad Bench': { xirr: ((-0.08 + Math.sqrt(0.0064 + 5.24)) / 2 - 1) * 100, cov: 1, bm: 10, bcov: 1.21 / 1.31 },
  };
}

/* Round 2: the family of two clients (see the header); flows (key, day, Crore, type, benchmark Crore). */
const FAMILY = [
  { client: 'Sample Family One', hold: [['A', 1.21, 10], ['D', 3.00, 5]],
    flows: [['A', 'D0', -1], ['A', 'D2', 1.21, 'Closing', 1.15], ['D', 'D1', -2.85], ['D', 'D2', 3.00, 'Closing']] },
  { client: 'Sample Family Two', hold: [['B', 1.20, 20], ['D', 3.00, 5]],
    flows: [['B', 'D1', -1], ['B', 'D2', 1.20, 'Closing', 1.15], ['D', 'D1', -2.85], ['D', 'D2', 3.00, 'Closing']] },
];
function buildFamily(XLSX) { return build(XLSX, FAMILY); }
/* the family scope's sleeves, in percent: Equity pooled across the clients, its benchmark, Debt */
function familyAnswers() {
  return { equity: ((-1 + Math.sqrt(10.64)) / 2 - 1) * 100, equityBm: ((-1 + Math.sqrt(10.2)) / 2 - 1) * 100, debt: (3 / 2.85 - 1) * 100,
    equityW: 2.41 / 8.41 * 100, debtW: 6 / 8.41 * 100 };
}

module.exports = { build, buildFamily, answers, familyAnswers, bisectXirr, CASES, FAMILY, NAMES };
