/* ============================================================================
   CR-0046 (KI-587) - the AI Analyst's "Expected effect" on a fund house takes
   off the amount the plan cuts, over the mutual fund book.

   Known answers, worked here from the base-file rows of the synthetic sample
   books (tools/make-sample-base.js) and each line's target weight: a house's share is
   its value over the mutual fund book; after the action it is that share less
   the amount cut over the same book: what brings a partial cut to its target
   weight, or the whole holding of an exit. So a partial cut leaves the part that is
   kept in the house's share. The model's own fund-house rows and book are read
   for the base only.

     node tools/regression/CR-0046-expected-effect.js
   ========================================================================== */
'use strict';
const host = require('../engine-host.js');
const { build, buildFamilyB } = require('../make-sample-base.js');

const H = host.load();
const { XLSX, E, REF } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };

const count = { 'Partial Rebalance': 0, Exit: 0 };
[['family A', build], ['family B', buildFamilyB]].forEach(function (x) {
  const wb = XLSX.read(x[1](H).baseBuf, { type: 'buffer', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  const model = E.computeReview(rows, REF, { familyName: 'Synthetic', asOnDate: '31 Jul 2026' });
  const plan = E.aiaCompute(model, REF, {});
  const book = model.holdings.filter(h => h.mfBook).reduce((t, h) => t + h.cmvCr, 0);
  plan.recs.forEach(function (r) {
    const line = r.rationale.filter(o => o.kind === 'improvement')[0];
    const m = line && /AMC concentration ([\d.]+)% → ([\d.]+)%/.exec(line.text);
    if (!m) return;
    count[r.action]++;
    const want = Math.max(0, Number(m[1]) - (r.action === 'Exit' ? r.cmv : r.cmv - r.targetWt / 100 * model.totalCMV) / book * 100);
    ok(Math.abs(Number(m[2]) - want) <= 0.0051 / book * 100 + 0.0101,   /* a line's value reads at 0.01 Cr */
       x[0] + ', ' + r.action + ' of ' + r.name + ': ' + m[1] + '% to ' + m[2] + '%, by hand ' + want.toFixed(2) + '%');
  });
});
ok(count['Partial Rebalance'] > 0, 'partial cuts are among them (' + count['Partial Rebalance'] + ', exits ' + count.Exit + ')');
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
