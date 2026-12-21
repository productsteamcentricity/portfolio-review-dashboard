/* ============================================================================
   CR-0024: the IPS "Single Scheme exposure" row reads a scheme's total in the
   scope under review (family, or a client's own model), not the largest single
   holding row. Runs the page's own computeReview and its getIPSData (UI script,
   sliced from index.html as tests/parity/legacy-ui.ts does) on a fictional book
   of 10.0 Cr; the hand-worked figures are in tests/unit/engine/ips-single-scheme.test.ts.
     node tools/regression/CR-0024-ips-single-scheme.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../engine-host.js');
const { E, REF } = load(); let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const a = html.indexOf('/* ======== renderIPS ======== */'), b = html.indexOf('  function renderIPS(){');
const code = html.slice(a, b);
const getIPSData = new Function('window', 'E', 'activeRef', code + '\nreturn window.getIPSData;')({ __PORT_COST_FULL: null, __COST_DATA: null }, E, REF);

const ONE = 'Client One', TWO = 'Client Two';
const LC = 'Aditya Birla SL Large Cap Fund-Reg(G)', LCD = 'Aditya Birla SL Large Cap Fund(G)-Direct Plan';
const MID = 'Aditya Birla SL Midcap Fund(G)', PMS = '2Point2 Capital - Long term Value', SHARE = 'ABB India Ltd.';
const UNK = 'Vela Unknown Opportunities Fund', UNKB = 'Vela Unknown Opportunities Fund Plan B';
const hold = (client, name, cr, o) => Object.assign({ client, name, product: 'Mutual Funds', asset: 'Equity', category: 'Equity', amc: 'Aditya', cmvCr: cr, invCr: cr, distributor: 'Centricity', folio: '' }, o || {});
const book = [
  hold(ONE, LC, 0.9), hold(ONE, LC, 0.4, { distributor: 'Other' }), hold(ONE, PMS, 0.7, { product: 'PMS', amc: '' }),
  hold(ONE, SHARE, 1.0, { product: 'Direct Equity', amc: '' }), hold(ONE, UNK, 0.6, { amc: 'Vela' }),
  hold(ONE, '360 ONE Liquid Fund-Reg(G)', 0.8, { asset: 'Debt', amc: '360', category: 'Liquid' }),
  hold(TWO, LCD, 0.5), hold(TWO, MID, 1.2), hold(TWO, PMS, 0.6, { product: 'PMS', amc: '' }),
  hold(TWO, SHARE, 0.5, { product: 'Direct Equity', amc: '' }), hold(TWO, UNK, 0.6, { amc: 'Vela' }), hold(TWO, UNKB, 0.9, { amc: 'Vela' }),
  hold(TWO, '360 ONE Dynamic Term Fund-Reg(G)', 0.7, { asset: 'Debt', amc: '360', category: 'Dynamic Bond' }),
  hold(TWO, '360 ONE Flexicap Fund-Reg(G)', 0.6, { amc: '360', category: 'Flexi Cap Fund' }),
];
const ips = rows => getIPSData(E.computeReview(JSON.parse(JSON.stringify(rows)), REF, { familyName: 'Test', asOnDate: '30 Nov 2026' }));
const near = (x, y) => Math.abs(x - y) < 1e-9;
/* the base page read the largest row: Midcap 1.2 of 10.0 */

const F = ips(book);
ok(F.snSchemeOf && F.snSchemeOf.holdings.length === 3, '1. the row adds the 3 holdings of one scheme');
ok(near(F.actuals.snScheme, 0.18), '2. one scheme on two rows, Regular and Direct, two members: 0.9 + 0.4 + 0.5 = 1.8 of 10.0 = 18.00% (got ' + F.actuals.snScheme + ')');
ok(F.getDeviation(F.actuals.snScheme, '0-10%', 'pct') === '+8.00%', '3. above the Balanced band 0-10% by +8.00%');
ok(F.schemeParticulars('Single Scheme exposure') === 'Single Scheme exposure: ' + LC + ' (3 holdings)', '4. the row names the scheme by its largest holding and counts the holdings added');
ok(F.schemeEvidence().indexOf('Single Scheme exposure: ' + LC + ', 18.00% of the book, 3 holdings added together: ' + LC + ' (Client One) 9.00%; ' + LC + ' (Client One) 4.00%; ' + LCD + ' (Client Two) 5.00%. ') === 0, '5. the evidence lists the holdings added');

/* the lines of the same book, by the patched key (the largest line read; the others by removing it) */
const without = names => book.filter(h => names.indexOf(h.name) < 0);
const G = ips(without([LC, LCD]));
ok(near(G.actuals.snScheme * 8.2, 1.3) && G.snSchemeOf.name === PMS && G.snSchemeOf.holdings.length === 2, '6. a PMS strategy held by two members is one line: 0.7 + 0.6 = 1.3 (the house\'s other scheme, Midcap 1.2, is not added to Large Cap)');
const H = ips(without([LC, LCD, PMS]));
ok(near(H.actuals.snScheme * 6.9, 1.2) && (H.snSchemeOf.name === UNK || H.snSchemeOf.name === MID), '7. without Large Cap and the PMS: the largest lines are 1.2 (Midcap; the unmatched name twice, 0.6 + 0.6)');
const U = ips(without([LC, LCD, PMS, MID]));
ok(U.snSchemeOf.name === UNK && U.snSchemeOf.holdings.length === 2 && near(U.actuals.snScheme * 5.7, 1.2), '8. an unmatched name joins only the same name as written (Plan B, 0.9, is another line)');
const S = ips(without([LC, LCD, PMS, MID, UNK, UNKB]));
ok(S.snSchemeOf.name === SHARE && S.snSchemeOf.holdings.length === 1 && near(S.actuals.snScheme * 3.6, 1.0), '9. a share stays each holding apart (1.0 and 0.5, not 1.5)');

/* client scope: a client's own model */
const C1 = ips(book.filter(h => h.client === ONE)), C2 = ips(book.filter(h => h.client === TWO));
ok(near(C1.actuals.snScheme, 1.3 / 4.4) && C1.snSchemeOf.name === LC, '10. client one: Large Cap 0.9 + 0.4 = 1.3 of 4.4 = 29.55%');
ok(near(C2.actuals.snScheme, 1.2 / 5.6) && C2.snSchemeOf.name === MID, '11. client two: Midcap 1.2 of 5.6 = 21.43% (its Direct Large Cap is 0.5 only)');

/* the page's tab and slide read the row's texts */
ok(html.split("_IPS.schemeParticulars(row[2]):row[2];").length === 2, '12. the IPS tab names the line in the row');
ok(html.split("'<p class=\"ips-note ips-scheme-note\">'").length === 2, '13. the IPS tab lists the holdings added under the table');
ok(html.split("part:(ck==='snScheme'&&D.schemeParticulars?D.schemeParticulars(part):part)").length === 2, '14. the IPS slide names the line in the row');
process.exit(fail ? 1 : 0);
