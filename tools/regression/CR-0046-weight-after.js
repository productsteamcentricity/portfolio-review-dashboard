/* ============================================================================
   CR-0046 (KI-588) - the AI Analyst's "Expected effect" on a holding's weight
   is the weight the plan's own amount leaves.

   Known answers, worked here from each line's value, its release and the
   portfolio's total: the weight after is (value - release) / total. The page
   keeps a release at 0.01 Cr, so a figure may stand that amount over the total
   away. After a partial cut it is also the target the sentence's head states;
   after an exit it is nothing. The books are the synthetic samples.

     node tools/regression/CR-0046-weight-after.js
   ========================================================================== */
'use strict';
const host = require('../engine-host.js');
const { build, buildFamilyB } = require('../make-sample-base.js');

const H = host.load();
const { XLSX, E, REF } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };

const targets = new Set();
let lines = 0;
[['family A', build], ['family B', buildFamilyB]].forEach(function (x) {
  const wb = XLSX.read(x[1](H).baseBuf, { type: 'buffer', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  const model = E.computeReview(rows, REF, { familyName: 'Synthetic', asOnDate: '31 Jul 2026' });
  const plan = E.aiaCompute(model, REF, {});
  const total = model.totalCMV;
  plan.recs.forEach(function (r) {
    const line = r.rationale.filter(o => o.kind === 'improvement')[0];
    const m = line && /weight ([\d.]+)% → ([\d.]+)%/.exec(line.text);
    if (!m) return;
    lines++;
    const want = (r.cmv - r.release) / total * 100;
    ok(Math.abs(Number(m[2]) - want) <= 0.0101 / total * 100 + 0.0051,
       x[0] + ', ' + r.action + ' of ' + r.name + ': ' + m[1] + '% to ' + m[2] + '%, by hand ' + want.toFixed(2) + '%');
    const head = /to ([\d.]+)% of the portfolio\)/.exec(r.rationale[0].text);
    if (r.action === 'Partial Rebalance') { targets.add(r.targetWt); ok(!!head && head[1] === m[2], '  the same figure as the head of the sentence (' + (head && head[1]) + '%)'); }
    else ok(m[2] === '0.00', '  nothing is left after an exit');
  });
});
ok(lines > 0 && [...targets].some(t => t < 10), lines + ' lines read; targets ' + [...targets].sort().join(', ') + ', one under the 10% cap among them');
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
