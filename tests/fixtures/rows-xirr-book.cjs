/* CR-0056: base files in the template's form whose rows are plain purchases, for tools/regression/CR-0056-base-file-irr.js and
   tests/parity/base-file-irr.parity.test.ts. Synthetic. As on 30 Nov 2026.
   The answers are known without a solver: a row's own XIRR is (market value / invested) ^ (365 / days) - 1, and each scheme's last
   row is given the market value that makes the whole scheme exactly 12% (the benchmark exactly 10%), because the flows of a rate r
   are worth the sum of invested x (1 + r) ^ (days / 365). */
'use strict';
const AS_ON = '30 Nov 2026';
const ON = Date.UTC(2026, 10, 30) / 86400000;
const dmy = (days) => { const d = new Date((ON - days) * 86400000); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getUTCDate())}-${p(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`; };
const two = (x) => Math.round(x * 100) / 100;
const grow = (inv, pct, days) => inv * (1 + pct / 100) ** (days / 365);
const rateOf = (inv, mv, days) => two(((mv / inv) ** (365 / days) - 1) * 100);

/** Rows [client, name, days, invested, market value, XIRR, BMXIRR]: all but the last at the given rates, the last makes the whole. */
function scheme(client, name, lots, whole = 12, bench = 10) {
  let mv = 0; let bm = 0;
  return lots.map(([days, inv, x, b], i) => {
    const last = i === lots.length - 1;
    const v = last ? lots.reduce((s, l) => s + grow(l[1], whole, l[0]), 0) - mv : grow(inv, x, days);
    const w = last ? lots.reduce((s, l) => s + grow(l[1], bench, l[0]), 0) - bm : grow(inv, b, days);
    mv += v; bm += w;
    return { client: Array.isArray(client) ? client[i] : client, name, days, inv, mv: v, x: rateOf(inv, v, days), b: rateOf(inv, w, days) };
  });
}

/** One sheet row in the template's 18 columns; `crore` prints the Crore columns (default: exact). */
const sheetRow = (r, crore = (x) => x) => [r.client, r.name, r.date ?? dmy(r.days), 'Sample', 'Open Ended', 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 'Centricity',
  1000, r.inv, crore(r.inv / 1e7), r.mv, crore(r.mv / 1e7), r.mv - r.inv, crore((r.mv - r.inv) / 1e7), r.x, r.b];

const HEADERS = ['Client Name', 'Instrument Name', 'Purchase Date', 'AMC', 'Liquidity', 'Category Name', 'Asset Name', 'Product Name', 'Distributor Name', 'Units',
  'Invested Value (₹) ', 'Invested Value (Cr.) ', 'Market Value (₹) ', 'Current Market Value (Cr.) ', 'Total Gain/Loss (₹) ', 'Total Gain/Loss (Cr.) ', 'XIRR (%)', 'BMXIRR (%)'];

const LAKH10 = 1e6;
const LOTS = {
  /* the first worked example of CR-0056's record: three purchases of 10 lakh, 4, 3 and 2 years before the date */
  three: [[1460, LAKH10, 10, 8], [1095, LAKH10, 15, 11], [730, LAKH10, 0, 0]],
  two: [[900, 25e5, 9.5, 12], [400, 40e5, 0, 0]],
  /* a monthly plan of two years; the rates of the first 23 purchases are 11 to 13 percent */
  sip: Array.from({ length: 24 }, (_x, i) => [760 - 30 * i, 2e5, 11 + (i % 5) * 0.5, 9 + (i % 3)]),
  short: [[300, 10e5, 8, 9], [180, 10e5, 0, 0]],
};
/** The same rows, those under a year stated as absolute returns, as many vendors print them. */
const absolute = (rows) => rows.map((r) => (r.days >= 365 ? r : { ...r, x: two((r.mv / r.inv - 1) * 100), b: two((grow(1, r.b, r.days) - 1) * 100) }));
/** Rows of a holding wholly under a year with stated absolute returns: [days, invested, return, benchmark return]. */
const young = (client, name, lots) => lots.map(([days, inv, x, b], i) => ({ client: Array.isArray(client) ? client[i] : client, name, days, inv, mv: inv * (1 + x / 100), x, b }));
/** The ways a purchase date is written: text, or a true Excel date (a serial number; the sheet gives it a date format). */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE_FORMS = {
  'dd-mm-yyyy': dmy,
  'dd-Mon-yyyy': (days) => dmy(days).replace(/-(\d\d)-/, (_m, m) => `-${MON[+m - 1]}-`),
  'yyyy-mm-dd': (days) => dmy(days).split('-').reverse().join('-'),
  'Excel date': (days) => ON - days + 25569,
};
module.exports = { AS_ON, HEADERS, LOTS, DATE_FORMS, absolute, young, dmy, two, grow, rateOf, scheme, sheetRow };
