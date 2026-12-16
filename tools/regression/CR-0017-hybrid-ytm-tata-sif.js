/* ============================================================================
   CR-0017: hybrid mutual funds in the average YTM and modified duration, each at its
   debt share; a
   Tata SIF found by its house name. Fictional book and made-up vendor records;
   the expected figures are worked by hand below.
     node tools/regression/CR-0017-hybrid-ytm-tata-sif.js
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near = (a, b) => a != null && Math.abs(a - b) < 1e-9;

/* ---- 1. average YTM and modified duration ---- */
const perf = (type, debt) => ({ type, sheet: 'S', inception: '2015-01-01', aum: 10, r: {}, mcap: {}, debt });
const db = w => Object.assign({ sector: { Corporate: 100 }, rating: { AAA: 100 }, issuer: { 'Issuer One': 100 } }, w == null ? {} : { weight: w });
const eq = w => ({ weight: w, mcap: { 'Large Cap': 100 }, sector: { Banks: 100 }, stocks: [['Stock One', w, 'Large Cap']] });
const BOND = 'Alphazed Corporate Bond Fund-Reg(G)', BAF = 'Betaquil Balanced Advantage Fund-Reg(G)', CON = 'Gammatex Conservative Hybrid Fund-Reg(G)',
  ARB = 'Deltaport Arbitrage Fund-Reg(G)', NOY = 'Epsilonix Aggressive Hybrid Fund-Reg(G)', FOF = 'Zetamark Multi Asset Passive FOF-Reg(G)';
const REFX = Object.assign({}, REF, {
  DEBT_ANALYTICS: { [BOND]: db() },
  HYBRID_ANALYTICS: { [BAF]: { eq: eq(75), db: db(25) }, [CON]: { eq: eq(25), db: db() }, [ARB]: { eq: eq(60), db: db(40) }, [NOY]: { eq: eq(70), db: db(30) }, [FOF]: { eq: eq(50), db: db(50) } },
  MF_PERF: { [BOND]: perf('debt', { YTM: 7, ModDur: 3, AvgMat: 4 }), [BAF]: perf('hybrid', { YTM: 8, ModDur: 1, AvgMat: 2 }), [CON]: perf('hybrid', { YTM: 9, ModDur: 1, AvgMat: 2 }),
    [ARB]: perf('hybrid', { YTM: 6, ModDur: 0.1, AvgMat: 0.1 }), [NOY]: perf('hybrid', { YTM: null, ModDur: 1, AvgMat: 1 }), [FOF]: perf('hybrid', { YTM: 20, ModDur: 1, AvgMat: 1 }) },
  MF_PERF_DIRECT: {},
});
const hold = (name, cmvCr, asset, category, product) => ({ client: 'Client One', name, product: product || 'Mutual Funds', asset, category, amc: '', cmv: cmvCr * 100, cmvCr, invCr: cmvCr, inv: cmvCr * 100, distributor: '' });
const debt = rows => E.computeReview(rows, REFX, { familyName: 'Test', asOnDate: '30 Nov 2026' }).debtAnalytics;
const bond = () => hold(BOND, 4, 'Debt', 'Corporate Bond'), baf = () => hold(BAF, 10, 'Hybrid', 'Balanced Advantage');

let d = debt([bond()]);
ok(near(d.avgYTM, 7) && near(d.avgModDur, 3) && d.hybridCount === 0, '1. a pure debt fund alone: 7.00% and 3.00 years, as before');
d = debt([bond(), baf()]);   /* 4 x 7 + (10 x 25%) x 8 = 48 over 6.5 */
ok(near(d.avgYTM, 48 / 6.5) && near(d.exposureCr, 6.5), '2. a hybrid counts at its debt share: 48 / 6.5 = 7.38%, over the exposure of the debt block');
ok(near(d.avgModDur, 14.5 / 6.5) && d.mfCount === 1 && d.hybridCount === 1, '3. the duration the same way: (4 x 3 + 2.5 x 1) / 6.5 = 2.23 years');
d = debt([baf()]);
ok(near(d.avgYTM, 8) && near(d.avgModDur, 1), '4. a book of one hybrid: its own YTM and duration');
d = debt([bond(), hold(CON, 4, 'Debt', 'Conservative Hybrid')]);   /* debt share 100 - 25 = 75%: 28 + 3 x 9 = 55 over 7 */
ok(near(d.avgYTM, 55 / 7) && near(d.avgModDur, 15 / 7), '5. a conservative hybrid the base file tags Debt counts once, at its debt share: 55 / 7 = 7.86%, 15 / 7 = 2.14 years');
ok(near(d.exposureCr, 7) && d.funds.length === 2 && d.excluded.length === 0, '5b. and the ratings, issuers and exposure cover the same 7 Cr');
{ const r = [hold(CON, 4, 'Debt', 'Savings')]; const m = E.computeReview(r, REFX, { familyName: 'Test', asOnDate: '30 Nov 2026' });
  ok(near(m.debtAnalytics.avgYTM, 9) && near(m.debtAnalytics.exposureCr, 3) && r[0].asset === 'Debt', '5c. whatever its category says; the asset allocation keeps the base file\'s Debt'); }
d = debt([bond(), hold(ARB, 5, 'Hybrid', 'Arbitrage')]);   /* 28 + 2 x 6 = 40 over 6 */
ok(near(d.avgYTM, 40 / 6) && near(d.avgModDur, 12.2 / 6), '6. an arbitrage fund, a hybrid in this block: 40 / 6 = 6.67%, 12.2 / 6 = 2.03 years');
d = debt([bond(), hold(NOY, 10, 'Hybrid', 'Aggressive Hybrid'), hold(FOF, 10, 'Hybrid', 'Multi Asset')]);
ok(near(d.avgYTM, 7) && near(d.avgModDur, 15 / 7) && d.hybridCount === 1, '7. a hybrid with no YTM enters the duration only (12 + 3 x 1 over 7); a fund of funds enters neither');
d = debt([bond(), baf(), hold(BAF, 10, 'Hybrid', 'Balanced Advantage', 'AIF')]);
ok(near(d.avgYTM, 48 / 6.5), '8. an AIF of the same name is no mutual fund hybrid');
d = debt([bond(), baf()]);
ok(/across 1 pure debt and 1 hybrid funds \(hybrids at their debt share\)/.test(d.basis) && /across 1 pure debt fund, where/.test(debt([bond()]).basis), '9. the note says which funds the two figures cover');

/* the four funds that took another fund's ratings and issuers, with the month's own data: each reads its own record, by any tag */
[['Aditya Birla SL Bal Bhavishya Yojna-Reg(G)', 'Aditya Birla Sun Life Mutual Fund'], ['Aditya Birla SL Retirement Fund-50-Reg(G)', 'Aditya Birla Sun Life Mutual Fund'],
  ['Aditya Birla SL Retirement Fund-50 Plus-Debt Plan-Reg(G)', 'Aditya Birla Sun Life Mutual Fund'], ['ICICI Pru Retirement Fund-Pure Debt Plan(G)', 'ICICI Prudential Mutual Fund'],
].forEach(([n, amc]) => ['Debt', 'Equity', 'Hybrid'].forEach(tag => {
  const r = [Object.assign(hold(n, 10, tag, 'Solution Oriented'), { amc })]; E.computeReview(r, REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });
  ok(r[0].hyKey === n && !r[0].dbKey && !r[0].eqKey && r[0].perfKey === n && r[0].asset === tag, 'own record, tagged ' + tag + ': ' + n);
}));

{ const m = E.computeReview([Object.assign(hold('ICICI Pru Retirement Fund-Pure Debt Plan(G)', 10, 'Debt', ''), { amc: 'ICICI Prudential Mutual Fund' })], REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });
  ok(m.equityAnalytics.excluded.length === 0 && m.debtAnalytics.funds.length === 1, 'a plan that holds no equity is not listed as missing from the equity analysis'); }
const route = (n, amc, tag) => { const r = [Object.assign(hold(n, 10, tag, ''), { amc })]; E.computeReview(r, REF, { familyName: 'Test', asOnDate: '30 Nov 2026' }); return r[0].hyKey; };
ok(route('Aditya Birla Sun Life Retirement Fund - The 50s Plus Debt Plan - Regular - Growth', 'Aditya Birla Sun Life Mutual Fund', 'Debt') === 'Aditya Birla SL Retirement Fund-50 Plus-Debt Plan-Reg(G)', 'a base-file spelling finds the same plan');
ok(route('ICICI Prudential Retirement Fund - Pure Equity Plan - Growth', 'ICICI Prudential Mutual Fund', 'Debt') === null, 'another plan of the same fund is never taken');
ok(route('HDFC Retirement Savings Fund - Equity Plan - Growth', 'HDFC Mutual Fund', 'Debt') === null, 'nor another fund of the same house');

/* ---- 2. Tata SIF names ---- */
const sifRec = m1 => ({ type: 'sif', sheet: 'S', inception: '2026-06-08', aum: 1, category: '', manager: '', amc: '', r: { '1M': m1 }, mcap: {} });
const T = { H: 'Titanium Hybrid Long-Short Fund-Reg(G)', Q: 'Titanium Equity Long-Short Fund-Reg(G)', A: 'Titanium Active Asset Allocator Long-Short Fund-Reg(G)' };
const SIF = { [T.H]: sifRec(1), [T.Q]: sifRec(2), [T.A]: sifRec(3), 'Alphazed Hybrid Long-Short Fund-Reg(G)': sifRec(9) };
const key = (name, product) => { const r = [hold(name, 1, 'Hybrid', 'Long-Short Fund', product || 'SIF')]; E.computeReview(r, Object.assign({}, REF, { SIF_PERF: SIF, SIF_PERF_DIRECT: {} }), { familyName: 'Test', asOnDate: '30 Nov 2026' }); return r[0].perfKey; };
[['Titanium Hybrid Long-Short Fund', T.H], ['Tata Titanium Hybrid Long-Short Fund', T.H], ['TATA Titanium SIF - Hybrid Long Short Fund Reg Growth', T.H], ['Tata SIF Hybrid Long Short Fund', T.H],
  ['Tata Titanium Equity Long Short Fund Regular Growth', T.Q], ['Tata Equity Long-Short Fund', T.Q], ['Tata Titanium Active Asset Allocator Long Short Fund', T.A],
  ['Tata SIF', null], ['Tata Titanium SIF', null], ['Tata Equity Ex-Top 100 Long-Short Fund', null], ['Tata Sector Rotation Long-Short Fund', null], ['Alphazed Hybrid Long-Short Fund', 'Alphazed Hybrid Long-Short Fund-Reg(G)'],
].forEach(([n, want], i) => ok(key(n) === want, (10 + i) + '. "' + n + '" -> ' + (want || 'no match (blank, never a guess)')));
ok(!/Titanium/.test(String(key('Tata Hybrid Long Short Fund', 'Mutual Funds'))), '22. a mutual fund is never matched to a SIF');
process.exit(fail ? 1 : 0);
