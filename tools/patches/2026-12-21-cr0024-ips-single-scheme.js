/* ============================================================================
   2026-12-21 — W-209 (CR-0024): the IPS Profile Compliance "Single Scheme
   exposure" row reads a scheme's total in the scope under review.

   Before: the row read the largest single holding row of the book.
   Now (UI script, window.getIPSData, the "concentration" block): the holdings
   are added up by line first, and the row reads the largest line:
     - a mutual fund or SIF is its matched scheme (perfKey) whatever the plan
       or option: ENGINE.normalize drops the plan and option words, so Regular
       and Direct, Growth and IDCW of one scheme are one line, and two schemes
       of one house stay two;
     - a PMS strategy or an AIF is its matched record, by its exact key;
     - a fund that is not identified joins only holdings of the same name as
       written;
     - a share, a bond and every other product stay each holding apart.
   The total is within the model's own holdings, so a client's model gives
   that client's total. The tab and the slide name the line in the row's
   Particulars; the tab lists the holdings added under the table. The new
   dashboard's app/src/engine/ips.ts (schemeLineKey) keys its holdings the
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

const SCHEME_NEW = String.raw`    /* CR-0024: the largest line in the scope, its holdings added: a mutual fund or SIF is its matched scheme whatever the
       plan or option (normalize drops the plan and option words), a PMS strategy or an AIF its record by its exact key, a
       fund not identified joins only the same name as written; a share, a bond and every other product is each holding
       apart (the new dashboard's engine/ips.ts schemeLineKey). The first line in file order wins a tie. */
    var snSchemeOf=null;
    if(model.holdings&&model.holdings.length&&totalCMV){
      var _sl={}, _slo=[];
      model.holdings.forEach(function(h,i){
        var fund=!h.directEquity&&/^(MF|SIF|PMS|AIF)$/.test(h.pcls||''), k;
        if(fund&&h.perfKey&&(h.perfSrc==='MF'||h.perfSrc==='SIF')) k=h.perfSrc+':'+E.normalize(h.perfKey).join(' ');
        else if(fund&&h.perfKey&&(h.perfSrc==='PMS'||h.perfSrc==='AIF')) k=h.perfSrc+':'+h.perfKey;
        else if(fund) k='name:'+(h.name||'');
        else k='row:'+i;
        var v=h.cmvCr||0, l=_sl[k];
        if(!l){ l=_sl[k]={name:h.name||'',cmv:0,top:v,holdings:[]}; _slo.push(l); }
        else if(v>l.top){ l.top=v; l.name=h.name||''; }
        l.cmv+=v; l.holdings.push({name:h.name||'',client:h.client||'',cmv:v});
      });
      var mx=0; _slo.forEach(function(l){ if(l.cmv>mx){ mx=l.cmv; snSchemeOf=l; } });
      snScheme=mx/totalCMV;
    }
    var _snPct=function(v){ return (v*100).toFixed(2)+'%'; };
    var SCHEME_RULE='A scheme is one line whatever its plan, option, folio or holder; a PMS strategy or an AIF is one line by its record; a share or a bond is each holding apart; a name not identified joins only holdings of the same name.';
    /* the row's Particulars name the line, and the holdings it adds */
    var schemeParticulars=function(base){ var l=snSchemeOf; if(!l||snScheme==null) return base;
      return base+': '+l.name+(l.holdings.length>1?' ('+l.holdings.length+' holdings)':''); };
    var schemeEvidence=function(){ var l=snSchemeOf, a=snScheme; if(!l||a==null) return null;
      var parts=l.holdings.length>1?', '+l.holdings.length+' holdings added together: '+l.holdings.map(function(x){
        return x.name+(x.client?' ('+x.client+')':'')+' '+_snPct(x.cmv/l.cmv*a); }).join('; '):', one holding';
      return 'Single Scheme exposure: '+l.name+', '+_snPct(a)+' of the book'+parts+'. '+SCHEME_RULE; };
`;

const RET_OLD = 'return {profs:PROFS,rows:IPS_ROWS,actuals:ACTUALS,';
const RET_NEW = 'return {profs:PROFS,rows:IPS_ROWS,actuals:ACTUALS,snSchemeOf:snSchemeOf,schemeParticulars:schemeParticulars,schemeEvidence:schemeEvidence,   /* CR-0024 */\n      ';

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
const SLIDE_NEW = "disp.push({sec:curSec,sub:curSub,part:(ck==='snScheme'&&D.schemeParticulars?D.schemeParticulars(part):part),   /* CR-0024 */\n          ";

applyPatch('CR-0024 IPS single-scheme row: a scheme\'s total in scope', [
  { label: 'getIPSData: the single-scheme row adds a scheme\'s holdings', from: SCHEME_OLD, to: SCHEME_NEW },
  { label: 'getIPSData: the line and its texts returned', from: RET_OLD, to: RET_NEW },
  { label: 'IPS tab: the row names the line', from: CELL_OLD, to: CELL_NEW },
  { label: 'IPS tab: the holdings added, under the table', from: WRAP_OLD, to: WRAP_NEW },
  { label: 'IPS slide: the row names the line', from: SLIDE_OLD, to: SLIDE_NEW },
]);
