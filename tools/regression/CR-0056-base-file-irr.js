/* ============================================================================
   CR-0056 - with only the base file uploaded, every XIRR and BMXIRR it gives is
   shown, for every product, row by row where one holding's rows differ.

   Synthetic books in the exact form of the template the page offers (its 18
   columns, no folio column), written as .xlsx and read as the page's upload
   reads them. Known answers: the figures typed into the file.

     node tools/regression/CR-0056-base-file-irr.js [another copy of index.html]
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = process.argv[2];                       /* the old page, to see the faults: the test must fail on it */
const { XLSX, E, REF } = require('../engine-host.js').load(FILE);

let n = 0, fail = 0;
const ok = (c, m) => { n++; if (!c) fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' for ' + JSON.stringify(b)));

/* the template's header row, read from the page itself: its button writes it */
const HEADERS = (() => {
  const page = fs.readFileSync(FILE || path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const m = /var hdrs=(\['Client Name','Instrument Name'[^\]]*\]);/.exec(page);
  if (!m) throw new Error('the template\'s header row was not found in index.html');
  return m[1].slice(2, -2).split("','");
})();
eq([HEADERS.length, HEADERS.slice(-2), HEADERS.some(h => /folio/i.test(h))], [18, ['XIRR (%)', 'BMXIRR (%)'], false], 'the template: 18 columns, XIRR (%) and BMXIRR (%) last, no folio column');

const MFS = Object.keys(REF.MF_PERF).filter(k => REF.MF_PERF[k].type === 'equity' && !/index|etf|fof|fund of fund/i.test(k + REF.MF_PERF[k].sheet)).sort().slice(0, 6);
const first = b => Object.keys(REF[b]).sort()[0];
/* one row: client, name, product, market value (Cr), XIRR cell, BMXIRR cell */
const row = (c, name, product, cr, x, b, o) => { o = o || {}; return [c, name, o.date || '15-01-2023', 'Sample', 'Open Ended', o.cat || 'Flexi Cap Fund', o.asset || 'Equity', product, 'Centricity',
  1000, cr * 0.8e7, cr * 0.8, cr * 1e7, cr, cr * 0.2e7, cr * 0.2, x, b]; };
function read(rows, format, dates) {
  const ws = XLSX.utils.aoa_to_sheet([HEADERS].concat(rows));
  if (format) rows.forEach((r, i) => [16, 17].forEach(c => { const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c })]; if (cell && cell.t === 'n') cell.z = format; }));
  if (dates) rows.forEach((r, i) => { const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c: 2 })]; if (cell && cell.t === 'n') cell.z = 'dd-mmm-yyyy'; });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Base File');
  const back = XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellDates: true, cellNF: true });
  return E.parseBaseRows(E.baseAoa ? E.baseAoa(XLSX, back.Sheets['Base File']) : XLSX.utils.sheet_to_json(back.Sheets['Base File'], { header: 1, raw: true }));
}
const review = (rows, irr) => E.computeReview(rows, irr ? Object.assign({}, REF, { IRR: irr }) : REF, { familyName: 'Synthetic', asOnDate: '30 Nov 2026' });
const r2 = v => v == null ? null : Math.round(v * 100) / 100;
const items = m => [].concat(...m.clients.map(c => c.rows.filter(r => r.level === 'item').map(r => [c.name, r.label, r2(r.cmv), r2(r.xirr), r2(r.bmxirr)])));
const sheet = (m, name) => XLSX.utils.sheet_to_json(E.buildXLSX(m, XLSX).Sheets[name], { header: 1, raw: true });
const MF = 'Mutual Funds';

/* 1. every product class: N of N */
{
  const rows = [row('A', MFS[0], MF, 8, 12.5, 11), row('A', first('PMS_PERF'), 'PMS', 7, -3.2, 11), row('A', first('AIF_PERF'), 'AIF', 6, 0, 11), row('A', first('SIF_PERF'), 'SIF', 5, 8, 9),
    row('A', 'Synthetic Bond 9% 2030', 'Bonds', 4, 9, 7, { asset: 'Debt', cat: 'Corporate Bond' }), row('A', 'Synthetic Works Ltd', 'Direct Equity', 3, 15, 12),
    row('A', 'Synthetic Deposit', 'Fixed Deposit', 2, 7, null, { asset: 'Debt', cat: 'Deposit' }), row('A', MFS[1], MF, 1, null, null)];
  const got = items(review(read(rows)));
  const want = rows.filter(r => r[16] != null).length, shown = got.filter(g => g[3] != null).length;
  ok(shown === want, 'every product: IRR shown for ' + shown + ' of ' + want + ' holdings that have one in the file');
  rows.forEach(r => eq(got.filter(g => g[1] === r[1]).map(g => g.slice(3)), [[r[16], r[17]]], r[7] + ' ' + r[1].slice(0, 30) + ': XIRR and BMXIRR as in the file' + (r[16] == null ? ' (blank stays blank)' : '')));
}

/* 2. how the figure is written */
{
  const got = items(review(read([row('A', MFS[0], MF, 6, '12.5%', '11%'), row('A', MFS[1], MF, 5, '-3.2', '11'), row('A', MFS[2], MF, 4, '0', '0%'), row('A', MFS[3], MF, 3, 'NA', '-'), row('A', MFS[4], MF, 2, 1.25, 0.5)])));
  eq(got.map(g => g.slice(3)), [[12.5, 11], [-3.2, 11], [0, 0], [null, null], [1.25, 0.5]], 'text, a percent sign, negative, zero, "NA", and small plain numbers');
  const pct = items(review(read([row('A', MFS[0], MF, 6, 0.125, 0.11), row('A', MFS[1], MF, 5, -0.032, 0.11), row('A', MFS[2], MF, 4, 0, 0.07)], '0.00%')));
  eq(pct.map(g => g.slice(3)), [[12.5, 11], [-3.2, 11], [0, 7]], '12.5% typed into Excel (0.125 with a percent format) is 12.5%');
  const sign = items(review(read([row('A', MFS[0], MF, 6, 12.5, 11)], '0.00"%"')));
  eq(sign.map(g => g.slice(3)), [[12.5, 11]], 'a format that only prints the sign leaves the number alone');
}

/* 3. one scheme on several rows of one client (the template has a row per purchase) */
{
  const rows = [row('A', MFS[0], MF, 1, 12.5, 11), row('A', MFS[1], MF, 4, 9, 10), row('A', MFS[0], MF, 2, 18, 14, { date: '10-03-2025' }), row('A', MFS[2], MF, 2.5, 5, 10), row('A', MFS[2], MF, 0.5, null, null),
    row('A', MFS[3], MF, 1, 6, 7), row('A', MFS[3], MF, 1, 6, 7)];
  const parsed = read(rows), m = review(parsed), got = items(m);
  const want = 6, shown = got.filter(g => g[3] != null).length;
  eq(got.map(g => g.slice(1)), [[MFS[1], 4, 9, 10], [MFS[0], 1, 12.5, 11], [MFS[0], 2, 18, 14], [MFS[2], 2.5, 5, 10], [MFS[2], 0.5, null, null], [MFS[3], 2, 6, 7]], 'each row with its own figures; rows that agree stay one line');
  ok(shown === want - 1, 'IRR shown on ' + shown + ' lines, for all ' + want + ' rows of the file that have one (two agree and are one line)');
  eq(got.map(g => g[2]).reduce((a, b) => a + b, 0), 12, 'the lines add up to the client\'s market value');
  eq([parsed.length, m.holdings.length], [4, 4], 'still one holding each in every count');
  const cl = m.clients[0];
  ok(/2 holdings are listed row by row as in the base file/.test(cl.covNote || ''), 'the note says so');
  eq(cl.rows.filter(r => r.level !== 'item').map(r => [Math.round(r.xirr * 1e6) / 1e6, r.xavg]), [1, 2, 3].map(() => [9.478261, true]), 'a row of several holdings: (4x9 + 1x12.5 + 2x18 + 2.5x5 + 2x6) / 11.5 = 109 / 11.5, over the lines with an XIRR (CR-0085); no holding has an average');
  const cs = sheet(m, 'A').filter(r => String(r[0]).trim() === MFS[0]).map(r => [r[2], r2(r[7]), r2(r[8])]);
  eq(cs, [['15 Jan 2023', 12.5, 11], ['10 Mar 2025', 18, 14]], 'workbook, the client\'s sheet: the same rows');
  const bf = sheet(m, 'Base File'), h = bf[0], at = k => h.indexOf(k);
  eq(bf.filter(r => r[at('Instrument Name')] === MFS[0]).map(r => [r2(r[at('XIRR (%)')]), r2(r[at('BMXIRR (%)')]), r[at('Market Value (₹)')]]), [[12.5, 11, 1e7], [18, 14, 2e7]], 'workbook, the Base File sheet: the same rows');
  const c = m.contribLag.contributors.filter(x => x.name === MFS[0])[0];
  eq([c.fund, c.fundText, r2(c.contrib)], [null, '12.50% / 18.00%', r2((1 * 12.5 + 2 * 18) / 12)], 'Fund IRR: both figures, the contribution summed row by row');
  eq(m.contribLag.contributors.filter(x => x.name === MFS[2])[0].fundText, '5.00% (1 of 2 rows)', 'Fund IRR: a row without a figure is counted, not filled');
  /* behind the benchmark: MFS[1] (9 against 10) and MFS[3] (6 against 7); MFS[0] is ahead on both rows; MFS[2] has a row without figures */
  ok(m.observations.swot.weaknesses.some(t => /^2 of 4 holdings are trailing their benchmark XIRR/.test(t)), 'SWOT: 2 of 4 holdings trail');
  const s = review(read([row('A', MFS[0], MF, 3, 12.5, 11), row('A', MFS[0], MF, 3, 9, 14), row('A', MFS[1], MF, 4, 9, 8), row('A', MFS[2], MF, 2, 5, 6), row('A', MFS[2], MF, 1, 4, 9)])).observations.swot;
  ok(s.weaknesses.some(t => /^1 of 3 holdings are trailing/.test(t)), 'SWOT: only the holding whose every row trails is counted, not the mixed one');
  const s2 = review(read([row('A', MFS[0], MF, 3, 12.5, 11), row('A', MFS[0], MF, 3, 9, 14), row('A', MFS[1], MF, 4, 9, 8)])).observations.swot;
  ok(s2.strengths.some(t => /^70\.00% of CMV \(across 2 holdings with return data\)/.test(t)), 'SWOT: value ahead of the benchmark, row by row: (3 + 4) of 10');
}

/* 4. a family file: one scheme with two clients, a total row */
{
  const rows = [row('A', MFS[0], MF, 1, 12.5, 11), row('B', MFS[0], MF, 2, 18, 14), row('B', MFS[1], MF, 1, 9, 11), row('', 'Grand Total', '', 4, 14, 12)];
  const m = review(read(rows)), got = items(m);
  eq(got, [['B', MFS[0], 2, 18, 14], ['B', MFS[1], 1, 9, 11], ['A', MFS[0], 1, 12.5, 11]], 'each client\'s holding has its own figure; the total row is no holding');
  eq(m.contribLag.contributors.filter(x => x.name === MFS[0])[0].fundText, '12.50% / 18.00%', 'Fund IRR: the family\'s line shows both clients\' figures');
  const five = [1, 2, 3, 4, 5].map(i => row('C' + i, MFS[0], MF, 1, i * 2, 1));
  eq(review(read(five)).contribLag.contributors[0].fundText, '2.00% to 10.00%', 'Fund IRR: more than three figures print as the lowest and the highest');
}

/* 5. precedence: an IRR file's transactions give a holding its XIRR; the base file's stays for a holding they do not hold */
{
  const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  const F = (d, a, t) => ({ client: 'A', instrument: MFS[0], asset: 'Equity', product: MF, account: '', folio: '', index: 'Nifty 500 TRI', price: null, category: '', d, a, ttype: t || '', rtype: t === '' ? 'Closing' : 'Transaction' });
  const irr = { date: D(2026, 1, 1), fund: [F(D(2025, 1, 1), -100, 'Purchase'), F(D(2026, 1, 1), 120, '')], bench: [F(D(2025, 1, 1), -100), F(D(2026, 1, 1), 110)] };
  const got = items(review(read([row('A', MFS[0], MF, 1, 12.5, 11), row('A', MFS[0], MF, 2, 18, 14), row('A', MFS[1], MF, 1, 9, 11)]), irr));
  eq(got, [['A', MFS[0], 3, 20, 10], ['A', MFS[1], 1, 9, 11]], 'with an IRR file: its 20% and 10% for the scheme, one line; the base file\'s for the other');
}

/* 6. one XIRR per holding, computed from its own rows (D384) */
{
  const B = require('../../tests/fixtures/rows-xirr-book.cjs');
  eq(B.HEADERS.map(h => h.trim()), HEADERS.map(h => h.trim()), 'the fixture has the template\'s columns');
  const irrOf = (a, o) => o && o.irr ? Object.assign({}, REF, { IRR: o.irr }) : REF;
  const see = (rows, o) => E.computeReview(read(rows.map(r => B.sheetRow(r, o && o.crore)), null, o && o.dates), irrOf(0, o), { familyName: 'Synthetic', asOnDate: (o && o.on) || B.AS_ON });
  const own = m => items(m).map(g => g.slice(3));
  const of = (m, name) => items(m).filter(g => g[1] === name).map(g => g.slice(3));
  const marks = m => m.clients[0].rows.filter(r => r.level === 'item').map(r => r.mark || '');
  const ON = Date.UTC(2026, 10, 30) / 864e5;
  const line = r => ({ xirrFrac: r.x == null ? null : r.x / 100, bmxirrFrac: r.b == null ? null : r.b / 100, invR: r.inv, mvR: r.mv, pd: ON - r.days });
  /* the rule itself, at a fixed date: percent figures and the kind */
  const rule = (rows, file, short) => { const f = E.rowsXirr && E.rowsXirr(rows.map(line), new Date(ON * 864e5), file, short); return f ? [r2(f.f * 100), f.b == null ? null : r2(f.b * 100), f.kind] : null; };
  const three = B.scheme('A', MFS[0], B.LOTS.three), sip = B.scheme('A', MFS[1], B.LOTS.sip);
  const but = (i, o) => three.map((r, k) => k === i ? Object.assign({}, r, o) : r);
  const refused = (rs, what, o) => eq(own(see(rs, o)), rs.map(r => [r.x, r.b]), what + ': no figure is computed, the rows are listed');

  /* the first worked example */
  eq(three.map(r => [r.x, r.b, Math.round(r.mv)]), [[10, 8, 1464100], [15, 11, 1520875], [11.71, 13, 1247872]], 'the worked example\'s three rows');
  const m3 = see(three), avg = three.reduce((s, r) => s + r.mv * r.x, 0) / three.reduce((s, r) => s + r.mv, 0);
  eq(own(m3), [[12, 10]], 'three rows: one line, 12.00% against 10.00% (their average would say ' + avg.toFixed(2) + '%)');
  ok(/\* XIRR \(annualised\) computed from the base file's purchase rows, to 30 Nov 2026: .*; the total rows Equity, Equity \/ Mutual Funds, Grand Total\./.test(m3.clients[0].covNote || ''), 'the note says what the mark means');
  eq(m3.clients[0].rows.map(r => r.mark || ''), ['c', 'c', 'c', 'c'], 'the mark stands at the figure, on the rows of that one holding too');
  const c3 = m3.contribLag.contributors[0];
  eq([r2(c3.fund), c3.fundText, c3.mark, r2(c3.contrib)], [12, null, 'c', 12], 'Fund IRR: the same one figure and mark, and a contribution of 100% x 12%');
  eq(sheet(m3, 'A').filter(r => String(r[0]).trim().indexOf(MFS[0]) === 0).map(r => [r[0].trim(), r2(r[7]), r2(r[8])]), [[MFS[0] + '*', 12, 10]], 'workbook: one line with its mark');
  eq(own(see(B.scheme('A', MFS[1], B.LOTS.two))), [[12, 10]], 'two rows');
  eq(own(see(sip)), [[12, 10]], '24 monthly purchases');
  eq(own(see(three, { crore: x => Math.round(x * 100) / 100 })), [[12, 10]], 'Crore columns rounded to two decimals: the rupee columns decide');
  /* the financial reviewer's three rows of 1 lakh; the answer by bisection of 1.1^3 + 1.2 + 0.95^0.2 = q^3 + q + q^0.2 */
  const v251 = [[1095, 10], [365, 20], [73, -5]].map(([days, x]) => ({ client: 'A', name: MFS[0], days, inv: 1e5, mv: B.grow(1e5, x, days), x, b: null }));
  let lo = 1, hi = 2; for (let k = 0; k < 100; k++) { const q = (lo + hi) / 2; if (q ** 3 + q + q ** 0.2 < 1.1 ** 3 + 1.2 + 0.95 ** 0.2) lo = q; else hi = q; }
  eq(own(see(v251)), [[r2((lo - 1) * 100), null]], 'rows of 3 years, 1 year and 73 days: ' + ((lo - 1) * 100).toFixed(2) + '%, not their average');

  /* purchase dates as text and as Excel dates */
  Object.keys(B.DATE_FORMS).forEach(f => eq(own(see(three.map(r => Object.assign({}, r, { date: B.DATE_FORMS[f](r.days) })), { dates: f === 'Excel date' })), [[12, 10]], 'purchase dates written as ' + f + ' (' + B.DATE_FORMS[f](730) + ')'));

  /* what the guard refuses: the rows, with the file's own figures */
  refused(but(1, { x: null }), 'a row without an XIRR');
  refused(but(1, { date: '' }), 'a row without a purchase date');
  refused(but(1, { x: 15.2 }), 'a row whose XIRR is 0.20 points off');
  refused(but(2, { x: 12.4 }), 'a row with a payout the market value does not hold');
  eq([15.04, 15.06].map(x => rule(but(1, { x }), true, null)), [[12, 10, 'annual'], null], 'the tolerance: 0.04 points off passes, 0.06 does not');
  eq(own(see(but(1, { b: null }))), [[12, null]], 'a blank BMXIRR on one row: the fund keeps its XIRR, the benchmark is not available');
  eq(own(see(three.map(r => Object.assign({}, r, { b: null })))), [[12, null]], 'no benchmark anywhere in the file: the same');

  /* the date: the file has no valuation date, its rows imply it (the date typed on the page is days off) */
  for (const d of ['3 Dec 2026', '10 Dec 2026', '15 Nov 2026']) eq(own(see(sip, { on: d })), [[12, 10]], 'valued to 30 Nov 2026, the page says ' + d + ': still one figure');
  ok(/to 30 Nov 2026, the valuation date implied by the base file: ./.test(see(sip, { on: '3 Dec 2026' }).clients[0].covNote || ''), 'the note says which date, and that the file implies it');
  eq(see(sip, { on: '3 Dec 2026' }).meta.asOnDate, '3 Dec 2026', 'the page\'s own date stays as set');
  const day = rs => E.rowsImpliedDay && E.rowsImpliedDay(rs.map(r => ({ pd: ON - r.days, invR: r.inv, mvR: r.mv, x: r.x / 100 })));
  const off = (rs, n, d) => rs.map((r, i) => i < n ? Object.assign({}, r, { x: B.rateOf(r.inv, r.mv, r.days + d) }) : r);
  const five = sip.slice(0, 5), ten = sip.slice(0, 10);
  eq([day(three), day(three.slice(0, 2)), day(off(three, 1, 28))], [ON, null, 'several'], 'three or four rows: all must agree; two are too few');
  eq([day(five), day(off(five, 1, 28)), day(off(five, 2, 28))], [ON, ON, 'several'], 'five rows: four of them (80%) are enough, three are not');
  eq([day(off(ten, 2, 28)), day(off(ten, 4, 28))], [ON, 'several'], 'two valuation dates in one file, 60 to 40: neither is used');
  eq(day(B.absolute(sip.slice(-8))), null, 'absolute returns are not asked: each would give 365 days');
  eq(day(B.absolute(sip)), ON, 'nor do they stand in the way of the rows that are');
  eq(day(sip.map(r => Object.assign({}, r, { x: 0.3, mv: B.grow(r.inv, 0.3, r.days) }))), null, 'tiny returns are not asked');
  const two2 = see(off(sip, 10, 28), { on: B.AS_ON });
  ok(/\(the base file's rows imply more than one valuation date\)/.test(two2.clients[0].covNote || ''), 'the note says when the rows imply more than one date');
  /* the date is fixed before the guard: it never moves to let a row through */
  eq(E.rowsImpliedDay && E.rowsImpliedDay([15.06, 15.04, 15].map((x, k) => but(1, { x })).map(rs => rs.map(r => ({ pd: ON - r.days, invR: r.inv, mvR: r.mv, x: r.x / 100 })))[2]), ON, 'the median of the rows\' own dates');

  /* rows under a year: an absolute return passes, only at the file's own date */
  const plan = B.absolute(sip);
  eq([see(plan), see(plan, { on: '3 Dec 2026' })].map(m => own(m)), [[[12, 10]], [[12, 10]]], 'a monthly plan whose rows under a year state absolute returns: one figure, 12.00% against 10.00%');
  eq([rule(plan, true, 'absolute'), rule(plan, false, null)], [[12, 10, 'annual'], null], 'the same rows with only the page\'s date: refused, the absolute return says nothing about a date');
  /* one lakh, 73 days, benchmark 6% absolute: 1,06,000 at the end, never 1,01,172 */
  const mix = [{ days: 1095, inv: 1e5, mv: B.grow(1e5, 12, 1095), x: 12, b: 10 }, { days: 73, inv: 1e5, mv: 1.05e5, x: 5, b: 6 }];
  lo = 1; hi = 2; for (let k = 0; k < 100; k++) { const q = (lo + hi) / 2; if (q ** 3 + q ** 0.2 < 1.1 ** 3 + 1.06) lo = q; else hi = q; }
  eq((rule(mix, true, 'absolute') || [])[1], r2((lo - 1) * 100), 'a benchmark beside an absolute return is absolute too: ' + ((lo - 1) * 100).toFixed(2) + '%');
  /* the second worked example: three instalments of one lakh, the two under a year stated as absolute returns */
  const inst = [[730, 125440, 12, 10], [200, 106000, 6, 7], [90, 102000, 2, 1]].map(([days, mv, x, b]) => ({ days, inv: 1e5, mv, x, b }));
  eq(rule(inst, true, 'absolute'), [11.58, 10.09, 'annual'], 'instalments: 11.58% against 10.09%');
  /* the third: the same money, annualised in the file */
  const an = [[200, 1e5, 106000, 11.22, 13.14], [90, 3e5, 306000, 8.36, 4.12]].map(([days, inv, mv, x, b]) => ({ days, inv, mv, x, b }));
  eq(rule(an, true, 'annual'), [9.59, 7.96, 'annual'], 'wholly under a year, annualised in the file: 9.59% against 7.96%');
  /* a tiny return fits both: what the file's other short rows state decides, else no benchmark */
  const tiny = [mix[0], { days: 73, inv: 1e5, mv: 1e5 * 1.0001, x: 0.01, b: 6 }];
  eq([(rule(tiny, true, null) || [])[1], (rule(tiny, true, 'absolute') || [])[1] === (rule(tiny, true, 'annual') || [])[1]], [null, false], 'a tiny return fits both: the file\'s other rows decide, else the benchmark is not available');

  /* a holding wholly under a year follows the file's own rows of that age */
  const kids = B.young('A', MFS[2], [[200, 1e5, 6, 7], [90, 3e5, 2, 1]]), dated = plan.concat(kids);
  const mk = see(dated);
  eq(of(mk, MFS[2]), [[3, 2.5]], 'wholly under a year, absolute in the file: 4,12,000 / 4,00,000 - 1 = 3.00% (an average says 4.00%), benchmark 4,10,000 / 4,00,000 - 1 = 2.50%');
  eq(mk.clients[0].rows.filter(r => r.label === MFS[2]).map(r => r.mark), ['a'], 'its mark');
  ok(/\* Absolute return \(held under one year\), and its benchmark the same way/.test(mk.clients[0].covNote || ''), 'and what the mark means');
  const yearly = B.scheme('A', MFS[2], B.LOTS.short);
  eq(of(see(sip.concat(yearly)), MFS[2]), [[12, 10]], 'wholly under a year, annualised in the file: the annualised figure');
  eq([rule(kids, true, null), rule(yearly, true, null)], [null, null], 'the file\'s short rows settle nothing (none, or mixed): the rows are listed');
  eq(of(see(sip.concat(kids, yearly.map(r => Object.assign({}, r, { name: MFS[3] })))), MFS[2]), [[6, 7], [2, 1]], 'a file that mixes the two: listed');
  eq([rule([kids[0], Object.assign({}, kids[1], { days: 364 })], true, 'absolute'), rule([kids[0], Object.assign({}, kids[1], { days: 365, x: 2 })], true, 'absolute')].map(x => x && x[2]), ['absolute', 'annual'], 'under a year is the oldest purchase: 364 days is, 365 is not');

  /* a family: the scheme with two clients */
  const fam = see(B.scheme(['A', 'A', 'B'], MFS[0], B.LOTS.three)), f = fam.contribLag.contributors.filter(x => x.name === MFS[0])[0];
  eq([r2(f.fund), f.fundText, f.mark], [12, null, 'c'], 'two clients: the family\'s line is the XIRR of all three rows');
  ok(/\* XIRR \(annualised\) computed from the base file's purchase rows, to 30 Nov 2026: ./.test(fam.contribLag.lagNote || ''), 'and its note says so');
  eq(items(fam).filter(g => g[0] === 'B').map(g => g.slice(3)), [[11.71, 13]], 'the client with one row keeps the file\'s figure');
  const old = B.scheme('B', MFS[2], [[800, 1e5, 9, 8]], 9, 8), both = see(dated.concat(old)), lineOf = both.contribLag.contributors.concat(both.contribLag.laggards).filter(x => x.name === MFS[2])[0];
  eq([both.clients.map(c => c.rows.filter(r => r.level === 'item' && r.label === MFS[2]).map(r => r.mark || '')).reduce((a, b) => a.concat(b), []).sort(), lineOf && lineOf.mark], [['', 'a'], 'c'], 'client A reads absolute; the family\'s line, with an older purchase, is annualised');

  /* the same rows seen again: another date and back, an IRR file and back */
  const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  const F = (d, a, t) => ({ client: 'A', instrument: MFS[0], asset: 'Equity', product: MF, account: '', folio: '', index: 'Nifty 500 TRI', price: null, category: '', d, a, ttype: t || '', rtype: t === '' ? 'Closing' : 'Transaction' });
  const irr = { date: D(2026, 1, 1), fund: [F(D(2025, 1, 1), -100, 'Purchase'), F(D(2026, 1, 1), 120, '')], bench: [F(D(2025, 1, 1), -100), F(D(2026, 1, 1), 110)] };
  const parsed = read(but(1, { x: 15.2 }).slice(0, 2).map(r => B.sheetRow(r))), at = (d, i) => own(E.computeReview(parsed, i ? Object.assign({}, REF, { IRR: i }) : REF, { familyName: 'Synthetic', asOnDate: d })).length;
  const p2 = read(three.slice(0, 2).map(r => B.sheetRow(r))), a2 = (d, i) => own(E.computeReview(p2, i ? Object.assign({}, REF, { IRR: i }) : REF, { familyName: 'Synthetic', asOnDate: d }));
  eq([a2(B.AS_ON).length, a2('10 Jan 2027').length, a2(B.AS_ON).length, a2(B.AS_ON, irr), a2(B.AS_ON).length, at(B.AS_ON)], [1, 2, 1, [[20, 10]], 1, 2], 'date changed and back, IRR file (it wins: 20%) and back');
}

console.log(fail ? '\n' + fail + ' of ' + n + ' FAILED' : '\nall ' + n + ' passed');
process.exit(fail ? 1 : 0);
