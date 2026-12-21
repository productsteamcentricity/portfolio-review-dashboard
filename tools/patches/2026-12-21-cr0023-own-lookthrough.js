/* ============================================================================
   2026-12-21 — CR-0023: a holding's look-through is a holdings list of its OWN
   scheme, never another fund's (the rule of the new dashboard,
   app/src/engine/lookthrough/provider.ts recordIn and recordOfFund).

   Before: a mutual fund's equity, debt or hybrid look-through was found by
   matching its name a second time, fuzzily, against the keys of
   EQUITY_ANALYTICS / DEBT_ANALYTICS / HYBRID_ANALYTICS. A fund with no list of
   its own could so take the list of another scheme of the same house.

   Now (engine block, computeReview, the mutual-fund class only; PMS and AIF
   are unchanged):
   1. a record the analyst uploaded in this session (a key the embedded
      reference data does not have, or marked `uploaded`) is tried first, by
      name, as before;
   2. else the record of the holding's own scheme: the scheme is the holding's
      performance record (its MF_PERF match, the same match as its performance
      row), and its record is
        a. the record joined to that MF_PERF key: the same key; else the only
           MF_PERF key with the same normalised name, the same plan (Direct or
           not) and the same option (Growth, IDCW, Bonus); else the same with the
           word "fund" ignored; else a pinned alias (ALIASES); a key claimed by
           two records is used by neither unless one is its exact key;
        b. else, among the records with the same normalised name as the MF_PERF
           key (the plan and option words are not part of a normalised name, so
           the Regular, Direct, Growth and IDCW variants of one scheme share it),
           the key itself, else the only one of the same plan, else the only
           Growth one of that plan, else the only record of that name;
      "Same scheme" is so decided by the normalised name (normalize(), the
      matcher's own): plan and option variants of one scheme share a portfolio
      and a list; a different scheme has a different normalised name;
   3. else, among the records no MF_PERF scheme has, the holding's exact
      normalised name or a pinned alias (ALIASES); never a fuzzy candidate;
   4. else none: the holding is listed under the sleeve as "No MF analytics data
      for this scheme" and counted as not looked through, as an unmatched fund
      always was.
   The rule is exposed as window.OWN_LOOKTHROUGH (index, record, key) for the
   measurement scripts and tests; ENGINE's surface is unchanged.

   Measured both ways (CLAUDE.md rule 4) over the union of CR-0021
   (tools/cr0021-union/); pinned by tools/regression/CR-0023-own-lookthrough.js.

     node tools/patches/2026-12-21-cr0023-own-lookthrough.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('CR-0023: a holding\'s look-through is a list of its own scheme', [
  { label: 'the own-scheme look-through record (window.OWN_LOOKTHROUGH)',
    from: '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey, singlePlanFor:singlePlanFor}; }catch(e){}   /* for the proposed-funds block (UI) */\n',
    to: '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey, singlePlanFor:singlePlanFor}; }catch(e){}   /* for the proposed-funds block (UI) */\n' +
        '  /* CR-0023: a holding\'s look-through record is a record of its OWN scheme (the new dashboard\'s rule,\n' +
        '     lookthrough/provider.ts recordIn): the record of its performance record\'s scheme, else, among the records no\n' +
        '     MF_PERF scheme has, its exact normalised name or a pinned alias; else none. One scheme is one normalised name\n' +
        '     (plan and option words are not part of it): its Regular, Direct, Growth and IDCW variants share one list. */\n' +
        '  function _ltHas(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }\n' +
        '  function _ltPush(o,k,v){ if(_ltHas(o,k)) o[k].push(v); else o[k]=[v]; }\n' +
        '  function ltWords(k){ return String(k==null?"":k).toLowerCase().split(/[^a-z0-9]+/).filter(function(w){ return w!==""; }).join(" "); }\n' +
        '  function ltDirect(k){ return (" "+ltWords(k)+" ").indexOf(" direct ")>=0; }\n' +
        '  var LT_IDCW=[" idcw "," dividend "," div "," payout "," reinvestment "," reinvest "," income distribution "," cum capital withdrawal "];\n' +
        '  function ltOption(k){ var w=(" "+ltWords(k)+" ").split(" dividend yield ").join(" ");\n' +
        '    for(var i=0;i<LT_IDCW.length;i++){ if(w.indexOf(LT_IDCW[i])>=0) return "idcw"; } return w.indexOf(" bonus ")>=0 ? "bonus" : "growth"; }\n' +
        '  function ltName(k,noFund){ var t=normalize(k); if(noFund) t=t.filter(function(w){ return w!=="fund"; }); return t.join(" "); }\n' +
        '  function ltId(k,noFund){ return ltName(k,noFund)+"|"+(ltDirect(k)?"direct":"regular")+"|"+ltOption(k); }\n' +
        '  var _ltU=null;\n' +
        '  function ltUniverse(mfKeys){\n' +
        '    var sig=mfKeys.length+"|"+mfKeys[0]+"|"+mfKeys[mfKeys.length-1];\n' +
        '    if(_ltU && (_ltU.keys===mfKeys || (_ltU.sig===sig && _ltU.all===mfKeys.join("\\u0001")))) return _ltU;\n' +
        '    var u={keys:mfKeys, sig:sig, all:mfKeys.join("\\u0001"), set:{}, id:{}, idNF:{}};\n' +
        '    mfKeys.forEach(function(k){ u.set[k]=1; _ltPush(u.id,ltId(k),k); _ltPush(u.idNF,ltId(k,true),k); });\n' +
        '    return (_ltU=u);\n' +
        '  }\n' +
        '  /* the index of one block\'s mutual-fund records (keys) against the MF_PERF keys (mfKeys): each record joined to\n' +
        '     the MF_PERF key of its scheme (the new dashboard\'s rekeyBlock), the records by normalised name, and the records\n' +
        '     no MF_PERF key has */\n' +
        '  function ownLtIndex(keys, mfKeys){\n' +
        '    var U=ltUniverse(mfKeys), claims={}, order=[], joined={}, taken={}, byName={}, unlisted=[];\n' +
        '    keys.forEach(function(b){\n' +
        '      var u=null, via="name", same, near, a;\n' +
        '      if(_ltHas(U.set,b)){ u=b; via="exact"; }\n' +
        '      else {\n' +
        '        same=_ltHas(U.id,ltId(b))?U.id[ltId(b)]:[];\n' +
        '        if(same.length===1) u=same[0];\n' +
        '        else if(!same.length){ near=_ltHas(U.idNF,ltId(b,true))?U.idNF[ltId(b,true)]:[]; if(near.length===1) u=near[0]; }\n' +
        '        if(u===null && !ltDirect(b) && _ltHas(ALIASES,ltName(b))){ a=ALIASES[ltName(b)]; if(a && _ltHas(U.set,a)){ u=a; via="alias"; } }\n' +
        '      }\n' +
        '      if(u!==null){ if(!_ltHas(claims,u)) order.push(u); _ltPush(claims,u,{b:b,via:via}); }\n' +
        '    });\n' +
        '    order.forEach(function(u){ var l=claims[u], ex=l.filter(function(x){ return x.via==="exact"; });\n' +
        '      if(l.length===1) joined[u]=l[0].b; else if(ex.length===1) joined[u]=ex[0].b; });\n' +
        '    Object.keys(joined).forEach(function(u){ taken[joined[u]]=1; });\n' +
        '    keys.forEach(function(k){ _ltPush(byName,ltName(k),k); if(!_ltHas(taken,k)) unlisted.push(k); });\n' +
        '    return {joined:joined, byName:byName, unlisted:unlisted, memo:{}};\n' +
        '  }\n' +
        '  /* the record of the scheme of an MF_PERF key: the joined record, else among the records of the same normalised\n' +
        '     name the key itself, the only one of its plan, the only Growth one of its plan, or the only one; else null */\n' +
        '  function ownLtRecord(ix, pk){\n' +
        '    if(!pk) return null;\n' +
        '    if(_ltHas(ix.memo,pk)) return ix.memo[pk];\n' +
        '    var r=_ltHas(ix.joined,pk)?ix.joined[pk]:null;\n' +
        '    if(r===null){\n' +
        '      var n=ltName(pk), same=(n!=="" && _ltHas(ix.byName,n))?ix.byName[n]:[], d=ltDirect(pk), hits, g;\n' +
        '      if(same.indexOf(pk)>=0) r=pk;\n' +
        '      else {\n' +
        '        hits=same.filter(function(k){ return ltDirect(k)===d; });\n' +
        '        g=hits.filter(function(k){ return ltOption(k)==="growth"; });\n' +
        '        r=hits.length===1?hits[0]:(g.length===1?g[0]:(same.length===1?same[0]:null));\n' +
        '      }\n' +
        '    }\n' +
        '    ix.memo[pk]=r; return r;\n' +
        '  }\n' +
        '  /* a holding\'s record: its scheme\'s (pk = its MF_PERF match), else its exact normalised name or a pinned alias among\n' +
        '     the records no MF_PERF scheme has; never a fuzzy candidate; none: null */\n' +
        '  function ownLtKey(ix, name, pk){\n' +
        '    var k=ownLtRecord(ix,pk); if(k!==null) return k;\n' +
        '    var ak=normalize(name).join(" "), u=ix.unlisted, i;\n' +
        '    if(_ltHas(ALIASES,ak)){ if(ALIASES[ak]==="") return null; if(u.indexOf(ALIASES[ak])>=0) return ALIASES[ak]; }\n' +
        '    for(i=0;i<u.length;i++){ if(ltName(u[i])===ak) return u[i]; }\n' +
        '    return null;\n' +
        '  }\n' +
        '  try{ window.OWN_LOOKTHROUGH={index:ownLtIndex, record:ownLtRecord, key:ownLtKey}; }catch(e){}   /* measurement and tests */\n' },
  { label: 'computeReview: a mutual fund\'s look-through by its own scheme',
    from: '    function matchInClass(h,cls,cand,cache){\n' +
          '      if(!cand||!cand.length) return null;\n' +
          '      try{ return cls==="PMS" ? matchPMS(h.name,cand,cache)\n' +
          '                              : matchInstrument(h.name,h.amc,cand,cache); }catch(e){ return null; }\n' +
          '    }\n',
    to: '    function matchInClass(h,cls,cand,cache){\n' +
        '      if(!cand||!cand.length) return null;\n' +
        '      try{ return cls==="PMS" ? matchPMS(h.name,cand,cache)\n' +
        '                              : cls==="MF" ? ownInClass(h,cand,cache)   /* CR-0023 */\n' +
        '                              : matchInstrument(h.name,h.amc,cand,cache); }catch(e){ return null; }\n' +
        '    }\n' +
        '    /* CR-0023: a mutual fund\'s look-through record is one of its own scheme (window.OWN_LOOKTHROUGH above). A record\n' +
        '       uploaded in this session (a key the embedded reference data lacks, or marked uploaded) is tried first by name,\n' +
        '       as before. No record of its own: none, and the holding is listed as not looked through. */\n' +
        '    var _ltPools=[], _ltRD=null;\n' +
        '    try{ _ltRD=window.REFDATA||null; }catch(e){ _ltRD=null; }\n' +
        '    function ownInClass(h,cand,cache){\n' +
        '      var bn=cand===eqBy.MF?"EQUITY_ANALYTICS":cand===hyBy.MF?"HYBRID_ANALYTICS":cand===dbBy.MF?"DEBT_ANALYTICS":null;\n' +
        '      if(bn===null) return matchInstrument(h.name,h.amc,cand,cache);\n' +
        '      var blk=REF[bn]||{}, emb0=_ltRD&&_ltRD!==REF?_ltRD[bn]:null, p=null, i, k;\n' +
        '      for(i=0;i<_ltPools.length;i++){ if(_ltPools[i].cand===cand) p=_ltPools[i]; }\n' +
        '      if(!p){ var emb=[], up=[];\n' +
        '        cand.forEach(function(c){ var e=blk[c]; ((e&&e.uploaded===true)||(emb0&&!_ltHas(emb0,c)) ? up : emb).push(c); });\n' +
        '        p={cand:cand, up:up, ix:ownLtIndex(emb,mfKeys)}; _ltPools.push(p); }\n' +
        '      if(p.up.length){ k=matchInstrument(h.name,h.amc,p.up,cache); if(k) return k; }\n' +
        '      return ownLtKey(p.ix, h.name, matchInstrument(h.name,h.amc,mfKeys,cacheMF));\n' +
        '    }\n' },
]);
