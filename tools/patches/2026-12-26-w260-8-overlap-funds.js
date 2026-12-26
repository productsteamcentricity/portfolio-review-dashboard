/* ============================================================================
   2026-12-26 - W-260 (CR-0036 item 11): one basis for fund pairs.

   The funds compared in pairs are the funds with a company list, without
   hybrid funds (a hybrid's weights are of its whole fund, debt included) and
   without PMS and AIF strategies. The overlap matrix opens with these funds
   ticked (every fund stays in the list and can be ticked; every fund is
   ticked when fewer than two are compared), and the two overlap sentences of
   the observations read the pairs of the funds it opens with. The CIO pages count the same pairs. The
   new dashboard: app/src/engine/overlap.ts comparedFunds and tickedFunds.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-8-overlap-funds.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-260 (CR-0036 item 11): one basis for fund pairs', [
  { label: 'engine block: a fund entry says whether it is compared in pairs',
    from: '      var _ovEntry={key:key,label:label,w:wmap,asset:h.asset||"",product:h.product||"",category:h.category||"",clients:[_ovCl],distributors:[_ovDs]};',
    to: [
      '      /* CR-0036 (item 11): a hybrid fund (routed to both sleeves, or its record has both) and a PMS or AIF strategy are not compared in pairs */',
      '      var _ovRec=h.eqKey?null:HY[h.hyKey];',
      '      var _ovHyb=!!(_ovRec&&_ovRec.eq&&_ovRec.db)||(h.anAsset==="hybrid"&&!h.directEquity);',
      '      var _ovStr=h.perfSrc==="PMS"||h.perfSrc==="AIF"||/\\bpms\\b|portfolio management|\\baif\\b|alternative/i.test(h.product||"");',
      '      var _ovEntry={key:key,label:label,w:wmap,asset:h.asset||"",product:h.product||"",category:h.category||"",clients:[_ovCl],distributors:[_ovDs],compared:!_ovHyb&&!_ovStr};',
    ].join('\n') },
  { label: 'engine block: the overlap model names the funds the matrix opens with',
    from: '    var overlap={eligible: ovFunds.length>=2, funds: ovFunds.map(function(f){return f.label;}), meta:',
    to: '    var overlap={eligible: ovFunds.length>=2, funds: ovFunds.map(function(f){return f.label;}), open: ovFunds.map(function(f,i,a){return f.compared||a.filter(function(x){return x.compared;}).length<2;}), meta:' },
  { label: 'engine block: the elevated overlap sentence reads the funds compared',
    from: 'for(var oj=oi+1;oj<overlap.matrix.length;oj++){ if(overlap.matrix[oi][oj]>40) hiPairs.push(',
    to: 'for(var oj=oi+1;oj<overlap.matrix.length;oj++){ if(overlap.open[oi]&&overlap.open[oj]&&overlap.matrix[oi][oj]>40) hiPairs.push(' },
  { label: 'exporters: the highest overlap sentence reads the funds compared',
    from: 'for(var j=i+1;j<ov.matrix.length;j++){ if(ov.matrix[i][j]>mx){mx=ov.matrix[i][j];pa=[ov.funds[i],ov.funds[j]];} }',
    to: 'for(var j=i+1;j<ov.matrix.length;j++){ if((!ov.open||(ov.open[i]&&ov.open[j]))&&ov.matrix[i][j]>mx){mx=ov.matrix[i][j];pa=[ov.funds[i],ov.funds[j]];} }' },
  { label: 'exporters: the matrix slide opens as the tab does',
    from: 'if(typeof ovSel==="undefined"||!ovSel||ovSel.length!==__ob.funds.length) ovSel=__ob.funds.map(function(){return true;});',
    to: 'if(typeof ovSel==="undefined"||!ovSel||ovSel.length!==__ob.funds.length) ovSel=__ob.open.slice();' },
  { label: 'exporters: the matrix slide after rebalancing opens as its panel does',
    from: "ovSelPost.length!==_pov.funds.length) ovSelPost=_pov.funds.map(function(){return true;});",
    to: "ovSelPost.length!==_pov.funds.length) ovSelPost=_pov.open.slice();" },
  { label: 'page script: the panel opens with the funds compared',
    from: '    if(!st.sel || st.sel.length!==ov.funds.length) st.sel=ov.funds.map(function(){return true;});',
    to: '    if(!st.sel || st.sel.length!==ov.funds.length) st.sel=ov.open.slice();' },
]);
