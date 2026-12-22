/* ============================================================================
   sleeve-xirr-book.js (CR-0028, W-246): a synthetic book whose clients are the
   hand-worked cases of the sleeve XIRR rule, as a base file and a
   transactions (IRR) file, for both dashboards (tools/regression/
   CR-0028-sleeve-xirr.js; tests/unit/returns/sleeve-xirr.test.ts;
   tests/parity/sleeve-xirr.parity.test.ts) and the owner's preview.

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
   Benchmark flows equal the fund flows (so each BMXIRR equals its XIRR).
   Synthetic data only. No network, no client data.
   ========================================================================== */
'use strict';

const NAMES = { A: 'Aditya Birla SL Large Cap Fund-Reg(G)', B: 'Aditya Birla SL Midcap Fund(G)', C: '360 ONE Flexicap Fund-Reg(G)' };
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
];

const day = (k) => { const [y, m, d] = D[k]; return new Date(Date.UTC(y, m - 1, d)); };

function build(XLSX) {
  const head = ['Client Name', 'Instrument Name', 'Category Name', 'Asset Name', 'AMC', 'Product Name', 'Distributor Name',
    'Invested Value (Cr.)', 'Current Market Value (Cr.)', 'XIRR (%)', 'BMXIRR (%)'];
  const base = [head];
  const fRows = [['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'TRXN_DATE', 'TRANSACTION TYPE', 'TYPE', 'AMOUNT']];
  const bRows = [['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'INDEX NAME', 'TRXN_DATE', 'BM_AMOUNT']];
  for (const c of CASES) {
    for (const [k, cmv, x] of c.hold) base.push([c.client, NAMES[k], 'Large Cap Fund', 'Equity', 'Aditya Birla Sun Life', 'Mutual Funds', 'Centricity', 1, cmv, x, x]);
    for (const [k, d, cr, type] of c.flows) {
      fRows.push([c.client, NAMES[k], 'Equity', 'Mutual Funds', day(d), type === 'Closing' ? 'Closing' : (type || (cr < 0 ? 'Purchase' : 'Redemption')), type === 'Closing' ? 'Closing' : 'Transaction', Math.round(cr * CR)]);
      bRows.push([c.client, NAMES[k], 'Equity', 'Mutual Funds', 'Nifty 500 TRI', day(d), Math.round(cr * CR)]);
    }
  }
  const wbB = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbB, XLSX.utils.aoa_to_sheet(base), 'Base File');
  const wbI = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbI, XLSX.utils.aoa_to_sheet(fRows, { cellDates: true }), 'SI Xirr');
  XLSX.utils.book_append_sheet(wbI, XLSX.utils.aoa_to_sheet(bRows, { cellDates: true }), 'SI Bmxirr');
  return { cases: CASES, names: NAMES, baseBuf: XLSX.write(wbB, { type: 'buffer', bookType: 'xlsx' }), irrBuf: XLSX.write(wbI, { type: 'buffer', bookType: 'xlsx' }) };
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

/* The answers, in percent, worked by hand (closed forms) where the flows allow, else by bisectXirr. */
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
    'Sample Case No Rate': { xirr: null, cov: 1 },
  };
}

module.exports = { build, answers, bisectXirr, CASES, NAMES };
