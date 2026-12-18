/* ============================================================================
   2026-12-18 — W-195 (CR-0019): the two "Recent Market Updates" slides are
   editable slides 7 and 8 of the Market Update, after the six monthly slides.

   The owner's two slides (data as on 11 Dec 2026) arrive as data, never as
   pictures (buildtools/inputs/recent-market-2026-12.json, the same input
   buildtools/build_market.js --recent takes). Two new slide kinds join the six:
     recentTable    a country table (heading row; eight rows of two labels and
                    four values, each value with its arrow: direction up, down
                    or none and colour green or red, kept apart), two bullets,
                    three source lines and the "Data as on" note;
     recentBullets  eight bullets.
   Bullets and the note are runs of plain, bold and raised ("11th") text.
     - The Market Update tab shows them last, in the look of the owner's
       slides: every cell, arrow (a small control), bullet, source line and
       the note is edited in place, bullets are added and removed, "Reset this
       slide" as on the six. An edited bullet is plain text with **bold** and
       ^raised^ marks while it has the focus; it is read back into runs when
       it loses it. Nothing typed is taken as HTML.
     - The deck builds them natively after the Overall Market Update slide: a
       PowerPoint table (black heading row, grey label columns, white value
       cells, Cambria), the arrows as coloured glyphs in their own cell,
       bullets with bold runs, the source lines at the lower left and the note
       in italics at the lower right. A text too long for its place is shrunk,
       then refused by name, as on the six.
   Pinned by tools/regression/CR-0019-recent-market.js.

     node tools/patches/2026-12-18-recent-market-updates.js
   ========================================================================== */
'use strict';
const path = require('path');
const { applyPatch } = require('../patch-lib.js');
const { loadRecent } = require('../../buildtools/build_market.js');

/* the two slides, checked as buildtools/build_market.js --recent checks them */
const RECENT = loadRecent(path.join(__dirname, '..', '..', 'buildtools', 'inputs', 'recent-market-2026-12.json'));

const DECK_HELPERS = String.raw`      /* W-195 (CR-0019): the two Recent Market Updates slides. A rich text (bullet, note) is a list of runs
         {text, bold, sup}; a bullet added on the tab may be a plain string. An arrow is a coloured glyph in a run of
         its own, so it stays in its table cell. Every text goes through fit(): shrunk, then refused by name. The bullets
         are set apart as on the owner's slides: a blank line (14 pt) after each on slide 7, 16 pt on slide 8; fit() counts it. */
      var RM_ARW={up:"▲",down:"▼"}, RM_COL={green:"00B050",red:"FF0000"};
      function rmRuns(x){ return Array.isArray(x)?x.filter(function(r){ return r&&r.text!=null&&String(r.text)!==""; }).map(function(r){ return {text:String(r.text),bold:!!r.bold,sup:!!r.sup}; })
        :(String(x==null?"":x)?[{text:String(x)}]:[]); }
      function rmPlain(x){ return rmRuns(x).map(function(r){ return r.text; }).join(""); }
      function rmRich(s, list, o, what, n, bullet, gap){
        list=(list||[]).map(rmRuns).filter(function(r){ return rmPlain(r).trim(); }); if(!list.length) return;
        var z=fit(list.map(rmPlain), o.w, o.h-(gap||0)*(list.length-1)/72, o.fontSize, what, n, bullet?0.3:0), out=[];
        list.forEach(function(rs,k){ rs.forEach(function(r,j){ var op={bold:r.bold};
          if(r.sup) op.superscript=true; if(j===0&&bullet) op.bullet=true; if(j===rs.length-1&&k<list.length-1) op.breakLine=true;
          out.push({text:r.text, options:op}); }); });
        s.addText(out, ext(ext({fontFace:F,valign:"top",margin:3,color:"000000"}, o), {fontSize:z}));
      }
      /* the table: 16 pt and rows of 0.41 in as the owner's slide; a longer text wraps in its cell and the font
         shrinks until the table ends above the bullets (by 4.9 in); below 70% it is refused by name */
      function rmLines(t, w, z, em){ var cpl=Math.max(1, Math.floor((w-0.12)*72/(z*em))), lines=0;
        String(t).split("\n").forEach(function(seg){ var len=0, l=1; seg.split(/\s+/).forEach(function(wd){ if(len && len+1+wd.length>cpl){ l++; len=wd.length; } else len+=(len?1:0)+wd.length; while(len>cpl){ l++; len-=cpl; } }); lines+=l; });
        return lines; }
      function rmTable(s, d, n){
        var colW=[2.67,4.32,1.535,1.535,1.535,1.535], ROW=0.407, MAXH=3.9, head=d.head||[], rows=d.rows||[];
        var str=function(x){ return String(x==null?"":x); };
        var grid=[[{t:str(head[0]),w:colW[0]+colW[1]}].concat([1,2,3,4].map(function(k){ return {t:str(head[k]),w:colW[k+1]}; }))]
          .concat(rows.map(function(r){ return [0,1].map(function(j){ return {t:str((r.labels||[])[j]),w:colW[j]}; })
            .concat([0,1,2,3].map(function(j){ var v=(r.values||[])[j]||{}; return {t:str(v.text)+(RM_ARW[v.dir]||""),w:colW[j+2]}; })); }));
        var heights=function(z){ return grid.map(function(r){ return Math.max(ROW, r.reduce(function(m,c){ return Math.max(m, c.t.trim()?rmLines(c.t,c.w,z,0.47)*z*1.2/72+0.06+4/72:0); },0)); }); };
        var sum=function(a){ return a.reduce(function(t,h){ return t+h; },0); };
        var z=16, floor=11, hs=heights(z);
        while(z>floor && sum(hs)>MAXH){ z-=0.5; hs=heights(z); }
        if(sum(hs)>MAXH) throw new Error("Market Update slide "+n+": the text of “table” is too long for its box, even at "+floor+" pt. Shorten it on the Market Update tab and download again.");
        var B={type:"solid",pt:0.5,color:"000000"};
        var cell=function(t,o){ return {text:t, options:ext({fontFace:F,fontSize:z,align:"center",valign:"middle",border:[B,B,B,B],margin:[2,4,2,4]},o)}; };
        var hd={fill:{color:"000000"},color:"FFFFFF",bold:true}, lab={fill:{color:"E7E7E7"},color:"000000",bold:true}, val={fill:{color:"FFFFFF"},color:"000000"};
        var T=[[cell(str(head[0]),ext(hd,{colspan:2}))].concat([1,2,3,4].map(function(k){ return cell(str(head[k]),hd); }))];
        rows.forEach(function(r){
          var row=[0,1].map(function(j){ return cell(str((r.labels||[])[j]),lab); });
          [0,1,2,3].forEach(function(j){ var v=(r.values||[])[j]||{}, a=RM_ARW[v.dir], t=str(v.text), runs=[];
            if(t) runs.push({text:t,options:{color:"000000"}}); if(a) runs.push({text:a,options:{color:RM_COL[v.color]||"000000"}});
            row.push(cell(runs.length>1?runs:(runs.length?runs[0].text:""), a&&!t?ext(val,{color:RM_COL[v.color]||"000000"}):val)); });
          T.push(row);
        });
        s.addTable(T,{x:0.1,y:1.01,w:13.13,h:sum(hs),colW:colW,rowH:hs,fontFace:F,fontSize:z,autoPage:false});
        return 1.01+sum(hs);
      }
`;

const DECK_BRANCHES = String.raw`        } else if(d.layout==="recentTable"){
          var tb=rmTable(s, d, n);
          rmRich(s, d.bullets, {x:0.18,y:tb+0.07,w:13.0,h:6.58-tb-0.07,fontSize:14,paraSpaceAfter:14}, "bullets", n, true, 14);
          var src=(d.sources||[]).map(String).filter(function(t){ return t.trim(); });
          if(src.length) s.addText(src.map(function(t,k){ return {text:t, options:{breakLine:k<src.length-1}}; }),
            {x:0.3,y:6.62,w:9.4,h:0.6,fontFace:F,fontSize:fit(src,9.4,0.6,10,"source lines",n),color:"000000",valign:"bottom",margin:2});
          rmRich(s, [d.note], {x:9.85,y:6.86,w:3.33,h:0.34,fontSize:12,italic:true,align:"right",valign:"middle"}, "note", n, false, 0);
        } else if(d.layout==="recentBullets"){
          rmRich(s, d.bullets, {x:0.18,y:1.12,w:13.0,h:6.0,fontSize:16,paraSpaceAfter:16}, "bullets", n, true, 16);
`;

const UI = String.raw`  /* W-195 (CR-0019): the Recent Market Updates slides. A rich text (bullet, note) is a list of runs {text, bold, sup}.
     It is shown formatted; while it has the focus it is plain text with **bold** and ^raised^ marks, and on leaving it
     is read back into runs (only if it was changed: an untouched text keeps its runs). Every run is escaped: nothing
     typed is ever taken as HTML. Each arrow has a small control: up or down, green or red, or none. */
  var MU_ARW={up:'▲',down:'▼'}, MU_ARC={green:'#00B050',red:'#FF0000'};
  function muRuns(x){ return Array.isArray(x)?x:(String(x==null?'':x)?[{text:String(x)}]:[]); }
  function muRunsHtml(x){ return muRuns(x).map(function(r){ var t=muEsc(r&&r.text); if(r&&r.sup) t='<sup>'+t+'</sup>'; return (r&&r.bold)?'<b>'+t+'</b>':t; }).join(''); }
  function muMarks(x){ return muRuns(x).map(function(r){ var t=String(r&&r.text!=null?r.text:''); if(r&&r.sup) t='^'+t+'^'; return (r&&r.bold)?'**'+t+'**':t; }).join(''); }
  function muUnmark(s){
    var out=[], bold=false, re=/\*\*|\^([^\^\n]{1,12})\^/g, last=0, m;
    var push=function(t,sup){ if(!t) return; var p=out[out.length-1];
      if(p&&!!p.bold===bold&&!!p.sup===!!sup) p.text+=t; else { var r={text:t}; if(bold) r.bold=true; if(sup) r.sup=true; out.push(r); } };
    s=String(s==null?'':s);
    while((m=re.exec(s))){ push(s.slice(last,m.index)); if(m[0]==='**') bold=!bold; else push(m[1],true); last=re.lastIndex; }
    push(s.slice(last)); return out;
  }
  function muRich(p, x){ return '<span class="mu-rich" contenteditable="plaintext-only" spellcheck="false" data-rich="1" data-mu="'+p+'">'+muRunsHtml(x)+'</span>'; }
  function muRichList(p, items){
    return '<ul class="mu-ul">'+(items||[]).map(function(t,j){ return '<li>'+muRich(p+'.'+j,t)+'<button type="button" class="mu-x" data-del="'+p+'" data-j="'+j+'" title="Remove this bullet">&times;</button></li>'; }).join('')+
      '</ul><button type="button" class="mu-add" data-add="'+p+'">+ Add a bullet</button>';
  }
  function muArrow(v){ var a=MU_ARW[v&&v.dir]; return a?'<span class="mu-ra" style="color:'+(MU_ARC[v.color]||'#000')+'">'+a+'</span>':''; }
  function muArrowSel(p, v){
    var cur=(v&&(v.dir==='up'||v.dir==='down'))?v.dir+'-'+(v.color==='red'?'red':'green'):'none';
    return '<select class="mu-arw" data-arw="'+p+'" aria-label="Arrow" title="Arrow">'+[['up-green','▲ green'],['up-red','▲ red'],['down-green','▼ green'],['down-red','▼ red'],['none','no arrow']]
      .map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===cur?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select>';
  }
  function muRecent(d, P){
    if(d.layout==='recentBullets') return '<div class="mu-rb mu-rb2">'+muRichList(P('bullets'),d.bullets)+'</div>';
    var hd=d.head||[];
    return '<table class="mu-rt"><tr><th colspan="2">'+muEd(P('head.0'),hd[0])+'</th>'+[1,2,3,4].map(function(k){ return '<th>'+muEd(P('head.'+k),hd[k])+'</th>'; }).join('')+'</tr>'+
      (d.rows||[]).map(function(r,ri){ return '<tr>'+[0,1].map(function(j){ return '<td class="mu-rl">'+muEd(P('rows.'+ri+'.labels.'+j),(r.labels||[])[j])+'</td>'; }).join('')+
        (r.values||[]).map(function(v,j){ var q=P('rows.'+ri+'.values.'+j); return '<td class="mu-rv">'+muEd(q+'.text',v.text)+muArrow(v)+muArrowSel(q,v)+'</td>'; }).join('')+'</tr>'; }).join('')+'</table>'+
      '<div class="mu-rb">'+muRichList(P('bullets'),d.bullets)+'</div>'+
      '<div class="mu-rf"><div class="mu-rs">'+(d.sources||[]).map(function(t,k){ return '<div>'+muEd(P('sources.'+k),t)+'</div>'; }).join('')+'</div><div class="mu-rn">'+muRich(P('note'),d.note)+'</div></div>';
  }
  function muRecentWire(s){
    if(s.__muRecent) return; s.__muRecent=true;
    var rich=function(el){ return el&&el.getAttribute&&el.getAttribute('data-rich')==='1'; };
    s.addEventListener('focusin',function(e){ var el=e.target, D=muData(); if(!rich(el)||!D) return;
      el.textContent=muMarks(muAt(D.slides,el.getAttribute('data-mu'))); el.setAttribute('data-was',el.textContent); });
    s.addEventListener('focusout',function(e){ var el=e.target, D=muData(); if(!rich(el)||!D) return;
      var p=el.getAttribute('data-mu'), t=el.textContent; if(t!==el.getAttribute('data-was')) muPut(D.slides,p,muUnmark(t));
      el.removeAttribute('data-was'); el.innerHTML=muRunsHtml(muAt(D.slides,p)); });
    s.addEventListener('keydown',function(e){ if(e.key==='Enter'&&rich(e.target)){ e.preventDefault(); e.target.blur(); } });
    s.addEventListener('change',function(e){ var el=e.target, p=el&&el.getAttribute&&el.getAttribute('data-arw'), D=muData(); if(!p||!D) return;
      var v=muAt(D.slides,p), a=String(el.value).split('-'); if(!v) return;
      v.dir=(a[0]==='up'||a[0]==='down')?a[0]:'none'; v.color=v.dir==='none'?'':(a[1]==='red'?'red':'green'); renderMarket(); });
  }
`;

const CSS = String.raw`.mu-rich{outline:none;border-radius:2px;white-space:pre-wrap;cursor:text;}
.mu-rich:hover{box-shadow:0 0 0 1px #BD9568;}
.mu-rich:focus{box-shadow:0 0 0 2px #BD9568;}
.mu-rich:empty:before{content:"(empty)";color:#999;}
.mu-rt{width:100%;border-collapse:collapse;font-family:Cambria;font-size:16px;margin:0 0 12px;}
.mu-rt th,.mu-rt td{border:1px solid #000;padding:6px 8px;text-align:center;position:relative;}
.mu-rt th{background:#000;color:#fff;font-weight:bold;border-color:#000 #fff;}
.mu-rt td.mu-rl{background:#E7E7E7;font-weight:bold;}
.mu-rt td.mu-rv{background:#fff;white-space:nowrap;}
.mu-rt td.mu-rl .mu-ed{display:block;min-height:1.2em;}
.mu-rt .mu-ed:empty:before{content:"";}
.mu-rt td.mu-rv .mu-ed{display:inline-block;min-width:1em;}
.mu-arw{position:absolute;right:1px;bottom:1px;font-size:10px;padding:0;max-width:70px;opacity:0;}
.mu-rt td:hover .mu-arw,.mu-rt td:focus-within .mu-arw,.mu-arw:focus{opacity:1;}
.mu-rb .mu-ul{list-style:disc;padding-left:24px;}
.mu-rb .mu-ul li{margin:0 0 16px;font-size:15px;}
.mu-rb2 .mu-ul li{font-size:16px;margin:0 0 20px;}
.mu-rf{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;font-size:11.5px;margin-top:10px;}
.mu-rn{font-style:italic;font-size:13px;text-align:right;}
`;

applyPatch('W-195 Recent Market Updates slides', [
  {
    label: 'data: the two Recent Market Updates slides join the six as slides 7 and 8',
    from: ']}]}]};\nvar MARKET_UPDATE_BUILTIN=',
    to: ']}]},' + RECENT.map(s => JSON.stringify(s).replace(/</g, '\\u003c')).join(',') + ']};\nvar MARKET_UPDATE_BUILTIN=',
  },
  {
    label: 'deck: helpers for the table, the arrows and the bold runs',
    from: '      slides.forEach(function(d, i){\n        var n=i+1, dark=',
    to: DECK_HELPERS + '      slides.forEach(function(d, i){\n        var n=i+1, dark=',
  },
  {
    label: 'deck: the two slides, built natively after the Overall Market Update slide',
    from: '        } else if(d.layout==="outlook"){\n',
    to: DECK_BRANCHES + '        } else if(d.layout==="outlook"){\n',
  },
  {
    label: 'UI: the rich text, the arrow control and the two slides on the tab',
    from: '  function muSlide(d, i){\n',
    to: UI + '  function muSlide(d, i){\n',
  },
  {
    label: 'UI: muSlide draws the two new kinds',
    from: "    } else if(d.layout==='outlook'){\n",
    to: "    } else if(d.layout==='recentTable'||d.layout==='recentBullets'){\n      b=muRecent(d, P);\n    } else if(d.layout==='outlook'){\n",
  },
  {
    label: 'UI: the rich text and the arrows answer edits',
    from: '    if(!D) return;\n    var msg=function(t){',
    to: '    if(!D) return;\n    muRecentWire(s);\n    var msg=function(t){',
  },
  {
    label: 'styles: the two slides on the tab',
    from: '\n.mu-bad{border-color:#931621!important;background:#FCE8E8!important;}\n',
    to: '\n.mu-bad{border-color:#931621!important;background:#FCE8E8!important;}\n' + CSS,
  },
]);
