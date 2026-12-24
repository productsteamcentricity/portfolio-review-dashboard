/* ============================================================================
   2026-12-24 — CR-0028 round 4 (W-246; review V-217 of round 6; D277, the
   Moderator's decision of 24 Dec 2026), on the three CR-0028 scripts before it.

   The two SWOT sentences that rank the asset sleeves by XIRR (the standout
   performer; the largest sleeve that caps upside) are stated only when the
   sleeves with the figures they compare (XIRR and BMXIRR for the first, XIRR
   for the second) hold at least 90% of the scope's market value: the owner's
   90% cover rule, in whole paisa, so exactly 90% counts. Below that neither
   is printed; above it their words and figures are as before. The new
   dashboard does the same (app/src/observations/swot.ts, sleevesRankable).

   Anchors are taken byte for byte from the page's blocks, each exactly once; a
   second run writes nothing. Pinned by tools/regression/CR-0028-sleeve-xirr.js
   and tests/parity/swot-sleeve-cover.parity.test.ts.

     node tools/patches/2026-12-24-cr0028-sleeve-xirr-round4.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const edits = [
  { label: 'engine: the 90% cover test of the sleeve sentences',
    from: '    function sleeveXirr(hs){\n',
    to: "    /* CR-0028 round 4 (D277): a sentence that ranks the asset sleeves is stated only when the sleeves with the figures it\n" +
        "       compares hold at least 90% of the scope's market value (whole paisa; `without` = the values of the sleeves with none) */\n" +
        '    function sleevesRankable(without,totalCr){ return without.reduce(function(s,v){ return s+Math.abs(sleevePaisa(v)); },0)*10<=sleevePaisa(totalCr); }\n' +
        '    function sleeveXirr(hs){\n' },
  { label: 'SWOT: the standout sleeve, the sleeves without an XIRR and a BMXIRR',
    from: 'var _bestS=null; Object.keys(_slvS).forEach(function(a){ var g=_slvS[a], s=sleeveXirr(g.hs); if(s.f==null||s.b==null) return;',
    to: 'var _bestS=null, _noS=[]; Object.keys(_slvS).forEach(function(a){ var g=_slvS[a], s=sleeveXirr(g.hs); if(s.f==null||s.b==null){ _noS.push(g.cmv); return; }' },
  { label: 'SWOT: the standout sleeve, stated at 90% cover or more',
    from: '      if (_bestS){\n',
    to: '      if (_bestS && sleevesRankable(_noS,totalCMV)){   /* round 4 (D277) */\n' },
  { label: 'SWOT: the sleeve that caps upside, stated at 90% cover or more',
    from: 'var s=sleeveXirr(_sg[a].hs); if(s.f!=null) _slv[a]={xirr:s.f*100,w:_sg[a].cmv/totalCMV*100,cov:s.cov}; });\n      var _ks=Object.keys(_slv); if(_ks.length<2) return;\n',
    to: 'var s=sleeveXirr(_sg[a].hs); if(s.f!=null) _slv[a]={xirr:s.f*100,w:_sg[a].cmv/totalCMV*100,cov:s.cov}; else _noO.push(_sg[a].cmv); });\n      var _ks=Object.keys(_slv); if(_ks.length<2 || !sleevesRankable(_noO,totalCMV)) return;   /* round 4 (D277) */\n' },
  { label: 'SWOT: the sleeves without an XIRR',
    from: '      var _slv={}, _sg={}; rows.forEach(',
    to: '      var _slv={}, _noO=[], _sg={}; rows.forEach(' },
];

applyPatch('2026-12-24 CR-0028 round 4: the SWOT sleeve sentences at 90% cover', edits);
