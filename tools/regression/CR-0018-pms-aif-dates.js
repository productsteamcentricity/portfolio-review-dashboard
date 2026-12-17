/* ============================================================================
   CR-0018: the PMS and AIF tables state their own dates, a row of another date
   or with a condition says so, and their benchmark rows are of their date.
   Runs the page's own computeReview on a fictional book with made-up records;
   the last checks read the page's own data.
     node tools/regression/CR-0018-pms-aif-dates.js
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const rec = (y1, more) => Object.assign({ aum: 10, category: '', inception: '', r: { '1Y': y1 }, mcap: {} }, more);
const PMS = { 'Alphazed Growth Approach': rec(5), 'Betaquil Value Approach': rec(6, { asOn: '31 Jul 2026' }), 'Gammavex Core Approach': rec(7, { asOn: '30 Nov 2026' }) };
const AIF = { 'Deltaphon Opportunities Fund': rec(8, { note: 'returns before fees' }), 'Epsilora Debt Fund': rec(9, { asOn: '31 Oct 2026', note: 'returns before fees' }) };
const BR = (v) => ({ bse500: { name: 'BSE 500', r: { '1Y': v } }, nifty500: { name: 'NIFTY 500 - TRI', r: { '1Y': v } } });
const hold = (name, product) => ({ client: 'Client One', name, product, asset: 'Equity', category: 'Equity ' + product, amc: '', cmv: 100, cmvCr: 1, invCr: 1, inv: 100, distributor: '' });
const book = Object.keys(PMS).map(n => hold(n, 'PMS')).concat(Object.keys(AIF).map(n => hold(n, 'AIF')));
const run = over => E.computeReview(JSON.parse(JSON.stringify(book)), Object.assign({}, REF, { PMS_PERF: PMS, AIF_PERF: AIF, BENCH_RET: BR(1), PA_BENCH: BR(2) }, over), { familyName: 'Test', asOnDate: '15 Dec 2026' }).performance.buckets;
const dd = o => ({ DATA_DATES: Object.assign({}, REF.DATA_DATES, { performance: '15 Dec 2026' }, o) });
const find = (bs, k) => bs.find(b => b.key.split(' ')[0] === k), names = b => b.rows.filter(r => r.type === 'fund').map(r => r.name), bench = b => b.rows.filter(r => r.type === 'bench').map(r => r.r['1Y']);

const a = run(dd({ pms: '30 Nov 2026', aif: '30 Nov 2026' }));
ok(find(a, 'PMS').key === 'PMS (as on 30 Nov 2026)' && find(a, 'AIF').key === 'AIF (as on 30 Nov 2026)', '1. each table carries its own date');
ok(names(find(a, 'PMS')).join('|') === 'Alphazed Growth Approach|Betaquil Value Approach (as on 31 Jul 2026)|Gammavex Core Approach', '2. only a row of another date states it');
ok(names(find(a, 'AIF')).join('|') === 'Deltaphon Opportunities Fund (returns before fees)|Epsilora Debt Fund (as on 31 Oct 2026; returns before fees)', '3. a condition on the figures is stated');
ok(bench(find(a, 'PMS')).every(v => v === 2) && bench(find(a, 'AIF')).every(v => v === 2) && bench(find(a, 'PMS')).length > 0, '4. the benchmark rows are of the tables\' date');
const b = run(dd({ pms: '', aif: '30 Nov 2026' }));
ok(find(b, 'PMS').key === 'PMS' && bench(find(b, 'PMS')).every(v => v === 1) && bench(find(b, 'AIF')).every(v => v === 2), '5. without the PMS date (an uploaded file) the PMS table is as before; the AIF table is untouched');
ok(E.resolveBench('Large Cap Fund', 'Equity MF', Object.assign({}, REF, dd({ pms: '30 Nov 2026' }))).r === (REF.BENCH_RET.nifty100 || {}).r, '6. a mutual fund\'s benchmark is the monitor\'s');
ok(E.perfNote('MF', { asOn: '31 Jul 2026', note: 'x' }, REF) === '' && E.perfNote('PMS', null, REF) === '', '7. no note on a mutual fund or an unmatched row');

/* the page's own data */
const day = /^\d{1,2} [A-Z][a-z]{2} 20\d\d$/, all = Object.entries(REF.PMS_PERF).concat(Object.entries(REF.AIF_PERF));
ok(all.every(([, v]) => v.asOn === undefined || day.test(v.asOn)), '8. every row date reads as a date');
ok(Object.entries(REF.AIF_PERF).every(([k, v]) => E.matchInstrument(k, '', Object.keys(REF.AIF_PERF), {}) === k) && Object.keys(REF.PMS_PERF).every(k => E.matchPMS(k, Object.keys(REF.PMS_PERF), {}) === k), '9. every PMS and AIF entry is found by its own name');
ok(E.matchInstrument('Motilal Oswal Founders Fund Series I', '', Object.keys(REF.AIF_PERF), {}) === 'Motilal Oswal Founders Fund Series I' && E.matchInstrument('Motilal Oswal Founders Fund Series VII', '', Object.keys(REF.AIF_PERF), {}) === 'Motilal Oswal Founders Fund Series VII', '10. two series of one fund are not confused');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'index.html'), 'utf8');
ok(html.split("activeRef.PMS_PERF=pp.PMS_PERF; activeRef.DATA_DATES.pms='';").length === 2 && html.split("activeRef.AIF_PERF=pp.AIF_PERF; activeRef.DATA_DATES.aif='';").length === 2, '11. an uploaded performance file clears the built-in date');
ok(html.split("activeRef.DATA_DATES.pms=(REF.DATA_DATES||{}).pms||''").length === 2, '12. resetting the upload brings it back');
process.exit(fail ? 1 : 0);
