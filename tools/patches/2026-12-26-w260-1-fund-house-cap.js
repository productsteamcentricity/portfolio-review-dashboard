/* ============================================================================
   2026-12-26 - W-260 (CR-0036 item 1): one fund house cap.

   One value, 20% of the mutual-fund book (FUND_HOUSE_CAP_PCT in the engine
   block, exported as ENGINE.aiaAmcCap), read by the AMC tab, slide and
   sheet, the Current Portfolio sentences, the AI Analyst, and the IPS
   section's "Single AMC exposure" row, whose band is now 0-20% for every
   profile. A share is judged at four decimals of a percentage point, on the
   cap inside (the rule of the IPS share rows, CR-0033).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-1-fund-house-cap.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 (CR-0036 item 1): one fund house cap", [
  { label: "engine block: /* CR-0036: the one fund house cap (percent of the mutual-fund book), read by th",
    from: [
      "    {label:'Value',                     re:/^value(\\s*fund)?s?$/i,                                         bench:['Nifty 500 - TRI']}",
      "  ];",
    ].join('\n'),
    to: [
      "    {label:'Value',                     re:/^value(\\s*fund)?s?$/i,                                         bench:['Nifty 500 - TRI']}",
      "  ];",
      "  /* CR-0036: the one fund house cap (percent of the mutual-fund book), read by the AMC tab, slide and sheet, the IPS row, the CIO",
      "     pages and the AI Analyst. A share is judged as every share against a limit (CR-0033): at four decimals of a percentage",
      "     point, on the cap is inside. The new dashboard's app/src/config/fund-house-cap.ts is the same value and rule. */",
      "  var FUND_HOUSE_CAP_PCT=20;",
      "  function aboveHouseCap(pct){ var y=Math.abs(pct)*1e4; return (pct<0?-1:1)*Math.round(y+1e-7*Math.max(1,y))/1e4>FUND_HOUSE_CAP_PCT; }",
      "  /* a share beside the cap: two decimals, and four when it is above the cap and two would print it as the cap */",
      "  function houseShareText(pct){ return pct.toFixed(aboveHouseCap(pct)&&Number(pct.toFixed(2))<=FUND_HOUSE_CAP_PCT?4:2)+'%'; }",
    ].join('\n') },
  { label: "engine block: return {amc:amcName[a],key:a,cmv:amcMap[a],pct:pct,breach:aboveHouseCap(pct)};",
    from: [
      "      return {amc:amcName[a],key:a,cmv:amcMap[a],pct:pct,breach:pct>20.0};",
    ].join('\n'),
    to: [
      "      return {amc:amcName[a],key:a,cmv:amcMap[a],pct:pct,breach:aboveHouseCap(pct)};",
    ].join('\n') },
  { label: "engine block: stay within the cap even if it held every holding with no AMC (aboveHouseCap, on",
    from: [
      "         stay within the 20% cap even if it held every holding with no AMC (a breach is above",
      "         20.0%, on the same CMV arithmetic); only then is the book called well diversified */",
    ].join('\n'),
    to: [
      "         stay within the cap even if it held every holding with no AMC (aboveHouseCap, on the same",
      "         CMV arithmetic); only then is the book called well diversified */",
    ].join('\n') },
  { label: "engine block: capSafe: mfTotal ? !aboveHouseCap(((amcRows.length ? amcRows[0].cmv : 0) + ngCmv",
    from: [
      "        capSafe: mfTotal ? (((amcRows.length ? amcRows[0].cmv : 0) + ngCmv)/mfTotal*100 <= 20.0) : false,",
    ].join('\n'),
    to: [
      "        capSafe: mfTotal ? !aboveHouseCap(((amcRows.length ? amcRows[0].cmv : 0) + ngCmv)/mfTotal*100) : false,",
    ].join('\n') },
  { label: "engine block: \" shown separately, outside every fund house's \"+FUND_HOUSE_CAP_PCT+\"% cap, and ",
    from: [
      "          \" shown separately, outside every fund house's 20% cap, and counted in no house's share.\" };",
    ].join('\n'),
    to: [
      "          \" shown separately, outside every fund house's \"+FUND_HOUSE_CAP_PCT+\"% cap, and counted in no house's share.\" };",
    ].join('\n') },
  { label: "engine block: CP.amcAllocation.push(amcBreaches.map(function(b){return b.amc+\" (\"+houseShareTe",
    from: [
      "      CP.amcAllocation.push(amcBreaches.map(function(b){return b.amc+\" (\"+pct2(b.pct)+\")\";}).join(\" and \")+\" breach\"+(amcBreaches.length>1?\"\":\"es\")+\" Centricity's 20% per-AMC cap of the mutual-fund book.\"+(_ngCP?\" \"+_ngSay:\"\"));   /* OD-34: the share with no AMC */",
    ].join('\n'),
    to: [
      "      CP.amcAllocation.push(amcBreaches.map(function(b){return b.amc+\" (\"+houseShareText(b.pct)+\")\";}).join(\" and \")+\" breach\"+(amcBreaches.length>1?\"\":\"es\")+\" Centricity's \"+FUND_HOUSE_CAP_PCT+\"% per-AMC cap of the mutual-fund book.\"+(_ngCP?\" \"+_ngSay:\"\"));   /* OD-34: the share with no AMC */",
    ].join('\n') },
  { label: "engine block: CP.amcAllocation.push(\"Trimming \"+amcBreaches.map(function(b){return b.amc;}).jo",
    from: [
      "        CP.amcAllocation.push(\"Trimming \"+amcBreaches.map(function(b){return b.amc;}).join(\" and \")+\" back toward the 20% cap and redeploying into other quality houses already held (\"+_destCP.join(\", \")+\") would reduce house-level concentration without disturbing the asset mix.\");",
    ].join('\n'),
    to: [
      "        CP.amcAllocation.push(\"Trimming \"+amcBreaches.map(function(b){return b.amc;}).join(\" and \")+\" back toward the \"+FUND_HOUSE_CAP_PCT+\"% cap and redeploying into other quality houses already held (\"+_destCP.join(\", \")+\") would reduce house-level concentration without disturbing the asset mix.\");",
    ].join('\n') },
  { label: "engine block: CP.amcAllocation.push(\"No single fund house exceeds Centricity's \"+FUND_HOUSE_CA",
    from: [
      "      CP.amcAllocation.push(\"No single fund house exceeds Centricity's 20% per-AMC cap (largest is \"+amcRows[0].amc+\" at \"+pct2(amcRows[0].pct)+\"), indicating well-diversified AMC exposure across the mutual-fund book.\");",
    ].join('\n'),
    to: [
      "      CP.amcAllocation.push(\"No single fund house exceeds Centricity's \"+FUND_HOUSE_CAP_PCT+\"% per-AMC cap (largest is \"+amcRows[0].amc+\" at \"+pct2(amcRows[0].pct)+\"), indicating well-diversified AMC exposure across the mutual-fund book.\");",
    ].join('\n') },
  { label: "engine block: CP.amcAllocation.push(\"No named fund house exceeds Centricity's \"+FUND_HOUSE_CAP",
    from: [
      "      CP.amcAllocation.push(\"No named fund house exceeds Centricity's 20% per-AMC cap (largest is \"+amcRows[0].amc+\" at \"+pct2(amcRows[0].pct)+\"). The named houses cover \"+pct2(_ngCP.named)+\" of the mutual-fund book and \"+pct2(_ngCP.pct)+\" (\"+_ngCP.count+\" holding\"+(_ngMany?\"s\":\"\")+\") has no AMC in the base file. \"+",
    ].join('\n'),
    to: [
      "      CP.amcAllocation.push(\"No named fund house exceeds Centricity's \"+FUND_HOUSE_CAP_PCT+\"% per-AMC cap (largest is \"+amcRows[0].amc+\" at \"+pct2(amcRows[0].pct)+\"). The named houses cover \"+pct2(_ngCP.named)+\" of the mutual-fund book and \"+pct2(_ngCP.pct)+\" (\"+_ngCP.count+\" holding\"+(_ngMany?\"s\":\"\")+\") has no AMC in the base file. \"+",
    ].join('\n') },
  { label: "engine block: CP.amcAllocation.push((_ngMany ? \"None of the \"+_ngCP.count+\" mutual-fund holdin",
    from: [
      "      CP.amcAllocation.push((_ngMany ? \"None of the \"+_ngCP.count+\" mutual-fund holdings has an AMC\" : \"The only mutual-fund holding has no AMC\")+\" in the base file (\"+AMC_NOT_GIVEN+\", \"+pct2(_ngCP.pct)+\" of the mutual-fund book), so concentration by fund house cannot be assessed against Centricity's 20% per-AMC cap.\");",
    ].join('\n'),
    to: [
      "      CP.amcAllocation.push((_ngMany ? \"None of the \"+_ngCP.count+\" mutual-fund holdings has an AMC\" : \"The only mutual-fund holding has no AMC\")+\" in the base file (\"+AMC_NOT_GIVEN+\", \"+pct2(_ngCP.pct)+\" of the mutual-fund book), so concentration by fund house cannot be assessed against Centricity's \"+FUND_HOUSE_CAP_PCT+\"% per-AMC cap.\");",
    ].join('\n') },
  { label: "engine block: amc:{rows:amcRows, mfTotal:mfTotal, breaches:amcBreaches, max:amcRows[0]||null, ",
    from: [
      "      amc:{rows:amcRows, mfTotal:mfTotal, breaches:amcBreaches, max:amcRows[0]||null, notGiven:amcNotGiven},   /* OD-34 */",
    ].join('\n'),
    to: [
      "      amc:{rows:amcRows, mfTotal:mfTotal, breaches:amcBreaches, max:amcRows[0]||null, notGiven:amcNotGiven, capPct:FUND_HOUSE_CAP_PCT},   /* OD-34 */",
    ].join('\n') },
  { label: "engine block: var AIA_AMC_CAP = FUND_HOUSE_CAP_PCT; /* CR-0036: the one cap */",
    from: [
      "  var AIA_AMC_CAP = 20;",
    ].join('\n'),
    to: [
      "  var AIA_AMC_CAP = FUND_HOUSE_CAP_PCT;   /* CR-0036: the one cap */",
    ].join('\n') },
  { label: "engine block: if (aboveHouseCap(amcPct)){",
    from: [
      "      if (amcPct > AIA_AMC_CAP){",
    ].join('\n'),
    to: [
      "      if (aboveHouseCap(amcPct)){",
    ].join('\n') },
  { label: "engine block: if (e.amcBefore != null && e.amcAfter != null && it.action !== \"Retain\" && above",
    from: [
      "      if (e.amcBefore != null && e.amcAfter != null && it.action !== \"Retain\" && e.amcBefore > AIA_AMC_CAP)",
    ].join('\n'),
    to: [
      "      if (e.amcBefore != null && e.amcAfter != null && it.action !== \"Retain\" && aboveHouseCap(e.amcBefore))",
    ].join('\n') },
  { label: "engine block: aiaCompute:aiaCompute, aiaWeights:AIA_WEIGHTS, aiaAmcCap:AIA_AMC_CAP, houseShare",
    from: [
      "    aiaCompute:aiaCompute, aiaWeights:AIA_WEIGHTS, aiaAmcCap:AIA_AMC_CAP, aiaOvBands:AIA_OV_BANDS,",
    ].join('\n'),
    to: [
      "    aiaCompute:aiaCompute, aiaWeights:AIA_WEIGHTS, aiaAmcCap:AIA_AMC_CAP, houseShareText:houseShareText, heldDirect:ltDirect, aiaOvBands:AIA_OV_BANDS,",
    ].join('\n') },
  { label: "exporters: if(a.breaches.length) return a.breaches.map(function(b){return b.amc+\" (\"+ENGINE",
    from: [
      "        if(a.breaches.length) return a.breaches.map(function(b){return b.amc+\" (\"+b.pct.toFixed(2)+\"%)\";}).join(\", \")+\" breach\"+(a.breaches.length>1?\"\":\"es\")+\" the 20% per-AMC cap. Trimming toward the cap reduces house-level concentration.\"+(ng?(\" AMC not given: \"+p2(ng.pct)+\"% of the mutual-fund book (\"+ngN+\") has no AMC in the base file.\"):\"\");",
      "        if(!ng) return \"AMC exposure is well diversified. The largest fund house is \"+(mx?mx.amc+\" at \"+mx.pct.toFixed(2)+\"%\":\"\u2014\")+\", within the 20% per-AMC cap.\";",
    ].join('\n'),
    to: [
      "        if(a.breaches.length) return a.breaches.map(function(b){return b.amc+\" (\"+ENGINE.houseShareText(b.pct)+\")\";}).join(\", \")+\" breach\"+(a.breaches.length>1?\"\":\"es\")+\" the \"+ENGINE.aiaAmcCap+\"% per-AMC cap. Trimming toward the cap reduces house-level concentration.\"+(ng?(\" AMC not given: \"+p2(ng.pct)+\"% of the mutual-fund book (\"+ngN+\") has no AMC in the base file.\"):\"\");",
      "        if(!ng) return \"AMC exposure is well diversified. The largest fund house is \"+(mx?mx.amc+\" at \"+mx.pct.toFixed(2)+\"%\":\"\u2014\")+\", within the \"+ENGINE.aiaAmcCap+\"% per-AMC cap.\";",
    ].join('\n') },
  { label: "exporters: if(ng.capSafe) return \"AMC exposure is well diversified. The largest fund house ",
    from: [
      "        if(ng.capSafe) return \"AMC exposure is well diversified. The largest fund house is \"+mx.amc+\" at \"+mx.pct.toFixed(2)+\"%, within the 20% per-AMC cap even if it held all \"+p2(ng.pct)+\"% of the mutual-fund book that has no AMC in the base file (\"+ngN+\").\";",
      "        return \"The largest named fund house is \"+mx.amc+\" at \"+mx.pct.toFixed(2)+\"%, within the 20% per-AMC cap, and the named houses cover \"+p2(ng.named)+\"% of the mutual-fund book. AMC not given: \"+p2(ng.pct)+\"% (\"+ngN+\") has no AMC in the base file, so diversification across fund houses cannot be confirmed.\";",
    ].join('\n'),
    to: [
      "        if(ng.capSafe) return \"AMC exposure is well diversified. The largest fund house is \"+mx.amc+\" at \"+mx.pct.toFixed(2)+\"%, within the \"+ENGINE.aiaAmcCap+\"% per-AMC cap even if it held all \"+p2(ng.pct)+\"% of the mutual-fund book that has no AMC in the base file (\"+ngN+\").\";",
      "        return \"The largest named fund house is \"+mx.amc+\" at \"+mx.pct.toFixed(2)+\"%, within the \"+ENGINE.aiaAmcCap+\"% per-AMC cap, and the named houses cover \"+p2(ng.named)+\"% of the mutual-fund book. AMC not given: \"+p2(ng.pct)+\"% (\"+ngN+\") has no AMC in the base file, so diversification across fund houses cannot be confirmed.\";",
    ].join('\n') },
  { label: "exporters: foot(s, \"Weights normalised to the Mutual Fund book (100%). Per-AMC cap = \"+ENGI",
    from: [
      "      foot(s, \"Weights normalised to the Mutual Fund book (100%). Per-AMC cap = 20.00%; breaches shown in red.\"+((ng&&ng.count)?(\" AMC not given (grey): \"+ng.count+\" mutual-fund holding\"+(ng.count>1?\"s\":\"\")+\" with no AMC in the base file, outside every house's cap.\"):\"\")+\" Portfolio as on \"+model.meta.asOnDate+\".\");   /* OD-34 */",
    ].join('\n'),
    to: [
      "      foot(s, \"Weights normalised to the Mutual Fund book (100%). Per-AMC cap = \"+ENGINE.aiaAmcCap.toFixed(2)+\"%; breaches shown in red.\"+((ng&&ng.count)?(\" AMC not given (grey): \"+ng.count+\" mutual-fund holding\"+(ng.count>1?\"s\":\"\")+\" with no AMC in the base file, outside every house's cap.\"):\"\")+\" Portfolio as on \"+model.meta.asOnDate+\".\");   /* OD-34 */",
    ].join('\n') },
  { label: "exporters: var am=[[\"AMC\",\"% of Mutual Fund Book\",\"CMV (\"+model.unit.lab+\")\",\"Breach (>\"+EN",
    from: [
      "    var am=[[\"AMC\",\"% of Mutual Fund Book\",\"CMV (\"+model.unit.lab+\")\",\"Breach (>20%)\"]];",
    ].join('\n'),
    to: [
      "    var am=[[\"AMC\",\"% of Mutual Fund Book\",\"CMV (\"+model.unit.lab+\")\",\"Breach (>\"+ENGINE.aiaAmcCap+\"%)\"]];",
    ].join('\n') },
  { label: "page script: var note=m.amc.breaches.length? '<span class=\"neg\">Breach: '+m.amc.breaches.map(",
    from: [
      "    var note=m.amc.breaches.length? '<span class=\"neg\">Breach: '+m.amc.breaches.map(function(b){return b.amc+' ('+b.pct.toFixed(2)+'%)';}).join(', ')+' exceed the 20% per-AMC cap.</span>'",
      "      : 'No AMC exceeds the 20% per-AMC cap (largest: '+(m.amc.max?m.amc.max.amc+' at '+m.amc.max.pct.toFixed(2)+'%':'\u2014')+').';",
    ].join('\n'),
    to: [
      "    var note=m.amc.breaches.length? '<span class=\"neg\">Breach: '+m.amc.breaches.map(function(b){return b.amc+' ('+ENGINE.houseShareText(b.pct)+')';}).join(', ')+' exceed the '+ENGINE.aiaAmcCap+'% per-AMC cap.</span>'",
      "      : 'No AMC exceeds the '+ENGINE.aiaAmcCap+'% per-AMC cap (largest: '+(m.amc.max?m.amc.max.amc+' at '+m.amc.max.pct.toFixed(2)+'%':'\u2014')+').';",
    ].join('\n') },
  { label: "page script: s.innerHTML='<div class=\"card\"><h3>AMC Allocation (Across Mutual Fund)</h3><div ",
    from: [
      "    s.innerHTML='<div class=\"card\"><h3>AMC Allocation (Across Mutual Fund)</h3><div class=\"sub\">Weights normalised to the Mutual Fund book (100%). 20% per-AMC cap shown.</div>'+",
    ].join('\n'),
    to: [
      "    s.innerHTML='<div class=\"card\"><h3>AMC Allocation (Across Mutual Fund)</h3><div class=\"sub\">Weights normalised to the Mutual Fund book (100%). '+ENGINE.aiaAmcCap+'% per-AMC cap shown.</div>'+",
    ].join('\n') },
  { label: "page script: var capLine={id:'capLine',afterDraw:function(ch){var x=ch.scales.x.getPixelForVa",
    from: [
      "    var capLine={id:'capLine',afterDraw:function(ch){var x=ch.scales.x.getPixelForValue(20);var ya=ch.scales.y;ctxLine(ch.ctx,x,ya.top,ya.bottom);}};",
    ].join('\n'),
    to: [
      "    var capLine={id:'capLine',afterDraw:function(ch){var x=ch.scales.x.getPixelForValue(ENGINE.aiaAmcCap);var ya=ch.scales.y;ctxLine(ch.ctx,x,ya.top,ya.bottom);}};",
    ].join('\n') },
  { label: "page script: function ctxLine(ctx,x,t,b){ ctx.save();ctx.strokeStyle='#931621';ctx.lineWidth=",
    from: [
      "  function ctxLine(ctx,x,t,b){ ctx.save();ctx.strokeStyle='#931621';ctx.lineWidth=1.5;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,b);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#931621';ctx.font='11px Cambria';ctx.fillText('20% cap',x-22,t-4);ctx.restore(); }",
    ].join('\n'),
    to: [
      "  function ctxLine(ctx,x,t,b){ ctx.save();ctx.strokeStyle='#931621';ctx.lineWidth=1.5;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,b);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#931621';ctx.font='11px Cambria';ctx.fillText(ENGINE.aiaAmcCap+'% cap',x-22,t-4);ctx.restore(); }",
    ].join('\n') },
  { label: "page script: /* CR-0036: the Single AMC row's band is the one fund house cap */",
    from: [
      "    var PROFS=['Conservative','Moderately Conservative','Balanced','Moderately Aggressive','Aggressive'];",
    ].join('\n'),
    to: [
      "    var PROFS=['Conservative','Moderately Conservative','Balanced','Moderately Aggressive','Aggressive'];",
      "    /* CR-0036: the Single AMC row's band is the one fund house cap */",
      "    var _amcBand='0-'+ENGINE.aiaAmcCap+'%';",
    ].join('\n') },
  { label: "page script: [null,null,'Single AMC exposure',[_amcBand,_amcBand,_amcBand,_amcBand,_amcBand],",
    from: [
      "      [null,null,'Single AMC exposure',['0-25%','0-25%','0-25%','0-25%','0-25%'],'snAMC','pct'],",
    ].join('\n'),
    to: [
      "      [null,null,'Single AMC exposure',[_amcBand,_amcBand,_amcBand,_amcBand,_amcBand],'snAMC','pct'],",
    ].join('\n') },
]);
