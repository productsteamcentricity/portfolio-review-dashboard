/* ============================================================================
   2026-12-31 - W-318 (CR-0085), after its financial review: one note under a client's holdings said too much.

   "† XIRR/BMXIRR of the holdings with transactions only: Equity on 93% of its value" also stood on a row whose BMXIRR is an
   average (w), in which other holdings count too. Such a row's share is now said of the XIRR alone: "Equity XIRR on 93% of its
   value". The average's own share stands in the note on the averages, as before.

   Words only: no figure moves. Anchored, exactly once; a second run writes nothing.

     node tools/patches/2026-12-31-w318-w2-part-note-side.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-318 (CR-0085): the share of a calculated XIRR beside an averaged BMXIRR', [
  { label: 'engine: the side a share is of',
    from: 'if(_xp!=null) _sv.push(lab+" on "+_xp+" of its value"+', to: 'if(_xp!=null) _sv.push(lab+(s.bavg?" XIRR":"")+" on "+_xp+" of its value"+' },
]);
