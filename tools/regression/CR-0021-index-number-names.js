/* ============================================================================
   CR-0021: a fund name reads the same whether an index number is written apart
   ("Nifty 100") or joined ("Nifty100"), and a holding name that carries numbers
   of two or more digits takes, in the fuzzy step, only a record with the same
   numbers. The expected records are read off the month's data by hand
   (MF_PERF, MF_PERF_DIRECT); the counts of section 4 are the measurement of the
   change over the embedded data and are measured again by a data refresh.
     node tools/regression/CR-0021-index-number-names.js
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near2 = (a, b) => a != null && Math.abs(a - b) < 0.005;
const hold = (name, cmvCr, asset, category, amc) => ({ client: 'Client One', name, product: 'Mutual Funds', asset, category, amc: amc || '',
  cmv: cmvCr * 100, cmvCr, invCr: cmvCr, inv: cmvCr * 100, distributor: '' });
const fundRows = list => [].concat.apply([], (list || []).map(b => (b.rows || []).filter(r => r.type === 'fund')));
const MFP = Object.keys(REF.MF_PERF), MFD = Object.keys(REF.MF_PERF_DIRECT);

/* ---- 1. the index fund of the Performance Sheet, both plans ---- */
{
  const OWN_D = 'Bandhan Nifty100 Low Volatility 30 Index Fund(G)-Direct Plan', OWN_R = 'Bandhan Nifty100 Low Volatility 30 Index Fund-Reg(G)';
  const NAME_D = 'Bandhan Nifty 100 Low Volatility 30 Index Fund Direct', NAME_R = 'Bandhan Nifty 100 Low Volatility 30 Index Fund - Regular Plan - Growth';
  ok(REF.MF_PERF_DIRECT[OWN_D] && REF.MF_PERF_DIRECT[OWN_D].inception === '2022-10-06' && near2(REF.MF_PERF_DIRECT[OWN_D].aum, 1512.46),
    '1.1 the fund\'s own Direct record: inception 2022-10-06, AUM 1,512.46 (read off MF_PERF_DIRECT by hand)');
  const rows = [hold(NAME_D, 10, 'Equity', 'Index Funds', 'Bandhan Mutual Fund'), hold(NAME_R, 10, 'Equity', 'Index Funds', 'Bandhan Mutual Fund')];
  const m = E.computeReview(rows, REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });
  ok(rows[0].perfKey === OWN_R && rows[1].perfKey === OWN_R, '1.2 both holdings are identified as the fund itself (' + rows[0].perfKey + ')');
  ok(rows[0].perfKeyDirect === OWN_D && rows[1].perfKeyDirect === OWN_D, '1.3 the Direct plan reads the fund\'s own Direct record (' + rows[0].perfKeyDirect + ')');
  const d = fundRows(m.performance.directList).filter(r => r.name === NAME_D)[0];
  ok(d && d.key === OWN_D && d.inception === '2022-10-06' && near2(d.aum, 1512.46), '1.4 the Performance Sheet row (Direct) prints inception 2022-10-06 and AUM 1,512.46');
  ok(d && near2(d.r['3M'], 8.5143) && near2(d.r['1Y'], -0.3242) && near2(d.r.SI, 12.6468), '1.5 and the fund\'s own returns (3M 8.51, 1Y -0.32, SI 12.65)');
  const r = fundRows(m.performance.regularList).filter(x => x.key === OWN_R)[0];   /* one row per record: the two holdings share it */
  ok(r && r.key === OWN_R && near2(r.r['3M'], 8.3485) && near2(r.r.SI, 11.8606), '1.6 the Regular list reads the Regular record (3M 8.35, SI 11.86)');
  ok(E.matchInstrument(NAME_D, '', MFD, {}) === OWN_D && E.matchInstrument('Bandhan Nifty100 Low Volatility 30 Index Fund Direct', '', MFD, {}) === OWN_D,
    '1.7 the name reads one record whether "100" is written apart or joined');
}

/* ---- 2. the normaliser: letters followed directly by digits are two words; nothing else changes ---- */
{
  const N = s => E.normalize(s).join(' ');
  [['Nifty100', 'Nifty 100'], ['Midcap150', 'Midcap 150'], ['Next50', 'Next 50'], ['BSE500', 'BSE 500'], ['Momentum50', 'Momentum 50'], ['SDL2027', 'SDL 2027'],
   ['Smallcap250 Momentum Quality100', 'Smallcap 250 Momentum Quality 100']]
    .forEach(([a, b], i) => ok(N(a) === N(b), '2.' + (i + 1) + ' "' + a + '" reads as "' + b + '" (' + N(a) + ')'));
  ok(N('Aditya Birla SL Retirement Fund-30s Plan') === 'aditya birla sl retirement fund 30s', '2.8 digits followed by letters stay one word ("30s")');
  ok(N('3P India Equity Fund 1') === '3p india equity fund 1' && N('Nifty 1D Rate Liquid ETF') === 'nifty 1d rate liquid etf' && N('Nifty 10Y G-Sec') === 'nifty 10y gsec',
    '2.9 "3P", "1D" and "10Y" stay as they are');
  ok(N('ICICI Pru 360 One') === 'icici pru 360 one', '2.10 a number alone ("360") is unchanged');
  ok(E.matchInstrument('Aditya Birla SL Retirement Fund - The 30s Plan', '', MFP, {}) === E.matchInstrument('Aditya Birla SL Retirement Fund 30s', '', MFP, {}),
    '2.11 the alias and exact-only lists keep their keys (CR-0010 "30s" spelling)');
}

/* ---- 3. the fuzzy step: a name with numbers takes only a record with the same numbers ---- */
{
  const M = (n, c) => E.matchInstrument(n, '', c, {});
  ok(M('Zeta Nifty 500 Momentum 50 Index Fund', ['Zeta Nifty 50 Index Fund-Reg(G)']) === null, '3.1 "Nifty 500 Momentum 50" never takes "Nifty 50"');
  ok(M('Zeta Nifty 100 Low Volatility 30 Index Fund', ['Zeta Nifty Alpha Low Volatility 30 Index Fund-Reg(G)']) === null, '3.2 "Nifty 100 Low Volatility 30" never takes "Nifty Alpha Low Volatility 30"');
  ok(M('Zeta Nifty Smallcap 250 Momentum Quality Index Fund', ['Zeta Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)', 'Zeta Nifty Bank Index Fund-Reg(G)']) === null,
    '3.3 a name with numbers takes no record without them, and none with other numbers: dashes');
  ok(M('Zeta Nifty500 Momentum50 Index Fund Regular', ['Zeta Nifty 50 Index Fund-Reg(G)', 'Zeta Nifty 500 Momentum 50 Index Fund-Reg(G)']) === 'Zeta Nifty 500 Momentum 50 Index Fund-Reg(G)',
    '3.4 the same numbers, joined or apart: the fund\'s own record');
  ok(M('Zeta Nifty Momentum Index Fund', ['Zeta Nifty 200 Momentum 30 Index Fund-Reg(G)']) === 'Zeta Nifty 200 Momentum 30 Index Fund-Reg(G)', '3.5 a name without such a number is unaffected');
  ok(M('Zeta Nifty 50 Index Fund', ['Zeta Nifty 50 Index Fund-Reg(G)', 'Zeta Nifty 50 Equal Weight Index Fund-Reg(G)']) === 'Zeta Nifty 50 Index Fund-Reg(G)', '3.6 the exact name is untouched');
  ok(M('Bandhan CRISIL IBX 90:10 SDL Plus Gilt - Nov 2026 Index Fund-Reg(G)', MFP) === null, '3.7 a target-maturity fund without a record of its own takes no other maturity\'s record');
  ok(M('Aditya Birla SL BSE500 Momentum50 Index Fund', MFP) === 'Aditya Birla SL BSE 500 Momentum 50 Index Fund-Reg(G)', '3.8 "BSE500 Momentum50" reads "BSE 500 Momentum 50", not "Nifty 50"');
  ok(M('Zeta Large Cap Fund Direct Growth Folio 12345', ['Zeta Large Cap Fund Direct Growth']) === 'Zeta Large Cap Fund Direct Growth', '3.10 a folio number is the investor\'s, not the fund\'s: it does not count');
  ok(M('Navi Nifty Smallcap 250 Momentum quality index fund- Regular Plan', MFP.filter(k => !/^Navi Nifty Smallcap250 Momentum Quality 100/.test(k))) === null, '3.9 without its pin, AMFI\'s spelling without "100" takes no record by name (section 7 pins it)');
}

/* ---- 4. both ways over the embedded data: a key written apart or joined reads its own record ---- */
{
  const split = s => s.replace(/([A-Za-z]{2,})(\d{2,})/g, '$1 $2');
  const glue = s => s.replace(/\b(Nifty|Sensex|BSE|Midcap|Smallcap|Next|Nasdaq|Top|Momentum|Quality|Value|Alpha|LargeMidcap|Microcap|MidSmallcap|Bharat|CPSE|PSU|S&P|Total Market|Bank|IT|Auto)\s+(\d{2,4})\b/g, '$1$2');
  const byClass = (blk, pcls) => Object.keys(blk || {}).filter(k => { const e = blk[k]; const pc = e && typeof e.pcls === 'string' ? e.pcls : ''; return (pc === 'PMS' || pc === 'AIF' ? pc : 'MF') === pcls; });
  /* measured 18 Dec 2026 (data of main 6d0d97d): keys with a joined number, keys with a number apart, keys sharing a normalised name */
  const PIN = { MF_PERF: [64, 328, 6], MF_PERF_DIRECT: [46, 191, 0], 'EQUITY_ANALYTICS:MF': [58, 288, 0], MF_RISK: [50, 274, 0], 'DEBT_ANALYTICS:MF': [1, 8, 6], SIF_PERF: [0, 8, 0] };
  const U = { MF_PERF: MFP, MF_PERF_DIRECT: MFD, 'EQUITY_ANALYTICS:MF': byClass(REF.EQUITY_ANALYTICS, 'MF'), MF_RISK: Object.keys(REF.MF_RISK), 'DEBT_ANALYTICS:MF': byClass(REF.DEBT_ANALYTICS, 'MF'), SIF_PERF: Object.keys(REF.SIF_PERF || {}) };
  let i = 0;
  Object.keys(PIN).forEach(u => {
    const keys = U[u], cache = {}; let nA = 0, nJ = 0, bad = [];
    keys.forEach(k => {
      const a = split(k), j = glue(k);
      if (a !== k) { nA++; const m = E.matchInstrument(a, '', keys, cache); if (m !== k) bad.push(a + ' -> ' + m); }
      if (j !== k) { nJ++; const m = E.matchInstrument(j, '', keys, cache); if (m !== k) bad.push(j + ' -> ' + m); }
    });
    const by = {}; keys.forEach(k => { const n = E.normalize(k).join(' '); by[n] = (by[n] || 0) + 1; });
    const shared = Object.keys(by).reduce((s, n) => s + (by[n] > 1 ? by[n] : 0), 0);
    ok(bad.length === 0 && nA === PIN[u][0] && nJ === PIN[u][1], '4.' + (++i) + ' ' + u + ': ' + nA + ' joined keys written apart and ' + nJ + ' apart keys written joined all read their own record' + (bad.length ? ' (' + bad.slice(0, 3).join('; ') + ')' : ''));
    ok(shared === PIN[u][2], '4.' + (++i) + ' ' + u + ': no two keys newly share a normalised name (' + shared + ' keys share one, as before the change)');
  });
}

/* ---- 5. the Direct list: a Direct record of the holding's own scheme, or a single-plan record ---- */
const OWN = window.DIRECT_OWN;
const directOf = (n, cache) => { const r = E.matchInstrument(n, '', MFP, cache.r); let d = r ? OWN.key(n, r, MFD, cache.d) : OWN.key(n, null, MFD, cache.d); if (!d && r && OWN.singlePlanFor(n, r)) d = r; return [r, d]; };
{
  const c = { r: {}, d: {} };
  [['ICICI Pru Nifty 100 ETF', 'ICICI Pru Nifty 100 ETF', 'an ETF with no Direct plan shows its own record, never the NASDAQ 100 fund\'s Direct record'],
   ['HDFC NIFTY Next50 ETF', 'HDFC NIFTY Next 50 ETF', 'an ETF beside an index fund of the same house shows its own record, not the index fund\'s Direct record'],
   ['ICICI Pru NASDAQ 100 Index Fund - Direct Plan - Growth', 'ICICI Pru NASDAQ 100 Index Fund(G)-Direct Plan', 'a fund with a Direct plan reads it'],
   ['HSBC Flexi Cap Fund - Direct Plan - Growth', 'HSBC Flexi Cap Fund(G)-Direct Plan(Adjusted)', 'a Direct record marked "(Adjusted)" is the scheme\'s own'],
   ['UTI Nifty 50 Exchange Traded Fund', 'UTI Nifty 50 ETF', '"Exchange Traded Fund" is "ETF"']]
    .forEach(([n, want, why], i) => { const d = directOf(n, c)[1]; ok(d === want, '5.' + (i + 1) + ' ' + n + ' -> ' + want + ': ' + why + (d === want ? '' : ' (got ' + d + ')')); });
  const rows = [hold('ICICI Pru Nifty 100 ETF', 10, 'Equity', 'Index Funds', 'ICICI Prudential Mutual Fund'), hold('HDFC NIFTY Next50 ETF', 10, 'Equity', 'Index Funds', 'HDFC Mutual Fund'),
    hold('ICICI Pru NASDAQ 100 Index Fund - Direct Plan - Growth', 10, 'Equity', 'Index Funds', 'ICICI Prudential Mutual Fund')];
  const m = E.computeReview(rows, REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });
  const d = fundRows(m.performance.directList);
  const row = n => d.filter(r => r.name === n)[0];
  ok(row('ICICI Pru Nifty 100 ETF') && row('ICICI Pru Nifty 100 ETF').key === 'ICICI Pru Nifty 100 ETF' && row('ICICI Pru Nifty 100 ETF').inception === REF.MF_PERF['ICICI Pru Nifty 100 ETF'].inception,
    '5.6 the Performance Sheet (Direct) prints the ETF\'s own record');
  ok(row('HDFC NIFTY Next50 ETF') && row('HDFC NIFTY Next50 ETF').key === 'HDFC NIFTY Next 50 ETF', '5.7 and the other ETF its own');
  ok(rows[2].perfKeyDirect === 'ICICI Pru NASDAQ 100 Index Fund(G)-Direct Plan', '5.8 the index fund its own Direct record');
}

/* ---- 6. one spelling for words written several ways ---- */
{
  const N = s => E.normalize(s).join(' ');
  ok(N('X Exchange Traded Fund') === N('X ETF') && N('X Exchange Traded Funds') === N('X ETFs') && N('X ETFs') !== N('X ETF'), '6.1 "Exchange Traded Fund" reads as "ETF", "Exchange Traded Funds" as "ETFs"; "ETFs" stays plural (round 5)');
  ok(N('X FoFs') === N('X FoF') && N('X Fund of Funds') === N('X FoF'), '6.2 "FoFs" and "Fund of Funds" read as "FoF"');
  ok(N('X Nifty50 EqualWeight') === N('X Nifty 50 Equal Weight'), '6.3 "EqualWeight" reads as "Equal Weight"');
  const lm = ['X LargeMidcap 250', 'X Large Midcap 250', 'X Large Mid Cap 250', 'X Large & Mid Cap 250', 'X Large and Mid Cap 250', 'X Large & Midcap 250'].map(N);
  ok(lm.every(x => x === lm[0]) && lm[0] === 'x large midcap 250', '6.4 the forms of "Large & Mid Cap" read as one (' + lm[0] + ')');
  ok(N('X Large Cap Fund') === 'x largecap fund' && N('X Large & Mid Cap Fund').indexOf('largecap') < 0, '6.5 "Large Cap" stays one word; "Large & Mid Cap" never becomes "largecap"');
  /* both ways: each spelling of every key reads the key's own record (measured 18 Dec 2026: 0 another record) */
  const R = (re, to) => s => s.replace(re, to);
  const P = [['ETF -> Exchange Traded Fund', R(/\bETF\b/g, 'Exchange Traded Fund')], ['FoF -> FOFs', R(/\bFOF\b/gi, 'FOFs')], ['Equal Weight -> EqualWeight', R(/\bEqual Weight\b/gi, 'EqualWeight')],
    ['Large Midcap forms -> LargeMidcap', R(/\bLarge (?:& |and )?Mid ?cap\b/gi, 'LargeMidcap')], ['LargeMidcap -> Large & Midcap', R(/\bLarge ?Midcap\b/gi, 'Large & Midcap')]];
  /* round 5 (review V-193 N2): "ETFs" stays plural, so an ETF written "ETFs" reads as it did on main (measured 21 Dec 2026
     over the 448 ETF keys of MF_PERF written "ETFs": no spelling that read its own record on main reads another or none) */
  const U = { MF_PERF: MFP, MF_PERF_DIRECT: MFD, MF_RISK: Object.keys(REF.MF_RISK) };
  P.forEach(([lab, f], i) => {
    let n = 0; const bad = [];
    Object.keys(U).forEach(u => { const keys = U[u], cache = {}; keys.forEach(k => { const s = f(k); if (s === k) return; n++; const self = E.matchInstrument(k, '', keys, cache), m = E.matchInstrument(s, '', keys, cache); if (m !== k && m !== self) bad.push(u + ': ' + s + ' -> ' + m); }); });
    ok(n > 0 && bad.length === 0, '6.' + (6 + i) + ' ' + lab + ': ' + n + ' keys, each spelling reads its own record' + (bad.length ? ' (' + bad.slice(0, 3).join('; ') + ')' : ''));
  });
}

/* ---- 7. the owner's renamed-scheme list, lines 18 and 21: pinned ---- */
{
  const c = { r: {}, d: {} };
  [['UTI Focused Fund (30 stocks) - Regular Plan - Growth Option', 'UTI Focused Fund-Reg(G)', 'UTI Focused Fund(G)-Direct Plan'],
   ['Navi Nifty Smallcap 250 Momentum quality index fund- Regular Plan', 'Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)', 'Navi Nifty Smallcap250 Momentum Quality 100 Index Fund(G)-Direct Plan']]
    .forEach(([n, r, d], i) => { const got = directOf(n, c); ok(got[0] === r && got[1] === d, '7.' + (i + 1) + ' ' + n + ' reads its scheme in both plans (data/owner/fund-aliases.json)' + (got[0] === r && got[1] === d ? '' : ' (got ' + got.join(', ') + ')')); });
}

/* ---- 8. the index family: a name naming an index family takes only a record naming the same families ---- */
{
  const M = (n, c) => E.matchInstrument(n, '', c, {});
  ok(M('Zeta NASDAQ Q 50 ETF', ['Zeta Nifty 50 ETF']) === null, '8.1 a Nasdaq name never takes a Nifty record');
  ok(M('Zeta Hang Seng BeES', ['Zeta ETF Nifty 50 BeES', 'Zeta Hang Seng BeES Fund']) === 'Zeta Hang Seng BeES Fund', '8.2 Hang Seng takes Hang Seng');
  ok(M('Tata S&P BSE Sensex Index Fund -Regular Plan', MFP) === 'Tata BSE Sensex Index Fund-Reg(G)', '8.3 "S&P BSE" is BSE');
  ok(M('HDFC Sensex Index Fund - Regular Plan', MFP) === 'HDFC BSE Sensex Index Fund(G)', '8.4 the Sensex is a BSE index');
  ok(M('Zeta Flexi Cap Fund', ['Zeta Flexicap Fund-Reg(G)']) === 'Zeta Flexicap Fund-Reg(G)', '8.5 a name naming no index family is unaffected');
}

/* ---- 9. the general check: every fund key of MF_PERF as a holding name, as written, apart and joined ---- */
{
  const split = s => s.replace(/([A-Za-z]{2,})(\d{2,})/g, '$1 $2');
  const glue = s => s.replace(/\b(Nifty|Sensex|BSE|Midcap|Smallcap|Next|Nasdaq|Top|Momentum|Quality|Value|Alpha|LargeMidcap|Microcap|MidSmallcap|Bharat|CPSE|PSU|S&P|Total Market|Bank|IT|Auto)\s+(\d{2,4})\b/g, '$1$2');
  const T = s => E.normalize(String(s).replace(/[(]adjusted[)]/gi, ' ')).join(' ');
  const RM = window.MFA_GATE.riskMatcher(REF.MF_RISK, REF.MF_PERF), FW = window.MFA_GATE.fundWords;
  const c = { r: {}, d: {} }; let n = 0; const bad = { reg: [], dir: [], risk: [] };
  MFP.forEach(k => { const rec = REF.MF_PERF[k]; if (rec && rec.aum == null && !rec.inception) return;
    new Set([k, split(k), glue(k)]).forEach(name => { n++; const [r, d] = directOf(name, c);
      if (r && T(r) !== T(k)) bad.reg.push(name + ' -> ' + r);
      if (d && T(d) !== T(k)) bad.dir.push(name + ' -> ' + d);
      const rk = RM.keyOfHolding({ name, perfSrc: r ? 'MF' : null, perfKey: r });
      if (rk && FW(rk) !== FW(k) && !(RM.formerKeyOf(k) === rk)) bad.risk.push(name + ' -> ' + rk); }); });
  ok(n === 2525 && bad.reg.length === 0, '9.1 Regular performance: ' + n + ' names, none reads another scheme' + (bad.reg.length ? ' (' + bad.reg.slice(0, 3).join('; ') + ')' : ''));
  ok(bad.dir.length === 0, '9.2 Direct performance: none reads another scheme' + (bad.dir.length ? ' (' + bad.dir.slice(0, 3).join('; ') + ')' : ''));
  ok(bad.risk.length === 0, '9.3 risk ratios: none reads another scheme (a record filed under the fund\'s former name is its own, D233)' + (bad.risk.length ? ' (' + bad.risk.slice(0, 3).join('; ') + ')' : ''));
}

/* ---- 10. the form of a record, the single-plan rule, the owner's renamed-scheme list (round 4) ---- */
{
  /* review V-193 F1: 7 schemes written without "Fund" / "FoF", in 5 spellings each (35): each reads its own Regular
     record and its own Direct plan, never the house ETF */
  const F1 = [
    ["Mirae Asset Nifty 100 ESG Sector Leaders", "Mirae Asset Nifty 100 ESG Sector Leaders FoF-Reg(G)", "Mirae Asset Nifty 100 ESG Sector Leaders FoF(G)-Direct Plan"],
    ["Motilal Oswal Nasdaq 100", "Motilal Oswal Nasdaq 100 FOF-Reg(G)", "Motilal Oswal Nasdaq 100 FOF(G)-Direct Plan"],
    ["Axis Silver", "Axis Silver FoF-Reg(G)", "Axis Silver FoF(G)-Direct Plan"],
    ["Aditya Birla SL Gold", "Aditya Birla SL Gold Fund-Reg(G)", "Aditya Birla SL Gold Fund(G)-Direct Plan"],
    ["Axis Gold", "Axis Gold Fund-Reg(G)", "Axis Gold Fund(G)-Direct Plan"],
    ["Kotak Gold", "Kotak Gold Fund(G)", "Kotak Gold Fund(G)-Direct Plan"],
    ["SBI Gold", "SBI Gold Fund-Reg(G)", "SBI Gold Fund(G)-Direct Plan"],
  ];
  const SUFFIX = [' -Reg(G)', ' (G)', ' - Direct Plan', ' - Regular Plan - Growth', ' Direct Growth'];
  const c = { r: {}, d: {} }; const bad = []; let n = 0;
  F1.forEach(([stem, regKey, dirKey]) => SUFFIX.forEach((sfx) => { n++; const [r, d] = directOf(stem + sfx, c); if (r !== regKey || d !== dirKey) bad.push(stem + sfx + ' -> ' + r + ' / ' + d); }));
  ok(n === 35 && bad.length === 0, '10.1 ' + n + ' spellings of 7 schemes without "Fund" / "FoF" read their own Regular record and their own Direct plan' + (bad.length ? ' (' + bad.slice(0, 3).join('; ') + ')' : ''));
  const M = (nm, cands) => E.matchInstrument(nm, '', cands, {});
  ok(M('Zeta Gold -Reg(G)', ['Zeta Gold ETF', 'Zeta Gold Fund-Reg(G)']) === 'Zeta Gold Fund-Reg(G)', '10.2 a name that does not say ETF never takes an ETF record');
  ok(M('Zeta Gold ETF Growth', ['Zeta Gold ETF', 'Zeta Gold Fund-Reg(G)']) === 'Zeta Gold ETF', '10.3 a name that says ETF takes only an ETF record');
  ok(M('Zeta Nifty 50 Exchange Traded Fund', ['Zeta Nifty 50 Index Fund-Reg(G)', 'Zeta Nifty 50 ETF']) === 'Zeta Nifty 50 ETF', '10.4 "Exchange Traded Fund" says ETF');
  ok(OWN.singlePlanFor('Zeta Gold -Reg(G)', 'Zeta Gold ETF') === false && OWN.singlePlanFor('Zeta Gold ETF - Regular Plan', 'Zeta Gold ETF') === true && OWN.singlePlanFor('Zeta Gold', 'Zeta Gold ETF') === true,
    '10.5 the single-plan fallback: only for a name that states no plan, or reads as an ETF');
  /* review V-193 F2: an "ETFs ... FoF" name is a fund of funds, never an ETF */
  const F2 = 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOF - Regular Plan - Growth';
  ok(E.normalize(F2).indexOf('etfs') >= 0 && E.normalize(F2).indexOf('etf') < 0 && E.normalize('X Gold ETFs').indexOf('etfs') >= 0, '10.6 "ETFs" stays plural, in a fund of funds and elsewhere (round 5)');
  ok(M(F2, Object.keys(REF.EQUITY_ANALYTICS)) === null && M(F2, MFP) === 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOF-Reg(G)', '10.7 that FoF reads its own record and no ETF\'s equity look-through');
  ok(E.normalize('Aditya Birla SL Multi - Cap Fund - Reg(G)').join(' ') === E.normalize('Aditya Birla SL Multi-Cap Fund-Reg(G)').join(' '), '10.8 spaced hyphens: "Multi - Cap" reads as "Multi-Cap"');
  /* the owner's renamed-scheme list (data/owner/fund-aliases.json): every former name reads its scheme in both plans */
  const AL = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'data', 'owner', 'fund-aliases.json'), 'utf8')).aliases;
  const wrong = [];
  /* not pinned on this page: line 17 (its key is also ICICI Pru Savings Fund's), lines 11 and 13 (no answer by name) */
  const NOT_PINNED = new Set([11, 13, 17]);
  AL.forEach((a) => { if (NOT_PINNED.has(a.line)) return; const [r, d] = directOf(a.oldName + ' - Regular Plan - Growth', c); if (r !== a.regular || d !== a.direct) wrong.push(a.line + ' ' + a.oldName + ' -> ' + r + ' / ' + d); });
  ok(wrong.length === 0, '10.9 ' + (AL.length - NOT_PINNED.size) + ' lines of the owner\'s renamed-scheme list read their scheme, Regular and Direct' + (wrong.length ? ' (' + wrong.slice(0, 3).join('; ') + ')' : ''));
  ok(directOf('Aditya Birla SL Equity Hybrid \'95 Fund - Regular Plan - Growth', c)[0] === null && directOf('Motilal Oswal Multicap 35 Fund - Growth', c)[0] === null, '10.10 lines 11 and 13 give no match by name (dashes), as before');
}

/* ---- 11. round 5: the form guard narrowed, a fund of ETFs, the union measurement ---- */
{
  const M = (nm, cands) => E.matchInstrument(nm, '', cands, {});
  const c = { r: {}, d: {} };
  /* review V-193 N1: an ETF written without the word ETF, as a bare name, reads its ETF (Regular and Direct), as on main */
  [['DSP BSE Sensex', 'DSP BSE Sensex ETF'], ['SBI Nifty 50', 'SBI Nifty 50 ETF'], ['Aditya Birla SL Nifty Bank', 'Aditya Birla SL Nifty Bank ETF']].forEach(([n, k], i) => {
    const [r, d] = directOf(n, c);
    ok(r === k && d === k, '11.' + (1 + i) + ' "' + n + '" reads ' + k + ', Regular and Direct (' + r + ' / ' + d + ')');
  });
  /* the ETF record is refused only to a name that states a plan or an option the record's name does not carry, or names a FoF */
  ok(M('Zeta Nifty Bank Growth', ['Zeta Nifty Bank ETF', 'Zeta Nifty 50 Index Fund-Reg(G)']) === null, '11.4 an ETF refused for its form leaves no other scheme behind it (no record)');
  ok(M('Zeta Gold -Reg(G)', ['Zeta Gold ETF', 'Zeta Gold Fund-Reg(G)']) === 'Zeta Gold Fund-Reg(G)' && M('Zeta Gold', ['Zeta Gold ETF', 'Zeta Gold Fund-Reg(G)']) === 'Zeta Gold ETF', '11.5 a plan stated: the house fund of the same name; a bare name: the ETF');
  ok(M('Zeta BSE 500 Dividend Leaders 50', ['Zeta BSE 500 Dividend Leaders 50 ETF']) === 'Zeta BSE 500 Dividend Leaders 50 ETF' && M('Zeta Nifty Growth Sectors 15', ['Zeta Nifty Growth Sectors 15 ETF']) === 'Zeta Nifty Growth Sectors 15 ETF', '11.6 "Dividend" and "Growth" that are words of the ETF\'s own name state no option');
  ok(M('Zeta Gold and Silver ETF -Reg(G)', ['Zeta Silver ETF', 'Zeta Gold and Silver ETF FoF-Reg(G)']) === null && M('Zeta Gold ETF -Reg(G)', ['Zeta Gold ETF', 'Zeta Gold ETF FoF-Reg(G)']) === 'Zeta Gold ETF', '11.7 a name that says ETF takes only an ETF, and only one of the same name');
  ok(M('Gold ETF', ['Axis Gold ETF', 'Zeta Gold ETF']) === null, '11.8 the word ETF is no evidence of the same scheme ("Gold ETF" reads no house\'s ETF)');
  /* review V-193 N2 and F2: a fund of ETFs written without "FoF" or with "FOFs" reads its own record, Regular and Direct, and no ETF's look-through */
  const N2 = [['Aditya Birla SL US Treasury 1-3 Year Bonds ETFs Passive', 'Aditya Birla SL US Treasury 1-3 Year Bonds ETFs Passive FOF-Reg(G)', 'Aditya Birla SL US Treasury 1-3 Year Bonds ETFs Passive FOF(G)-Direct Plan'],
    ['Aditya Birla SL US Treasury 3-10 Year Bond ETFs Passive', 'Aditya Birla SL US Treasury 3-10 Year Bond ETFs Passive FOF-Reg(G)', 'Aditya Birla SL US Treasury 3-10 Year Bond ETFs Passive FOF(G)-Direct Plan'],
    ['Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive', 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOF-Reg(G)', 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOF(G)-Direct Plan']];
  const N2SFX = [' -Reg(G)', ' (G)', ' - Direct Plan', ' - Regular Plan - Growth', ' Direct Growth'];
  const bad2 = []; let n2 = 0;
  N2.forEach(([stem, reg, dir]) => { if (MFP.indexOf(reg) < 0 || MFD.indexOf(dir) < 0) { bad2.push('no record ' + reg); return; } N2SFX.forEach((s) => { n2++; const [r, d] = directOf(stem + s, c); if (r !== reg || d !== dir) bad2.push(stem + s + ' -> ' + r + ' / ' + d); }); });
  ok(n2 === 15 && bad2.length === 0, '11.9 ' + n2 + ' spellings of 3 funds of ETFs without "FoF" read their own Regular record and own Direct plan' + (bad2.length ? ' (' + bad2.slice(0, 3).join('; ') + ')' : ''));
  const F2s = 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOFs - Regular Plan - Growth';
  ok(M(F2s, Object.keys(REF.EQUITY_ANALYTICS)) === null && M(F2s, MFP) === N2[2][1], '11.10 "...Passive FOFs" reads its own record and no ETF\'s equity look-through');
  /* the union measurement (tools/cr0021-union/), in a form that runs in seconds: a fixed sample of the spellings that read
     their own scheme on main (6d0d97d3), each with the record it read there; each must read it now. The sample is
     tools/cr0021-union/sample.json (made by sample.js); the full run and its table are made by the scripts beside it. */
  const S = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'cr0021-union', 'sample.json'), 'utf8'));
  const P = require('../cr0021-union/page.js');
  const res = P.runLoaded(E, REF, window, S.rows.map((x) => ({ name: x[0], src: x[1], u: x[2] })));
  const lost = []; let checks = 0;
  S.rows.forEach(([name, src, , rec]) => Object.keys(rec).forEach((uni) => { checks++; const want = rec[uni] === '=' ? src : rec[uni], now = res[name] ? res[name][uni] : undefined; if (now !== want) lost.push(uni + ' ' + name + ': ' + want + ' -> ' + now); }));
  ok(S.rows.length >= 500 && lost.length === 0, '11.11 union sample: ' + S.rows.length + ' spellings, ' + checks + ' records (' + S.universes.join(', ') + ') that read their own scheme on main read it now' + (lost.length ? ' (' + lost.length + ': ' + lost.slice(0, 3).join('; ') + ')' : ''));
}

/* ---- 12. round 6: retirement and children's plans, the Direct table by the holding's own name ---- */
{
  const M = (nm, cands) => E.matchInstrument(nm, '', cands, {});
  const c = { r: {}, d: {} };
  const dirOf = (n) => { const r = E.matchInstrument(n, '', MFP, c.r); let d = OWN.key(n, r, MFD, c.d, MFP); if (!d && r && OWN.singlePlanFor(n, r)) d = r; return [r, d]; };
  /* review V-193 B1: AMFI's name of a plan whose Regular record the table lacks */
  const B1 = ['HDFC Retirement Savings Fund - Hybrid Equity Plan - Direct Plan - Growth', 'HDFC RETIREMENT SAVINGS FUND - HYBRID - EQUITY PLAN - DIRECT PLAN - GROWTH'];
  B1.forEach((n, i) => { const [r, d] = dirOf(n); ok(r === null && d === 'HDFC Retirement Fund-Hybrid-Equity Plan(G)-Direct Plan', '12.' + (1 + i) + ' "' + n + '": Regular dashes, Direct its own plan (' + r + ' / ' + d + ')'); });
  ok(M('Zeta Retirement Fund - Equity Plan - Growth', ['Zeta Equity Savings Fund-Reg(G)', 'Zeta Retirement Fund-Debt Plan-Reg(G)']) === null
    && M('Zeta Retirement Fund - Equity Plan - Growth', ['Zeta Retirement Fund-Debt Plan-Reg(G)', 'Zeta Retirement Fund-Equity Plan-Reg(G)']) === 'Zeta Retirement Fund-Equity Plan-Reg(G)',
    '12.3 a retirement fund takes only a retirement record of the same plan');
  ok(M('Zeta Retirement Fund - Aggressive Plan - Regular Plan - Income Distribution cum Capital Withdrawal Option (IDCW)', ['Zeta Retirement Fund-Aggressive Plan-Reg(G)']) === 'Zeta Retirement Fund-Aggressive Plan-Reg(G)', '12.4 the income option\'s long name is no plan word');
  /* rule C order: an ETF written without "ETF" is never read as a Direct key of another form */
  ok(dirOf('Axis Gold')[1] === 'Axis Gold ETF' && dirOf('Aditya Birla SL Nifty Bank')[1] === 'Aditya Birla SL Nifty Bank ETF' && dirOf('Aditya Birla SL Nifty Bank Growth')[1] === null, '12.5 bare ETF names keep their ETF in the Direct list; a refused one shows dashes');
  ok(dirOf('Tata Retirement Savings Fund - Moderate Plan - Direct Plan - Growth')[1] === 'Tata Retirement Sav Fund - Mod Plan(G)-Direct Plan', '12.6 the registrar\'s long form reads its own Direct plan');
  /* the full run's distinct-fund-join case: two different funds of ETFs are not offered to one another */
  ok(M('Zephyr Gold ETF Fund of Fund - Direct Plan - Growth', ['Zephyr Silver ETF Fund of Fund - Direct Plan - Growth']) === null, '12.7 "Gold ETF Fund of Fund" is not "Silver ETF Fund of Fund"');
  ok(M('Quill Harbour Retirement Fund Pure Equity Plan - Direct Plan - Growth', ['Quill Harbour Retirement Fund Hybrid Aggressive Plan - Direct Plan - Growth']) === null, '12.8 a retirement fund\'s Pure Equity Plan is not its Hybrid Aggressive Plan');
}

process.exit(fail ? 1 : 0);
