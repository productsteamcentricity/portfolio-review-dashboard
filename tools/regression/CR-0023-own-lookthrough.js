/* ============================================================================
   CR-0023: a holding's look-through (equity, debt, hybrid) is a holdings list of
   its OWN scheme, never another fund's. A fund with no list of its own is shown
   as not looked through, and the sleeve's figures and coverage count only the
   holdings that are. The expected records are read off the month's data by hand
   (EQUITY_ANALYTICS, DEBT_ANALYTICS, HYBRID_ANALYTICS, MF_PERF): the named
   schemes below have no list of their own, and each of their houses has another
   scheme with a list; each must read none, never that list.
     node tools/regression/CR-0023-own-lookthrough.js
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near = (a, b) => a != null && Math.abs(a - b) < 1e-6;
const hold = (name, cmvCr, asset, category, amc) => ({ client: 'Client One', name, product: 'Mutual Funds', asset, category, amc: amc || '',
  cmv: cmvCr * 100, cmvCr, invCr: cmvCr, inv: cmvCr * 100, distributor: '' });
const review = (rows) => E.computeReview(rows, REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });
const EQ = REF.EQUITY_ANALYTICS, DB = REF.DEBT_ANALYTICS, HY = REF.HYBRID_ANALYTICS;

/* ---- 1. a fund without a list of its own reads none, never the house's other fund ---- */
[['Kotak Nifty Pharma Index Fund-Reg(G)', 'Kotak Mutual Fund', 'Kotak Nifty 50 Index Fund-Reg(G)'],
 ['Invesco India Nifty Metal Index Fund-Reg(G)', 'Invesco Mutual Fund', 'Invesco India Nifty Bank Index Fund-Reg(G)'],
 ['Quant Nifty Next 50 Index Fund-Reg(G)', 'Quant Mutual Fund', 'Quant Nifty 50 Index Fund-Reg(G)'],
 ['Aditya Birla SL Retirement Fund-50-Reg(G)', 'Aditya Birla Sun Life Mutual Fund', 'Aditya Birla SL Nifty 50 Index Fund-Reg(G)']].forEach(([name, amc, other], i) => {
  ok(REF.MF_PERF[name] && !EQ[name] && EQ[other], '1.' + (i + 1) + 'a "' + name + '" has a performance record and no equity list; "' + other + '" (another scheme) has one');
  const rows = [hold(name, 10, 'Equity', 'Index Funds', amc)];
  review(rows);
  ok(rows[0].perfKey === name && rows[0].eqKey === null, '1.' + (i + 1) + 'b its performance row is its own (' + rows[0].perfKey + ') and it has no equity look-through (eqKey ' + rows[0].eqKey + ')');
});

/* ---- 2. debt: a sub-plan with no list of its own does not read the scheme's Direct plan list by name ---- */
{
  const name = 'Quantum Liquid Fund - Unclaimed IDCW Plan Above 3Y';
  ok(REF.MF_PERF[name] && !DB[name] && DB['Quantum Liquid Fund(G)-Direct Plan'], '2.1 the plan has a performance record and no debt list');
  const rows = [hold(name, 5, 'Debt', 'Liquid')];
  review(rows);
  ok(rows[0].dbKey === null, '2.2 no debt look-through (dbKey ' + rows[0].dbKey + ')');
}

/* ---- 3. hybrid: a fund keeps its own list when its name is the record's, whatever its performance row reads ---- */
{
  const name = 'ICICI Pru Balanced Hybrid Fund-Reg(G)';
  ok(HY[name] && !REF.MF_PERF[name], '3.1 the fund has a hybrid list and no performance record of its own');
  const rows = [hold(name, 5, 'Hybrid', 'Balanced Hybrid'), hold('ICICI Pru Balanced Hybrid -Reg(G)', 5, 'Hybrid', 'Balanced Hybrid')];
  review(rows);
  ok(rows[0].hyKey === name && rows[1].hyKey === name, '3.2 its own hybrid list, also with the word "Fund" left out (' + rows[0].hyKey + ')');
}

/* ---- 4. plan and option variants of one scheme share its list ---- */
{
  const own = 'Tata ELSS-Tax Saver Fund-Reg(IDCW Payout)';
  ok(EQ[own] && !EQ['Tata ELSS-Tax Saver Fund-Reg(G)'] && !EQ['Tata ELSS-Tax Saver Fund(G)-Direct Plan'], '4.1 the scheme has one equity list, under its IDCW option');
  const rows = ['Tata ELSS-Tax Saver Fund-Reg(G)', 'Tata ELSS-Tax Saver Fund(G)-Direct Plan', 'Tata ELSS-Tax Saver Fund - Regular Plan - Growth']
    .map((n) => hold(n, 3, 'Equity', 'ELSS', 'Tata Mutual Fund'));
  review(rows);
  ok(rows.every((h) => h.eqKey === own), '4.2 Regular, Direct and Growth holdings all read it (' + rows.map((h) => h.eqKey).join(' | ') + ')');
  const r2 = ['Axis Nifty 50 Index Fund-Reg(G)', 'Axis Nifty 50 Index Fund(G)-Direct Plan'].map((n) => hold(n, 3, 'Equity', 'Index Funds', 'Axis Mutual Fund'));
  review(r2);
  ok(r2[0].eqKey === 'Axis Nifty 50 Index Fund-Reg(G)' && r2[1].eqKey === 'Axis Nifty 50 Index Fund-Reg(G)', '4.3 a Direct holding reads its Regular plan\'s list (' + r2[1].eqKey + ')');
}

/* ---- 5. the figures and the coverage: the fund without a list is not looked through ---- */
{
  const own = 'Axis Nifty 50 Index Fund-Reg(G)', a = EQ[own];
  const rows = [hold('Kotak Nifty Pharma Index Fund-Reg(G)', 10, 'Equity', 'Index Funds', 'Kotak Mutual Fund'), hold(own, 10, 'Equity', 'Index Funds', 'Axis Mutual Fund')];
  const m = review(rows), ea = m.equityAnalytics;
  const smc = Object.keys(a.mcap).reduce((s, k) => s + a.mcap[k], 0);
  ok(ea.funds.length === 1 && ea.funds[0].name === own, '5.1 one of two holdings is in the equity analysis (' + ea.funds.map((f) => f.name).join(', ') + ')');
  const ex = ea.excluded.filter((x) => x.name === 'Kotak Nifty Pharma Index Fund-Reg(G)')[0];
  ok(ex && ex.reason === 'No MF analytics data for this scheme' && near(ex.cmv, 10), '5.2 the other is listed as not looked through: "' + (ex && ex.reason) + '", 10 Cr');
  ok(near(ea.exposureCr, smc / 100 * 10), '5.3 the equity exposure is the Axis fund\'s alone (' + ea.exposureCr.toFixed(4) + ' Cr = ' + (smc / 100 * 10).toFixed(4) + ')');
  const large = ea.mcap.filter((x) => x.k === 'Large Cap')[0];
  ok(large && near(large.pct, a.mcap['Large Cap'] / smc * 100), '5.4 the market-cap mix (screen and deck) is the Axis list\'s (Large Cap ' + (large && large.pct.toFixed(4)) + '%)');
  const top = ea.sectors[0], aTop = Object.keys(a.sector).sort((x, y) => a.sector[y] - a.sector[x])[0];
  ok(top && top.k === aTop && near(top.pct, a.sector[aTop] / smc * 100), '5.5 the top sector is the Axis list\'s (' + (top && top.k) + ' ' + (top && top.pct.toFixed(4)) + '%)');
}

/* ---- 6. the rule is on window, ENGINE's surface unchanged ---- */
ok(global.OWN_LOOKTHROUGH && typeof global.OWN_LOOKTHROUGH.key === 'function' && !('OWN_LOOKTHROUGH' in E), '6.1 window.OWN_LOOKTHROUGH (not ENGINE)');

/* ---- 8. retirement, pension and children's funds: only a record of their own plan; a house's own words aside ---- */
{
  const cases = [
    ['HDFC Retirement Savings Fund - Hybrid Equity Plan - Regular Plan - Growth', 'HDFC Retirement Fund-Hybrid-Equity Plan-Reg(G)'],
    ['HDFC Retirement Savings Fund - Equity Plan - Regular Plan - Growth', 'HDFC Retirement Fund-Equity Plan-Reg(G)'],
    ['ICICI Prudential Retirement Fund - Hybrid Conservative Plan - Growth', 'ICICI Pru Retirement Fund-Hybrid Cons Plan(G)'],
    ['Tata Retirement Savings Fund - Moderate Plan - Regular Plan - Growth', 'Tata Retirement Sav Fund - Mod Plan(G)'],
    ['Tata Retirement Savings Fund - Progressive Plan - Regular Plan - Growth', 'Tata Retirement Sav Fund - Prog Plan(G)'],
    ['Zerodha Life Cycle Fund 2031 - Direct Plan - Growth', 'Zerodha CASE Life Cycle Fund 2031(G)-Direct Plan'],
    ['Zerodha Life Cycle Fund 2036', 'Zerodha CASE Life Cycle Fund 2036(G)-Direct Plan'],
    ['Zerodha Life Cycle Fund 2041', 'Zerodha CASE Life Cycle Fund 2041(G)-Direct Plan'],
    ['UTI Children\'s Hybrid Fund - Regular Plan', null],
    ['HDFC Hybrid Debt Fund - Regular Plan - Growth', null],
  ];
  cases.forEach(([n, own]) => ok(own === null || HY[own], '8.0 ' + (own ? '"' + own + '" is a hybrid record' : '"' + n + '" has no hybrid record of its own')));
  const rows = cases.map(([n]) => hold(n, 2, 'Hybrid', 'Hybrid'));
  review(rows);
  rows.forEach((h, i) => ok(h.hyKey === cases[i][1] && h.eqKey === null, '8.' + (i + 1) + ' "' + h.name + '" reads ' + (cases[i][1] || 'none') + ' (got ' + (h.hyKey || h.eqKey) + '; its performance row: ' + h.perfKey + ')'));
}

/* ---- 7. the deck: the equity analytics slide counts the Axis fund's stocks only ---- */
(async () => {
  const own = 'Axis Nifty 50 Index Fund-Reg(G)', n = EQ[own].stocks.length;
  const m = review([hold('Kotak Nifty Pharma Index Fund-Reg(G)', 10, 'Equity', 'Index Funds', 'Kotak Mutual Fund'), hold(own, 10, 'Equity', 'Index Funds', 'Axis Mutual Fund')]);
  ok(m.equityAnalytics.totalStockCount === n, '7.1 Total Number of Stocks on screen is the Axis list\'s ' + n + ' (got ' + m.equityAnalytics.totalStockCount + ')');
  try {
    const z = await global.JSZip.loadAsync(await E.buildPPTX(m, global.PptxGenJS, 'analytics').write({ outputType: 'nodebuffer' }));
    let text = '';
    for (const f of Object.keys(z.files).filter((f) => /slides\/slide\d+\.xml$/.test(f))) {
      const x = await z.file(f).async('string');
      const t = (x.match(/<a:t>[^<]*<\/a:t>/g) || []).map((s) => s.slice(5, -6));
      if (t.indexOf('Total Number of Stocks') > 0) text = t.slice(0, 4).join(' | ');
    }
    ok(text.indexOf(n + ' | Total Number of Stocks') >= 0, '7.2 the deck\'s equity analytics slide says the same (' + text + ')');
  } catch (e) { ok(false, '7.2 the deck builds: ' + (e && e.message)); }
  /* 9. the screen: the equity fund box (UI block, cut out of index.html by its anchors) states the count and the market
     value looked through */
  try {
    const html = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'index.html'), 'utf8');
    const a = html.indexOf('  function fbxEsc('), b = html.indexOf('  function renderAnalytics(){');
    const fundBox = new Function(html.slice(a, b) + '\nreturn fundBox;')();
    const s = fundBox(m.equityAnalytics.funds, m.equityAnalytics.excluded, 'Equity', 'Cr');
    const sum = (s.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || '';
    ok(/^1 of 2 holdings included in the Equity analysis \(CMV 10\.00 of 20\.00 Cr\)/.test(sum), '9.1 the fund box: "' + sum.replace(/\s+/g, ' ').slice(0, 110) + '"');
  } catch (e) { ok(false, '9.1 the fund box: ' + (e && e.message)); }
  console.log(fail ? fail + ' check(s) FAILED' : 'all checks passed');
  process.exit(fail ? 1 : 0);
})();
