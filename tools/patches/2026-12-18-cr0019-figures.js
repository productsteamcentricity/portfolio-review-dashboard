/* ============================================================================
   2026-12-18 — CR-0019: a fund's own risk record; true shares in the Rebalancing Impact;
   equity funds of commodity companies in the equity look-through.

   1. MF Analysis (the tab, its slide, the verdict, the drafted rebalancing rationale)
      reads a fund's risk ratios from the fund's own record only: the record whose
      words name the same fund, whatever the plan, option or spelling, looked up
      first by the name the holding was identified by, then by its own name. A
      Regular plan never takes a Direct plan's record; a fund without a record of
      its own shows dashes. One matcher (MFA_GATE.riskMatcher, the parsers block)
      serves the screen and the deck. The AI Analyst reads the record held under
      the fund's identified name, as before.
   2. Rebalancing Impact (the screen and its slide): a company, sector or issuer in
      the top list of one side only shows its share of the whole look-through on
      the other side. The engine keeps the share of every line (allPct) beside the
      top lists it already returns.
   3. Equity look-through and overlap: a fund leaves them as a commodity fund when it
      holds a commodity itself (gold, silver, bullion, precious metals, or the base
      file's Commodity asset class). An equity fund of commodity-sector companies
      ("Commodities" in its name) enters as any other equity fund. The performance
      bucket, the debt averages and the asset allocation read the base file and
      the name as before.
   Pinned by tools/regression/CR-0019-figures.js.

     node tools/patches/2026-12-18-cr0019-figures.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

/* The owner's renamed schemes (data/owner/fund-aliases.json, PD-36, as on 18 Dec 2026): normalised old name ->
   [regular target, direct target, phrase the holding's own name must contain]. The new dashboard identifies a holding
   by them; the MF Analysis lookup does the same, so one fund reads one record on both pages. */
const RENAMED = JSON.stringify({
  'icici pru bluechip fund': ['ICICI Pru Large Cap Fund(G)', 'ICICI Pru Large Cap Fund(G)-Direct Plan'],
  'sbi long term equity fund': ['SBI ELSS Tax Saver Fund-Reg(G)', 'SBI ELSS Tax Saver Fund(G)-Direct Plan'],
  'axis long term equity fund': ['Axis ELSS-Tax Saver Fund-Reg(G)', 'Axis ELSS-Tax Saver Fund(G)-Direct Plan'],
  'icici pru long term equity fund tax sav': ['ICICI Pru ELSS-Tax Saver Fund(G)', 'ICICI Pru ELSS-Tax Saver Fund(G)-Direct Plan'],
  'hdfc equity fund': ['HDFC Flexi Cap Fund(G)', 'HDFC Flexi Cap Fund(G)-Direct Plan'],
  'uti equity fund': ['UTI Flexi Cap Fund-Reg(G)', 'UTI Flexi Cap Fund(G)-Direct Plan'],
  'kotak emerging equity fund': ['Kotak Mid Cap Fund-Reg(G)', 'Kotak Mid Cap Fund(G)-Direct Plan'],
  'aditya birla sl frontline equity fund': ['Aditya Birla SL Large Cap Fund-Reg(G)', 'Aditya Birla SL Large Cap Fund(G)-Direct Plan'],
  'aditya birla sl equity fund': ['Aditya Birla SL Flexi Cap Fund-Reg(G)', 'Aditya Birla SL Flexi Cap Fund(G)-Direct Plan'],
  'aditya birla sl equity hybrid 95 fund': ['Aditya Birla SL Aggressive Hybrid Fund(G)', 'Aditya Birla SL Aggressive Hybrid Fund(G)-Direct Plan'],
  'kotak standard multicap fund': ['Kotak Flexi Cap Fund(G)', 'Kotak Flexi Cap Fund(G)-Direct Plan'],
  'motilal multicap 35 fund': ['Motilal Oswal Flexi Cap Fund-Reg(G)', 'Motilal Oswal Flexi Cap Fund(G)-Direct Plan'],
  'franklin india equity fund': ['Franklin India Flexi Cap Fund(G)', 'Franklin India Flexi Cap Fund(G)-Direct Plan'],
  'icici pru equity debt fund': ['ICICI Pru Aggressive Hybrid Fund(G)', 'ICICI Pru Aggressive Hybrid Fund(G)-Direct Plan'],
  'canara rob equity hybrid fund': ['Canara Rob Aggressive Hybrid Fund-Reg(G)', 'Canara Rob Aggressive Hybrid Fund(G)-Direct Plan'],
  'icici pru sav fund': ['ICICI Pru Conservative Hybrid Fund-Reg(G)', 'ICICI Pru Conservative Hybrid Fund(G)-Direct Plan', 'regular savings'],
  'uti focused fund 30 stocks': ['UTI Focused Fund-Reg(G)', 'UTI Focused Fund(G)-Direct Plan'],
  'kotak infra economic reform fund': ['Kotak Infra & Eco Reform Fund(G)', 'Kotak Infra & Eco Reform Fund(G)-Direct Plan'],
  'kotak infra economic reform fund standard': ['Kotak Infra & Eco Reform Fund(G)', 'Kotak Infra & Eco Reform Fund(G)-Direct Plan'],
  'navi nifty smallcap 250 momentum quality index fund': ['Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)', 'Navi Nifty Smallcap250 Momentum Quality 100 Index Fund(G)-Direct Plan'],
  'baroda best in class strategy fund': ['Baroda BNP Paribas ESG Best-in-class Strategy Fund-Reg(G)', 'Baroda BNP Paribas ESG Best-in-class Strategy Fund(G)-Direct Plan'],
});

/* ---- 1. the matcher, in the parsers block beside the five-year gate ---- */
const GATE_OLD = "  try{ window.MFA_GATE={status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears}; }catch(e){}\n";
const GATE_NEW =
  "  /* CR-0019: a fund's risk ratios come from its own record only. A record is the fund's own when the words that name\n" +
  "     the fund are the same, whatever the plan or option (Growth, IDCW, Payout, \"Gr\") and the spelling (\"Mid Cap\" and\n" +
  "     \"Midcap\", \"&\" and \"and\", Prudential and Pru, Opportunities and Opp, \"Focused\" and \"Focused Equity\", \"ELSS\" and\n" +
  "     \"ELSS Tax Saver\"); a record that shares only part of the name is another fund's and is not used. A Regular plan\n" +
  "     never takes a Direct plan's record. No record of its own: the fund shows dashes. The same rule as the new\n" +
  "     dashboard's (app/src/engine/mf-analysis.ts riskMatcher, with match/normalize.ts normalizeV2). */\n" +
  "  function mfaHas(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }\n" +
  "  var MFA_W_JUNK={reg:1,regular:1,direct:1,growth:1,g:1,idcw:1,payout:1,reinvestment:1,reinvest:1,div:1,dividend:1,plan:1,opt:1,option:1,income:1,distribution:1,cum:1,wdrl:1,of:1,the:1,and:1,constructor:1};\n" +
  "  var MFA_W_SYN={corporate:'corp',corp:'corp',government:'govt',govt:'govt',gov:'govt',management:'mgmt',mgmt:'mgmt',mgt:'mgmt',international:'intl',intl:'intl',\n" +
  "    opportunities:'opp',opportunity:'opp',opp:'opp',oppo:'opp',services:'svc',service:'svc',svc:'svc',infrastructure:'infra',infra:'infra',manufacturing:'mfg',mfg:'mfg',\n" +
  "    financial:'fin',finance:'fin',fin:'fin',technology:'tech',technologies:'tech',tech:'tech',pharmaceutical:'pharma',pharmaceuticals:'pharma',pharma:'pharma',\n" +
  "    banking:'bank',banks:'bank',bank:'bank',savings:'sav',saving:'sav',sav:'sav',balanced:'bal',balance:'bal',bal:'bal',advantage:'adv',adv:'adv',\n" +
  "    duration:'dur',dur:'dur',allocation:'alloc',alloc:'alloc',medium:'med',med:'med',floating:'float',floater:'float',float:'float',\n" +
  "    consumption:'consum',consumer:'consum',consumers:'consum',consum:'consum',prudential:'pru',pru:'pru',robeco:'rob',rob:'rob',whiteoak:'woc',woc:'woc',gsec:'gsec',gilt:'gsec'};\n" +
  "  var MFA_W_SYN2={serv:'svc',financials:'fin',resources:'res',\"private\":'pvt',sectors:'sector',midsmallcap:'midsmall'};\n" +
  "  var MFA_W_CMP=[['fund of funds','fof'],['fund of fund','fof'],['flexi cap','flexicap'],['mid cap','midcap'],['small cap','smallcap'],\n" +
  "    ['large cap','largecap'],['multi cap','multicap'],['sun life','sl'],['mirae asset','mirae'],['nippon india','nippon'],['invesco india','invesco'],\n" +
  "    ['motilal oswal','motilal'],['baroda bnp paribas','baroda'],['whiteoak capital','woc'],['white oak capital','woc'],['white oak','woc'],\n" +
  "    ['government securities','gsec'],['g sec','gsec'],['exchange traded funds','etf'],['exchange traded fund','etf'],['cum capital withdrawal','cum']];\n" +
  "  var MFA_W_GENERIC={fund:1,funds:1,equity:1,opp:1,gr:1,payout:1}, MFA_W_ELSS={tax:1,saver:1,sav:1};\n" +
  "  function mfaNameWords(s){\n" +
  "    var t=(s?String(s):'').toLowerCase().replace(/[(]\\s*(?:formerly known as|formerly|erstwhile|earlier known as)[^)]*[)]?/g,' ').replace(/s&p(?= *bse)/g,' ');\n" +
  "    t=t.replace(/&/g,' ').replace(/-/g,' ').replace(/\\//g,' ').replace(/[^a-z0-9 ]/g,' ');\n" +
  "    t=' '+t.replace(/([a-z])([0-9])/g,'$1 $2').replace(/\\s+/g,' ').trim()+' ';\n" +
  "    MFA_W_CMP.forEach(function(c){ t=t.split(' '+c[0]+' ').join(' '+c[1]+' '); });\n" +
  "    var out=[], seen={};\n" +
  "    t.split(' ').forEach(function(w){\n" +
  "      if(!w||mfaHas(MFA_W_JUNK,w)) return;\n" +
  "      var w0=mfaHas(MFA_W_SYN2,w)?MFA_W_SYN2[w]:w, w1=mfaHas(MFA_W_SYN,w0)?MFA_W_SYN[w0]:w0;\n" +
  "      if(!mfaHas(seen,w1)){ seen[w1]=1; out.push(w1); }\n" +
  "    });\n" +
  "    return out;\n" +
  "  }\n" +
  "  function mfaFundWords(n){\n" +
  "    var w=mfaNameWords(n).filter(function(t){ return !mfaHas(MFA_W_GENERIC,t); });\n" +
  "    if(w.indexOf('elss')>=0) w=w.filter(function(t){ return !mfaHas(MFA_W_ELSS,t); });\n" +
  "    return w.sort().join(' ');\n" +
  "  }\n" +
  "  var MFA_CAPPAIRS=[['mid cap','midcap'],['small cap','smallcap'],['large cap','largecap'],['flexi cap','flexicap'],['multi cap','multicap'],['micro cap','microcap'],['mid small','midsmall']];\n" +
  "  function mfaCanon(n){ var s=String(n).toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\\s+/g,' ').trim();\n" +
  "    MFA_CAPPAIRS.forEach(function(p){ s=s.replace(new RegExp('\\\\b'+p[0]+'\\\\b','g'),p[1]); }); return s; }\n" +
  "  /* the owner's renamed schemes (data/owner/fund-aliases.json, PD-36): an old name is identified by its present name */\n" +
  "  var MFA_RENAMED=" + RENAMED + ";\n" +
  "  function mfaRenamed(name,perf){\n" +
  "    if(!name||(perf&&mfaHas(perf,name))) return null;\n" +
  "    var E=window.ENGINE, k=(E&&E.normalize)?E.normalize(name).join(' '):null, a=k!=null&&mfaHas(MFA_RENAMED,k)?MFA_RENAMED[k]:null;\n" +
  "    if(!a||(a[2]&&String(name).toLowerCase().replace(/\\s+/g,' ').indexOf(a[2])<0)) return null;\n" +
  "    return /\\bdirect\\b/i.test(name)?a[1]:a[0];\n" +
  "  }\n" +
  "  function mfaRiskMatcher(table,perf){\n" +
  "    table=table||{};\n" +
  "    var dir=function(k){ return /\\b(direct|dir)\\b/i.test(k); }, by={};\n" +
  "    Object.keys(table).forEach(function(k){ var w=mfaFundWords(k); if(!mfaHas(by,w)) by[w]=[]; by[w].push(k); });\n" +
  "    function keyOf(name){\n" +
  "      if(!name) return null;\n" +
  "      if(mfaHas(table,name)) return name;\n" +
  "      var w=mfaFundWords(name), i, cn=mfaCanon(name);\n" +
  "      var keys=(w!==''&&mfaHas(by,w)?by[w]:[]).filter(function(k){ return dir(name)||!dir(k); });\n" +
  "      for(i=0;i<keys.length;i++) if(mfaCanon(keys[i])===cn) return keys[i];\n" +
  "      for(i=0;i<keys.length;i++) if(dir(keys[i])===dir(name)) return keys[i];\n" +
  "      return keys.length?keys[0]:null;\n" +
  "    }\n" +
  "    function match(name){ var k=keyOf(name); return k==null?null:table[k]; }\n" +
  "    match.keyOf=keyOf;\n" +
  "    /* a holding: the name it was identified by first (a renamed scheme's present name, else its mutual fund record),\n" +
  "       then its own name */\n" +
  "    function idOf(h){ return mfaRenamed(h&&h.name,perf)||(h&&h.perfSrc==='MF'&&h.perfKey)||''; }\n" +
  "    match.ofHolding=function(h){ return match(idOf(h))||match(h&&h.name); };\n" +
  "    match.keyOfHolding=function(h){ return keyOf(idOf(h))||keyOf(h&&h.name); };\n" +
  "    return match;\n" +
  "  }\n" +
  "  try{ window.MFA_GATE={status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears,riskMatcher:mfaRiskMatcher,fundWords:mfaFundWords}; }catch(e){}\n";

const TAB_OLD =
  "    var _mfrCanon={},_mfrToks={};_mfrKeys.forEach(function(k){_mfrCanon[k]=canon(k);_mfrToks[k]=toks(k);});\n" +
  "    function fuzzyMatch(name){\n" +
  "      if(!name) return null;\n" +
  "      if(MFR[name]) return MFR[name];\n" +
  "      var cn=canon(name);\n" +
  "      for(var i=0;i<_mfrKeys.length;i++){if(_mfrCanon[_mfrKeys[i]]===cn) return MFR[_mfrKeys[i]];}\n" +
  "      var nt=toks(name),best=null,bestScore=-999,bestLen=999;\n" +
  "      _mfrKeys.forEach(function(k){\n" +
  "        var kt=_mfrToks[k],matched=0;\n" +
  "        for(var x=0;x<kt.length;x++){if(nt.indexOf(kt[x])>=0)matched++;}\n" +
  "        if(matched<2) return;\n" +
  "        var score=matched-(kt.length-matched);\n" +
  "        if(score>bestScore||(score===bestScore&&kt.length<bestLen)){bestScore=score;bestLen=kt.length;best=MFR[k];}\n" +
  "      });\n" +
  "      return bestScore>=1?best:null;\n" +
  "    }\n";
const TAB_NEW =
  "    /* CR-0019: a fund's own record only (MFA_GATE.riskMatcher, shared with the slide); no record of its own: dashes */\n" +
  "    var _ownRisk=(window.MFA_GATE&&window.MFA_GATE.riskMatcher)?window.MFA_GATE.riskMatcher(MFR,(activeRef||REF).MF_PERF):null;\n" +
  "    function fuzzyMatch(name){ return _ownRisk?_ownRisk(name):null; }\n" +
  "    function riskOf(h){ return _ownRisk?_ownRisk.ofHolding(h):null; }\n";

const SLIDE_OLD =
  "      function _fuzzy(name){\n" +
  "        if(!name) return null;\n" +
  "        if(MFR[name]) return MFR[name];\n" +
  "        var nn=_normStr(name);\n" +
  "        for(var i=0;i<_mfrKeys.length;i++){if(_mfrNorm[_mfrKeys[i]]===nn) return MFR[_mfrKeys[i]];}\n" +
  "        var nt=_toks(name),best=null,bs=0;\n" +
  "        _mfrKeys.forEach(function(k){var c=_toks(k).filter(function(t){return nt.indexOf(t)>=0;}).length;if(c>bs){bs=c;best=MFR[k];}});\n" +
  "        return bs>=3?best:null;\n" +
  "      }\n";
const SLIDE_NEW =
  "      /* CR-0019: the screen's matcher, a fund's own record only */\n" +
  "      var _ownRisk=(window.MFA_GATE&&window.MFA_GATE.riskMatcher)?window.MFA_GATE.riskMatcher(MFR,REF.MF_PERF):null;\n" +
  "      function _riskOf(h){ return _ownRisk?_ownRisk.ofHolding(h):null; }\n";

/* ---- 2. the impact tables ---- */
const CMP_OLD =
  "  function rbCmpTable(title, cur, post, labKey, valKey){\n" +
  "    var m={}, ord=[];\n" +
  "    (cur||[]).forEach(function(o){ var k=o[labKey]; if(k==null) return; if(!m[k]){m[k]={a:0,b:0};ord.push(k);} m[k].a=Number(o[valKey])||0; });\n" +
  "    (post||[]).forEach(function(o){ var k=o[labKey]; if(k==null) return; if(!m[k]){m[k]={a:0,b:0};ord.push(k);} m[k].b=Number(o[valKey])||0; });\n" +
  "    ord.sort(";
const CMP_NEW =
  "  function rbCmpTable(title, cur, post, labKey, valKey, curAll, postAll){\n" +
  "    var m={}, ord=[];\n" +
  "    (cur||[]).forEach(function(o){ var k=o[labKey]; if(k==null) return; if(!m[k]){m[k]={a:0,b:0};ord.push(k);} m[k].a=Number(o[valKey])||0; m[k].inA=1; });\n" +
  "    (post||[]).forEach(function(o){ var k=o[labKey]; if(k==null) return; if(!m[k]){m[k]={a:0,b:0};ord.push(k);} m[k].b=Number(o[valKey])||0; m[k].inB=1; });\n" +
  "    /* CR-0019: a line in the top list of one side only shows its share of that side's whole look-through */\n" +
  "    ord.forEach(function(k){ var own=Object.prototype.hasOwnProperty;\n" +
  "      if(!m[k].inA && curAll && own.call(curAll,k)) m[k].a=Number(curAll[k])||0;\n" +
  "      if(!m[k].inB && postAll && own.call(postAll,k)) m[k].b=Number(postAll[k])||0; });\n" +
  "    ord.sort(";

const PAIR_OLD =
  "          var pair=function(a,b){ var m={},o=[];\n" +
  "            (a||[]).forEach(function(x){ if(x.k==null)return; if(!m[x.k]){m[x.k]={k:x.k,a:0,b:0};o.push(m[x.k]);} m[x.k].a=Number(x.pct)||0; });\n" +
  "            (b||[]).forEach(function(x){ if(x.k==null)return; if(!m[x.k]){m[x.k]={k:x.k,a:0,b:0};o.push(m[x.k]);} m[x.k].b=Number(x.pct)||0; });\n" +
  "            o.sort(";
const PAIR_NEW =
  "          var pair=function(a,b,aAll,bAll){ var m={},o=[],inA={},inB={},own=Object.prototype.hasOwnProperty;\n" +
  "            (a||[]).forEach(function(x){ if(x.k==null)return; if(!m[x.k]){m[x.k]={k:x.k,a:0,b:0};o.push(m[x.k]);} m[x.k].a=Number(x.pct)||0; inA[x.k]=1; });\n" +
  "            (b||[]).forEach(function(x){ if(x.k==null)return; if(!m[x.k]){m[x.k]={k:x.k,a:0,b:0};o.push(m[x.k]);} m[x.k].b=Number(x.pct)||0; inB[x.k]=1; });\n" +
  "            /* CR-0019: as rbCmpTable, a line listed on one side only shows its share of the other side's whole look-through */\n" +
  "            o.forEach(function(r){ if(!inA[r.k] && aAll && own.call(aAll,r.k)) r.a=Number(aAll[r.k])||0; if(!inB[r.k] && bAll && own.call(bAll,r.k)) r.b=Number(bAll[r.k])||0; });\n" +
  "            o.sort(";

const AP = "(function(x,s){ return x&&x.allPct?x.allPct[s]:null; })";

/* Round 1. Round 2 below rewrites text this round wrote (the renamed-scheme table, the end of the matcher), so a page that
   already carries round 1 (its matcher is there) skips it as a whole; a base page takes it. */
const ROUND1_PRESENT = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'index.html'), 'utf8').indexOf('function mfaRiskMatcher(') >= 0;
if (ROUND1_PRESENT) console.log('patch  : CR-0019 round 1 already applied (skipped as a whole)');
else applyPatch('CR-0019 own risk record, impact shares, commodity-sector equity funds', [
  { label: 'parsers: one risk matcher for the screen and the deck', from: GATE_OLD, to: GATE_NEW },
  { label: 'MF Analysis tab: the matcher', from: TAB_OLD, to: TAB_NEW },
  { label: 'MF Analysis tab: a fund by the name it was identified by', from: '      var rd=fuzzyMatch(h.name)||{};\n', to: '      var rd=riskOf(h)||{};\n' },
  { label: 'rebalancing rationale reads the same record', from: '        var _r=fuzzyMatch(hh.name);\n', to: '        var _r=riskOf(hh);\n' },
  { label: 'MF Analysis slide: the matcher', from: SLIDE_OLD, to: SLIDE_NEW },
  { label: 'MF Analysis slide: a fund by the name it was identified by', from: '        var rd=_fuzzy(h.name)||{};\n', to: '        var rd=_riskOf(h)||{};\n' },

  { label: 'engine: share of every equity line',
    from: '      stocks: normArr(eq_stock,eq_exp).slice(0,20).map(function(o){return {k:o.k,pct:o.pct,mcap:eq_stock_mcap[o.k]||""};})\n    };\n',
    to: '      stocks: normArr(eq_stock,eq_exp).slice(0,20).map(function(o){return {k:o.k,pct:o.pct,mcap:eq_stock_mcap[o.k]||""};}),\n' +
        '      /* CR-0019: the share of every sector and company, beside the top lists above (the Rebalancing Impact) */\n' +
        '      allPct: { sectors: pctMap(eq_sector,eq_exp), stocks: pctMap(eq_stock,eq_exp) }\n    };\n' },
  { label: 'engine: share of every debt line',
    from: '      issuers: normArr(db_issuer,db_exp).slice(0,20),\n',
    to: '      issuers: normArr(db_issuer,db_exp).slice(0,20),\n      allPct: { sectors: pctMap(db_sector,db_exp), issuers: pctMap(db_issuer,db_exp) },   /* CR-0019 */\n' },
  { label: 'engine: pctMap beside normArr',
    from: '    function normArr(obj,exp){ return Object.keys(obj).map(function(k){return {k:k,pct:exp?obj[k]/exp*100:0};}).sort(function(a,b){return b.pct-a.pct;}); }\n',
    to: '    function normArr(obj,exp){ return Object.keys(obj).map(function(k){return {k:k,pct:exp?obj[k]/exp*100:0};}).sort(function(a,b){return b.pct-a.pct;}); }\n' +
        '    function pctMap(obj,exp){ var o={}; Object.keys(obj).forEach(function(k){ o[k]=exp?obj[k]/exp*100:0; }); return o; }   /* CR-0019 */\n' },
  { label: 'impact table: true share on the other side', from: CMP_OLD, to: CMP_NEW },
  { label: 'impact table: equity sectors',
    from: "rbCmpTable('Top Sectors',ce.sectors,pe2.sectors,'k','pct')",
    to: "rbCmpTable('Top Sectors',ce.sectors,pe2.sectors,'k','pct',ce.allPct&&ce.allPct.sectors,pe2.allPct&&pe2.allPct.sectors)" },
  { label: 'impact table: companies',
    from: "rbCmpTable('Top Underlying Holdings',ce.stocks,pe2.stocks,'k','pct')",
    to: "rbCmpTable('Top Underlying Holdings',ce.stocks,pe2.stocks,'k','pct',ce.allPct&&ce.allPct.stocks,pe2.allPct&&pe2.allPct.stocks)" },
  { label: 'impact table: debt sectors',
    from: "rbCmpTable('Sector',cd.sectors,pd.sectors,'k','pct')",
    to: "rbCmpTable('Sector',cd.sectors,pd.sectors,'k','pct',cd.allPct&&cd.allPct.sectors,pd.allPct&&pd.allPct.sectors)" },
  { label: 'impact table: issuers',
    from: "rbCmpTable('Top Issuers',cd.issuers,pd.issuers,'k','pct')",
    to: "rbCmpTable('Top Issuers',cd.issuers,pd.issuers,'k','pct',cd.allPct&&cd.allPct.issuers,pd.allPct&&pd.allPct.issuers)" },
  { label: 'impact slide data: the same pairing', from: PAIR_OLD, to: PAIR_NEW },
  { label: 'impact slide data: the whole shares',
    from: '            eqMcap:pair(ce&&ce.mcap,pe&&pe.mcap), eqSectors:pair(ce&&ce.sectors,pe&&pe.sectors),\n' +
          '            eqStocks:pair(ce&&ce.stocks,pe&&pe.stocks), dbRatings:pair(cd&&cd.ratings,pd&&pd.ratings),\n' +
          '            dbSectors:pair(cd&&cd.sectors,pd&&pd.sectors), dbIssuers:pair(cd&&cd.issuers,pd&&pd.issuers) };\n',
    to: '            eqMcap:pair(ce&&ce.mcap,pe&&pe.mcap), eqSectors:pair(ce&&ce.sectors,pe&&pe.sectors,' + AP + '(ce,"sectors"),' + AP + '(pe,"sectors")),\n' +
        '            eqStocks:pair(ce&&ce.stocks,pe&&pe.stocks,' + AP + '(ce,"stocks"),' + AP + '(pe,"stocks")), dbRatings:pair(cd&&cd.ratings,pd&&pd.ratings),\n' +
        '            dbSectors:pair(cd&&cd.sectors,pd&&pd.sectors,' + AP + '(cd,"sectors"),' + AP + '(pd,"sectors")), dbIssuers:pair(cd&&cd.issuers,pd&&pd.issuers,' + AP + '(cd,"issuers"),' + AP + '(pd,"issuers")) };\n' },

  /* ---- 3. the look-through's commodity rule ---- */
  { label: 'engine: a fund that holds a commodity itself',
    from: '  // Commodity funds (gold/silver/precious-metal) — excluded from equity & debt look-through analytics\n  function isCommodity(h){\n',
    to: '  /* CR-0019: the equity and debt look-through and the overlap leave out a fund that holds a commodity itself: gold,\n' +
        '     silver, bullion or precious metals by its name or category, or the Commodity asset class. An equity fund of\n' +
        '     commodity-sector companies ("Commodities" in its name) holds shares and enters as any other equity fund. */\n' +
        '  function holdsCommodity(h){\n' +
        '    var a=String(h.asset||"").toLowerCase();\n' +
        '    if (a==="commodity"||a==="commodities") return true;\n' +
        '    return /\\b(gold|silver|bullion|precious\\s*metals?)\\b/.test(((h.name||"")+" "+(h.category||"")).toLowerCase());\n' +
        '  }\n' +
        '  // Commodity funds (gold/silver/precious-metal) — excluded from equity & debt look-through analytics\n  function isCommodity(h){\n' },
  { label: 'routing: the look-through flag',
    from: '      h.commodity = isCommodity(h);\n',
    to: '      h.commodity = isCommodity(h);\n      h.ltCommodity = h.commodity && holdsCommodity(h);   /* CR-0019: the look-through\'s own test */\n' },
  { label: 'routing: solution-fund check reads it',
    from: '      if (_cls==="MF" && !h.commodity && !/\\bfofs?\\b|fund of funds?/i.test(',
    to: '      if (_cls==="MF" && !h.ltCommodity && !/\\bfofs?\\b|fund of funds?/i.test(' },
  { label: 'routing: the exclusion reads it',
    from: '      if (h.commodity){\n        // commodity funds are EXCLUDED',
    to: '      if (h.ltCommodity){\n        // commodity funds are EXCLUDED' },
  { label: 'unmatched list reads it',
    from: '      if (!h.commodity && !_nonMf[h.pcls] && !h.eqKey',
    to: '      if (!h.ltCommodity && !_nonMf[h.pcls] && !h.eqKey' },
  { label: 'exclusion reason reads it',
    from: '      if (h.commodity) return "Commodity — excluded from look-through by design";\n',
    to: '      if (h.ltCommodity) return "Commodity — excluded from look-through by design";\n' },
  { label: 'overlap reads it',
    from: '      if (isCommodity(h)) return;  // pure commodity funds (gold/silver) excluded per spec\n',
    to: '      if (h.ltCommodity) return;  // CR-0019: funds that hold a commodity itself (gold/silver) excluded per spec\n' },
]);

/* ---- Round 2 (same change request): one fund, one set of ratios, one age ----
   a. A renamed scheme is dated by the key its record is found by (its present name), on the tab and the slide, as the
      new dashboard dates it (mf-analysis.ts ageStatus reads the identified key).
   b. The drafted rebalancing rationale reads the ratios through the same five-year gate and mask as the tab.
   c. Line 23 of data/owner/fund-aliases.json (the Moderator's decision D233, 18 Dec 2026): the former ICICI Pru Pharma
      Healthcare & Diagnostics (P.H.D) Fund is ICICI Pru Healthcare Fund.
   A separate applyPatch, so a page that carries the edits above takes only these, and a base page takes both. */
applyPatch('CR-0019 round 2: the age of a renamed scheme, the gate in the rationale, line 23', [
  { label: 'matcher note: the rule in plain words',
    from: "a record that shares only part of the name is another fund's and is not used.",
    to: "a record that shares only part of the name is not used." },
  { label: 'renamed schemes: line 23',
    from: '"baroda best in class strategy fund":["Baroda BNP Paribas ESG Best-in-class Strategy Fund-Reg(G)","Baroda BNP Paribas ESG Best-in-class Strategy Fund(G)-Direct Plan"]};\n',
    to: '"baroda best in class strategy fund":["Baroda BNP Paribas ESG Best-in-class Strategy Fund-Reg(G)","Baroda BNP Paribas ESG Best-in-class Strategy Fund(G)-Direct Plan"],' +
        '"icici pru pharma healthcare diagnostics p h d fund":["ICICI Pru Healthcare Fund-(G)","ICICI Pru Healthcare Fund-(G)-Direct Plan"]};\n' },
  { label: 'matcher: the holding as the gate dates it',
    from: '    return match;\n  }\n  try{ window.MFA_GATE=',
    to: '    /* the holding as the five-year gate reads it: a renamed scheme is dated by its present name, the key its record\n' +
        '       is found by; any other holding as it stands */\n' +
        '    match.gateHolding=function(h){ var t=mfaRenamed(h&&h.name,perf); return t?Object.assign({},h,{perfKey:t}):h; };\n' +
        '    return match;\n  }\n  try{ window.MFA_GATE=' },
  { label: 'tab: the gate dates a renamed scheme by its present name',
    from: "window.MFA_GATE.status(h,rd,activeRef,(model.meta.dataDates.risk||model.meta.dataDates.performance))",
    to: "window.MFA_GATE.status((_ownRisk?_ownRisk.gateHolding(h):h),rd,activeRef,(model.meta.dataDates.risk||model.meta.dataDates.performance))" },
  { label: 'slide: the same',
    from: "window.MFA_GATE.status(h,rd,REF,(model.meta.dataDates.risk||model.meta.dataDates.performance))",
    to: "window.MFA_GATE.status((_ownRisk?_ownRisk.gateHolding(h):h),rd,REF,(model.meta.dataDates.risk||model.meta.dataDates.performance))" },
  { label: 'rebalancing rationale: the same gate and mask as the tab',
    from: "        var _r=riskOf(hh);\n        if(!_r){ _mfaMiss[hh.name]=1; return; }\n",
    to: "        var _r=riskOf(hh);\n        if(!_r){ _mfaMiss[hh.name]=1; return; }\n" +
        "        /* CR-0019: a fund the tab blanks (under five years, or its age unknown) has no ratios here either */\n" +
        "        if(window.MFA_GATE && window.MFA_GATE.status((_ownRisk?_ownRisk.gateHolding(hh):hh),_r,activeRef,(model.meta.dataDates.risk||model.meta.dataDates.performance))!=='ok') _r=window.MFA_GATE.mask(_r);\n" },
]);

/* ---- Round 3 (D233, the Moderator, 18 Dec 2026): a fund held under its present name whose risk record is still filed
   under a former name takes that record. Asked only when the fund has no record of its own; the former names are the
   renamed-scheme list read the other way round (present name -> old names, by the Regular and Direct targets); the same
   matcher, the same plan rule, the same age gate. The new dashboard does the same (mf-analysis.ts formerRecord). */
const FORMER = JSON.stringify({
  "ICICI Pru Large Cap Fund(G)": ["ICICI Pru Bluechip Fund"],
  "ICICI Pru Large Cap Fund(G)-Direct Plan": ["ICICI Pru Bluechip Fund"],
  "SBI ELSS Tax Saver Fund-Reg(G)": ["SBI Long Term Equity Fund"],
  "SBI ELSS Tax Saver Fund(G)-Direct Plan": ["SBI Long Term Equity Fund"],
  "Axis ELSS-Tax Saver Fund-Reg(G)": ["Axis Long Term Equity Fund"],
  "Axis ELSS-Tax Saver Fund(G)-Direct Plan": ["Axis Long Term Equity Fund"],
  "ICICI Pru ELSS-Tax Saver Fund(G)": ["ICICI Pru Long Term Equity Fund (Tax Saving)"],
  "ICICI Pru ELSS-Tax Saver Fund(G)-Direct Plan": ["ICICI Pru Long Term Equity Fund (Tax Saving)"],
  "HDFC Flexi Cap Fund(G)": ["HDFC Equity Fund"],
  "HDFC Flexi Cap Fund(G)-Direct Plan": ["HDFC Equity Fund"],
  "UTI Flexi Cap Fund-Reg(G)": ["UTI Equity Fund"],
  "UTI Flexi Cap Fund(G)-Direct Plan": ["UTI Equity Fund"],
  "Kotak Mid Cap Fund-Reg(G)": ["Kotak Emerging Equity Fund"],
  "Kotak Mid Cap Fund(G)-Direct Plan": ["Kotak Emerging Equity Fund"],
  "Aditya Birla SL Large Cap Fund-Reg(G)": ["Aditya Birla SL Frontline Equity Fund"],
  "Aditya Birla SL Large Cap Fund(G)-Direct Plan": ["Aditya Birla SL Frontline Equity Fund"],
  "Aditya Birla SL Flexi Cap Fund-Reg(G)": ["Aditya Birla SL Equity Fund"],
  "Aditya Birla SL Flexi Cap Fund(G)-Direct Plan": ["Aditya Birla SL Equity Fund"],
  "Aditya Birla SL Aggressive Hybrid Fund(G)": ["Aditya Birla SL Equity Hybrid '95 Fund"],
  "Aditya Birla SL Aggressive Hybrid Fund(G)-Direct Plan": ["Aditya Birla SL Equity Hybrid '95 Fund"],
  "Kotak Flexi Cap Fund(G)": ["Kotak Standard Multicap Fund"],
  "Kotak Flexi Cap Fund(G)-Direct Plan": ["Kotak Standard Multicap Fund"],
  "Motilal Oswal Flexi Cap Fund-Reg(G)": ["Motilal Oswal Multicap 35 Fund"],
  "Motilal Oswal Flexi Cap Fund(G)-Direct Plan": ["Motilal Oswal Multicap 35 Fund"],
  "Franklin India Flexi Cap Fund(G)": ["Franklin India Equity Fund"],
  "Franklin India Flexi Cap Fund(G)-Direct Plan": ["Franklin India Equity Fund"],
  "ICICI Pru Aggressive Hybrid Fund(G)": ["ICICI Pru Equity & Debt Fund"],
  "ICICI Pru Aggressive Hybrid Fund(G)-Direct Plan": ["ICICI Pru Equity & Debt Fund"],
  "Canara Rob Aggressive Hybrid Fund-Reg(G)": ["Canara Rob Equity Hybrid Fund"],
  "Canara Rob Aggressive Hybrid Fund(G)-Direct Plan": ["Canara Rob Equity Hybrid Fund"],
  "ICICI Pru Conservative Hybrid Fund-Reg(G)": ["ICICI Pru Regular Savings Fund"],
  "ICICI Pru Conservative Hybrid Fund(G)-Direct Plan": ["ICICI Pru Regular Savings Fund"],
  "UTI Focused Fund-Reg(G)": ["UTI Focused Fund (30 stocks)"],
  "UTI Focused Fund(G)-Direct Plan": ["UTI Focused Fund (30 stocks)"],
  "Kotak Infra & Eco Reform Fund(G)": ["Kotak Infrastructure & Economic Reform Fund","Kotak Infrastructure & Economic Reform Fund - Standard Plan"],
  "Kotak Infra & Eco Reform Fund(G)-Direct Plan": ["Kotak Infrastructure & Economic Reform Fund","Kotak Infrastructure & Economic Reform Fund - Standard Plan"],
  "Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)": ["Navi Nifty Smallcap 250 Momentum quality index fund"],
  "Navi Nifty Smallcap250 Momentum Quality 100 Index Fund(G)-Direct Plan": ["Navi Nifty Smallcap 250 Momentum quality index fund"],
  "Baroda BNP Paribas ESG Best-in-class Strategy Fund-Reg(G)": ["Baroda BNP Paribas Best-in-Class Strategy Fund"],
  "Baroda BNP Paribas ESG Best-in-class Strategy Fund(G)-Direct Plan": ["Baroda BNP Paribas Best-in-Class Strategy Fund"],
  "ICICI Pru Healthcare Fund-(G)": ["ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund"],
  "ICICI Pru Healthcare Fund-(G)-Direct Plan": ["ICICI Pru Pharma Healthcare & Diagnostics (P.H.D) Fund"],
});
applyPatch('CR-0019 round 3: a record filed under a former name (D233)', [
  { label: 'former names, by present name',
    from: '  function mfaRenamed(name,perf){\n',
    to: '  /* D233: the renamed-scheme list read the other way round: present name (Regular and Direct) -> its former names */\n' +
        '  var MFA_FORMER=' + FORMER + ';\n' +
        '  function mfaRenamed(name,perf){\n' },
  { label: 'matcher: a record filed under a former name, only when the fund has none of its own',
    from: '    match.ofHolding=function(h){ return match(idOf(h))||match(h&&h.name); };\n' +
          '    match.keyOfHolding=function(h){ return keyOf(idOf(h))||keyOf(h&&h.name); };\n',
    to: '    /* D233: a fund without a record of its own takes the record filed under a former name the list gives its\n' +
        '       identified key, through the same matcher and in the same plan (a Regular plan never takes a Direct record) */\n' +
        '    function formerKey(id){\n' +
        '      if(!id||!mfaHas(MFA_FORMER,id)) return null;\n' +
        '      for(var l=MFA_FORMER[id], i=0, k; i<l.length; i++){ k=keyOf(dir(id)?l[i]+\' Direct Plan\':l[i]); if(k!=null) return k; }\n' +
        '      return null;\n' +
        '    }\n' +
        '    match.formerKeyOf=formerKey;\n' +
        '    match.keyOfHolding=function(h){ var id=idOf(h); return keyOf(id)||keyOf(h&&h.name)||formerKey(id); };\n' +
        '    match.ofHolding=function(h){ var k=match.keyOfHolding(h); return k==null?null:table[k]; };\n' },
]);
