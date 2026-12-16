/* ============================================================================
   CR-0016: the Direct list of the Performance tab shows a SIF's Direct plan.
   Runs the page's own computeReview on a fictional book with made-up vendor
   records, so the expectations do not move with the month's data.
     node tools/regression/CR-0016-sif-direct.js
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const rec = (m1, si, aum) => ({ type: 'sif', sheet: 'S', inception: '2026-06-08', aum, category: 'Equity Long-Short Fund', manager: '', amc: '', r: { '1D': null, '1W': null, '1M': m1, '3M': null, SI: si }, mcap: {} });
const SIF = { 'Alphazed Equity Long-Short Fund-Reg(G)': rec(1.5, 4, 100), 'Betaquil Hybrid Long-Short Fund-Reg(G)': rec(2.5, 5, 50) };
const DIR = { 'Alphazed Equity Long-Short Fund(G)-Direct Plan': rec(1.75, 4.6, 100) };
const hold = name => ({ client: 'Client One', name, product: 'SIF', asset: 'Equity', category: 'Long-Short Fund', amc: '', cmv: 100, cmvCr: 1, invCr: 1, inv: 100, distributor: '' });
const run = (over, names) => E.computeReview(names.map(hold), Object.assign({}, REF, { SIF_PERF: SIF, SIF_PERF_DIRECT: DIR }, over), { familyName: 'Test', asOnDate: '30 Nov 2026' }).performance;
const sif = list => list.find(b => /^SIF/.test(b.key));
const funds = b => b.rows.filter(r => r.type === 'fund');
const A = 'Alphazed Equity Long-Short Fund-Reg(G)', B = 'Betaquil Hybrid Long-Short Fund-Reg(G)';

const p = run({ DATA_DATES: Object.assign({}, REF.DATA_DATES, { sif: '30 Nov 2026', sifDirect: '29 Nov 2026' }) }, [A, B]);
ok(p.hasDirect === true, '1. a book of SIFs only offers the Direct view');
const reg = funds(sif(p.regularList)), dir = funds(sif(p.directList));
ok(reg.length === 2 && reg[0].r['1M'] === 1.5 && reg[1].r['1M'] === 2.5, '2. the Regular list keeps the Regular returns');
ok(dir[0].key === 'Alphazed Equity Long-Short Fund(G)-Direct Plan' && dir[0].r['1M'] === 1.75 && dir[0].r.SI === 4.6, '3. the Direct list gives the Direct plan\'s returns');
ok(dir[1].name === B && Object.keys(dir[1].r).length === 0 && dir[1].aum === null, '4. a SIF without a Direct plan in the data is an empty row, never its Regular returns');
ok(sif(p.regularList).key === 'SIF (as on 30 Nov 2026)' && sif(p.directList).key === 'SIF (as on 29 Nov 2026)', '5. each list carries its own file\'s date');
const none = run({ SIF_PERF_DIRECT: {} }, [A, B]);
ok(none.hasDirect === false && sif(none.directList) === sif(none.regularList), '6. without the block the Direct list is as before');
const noTwin = run({}, [B]);
ok(noTwin.hasDirect === false && sif(noTwin.directList) === sif(noTwin.regularList), '7. a book whose SIFs have no Direct plan in the data is as before');
ok(p.directAsOn === '29 Nov 2026', '8. a book of SIFs only: the view carries the Direct SIF file\'s date');
/* with a mutual fund's Direct plan in the book, a SIF without one is blank there too */
const mfk = 'Alphazed Large Cap Fund-Reg(G)', mfr = v => ({ type: 'equity', sheet: 'Large Cap Fund', inception: '2015-01-01', aum: 10, r: { '1Y': v }, mcap: {} });
const mix = E.computeReview([hold(B), Object.assign(hold('Alphazed Large Cap Fund'), { product: 'Mutual Funds', category: 'Large Cap Fund' })],
  Object.assign({}, REF, { SIF_PERF: SIF, SIF_PERF_DIRECT: DIR, MF_PERF: { [mfk]: mfr(5) }, MF_PERF_DIRECT: { 'Alphazed Large Cap Fund(G)-Direct Plan': mfr(6) } }), { familyName: 'Test', asOnDate: '30 Nov 2026' }).performance;
ok(mix.hasDirect === true && Object.keys(funds(sif(mix.directList))[0].r).length === 0 && funds(sif(mix.regularList))[0].r['1M'] === 2.5, '9. beside a mutual fund with a Direct plan, a SIF without one is blank in the Direct list');
/* the page's upload and reset handlers and its proposed-funds table have no engine entry: their lines are pinned */
const html = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'index.html'), 'utf8');
ok(html.split('activeRef.SIF_PERF=ps.SIF_PERF;\n            activeRef.SIF_PERF_DIRECT={};').length === 2, '10. an uploaded SIF Monitor clears the built-in Direct plans');
ok(html.split('activeRef.SIF_PERF_DIRECT=dc(REF.SIF_PERF_DIRECT||{});').length === 2, '11. resetting the upload brings them back');
ok(html.split("rec=(sdk!==hit.key && SIFD[sdk])||{};").length === 2, '12. the proposed-funds table takes the Direct record or none');
process.exit(fail ? 1 : 0);
