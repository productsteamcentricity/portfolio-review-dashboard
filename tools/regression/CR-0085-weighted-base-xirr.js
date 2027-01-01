/* ============================================================================
   CR-0085 - with only the base file loaded, the asset, product and Grand Total
   rows of a client's holdings show the file's XIRR and BMXIRR averaged by
   market value; with a cash flow (IRR) report they stay calculated from the
   transactions, and the average stands only where those give no figure.

   The owner, 31 Dec 2026: "if no cashflow statement is shared, then do a
   sumproduct average of Xirr and Bmxirr mentioned in the base file". It is the
   page's own rule before CR-0028.

   An invented book; every answer is worked by hand beside its row.

     node tools/regression/CR-0085-weighted-base-xirr.js [another copy of index.html]
   ========================================================================== */
'use strict';
const T = require('../../tests/fixtures/irr-join-book.cjs');
const H = require('../engine-host.js').load(process.argv[2]), { XLSX, E, REF } = H;   /* the page before must fail this test */
const { P, Q, FUND } = T, CR = 1e7;

let n = 0, fail = 0;
const ok = (c, m) => { n++; if (!c) fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a) + ' for ' + JSON.stringify(b)));
const r2 = v => v == null ? null : Math.round(v * 100) / 100;

/* a holding bought a year before the report's closing day: value = invested x (1 + rate), so its transactions give `rate` and `bench`; the base
   file states x and b, other figures on purpose, to tell the two apart */
const hold = (c, name, mv, rate, bench, x, b, o) => T.held(c, name, 'alpha', mv * CR / (1 + rate / 100), rate, bench, Object.assign({ days: 365, base: [x, b] }, o));
const parts = () => ({
  a: hold(P, FUND.flexi, 3, 20, 10, 12, 10),                               /* Equity / Mutual Funds */
  b: hold(P, FUND.mid, 1, 25, 15, 20, null),                               /*   no BMXIRR in the file */
  c: hold(P, FUND.value, 4, 25, 20, 8, 11, { product: 'PMS' }),            /* Equity / PMS, one holding */
  d: hold(P, FUND.debt, 1.5, 7, 6, 7, 6),                                  /* Debt / Mutual Funds */
  e: hold(P, FUND.liquidDirect, 0.5, 5, 5, null, 5),                       /*   no XIRR in the file */
  f: hold(Q, FUND.flexi, 1, 10, 9, 5, 6),
  g: hold(Q, FUND.mid, 3, 12, 8, 9, 8),
});
const book = (change) => { const p = parts(); if (change) change(p); return T.join(Object.values(p)); };
const none = (...ks) => p => ks.forEach(k => { p[k].fund = []; p[k].bench = []; });
function read(b) {
  const f = T.files(XLSX, b), wb = XLSX.read(f.base, { type: 'array', cellDates: true, cellNF: true }), iw = XLSX.read(f.irr, { type: 'array', cellDates: true });
  return { rows: E.parseBaseRows(E.baseAoa(XLSX, wb.Sheets['Base File'])), irr: E.parsers.parseIRR(iw.SheetNames, s => XLSX.utils.sheet_to_json(iw.Sheets[s], { header: 1, raw: true })) };
}
const review = (rows, irr) => E.computeReview(rows, irr ? Object.assign({}, REF, { IRR: irr }) : REF, { familyName: 'Sample Family', asOnDate: T.AS_ON });
const client = (m, c) => m.clients.find(x => x.name === c);
/* [label, XIRR, BMXIRR, which sides are averages, the share of each side where under the whole] */
const totals = (m, c) => client(m, c).rows.filter(r => r.level !== 'item').map(r => [r.label, r2(r.xirr), r2(r.bmxirr), (r.xavg ? 'x' : '') + (r.bavg ? 'b' : ''), r2(r.xcov), r2(r.bcov)]);
const items = (m, c) => client(m, c).rows.filter(r => r.level === 'item').map(r => [r.label, r2(r.xirr), r2(r.bmxirr), r.mark || '', !!(r.xavg || r.bavg)]);

const full = read(book()), M = review(full.rows);
const wantP = [
  ['Equity', 11, 10.57, 'xb', null, 87.5],         /* (3x12 + 1x20 + 4x8) / 8 = 88 / 8; (3x10 + 4x11) / 7 = 74 / 7, on 7 of 8 */
  ['Mutual Funds', 14, 10, 'xb', null, 75],        /* (36 + 20) / 4; 30 / 3, on 3 of 4 */
  ['PMS', 8, 11, '', null, null],                  /* one holding: its own */
  ['Debt', 7, 5.75, 'xb', 75, null],               /* 10.5 / 1.5, on 1.5 of 2; (1.5x6 + 0.5x5) / 2 = 11.5 / 2 */
  ['Mutual Funds', 7, 5.75, 'xb', 75, null],
  ['Grand Total', 10.37, 9.5, 'xb', 95, 90],       /* (88 + 10.5) / 9.5, on 9.5 of 10; (74 + 11.5) / 9, on 9 of 10 */
];
const wantQ = [['Equity', 8, 7.5, 'xb', null, null], ['Mutual Funds', 8, 7.5, 'xb', null, null], ['Grand Total', 8, 7.5, 'xb', null, null]];   /* (1x5 + 3x9) / 4; (1x6 + 3x8) / 4 */

/* ---- 1. the base file alone ---- */
eq(totals(M, P), wantP, 'P, the base file alone: every total is the average by market value');
eq(totals(M, Q), wantQ, 'Q the same');
eq(items(M, P).slice().sort(), [[FUND.flexi, 12, 10], [FUND.mid, 20, null], [FUND.value, 8, 11], [FUND.debt, 7, 6], [FUND.liquidDirect, null, 5]].map(x => x.concat('', false)).sort(), 'each holding keeps what the file states');
eq(client(M, P).covNote, "* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value. * An average counts only what has a figure: Equity BMXIRR on 87%; Equity / Mutual Funds BMXIRR on 75%; Debt on 75% (BMXIRR on 100%); Debt / Mutual Funds on 75% (BMXIRR on 100%); Grand Total on 95% (BMXIRR on 90%) of its value.", 'the note says what the mark means and on what share');
eq([client(M, Q).covNote, client(M, Q).irrNote], ["* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.", null], 'and one line where every holding has both');

/* ---- 1b. CR-0086: XIRR by category, the same rule; the PMS holding is a flexi cap one ---- */
const cats = (m, c) => client(m, c).byCategory.rows.map(r => [r.asset, r.category, r2(r.cmv), r2(r.xirr), r2(r.bmxirr), (r.xnote ? 'x' : '') + (r.bnote ? 'b' : '')]);
const catP = (x, b, mark) => [['Equity', 'Flexi Cap Fund', 7, x, b, mark], ['Equity', 'Mid Cap Fund', 1, 20, null, ''], ['Debt', 'Banking and PSU Fund', 1.5, 7, 6, ''], ['Debt', 'Liquid Fund', 0.5, null, 5, '']];
eq(cats(M, P), catP(9.71, 10.57, 'xb'), 'P by category: (3x12 + 4x8) / 7 = 68 / 7; (3x10 + 4x11) / 7 = 74 / 7; a category of one holding shows its own');
eq(client(M, P).byCategory.notes, ["* Categories of several holdings: XIRR and BMXIRR are averages of the base file's figures, weighted by market value."], 'with its note');
eq([cats(M, Q), client(M, Q).byCategory.notes], [[['Equity', 'Mid Cap Fund', 3, 9, 8, ''], ['Equity', 'Flexi Cap Fund', 1, 5, 6, '']], []], 'Q: one holding each, by value, no note');
{
  const r = read(book(none('b', 'e')));   /* one year: value / invested: 7 / (3 / 1.2 + 4 / 1.25) = 7 / 5.7; (3 / 1.2 x 1.1 + 4 / 1.25 x 1.2) / 5.7 = 6.59 / 5.7 */
  eq(cats(review(r.rows, r.irr), P), catP(22.81, 15.61, ''), 'with the report: the pooled transactions');
}

/* ---- 2. shown on any share above zero, NA only where no holding has a figure ---- */
{
  const m = review(read(book(p => { p.a.base[0].x = null; p.c.base[0].x = null; p.d.base[0].x = null; ['a', 'c', 'd', 'e'].forEach(k => { p[k].base[0].b = null; }); })).rows);
  eq(totals(m, P), [['Equity', 20, null, 'x', 12.5, null], ['Mutual Funds', 20, null, 'x', 25, null], ['PMS', null, null, '', null, null], ['Debt', null, null, '', null, null], ['Mutual Funds', null, null, '', null, null], ['Grand Total', 20, null, 'x', 10, null]], 'one holding of P with an XIRR, 10% of the whole: shown; no BMXIRR, and Debt, are NA');
  const note = client(m, P).covNote;
  ok(note.indexOf('XIRR/BMXIRR not available for Debt, Debt / Mutual Funds: no holding on it with a market value above zero has an XIRR or a BMXIRR in the base file.') >= 0 && note.indexOf('BMXIRR not available for Equity, Equity / Mutual Funds, Grand Total: no holding on it with a market value above zero has a BMXIRR in the base file.') >= 0, 'each with its reason: ' + note);
  const z = review(read(book(p => { p.a.base[0].mv = 0; })).rows);
  eq(totals(z, P).slice(0, 3).map(r => r.slice(0, 4)), [['Equity', 10.4, 11, 'xb'], ['PMS', 8, 11, ''], ['Mutual Funds', 20, null, 'x']], 'a holding worth nothing has no weight: (1x20 + 4x8) / 5');
  const w = review(read(book(p => { p.f.base[0].mv = 0; p.g.base[0].mv = 0; })).rows);
  eq([items(w, Q).map(r => r[1]).sort(), totals(w, Q).map(r => r.slice(1, 3))], [[5, 9], [[null, null], [null, null], [null, null]]], 'Q worth nothing: its holdings keep their XIRR, its totals have none');
  ok((client(w, Q).covNote || '').indexOf('no holding on it with a market value above zero has an XIRR or a BMXIRR in the base file.') >= 0, 'and the note does not say that no holding has one: ' + client(w, Q).covNote);
}

/* ---- 3. a fund in two rows of different XIRRs: the file's own rows count, however the holding is shown ---- */
{
  const m = review(read(book(p => { const r = p.g.base[0]; p.g.base = [Object.assign({}, r, { inv: r.inv / 3, mv: CR, x: 6, b: 4 }), Object.assign({}, r, { inv: r.inv * 2 / 3, mv: 2 * CR, x: 12, b: 10 })]; })).rows);
  eq(totals(m, Q).map(r => r.slice(0, 4)), wantQ.map(r => [r[0], 8.75, 7.5, 'xb']), 'Q: (1x5 + 1x6 + 2x12) / 4 = 35 / 4 and (1x6 + 1x4 + 2x10) / 4 = 30 / 4');
}

/* ---- 4. a report for one client only ---- */
{
  const r = read(book(none('f', 'g'))), m = review(r.rows, r.irr), t = totals(m, P);
  /* all bought on one day a year ago: the rate of the whole is value / invested */
  const rate = (hs, k) => { let v = 0, i = 0; hs.forEach(([mv, x, b]) => { const inv = mv / (1 + x / 100); i += inv; v += k ? inv * (1 + b / 100) : mv; }); return r2((v / i - 1) * 100); };
  const A = [3, 20, 10], B = [1, 25, 15], C = [4, 25, 20], D = [1.5, 7, 6], F = [0.5, 5, 5], row = (l, hs) => [l, rate(hs, 0), rate(hs, 1), '', null, null];
  eq(t, [row('Equity', [A, B, C]), row('Mutual Funds', [A, B]), row('PMS', [C]), row('Debt', [D, F]), row('Mutual Funds', [D, F]), row('Grand Total', [A, B, C, D, F])], 'P: calculated from the transactions, no average');
  eq(client(m, P).covNote, null, 'P: no note on an average');
  eq(totals(m, Q), wantQ, 'Q, not in the report: the averages of the base file');
  eq(client(m, Q).covNote, "* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.", 'Q: the note');
}

/* ---- 5. a report under 90% cover ---- */
{
  const r = read(book(none('b', 'e'))), m = review(r.rows, r.irr), t = totals(m, P);
  eq(t[0], ['Equity', 22.5, 15.71, 'xb', null, 87.5], 'P Equity, 87% covered: (3x20 + 1x20 + 4x25) / 8 = 180 / 8; (3x10 + 4x20) / 7 = 110 / 7');
  eq(t[1], ['Mutual Funds', 20, 10, 'xb', null, 75], 'P Mutual Funds, 75% covered: (60 + 20) / 4; 30 / 3');
  eq(t[2], ['PMS', 25, 20, '', null, null], 'P PMS: its holding\'s own');
  eq(t[3], ['Debt', 7, 5.75, 'xb', 75, null], 'P Debt, 75% covered');
  eq(t[5], ['Grand Total', 20.05, 13.5, 'xb', 95, 90], 'P Grand Total, 85% covered: (180 + 10.5) / 9.5; (110 + 9 + 2.5) / 9');
  const note = client(m, P).covNote;
  ok(note.indexOf("* Equity, Equity / Mutual Funds, Debt, Debt / Mutual Funds, Grand Total: averages weighted by market value, from the XIRR of each holding: its transactions' where the report has them, else the base file's XIRR; a holding whose transactions give none is left out; BMXIRR the same way. Not calculated from transactions for Equity: its holdings with transactions hold 87% of its value, under 90%;") === 0, 'the note says why it is an average: ' + note);
  /* V-288 M1: some rows averaged, others pooled: the note names the averaged ones alone, never "Total rows" */
  const r1 = read(book(none('b'))), m1 = review(r1.rows, r1.irr), c1 = client(m1, P), t1 = totals(m1, P);
  eq(t1.map((x) => [x[0], x[3]]), [['Equity', 'xb'], ['Mutual Funds', 'xb'], ['PMS', ''], ['Debt', ''], ['Mutual Funds', ''], ['Grand Total', '']], 'P with one holding outside the report: Equity averaged, Debt and the Grand Total pooled');
  ok(c1.covNote.indexOf('* XIRR and BMXIRR of the holdings with transactions only: Grand Total on 90% of its value. * Equity, Equity / Mutual Funds: averages weighted by market value, from') === 0 && c1.covNote.indexOf('Total rows:') < 0, 'the note on averages names the averaged rows alone: ' + c1.covNote);
  const again = review(r.rows);
  eq([totals(again, P), totals(again, Q)], [totals(M, P), totals(M, Q)], 'the report removed: the averages of the base file');
}

/* ---- 5b. a holding the report has, without its Closing row: its transactions give no rate, and the base file's 20% does not stand in ---- */
{
  const r = read(book(p => { none('e')(p); p.b.fund = p.b.fund.filter(l => !/closing/i.test(JSON.stringify(l))); })), m = review(r.rows, r.irr);
  eq(items(m, P).filter(x => x[0] === FUND.mid).map(x => x[1]), [null], 'the holding itself has none');
  const q = totals(m, P)[0];
  eq([q[0], q[1], q[3].includes('x'), q[4]], ['Equity', 22.86, true, 87.5], 'P Equity: (3x20 + 4x25) / 7 = 160 / 7, on 7 of 8; with the base file\'s 20% it would be 22.50');
  ok(client(m, P).covNote.indexOf('a holding whose transactions give none is left out') >= 0, 'and the note says so');
}

/* ---- 5c. an XIRR on part of the value beside an averaged BMXIRR: its share is said of the XIRR alone (V-280) ---- */
{
  const r = read(book(p => { none('e')(p); p.a.bench = []; })), m = review(r.rows, r.irr), g = totals(m, P)[5];
  eq([g[0], g[3], g[4]], ['Grand Total', 'b', 95], 'P Grand Total: the XIRR from the transactions of 9.5 of 10, the BMXIRR an average');
  ok(client(m, P).covNote.indexOf('* XIRR and BMXIRR of the holdings with transactions only: Grand Total XIRR on 95% of its value.') === 0, 'the note: ' + client(m, P).covNote);
}

/* ---- 6. what ranks asset classes still needs the transactions ---- */
ok(!/sleeve[^"]*XIRR|XIRR[^"]*sleeve/i.test(JSON.stringify([M.observations, M.swot])), 'no sentence ranks an asset class by an average');

/* ---- 7. the workbook, the slide ---- */
{
  const wb = E.buildXLSX(M, XLSX), cs = XLSX.utils.sheet_to_json(wb.Sheets[P], { header: 1, raw: true });
  eq(cs.slice(0, cs.findIndex(r => r[0] === 'XIRR by category')).filter(r => /^[^*]+\*$/.test(String(r[0]))).map(r => [r[0].replace('*', ''), r2(r[7]), r2(r[8])]), totals(M, P).filter(r => r[3]).map(r => r.slice(0, 3)), 'the workbook: the same figures, each marked');
  ok(cs.some(r => r && r[0] === client(M, P).covNote), 'and the note');
  E.buildPPTX(M, H.Ppt, 'holdings').write({ outputType: 'nodebuffer' }).then(buf => global.JSZip.loadAsync(buf)).then(async zip => {
    const xml = (await Promise.all(Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).map(f => zip.file(f).async('string')))).filter(x => x.toUpperCase().indexOf('PORTFOLIO HOLDINGS - ' + P.toUpperCase()) >= 0).join('');
    const cells = [...xml.matchAll(/<a:tr [\s\S]*?<\/a:tr>/g)].map(t => [...t[0].matchAll(/<a:tc>[\s\S]*?<\/a:tc>/g)].map(c => [...c[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(x => x[1]).join('')));
    const say = (v, w, c) => v.toFixed(2) + '%' + (w || c != null ? '*' : '');
    eq(cells.filter(r => /^(Equity|Debt|Mutual Funds|PMS|Grand Total)$/.test(r[0])).map(r => [r[0], r[7], r[8]]), totals(M, P).map(r => [r[0], say(r[1], r[3], r[4]), say(r[2], r[3], r[5])]), 'the slide: the same figures, each marked');
    const text = xml.replace(/<[^>]+>/g, '').replace(/&apos;/g, "'");
    ok(text.indexOf("a row of several holdings, the Grand Total included, is their average weighted by market value.") >= 0 && text.indexOf("* Total rows: XIRR and BMXIRR are averages of the base file's figures, weighted by market value.") >= 0, 'its caption and note say so');
  }).catch(e => ok(false, 'the holdings slide: ' + (e && e.message))).then(() => {
    console.log(fail ? '\n' + fail + ' of ' + n + ' FAILED' : '\nall ' + n + ' passed');
    process.exit(fail ? 1 : 0);
  });
}
