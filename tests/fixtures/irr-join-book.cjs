/* CR-0080: a base file and a cash flow (IRR) report in the platform's form, for tools/regression/CR-0080-irr-join.js and
   tests/parity/irr-join.parity.test.ts. Invented clients, funds, distributors and amounts. As on 30 Nov 2026.
   The answers need no solver: a purchase at the rate r is worth invested x (1 + r) ^ (days / 365) on the closing day, and every purchase
   still held was made 1,095 days (three years) before it, so a total of such rows is (sum of values / sum invested) ^ (1 / 3) - 1. */
'use strict';
const B = require('./rows-xirr-book.cjs');
const ON = Date.UTC(2026, 10, 30) / 86400000, HELD = 1095;

const P = 'Sample Client P', Q = 'Sample Client Q';
const FUND = {
  flexi: 'Nilgiri Flexi Cap Fund - Regular Plan - Growth', flexiIdcw: 'Nilgiri Flexi Cap Fund - Regular Plan - IDCW',
  mid: 'Kaveri Midcap Fund - Regular Plan - Growth',
  debt: 'Tapti Banking & PSU Debt Fund - Regular Growth', debtInFile: 'TAPTI BANKING AND PSU DEBT FUND - REGULAR PLAN - GROWTH',
  liquidDirect: 'Godavari Liquid Fund - Direct Plan - Growth', liquid: 'Godavari Liquid Fund - Regular Plan - Growth',
  value: 'Krishna Value Fund - Regular Plan - Growth',   /* byUnits, below; not in the book */
};
/** The base file writes a distributor with its ARN, the cash flow report without (and here one in capitals, without the full stop). */
const DIST = { alpha: ['Alpha Wealth Private Limited (ARN-00001)', 'Alpha Wealth Private Limited'], beta: ['Beta Securities Ltd. (ARN-00002)', 'BETA SECURITIES LTD'], gamma: ['Gamma Advisors (ARN-00003)', 'Gamma Advisors'] };
const KIND = { [FUND.debt]: ['Debt', 'Banking and PSU Fund'], [FUND.debtInFile]: ['Debt', 'Banking and PSU Fund'], [FUND.liquidDirect]: ['Debt', 'Liquid Fund'], [FUND.liquid]: ['Debt', 'Liquid Fund'], [FUND.mid]: ['Equity', 'Mid Cap Fund'] };
const kind = (name) => KIND[name] || ['Equity', 'Flexi Cap Fund'];
const grow = (inv, pct, days) => inv * (1 + pct / 100) ** (days / 365);

/** A flow of the report: d = days before the closing day; price: units are bought at 50 and sold at what they have grown to. */
const flow = (client, name, dist, d, a, type, price) => ({ client, name, dist, d, a, type, price, row: type === 'Closing Market Value' ? 'Closing Holding' : 'Transaction' });
const PRICE = 50;
/** A holding: its base-file row and its flows on both sides. fileName: how the report writes the fund; base: [XIRR, BMXIRR] the base file
 *  states (default: the true ones); flows: false for a holding the report does not know. */
function held(client, name, d, inv, rate, bench, o) {
  o = o || {};
  const at = o.days || HELD, mv = grow(inv, rate, at), n = o.fileName || name, x = o.base || [rate, bench];
  return {
    base: [{ client, name, dist: DIST[d][0], days: at, inv, mv, x: x[0], b: x[1], product: o.product || 'Mutual Funds' }],
    fund: o.flows === false ? [] : [flow(client, n, DIST[d][1], at, -inv, 'Purchase', PRICE), flow(client, n, DIST[d][1], 0, mv, 'Closing Market Value', grow(PRICE, rate, at))],
    bench: o.flows === false ? [] : [flow(client, n, DIST[d][1], at, -inv, 'Purchase'), flow(client, n, DIST[d][1], 0, grow(inv, bench, at), 'Closing Market Value')],
  };
}
/** A fund sold: in the report only, with no Closing row. */
function sold(client, name, d, inv, from, to, rate, bench) {
  const side = (r) => [flow(client, name, DIST[d][1], from, -inv, 'Purchase', PRICE), flow(client, name, DIST[d][1], to, grow(inv, r, from - to), 'Redemption', grow(PRICE, r, from - to))];
  return { base: [], fund: side(rate), bench: side(bench) };
}

/** One fund from what happened to its units, each day at one price: the fund's (NAV: 12% a year over the three years, on no even path), the benchmark's
 *  at 9% a year. rows: [distributor, days before the closing day, type, [[units, day they were bought], ...], o]; o.price: null, the report states
 *  none; o.net: the share of the amount left after an exit load; o.a: the amount of a payout. base: [distributor, lots, XIRR, BMXIRR]. */
const NAV = [[HELD, PRICE], [365, 66], [100, 75], [0, grow(PRICE, 12, HELD)]], benchNav = (d) => grow(PRICE, 9, HELD - d);
const nav = (d) => { const i = NAV.findIndex((p) => p[0] <= d), [d1, v1] = NAV[i], [d0, v0] = NAV[i - 1] || NAV[i]; return d0 === d1 ? v1 : v0 * (v1 / v0) ** ((d0 - d) / (d0 - d1)); };
function byUnits(client, name, rows, base) {
  const sum = (lots, f) => lots.reduce((s, [u, at]) => s + u * f(at), 0);
  const side = (value, price) => rows.map(([d, day, type, lots, o = {}]) => flow(client, name, DIST[d][1], day, 'a' in o ? o.a : sum(lots, (at) => value(at, day)) * (o.net || 1) * (/purchase$|in$/i.test(type) ? -1 : 1), type, 'price' in o ? o.price : price(day)));
  return {
    base: base.map(([d, lots, x, b]) => ({ client, name, dist: DIST[d][0], days: Math.max(...lots.map((l) => l[1])), inv: sum(lots, nav), mv: sum(lots, () => nav(0)), x, b, product: 'Mutual Funds' })),
    fund: side((_at, day) => nav(day), nav), bench: side((at, day) => (nav(at) / benchNav(at)) * benchNav(day), benchNav),
  };
}

/** The book. The option or plan a client sold stands before the one it holds, as a report in date order writes it. */
function parts() {
  return {
    soldIdcw: sold(P, FUND.flexiIdcw, 'alpha', 5e6, 2555, 1825, -10, 9),
    soldRegular: sold(P, FUND.liquid, 'alpha', 3e6, 1460, 1095, 5, 6),
    flexi: held(P, FUND.flexi, 'alpha', 1e7, 14, 11),
    soldGamma: sold(P, FUND.mid, 'gamma', 2e6, 1825, 1095, 10, 8),
    midAlpha: held(P, FUND.mid, 'alpha', 1.2e7, 18, 12),
    midBeta: held(P, FUND.mid, 'beta', 0.8e7, 6, 9),
    debt: held(P, FUND.debt, 'beta', 1.5e7, 8, 7, { fileName: FUND.debtInFile }),
    liquidDirect: held(P, FUND.liquidDirect, 'alpha', 1e6, 6.5, 6, { flows: false }),
    soldGrowth: sold(Q, FUND.flexi, 'beta', 2e6, 1460, 730, 20, 10),
    idcw: held(Q, FUND.flexiIdcw, 'beta', 0.9e7, 10, 11.5),
    liquid: held(Q, FUND.liquid, 'beta', 0.4e7, 6, 6.2),
  };
}
const join = (ps) => ({ base: ps.flatMap((p) => p.base), fund: ps.flatMap((p) => p.fund), bench: ps.flatMap((p) => p.bench) });
const book = (change) => { const p = parts(); if (change) change(p); return join(Object.values(p)); };
/** The rate a total of rows bought HELD days before the closing day must show, in percent: k = 'mv' or the benchmark's end value. */
const pooled = (rows, end) => ((rows.reduce((s, r) => s + end(r), 0) / rows.reduce((s, r) => s + r.inv, 0)) ** (365 / HELD) - 1) * 100;

const sheetRow = (r) => { const k = kind(r.name), o = B.sheetRow({ ...r, date: B.dmy(r.days) }); o[3] = r.name.split(' ')[0] + ' Mutual Fund'; o[5] = k[1]; o[6] = k[0]; o[7] = r.product; o[8] = r.dist; o[9] = r.inv / PRICE; return o; };
const HEAD = ['CLIENT', 'ACCOUNT', 'INSTRUMENT', 'FOLIO_NO', 'AMOUNT (₹) ', 'PRICE (₹) ', 'TRXN_DATE', 'TRANSACTIONTYPE', 'CATEGORY', 'ASSET', 'PRODUCT', 'DISTRIBUTOR', 'TYPE'];
const BENCH_HEAD = HEAD.map((h) => (h === 'AMOUNT (₹) ' ? 'BM_AMOUNT (₹) ' : h)).concat(['INDEXNAME']);
const flowRow = (t, date) => { const k = kind(t.name); return [t.client, t.client, t.name, 'SAMPLE-1', t.a, t.price ?? null, date(t.d), t.type, k[1], k[0], 'Mutual Funds', t.dist, t.row]; };

/** The two workbooks as the page's uploads give them. o.drop: a header the report does not have ('DISTRIBUTOR', 'TYPE'); o.dropBench: the
 *  same on the benchmark sheet only; o.shift: the report's closing day, in days after the base file's. */
function files(XLSX, b, o) {
  o = o || {};
  const date = (d) => ON - (o.shift && d === 0 ? -o.shift : d) + 25569, col = HEAD.indexOf('TRXN_DATE');
  const sheet = (head, rows, drop) => {
    const at = drop ? head.indexOf(drop) : -1, cut = (r) => (at < 0 ? r : r.filter((_c, i) => i !== at));
    const ws = XLSX.utils.aoa_to_sheet([cut(head)].concat(rows.map(cut))), c = at >= 0 && at < col ? col - 1 : col;
    rows.forEach((_r, i) => { const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c })]; if (cell) cell.z = 'dd-mmm-yyyy'; });
    return ws;
  };
  const write = (wb) => new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  const base = XLSX.utils.book_new(), irr = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(base, XLSX.utils.aoa_to_sheet([B.HEADERS].concat(b.base.map(sheetRow))), 'Base File');
  XLSX.utils.book_append_sheet(irr, sheet(HEAD, b.fund.map((t) => flowRow(t, date)), o.drop), 'SI Xirr');
  XLSX.utils.book_append_sheet(irr, sheet(BENCH_HEAD, b.bench.map((t) => flowRow(t, date).concat(['Sample Index'])), o.dropBench || o.drop), 'SI Bmxirr');
  return { base: write(base), irr: write(irr) };
}
module.exports = { AS_ON: B.AS_ON, ON, HELD, P, Q, FUND, DIST, grow, nav, flow, held, sold, byUnits, parts, join, book, pooled, files };
