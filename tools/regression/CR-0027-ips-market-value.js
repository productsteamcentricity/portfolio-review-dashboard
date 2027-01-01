/* ============================================================================
   CR-0027 (OD-13, KI-066): the IPS Profile Compliance allocation rows are
   measured on market value, the hybrid schemes' sleeves included, as on the
   new dashboard (app/src/engine/ips.ts ipsActuals).

     node tools/regression/CR-0027-ips-market-value.js

   The rule (getIPSData, UI script; the engine keeps each holding's exposure in
   equityAnalytics.sleeveCr and debtAnalytics.sleeveCr):
     Equity = Equity class market value + each Hybrid holding's equity sleeve
     Debt   = Debt class market value   + each Hybrid holding's debt sleeve
     round 2 (the Moderator's ruling D268, both dashboards): a Hybrid holding
       with no split on file (neither sleeve) is on no allocation row: REITs
       and Commodities are their classes' market values, and its value is
       stated under the table and on the slide; a Hybrid holding's debt sleeve
       is at most its market value less its equity sleeve
     Listed Equity = (listed equity + the hybrid equity sleeves) / Equity;
     Unlisted and International Equity divide by Equity; the cash row weighs
     the look-through's cash shares by Equity and Debt; with no unlisted
     holding the three unlisted rows are a dash with no status.

   Known answers by hand (the fixtures' own Crore values; a sleeve weight is
   the scheme's equity weight in HYBRID_ANALYTICS):

   family-a (tools/make-sample-base.js), family scope, total 8.7443 Cr:
     Equity class 6.4079 Cr; one Hybrid holding, 360 ONE Multi Asset
     Allocation Fund-Reg(G), 0.5427 Cr at an equity weight of 29.0029%:
     sleeve 0.5427 x 0.290029 = 0.15740 Cr.
     Equity = (6.4079 + 0.15740) / 8.7443 = 6.56530 / 8.7443 = 75.08%
     (the Equity class alone is 6.4079 / 8.7443 = 73.28%).
     Debt = (1.7937 + 0.5427 x 0.709971) / 8.7443 = 2.17900 / 8.7443 = 24.92%.
     Before CR-0027 the row read the equity look-through exposure over the
     book: 4.2941 / 8.7443 = 49.11%.

   sweep-1 (tests/parity/both-books.ts sweepBook(1)), family scope,
   total 34.986614 Cr:
     Commodity class: Groww Gold ETF FOF-Reg(G) 0.948137 + 360 ONE Silver ETF
     0.638124 = 1.586261 Cr, 4.53% of the book. No REITs.
     Six Hybrid holdings, 5.817383 Cr. Five have a split on file and their
     sleeves add up to their market value. The sixth, Prism Hybrid Long-Short
     Fund-Reg(G), a SIF of 1.050222 Cr, has no split on file (there is no SIF
     look-through). Round 1 gave it to the commodities (no REITs):
     (1.586261 + 1.050222) / 34.986614 = 7.54%. Round 2 (D268 A): it is on
     no row, Commodities = 1.586261 / 34.986614 = 4.53%, and the sentence
     reads "Hybrid funds with no equity and debt split on file: Rs 1.05 Cr
     (3.00% of the portfolio), on no row." (1.050222 / 34.986614 = 3.00%).
     Before CR-0027: hybridAccounted = (18.497683 - 19.102498)
     + (7.416170 - 8.480472) = -1.669117 Cr, the remainder 5.817383 + 1.669117
     = 7.486500 Cr, and Commodities (1.586261 + 7.486500) / 34.986614 = 25.93%.

   Round 2, D268 B, hard book 2 of the review V-209 (11.0 Cr: equity 4.0,
   liquid 3.0, Axis Arbitrage 2.0 at 66.5124 / 100.1033, ABSL Arbitrage 1.0
   at 64.1297 / 37.3828, Axis Equity Savings 1.0 at 68.916 / 66.0861):
     Debt = (3.0 + 2.0 x 33.4876% + 1.0 x 35.8703% + 1.0 x 31.084%) / 11
          = 4.339295 / 11 = 39.45% (round 1: ABSL Arbitrage at its stated
          37.3828%, 4.35442 / 11 = 39.59%, the four rows 100.14%).

   Round 3 (W-237): the cash row weighs each holding's own cash share by the
   debt the Debt row counts for it (a Hybrid holding: its capped sleeve; the
   engine keeps each holding's debt cash in debtAnalytics.cashCr). Hard book
   2: equity "Others" 4.0 x 0.7337% + 1.0 x 68.916% x 0.644% = 0.033786;
   debt cash 3.0 x 7.9253% + 0.669752 x 66.8015% + 0.358703 x 13.1143% +
   0.31084 x 54.4031% = 0.901311; cash (0.033786 + 0.901311) / 11 = 8.50%
   (round 2: 8.49%, ABSL Arbitrage's cash on its stated 37.3828%). A holding
   in no asset class the IPS rows read is on no row and stated: "Holdings
   with no asset class for the IPS rows: Rs X Cr (Y% of the portfolio), on
   no row."

   Round 4 (W-245, the owner's rulings of 22 Dec 2026): an arbitrage fund
   (its category names arbitrage, no fund of funds; Equity, Debt or Hybrid
   class) counts whole on Debt on this page, which holds no stated hedge;
   other hybrids unchanged; the cash row keeps round 3's measures. Hard book
   2: Equity (4.0 + 0.68916) / 11 = 42.63%, Debt (3.0 + 2.0 + 1.0 + 0.31084)
   / 11 = 6.31084 / 11 = 57.37% (round 3: 60.55%, 39.45%); the cash row
   8.50% as round 3; "Arbitrage funds counted as debt for these rows: Rs 3.00
   Cr (27.27% of the portfolio)." Hard book 5 (a conservative book): Equity
   (1.0 + 0.771196) / 9 = 19.68%, Debt 6.728804 / 9 = 74.76%, the fund of
   funds 0.5 / 9 on no row; "Rs 3.50 Cr (38.89% of the portfolio)".

   A hand-built model (no reference data) checks each part of the rule on its
   own. getIPSData is cut out of index.html's UI script by its anchors and run
   with the shipped ENGINE, as tests/parity/legacy-ui.ts does. Synthetic data
   only. Exit code 1 on any failure.
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { load, ROOT } = require('../engine-host.js');

const H = load();
const { XLSX, E, REF } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= (tol || 1e-9);
const p2 = x => (x == null ? 'null' : (x * 100).toFixed(2) + '%');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const a = html.indexOf('/* ======== renderIPS ======== */'), b = html.indexOf('  function renderIPS(){');
if (a < 0 || b < a) throw new Error('getIPSData anchors not found');
const getIPSData = new Function('window', 'E', 'activeRef', html.slice(a, b) + '\nreturn window.getIPSData;')({ __PORT_COST_FULL: null, __COST_DATA: null }, E, REF);
const modelOf = bytes => {
  const wb = XLSX.read(bytes, { type: 'array', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  return E.computeReview(rows, REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
};

console.log('--- a hand-built model ---');
/* 10.0 Cr: Equity 4.0 (listed), Debt 2.0, Hybrid A 1.0 with sleeves 0.6 / 0.4, Hybrid B 0.5 with no split, REITs 1.0,
   Commodity 1.5. Equity = (4.0 + 0.6) / 10 = 46%; Debt = (2.0 + 0.4) / 10 = 24%; round 2 (D268 A): B is on no row, REITs =
   1.0 / 10 = 10% and Commodities = 1.5 / 10 = 15%, the four rows 95% = 100% less B's 5%, stated; Listed Equity =
   (4.0 + 0.6) / 4.6 = 100%; no unlisted holding: three dashes. */
const hb = (name, asset, cr, o) => Object.assign({ name, asset, cmvCr: cr, product: 'Mutual Funds', category: '' }, o || {});
const HM = {
  totalCMV: 10, liqPie: [], amc: { rows: [] },
  holdings: [hb('Listed Eq', 'Equity', 4.0), hb('Debt F', 'Debt', 2.0), hb('Hybrid A', 'Hybrid', 1.0), hb('Hybrid B', 'Hybrid', 0.5), hb('REIT', 'REITs/InvITs', 1.0), hb('Gold', 'Commodity', 1.5)],
  assetAllocation: { rows: [{ level: 'asset', label: 'Equity', cmv: 4.0 }, { level: 'asset', label: 'Debt', cmv: 2.0 }, { level: 'asset', label: 'Hybrid', cmv: 1.5 },
    { level: 'asset', label: 'REITs/InvITs', cmv: 1.0 }, { level: 'asset', label: 'Commodity', cmv: 1.5 }, { level: 'grand', label: 'Grand Total', cmv: 10 }] },
  /* the look-through exposures differ from the class values on purpose: the IPS does not read them */
  equityAnalytics: { hasData: true, exposureCr: 3.1, sleeveCr: [3.0, undefined, 0.6], mcap: [{ k: 'Others', pct: 10 }] },
  debtAnalytics: { hasData: true, exposureCr: 1.9, sleeveCr: [undefined, 1.5, 0.4], cashCr: [undefined, 0.3, 0.08], ratings: [{ k: 'Cash & Equivalents', pct: 20 }] },
};
const HA = getIPSData(HM).actuals;
ok(near(HA.effEq, 0.46), '1. Equity = (4.0 + 0.6 sleeve of Hybrid A) / 10.0 = 46.00%, not the exposure 3.1 (got ' + p2(HA.effEq) + ')');
ok(near(HA.effDebt, 0.24), '2. Debt = (2.0 + 0.4) / 10.0 = 24.00% (got ' + p2(HA.effDebt) + ')');
ok(near(HA.reit, 0.10) && near(HA.commodity, 0.15), '3. Hybrid B (no split, 0.5) is on no row (D268 A): REITs 1.0 / 10 = 10.00%, Commodities 1.5 / 10 = 15.00% (got ' + p2(HA.reit) + ', ' + p2(HA.commodity) + ')');
ok(near(HA.listedOfEq, 1), '4. Listed Equity = (4.0 + 0.6) / 4.6 = 100.00% (got ' + p2(HA.listedOfEq) + ')');
ok(HA.unlistedOfEq === null && HA.dirUnlisted === null && HA.fundUnlisted === null, '5. no unlisted holding: Unlisted Equity, Direct Unlisted and Unlisted through funds are a dash (got ' + [HA.unlistedOfEq, HA.dirUnlisted, HA.fundUnlisted].join(', ') + ')');
const D0 = getIPSData(HM);
ok(D0.fmtActual(HA.fundUnlisted, 'pct') === '--' && D0.getDeviation(HA.fundUnlisted, '50-100%', 'pct') === '--', '6. the dash has no status: no breach of the 50-100% band');
ok(near(HA.cashEq, (0.10 * 4.6 + 0.20 * 2.4) / 10), '7. cash = (10% x Equity 4.6 + 20% x Debt 2.4) / 10.0 = 9.40% (got ' + p2(HA.cashEq) + ')');
/* round 3: Hybrid A's debt as the engine mixes it, 0.6 with 0.3 cash (50%), counts 0.4 in the Debt row: its cash weighs
   0.3 / 0.6 x 0.4 = 0.2; the debt cash share (0.3 + 0.2) / (1.5 + 0.4) = 26.32%; cash (0.46 + 0.263158 x 2.4) / 10 = 10.92%
   (the mix as built, (0.3 + 0.3) / 2.1 = 28.57%, would give 11.46%) */
const HC = getIPSData(Object.assign({}, HM, { debtAnalytics: Object.assign({}, HM.debtAnalytics, { sleeveCr: [undefined, 1.5, 0.6], cashCr: [undefined, 0.3, 0.3],
  ratings: [{ k: 'Cash & Equivalents', pct: 0.6 / 2.1 * 100 }] }) })).actuals;
ok(near(HC.cashEq, (0.46 + 0.5 / 1.9 * 2.4) / 10) && p2(HC.cashEq) === '10.92%', '7a. round 3: a capped debt sleeve weighs its cash by what the Debt row counts, 10.92% (got ' + p2(HC.cashEq) + ')');
const HO = getIPSData(Object.assign({}, HM, { totalCMV: 10.5, assetAllocation: { rows: HM.assetAllocation.rows.concat([{ level: 'asset', label: 'Others', cmv: 0.5 }]) } }));
ok(HO.unclassedNote === 'Holdings with no asset class for the IPS rows: Rs 0.50 Cr (4.76% of the portfolio), on no row.' && near(HO.unclassed.cr, 0.5) && D0.unclassedNote === null &&
  near(HO.actuals.effEq + HO.actuals.effDebt + HO.actuals.reit + HO.actuals.commodity + HO.unsplitHybrid.share + HO.unclassed.share, 1), '7b. round 3: an Others line of 0.50 is on no row and stated, the rows + 0.50 + 0.50 = 100% (got ' + JSON.stringify(HO.unclassedNote) + ')');
const HU = getIPSData(Object.assign({}, HM, { holdings: HM.holdings.concat([hb('Sample Unlisted Pvt Ltd', 'Equity', 0.46, { product: 'Unlisted Shares', category: 'Unlisted Shares', directEquity: true })]),
  assetAllocation: { rows: HM.assetAllocation.rows.map(r => r.label === 'Equity' ? Object.assign({}, r, { cmv: 4.46 }) : r) }, totalCMV: 10.46 })).actuals;
ok(near(HU.unlistedOfEq, 0.46 / 5.06) && near(HU.dirUnlisted, 1) && near(HU.fundUnlisted, 0), '8. with an unlisted share of 0.46: Unlisted Equity 0.46 / (4.46 + 0.6) = 9.09%, direct 100%, through funds 0% (got ' +
  [HU.unlistedOfEq, HU.dirUnlisted, HU.fundUnlisted].map(p2).join(', ') + ')');
const HN = getIPSData(Object.assign({}, HM, { equityAnalytics: { hasData: false }, debtAnalytics: { hasData: false } })).actuals;
const DN = getIPSData(Object.assign({}, HM, { equityAnalytics: { hasData: false }, debtAnalytics: { hasData: false } }));
ok(near(HN.effEq, 0.40) && near(HN.effDebt, 0.20) && near(HN.commodity, 0.15) && near(DN.unsplitHybrid.cr, 1.5), '9. no look-through at all: no sleeve, Equity 40.00%, Debt 20.00%, the whole Hybrid 1.5 is on no row (Commodities 15.00%) (got ' +
  [HN.effEq, HN.effDebt, HN.commodity].map(p2).join(', ') + ', unsplit ' + DN.unsplitHybrid.cr + ')');
ok(near(D0.unsplitHybrid.cr, 0.5) && D0.unsplitNote === 'Hybrid funds with no equity and debt split on file: Rs 0.50 Cr (5.00% of the portfolio), on no row.' &&
  near(HA.effEq + HA.effDebt + HA.reit + HA.commodity, 0.95), '9a. D268 A: the sentence states B, Rs 0.50 Cr (5.00%), and the four rows add to 95.00% (got ' + JSON.stringify(D0.unsplitNote) + ')');
/* D268 B: Hybrid A's debt sleeve as the engine gives it, 0.6 (a vendor sum of 120%), is capped at 1.0 - 0.6 = 0.4 */
const HB = getIPSData(Object.assign({}, HM, { debtAnalytics: Object.assign({}, HM.debtAnalytics, { sleeveCr: [undefined, 1.5, 0.6] }) }));
ok(near(HB.actuals.effDebt, 0.24) && HB.unsplitNote !== null, '9b. D268 B: a debt sleeve of 0.6 on top of an equity sleeve of 0.6 counts 0.4, Debt (2.0 + 0.4) / 10 = 24.00% (got ' + p2(HB.actuals.effDebt) + ')');
const HZ = getIPSData(Object.assign({}, HM, { holdings: HM.holdings.filter(h => h.name !== 'Hybrid B'), totalCMV: 9.5,
  assetAllocation: { rows: HM.assetAllocation.rows.map(r => r.label === 'Hybrid' ? Object.assign({}, r, { cmv: 1.0 }) : r) } }));
ok(HZ.unsplitNote === null && HZ.unsplitHybrid.cr === 0, '9c. with no unsplit hybrid nothing is printed');

(async () => {
  try {
    const mb = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
    const bb = await import(pathToFileURL(path.join(ROOT, 'tests', 'parity', 'both-books.ts')).href);
    console.log('--- family-a, family scope ---');
    const fa = mb.sampleFixtures(H).fixtures.find(f => f.id === 'family-a');
    const m = modelOf(fa.bytes), D = getIPSData(m), A = D.actuals, C = D.classCMV;
    const hyI = m.holdings.findIndex(h => h.name === '360 ONE Multi Asset Allocation Fund-Reg(G)');
    const hy = m.holdings[hyI], w = REF.HYBRID_ANALYTICS[hy.hyKey].eq.weight / 100;
    ok(near(hy.cmvCr, 0.5427) && near(w, 0.290029, 1e-9) && hy.asset === 'Hybrid', '10. the one Hybrid holding: 360 ONE Multi Asset Allocation Fund-Reg(G), 0.5427 Cr, equity weight 29.0029%');
    ok(near(m.equityAnalytics.sleeveCr[hyI], 0.5427 * 0.290029, 1e-9) && near(m.debtAnalytics.sleeveCr[hyI], 0.5427 * (1 - 0.290029), 1e-9),
      '11. the engine keeps its sleeves: equity 0.5427 x 29.0029% = 0.15740 Cr, debt 0.5427 x 70.9971% = 0.38530 Cr');
    ok(near(C.equity, 6.4079, 1e-9) && near(m.totalCMV, 8.7443, 1e-9), '12. Equity class 6.4079 Cr of 8.7443 Cr');
    ok(near(A.effEq, (6.4079 + 0.5427 * 0.290029) / 8.7443, 1e-9) && p2(A.effEq) === '75.08%', '13. Equity (6.4079 + 0.15740) / 8.7443 = 75.08% (got ' + p2(A.effEq) + ')');
    ok(p2(m.equityAnalytics.exposureCr / m.totalCMV) === '49.11%', '14. the look-through exposure the row read before CR-0027: ' + m.equityAnalytics.exposureCr.toFixed(4) + ' / 8.7443 = 49.11%');
    ok(near(A.effDebt, (1.7937 + 0.5427 * (1 - 0.290029)) / 8.7443, 1e-9) && p2(A.effDebt) === '24.92%', '15. Debt (1.7937 + 0.38530) / 8.7443 = 24.92% (got ' + p2(A.effDebt) + ')');
    ok(p2(A.listedOfEq) === '100.00%' && A.unlistedOfEq === null, '16. Listed Equity 100.00%, Unlisted Equity a dash (got ' + p2(A.listedOfEq) + ', ' + A.unlistedOfEq + ')');
    ok(D.getDeviation(A.effEq, '40-60%', 'pct') === '+15.08%', '17. Balanced band 40-60%: +15.08% (before: 49.11%, Within)');

    console.log('--- sweep-1, family scope ---');
    const s = modelOf(bb.bookById('sweep-1').base), SD = getIPSData(s), SA = SD.actuals, SC = SD.classCMV;
    const gold = s.holdings.filter(h => /commod/i.test(h.asset)).reduce((t, h) => t + h.cmvCr, 0);
    const prism = s.holdings.find(h => h.name === 'Prism Hybrid Long-Short Fund-Reg(G)');
    ok(near(s.totalCMV, 34.986614, 1e-6) && near(gold, 1.586261, 1e-6) && near(SC.reit, 0), '18. total 34.986614 Cr; Commodity class 0.948137 + 0.638124 = 1.586261 Cr (4.53%); no REITs');
    ok(prism && prism.pcls === 'SIF' && near(prism.cmvCr, 1.050222, 1e-6) && !prism.hyKey, '19. Prism Hybrid Long-Short Fund-Reg(G): a SIF of 1.050222 Cr with no split on file');
    const sl = s.holdings.reduce((t, h, i) => t + (/hybrid/i.test(h.asset) ? (s.equityAnalytics.sleeveCr[i] || 0) + (s.debtAnalytics.sleeveCr[i] || 0) : 0), 0);
    ok(near(SC.hybrid - sl, 1.050222, 1e-6) && near(SD.unsplitHybrid.cr, 1.050222, 1e-6), '20. the hybrid with no split on file is that SIF: ' + SC.hybrid.toFixed(6) + ' - sleeves ' + sl.toFixed(6) + ' = ' + (SC.hybrid - sl).toFixed(6) + ' Cr');
    ok(near(SA.commodity, 1.586261 / 34.986614, 1e-6) && p2(SA.commodity) === '4.53%', '21. D268 A: Commodities 1.586261 / 34.986614 = 4.53%, the SIF on no row (round 1: 7.54%) (got ' + p2(SA.commodity) + ')');
    ok(SD.unsplitNote === 'Hybrid funds with no equity and debt split on file: Rs 1.05 Cr (3.00% of the portfolio), on no row.', '21a. the sentence: ' + SD.unsplitNote);
    const ha = (s.equityAnalytics.exposureCr - SC.equity) + (s.debtAnalytics.exposureCr - SC.debt);
    ok(p2((SC.commodity + Math.max(0, SC.hybrid - ha)) / s.totalCMV) === '25.93%', '22. before CR-0027: (1.586261 + ' + (SC.hybrid - ha).toFixed(6) + ') / 34.986614 = 25.93%');
    ok(SD.getDeviation(SA.commodity, '0-10%', 'pct') === 'Nil', '23. Commodities band 0-10%: Within (before CR-0027: +15.93%)');

    console.log('--- hard book 2 (arbitrage and equity savings), family scope ---');
    const lt = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'ips-hard-books.ts')).href);
    const h2 = modelOf(mb.bookBytes(XLSX, lt.HARD_BOOKS.H2)), D2 = getIPSData(h2), A2 = D2.actuals;
    const ew = n => REF.HYBRID_ANALYTICS[n].eq.weight / 100;
    const want = (3 + 2 * (1 - ew('Axis Arbitrage Fund-Reg(G)')) + (1 - ew('Aditya Birla SL Arbitrage Fund(G)')) + (1 - ew('Axis Equity Savings Fund-Reg(G)'))) / 11;
    ok(near(ew('Axis Arbitrage Fund-Reg(G)'), 0.665124) && near(REF.HYBRID_ANALYTICS['Aditya Birla SL Arbitrage Fund(G)'].db.weight, 37.3828), '24a. the vendor weights: Axis Arbitrage 66.5124% equity, ABSL Arbitrage 37.3828% debt on 64.1297% equity');
    ok(near(want * 11, 4.339295, 1e-6), '24b. D268 B, round 3: Debt (3.0 + 0.669752 + 0.358703 + 0.31084) / 11 = 39.45% before the arbitrage rule');
    // round 4 (W-245): the two arbitrage funds whole on Debt; the equity savings fund keeps its capped sleeve
    ok(near(A2.effDebt, (3 + 2 + 1 + (1 - ew('Axis Equity Savings Fund-Reg(G)'))) / 11, 1e-9) && p2(A2.effDebt) === '57.37%' && p2(A2.effEq) === '42.63%' &&
      near(A2.effEq + A2.effDebt + A2.reit + A2.commodity, 1, 1e-9), '24b2. round 4: Equity 4.68916 / 11 = 42.63%, Debt 6.31084 / 11 = 57.37%, the four rows 100.00% (got ' + p2(A2.effEq) + ', ' + p2(A2.effDebt) + ')');
    ok(D2.arbitrageNote === 'Arbitrage funds counted as debt for these rows: Rs 3.00 Cr (27.27% of the portfolio).' && D2.unsplitNote === null,
      '24b3. round 4: the arbitrage sentence (got ' + JSON.stringify(D2.arbitrageNote) + ')');
    const D5 = getIPSData(modelOf(mb.bookBytes(XLSX, lt.HARD_BOOKS.H5))), A5 = D5.actuals;
    ok(near(A5.effEq, 1.771196 / 9, 1e-9) && p2(A5.effEq) === '19.68%' && p2(A5.effDebt) === '74.76%' && near(D5.unsplitHybrid.cr, 0.5, 1e-9) &&
      near(A5.effEq + A5.effDebt + A5.reit + A5.commodity + D5.unsplitHybrid.share, 1, 1e-9) && D5.getDeviation(A5.effEq, '0-20%', 'pct') === 'Nil' &&
      D5.arbitrageNote === 'Arbitrage funds counted as debt for these rows: Rs 3.50 Cr (38.89% of the portfolio).',
      '24b4. round 4, hard book 5: Equity 19.68% (Conservative 0-20%: Within), Debt 74.76%, the fund of funds on no row (got ' + p2(A5.effEq) + ', ' + p2(A5.effDebt) + ', ' + JSON.stringify(D5.arbitrageNote) + ')');
    const cash2 = (4 * 0.007337 + 0.68916 * 0.00644 + 3 * 0.079253 + 2 * 0.334876 * 0.668015 + 0.358703 * 0.131143 + 0.31084 * 0.544031) / 11;
    ok(near(A2.cashEq, cash2, 1e-6) && p2(A2.cashEq) === '8.50%', '24c. round 3: the cash row on the counted debt, 0.935097 / 11 = 8.50% (round 2: 8.49%) (got ' + p2(A2.cashEq) + ')');
    const h4 = getIPSData(modelOf(mb.bookBytes(XLSX, lt.HARD_BOOKS.H4)));
    ok(h4.unclassedNote === 'Holdings with no asset class for the IPS rows: Rs 1.00 Cr (12.50% of the portfolio), on no row.' && p2(h4.actuals.effEq) === '50.00%' && p2(h4.actuals.effDebt) === '37.50%',
      '24d. round 3: hard book 4, an AIF under Others, 1.00 Cr of 8.00 Cr on no row and stated (got ' + JSON.stringify(h4.unclassedNote) + ')');
  } catch (e) { ok(false, 'the fixture cases run: ' + (e && e.stack || e)); }

  console.log('--- the readers ---');
  ok(html.split('var D=window.getIPSData(model);').length === 2 && html.split('var _IPS=window.getIPSData(model);').length === 2,
    '24. the IPS slide and the IPS tab read getIPSData, once each');
  ok(html.split("(_IPS.unsplitNote?'<p class=\"ips-note ips-unsplit-note\">'+_IPS.unsplitNote+'</p>':'')").length === 2 &&
    html.split("(_IPS.unclassedNote?'<p class=\"ips-note ips-unclassed-note\">'+_IPS.unclassedNote+'</p>':'')").length === 2 &&
    html.split("(_IPS.arbitrageNote?'<p class=\"ips-note ips-arbitrage-note\">'+_IPS.arbitrageNote+'</p>':'')").length === 2 &&
    html.split("if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote||D.arbitrageNote||D.arbitragePartsNote)) foot(s,[D.unsplitNote,D.unclassedNote,D.arbitrageNote,D.arbitragePartsNote].filter(Boolean).join(' '));").length === 2,
    '24e. D268 A, rounds 3 and 4: the tab prints the three sentences under the table, the slide on its last page, once each');
  ok(html.indexOf('model.equityAnalytics.exposureCr:eqCMV') < 0 && html.indexOf('hybridAccounted') < 0 && html.indexOf('hybridRem') < 0, '25. no reader of the look-through exposure as the Equity row is left, and no hybrid remainder is spread');
  console.log(fail ? fail + ' FAILURE(S)' : 'all CR-0027 checks passed');
  process.exit(fail ? 1 : 0);
})();
