/* ============================================================================
   CR-0021: the current page's records for every spelling of the union
   measurement, through the page's own routes: Regular (MF_PERF), the Direct
   plan (DIRECT_OWN where the page has it), SIF, the look-through block of the
   scheme's own asset class (equity, debt or hybrid, as a base file tags it;
   gold and silver funds have none, as on the page), the risk table
   (MFA_GATE.riskMatcher), the expense ratio (erKey of the Regular record) and
   the fund managers (keyed by it).

   node tools/cr0021-union/page.js <root> <spellings.json> <out.json>
   <root> is a checkout whose index.html is measured (main for "before").
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

function run(root, spellings) {
  const { load } = require(path.resolve(root, 'tools', 'engine-host.js'));
  const { E, REF } = load();
  return runLoaded(E, REF, global, spellings);
}

/* the same over an engine already loaded (tools/regression/CR-0021-index-number-names.js) */
function runLoaded(E, REF, W, spellings) {
  const byClass = (blk) => Object.keys(blk || {}).filter((k) => { const e = blk[k]; const pc = e && typeof e.pcls === 'string' ? e.pcls : ''; return pc !== 'PMS' && pc !== 'AIF'; });
  const U = { R: Object.keys(REF.MF_PERF), SIF: Object.keys(REF.SIF_PERF || {}) };
  const LT = { EQ: byClass(REF.EQUITY_ANALYTICS), DB: byClass(REF.DEBT_ANALYTICS), HY: byClass(REF.HYBRID_ANALYTICS) };
  const LTC = { EQ: {}, DB: {}, HY: {} };
  const OL = W.OWN_LOOKTHROUGH || null, LTX = {};
  const SRC_BLOCK = { EQUITY_ANALYTICS: 'EQ', DEBT_ANALYTICS: 'DB', HYBRID_ANALYTICS: 'HY' };
  const blockOfType = (t) => (t === 'debt' ? 'DB' : t === 'hybrid' ? 'HY' : 'EQ');
  const blockOf = (o, reg) => {
    if (/\b(gold|silver)\b/i.test(o.name)) return null;
    if (o.u && SRC_BLOCK[o.u]) return SRC_BLOCK[o.u];
    const own = o.src ? (REF.MF_PERF[o.src] || REF.MF_PERF_DIRECT[o.src]) : null;   /* the scheme's own class, as a base file tags it */
    if (own) return blockOfType(own.type);
    return reg && REF.MF_PERF[reg] ? blockOfType(REF.MF_PERF[reg].type) : null;
  };
  const C = {}; for (const u in U) C[u] = {};
  const MFD = Object.keys(REF.MF_PERF_DIRECT), cD = {}, cD2 = {};
  const DO = W.DIRECT_OWN;
  const RM = W.MFA_GATE && W.MFA_GATE.riskMatcher ? W.MFA_GATE.riskMatcher(REF.MF_RISK, REF.MF_PERF) : null;
  const ER = W.MF_ER_TABLE || {}, MGR = REF.FUND_MGR || {};
  const ertNorm = (k) => k.replace(/Fund of Funds/gi, 'FoF').replace(/Fund of Fund/gi, 'FoF');
  const strip = (k) => String(k).replace(/\s*\((?:G|B|D|IDCW[^)]*|MD|QD|HD|AD|DD|WD|FN|Growth|Bonus|Div(?:idend)?|Payout|Reinv[^)]*)\)\s*$/i, '').trim().toLowerCase();
  const erBase = {}; Object.keys(ER).forEach((k) => { const b = strip(k); if (!b) return; if (!erBase[b] || /\(g\)\s*$/i.test(k)) erBase[b] = k; });
  const erKey = (k) => { if (!k) return null; if (ER[k]) return k; if (ER[ertNorm(k)]) return ertNorm(k); const b = strip(ertNorm(k)); return (b && erBase[b]) || null; };
  const res = {};
  for (const o of spellings) {
    const n = o.name, r = {};
    for (const u in U) r[u] = E.matchInstrument(n, '', U[u], C[u]);
    if (r.R) {
      if (DO) { r.D = DO.key(n, r.R, MFD, cD2, U.R); if (!r.D && (DO.singlePlanFor ? DO.singlePlanFor(n, r.R) : DO.singlePlan(r.R))) r.D = r.R; }
      else r.D = E.matchInstrument(n, '', MFD, cD);
    } else r.D = DO ? DO.key(n, null, MFD, cD2, U.R) : null;
    const lb = blockOf(o, r.R);
    /* CR-0023: the page's own-scheme rule where the page has it (window.OWN_LOOKTHROUGH), else its name match */
    if (lb) { const k0 = E.matchInstrument(n, '', LT[lb], LTC[lb]); r[lb] = OL ? OL.key(LTX[lb] || (LTX[lb] = OL.index(LT[lb], U.R)), n, k0, r.R) : k0; }
    r.RISK = RM ? RM.keyOfHolding({ name: n, perfSrc: r.R ? 'MF' : null, perfKey: r.R }) : null;
    r.ER = erKey(r.R);
    r.MGR = r.R && MGR[r.R] ? r.R : null;
    res[n] = r;
  }
  return res;
}

module.exports = { run, runLoaded };

if (require.main === module) {
  const [root, inp, out] = process.argv.slice(2);
  if (!root || !inp || !out) { console.error('usage: node tools/cr0021-union/page.js <root> <spellings.json> <out.json>'); process.exit(2); }
  const t0 = Date.now();
  const res = run(root, JSON.parse(fs.readFileSync(inp, 'utf8')));
  fs.writeFileSync(out, JSON.stringify(res));
  console.log('page', Object.keys(res).length, 'spellings', ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
