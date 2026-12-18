/* ============================================================================
   CR-0019: a fund's own risk record in MF Analysis; true shares in the Rebalancing
   Impact; equity funds of commodity companies in the equity look-through.
   The expected records are read off the month's data by hand (MF_RISK, MF_PERF);
   the impact and look-through figures are worked by hand on fictional funds below.
     node tools/regression/CR-0019-figures.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { load, ROOT } = require('../engine-host.js');
const { E, REF, Ppt, XLSX } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near2 = (a, b) => a != null && Math.abs(a - b) < 0.005;
const hold = (name, cmvCr, asset, category, amc, product) => ({ client: 'Client One', name, product: product || 'Mutual Funds', asset, category, amc: amc || '',
  cmv: cmvCr * 100, cmvCr, invCr: cmvCr, inv: cmvCr * 100, distributor: '' });
const review = (rows, ref) => E.computeReview(rows, ref || REF, { familyName: 'Test', asOnDate: '30 Nov 2026' });

/* ---- 1. MF Analysis: the fund's own record ---- */
const G = window.MFA_GATE, MFR = REF.MF_RISK, M = G.riskMatcher(MFR, REF.MF_PERF);
[ /* name as the vendor or a base file writes it -> its own record in MF_RISK, or none (dashes) */
  ['Tata ELSS-Tax Saver Fund-Reg(G)', 'Tata ELSS Fund-Reg(IDCW Payout)', 'ELSS and "ELSS Tax Saver" are one fund; its record is held under IDCW Payout'],
  ['LIC MF ELSS Tax Saver Fund-Reg(G)', 'LIC MF ELSS Tax Saver-Reg(G)', 'the word "Fund" does not tell two funds apart'],
  ['HDFC ELSS-Tax Saver Fund(G)', 'HDFC ELSS Tax saver(G)', 'HDFC ELSS reads its own record'],
  ['HDFC Large & Mid Cap Fund-Reg(G)', 'HDFC Large and Mid Cap Fund-Reg(G)', '"&" is "and"'],
  ['ICICI Pru Focused Fund(G)', 'ICICI Pru Focused Equity Fund(G)', '"Focused" is "Focused Equity"'],
  ['ICICI Prudential Large Cap Fund - Growth', 'ICICI Pru Large Cap Fund(G)', 'Prudential is Pru, "Growth" an option word'],
  ['HDFC Mid-Cap Opportunities Fund - Regular Plan - Growth', 'HDFC Mid Cap Fund-Reg(G)', '"Mid-Cap" is "Mid Cap", Opportunities a generic word'],
  ['Axis Focused Fund - Regular Gr', 'Axis Focused Fund-Reg(G)', '"Gr" is an option word'],
  ['JM ELSS Tax Saver Fund(G)', 'JM ELSS Tax Saver Fund(G)', 'a record under the name itself'],
  ['JioBlackRock Flexi Cap Fund(G)-Direct Plan', 'JioBlackRock Flexi Cap Fund(G)-Direct Plan', 'a Direct plan reads its Direct record'],
  ['JioBlackRock Flexi Cap Fund-Reg(G)', null, 'a Regular plan never takes the Direct plan\'s record'],
  ['Quantum Value Fund - Regular Plan - Growth', null, 'nor in a base-file spelling'],
  ['Axis Retirement Fund-Conservative Plan-Reg(G)', null, 'Axis Retirement: no record of its own in the risk data'],
  ['NJ ELSS Tax Saver Fund-Reg(G)', null, 'NJ ELSS: record held under "Scheme" (follow-up)'],
  ['TRUSTMF Large & Mid Cap Fund-Reg(G)', null, 'TrustMF Large & Mid has no record'],
  ['Quantum Flexi Cap Fund-Reg(G)', null, 'Quantum Flexi Cap has no record'],
  ['ICICI Pru Healthcare Fund-(G)', null, 'ICICI Pru Healthcare: the name alone finds none (its record is filed under the former P.H.D name, 1.28)'],
  ['Sample Flexi Cap Fund - Regular Plan - Growth', null, 'an invented fund has none'],
].forEach(([n, want, why], i) => { const k = M.keyOf(n); ok(k === want && (want ? M(n) === MFR[want] : M(n) === null), '1.' + (i + 1) + ' ' + n + ' -> ' + (want || 'dashes') + ': ' + why + (k === want ? '' : ' (got ' + k + ')')); });

{ /* a base-file book: the name the holding was identified by first */
  const rows = [hold('ICICI Prudential Bluechip Fund - Growth', 10, 'Equity', 'Large Cap Fund', 'ICICI Prudential Mutual Fund'),
    hold('Tata ELSS Tax Saver Fund - Regular Plan - Growth', 10, 'Equity', 'ELSS', 'Tata Mutual Fund'),
    hold('ICICI Prudential Bluechip Fund - Direct Plan - Growth', 10, 'Equity', 'Large Cap Fund', 'ICICI Prudential Mutual Fund')];
  review(rows);
  ok(M.keyOfHolding(rows[0]) === 'ICICI Pru Large Cap Fund(G)', '1.19 ICICI Pru Bluechip takes ICICI Pru Large Cap\'s record, its present name (PD-36)');
  ok(M.keyOfHolding(rows[2]) === 'ICICI Pru Large Cap Fund(G)', '1.20 and its Direct plan the same record (the risk ratios hold no Direct record for it)');
  ok(M.keyOfHolding(rows[1]) === 'Tata ELSS Fund-Reg(IDCW Payout)', '1.21 Tata ELSS Tax Saver held in a base file: its own record');
}
{ /* every reader of the lookup uses the one matcher */
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(!/function _fuzzy\(|bestScore>=1\?best:null/.test(html), '1.22 the two partial-name matchers are gone from the page');
  ok(html.indexOf('var rd=riskOf(h)||{};') > 0 && html.indexOf('var _r=riskOf(hh);') > 0 && html.indexOf('var rd=_riskOf(h)||{};') > 0,
    '1.23 the tab, the rebalancing rationale (window.__MFA_DATA) and the slide read the fund\'s own record');
}

{ /* round 2: a renamed scheme is dated by its present name; the rationale is gated as the tab is (as on 31 Oct 2026) */
  const rows = [['SBI Long Term Equity Fund - Regular Plan - Growth', 'SBI Mutual Fund', 'ELSS'], ['Axis Long Term Equity Fund - Growth', 'Axis Mutual Fund', 'ELSS'],
    ['Motilal Oswal Multicap 35 Fund - Growth', 'Motilal Oswal Mutual Fund', 'Flexi Cap Fund'], ['NJ ELSS Tax Saver Scheme - Regular Plan - Growth', 'NJ Mutual Fund', 'ELSS'],
    ['ICICI Prudential Pharma Healthcare and Diagnostics (P.H.D) Fund - Growth', 'ICICI Prudential Mutual Fund', 'Sectoral / Thematic'],
    ['ICICI Pru Healthcare Fund-(G)', 'ICICI Prudential Mutual Fund', 'Sectoral / Thematic']].map(([n, amc, c]) => hold(n, 1, 'Equity', c, amc));
  review(rows);
  const gate = h => { const k = M.keyOfHolding(h); return { k, st: G.status(M.gateHolding(h), k ? MFR[k] : {}, REF, '31 Oct 2026') }; };
  [[0, 'SBI ELSS Tax Saver Fund-Reg(IDCW)', 0.66], [1, 'Axis ELSS Tax Saver Fund-Reg(G)', 0.56], [2, 'Motilal Oswal Flexi Cap Fund-Reg(G)', 0.71]].forEach(([i, key, sh], j) => {
    const g = gate(rows[i]);
    ok(g.k === key && g.st === 'ok' && MFR[key].sharpe === sh, '1.' + (24 + j) + ' ' + rows[i].name + ': its own record (' + key + ', Sharpe ' + sh + '), dated by its present name: ' + g.st);
  });
  const nj = gate(rows[3]);
  ok(nj.st === 'young' && G.mask(MFR[nj.k]).sharpe === undefined && MFR[nj.k].cat === G.mask(MFR[nj.k]).cat,
    '1.27a NJ ELSS (launched 2023) is under five years: the gate blanks its ratios, keeps its category');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(/var _r=riskOf\(hh\);[\s\S]{0,200}window\.MFA_GATE\.status\(\(_ownRisk\?_ownRisk\.gateHolding\(hh\):hh\),_r,activeRef,[^\n]*_r=window\.MFA_GATE\.mask\(_r\);/.test(html),
    '1.27b the drafted rebalancing rationale reads the ratios through the same gate and mask as the tab');
  const phd = gate(rows[4]);
  ok(phd.k === 'ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund-(G)' && phd.st === 'ok' && MFR[phd.k].sharpe === 1.13,
    '1.27 the P.H.D fund under its former name: its own record (Sharpe 1.13), dated by its present name ICICI Pru Healthcare (line 23, D233)');
  const hc = gate(rows[5]);
  ok(rows[5].perfKey === 'ICICI Pru Healthcare Fund-(G)' && hc.k === 'ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund-(G)' && hc.st === 'ok' && M.ofHolding(rows[5]).sharpe === 1.13,
    '1.28 ICICI Pru Healthcare under its present name: no record of its own, so the record filed under its former P.H.D name (Sharpe 1.13), dated by its present name (D233)');
  const dh = Object.assign(hold('ICICI Prudential Healthcare Fund - Direct Plan - Growth', 1, 'Equity', 'Sectoral / Thematic', 'ICICI Prudential Mutual Fund'), { perfSrc: 'MF', perfKey: 'ICICI Pru Healthcare Fund-(G)-Direct Plan' });
  ok(M.keyOfHolding(dh) === 'ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund-(G)', '1.29 its Direct plan the same record (a Direct plan may read the Regular record; never the reverse)');
  const bc = Object.assign(hold('ICICI Pru Large Cap Fund(G)', 1, 'Equity', 'Large Cap Fund'), { perfSrc: 'MF', perfKey: 'ICICI Pru Large Cap Fund(G)' });
  ok(M.keyOfHolding(bc) === 'ICICI Pru Large Cap Fund(G)' && M.formerKeyOf('ICICI Pru Large Cap Fund(G)') === null, '1.30 a renamed fund with a record under its present name keeps it (ICICI Pru Large Cap; its former Bluechip name files none)');
  ok(M.formerKeyOf('ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund-(G)') === null && M.formerKeyOf('ICICI Pru Healthcare Fund II-(G)') === null, '1.31 never the list read the first way round, never a similar name');
}

/* ---- 2. Rebalancing Impact: the true share on the side where a line is not in the top list ----
   Fund A (100% equity): Company X 10%, A01..A19 at 4.5% each, A20 4%, Company Y 0.5%.
   Fund B (100% equity): Company Y 31%, B01..B23 at 3% each.
   Today: 100 Cr in A. Top 20 = X (10.00) and A01..A19 (4.50); A20 (4.00) and Y (0.50) are below the cut.
   After the plan: 10 Cr in A, 90 Cr in B. Y = 0.05 + 27.90 = 27.95; X = 1.00; A01..A19 = 0.45; A20 = 0.40; B01..B23 = 2.70.
   Top 20 = Y and nineteen B companies; X (1.00) leaves the list.
   Expected rows: Y 0.50 -> 27.95 (+27.45); X 10.00 -> 1.00 (-9.00); A01 4.50 -> 0.45 (-4.05); never 0.00. */
const A = 'Alphacore Equity Fund-Reg(G)', B = 'Betacrest Equity Fund-Reg(G)';
const pad = i => (i < 10 ? '0' : '') + i;
const stocksA = [['Company X Ltd', 10, 'Large Cap']]; for (let i = 1; i <= 19; i++) stocksA.push(['A' + pad(i) + ' Ltd', 4.5, 'Large Cap']);
stocksA.push(['A20 Ltd', 4, 'Large Cap'], ['Company Y Ltd', 0.5, 'Large Cap']);
const stocksB = [['Company Y Ltd', 31, 'Large Cap']]; for (let i = 1; i <= 23; i++) stocksB.push(['B' + pad(i) + ' Ltd', 3, 'Large Cap']);
const REFI = Object.assign({}, REF, { EQUITY_ANALYTICS: Object.assign({}, REF.EQUITY_ANALYTICS, {
  [A]: { weight: 100, mcap: { 'Large Cap': 100 }, sector: { Energy: 10, Banks: 89.5, Metals: 0.5 }, stocks: stocksA },
  [B]: { weight: 100, mcap: { 'Large Cap': 100 }, sector: { Metals: 31, IT: 69 }, stocks: stocksB } }) });
const cur = review([hold(A, 100, 'Equity', 'Flexi Cap')], REFI).equityAnalytics;
const post = review([hold(A, 10, 'Equity', 'Flexi Cap'), hold(B, 90, 'Equity', 'Flexi Cap')], REFI).equityAnalytics;
ok(cur.stocks.length === 20 && !cur.stocks.some(s => s.k === 'Company Y Ltd') && post.stocks.length === 20 && !post.stocks.some(s => s.k === 'Company X Ltd'),
  '2.1 the plan: Company X leaves the top 20, Company Y enters it');
ok(near2(cur.allPct.stocks['Company Y Ltd'], 0.5) && near2(post.allPct.stocks['Company X Ltd'], 1), '2.2 the engine keeps every company\'s share: Y today 0.50, X after 1.00');

/* the live screen's table and the slide's pairing, run from the page's own UI block */
const ui = (() => { const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), re = /<script([^>]*)>/g; let m;
  while ((m = re.exec(html))) { const e = html.indexOf('</script>', m.index), b = html.slice(m.index + m[0].length, e); if (b.includes('function rbCmpTable(')) return b; re.lastIndex = e; } })();
const fnSrc = name => { const s = ui.indexOf('function ' + name + '('); let d = 0; for (let i = ui.indexOf('{', s); i < ui.length; i++) { if (ui[i] === '{') d++; else if (ui[i] === '}' && --d === 0) return ui.slice(s, i + 1); } };
const pairSrc = ui.slice(ui.indexOf('var pair=function(a,b,aAll,bAll)'), ui.indexOf('return o; };', ui.indexOf('var pair=function(a,b,aAll,bAll)')) + 12);
const ctx = vm.createContext({}); vm.runInContext(fnSrc('rbEsc2') + '\n' + fnSrc('rbCmpTable') + '\n' + pairSrc + '\nthis.cmp=rbCmpTable; this.pair=pair;', ctx);
const screen = ctx.cmp('Top Underlying Holdings', cur.stocks, post.stocks, 'k', 'pct', cur.allPct.stocks, post.allPct.stocks);
const rowOf = (h, k) => { const m = new RegExp('<tr><td[^>]*>' + k + '</td><td>([^<]*)</td><td>([^<]*)</td><td[^>]*>([^<]*)</td></tr>').exec(h); return m ? m.slice(1) : null; };
const rows = h => (h.match(/<tr><td[^>]*>([^<]*)<\/td>/g) || []).map(s => s.replace(/<[^>]*>/g, ''));
ok(JSON.stringify(rowOf(screen, 'Company Y Ltd')) === '["0.50","27.95","+27.45"]', '2.3 screen: Company Y 0.50 -> 27.95, +27.45 (' + rowOf(screen, 'Company Y Ltd') + ')');
ok(JSON.stringify(rowOf(screen, 'Company X Ltd')) === '["10.00","1.00","-9.00"]', '2.4 screen: Company X 10.00 -> 1.00, -9.00 (' + rowOf(screen, 'Company X Ltd') + ')');
ok(JSON.stringify(rowOf(screen, 'A01 Ltd')) === '["4.50","0.45","-4.05"]' && rows(screen).length === 40 && rows(screen).indexOf('A20 Ltd') < 0,
  '2.5 every company of the two top lists, 40 rows, no "Other" line; A01 4.50 -> 0.45; A20, in neither list, has no row');
ok(rows(screen)[0] === 'Company Y Ltd' && rows(screen)[1] === 'Company X Ltd' && rows(screen)[2] === 'A01 Ltd', '2.6 rows ordered by the larger share of the two: Y, X, then the A companies');
const old = ctx.cmp('Top Underlying Holdings', cur.stocks, post.stocks, 'k', 'pct');
ok(JSON.stringify(rowOf(old, 'Company X Ltd')) === '["10.00","0.00","-10.00"]', '2.7 a caller that passes no whole shares gets the two top lists alone');
const pr = ctx.pair(cur.stocks, post.stocks, cur.allPct.stocks, post.allPct.stocks), py = pr.find(r => r.k === 'Company Y Ltd'), px = pr.find(r => r.k === 'Company X Ltd');
ok(py.a.toFixed(2) === '0.50' && py.b.toFixed(2) === '27.95' && px.a.toFixed(2) === '10.00' && px.b.toFixed(2) === '1.00' && pr[0].k === 'Company Y Ltd' && pr[1].k === 'Company X Ltd' && pr.length === 40,
  '2.8 the slide\'s rows: the same figures and order');
const sec = ctx.cmp('Top Sectors', cur.sectors, post.sectors, 'k', 'pct', cur.allPct.sectors, post.allPct.sectors);
ok(JSON.stringify(rowOf(sec, 'Metals')) === '["0.50","27.95","+27.45"]' && JSON.stringify(rowOf(sec, 'IT')) === '["0.00","62.10","+62.10"]',
  '2.9 sectors: Metals 0.50 -> 27.95; IT, not held today, 0.00 -> 62.10');
{ /* the slide itself, from window.__REBAL_DATA as the tab leaves it (the workbook has no impact sheet) */
  window.__REBAL_DATA = { impact: { equity: [1], debt: [], eqMcap: ctx.pair(cur.mcap, post.mcap), eqSectors: ctx.pair(cur.sectors, post.sectors, cur.allPct.sectors, post.allPct.sectors), eqStocks: pr } };
  const m = review([hold(A, 100, 'Equity', 'Flexi Cap')], REFI);
  E.buildPPTX(m, Ppt, 'rbimpact').write({ outputType: 'nodebuffer' }).then(buf => {
    const z = XLSX.CFB.read(Buffer.from(buf), { type: 'buffer' });
    const xml = z.FileIndex.filter((f, i) => /slides\/slide\d+\.xml$/.test(z.FullPaths[i])).map(f => Buffer.from(f.content).toString('utf8')).join('');
    const t = (xml.match(/<a:t>[^<]*<\/a:t>/g) || []).map(s => s.slice(5, -6));
    const at = t.indexOf('Company X Ltd');
    ok(at > 0 && t[at + 1] === '10.00' && t[at + 2] === '1.00' && t[at + 3] === '-9.00', '2.10 slide: Company X 10.00, 1.00, -9.00');
    const ay = t.indexOf('Company Y Ltd');
    ok(ay > 0 && t[ay + 1] === '0.50' && t[ay + 2] === '27.95' && t[ay + 3] === '+27.45', '2.11 slide: Company Y 0.50, 27.95, +27.45');
    part3();
  }).catch(e => { ok(false, '2.10 slide builds: ' + (e && e.message)); part3(); });
}

/* ---- 3. Equity look-through: an equity fund of commodity companies is an equity fund ----
   Zetacor Commodities Fund (equity, 10 Cr): Metals 60%, Energy 40%, all large cap.
   Zetacor Gold Fund (5 Cr), even with an equity record, holds gold: left out by design.
   Equity block: 10 Cr; Metals 60.00, Energy 40.00; the gold fund is the only exclusion. */
function part3() {
  const C = 'Zetacor Commodities Fund-Reg(G)', GD = 'Zetacor Gold Fund-Reg(G)';
  const rec = { weight: 100, mcap: { 'Large Cap': 100 }, sector: { Metals: 60, Energy: 40 }, stocks: [['Zeta Metals Ltd', 60, 'Large Cap'], ['Zeta Energy Ltd', 40, 'Large Cap']] };
  const REFC = Object.assign({}, REF, { EQUITY_ANALYTICS: Object.assign({}, REF.EQUITY_ANALYTICS, { [C]: rec, [GD]: rec }) });
  const rows = [hold(C, 10, 'Equity', 'Sectoral/Thematic'), hold(GD, 5, 'Equity', 'Sectoral/Thematic')];
  const m = review(rows, REFC), ea = m.equityAnalytics, s = k => (ea.sectors.find(x => x.k === k) || {}).pct;
  ok(rows[0].eqKey === C && near2(ea.exposureCr, 10) && near2(s('Metals'), 60) && near2(s('Energy'), 40), '3.1 the commodities equity fund enters: 10 Cr, Metals 60.00, Energy 40.00');
  ok(ea.excluded.length === 1 && ea.excluded[0].name === GD && /Commodity/.test(ea.excluded[0].reason), '3.2 a gold fund stays out, by design');
  ok(m.overlap.funds.indexOf(C) >= 0 && m.overlap.funds.indexOf(GD) < 0, '3.3 the overlap takes the commodities equity fund, not the gold fund');
  ok(rows[0].asset === 'Equity' && rows[0].commodity === true && m.assetAllocation.presentAssets.join() === 'Equity', '3.4 the asset allocation keeps the base file\'s Equity; the performance bucket still reads the fund as a commodity fund');
  /* the month's own funds: each enters with its own record; gold and silver stay out */
  [['Quant Commodities Fund - Regular Plan - Growth', 'Quant Mutual Fund', 'Quant Commodities Fund-Reg(G)'],
    ['ICICI Prudential Commodities Fund - Growth', 'ICICI Prudential Mutual Fund', 'ICICI Pru Commodities Fund-Reg(G)'],
    ['Kotak Nifty Commodities Index Fund - Regular Plan - Growth', 'Kotak Mahindra Mutual Fund', 'Kotak Nifty Commodities Index Fund-Reg(G)'],
    ['ICICI Pru Nifty Commodities ETF', 'ICICI Prudential Mutual Fund', 'ICICI Pru Nifty Commodities ETF']].forEach(([n, amc, k], i) => {
    const r = [Object.assign(hold(n, 10, 'Equity', 'Sectoral/Thematic'), { amc })]; const mm = review(r);
    ok(r[0].eqKey === k && mm.equityAnalytics.excluded.length === 0 && mm.equityAnalytics.exposureCr > 0, '3.' + (5 + i) + ' ' + n + ': its own equity record (' + r[0].eqKey + ')');
  });
  [['Nippon India ETF Gold BeES', 'Commodity'], ['SBI Silver ETF', 'Equity'], ['HDFC Gold ETF Fund of Fund - Growth', 'Equity']].forEach(([n, a], i) => {
    const r = [hold(n, 10, a, '')]; const mm = review(r);
    ok(!r[0].eqKey && !r[0].hyKey && mm.equityAnalytics.excluded.length === 1, '3.' + (9 + i) + ' ' + n + ' (tagged ' + a + '): no equity look-through, as before');
  });
  process.exit(fail ? 1 : 0);
}
