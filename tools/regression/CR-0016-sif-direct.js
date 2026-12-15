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
/* the embedded data: every Regular scheme against its Direct plan, the pair by exact name */
const keys = Object.keys(REF.SIF_PERF), D = REF.SIF_PERF_DIRECT;
const twin = k => D[k.replace(/-Reg\(G\)$/, '(G)-Direct Plan')];
ok(keys.filter(k => !twin(k)).length === 0 && Object.keys(D).length === keys.length, '8. every embedded SIF (' + keys.length + ') has its Direct plan by exact name');
ok(keys.every(k => twin(k).inception === REF.SIF_PERF[k].inception), '9. the two plans of a SIF have the same inception date');
const low = keys.filter(k => ['1M', '3M', 'SI'].some(t => { const a = REF.SIF_PERF[k].r[t], b = twin(k).r[t]; return a != null && b != null && b < a; }));
ok(low.length === 0, '10. no Direct return is below its Regular return' + (low.length ? ': ' + low.join(' | ') : ''));
process.exit(fail ? 1 : 0);
