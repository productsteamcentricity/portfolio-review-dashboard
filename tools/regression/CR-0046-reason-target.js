/* ============================================================================
   CR-0046 (KI-589) - the AI Analyst's reason beside a cut names the limit the
   plan applied: the target weight its composite score sets (70 and above: the
   10% cap; 50 to 70: 6%; below 50: 3%), or the 10% cap itself.

   Known answers from each line's own composite and action, over the synthetic
   samples. The signal and the rationale carry the same words.

     node tools/regression/CR-0046-reason-target.js
   ========================================================================== */
'use strict';
const host = require('../engine-host.js');
const { build, buildFamilyB } = require('../make-sample-base.js');

const H = host.load();
const { XLSX, E, REF } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };

let score = 0, cap = 0;
[['family A', build], ['family B', buildFamilyB]].forEach(function (x) {
  const wb = XLSX.read(x[1](H).baseBuf, { type: 'buffer', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  const plan = E.aiaCompute(E.computeReview(rows, REF, { familyName: 'Synthetic', asOnDate: '31 Jul 2026' }), REF, {});
  plan.recs.forEach(function (r) {
    if (r.action !== 'Partial Rebalance' || !(r.wt > 10)) return;
    const said = r.signals.filter(s => s.id === 'impact')[0].text;
    const own = r.composite == null || r.composite >= 70 || r.targetWt === 10 ? null : r.composite >= 50 ? 6 : 3;
    const want = 'brings the holding from ' + r.wt.toFixed(2) + '% ' + (own ? 'to the ' + own + '% target weight set by its composite score' : 'back to the 10% cap');
    if (own) score++; else cap++;
    ok(said.indexOf(want) >= 0 && (!own || said.indexOf('10% cap') < 0), x[0] + ', ' + r.name + ', cut to ' + r.targetWt + '%: "' + want + '"');
    ok(!own || own === r.targetWt, '  the limit named is the plan\'s target');
    ok(r.rationale.some(o => o.id === 'impact' && o.text === said), '  the same words in the rationale');
  });
});
ok(score > 0 && cap > 0, score + ' cuts to a target of the composite score, ' + cap + ' to the cap');
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
