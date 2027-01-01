/* ============================================================================
   CR-0076 on the current page (W-325, D554): an arbitrage fund has net equity 0: its hedged shares and its cash count as cash inside
   the equity analytics, the rest as debt (the owner, 30 Dec 2026; both pages, 1 Jan 2027). Arbitrage funds only.

     node tools/regression/CR-0076-arbitrage-page.js

   The invented book of tests/helpers/arbitrage-world.ts, Crore (10.0 in all):
     Papa Flexi Cap 3.0     60 large, 30 mid, 10 small; Bank 50, IT 30, Auto 20
     Quebec Large Cap 1.0   all large; Bank 60, IT 40
     Hotel Aggressive 1.0   60 of shares (large, Bank), 40 of government bonds: a hybrid fund the rule does not touch
     Delta Corporate 3.0    60 AAA, 30 AA+, 10 cash
     Theta Arbitrage 2.0    60 of shares, 100 of debt and cash (legs of -60): 65 of cash, 20 of bank papers, 15 of a debt fund
                            so 60 - 60 + 65 = 65 of cash and 35 of debt
   By hand:
     equity as printed 3 + 1 + 0.6 + 2 x 65% = 5.9: Large (1.8 + 1 + 0.6) = 3.4, 57.63%; Mid 0.9, 15.25%; Small 0.3, 5.08%; cash 1.3, 22.03%
       Bank 1.5 + 0.6 + 0.6 = 2.7, 45.76%; IT 0.9 + 0.4 = 1.3, 22.03%; Auto 0.6, 10.17%; cash 22.03%
     on the shares held, 4.6: Large 73.91%, Mid 19.57%, Small 6.52%; Bank 58.70%; HDFC Bank 0.84 + 0.5 + 0.25 = 1.59, 34.57%
     debt 3 + 0.4 + 2 x 35% = 4.1: AAA and A1+ 1.8 + 0.4 = 2.2, 53.66%; AA+ 0.9, 21.95%; Sovereign 0.4, 9.76%; fund units 0.3 and cash of Delta 0.3, 7.32% each
     IPS, as held: Equity 4.6 = 46.00%, Debt 5.4 = 54.00%, as before; Current vs Sample: Debt 54.00% with the whole fund in its Debt row
   ========================================================================== */
'use strict';
const C = require('./lib/cvs-harness.js');
const H = require('../engine-host.js').load();
const { E, XLSX } = H;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (c) pass++; else fail++; };
const near = (a, b, t) => a != null && b != null && Math.abs(a - b) <= (t || 0.00501);
const eqAll = (got, want, m) => ok(Object.keys(want).every((k) => near(got[k], want[k])) && Object.keys(got).length === Object.keys(want).length, m + ': ' + JSON.stringify(got));
const W = E.arbitrage.words, CASH = 'Cash & Equivalents';

/* ---- the invented world ---- */
const N = { PAPA: 'Papa Flexi Cap Fund-Reg(G)', QUEBEC: 'Quebec Large Cap Fund-Reg(G)', HOTEL: 'Hotel Aggressive Hybrid Fund-Reg(G)', DELTA: 'Delta Corporate Bond Fund-Reg(G)',
  THETA: 'Theta Arbitrage Fund-Reg(G)', ZULU: 'Zulu Arbitrage Fund-Reg(G)', SIERRA: 'Sierra Arbitrage Fund-Reg(G)', KILO: 'Kilo Income Plus Arbitrage Active FOF-Reg(G)' };
const eq = (weight, mcap, sector, stocks) => ({ weight, mcap, sector, stocks }), db = (weight, sector, rating, issuer) => ({ weight, sector, rating, issuer });
const HYBRID = {
  [N.HOTEL]: { eq: eq(60, { 'Large Cap': 100 }, { Bank: 100 }, [['HDFC Bank Ltd.', 25, 'Large Cap'], ['Hotel Own Company Ltd.', 35, 'Large Cap']]), db: db(40, { 'G-Sec': 100 }, { SOV: 100 }, { 'Government of India': 100 }) },
  [N.THETA]: { eq: eq(60, { 'Large Cap': 80, 'Mid Cap': 20 }, { Bank: 50, IT: 30, Auto: 20 }, [['HDFC Bank Ltd.', 30, 'Large Cap'], ['Infosys Ltd.', 18, 'Large Cap'], ['Theta Own Company Ltd.', 12, 'Mid Cap']]),
    db: db(100, { Others: 80, Bank: 20 }, { 'Cash & Equivalent': 65, 'A1+': 20, 'Mutual Fund Units': 15 }, { 'Net Current Asset': 65, 'HDFC Bank Ltd.': 20, 'Theta Liquid Fund(G)-Direct Plan': 15 }) },
  [N.ZULU]: { eq: eq(80, { 'Large Cap': 100 }, { IT: 100 }, [['Infosys Ltd.', 80, 'Large Cap']]), db: db(100, { Others: 100 }, { 'Cash & Equivalent': 100 }, { 'Net Current Asset': 100 }) },
  [N.SIERRA]: { eq: eq(70, { 'Large Cap': 100 }, { IT: 100 }, [['Infosys Ltd.', 70, 'Large Cap']]), db: db(20, { Others: 100 }, { 'Cash & Equivalent': 60, SOV: 40 }, { 'Net Current Asset': 60, 'Treasury Bills': 40 }) },
};
const perf = (type, YTM, ModDur) => ({ type, sheet: 'S', inception: '2015-01-01', aum: 10, r: {}, mcap: {}, debt: YTM == null ? {} : { YTM, ModDur, AvgMat: ModDur } });
const REF = Object.assign({}, H.REF, {
  EQUITY_ANALYTICS: {
    [N.PAPA]: { mcap: { 'Large Cap': 60, 'Mid Cap': 30, 'Small Cap': 10 }, sector: { Bank: 50, IT: 30, Auto: 20 }, stocks: [['HDFC Bank Ltd.', 28, 'Large Cap'], ['Infosys Ltd.', 28, 'Large Cap'], ['Cummins India Ltd.', 28, 'Mid Cap'], ['Papa Small Ltd.', 10, 'Small Cap'], ['TREPS', 6, 'Others']] },
    [N.QUEBEC]: { mcap: { 'Large Cap': 100 }, sector: { Bank: 60, IT: 40 }, stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['TREPS', 10, 'Others']] } },
  HYBRID_ANALYTICS: HYBRID,
  DEBT_ANALYTICS: { [N.DELTA]: db(100, { Finance: 90, Others: 10 }, { AAA: 60, 'AA+': 30, 'Cash & Equivalent': 10 }, { 'Omega Finance Ltd.': 60, 'Sigma Power Ltd.': 30, 'Net Current Asset': 10 }) },
  MF_PERF: { [N.PAPA]: perf('equity'), [N.QUEBEC]: perf('equity'), [N.HOTEL]: perf('hybrid', 6.8, 4), [N.DELTA]: perf('debt', 7, 3), [N.THETA]: perf('hybrid', 6, 0.5), [N.ZULU]: perf('hybrid'), [N.SIERRA]: perf('hybrid'), [N.KILO]: perf('hybrid') },
  MF_PERF_DIRECT: {},
});
const CAT = { PAPA: ['Equity', 'Flexi Cap Fund'], QUEBEC: ['Equity', 'Large Cap Fund'], HOTEL: ['Hybrid', 'Aggressive Hybrid Fund'], DELTA: ['Debt', 'Corporate Bond Fund'], KILO: ['Hybrid', 'FoF Income plus Arbitrage'] };
const hold = (k, cr) => { const a = CAT[k] || ['Hybrid', 'Arbitrage Fund'];
  return { client: 'Client One', name: N[k], product: 'Mutual Funds', asset: a[0], category: a[1], amc: 'House One', folio: 'F-' + k, cmv: cr * 100, cmvCr: cr, invCr: cr * 0.8, inv: cr * 80, gainCr: cr * 0.2, gain: cr * 20, units: 1000, xirr: 10, bmxirr: 9, days: 400, distributor: 'Centricity' }; };
const review = (o) => E.computeReview(Object.keys(o).map((k) => hold(k, o[k])), REF, { familyName: 'Sample Family', asOnDate: '30 Nov 2026' });
const BOOK = { PAPA: 3, QUEBEC: 1, HOTEL: 1, DELTA: 3, THETA: 2 }, WITHOUT = { PAPA: 3, QUEBEC: 1, HOTEL: 1, DELTA: 3 };
const byK = (l) => Object.fromEntries(l.map((x) => [x.k, x.pct]));
const strings = (x, out) => { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object') Object.keys(x).forEach((k) => strings(x[k], out)); return out; };
const wordsOf = (m) => strings(Object.keys(m).filter((k) => !/^(holdings|equityAnalytics|debtAnalytics|overlap)$/.test(k)).map((k) => m[k]), []).join('\n');
const M = review(BOOK), ea = M.equityAnalytics, da = M.debtAnalytics, sh = E.arbitrage.sharesOf(ea);

/* ---- 1. one function gives the two parts ---- */
{
  const t = E.arbitrage.split(HYBRID[N.THETA]), z = E.arbitrage.split(HYBRID[N.ZULU]);
  ok(near(t.cashPct, 65) && near(t.debtPct, 35), '1.1 the two parts: 65 of shares and cash, 35 of debt');
  eqAll(Object.fromEntries(t.debt.ratings.map((l) => [l.label, l.pct])), { 'A1+': 57.14, 'Mutual Fund Units': 42.86 }, '1.2 the ratings of the debt part, without the cash');
  eqAll(Object.fromEntries(t.debt.issuers.map((l) => [l.label, l.pct])), { 'HDFC Bank Ltd.': 57.14, 'Theta Liquid Fund(G)-Direct Plan': 42.86 }, '1.3 its issuers');
  ok(z.cashPct === 100 && z.debtPct === 0 && z.debt === null, '1.4 a fund with no debt papers is all cash');
  ok(E.arbitrage.split(HYBRID[N.SIERRA]).notSplit === W.notHundred && E.arbitrage.split({ eq: null, db: HYBRID[N.THETA].db }).notSplit === W.noShares
    && E.arbitrage.split({ eq: HYBRID[N.THETA].eq, db: null }).notSplit === W.noRatings, '1.5 a fund that cannot be split has the reason');
  const is = (name, category, x) => E.arbitrage.isFund(Object.assign({ name, category }, x));
  ok(is(N.THETA, '') && is('House Equity Scheme', 'Arbitrage Fund') && !is(N.KILO, 'FoF Income plus Arbitrage') && !is(N.HOTEL, 'Aggressive Hybrid Fund') && !is('Arbitrage Ltd', 'Equity', { directEquity: true }), '1.6 which funds: by name or category; no fund of funds, no share held directly, no other hybrid');
}

/* ---- 2. equity and debt analytics ---- */
ok(near(ea.exposureCr, 5.9, 1e-9) && near(sh.exposureCr, 4.6, 1e-9) && near(da.exposureCr, 4.1, 1e-9), '2.1 exposures 5.90 (4.60 on the shares alone) and 4.10');
eqAll(byK(ea.mcap), { 'Large Cap': 57.63, 'Mid Cap': 15.25, 'Small Cap': 5.08, [CASH]: 22.03 }, '2.2 market caps with the cash inside the 100%');
eqAll(byK(ea.sectors), { Bank: 45.76, IT: 22.03, Auto: 10.17, [CASH]: 22.03 }, '2.3 top sectors with the cash');
ok(ea.sectors[ea.sectors.length - 1].k === CASH && ea.mcap[ea.mcap.length - 1].k === CASH, '2.3b the cash last in both');
eqAll(byK(sh.mcap), { 'Large Cap': 73.91, 'Mid Cap': 19.57, 'Small Cap': 6.52 }, '2.4 market caps on the shares held');
ok(near(sh.sectors[0].pct, 58.70) && near(sh.stocks[0].pct, 34.57) && /HDFC Bank/.test(sh.stocks[0].k), '2.5 the largest sector 58.70% and the largest stock 34.57% of the shares held');
ok(!ea.stocks.some((s) => /Theta/.test(s.k)) && ea.totalStockCount === 8 && ea.uniqueStockCount === 5 && ea.uniqueStockNote.indexOf(W.positions) > 0, '2.6 no company of the arbitrage fund: 8 positions, 5 companies, and the note says so (' + ea.totalStockCount + ', ' + ea.uniqueStockCount + ')');
{ const r = byK(da.ratings); ok(near(r.SOV, 9.76) && near(r['AAA/A1+'], 53.66) && near(r['AA+'], 21.95) && near(r['Non-credit items'], 7.32) && near(r[CASH], 7.32), '2.7 the ratings with the debt part alone: ' + JSON.stringify(r)); }
{ const f = (l) => l.find((x) => /Theta/.test(x.name));
  ok(f(ea.funds) && near(f(ea.funds).exp, 1.3, 1e-9) && f(ea.funds).src === W.srcCash && f(da.funds) && near(f(da.funds).exp, 0.7, 1e-9) && f(da.funds).src === W.srcDebt && !f(ea.excluded.concat(da.excluded)), '2.8 the fund is named in both blocks, with 1.30 and 0.70 Cr'); }
ok(E.arbitrage.said(ea) === W.note && da.arbitrage.average === W.average, '2.9 the rule\'s sentence once; the average says whose cash it counts');
ok(near(da.avgYTM, (3 * 7 + 0.4 * 6.8 + 2 * 0.4 * 6) / (3 + 0.4 + 0.8)), '2.10 the average yield stays: the fund at its debt share of before, 100 - 60');
{ const s = review({ SIERRA: 2, PAPA: 3 }), t = review({ SIERRA: 2 });
  ok(!s.equityAnalytics.shares && E.arbitrage.said(s.equityAnalytics) === 'Arbitrage funds counted as held: ' + N.SIERRA + ' (' + W.notHundred + ').' && near(t.equityAnalytics.exposureCr, 1.4, 1e-9), '2.11 a fund that cannot be split counts as before and is named with the reason'); }
{ const z = review({ THETA: 2 }); ok(z.equityAnalytics.hasData && !E.arbitrage.sharesOf(z.equityAnalytics).hasData && z.equityAnalytics.mcap.length === 1 && /^The only shares of the portfolio are those of arbitrage funds/.test(z.equityAnalytics.uniqueStockNote), '2.12 arbitrage funds alone: one line of cash, and no share to judge'); }

/* ---- 3. what judges reads the shares held ---- */
{
  const t = wordsOf(M);
  ok(/58\.70% of the shares held/.test(t) && !/of the equity sleeve|% of equity\b/.test(t), '3.1 observations and SWOT: the largest sector is 58.70% of the shares held');
  ok(/22\.03% cash of arbitrage funds/.test(t), '3.2 and the sizes printed name the cash of arbitrage funds');
}

/* ---- 4. overlap and the AI Analyst ---- */
ok(M.overlap.funds.length === 3 && !M.overlap.funds.some((f) => /Theta/.test(f)) && M.overlap.arbitrageNote === W.overlap, '4.1 the overlap leaves the fund out and says so');
{ const o = review({ PAPA: 3, THETA: 2 }).overlap; ok(!o.eligible && o.why === W.noPair, '4.2 no pair left: the reason'); }
{ const miss = (k) => E.aiaCompute(M, REF, {}).notAssessed.find((x) => x.name === N[k]).missing; ok(miss('THETA').indexOf('Overlap') < 0 && miss('DELTA').indexOf('Overlap') >= 0, '4.3 the AI Analyst: the fund is left out of the overlap by rule, which is no missing signal'); }

/* ---- 5. IPS and Current vs Sample ---- */
{
  const html = C.readHtml(), a = html.indexOf('/* ======== renderIPS ======== */'), b = html.indexOf('  function renderIPS(){');
  const ips = (m) => new Function('window', 'E', 'activeRef', html.slice(a, b) + '\nreturn window.getIPSData;')({ __PORT_COST_FULL: null, __COST_DATA: null }, E, REF)(m);
  const D = ips(M), v = Object.values(D.actuals), has = (x) => v.some((y) => y != null && near(y * 100, x));
  ok(has(46) && has(54) && has(73.91) && has(19.57) && has(6.52) && has(58.70) && has(34.57), '5.1 IPS: allocation as held (46.00, 54.00), sizes, sector and stock on the shares held');
  ok(D.arbitragePartsNote === W.ips && ips(review(WITHOUT)).arbitragePartsNote === null, '5.2 the sentence under the table, only with such a fund');
  const cv = C.loadCvs({ E, REF, model: M }); cv.api.renderCVS();
  const g = cv.snap().groups.map((x) => x.rows.reduce((t, r) => t + r.ca, 0));
  ok(near(g[0], 54) && near(g[1], 46) && cv.dom.tableHtml().indexOf(W.cvs) > 0 && cv.snap().arbitrageNote === W.cvs, '5.3 Current vs Sample: Equity 46.00, Debt 54.00, and the sentence (' + g.join(', ') + ')');
  const c0 = C.loadCvs({ E, REF, model: review(WITHOUT) }); c0.api.renderCVS();
  ok(c0.dom.tableHtml().indexOf(W.cvs) < 0 && !c0.snap().arbitrageNote, '5.4 and none without such a fund');
}

/* ---- 6. the slides and the workbook ---- */
const slidesOf = async (m, only) => { const b = await E.buildPPTX(m, H.Ppt, only).write({ outputType: 'nodebuffer', compression: false });
  return (Buffer.from(b).toString('utf8').match(/<a:t>[^<]*<\/a:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')).join('\n'); };
const sheetsOf = (m) => { const wb = E.buildXLSX(m, XLSX); return wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n'); };
(async () => {
  const t = await slidesOf(M, 'analytics'), o = await slidesOf(M, 'overlap');
  ok(t.split(W.note).length === 2 && t.indexOf(W.debtSlide) > 0 && /Market-Cap Allocation and Cash/.test(t) && /Top Sectors and Cash/.test(t) && t.indexOf('58.70% of the shares held') > 0, '6.1 the equity and debt slides: the sentence once, the cash in the titles, the insight on the shares held');
  ok(o.split(W.overlap).length === 2, '6.2 the overlap slide says it once');
  ok(!/Market-Cap Allocation/.test(await slidesOf(review({ THETA: 2, DELTA: 1 }), 'analytics')), '6.3 no equity slide where the only shares are an arbitrage fund\'s');
  const x = sheetsOf(M);
  ok([W.note, W.overlap, W.average, CASH].every((s) => x.indexOf(s) > 0), '6.4 the workbook: the cash line and the sentences');

  /* ---- 7. a book without an arbitrage fund ---- */
  const m0 = review(WITHOUT), e0 = m0.equityAnalytics;
  ok(!('shares' in e0) && !('arbitrage' in e0) && !('arbitrage' in m0.debtAnalytics) && !('arbitrageNote' in m0.overlap) && E.arbitrage.sharesOf(e0) === e0, '7.1 no cash line, no second block, no sentence');
  eqAll(byK(e0.mcap), { 'Large Cap': 73.91, 'Mid Cap': 19.57, 'Small Cap': 6.52 }, '7.2 its market caps are the shares\' own');
  const t0 = [await slidesOf(m0, 'analytics'), await slidesOf(m0, 'overlap'), sheetsOf(m0), wordsOf(m0)].join('\n');
  ok(!/rbitrage fund|and Cash \(|of the shares held/.test(t0) && /of the equity sleeve/.test(t0), '7.3 slides, sheets and texts do not speak of arbitrage funds');
  const k = review({ PAPA: 3, KILO: 1 });
  ok(!k.equityAnalytics.arbitrage && !k.overlap.arbitrageNote, '7.4 a fund of funds with arbitrage in its name is none');
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
