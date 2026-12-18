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
  ok(M('Navi Nifty Smallcap 250 Momentum quality index fund- Regular Plan', MFP) === null, '3.9 the former name without "100" takes no record by name (the new dashboard identifies it by the renamed-scheme list)');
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

process.exit(fail ? 1 : 0);
