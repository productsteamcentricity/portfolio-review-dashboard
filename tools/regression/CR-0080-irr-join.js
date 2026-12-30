/* ============================================================================
   CR-0080 - with a cash flow (IRR) report loaded, each holding shows the XIRR of
   its own transactions: its own option and plan, its own distributor.

   Invented books (tests/fixtures/irr-join-book.cjs), written as .xlsx and read as
   the page's uploads read them. Known answers: a purchase at the rate r is worth
   invested x (1 + r) ^ (days / 365) on the closing day.

     node tools/regression/CR-0080-irr-join.js [another copy of index.html]
   ========================================================================== */
'use strict';
const T = require('../../tests/fixtures/irr-join-book.cjs');
const { XLSX, E, REF } = require('../engine-host.js').load(process.argv[2]);   /* the old page, to see the faults: the test must fail on it */
const { P, Q, FUND, DIST } = T;

let n = 0, fail = 0;
const ok = (c, m) => { n++; if (!c) fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' for ' + JSON.stringify(b)));
const r2 = v => v == null ? null : Math.round(v * 100) / 100;

function read(b, o) {
  const f = T.files(XLSX, b, o), wb = XLSX.read(f.base, { type: 'array', cellDates: true, cellNF: true }), iw = XLSX.read(f.irr, { type: 'array', cellDates: true });
  return { rows: E.parseBaseRows(E.baseAoa(XLSX, wb.Sheets['Base File'])), irr: E.parsers.parseIRR(iw.SheetNames, s => XLSX.utils.sheet_to_json(iw.Sheets[s], { header: 1, raw: true })) };
}
const review = (rows, irr) => E.computeReview(rows, irr ? Object.assign({}, REF, { IRR: irr }) : REF, { familyName: 'Sample Family', asOnDate: T.AS_ON });
const see = (b, o) => { const r = read(b, o); return review(r.rows, r.irr); };
const client = (m, c) => m.clients.find(x => x.name === c);
/* a client's holdings: [fund, distributor, XIRR, BMXIRR]; a fund's rows without their names */
const items = (m, c) => client(m, c).rows.filter(r => r.level === 'item').map(r => [r.label, r.dist, r2(r.xirr), r2(r.bmxirr)]);
const of = (m, c, fund) => items(m, c).filter(r => r[0] === fund).map(r => r.slice(2));
const total = (m, c, level, label) => { const r = client(m, c).rows.find(x => x.level === level && (!label || x.label === label)); return [r2(r.xirr), r2(r.bmxirr)]; };
/* the rate of a set of flows, by bisection (d = days before the closing day) */
const rateOf = fl => { let lo = -0.9, hi = 3; for (let k = 0; k < 90; k++) { const q = (lo + hi) / 2; if (fl.reduce((s, t) => s + t.a * (1 + q) ** (t.d / 365), 0) < 0) hi = q; else lo = q; } return r2(lo * 100); };
const midFlows = b => b.fund.filter(t => t.client === P && t.name === FUND.mid);

/* ---- 1. the join, by name alone ---- */
{
  const J = (hs, names) => E.irrNameJoin ? E.irrNameJoin(hs.map(h => ({ name: h, amc: 'Sample Mutual Fund' })), names) : [];
  const low = s => s.toLowerCase(), S = 'Sample Flexi Cap Fund - ', G = S + 'Regular Plan - Growth', I = S + 'Regular Plan - IDCW', DG = S + 'Direct Plan - Growth', D = S + 'Regular Plan - Dividend Payout', R = S + 'Regular Plan - Dividend Reinvestment', G2 = 'Sample Flexi Cap Fund Reg Growth';
  for (const names of [[I, G], [G, I]]) eq(J([G], names), [low(G)], 'the Growth holding, the sold IDCW option in the same file (' + (names[0] === I ? 'first' : 'last') + ')');
  eq(J([G, I], [I, G]), [low(G), low(I)], 'both options held: each its own');
  eq(J([G], [I]), [null], 'only the other option in the file: joined to nothing');
  eq(J([DG], [G]), [null], 'only the other plan in the file: joined to nothing');
  eq(J([D, R], [R, D]), [low(D), low(R)], 'payout and reinvestment: each its own');
  eq(J([D], [R]), [null], 'only the reinvestment option in the file: joined to nothing');
  eq(J(['Sample  Flexi Cap Fund -  Regular Plan - GROWTH '], [I, G]), [low(G)], 'an equal name, spacing and case aside');
  eq(J([G2], [I, G]), [low(G)], 'another spelling of the same plan and option');
  eq(J(['Sample Large Cap Fund - Regular Plan - Growth'], ['Sample Large and Mid Cap Fund - Regular Plan - Growth']), [null], 'another fund of the house');
  eq(J([G2], [G, S + 'Regular - Growth Option']), [null], 'two instruments answer one holding: joined to neither');
  eq(J([G2, S + 'Regular Growth Option'], [G]), [null, null], 'two spellings held, the file writes a third: neither');
  eq(J([G, G2], [G]), [low(G), low(G)], 'two spellings held, one of them the file\'s: both');
  eq(J([G, DG], [G]), [low(G), null], 'a name taken by its own holding is closed to the other plan');
}

/* ---- 2. every row and every total ---- */
const book = T.book(), M = see(book), ps = T.parts();
{
  const tot = xs => { const rows = xs.map(x => x.base[0]); return [r2(T.pooled(rows, r => r.mv)), r2(T.pooled(rows, r => T.grow(r.inv, r.b, T.HELD)))]; };
  eq(of(M, P, FUND.flexi), [[14, 11]], 'the Growth option a client moved to: its own 14%, not the -10% of the IDCW option it sold');
  eq(of(M, Q, FUND.flexiIdcw), [[10, 11.5]], 'the IDCW option of the other client: its own 10%, not the 20% of the Growth option it sold');
  eq(items(M, P).filter(r => r[0] === FUND.mid), [[FUND.mid, DIST.alpha[0], 18, 12], [FUND.mid, DIST.beta[0], 6, 9]], 'one fund through two distributors: each row its own');
  eq(of(M, P, FUND.debt), [[8, 7]], 'a fund the report spells another way');
  eq(of(M, P, FUND.liquidDirect), [[6.5, 6]], 'the Direct plan, the report has only the Regular plan the client sold: the base file\'s figure');
  eq(of(M, Q, FUND.liquid), [[6, 6.2]], 'the Regular plan of the other client');
  eq(total(M, P, 'asset', 'Equity'), tot([ps.flexi, ps.midAlpha, ps.midBeta]), 'the Equity row pools the transactions of its rows');
  eq(total(M, P, 'asset', 'Debt'), [8, 7], 'the Debt row, of the holdings with transactions');
  eq(total(M, P, 'grand'), tot([ps.flexi, ps.midAlpha, ps.midBeta, ps.debt]), 'the Grand Total, each flow once');
  eq(total(M, Q, 'grand'), tot([ps.idcw, ps.liquid]), 'the Grand Total of the other client');
  const note = client(M, P).irrNote || '';
  ok(/2 instruments not held or not matched to a holding are in no row/.test(note), 'the note counts the two instruments the client sold');
  ok(/the transactions of 1 distributor of a held fund that no row carries are in no row \(₹0\.20 Cr invested, ₹0\.24 Cr redeemed or closing value\)/.test(note), 'the note counts the distributor the client left');
  const wb = E.buildXLSX(M, XLSX), sheet = name => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true });
  eq(sheet(P).filter(r => String(r[0]).trim() === FUND.mid).map(r => [r2(r[7]), r2(r[8])]), [[18, 12], [6, 9]], 'the workbook: the same rows');
}

/* ---- 3. the Fund IRR page: a line is the fund's own figure, over all its distributors ---- */
{
  const line = fund => { const x = M.contribLag.contributors.find(y => y.name === fund); return x ? r2(x.fund) : null; }, whole = rateOf(midFlows(book));
  eq(line(FUND.mid), whole, 'the fund held through two distributors and sold through a third: ' + whole.toFixed(2) + '%');
  eq([line(FUND.flexi), line(FUND.flexiIdcw)], [14, 10], 'the two options of one scheme, held by two clients');
}

/* ---- 4. where the rows cannot take their own distributor's flows, they share the fund's, as before ---- */
{
  const both = (what, b, o) => { const want = rateOf(midFlows(b)); eq(of(see(b, o), P, FUND.mid).map(r => r[0]), [want, want], what + ': the rows share the fund\'s ' + want.toFixed(2) + '%'); };
  both('the report has no distributor column', T.book(), { drop: 'DISTRIBUTOR' });
  both('its benchmark sheet has none', T.book(), { dropBench: 'DISTRIBUTOR' });
  both('a transaction without a distributor', T.book(p => { p.soldGamma.fund[0].dist = ''; }));
  both('a held distributor without a closing row', T.book(p => { p.midBeta.fund.pop(); }));
  both('a row whose distributor the report does not know', T.book(p => { p.midBeta.base[0].dist = 'Delta Wealth (ARN-00004)'; }));
  both('a row without a distributor', T.book(p => { p.midBeta.base[0].dist = ''; }));
  both('two rows of one distributor (its ARN on one of them only)', T.book(p => { p.midBeta.base[0].dist = DIST.alpha[1]; }));
  const other = T.book(p => { p.midAlpha.fund.concat(p.midAlpha.bench).forEach(t => { t.dist = 'alpha  wealth private limited.'; }); });
  eq(of(see(other), P, FUND.mid), [[18, 12], [6, 9]], 'a distributor is the same without its ARN, case, spaces and full stops');
}

/* ---- 5. the order of the rows in the files says nothing ---- */
{
  const turned = T.book(); turned.fund.reverse(); turned.bench.reverse(); turned.base.reverse();
  const back = see(turned), all = m => [P, Q].map(c => [items(m, c).map(String).sort(), total(m, c, 'grand')]);
  eq(all(back), all(M), 'both files the other way round: the same rows and totals');
}

/* ---- 6. the check for the status line ---- */
{
  const say = (b, o) => { const c = see(b, o).irrCheck; return c ? c.text : c; };
  const lead = k => 'Check: the XIRR of ' + (k > 1 ? k + ' holdings' : '1 holding') + ' differs from the base file\'s by more than 1 point: ';
  const stated = o => T.book(p => Object.keys(o).forEach(k => { p[k].base[0].x = o[k]; }));
  eq(say(T.book()), null, 'every figure agrees: nothing is said');
  eq(say(stated({ flexi: 13 })), null, 'exactly one point apart: nothing is said');
  eq(say(stated({ flexi: 11.7, idcw: 12.7 })), lead(2) + FUND.flexiIdcw + ' 10.00% against 12.70%; ' + FUND.flexi + ' 14.00% against 11.70%.', 'two holdings, the wider gap first, both figures');
  eq(say(stated({ midBeta: 9 })), lead(1) + FUND.mid + ' (' + P + ', ' + DIST.beta[0] + ') 6.00% against 9.00%.', 'a fund on two rows: whose, and which');
  const six = say(stated({ flexi: 11, midAlpha: 14, midBeta: 1, debt: 2, idcw: 17, liquid: 14 })) || '';
  ok(six.indexOf(lead(6) + FUND.liquid + ' 6.00% against 14.00%; ' + FUND.flexiIdcw) === 0 && six.split(' against ').length === 6 && / and 1 more\.$/.test(six), 'six holdings: five by name and one more');
  /* a base file with two rows of the fund: from the lowest to the highest it states */
  const lots = x => T.book(p => { const b = p.flexi.base[0]; p.flexi.base = [Object.assign({}, b, { inv: b.inv / 2, mv: b.mv / 2, x: x[0] }), Object.assign({}, b, { inv: b.inv / 2, mv: b.mv / 2, x: x[1] })]; });
  eq([say(lots([10, 20])), say(lots([10, 12]))], [null, lead(1) + FUND.flexi + ' 14.00% against 10.00% to 12.00%.'], 'a holding on two rows of the base file: inside their range, and outside it');
  /* a purchase of 200 days that has grown 6%: the base file states the absolute return, the transactions give a rate a year */
  const SHORT = 'Narmada Short Duration Fund - Regular Plan - Growth';
  const young = (paid, x) => T.book(p => { p.young = T.held(Q, SHORT, 'alpha', 1e6, 0, 0, { days: 200, base: [x, null] }); const b = p.young.base[0]; b.mv = 1.06e6; p.young.fund[0].a = -paid; p.young.fund[1].a = 1.06e6; });
  eq(say(young(1e6, 6)), null, 'an absolute return under a year is no difference');
  eq(say(young(1.1e6, 6)), lead(1) + SHORT + ' ' + rateOf([{ d: 200, a: -1.1e6 }, { d: 0, a: 1.06e6 }]).toFixed(2) + '% against ' + rateOf([{ d: 200, a: -1e6 }, { d: 0, a: 1.06e6 }]).toFixed(2) + '% annualised.', 'another purchase in the report: named, the base file\'s return as a rate a year');
  /* the two files of different dates: 10 days on, the market 2% higher; the holding is 100 days old */
  const later = x => T.book(p => { p.young = T.held(Q, SHORT, 'alpha', 1e6, 0, 0, { days: 100, base: [x, null] }); p.young.base[0].mv = 1.05e6; p.young.fund[1].a = 1.071e6; }), at100 = rateOf([{ d: 100, a: -1e6 }, { d: 0, a: 1.05e6 }]);
  eq(say(later(at100), { shift: 10 }), null, 'the report ends 10 days later: what the market did in them is no difference');
  ok((say(later(30), { shift: 10 }) || '').indexOf(lead(1) + SHORT) === 0, 'and a figure that is wrong on either date is named');
  eq(say(stated({ flexi: 2 }), { shift: 40 }), 'The XIRRs of the cash flow report (to 9 Jan 2027) are not checked against the base file\'s (to 30 Nov 2026): the two dates are more than 31 days apart.', 'the report ends 40 days later: one sentence instead');
  const far = see(stated({ flexi: 11.7 })), all = JSON.stringify(E.buildXLSX(far, XLSX).Sheets);
  ok(!!far.irrCheck && far.irrCheck.n === 1 && all.indexOf('differs from the base file') < 0, 'the workbook does not carry it');
}

/* ---- 7. the report removed, or another one loaded: from the base file's figures ---- */
{
  const r = read(T.book(p => { p.flexi.base[0].x = 13.4; p.flexi.base[0].b = 10.4; })), at = m => of(m, P, FUND.flexi)[0];
  const with1 = at(review(r.rows, r.irr)), without = at(review(r.rows)), other = at(review(r.rows, { date: r.irr.date, fund: r.irr.fund.filter(t => t.instrument !== FUND.flexi), bench: r.irr.bench.filter(t => t.instrument !== FUND.flexi) })), again = at(review(r.rows, r.irr));
  eq([with1, without, other, again], [[14, 11], [13.4, 10.4], [13.4, 10.4], [14, 11]], 'loaded, removed, a report without the fund, loaded again');
}

/* ---- 8. the tax lots: matched by the exact name before and after (these lines pass on the old page too) ---- */
{
  const r = read(T.book()), tx = E.computeTaxation(r.rows, Object.assign({}, REF, { IRR: r.irr }), new Date(T.ON * 864e5));
  eq(tx.positions.map(p => [p.client, p.name, p.lots, p.fifoUnits, p.baseUnits, r2((p.ltGain + p.stGain) * 100)]),
    [[P, FUND.flexi, 1, 2e5, 2e5, 48.15], [Q, FUND.flexiIdcw, 1, 1.8e5, 1.8e5, 29.79], [Q, FUND.liquid, 1, 8e4, 8e4, 7.64]], 'the holdings whose lots reconcile: their lots, units and gains');
  eq(tx.unreconciled.map(p => [p.name, p.fifoUnits, p.baseUnits]), [[FUND.mid, 4e5, 2.4e5], [FUND.debt, 0, 3e5], [FUND.mid, 4e5, 1.6e5], [FUND.liquidDirect, 0, 2e4]], 'and those that do not: a fund on two rows, another spelling, another plan');
}
console.log(fail ? '\n' + fail + ' of ' + n + ' FAILED' : '\nall ' + n + ' passed');
process.exit(fail ? 1 : 0);
