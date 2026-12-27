/* ============================================================================
   2026-12-27 - W-264 (CR-0040, items 2 and 3).

   - A gold or silver holding belongs to neither the equity nor the debt sleeve.
     It stays in the list of what is left out, marked, so that the coverage of a
     sleeve is not measured over it (app/src/insights/legacy-adapter.ts
     coverageOf), as on the new dashboard.
   - The debt look-through keeps the share of every rating label beside its
     groups, so that the CIO pages read the high-grade share of the credit by
     the house rating map, as on the new dashboard.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w264-3-commodity-and-ratings.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0040 (items 2 and 3): gold and silver in neither sleeve, and every rating label kept", [
  { label: "engine: a commodity holding is marked in the equity list",
    from: "        eqExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why}); }",
    to: "        eqExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why, commodity:!!h.ltCommodity}); }" },
  { label: "engine: a commodity holding is marked in the debt list",
    from: "        dbExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why}); }",
    to: "        dbExcl.push({name:h.name, pcls:(h.directEquity?\"Direct Equity\":(h.pcls||\"MF\")), product:h.product||'', cmv:h.cmvCr, reason:why, commodity:!!h.ltCommodity}); }" },
  { label: "engine: the share of every rating label",
    from: "notIssuers: pctMap(_notIssuers,_issExp) },   /* CR-0019, CR-0040 */",
    to: "notIssuers: pctMap(_notIssuers,_issExp), ratings: pctMap(db_rating,db_exp) },   /* CR-0019, CR-0040 */" },
]);
