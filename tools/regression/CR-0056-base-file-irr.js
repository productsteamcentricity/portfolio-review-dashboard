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
function read(rows, format) {
  const ws = XLSX.utils.aoa_to_sheet([HEADERS].concat(rows));
  if (format) rows.forEach((r, i) => [16, 17].forEach(c => { const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c })]; if (cell && cell.t === 'n') cell.z = format; }));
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
  eq(cl.rows.filter(r => r.level !== 'item').map(r => r.xirr), [null, null, null], 'no average anywhere: a row of several holdings stays NA without an IRR file');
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
  const see = (rows, o) => { o = o || {}; const parsed = read(rows.map(r => B.sheetRow(r, o.crore))); return E.computeReview(parsed, o.irr ? Object.assign({}, REF, { IRR: o.irr }) : REF, { familyName: 'Synthetic', asOnDate: o.on || B.AS_ON }); };
  const own = m => items(m).map(g => g.slice(3));
  const three = B.scheme('A', MFS[0], B.LOTS.three);
  eq(three.map(r => [r.x, r.b, Math.round(r.mv)]), [[10, 8, 1331000], [15, 11, 1322500], [12.58, 14.92, 1125828]], 'the worked example\'s three rows');
  const m3 = see(three), avg = three.reduce((s, r) => s + r.mv * r.x, 0) / three.reduce((s, r) => s + r.mv, 0);
  eq(own(m3), [[12, 10]], 'three rows: one line, 12.00% against 10.00% (their average would say ' + avg.toFixed(2) + '%)');
  ok(/XIRR computed from the base file's purchase rows for 1 holding of several rows, to 30 Nov 2026\./.test(m3.clients[0].covNote || ''), 'the table says where the figure comes from');
  const c3 = m3.contribLag.contributors[0];
  eq([r2(c3.fund), c3.fundText, r2(c3.contrib)], [12, null, 12], 'Fund IRR: the same one figure, and a contribution of 100% x 12%');
  ok(m3.clients[0].rows.filter(r => r.level !== 'item').length === 3, 'the asset, product and total rows are there');
  eq(own(see(B.scheme('A', MFS[1], B.LOTS.two))), [[12, 10]], 'two rows');
  eq(own(see(B.scheme('A', MFS[1], B.LOTS.sip))), [[12, 10]], '24 monthly purchases');
  eq(own(see(B.scheme('A', MFS[1], B.LOTS.short))), [[12, 10]], 'under one year: annualised as the page\'s XIRR is');
  eq(own(see(three, { crore: x => Math.round(x * 100) / 100 })), [[12, 10]], 'Crore columns rounded to two decimals: the rupee columns decide');
  /* what the guard refuses: the rows, with the file's own figures */
  const rowsOf = rs => rs.slice().map(r => [r.x, r.b]);
  const refused = (rs, what, o) => eq(own(see(rs, o)), rowsOf(rs), what + ': no figure is computed, the rows are listed');
  const but = (i, o) => three.map((r, k) => k === i ? Object.assign({}, r, o) : r);
  refused(but(1, { x: null }), 'a row without an XIRR');
  refused(but(1, { b: null }), 'a row without a benchmark XIRR');
  refused(but(1, { date: '' }), 'a row without a purchase date');
  refused(but(1, { x: 15.2 }), 'a row whose XIRR is 0.20 points off');
  /* the tolerance itself, at a fixed date */
  const at = x => { const f = E.rowsXirr && E.rowsXirr(but(1, { x }).map(r => ({ xirrFrac: r.x / 100, bmxirrFrac: r.b / 100, invR: r.inv, mvR: r.mv, purchaseDate: new Date(Date.UTC(2026, 10, 30) - r.days * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('Sept', 'Sep') })), new Date(Date.UTC(2026, 10, 30))); return f && r2(f.f * 100); };
  eq([at(15.04), at(15.06)], [12, null], 'to 30 Nov 2026: 0.04 points off is within the tolerance, 0.06 is not');
  refused(but(2, { x: 11.9 }), 'a row with a payout the market value does not hold');
  refused(B.scheme('A', MFS[1], B.LOTS.short).map(r => Object.assign({}, r, { x: B.two((r.mv / r.inv - 1) * 100) })), 'absolute returns under one year');
  /* the file has no valuation date; its rows give it (the owner's real files: the date typed on the page is days off) */
  for (const d of ['3 Dec 2026', '10 Dec 2026', '15 Nov 2026']) eq(own(see(three, { on: d })), [[12, 10]], 'valued to 30 Nov 2026, the page says ' + d + ': still one figure');
  ok(/for 1 holding of several rows, to 30 Nov 2026, the valuation date implied by the base file\./.test(see(three, { on: '3 Dec 2026' }).clients[0].covNote || ''), 'the table says which date, and that the file implies it');
  ok(see(three, { on: '3 Dec 2026' }).meta.asOnDate === '3 Dec 2026', 'the page\'s own date stays as set');
  const day = rs => E.rowsImpliedDay(rs.map(r => ({ pd: Date.UTC(2026, 10, 30) / 864e5 - r.days, invR: r.inv, mvR: r.mv, x: r.x / 100 })));
  const on30 = Date.UTC(2026, 10, 30) / 864e5;
  const sip = B.scheme('A', MFS[1], B.LOTS.sip), late = sip.map((r, i) => Object.assign({}, r, { x: B.rateOf(r.inv, r.mv, r.days + 15 * (i % 7)) }));
  eq([day(three), day(sip), day(late), day(three.slice(0, 1))], [on30, on30, null, null], 'implied date: 3 rows, 24 rows, rows that imply different dates, one row alone');
  eq(own(see(late, { on: '3 Dec 2026' })).length, 24, 'rows that imply different dates: the page\'s date, and the guard refuses');
  eq(day(three.concat([Object.assign({}, three[0], { x: 7 })])), on30, 'one row with a payout does not hide the date of the other three');
  eq(day([200, 200, 200].map((n, i) => ({ days: n, inv: 1e6, mv: 1e6 * (1.05 + i / 100), x: 5 + i }))), null, 'absolute returns of one purchase date prove no date');
  eq(day([[3650, 1e6, 0.5], [3600, 1e6, 0.4]].map(([n, inv, x]) => ({ days: n, inv, mv: B.grow(inv, x, n), x: B.two(x) }))), null, 'tiny returns are not asked');
  eq(own(see(three.map(r => Object.assign({}, r, { b: null })))), [[12, null]], 'no benchmark anywhere in the file: the XIRR stands, the benchmark stays blank');
  /* a family: the scheme with two clients */
  const fam = see(B.scheme(['A', 'A', 'B'], MFS[0], B.LOTS.three)), f = fam.contribLag.contributors.filter(x => x.name === MFS[0])[0];
  eq([r2(f.fund), f.fundText], [12, null], 'two clients: the family\'s line is the XIRR of all three rows');
  ok(/XIRR computed from the base file's purchase rows for 1 line of several rows, to 30 Nov 2026\./.test(fam.contribLag.lagNote || ''), 'and its note says so');
  eq(items(fam).filter(g => g[0] === 'B').map(g => g.slice(3)), [[12.58, 14.92]], 'the client with one row keeps the file\'s figure');
  /* the same rows seen again: another date and back, an IRR file and back */
  const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  const F = (d, a, t) => ({ client: 'A', instrument: MFS[0], asset: 'Equity', product: MF, account: '', folio: '', index: 'Nifty 500 TRI', price: null, category: '', d, a, ttype: t || '', rtype: t === '' ? 'Closing' : 'Transaction' });
  const irr = { date: D(2026, 1, 1), fund: [F(D(2025, 1, 1), -100, 'Purchase'), F(D(2026, 1, 1), 120, '')], bench: [F(D(2025, 1, 1), -100), F(D(2026, 1, 1), 110)] };
  const parsed = read(three.map(r => B.sheetRow(r))), on = (d, i) => own(E.computeReview(parsed, i ? Object.assign({}, REF, { IRR: i }) : REF, { familyName: 'Synthetic', asOnDate: d }));
  eq([on(B.AS_ON), on('10 Dec 2026').length, on(B.AS_ON), on(B.AS_ON, irr), on(B.AS_ON)], [[[12, 10]], 1, [[12, 10]], [[20, 10]], [[12, 10]]], 'date changed and back, IRR file (it wins: 20%) and back');
}

console.log(fail ? '\n' + fail + ' of ' + n + ' FAILED' : '\nall ' + n + ' passed');
process.exit(fail ? 1 : 0);
