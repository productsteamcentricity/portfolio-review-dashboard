/* ============================================================================
   2026-12-21 — W-209 (CR-0024): the IPS Profile Compliance "Single Scheme
   exposure" row reads a scheme's total in the scope under review.

   Before: the row read the largest single holding row of the book.
   Now (UI script, window.getIPSData, the "concentration" block): the row is
   about schemes; their holdings are added up by line first, and the row
   reads the largest line:
     - a mutual fund or SIF is its matched scheme (perfKey) whatever the plan
       or option: ENGINE.normalize drops the plan and option words, so Regular
       and Direct, Growth and IDCW of one scheme are one line, and two schemes
       of one house stay two;
     - a PMS strategy or an AIF is its matched record, by its exact key;
     - a pooled fund of a product-class rule that is no security (GIFT City
       funds, Offshore funds) has no record: by its name;
     - a fund that is not identified joins the line its name as written gives
       under the same key (normalised for a mutual fund, SIF or pooled fund,
       exact for a PMS or AIF): the one matched scheme of that key, else the
       other unmatched holdings of it; never a fuzzy guess, and two matched
       schemes are never joined;
     - a directly held share or bond, a fixed deposit, a REIT or InvIT and P2P
       lending are not on this row (the single-stock and single-issuer rows).
   The slide shortens a long scheme name at a word so the row stays on one
   line (the new dashboard's fitParticulars, with an estimate of the width).
   The total is within the model's own holdings, so a client's model gives
   that client's total. The tab and the slide name the line in the row's
   Particulars; the tab lists the holdings added under the table. The new
   dashboard's app/src/engine/ips.ts (schemeLineKeys) keys its holdings the
   same way and writes the same texts.

   Anchors (narrow, so the script stacks with other patches in any order):
   getIPSData's single-scheme lines and its return line (UI script); the
   Particulars cell and the table wrapper of renderIPS (UI script); the
   "ips" slide's row list (exporters script).
   Pinned by tools/regression/CR-0024-ips-single-scheme.js.

     node tools/patches/2026-12-21-cr0024-ips-single-scheme.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const SCHEME_OLD =
  '    if(model.holdings&&model.holdings.length&&totalCMV){\n' +
  '      var mx=0; model.holdings.forEach(function(h){if((h.cmvCr||0)>mx)mx=h.cmvCr;});\n' +
  '      snScheme=mx/totalCMV;\n' +
  '    }\n';

const SCHEME_NEW = String.raw`    /* CR-0024: the row is about schemes: the largest scheme line in the scope, its holdings added. A mutual fund or SIF is
       its matched scheme whatever the plan or option (normalize drops the plan and option words), a PMS strategy or an AIF
       its record by its exact key, a pooled fund of a product-class rule that is no security (GIFT City, offshore) its
       name; a fund not identified joins the line its name as written gives under the same key: the one matched scheme of
       that key, else the other unmatched holdings of it (two matched schemes are never joined). A share, a bond, a deposit,
       a REIT or InvIT and P2P lending are no scheme (the single-stock and single-issuer rows read them). The new dashboard's
       engine/ips.ts schemeLineKeys. The first line in file order wins a tie. */
    var snSchemeOf=null;
    if(model.holdings&&model.holdings.length&&totalCMV){
      var _NOTF={'US-dollar bonds (through LRS)':1,'Rupee bonds and NCDs':1,'Fixed deposits':1,'REITs and InvITs':1,'Unlisted shares':1,'P2P lending':1};
      var _nk=function(t){ return E.normalize(t).join(' '); };
      var _ids=model.holdings.map(function(h){
        if(h.directEquity) return null;
        var c=h.pcls||'', cls=(c==='MF'||c==='SIF'||c==='PMS'||c==='AIF')?c:(_NOTF[c]?null:'FUND');
        if(!cls) return null;
        var mk=(h.perfKey&&h.perfSrc===cls)?h.perfKey:null;
        if(cls==='PMS'||cls==='AIF') return {cls:cls,record:mk,written:h.name||''};
        return {cls:cls,record:mk===null?null:_nk(mk),written:_nk(h.name)};
      });
      var _own=Object.create(null), _o=function(k,r){ (_own[k]||(_own[k]=Object.create(null)))[r]=1; };
      _ids.forEach(function(id){ if(!id||id.record===null) return; var r=id.cls+':'+id.record; _o(r,r); if(id.written) _o(id.cls+':'+id.written,r); });
      var _sl=Object.create(null), _slo=[];
      model.holdings.forEach(function(h,i){
        var id=_ids[i], k; if(!id) return;
        if(id.record!==null) k=id.cls+':'+id.record;
        else if(!id.written) k='row:'+i;
        else { var w=id.cls+':'+id.written, o=_own[w]?Object.keys(_own[w]):[]; k=o.length===1?o[0]:'name:'+w; }
        var v=h.cmvCr||0, l=_sl[k];
        if(!l){ l=_sl[k]={name:h.name||'',cmv:0,top:v,holdings:[]}; _slo.push(l); }
        else if(v>l.top){ l.top=v; l.name=h.name||''; }
        l.cmv+=v; l.holdings.push({name:h.name||'',client:h.client||'',cmv:v});
      });
      var mx=0; _slo.forEach(function(l){ if(l.cmv>mx){ mx=l.cmv; snSchemeOf=l; } });
      snScheme=mx/totalCMV;
    }
    var _snPct=function(v){ return (v*100).toFixed(2)+'%'; };
    var SCHEME_RULE='A scheme is one line whatever its plan, option, folio or holder; a PMS strategy or an AIF is one line by its record; a fund not identified joins the line its name gives; a share, a bond, a deposit, a REIT or InvIT is no scheme and is not on this row.';
    var _snSuffix=function(l){ return l.holdings.length>1?' ('+l.holdings.length+' holdings)':''; };
    /* the row's Particulars name the line, and the holdings it adds */
    var schemeParticulars=function(base){ var l=snSchemeOf; if(!l||snScheme==null) return base; return base+': '+l.name+_snSuffix(l); };
    /* on a slide: one line; the name cut after its last whole word that fits, with "..." (the new dashboard's fitParticulars) */
    var schemeFit=function(base,fits){ var l=snSchemeOf; if(!l||snScheme==null) return base;
      var sfx=_snSuffix(l), whole=base+': '+l.name+sfx, n, t, ws=l.name.split(' ');
      if(fits(whole)) return whole;
      for(n=ws.length-1;n>=1;n--){ t=base+': '+ws.slice(0,n).join(' ')+'...'+sfx; if(fits(t)) return t; }
      for(n=l.name.length-1;n>=1;n--){ t=base+': '+l.name.slice(0,n)+'...'+sfx; if(fits(t)) return t; }
      return base+sfx; };
    var schemeEvidence=function(){ var l=snSchemeOf, a=snScheme; if(!l||a==null) return null;
      var parts=l.holdings.length>1?', '+l.holdings.length+' holdings added together: '+l.holdings.map(function(x){
        return x.name+(x.client?' ('+x.client+')':'')+' '+_snPct(x.cmv/l.cmv*a); }).join('; '):', one holding';
      return 'Single Scheme exposure: '+l.name+', '+_snPct(a)+' of the book'+parts+'. '+SCHEME_RULE; };
`;

const RET_OLD = 'return {profs:PROFS,rows:IPS_ROWS,actuals:ACTUALS,';
const RET_NEW = 'return {profs:PROFS,rows:IPS_ROWS,actuals:ACTUALS,snSchemeOf:snSchemeOf,schemeParticulars:schemeParticulars,schemeEvidence:schemeEvidence,schemeFit:schemeFit,   /* CR-0024 */\n      ';

const CELL_OLD = `        html+='<td class="ips-part-cell'+(isNewSec?' ips-part-bold':'')+'">'+row[2]+'</td>';\n`;
const CELL_NEW = String.raw`        var _part=(calcKey==='snScheme'&&_IPS.schemeParticulars)?_IPS.schemeParticulars(row[2]):row[2];   /* CR-0024: the line it reads */
        html+='<td class="ips-part-cell'+(isNewSec?' ips-part-bold':'')+'">'+(_part===row[2]?row[2]:_part.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'))+'</td>';
`;

const WRAP_OLD = `      '<div id="ips-tbl-wrap">'+buildTable(storedProf)+'</div>'+\n`;
const WRAP_NEW = String.raw`      '<div id="ips-tbl-wrap">'+buildTable(storedProf)+'</div>'+
      /* CR-0024: the holdings the Single Scheme row adds */
      ((_IPS.schemeEvidence&&_IPS.schemeEvidence())?'<p class="ips-note ips-scheme-note">'+_IPS.schemeEvidence().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</p>':'')+
`;

const SLIDE_OLD = 'disp.push({sec:curSec,sub:curSub,part:part,';
/* the Particulars column is 3.7 in at 6.8 pt with 0.1 in cell margins: 252 pt of text. The width is estimated per character
   (em: M W 0.95, other capitals 0.72, m w 0.8, other small letters 0.52, digits 0.56, the rest 0.35), at least Cambria's own
   width for every name of the fund and stock tables (measured: the real width is at most 0.912 of the estimate) */
const SLIDE_NEW = "disp.push({sec:curSec,sub:curSub,part:(ck==='snScheme'&&D.schemeFit?D.schemeFit(part,function(t){ var em=0; for(var j=0;j<t.length;j++){ var c=t.charAt(j); em+=/[MW]/.test(c)?0.95:/[A-Z]/.test(c)?0.72:/[mw]/.test(c)?0.8:/[a-z]/.test(c)?0.52:/[0-9]/.test(c)?0.56:0.35; } return em*6.8<=252; }):part),   /* CR-0024: one line */\n          ";

applyPatch('CR-0024 IPS single-scheme row: a scheme\'s total in scope', [
  { label: 'getIPSData: the single-scheme row adds a scheme\'s holdings', from: SCHEME_OLD, to: SCHEME_NEW },
  { label: 'getIPSData: the line and its texts returned', from: RET_OLD, to: RET_NEW },
  { label: 'IPS tab: the row names the line', from: CELL_OLD, to: CELL_NEW },
  { label: 'IPS tab: the holdings added, under the table', from: WRAP_OLD, to: WRAP_NEW },
  { label: 'IPS slide: the row names the line', from: SLIDE_OLD, to: SLIDE_NEW },
]);
