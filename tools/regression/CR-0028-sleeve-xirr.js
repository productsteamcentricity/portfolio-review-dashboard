/* ============================================================================
   CR-0028 (W-246; the owner's rulings of 22 Dec 2026, "Compute a true XIRR"
   and "Covered part above 90%", and of 23 Dec 2026, "Keep the Grand Total as
   it is today"; KI-535): the XIRR of an asset or product row of several
   holdings is the XIRR of the pooled transactions of its holdings that have
   them, shown when they hold at least 90% of its value.

     node tools/regression/CR-0028-sleeve-xirr.js

   Before: a client sheet's asset, product and Grand Total rows showed the
   holdings' XIRRs averaged by market value when there was no IRR file (or the
   client had no transactions), and with one the XIRR of the IRR instruments of
   the bucket, those of no holding placed by the file's labels included; the
   SWOT's sleeve sentences averaged the holdings' XIRRs.
   After: tools/patches/2026-12-22-cr0028-sleeve-xirr.js. The Grand Total
   (tools/patches/2026-12-24-cr0028-sleeve-xirr-round3.js) is the client's
   figure over all its transactions, or without a file the holdings' figures
   averaged by market value.

   Known answers (tools/sleeve-xirr-book.js, synthetic): two holdings pooled,
   -1 Cr at year 0 and -1 Cr at year 1 against 2.41 Cr at year 2, solve
   x^2 + x = 2.41: x = (-1 + sqrt(10.64)) / 2, 13.0951%; at 93% coverage the
   same figure with the share; at 85% none; one holding its own 10.0000%;
   under a year annualised (independent bisection); a switch inside the
   sleeve cancels (sqrt(1.26) - 1 = 12.2497%); flows of one sign give none.
   Round 2 (review V-217; tools/patches/2026-12-23-cr0028-sleeve-xirr-round2.js):
   exactly 90.00% (0.01 and 0.26 Cr with transactions, 0.03 Cr without) is
   shown, 26.9428%, and 89.9996% is not, its note saying 89%; a holding whose
   own flows give no rate (a purchase with no Closing row) is not covered, so
   the row falls to 50%, blank with the reason; a benchmark series with no rate
   leaves the pooled benchmark, the BMXIRR 10% on 92% of the value beside the
   XIRR at 100%.
   Synthetic data only. Exit code 1 on any failure.
   ========================================================================== */
'use strict';
const { load } = require('../engine-host.js');
const SB = require('../sleeve-xirr-book.js');

const H = load(process.env.CR0028_PAGE || undefined);   /* CR0028_PAGE: another copy of the page (the before run) */
const { XLSX, E } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 5e-5;
const f4 = (v) => (v == null ? 'blank' : v.toFixed(4) + '%');
const META = { familyName: 'Sample Family', asOnDate: '30 Sep 2026' };
const aoa = (wb, n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
const book = SB.build(XLSX);
const wbB = XLSX.read(book.baseBuf, { type: 'buffer', cellDates: true });
const wbI = XLSX.read(book.irrBuf, { type: 'buffer', cellDates: true });
const irr = E.parsers.parseIRR(wbI.SheetNames, (n) => aoa(wbI, n));
const run = (withIrr) => E.computeReview(E.parseBaseRows(aoa(wbB, 'Base File')), withIrr ? Object.assign({}, H.REF, { IRR: irr }) : H.REF, META);
const A = SB.answers();

console.log('--- the hand-worked answers ---');
ok(near(A['Sample Case Full'].xirr, 13.0951) && near(A['Sample Case Switch'].xirr, 12.2497),
  'closed forms: (-1 + sqrt(10.64)) / 2 - 1 = ' + f4(A['Sample Case Full'].xirr) + ', sqrt(1.26) - 1 = ' + f4(A['Sample Case Switch'].xirr));

console.log('--- with the IRR file: every asset and product row of several holdings by the sleeve rule, the Grand Total over all flows ---');
/* the Grand Total's answer, by this book's own bisection over every flow of the client in the file */
const allFlows = (list, client) => { const x = SB.bisectXirr(list.filter((t) => t.client === client).map((t) => ({ t: +t.d, a: t.a }))); return x == null ? null : x * 100; };
const m = run(true);
for (const c of book.cases) {
  const cl = m.clients.find((x) => x.name === c.client), want = A[c.client];
  const subs = cl.rows.filter((r) => r.level !== 'item' && r.level !== 'grand'), g = cl.rows.find((r) => r.level === 'grand');
  const bm = want.bm === undefined ? want.xirr : want.bm, bcov = want.bcov === undefined ? want.cov : want.bcov;
  const same = (a, b) => (b == null ? a == null : near(a, b));
  const gx = allFlows(irr.fund, c.client), gb = allFlows(irr.bench, c.client);
  ok(same(g.xirr, gx) && same(g.bmxirr, gb) && g.xcov == null && g.bcov == null, c.client + ': Grand Total XIRR / BMXIRR ' + f4(g.xirr) + ' / ' + f4(g.bmxirr) + ' = all its transactions ' + f4(gx) + ' / ' + f4(gb) + ', no share');
  ok(subs.length === 2 && subs.every((r) => same(r.xirr, want.xirr) && same(r.bmxirr, bm)),
    c.client + ': Equity and Mutual Funds XIRR / BMXIRR ' + subs.map((r) => f4(r.xirr) + ' / ' + f4(r.bmxirr)).join(', ') + ' = ' + f4(want.xirr) + ' / ' + f4(bm));
  const partial = want.xirr != null && want.cov != null && want.cov < 1;
  const bpartial = bm != null && bcov != null && bcov < 1;
  ok(subs.every((r) => (partial ? near(r.xcov, want.cov * 100) : r.xcov == null) && (bpartial ? near(r.bcov, bcov * 100) : r.bcov == null)),
    c.client + ': the dagger shares ' + (partial ? (want.cov * 100).toFixed(2) + '%' : 'absent') + ' / ' + (bpartial ? (bcov * 100).toFixed(2) + '%' : 'absent') + ' (' + subs.map((r) => r.xcov + ' / ' + r.bcov).join(', ') + ')');
}
const nN = m.clients.find((x) => x.name === 'Sample Case Ninety').covNote;
ok(nN === '† XIRR/BMXIRR of the holdings with transactions only: Equity on 93% of its value; Equity / Mutual Funds on 93% of its value.', '93%: the note states the share (' + nN + ')');
const nE = m.clients.find((x) => x.name === 'Sample Case Eighty').covNote;
ok(nE === 'XIRR/BMXIRR not available for Equity, Equity / Mutual Funds: its holdings with transactions hold 85% of its value, under 90%.', '85%: no figure, the reason (' + nE + ')');
const nR = m.clients.find((x) => x.name === 'Sample Case No Rate').covNote;
ok(/give no rate of return/.test(nR || ''), 'flows of one sign: no figure, the reason (' + nR + ')');
ok(m.clients.find((x) => x.name === 'Sample Case Single').covNote == null, 'one holding: its own figure, no note');
console.log('--- round 2 (V-217): exactly 90%, a holding with no rate, a benchmark with no rate ---');
const nX = m.clients.find((x) => x.name === 'Sample Case Exact').covNote;
ok(nX === '† XIRR/BMXIRR of the holdings with transactions only: Equity on 90% of its value; Equity / Mutual Funds on 90% of its value.', 'exactly 90.00%: shown, the note says 90% (' + nX + ')');
const nU = m.clients.find((x) => x.name === 'Sample Case Under').covNote;
ok(nU === 'XIRR/BMXIRR not available for Equity, Equity / Mutual Funds: its holdings with transactions hold 89% of its value, under 90%.', '89.9996%: blank, the note says 89% (' + nU + ')');
const nC = m.clients.find((x) => x.name === 'Sample Case No Close').covNote;
ok(nC === 'XIRR/BMXIRR not available for Equity, Equity / Mutual Funds: its holdings with transactions hold 50% of its value, under 90%; the transactions of 1 of its holdings give no rate of return, so they do not count.',
  'a purchase with no Closing row: not covered, 50%, blank with the reason (' + nC + ')');
const nB = m.clients.find((x) => x.name === 'Sample Case Bad Bench').covNote;
ok(nB === '† XIRR/BMXIRR of the holdings with transactions only: Equity BMXIRR on 92% of its value; Equity / Mutual Funds BMXIRR on 92% of its value.',
  'a benchmark with no rate leaves the pooled benchmark: BMXIRR on 92% (' + nB + ')');
const sw = m.clients.find((x) => x.name === 'Sample Case Switch').rows.filter((r) => r.level === 'item');
ok(near(sw[0].xirr, SB.bisectXirr([{ t: Date.UTC(2024, 8, 30), a: -1 }, { t: Date.UTC(2025, 8, 30), a: 0.5 }, { t: Date.UTC(2026, 8, 30), a: 0.66 }]) * 100) && near(sw[1].xirr, 20),
  'the switch: each scheme alone keeps its own flows (' + f4(sw[0].xirr) + ', ' + f4(sw[1].xirr) + '); pooled the switch cancels');

console.log('--- without an IRR file: no average on an asset or product row; the Grand Total averages by market value ---');
const m0 = run(false);
for (const c of book.cases) {
  const cl = m0.clients.find((x) => x.name === c.client), subs = cl.rows.filter((r) => r.level !== 'item' && r.level !== 'grand'), g = cl.rows.find((r) => r.level === 'grand');
  const its = m0.holdings.filter((h) => h.client === c.client), av = its.reduce((s, h) => s + h.xirrFrac * 100 * h.cmvCr, 0) / its.reduce((s, h) => s + h.cmvCr, 0);
  ok(near(g.xirr, av), c.client + ': Grand Total ' + f4(g.xirr) + ' = the holdings\' figures averaged by market value ' + f4(av));
  const one = c.hold.length === 1;
  ok(subs.every((r) => one ? near(r.xirr, c.hold[0][2]) : r.xirr == null && r.bmxirr == null),
    c.client + ': ' + (one ? 'its one holding\'s base-file figure' : 'blank (was the holdings\' figures averaged by value)') + ' (' + subs.map((r) => f4(r.xirr)).join(', ') + ')');
}
ok(m0.clients.find((x) => x.name === 'Sample Case Full').covNote === 'XIRR/BMXIRR not available for Equity, Equity / Mutual Funds: no IRR file is loaded, so there are no transactions to pool. The Grand Total is the holdings\' figures averaged by market value.',
  'the reason is stated once per client');

console.log('--- the slide and the workbook carry the figure and the note ---');
const EMU = 914400;
(async () => {
  try {
    const wb = E.buildXLSX(m, XLSX);
    const cs = aoa(wb, 'Sample Case Ninety');
    const eq = cs.find((r) => r && r[0] === 'Equity');
    ok(!!eq && near(Number(eq[7]), A['Sample Case Ninety'].xirr) && cs.some((r) => r && r[0] === nN), 'workbook: the 93% sheet prints ' + (eq && eq[7]) + ' and the note');
    const ce = aoa(wb, 'Sample Case Eighty');
    const e8 = ce.find((r) => r && r[0] === 'Equity');
    ok(!!e8 && (e8[7] == null || e8[7] === '—') && ce.some((r) => r && r[0] === nE), 'workbook: the 85% sheet prints a dash and the reason');
  } catch (e) { ok(false, 'workbook builds: ' + (e && e.message)); }
  try {
    const buf = await E.buildPPTX(m, H.Ppt, 'holdings').write({ outputType: 'nodebuffer' });
    const zip = await global.JSZip.loadAsync(buf);
    const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    const xmls = await Promise.all(names.map((n) => zip.file(n).async('string')));
    const issues = [];
    for (const who of ['Sample Case Ninety', 'Sample Case Eighty']) {
      const pages = xmls.filter((x) => x.indexOf('Portfolio Holdings - ' + who) >= 0 || x.indexOf(('PORTFOLIO HOLDINGS - ' + who).toUpperCase()) >= 0);
      if (!pages.length) { issues.push(who + ': no slide'); continue; }
      pages.forEach((x, i) => {
        const key = who === 'Sample Case Ninety' ? 'of the holdings with transactions only' : 'not available for Equity';
        const sp = x.split('<p:sp>').find((s) => s.indexOf(key) >= 0);
        if (!sp) { issues.push(who + ' page ' + (i + 1) + ': no note'); return; }
        const off = /<a:off x="(\d+)" y="(\d+)"\/>/.exec(sp), ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(sp);
        const top = +off[2] / EMU, bot = (+off[2] + +ext[2]) / EMU;
        if (bot > 7.23 - 0.04) issues.push(who + ': the note box ends at ' + bot.toFixed(3) + ' in, on the black band');
        const tr = (x.match(/<a:tr /g) || []).length;
        if (1.12 + tr * 0.40 > top + 1e-9) issues.push(who + ': the table reaches the note box');
      });
    }
    ok(issues.length === 0, 'deck: the 93% and 85% clients\' holdings slides carry the note above the black band and below the table' + (issues.length ? ' (' + issues.join('; ') + ')' : ''));
  } catch (e) { ok(false, 'deck builds: ' + (e && e.stack || e)); }
  console.log(fail ? '\n' + fail + ' CR-0028 check(s) FAILED' : '\nall CR-0028 checks passed');
  process.exit(fail ? 1 : 0);
})();
