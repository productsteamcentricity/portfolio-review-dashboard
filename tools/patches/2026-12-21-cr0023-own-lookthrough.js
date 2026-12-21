/* ============================================================================
   2026-12-21 — CR-0023: a holding's look-through is a holdings list of its OWN
   scheme, never another fund's (as on the new dashboard,
   app/src/engine/lookthrough/provider.ts recordIn and recordOfFund).

   Before: a mutual fund's equity, debt or hybrid look-through was found by
   matching its name a second time, fuzzily, against the keys of
   EQUITY_ANALYTICS / DEBT_ANALYTICS / HYBRID_ANALYTICS, and the best candidate
   was taken whatever scheme it was.

   Now (engine block, computeReview, the mutual-fund class only; PMS and AIF
   are unchanged). The name match against the block is still made; its answer
   is taken only when it is the holding's own scheme:
   1. a record the analyst uploaded in this session (a key the embedded
      reference data does not have, or marked `uploaded`) is tried first, by
      name, as before;
   2. a pinned alias (ALIASES), or a record whose normalised name is the
      holding's (also with the word "fund" ignored: "Balanced Hybrid -Reg(G)"
      is "Balanced Hybrid Fund-Reg(G)");
   3. a record of the scheme of the holding's performance record (its MF_PERF
      match, the same match as its performance row): the same normalised name
      as that key (also with the word "fund" ignored), or the record joined to
      that key (below);
   4. no record matched by name at all: the record joined to the holding's
      performance record, if any;
   5. else none: the holding is listed under its sleeve as "No MF analytics
      data for this scheme" and counted as not looked through, as an unmatched
      fund always was.
   One scheme is one normalised name: normalize() drops the plan and option
   words, so the Regular, Direct, Growth and IDCW variants of a scheme share a
   portfolio and a list; a different scheme has a different name. The record
   joined to an MF_PERF key (the new dashboard's rekeyBlock and recordOfFund):
   the record of the same key; else the record that is the only one to give
   that key's normalised name, plan (Direct or not) and option (Growth, IDCW,
   Bonus), or the same with the word "fund" ignored, or a pinned alias (a key
   claimed by two records goes to neither unless one is its exact key); else,
   among the records of the key's normalised name, the only one of its plan,
   the only Growth one of its plan, or the only one.
   The rule is exposed as window.OWN_LOOKTHROUGH (index, record, key) for the
   measurement scripts and tests; ENGINE's surface is unchanged.

   Measured both ways (CLAUDE.md rule 4) over the union of CR-0021
   (tools/cr0021-union/, lookthrough.js); pinned by
   tools/regression/CR-0023-own-lookthrough.js.

     node tools/patches/2026-12-21-cr0023-own-lookthrough.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('CR-0023: a holding\'s look-through is a list of its own scheme', [
  { label: 'the own-scheme look-through record (window.OWN_LOOKTHROUGH)',
    from: '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey, singlePlanFor:singlePlanFor}; }catch(e){}   /* for the proposed-funds block (UI) */\n',
    to: '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey, singlePlanFor:singlePlanFor}; }catch(e){}   /* for the proposed-funds block (UI) */\n' +
        '  /* CR-0023: a holding\'s look-through record is a record of its OWN scheme: a pin, its own normalised name, or a\n' +
        '     record of its performance record\'s scheme; never another fund\'s. One scheme is one normalised name (plan and\n' +
        '     option words are not part of it): its Regular, Direct, Growth and IDCW variants share one list. */\n' +
        '  function _ltHas(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }\n' +
        '  function _ltPush(o,k,v){ if(_ltHas(o,k)) o[k].push(v); else o[k]=[v]; }\n' +
        '  function ltWords(k){ return String(k==null?"":k).toLowerCase().split(/[^a-z0-9]+/).filter(function(w){ return w!==""; }).join(" "); }\n' +
        '  function ltDirect(k){ return (" "+ltWords(k)+" ").indexOf(" direct ")>=0; }\n' +
        '  var LT_IDCW=[" idcw "," dividend "," div "," payout "," reinvestment "," reinvest "," income distribution "," cum capital withdrawal "];\n' +
        '  function ltOption(k){ var w=(" "+ltWords(k)+" ").split(" dividend yield ").join(" ");\n' +
        '    for(var i=0;i<LT_IDCW.length;i++){ if(w.indexOf(LT_IDCW[i])>=0) return "idcw"; } return w.indexOf(" bonus ")>=0 ? "bonus" : "growth"; }\n' +
        '  function ltName(k,noFund){ var t=normalize(k); if(noFund) t=t.filter(function(w){ return w!=="fund"; }); return t.join(" "); }\n' +
        '  function ltId(k,noFund){ return ltName(k,noFund)+"|"+(ltDirect(k)?"direct":"regular")+"|"+ltOption(k); }\n' +
        '  /* one name, the word "fund" aside and, when both names are of one house, the house\'s own words aside (its long and\n' +
        '     short forms: "Zerodha Life Cycle Fund 2031" is "Zerodha CASE Life Cycle Fund 2031") */\n' +
        '  function ltSame(a,b,U){ var ta=ltName(a,true), tb=ltName(b,true), h, f;\n' +
        '    if(ta==="") return false; if(ta===tb || ltName(a)===ltName(b)) return true;\n' +
        '    ta=ta.split(" "); tb=tb.split(" "); h=U&&ta[0]===tb[0]&&_ltHas(U.house,ta[0])?U.house[ta[0]]:null; if(!h) return false;\n' +
        '    f=function(t){ return t.filter(function(w){ return !_ltHas(h,w); }).join(" "); };\n' +
        '    return f(ta)!=="" && f(ta)===f(tb); }\n' +
        '  /* a fund house\'s words: the first word of its MF_PERF names and each next leading word that at least 90% of them\n' +
        '     carry (the new dashboard\'s houseWords); a house of fewer than 3 names keeps its first word */\n' +
        '  function ltHouses(keys){ var g={}, out={};\n' +
        '    keys.forEach(function(k){ var t=normalize(k); if(t.length) _ltPush(g,t[0],t); });\n' +
        '    Object.keys(g).forEach(function(first){ var names=g[first], pre=[first], i, c, top, n;\n' +
        '      if(names.length>=3) for(i=1;i<6;i++){ c={}; top=""; n=0;\n' +
        '        names.forEach(function(t){ if(t.length>i && pre.every(function(w,j){ return t[j]===w; })) c[t[i]]=(c[t[i]]||0)+1; });\n' +
        '        Object.keys(c).forEach(function(w){ if(c[w]>n){ top=w; n=c[w]; } });\n' +
        '        if(n===0 || n/names.length<0.9) break; pre.push(top); }\n' +
        '      out[first]={}; pre.forEach(function(w){ out[first][w]=1; }); });\n' +
        '    return out; }\n' +
        '  /* a retirement, pension or children\'s fund, and the words that tell its plans apart (computeReview\'s planWords): such\n' +
        '     a fund and its record must both be one, of one house, with the same plan words */\n' +
        '  var LT_SOL=/retire|child|bhavishya|pension/i;\n' +
        '  function ltPlanWords(s){ var t=" "+String(s).toLowerCase().replace(/savings plan/g,"savingsplan").replace(/[^a-z0-9]+/g," ")+" ", o={};\n' +
        '    t.replace(/ (\\d0)s /g," $1 ").replace(/ cons /g," conservative ").replace(/ mod /g," moderate ").replace(/ prog /g," progressive ").split(" ").forEach(function(w){\n' +
        '      if (/^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\\d0)$/.test(w)) o[w]=1; });\n' +
        '    return Object.keys(o).sort().join(" "); }\n' +
        '  function ltSolKind(s){ var m=String(s).toLowerCase().match(LT_SOL); return m ? (m[0]==="pension"?"retire":m[0]) : ""; }\n' +
        '  function ltSolOk(name,k){ var a=ltSolKind(name), b=ltSolKind(k); if(!a && !b) return 0;\n' +
        '    return (a===b && normalize(name)[0]===normalize(k)[0] && ltPlanWords(name)===ltPlanWords(k)) ? 1 : -1; }\n' +
        '  var _ltU=null;\n' +
        '  function ltUniverse(mfKeys){\n' +
        '    var all=mfKeys.join("\\u0001");\n' +
        '    if(_ltU && (_ltU.keys===mfKeys || _ltU.all===all)) return _ltU;\n' +
        '    var u={keys:mfKeys, all:all, set:{}, id:{}, idNF:{}, house:ltHouses(mfKeys)};\n' +
        '    mfKeys.forEach(function(k){ u.set[k]=1; _ltPush(u.id,ltId(k),k); _ltPush(u.idNF,ltId(k,true),k); });\n' +
        '    return (_ltU=u);\n' +
        '  }\n' +
        '  /* one block\'s mutual-fund records (keys) against the MF_PERF keys (mfKeys): each record joined to the MF_PERF key of\n' +
        '     its scheme (the new dashboard\'s rekeyBlock), and the records by normalised name */\n' +
        '  var _ltIxs=[];   /* the last indexes built, by block keys and MF_PERF keys (a review is computed several times) */\n' +
        '  function ownLtIndex(keys, mfKeys){\n' +
        '    var U=ltUniverse(mfKeys), sig=keys.join("\\u0001"), i;\n' +
        '    for(i=0;i<_ltIxs.length;i++){ if(_ltIxs[i].u===U && _ltIxs[i].sig===sig) return _ltIxs[i].ix; }\n' +
        '    var ix=ownLtBuild(keys, U); _ltIxs.unshift({u:U, sig:sig, ix:ix}); if(_ltIxs.length>6) _ltIxs.pop();\n' +
        '    return ix;\n' +
        '  }\n' +
        '  function ownLtBuild(keys, U){\n' +
        '    var claims={}, order=[], joined={}, byName={};\n' +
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
        '    keys.forEach(function(k){ _ltPush(byName,ltName(k),k); });\n' +
        '    return {joined:joined, byName:byName, keys:keys, U:U, memo:{}};\n' +
        '  }\n' +
        '  /* the record joined to an MF_PERF key: its rekeyed record, else among the records of the key\'s normalised name the\n' +
        '     key itself, the only one of its plan, the only Growth one of its plan, or the only one; else null */\n' +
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
        '  /* the one record of a retirement, pension or children\'s fund\'s own plan: of its house and kind, with its plan words\n' +
        '     (one scheme: its options and plans); none or two schemes: null */\n' +
        '  function ltSolKey(ix, name){\n' +
        '    var hits=ix.keys.filter(function(k){ return ltSolOk(name,k)>0; }), n, d, h2, g;\n' +
        '    if(!hits.length) return null; n=ltName(hits[0]);\n' +
        '    if(hits.some(function(k){ return ltName(k)!==n; })) return null;\n' +
        '    d=ltDirect(name); h2=hits.filter(function(k){ return ltDirect(k)===d; }); if(!h2.length) h2=hits;\n' +
        '    g=h2.filter(function(k){ return ltOption(k)===ltOption(name); });\n' +
        '    return g.length ? g[0] : h2[0];\n' +
        '  }\n' +
        '  /* a holding\'s record, from its name match in the block (k0) and its performance record (pk): k0 when it is a pin, the\n' +
        '     holding\'s own name or a record of pk\'s scheme; no name match: pk\'s record; a retirement, pension or children\'s\n' +
        '     fund only a record of its own plan (ltSolOk); else null (no record of its own) */\n' +
        '  function ownLtKey(ix, name, k0, pk){\n' +
        '    var s, r;\n' +
        '    if(k0){\n' +
        '      s=ltSolOk(name,k0); if(s>0) return k0;\n' +
        '      var ak=normalize(name).join(" ");\n' +
        '      if(s===0 && ((_ltHas(ALIASES,ak) && ALIASES[ak]===k0) || ltSame(name,k0,ix.U))) return k0;\n' +
        '      if(s===0 && pk && (k0===ownLtRecord(ix,pk) || ltSame(pk,k0,ix.U))) return k0;\n' +
        '      return ltSolKind(name) ? ltSolKey(ix,name) : null;\n' +
        '    }\n' +
        '    if(ltSolKind(name)) return ltSolKey(ix,name);\n' +
        '    r=ownLtRecord(ix,pk); return r!==null && ltSolOk(name,r)===0 ? r : null;\n' +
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
        '    var _ltPools=[], _ltRD=null, _ltPk={};\n' +
        '    try{ _ltRD=window.REFDATA||null; }catch(e){ _ltRD=null; }\n' +
        '    function ownInClass(h,cand,cache){\n' +
        '      var bn=cand===eqBy.MF?"EQUITY_ANALYTICS":cand===hyBy.MF?"HYBRID_ANALYTICS":cand===dbBy.MF?"DEBT_ANALYTICS":null;\n' +
        '      if(bn===null) return matchInstrument(h.name,h.amc,cand,cache);\n' +
        '      var blk=REF[bn]||{}, emb0=_ltRD&&_ltRD!==REF?_ltRD[bn]:null, p=null, i, k;\n' +
        '      for(i=0;i<_ltPools.length;i++){ if(_ltPools[i].cand===cand) p=_ltPools[i]; }\n' +
        '      if(!p){ var emb=[], up=[];\n' +
        '        cand.forEach(function(c){ var e=blk[c]; ((e&&e.uploaded===true)||(emb0&&!_ltHas(emb0,c)) ? up : emb).push(c); });\n' +
        '        p={cand:cand, up:up, emb:emb, ix:ownLtIndex(emb,mfKeys)}; _ltPools.push(p); }\n' +
        '      if(p.up.length){ k=matchInstrument(h.name,h.amc,p.up,cache); if(k) return k; }\n' +
        '      var pkk=h.name+"\\u0001"+(h.amc||"");   /* the performance match, once per name (the same call as h.perfKey) */\n' +
        '      if(!_ltHas(_ltPk,pkk)) _ltPk[pkk]=matchInstrument(h.name,h.amc,mfKeys,cacheMF);\n' +
        '      return ownLtKey(p.ix, h.name, p.emb.length?matchInstrument(h.name,h.amc,p.emb,cache):null, _ltPk[pkk]);\n' +
        '    }\n' },
  { label: 'UI fund box: the market value looked through beside the count of holdings',
    from: "    var tot=inc.length+exc.length;\n" +
          "    return '<details class=\"fbx\"><summary>'+inc.length+' of '+tot+' holding'+(tot===1?'':'s')+\n" +
          "      ' included in the '+fbxEsc(label)+' analysis \u2014 '+fbxEsc(mix)+\n",
    to: "    var tot=inc.length+exc.length, excCmv=0;\n" +
        "    exc.forEach(function(f){ excCmv+=f.cmv||0; });   /* CR-0023: the market value looked through, of the market value routed here */\n" +
        "    return '<details class=\"fbx\"><summary>'+inc.length+' of '+tot+' holding'+(tot===1?'':'s')+\n" +
        "      ' included in the '+fbxEsc(label)+' analysis (CMV '+totCmv.toFixed(2)+' of '+(totCmv+excCmv).toFixed(2)+' '+fbxEsc(unitCap||'Cr')+')'+\n" +
        "      ' \u2014 '+fbxEsc(mix)+\n" },
]);
