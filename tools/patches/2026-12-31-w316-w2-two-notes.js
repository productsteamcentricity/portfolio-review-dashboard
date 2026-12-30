/* ============================================================================
   2026-12-31 - W-316 (CR-0085), after its financial review: two notes under a client's holdings said what is not so.

   1. With a cash flow report, "its transactions' where they give one, else the base file's XIRR": a holding the report has, whose
      transactions give no rate, is left out of the average; the base file's figure does not stand in for it.
   2. "no holding on it has an XIRR": also said where one has, but on a market value of zero or less, which has no weight.

   Words only: no figure moves. Anchored, each exactly once; a second run writes nothing.

     node tools/patches/2026-12-31-w316-w2-two-notes.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-316 (CR-0085): two notes on the averaged totals', [
  { label: 'engine: what a holding counts with, with a report',
    from: 'its transactions\' where they give one, else the base file\'s XIRR":"the base file\'s XIRR")+"; BMXIRR the same way."',
    to: 'its transactions\' where the report has them, else the base file\'s XIRR; a holding whose transactions give none is left out":"the base file\'s XIRR")+"; BMXIRR the same way."' },
  { label: 'engine: why a total has no average',
    from: 'var t="no holding on it has "+what;', to: 'var t="no holding on it with a market value above zero has "+what;' },
]);
