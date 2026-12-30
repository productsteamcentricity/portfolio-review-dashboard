/* CR-0085: what the asset, product and Grand Total rows of a client's holdings must show where the transactions give them no figure, worked
   from the rows printed under them, as a reader would with a calculator, apart from the page's own code:
   sum(XIRR x market value) / sum(market value) over the rows with an XIRR, the BMXIRR over the rows with one.
   rows: a client's rows of the current dashboard ({level, cmv, xirr, bmxirr, mark}). Returns, row for row, null for a holding, else
   {x, b, xc, bc, n, marked}: the two averages in percent, the share of the value each stands on, the rows under it, and whether one of them is
   itself calculated from several rows of the base file ((a) or (c)), which a total counts by the file's rows and not by the figure printed. */
'use strict';
const DEPTH = { grand: 0, asset: 1, product: 2, item: 3 };
function averages(rows) {
  return rows.map((r, i) => {
    if (r.level === 'item') return null;
    let under = rows.slice(i + 1);
    const end = under.findIndex((x) => DEPTH[x.level] <= DEPTH[r.level]);
    if (end >= 0) under = under.slice(0, end);
    if (r.level === 'grand') under = rows;
    under = under.filter((x) => x.level === 'item');
    const all = under.reduce((s, x) => s + Math.abs(x.cmv), 0);
    const side = (k) => { const has = under.filter((x) => x[k] != null && x.cmv > 0), v = has.reduce((s, x) => s + x.cmv, 0); return v > 0 ? [has.reduce((s, x) => s + x[k] * x.cmv, 0) / v, v / all] : [null, 0]; };
    const [x, xc] = side('xirr'), [b, bc] = side('bmxirr');
    return { x, b, xc, bc, n: under.length, marked: under.some((u) => !!u.mark) };
  });
}
module.exports = { averages };
