/* ============================================================================
   The SIF Monitor reader (buildtools/build_refresh.js, buildSIF) on the vendor
   template of Dec 2026: "Month End" where the fund house stood, the asset class
   in "Asset Type", schemes not launched yet listed without a figure. Synthetic
   sheet, fictional schemes; the expectations are written out by hand.
     node tools/regression/SIF-reader-template.js
   ========================================================================== */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { load } = require('../engine-host.js'); const { buildSIF } = require('../../buildtools/build_refresh.js');
const H = load(), X = H.XLSX; let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sif-'));
const make = (name, aoa) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1'); const f = path.join(dir, name); fs.writeFileSync(f, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); return f; };
const hdr = ['Scheme Name', 'Month End', 'AUM (Cr.)', 'Inception Date', '[Fund Manager 1]', '1 Day', '1 Week', '1 Month', '3 Months', '6 Months', 'SINCE INCEPTION', 'Category', 'Asset Type', 'Class Name', 'Sub Category', 'Remark'];
const d = new Date(2026, 10, 30), inc = new Date(2026, 5, 8);
const row = (n, aum, i, r, cat, at) => [n, i ? d : null, aum, i, 'A Manager', r[0], r[1], r[2], r[3], r[4], r[5], cat, at, null, null, 'Nil'];
const N = [null, null, null, null, null, null];
const R = buildSIF(X, H.E, make('new.xlsx', [[null], [' >>Custom Template: SIF Monitor'], [null], hdr, ['Category :  Scheme '],
  row('Alpha Equity Long-Short Fund-Reg(G)', 100.5, inc, [0.1, 0.2, 1.5, -2, 3, 4.5], 'Long-Short Fund', 'Equity'),
  row('Beta Hybrid Long-Short Fund-Reg(G)', 50, inc, [0.1, 0.2, 0.5, 1, 2, 2.5], 'Long-Short Fund', 'Hybrid'),
  row('Gamma Ex-Top 100 Long-Short Fund-Reg(G)', 20, inc, [0.3, 0.4, 9, null, null, 8], 'Ex-Top 100 Long-Short Fund', 'Equity'),
  row('Delta Equity Long-Short Fund-Reg(G)', null, null, N, 'Long-Short Fund', 'Equity'),
  row('Epsilon Hybrid Long-Short Fund-Reg(G)', 5, inc, N, 'Long-Short Fund', 'Hybrid'),
  ['Category : BenchMark '], ['NIFTY 50 - TRI', null, null, null, null, 1, 2, 3, 4, 5, null]]));
const S = R.SIF_PERF;
ok(Object.keys(S).join('|') === 'Alpha Equity Long-Short Fund-Reg(G)|Beta Hybrid Long-Short Fund-Reg(G)|Gamma Ex-Top 100 Long-Short Fund-Reg(G)|Epsilon Hybrid Long-Short Fund-Reg(G)', '1. four schemes kept; the benchmark row and the scheme not launched are out');
ok(R.stats.notLaunched.join() === 'Delta Equity Long-Short Fund-Reg(G)', '2. a scheme without AUM, inception and returns is reported as not launched');
ok(S['Epsilon Hybrid Long-Short Fund-Reg(G)'].aum === 5, '2. a launched scheme without a return yet is kept');
ok(S['Alpha Equity Long-Short Fund-Reg(G)'].category === 'Equity Long-Short Fund' && S['Beta Hybrid Long-Short Fund-Reg(G)'].category === 'Hybrid Long-Short Fund' && S['Gamma Ex-Top 100 Long-Short Fund-Reg(G)'].category === 'Ex-Top 100 Long-Short Fund', '3. a bare "Long-Short Fund" takes its asset type; another category is left as it is');
const a = S['Alpha Equity Long-Short Fund-Reg(G)'];
ok(a.r['1D'] === 0.1 && a.r['1W'] === 0.2 && a.r['1M'] === 1.5 && a.r['3M'] === -2 && a.r.SI === 4.5 && a.aum === 100.5 && a.inception === '2026-06-08', '4. returns, AUM and inception are read from their columns');
ok(Object.values(S).every(v => v.amc === ''), '5. the month-end date is not taken for a fund house');
const old = buildSIF(X, H.E, make('old.xlsx', [['SIF Monitor'], [null], ['Scheme Name', 'AMC', 'AUM (Cr.)', 'Inception Date', '1 Month', 'Category'], ['Zeta Equity Long-Short Fund-Reg(G)', 'Zeta AMC', 10, inc, 1.2, 'Equity Long Short Fund']])).SIF_PERF['Zeta Equity Long-Short Fund-Reg(G)'];
ok(old && old.category === 'Equity Long Short Fund' && old.amc === 'Zeta AMC' && old.r['1M'] === 1.2, '6. the earlier layout reads as before');
fs.rmSync(dir, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
