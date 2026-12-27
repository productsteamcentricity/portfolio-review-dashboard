/* ============================================================================
   2026-12-27 - W-264 (CR-0040, item 2).

   - A gold or silver holding belongs to neither the equity nor the debt sleeve.
     It stays in the list of what is left out, marked, so that the coverage of a
     sleeve is not measured over it (app/src/insights/legacy-adapter.ts
     coverageOf), as on the new dashboard.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w264-3-commodity.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0040 (item 2): gold and silver in neither sleeve", [
  { label: "engine: a commodity holding is marked in the equity list",
    from: "        eqExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why}); }",
    to: "        eqExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why, commodity:!!h.ltCommodity}); }" },
  { label: "engine: a commodity holding is marked in the debt list",
    from: "        dbExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why}); }",
    to: "        dbExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why, commodity:!!h.ltCommodity}); }" },
]);
