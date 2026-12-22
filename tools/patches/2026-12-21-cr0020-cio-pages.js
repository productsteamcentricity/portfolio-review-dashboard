/* ============================================================================
   2026-12-21 — W-206 (CR-0020 part B): the two CIO pages on the current
   dashboard, screen and deck, from ENGINE.insights (the shared insight engine
   the new dashboard prints its pages from; 2026-12-21-cr0020-cio-engine.js).

   Screen (block 11):
     - "Portfolio Observations" (tab cio) opens the Portfolio Update section;
       "Mutual Funds: how many funds do the same job" (tab cio2) follows the
       Overlap tab. Both are in the right-hand list and the slide picker.
     - Page 1: the overall view, Needs attention, What is right, To confirm,
       Nothing to report, each item with its evidence ("Show evidence": the
       funds, pairs, companies, holdings and figures with source and date, and
       the tests it rests on), "Edit" (the analyst's text is kept with the
       finding's ids and fingerprint, marked when the figures changed since)
       and an "In the deck" tick (on for the overall view, Needs attention and
       What is right; off for To confirm and Nothing to report).
     - Page 2: the engine's opening and lines, the categories, the funds with
       their reading (the owner's label set), the closest pairs and the
       companies held across funds; the matrix itself stays on the Overlap tab.
     - The scope is the page's look-through scope switch (Family Level or one
       client, as on the Analytics tab; the same buttons sit on page 1); the
       IPS profile is the IPS tab's and the cost the cost section's.
     - Edits and ticks are family data: resetFamilyState clears them (KI-001).
   Deck (block 08): page 1 first in the Portfolio Update section, page 2 after
     the Overlap Matrix; title band and foot band of the house layout, editable
     text boxes and real tables, never a picture. The ticked items print as the
     analyst left them; a stale edit, or one the deck's text check refuses,
     prints the engine's text and the foot says so. The earlier Observations
     and SWOT slides are not touched.
   Workbook (block 08, round 2): the new dashboard's two sheets, Portfolio Observations and Funds Doing the Same Job, last.
   Pinned by tools/regression/CR-0020-cio-pages.js.

     node tools/patches/2026-12-21-cr0020-cio-pages.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const UI = String.raw`  /* ===== CR-0020 (W-206): the CIO pages, from ENGINE.insights (the new dashboard's engine and view-models) ===== */
  var CIO_ST={edits:{},ticks:{},evidence:{}}, CIO_RUN=null, CIO_DRAWN=false;
  function cioEsc(t){ return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function cioScopeLabel(){ return anScope?anScope:'Family Level'; }
  /* the engine on the scope the page shows; one run per model, scope, IPS profile and cost */
  function cioRun(){
    if(!model||!E.insights) return {why:'The CIO pages are not drawn: the engine is not loaded.'};
    /* W-235 (review V-203 recheck): an engine that could not load says so, before any other check */
    if(E.insights.loadWhy!=null) return {why:'The CIO pages could not be loaded: the insight engine could not load in this browser ('+E.insights.loadWhy+').'};
    var m=analyticsSrc(), asOf=E.insights.isoDate(model.meta&&model.meta.asOnDate);
    if(!asOf) return {why:'The CIO pages are not drawn: the review has no as-on date.'};
    var pi=2; try{ pi=parseInt(localStorage.getItem('ips_profile_idx')||'2',10); }catch(e){} if(!(pi>=0&&pi<=4)) pi=2;
    var cd=window.__COST_DATA||null, full=window.__PORT_COST_FULL;
    var key=[anScope||'', pi, full==null?'':full, cd&&cd.isRegular?'R':'D', cd&&cd.dist||'', JSON.stringify(window.COST_OVERRIDES||{})].join('|');
    if(CIO_RUN&&CIO_RUN.m===m&&CIO_RUN.key===key) return CIO_RUN.out;
    var out;
    try{
      var I=window.getIPSData?window.getIPSData(m):null;
      out=E.insights.run({model:m, familyModel:anScope?model:null, scopeKey:anScope?('client:'+anScope):'family', asOf:asOf, ref:activeRef, erTable:window.MF_ER_TABLE||null,
        ips:I?{profileIdx:pi, profs:I.profs, rows:I.rows, actuals:I.actuals, schemeLine:I.snSchemeOf||null}:null,
        cost:cd?{schemes:cd.schemes, isRegular:cd.isRegular, dist:cd.dist, fullWtdSum:(full==null?null:full), overrides:window.COST_OVERRIDES||{}}:null});
    }catch(e){ console.error('[Centricity] CIO pages:',e); out={why:'The CIO pages could not be computed: '+(e&&e.message||e)+'.'}; }
    CIO_RUN={m:m,key:key,out:out};
    return out;
  }
  function cioScopeBar(){
    if(!(model&&model.clients&&model.clients.length>=2)) return '';
    var mk=function(sc,l){ var on=((sc||null)===anScope);
      return '<button type="button" class="cio-sc" data-sc="'+cioEsc(sc||'')+'" style="font-family:Cambria;font-size:12.5px;padding:4px 11px;margin:0 6px 6px 0;border:1px solid #BD9568;border-radius:4px;cursor:pointer;background:'+(on?'#BD9568':'#FFFFFF')+';color:'+(on?'#FFFFFF':'#000000')+';font-weight:'+(on?'bold':'normal')+';">'+cioEsc(l)+'</button>'; };
    return '<div style="display:flex;align-items:center;flex-wrap:wrap;margin:0 0 6px;"><span style="font-size:12.5px;font-weight:bold;margin:0 8px 6px 0;">Scope:</span>'+
      mk(null,'Family Level')+model.clients.map(function(c){ return mk(c.name,c.name); }).join('')+'<span style="font-size:11px;color:#666;margin:0 0 6px 4px;">(the look-through scope of the Analytics tab)</span></div>';
  }
  /* the evidence panel: the shared view-model's plain words (insights/evidence-labels.ts via views/cio-pages-vm.ts), the same
     tables as the new dashboard's; the tests' and figures' ids only in data attributes (W-206 round 2) */
  function cioEvidence(ev){
    var t=function(cap,head,rows){ if(!rows.length) return ''; return '<table class="cz cio-evt" style="margin:6px 0 10px;font-size:11.5px;"><caption style="text-align:left;font-weight:bold;color:#5C3E17;padding:2px 0;">'+cioEsc(cap)+'</caption><tr>'+head.map(function(h){return '<th>'+cioEsc(h)+'</th>';}).join('')+'</tr>'+
      rows.map(function(r){ return '<tr>'+r.map(function(c){return '<td>'+cioEsc(c)+'</td>';}).join('')+'</tr>'; }).join('')+'</table>'; };
    return '<div class="cio-evidence" data-tests="'+cioEsc(ev.ids.tests.join(' '))+'" data-figures="'+cioEsc(ev.ids.figures.join(' '))+'" style="margin:4px 0 8px 18px;">'+
      t('The funds behind it',['Fund','Value','Share of the portfolio'],ev.funds.map(function(r){return [r.label,r.value,r.share];}))+
      t('Pairs of funds and their overlap',['Fund','Fund','Holdings in common','Companies in common'],ev.pairs.map(function(r){return [r.a,r.b,r.overlap,r.common];}))+
      t('Companies held through more than one holding',['Company','Held through','Combined exposure'],ev.companies.map(function(r){return [r.label,r.routes,r.value];}))+
      t('Each fund\'s contribution to the combined exposure',['Company','Through','Amount','Share of the company\'s exposure'],ev.contributions.map(function(r){return [r.company,r.fund,r.value,r.share];}))+
      t('The holdings behind it',['Holding','Value','Share of the portfolio','Plan','Distributor'],ev.holdings.map(function(r){return [r.name,r.value,r.share,r.plan,r.distributor];}))+
      t('The figures, what they are read on, and where they come from',['Figure','Value','Read on','Source','Data as of'],ev.figures.map(function(r){return [r.label,r.value,r.base,r.source,r.asOf];}))+
      (ev.more.length?'<ul style="font-size:11.5px;margin:4px 0;">'+ev.more.map(function(x){return '<li>'+cioEsc(x)+'</li>';}).join('')+'</ul>':'')+
      '<div class="cio-basis" style="font-size:11px;color:#666;">'+cioEsc(ev.basis)+'</div></div>';
  }
  window.__CIO_EVIDENCE_HTML=cioEvidence;   /* the regression test lints the panel the page draws */
  function cioItem(it, numbered, n){
    var k=cioEsc(it.key), open=!!CIO_ST.evidence[it.key];
    return '<div class="cio-item" data-key="'+k+'" style="margin:0 0 10px;font-size:13px;line-height:1.5;">'+
      (numbered?('<b>'+n+'.</b> '):'')+cioEsc(it.text)+(it.tag?' <span style="font-size:11px;color:#5C3E17;background:#FFF8E1;border:1px solid #DBC8B2;border-radius:3px;padding:0 4px;">'+cioEsc(it.tag)+'</span>':'')+
      (it.edit?' <span style="font-size:11px;color:#5C3E17;font-style:italic;">(edited'+(it.edit.stale?': '+cioEsc(E.insights.words.stale):'')+')</span>':'')+
      '<div style="font-size:11.5px;color:#5C3E17;margin-top:2px;">'+
      '<label style="cursor:pointer;margin-right:14px;"><input type="checkbox" class="cio-tick" data-key="'+k+'"'+(it.inDeck?' checked':'')+'> In the deck</label>'+
      '<details style="display:inline-block;vertical-align:top;margin-right:14px;"><summary style="cursor:pointer;">Edit</summary><textarea class="cio-text" data-key="'+k+'" rows="4" style="width:640px;max-width:95%;font-family:Cambria;font-size:12.5px;display:block;margin:4px 0;">'+cioEsc(it.text)+'</textarea>'+
      '<button type="button" class="cio-save" data-key="'+k+'" style="font-family:Cambria;font-size:12px;margin-right:6px;">Save</button>'+
      (it.edit?'<button type="button" class="cio-revert" data-key="'+k+'" style="font-family:Cambria;font-size:12px;">Back to the engine\'s text</button>':'')+
      '</details>'+
      '<details class="cio-ev" data-key="'+k+'"'+(open?' open':'')+' style="display:block;"><summary style="cursor:pointer;">Show evidence</summary>'+(open?cioEvidence(it.evidence):'')+'</details>'+
      '</div></div>';
  }
  /* the deck's content: the scope shown, page 1 as the analyst left it, page 2 */
  function cioDeckOf(r,vm1,vm2){
    if(!model) return;
    model.cioDeck=(vm1||vm2)?{scope:cioScopeLabel(), asOn:model.meta.asOnDate, version:E.insights.version, page1:vm1?E.insights.deckPage1(vm1):null, page2:vm2||null}:null;
    /* the workbook's two sheets (the new dashboard's), built only when the workbook is written */
    var sc=cioScopeLabel(), st={edits:CIO_ST.edits, ticks:CIO_ST.ticks};
    model.cioXlsxOf=function(){ return E.insights.sheets(r, st, sc); };
  }
  function renderCio(){
    var s1=document.getElementById('s-cio'), s2=document.getElementById('s-cio2');
    if(!model){ if(s1) s1.innerHTML=''; if(s2) s2.innerHTML=''; return; }
    var r=cioRun(); CIO_DRAWN=true;
    if(r.why){ model.cioDeck=null; model.cioXlsxOf=function(){ return E.insights.sheets(r, {edits:{},ticks:{}}, cioScopeLabel()); }; if(s1) s1.innerHTML=dlBar('cio')+'<div class="card"><p>'+cioEsc(r.why)+'</p></div>'; if(s2) s2.innerHTML=''; return; }
    var vm1=E.insights.page1(r,CIO_ST), vm2=E.insights.page2(r);
    cioDeckOf(r,vm1,vm2);
    var sub='<div class="sub">Scope: <b>'+cioEsc(cioScopeLabel())+'</b> · as on '+cioEsc(model.meta.asOnDate)+' · IPS profile and portfolio cost as set on the IPS Profile and Portfolio Cost tabs.</div>';
    if(s1){
      var h='';
      if(!vm1) h='<p>'+cioEsc('No observation: the portfolio has no value.')+'</p>';
      else vm1.sections.forEach(function(sec){
        if(!sec.items.length) return;
        h+='<h4 style="margin:14px 0 6px;color:#BD9568;font-size:13px;letter-spacing:.03em;text-transform:uppercase;">'+cioEsc(sec.heading)+'</h4>';
        sec.items.forEach(function(it,i){ h+=cioItem(it, sec.kind==='attention', i+1); });
      });
      s1.innerHTML=dlBar('cio')+'<div class="card"><h3>'+cioEsc(E.insights.words.page1Title)+'</h3>'+sub+cioScopeBar()+h+'</div>';
      Array.prototype.forEach.call(s1.querySelectorAll('.cio-sc'),function(b){ b.onclick=function(){ anScope=b.dataset.sc||null; try{ renderAnalytics(); }catch(e){} renderCio(); }; });
      Array.prototype.forEach.call(s1.querySelectorAll('.cio-tick'),function(b){ b.onchange=function(){ CIO_ST.ticks[b.dataset.key]=!!b.checked; var x=cioRun(); if(!x.why) cioDeckOf(x,E.insights.page1(x,CIO_ST),E.insights.page2(x)); }; });
      Array.prototype.forEach.call(s1.querySelectorAll('.cio-ev'),function(d){ d.addEventListener('toggle',function(){ var k=d.dataset.key, was=!!CIO_ST.evidence[k];
        if(d.open===was) return; if(d.open) CIO_ST.evidence[k]=true; else delete CIO_ST.evidence[k]; renderCio(); }); });
      var itemOf=function(k){ var hit=null; (vm1?vm1.sections:[]).forEach(function(sec){ sec.items.forEach(function(it){ if(it.key===k) hit=it; }); }); return hit; };
      Array.prototype.forEach.call(s1.querySelectorAll('.cio-save'),function(b){ b.onclick=function(){
        var k=b.dataset.key, it=itemOf(k), ta=s1.querySelector('.cio-text[data-key="'+k.replace(/"/g,'\\"')+'"]'); if(!it||!ta) return;
        var txt=String(ta.value||'').trim();
        if(!txt||txt===it.generated){ delete CIO_ST.edits[k]; }
        else { var e=E.insights.editOf(it, vm1.scopeKey, txt); e.editedAt=new Date().toISOString(); CIO_ST.edits[k]=e; }
        renderCio(); }; });
      Array.prototype.forEach.call(s1.querySelectorAll('.cio-revert'),function(b){ b.onclick=function(){ delete CIO_ST.edits[b.dataset.key]; renderCio(); }; });
    }
    if(s2){
      var g='';
      if(!vm2) g='<p>'+cioEsc(E.insights.words.noEquityFund)+'</p>';
      else if(vm2.mode==='line') g='<p style="font-size:13px;">'+cioEsc(vm2.text)+'</p>';
      else {
        var tb=function(head,rows){ if(!rows.length) return ''; return '<table class="cz" style="margin:6px 0 12px;"><tr>'+head.map(function(x){return '<th>'+cioEsc(x)+'</th>';}).join('')+'</tr>'+
          rows.map(function(r){ return '<tr>'+r.map(function(c){return '<td>'+cioEsc(c)+'</td>';}).join('')+'</tr>'; }).join('')+'</table>'; };
        g='<p style="font-size:13px;line-height:1.5;">'+cioEsc(vm2.opening)+'</p>'+
          vm2.lines.map(function(l){ return '<p style="font-size:13px;line-height:1.5;margin:0 0 6px;"><b>'+cioEsc(l.heading)+'.</b> '+cioEsc(l.text)+'</p>'; }).join('')+
          '<div class="flex"><div class="col"><h4>Categories</h4>'+tb(['Category','Funds','Value','Share of equity funds'],vm2.categories.map(function(c){return [c.category,c.funds,c.value,c.share];}))+
          '<h4>Closest pairs</h4>'+tb(['Fund','Fund','Overlap','Common companies'],vm2.pairs.map(function(p){return [p.a,p.b,p.overlap,p.common];}))+
          '<h4>Companies held across funds</h4>'+tb(['Company','Funds','Exposure'],vm2.companies.map(function(c){return [c.label,c.funds,c.value];}))+'</div>'+
          '<div class="col"><h4>The equity funds</h4>'+tb(['Fund','Category','Value','Share of portfolio','Reading'],vm2.funds.map(function(f){return [f.label,f.category,f.value,f.share,f.reading];}))+
          '<div class="sub">The overlap of every fund pair is on the Overlap tab.</div></div></div>';
      }
      s2.innerHTML=dlBar('cio2')+'<div class="card"><h3>'+cioEsc(E.insights.words.page2Title)+'</h3>'+sub+g+'</div>';
    }
    try{ ensureDlBtns(); }catch(e){}
  }
  /* ===== CR-0020 (W-206): end ===== */
`;

const DECK1 = String.raw`    /* CR-0020 (W-206): Portfolio Observations, first in the Portfolio Update section, from the CIO page (model.cioDeck) */
    /* W-221: the foot names the scope and the date, as the new deck's does; no engine version on a client slide */
    function __cioFoot(s, extra){ var d=model.cioDeck; foot(s, "Scope: "+d.scope+". Portfolio as on "+d.asOn+". An edited item is the analyst's text."+(extra?" "+extra:"")); }
    if(SHOW('cio') && model.cioDeck && model.cioDeck.page1 && model.cioDeck.page1.sections.length) (function(){
      var P=model.cioDeck.page1, CAP=33, pages=[[]], used=0;
      P.sections.forEach(function(sec){
        var head={kind:'head', text:sec.heading.toUpperCase()}, cost0=1.6;
        sec.items.forEach(function(it,i){
          var lines=Math.ceil(String(it.text).length/170)+0.45, row={kind:sec.kind, text:(sec.kind==='attention'?(i+1)+". ":"")+it.text, edited:it.edited};
          var need=lines+(i===0?cost0:0);
          if(used+need>CAP && pages[pages.length-1].length){ pages.push([]); used=0; if(i>0){ pages[pages.length-1].push({kind:'head', text:head.text+" (CONTINUED)"}); used+=cost0; } }
          if(i===0){ pages[pages.length-1].push(head); used+=cost0; }
          pages[pages.length-1].push(row); used+=lines;
        });
      });
      var setAside=P.setAside.length?(P.setAside.length+" edited item"+(P.setAside.length>1?"s":"")+" print"+(P.setAside.length>1?"":"s")+" the engine's text: "+(P.setAside.some(function(x){return x.kind==='stale';})?"the figures changed since the edit":"the edit failed the deck's text check")+"."):"";
      pages.forEach(function(rows,pi){
        var s=base("Portfolio Observations"+(pages.length>1?" ("+(pi+1)+"/"+pages.length+")":""));
        var runs=[];
        rows.forEach(function(r,j){
          var last=j===rows.length-1;
          if(r.kind==='head') runs.push({text:r.text, options:{bold:true, color:C.gold, fontFace:F, fontSize:10.5, breakLine:true, paraSpaceBefore:j?8:0, paraSpaceAfter:3}});
          else runs.push({text:r.text, options:{color:"222222", fontFace:F, fontSize:9, breakLine:!last, paraSpaceAfter:5, bullet:r.kind==='attention'?false:{indent:12}}});
        });
        s.addText(runs,{x:0.35,y:1.08,w:12.63,h:5.72,valign:"top",align:"left",fontFace:F,margin:0.04});
        __cioFoot(s, pi===pages.length-1?setAside:"");
      });
    })();

`;

const DECK2 = String.raw`    /* CR-0020 (W-206): how many funds do the same job, after the Overlap Matrix, from the CIO page (model.cioDeck).
       W-221: the slides are ENGINE.insights.deckPage2's plan (app/src/insights/legacy-deck.ts): every category and every fund,
       each row's height measured, what does not fit on the next slide; the first six pairs and companies, with a line saying
       how many of how many (the new deck's C-45 rule). */
    if(SHOW('cio2') && model.cioDeck && model.cioDeck.page2) (function(){
      var V=model.cioDeck.page2, T="Mutual Funds: how many funds do the same job", P=(ENGINE.insights && ENGINE.insights.deckPage2)?ENGINE.insights.deckPage2(V):null;
      if(!P) return;
      var hd=function(t,al){ return {text:t, options:{bold:true,color:"FFFFFF",fill:{color:C.black},fontFace:F,fontSize:8.5,align:al||"left"}}; };
      var cl=function(t,al){ return {text:String(t==null?"":t), options:{fontFace:F,fontSize:8.5,color:"000000",align:al||"left"}}; };
      if(P.mode==='line'){ var s0=base(T); s0.addText(P.text,{x:0.35,y:1.1,w:12.63,h:1.0,fontFace:F,fontSize:11,color:"222222",valign:"top"}); __cioFoot(s0,""); return; }
      var n=P.slides.length;
      P.slides.forEach(function(sl,k){
        var s=base(T+(n>1?" ("+(k+1)+"/"+n+")":""));
        if(sl.text){
          var runs=[{text:P.opening,options:{fontFace:F,fontSize:9.5,color:"222222",breakLine:true,paraSpaceAfter:6}}];
          P.lines.forEach(function(l,i){ runs.push({text:l.heading+". ",options:{bold:true,fontFace:F,fontSize:9,color:C.brownText||"5C3E17"}}); runs.push({text:l.text,options:{fontFace:F,fontSize:9,color:"222222",breakLine:i<P.lines.length-1,paraSpaceAfter:4}}); });
          s.addText(runs,{x:0.35,y:sl.text.y,w:12.63,h:sl.text.h,valign:"top",align:"left",margin:0.04});
        }
        sl.tables.forEach(function(t){
          s.addTable([t.head.map(function(h,c){ return hd(h,t.align[c]); })].concat(t.rows.map(function(r){ return r.map(function(x,c){ return cl(x,t.align[c]); }); })),
            {x:t.x,y:t.y,w:t.w,colW:t.colW,rowH:t.rowH,fontFace:F,fontSize:8.5,border:{type:"solid",pt:0.5,color:C.greyL},valign:"middle",margin:0.04,autoPage:false});
        });
        sl.notes.forEach(function(x){ s.addText(x.text,{x:x.x,y:x.y,w:x.w,h:x.h,fontFace:F,fontSize:8,italic:true,color:"444444",valign:"top",align:"left",margin:0.04}); });
        __cioFoot(s, sl.overlapLine?"The overlap of every fund pair is on the Overlap Matrix slide.":"");
      });
    })();

`;

applyPatch('2026-12-21 CR-0020 the CIO pages on the current dashboard (screen and deck)', [
  { label: 'tab sections: Portfolio Observations opens Portfolio Update',
    from: "    ['Portfolio Update',        ['ips','asset','distalloc','clalloc','amc','obs']],",
    to: "    ['Portfolio Update',        ['cio','ips','asset','distalloc','clalloc','amc','obs']],   /* cio: CR-0020 (W-206) */" },
  { label: 'tab sections: the same-job page after the Overlap tab',
    from: "    ['Portfolio Holdings & Analytics', ['holdings','analytics','overlap','cost','irr']],",
    to: "    ['Portfolio Holdings & Analytics', ['holdings','analytics','overlap','cio2','cost','irr']],   /* cio2: CR-0020 (W-206) */" },
  { label: 'tabs: the two CIO pages',
    from: "['market','Market Update'],['ips','IPS Profile']",
    to: "['market','Market Update'],['cio','Portfolio Observations'],['ips','IPS Profile']" },
  { label: 'tabs: page 2 after Overlap',
    from: "['overlap','Overlap'],['cost','Portfolio Cost']",
    to: "['overlap','Overlap'],['cio2','Funds doing the same job'],['cost','Portfolio Cost']" },
  { label: 'render order: the CIO pages after the overlap',
    from: "['renderOverlap',renderOverlap],['renderCVS',renderCVS],",
    to: "['renderOverlap',renderOverlap],['renderCio',renderCio],['renderCVS',renderCVS]," },
  { label: 'per-tab slide: the CIO pages have content when the engine wrote them',
    from: "    if(key==='overlap') return !!(mdl.overlap && mdl.overlap.eligible);",
    to: "    if(key==='overlap') return !!(mdl.overlap && mdl.overlap.eligible);\n    if(key==='cio') return !!(model && model.cioDeck && model.cioDeck.page1);   /* CR-0020 (W-206) */\n    if(key==='cio2') return !!(model && model.cioDeck && model.cioDeck.page2);" },
  { label: 'KI-001: the CIO edits, ticks and run are family data',
    from: "    ovSel=null; ovTh=0; ovSelPost=null; ovThPost=0;",
    to: "    ovSel=null; ovTh=0; ovSelPost=null; ovThPost=0;\n    CIO_ST={edits:{},ticks:{},evidence:{}}; CIO_RUN=null; CIO_DRAWN=false;   /* CR-0020 (W-206) */" },
  { label: 'the look-through scope switch redraws the CIO pages',
    from: "b.onclick=function(){ anScope=b.dataset.sc||null; renderAnalytics(); };",
    to: "b.onclick=function(){ anScope=b.dataset.sc||null; renderAnalytics(); try{ renderCio(); }catch(e){} };" },
  { label: 'the IPS profile redraws the CIO pages',
    from: "document.getElementById('ips-tbl-wrap').innerHTML=buildTable(pi);",
    to: "document.getElementById('ips-tbl-wrap').innerHTML=buildTable(pi); try{ if(CIO_DRAWN) renderCio(); }catch(e){}" },
  { label: 'the cost section redraws the CIO pages once they are drawn',
    from: "try{ window.__COST_DATA={schemes:schemes,wtdSum:wtdSum,totalCMV:totalCMV,isRegular:!isDirect,dist:selDist||null,fullWtdSum:fullWtd}; }catch(e){}",
    to: "try{ window.__COST_DATA={schemes:schemes,wtdSum:wtdSum,totalCMV:totalCMV,isRegular:!isDirect,dist:selDist||null,fullWtdSum:fullWtd}; }catch(e){}\n    try{ if(CIO_DRAWN) setTimeout(function(){ try{ renderCio(); }catch(e){} },0); }catch(e){}   /* CR-0020 (W-206) */" },
  { label: 'the earlier observation cards: collapsed under one heading (round 2: the Moderator\'s decision; W-221: their slides off by default, D262)',
    from: "    var html='<div class=\"card\"><h3>1. Current Portfolio</h3>'+",
    to: "    var __cioUp=!!(E.insights&&E.insights.loadWhy==null);   /* W-235: collapsed only when the CIO pages load */\n    var html=(__cioUp?'<details class=\"card cio-earlier\"><summary style=\"cursor:pointer;font-weight:bold;font-size:15px;\">Earlier observation cards</summary><div class=\"sub\">The observation and SWOT cards of the earlier page, as they were. While Portfolio Observations is in the deck their slides are left out; tick Observations in the slide list to add them.</div>':'')+'<div class=\"card\"><h3>1. Current Portfolio</h3>'+   /* CR-0020 (W-206) */" },
  { label: 'deck: the earlier observation slides only when asked for while page 1 is in the deck (W-221, D262)',
    from: "    if(SHOW('obs')) __obsSlides();",
    to: "    /* W-221 (D262, the Moderator's decision for the owner to overturn): one deck never carries two sets of observations; with\n       Portfolio Observations in the deck the earlier slides print only when the analyst picks them (the slide list or their tab) */\n    if(SHOW('obs') && (!(SHOW('cio') && model.cioDeck && model.cioDeck.page1 && model.cioDeck.page1.sections.length) || (only && (only==='obs' || (Object.prototype.toString.call(only)==='[object Array]' && only.indexOf('obs')!==-1))))) __obsSlides();" },
  { label: 'the earlier observation cards: the end of the collapsed block',
    from: "      quadrant('Threats',SWd.threats,'#000000','#FFFFFF','No notable threats flagged from the current data.')+\n      '</div></div>';",
    to: "      quadrant('Threats',SWd.threats,'#000000','#FFFFFF','No notable threats flagged from the current data.')+\n      '</div></div>'+(__cioUp?'</details>':'');" },
  { label: 'the CIO pages (UI)', from: "  function renderObs(){", to: UI + "  function renderObs(){" },
  { label: 'deck: page 1 first in the Portfolio Update section', from: "    /* ---- 1. ASSET ALLOCATION ---- */", to: DECK1 + "    /* ---- 1. ASSET ALLOCATION ---- */" },
  { label: 'deck: page 2 after the Overlap Matrix', from: "    /* ---- 5c. FUND IRR", to: DECK2 + "    /* ---- 5c. FUND IRR" },
  { label: 'workbook: the two CIO sheets (round 2)',
    from: "        fmt:{5:FMT_CR,6:FMT_PCT,12:FMT_CR,13:FMT_PCT,14:FMT_PCT}});\n    })();\n\n    return wb;",
    to: "        fmt:{5:FMT_CR,6:FMT_PCT,12:FMT_CR,13:FMT_PCT,14:FMT_PCT}});\n    })();\n\n" + "    /* CR-0020 (W-206 round 2): the two CIO sheets of the new dashboard (exports/xlsx/sheets/cio-pages.ts), from the run the\n       page shows, with the analyst's edits and ticks; none when the page has not drawn them */\n    try{ if(model.cioXlsxOf){ model.cioXlsxOf().forEach(function(sh){\n      var ws=XLSX.utils.aoa_to_sheet([sh.header].concat(sh.rows));\n      ws['!cols']=sh.widths.map(function(w,i){ return sh.hidden[i]?{wch:w,hidden:true}:{wch:w}; });\n      var FX={pct:FMT_PCT, money:FMT_CR, int:'0'};\n      sh.fmts.forEach(function(row,ri){ row.forEach(function(f,ci){ if(!f||!FX[f]) return; var a=XLSX.utils.encode_cell({r:ri+1,c:ci}); if(ws[a]&&typeof ws[a].v==='number') ws[a].z=FX[f]; }); });\n      ws['!autofilter']={ref:ws['!ref']};\n      XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0,31));\n    }); } }catch(e){ console.error('[Centricity] CIO sheets:',e); }\n\n" + "    return wb;" },
  { label: 'deck: the holdings divider counts page 2',
    from: "    if(SHOW_ANY(['holdings','analytics','overlap','cost','irr'])) sectionDivider('holdings');",
    to: "    if(SHOW_ANY(['holdings','analytics','overlap','cio2','cost','irr'])) sectionDivider('holdings');" },
]);
