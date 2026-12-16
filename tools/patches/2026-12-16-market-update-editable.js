/* ============================================================================
   2026-12-16 — W-169: the Market Update slides are editable.

   The six monthly Market Update slides were six pictures (MARKET_UPDATE_IMAGES)
   placed on the deck full-slide. They are now data (MARKET_UPDATE_DATA, read
   from the owner's pagers deck by buildtools/build_market.js):
     - a "Market Update" tab, first in the presentation flow, shows the six
       slides; every title, bullet, box and note is edited in place, bullets
       are added and removed, each chart redraws from its own small table
       (inline SVG), and "Reset this slide" brings a slide back;
     - the deck builds them natively (text, shapes, PowerPoint charts with
       their data) at the same place, with the analyst's edits;
     - pictures win when there are any (an upload, or a month spliced with
       pictures); the × beside "Market Update slides" returns the built-in
       slides (also settles KI-009) and the status line says which is in use.
   The month's pictures leave the page (MARKET_UPDATE_IMAGES=[]).
   Pinned by tools/regression/CR-0017-market-update.js.

     node tools/patches/2026-12-16-market-update-editable.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { applyPatch } = require('../patch-lib.js');

/* the Dec 2026 slides, as buildtools/build_market.js read them from the owner's deck */
const DATA = {
 "label": "Dec 2026",
 "slides": [
  {
   "layout": "equity",
   "title": "EQUITY UPDATE",
   "sector": "12 out of 12 sectors ended positively in the month of Nov 2026.",
   "top": {
    "head": "Top 3",
    "items": [
     "Realty",
     "Bank",
     "Financial Serv."
    ]
   },
   "bottom": {
    "head": " Bottom 3 ",
    "items": [
     "IT",
     "Media",
     "Metal"
    ]
   },
   "global": {
    "type": "bar",
    "dir": "col",
    "grouping": "clustered",
    "title": "Global Indices Performance",
    "cats": [
     "MSCI India",
     "MSCI World Index",
     "MSCI Europe",
     "MSCI USA",
     "MSCI China"
    ],
    "series": [
     {
      "name": "1 Month",
      "values": [
       15.2,
       -3.2,
       -2.9,
       -3,
       -1.3
      ]
     },
     {
      "name": "1 Year",
      "values": [
       -1.3,
       7,
       4.9,
       7.9,
       -20.1
      ]
     }
    ],
    "fmt": {
     "suffix": "%",
     "dp": 1,
     "thou": false,
     "paren": false
    },
    "note": ""
   },
   "nifty": {
    "type": "bar",
    "dir": "col",
    "grouping": "clustered",
    "title": "Nifty 50",
    "cats": [
     "Nov-25",
     "Dec-25",
     "Jan-26",
     "Feb-26",
     "Mar-26",
     "Apr-26",
     "May-26",
     "Jun-26",
     "Jul-26",
     "Aug-26",
     "Sep-26",
     "Oct-26",
     "Nov-26"
    ],
    "series": [
     {
      "name": "",
      "values": [
       2,
       0,
       -3,
       -1,
       -11,
       7,
       -2,
       1,
       2,
       -1,
       -6,
       2,
       13
      ]
     }
    ],
    "fmt": {
     "suffix": "%",
     "dp": 0,
     "thou": false,
     "paren": false
    },
    "note": "% change from previous month"
   },
   "sip": {
    "type": "bar",
    "dir": "bar",
    "grouping": "clustered",
    "title": "Monthly SIP",
    "cats": [
     "Oct-25",
     "Nov-25",
     "Dec-25",
     "Jan-26",
     "Feb-26",
     "Mar-26",
     "Apr-26",
     "May-26",
     "Jun-26",
     "Jul-26",
     "Aug-26",
     "Sep-26",
     "Oct-26"
    ],
    "series": [
     {
      "name": "SIP (Rupee Crore)",
      "values": [
       29529,
       29445,
       31002,
       31002,
       29845,
       32087,
       31115,
       30954,
       31781,
       31962,
       32297,
       32490,
       32160
      ]
     }
    ],
    "fmt": {
     "suffix": "",
     "dp": 0,
     "thou": true,
     "paren": false
    },
    "note": "Crore (INR)"
   }
  },
  {
   "layout": "flows",
   "title": "EQUITY UPDATE",
   "subtitle": "Institutional Activity",
   "up": "Inflow  /  Buying",
   "down": "Outflow / Selling",
   "note": "FIIs turned net buyers in Nov-26",
   "chart": {
    "type": "bar",
    "dir": "col",
    "grouping": "stacked",
    "title": "",
    "cats": [
     "Nov-25",
     "Dec-25",
     "Jan-26",
     "Feb-26",
     "Mar-26",
     "Apr-26",
     "May-26",
     "Jun-26",
     "Jul-26",
     "Aug-26",
     "Sep-26",
     "Oct-26",
     "Nov-26"
    ],
    "series": [
     {
      "name": "FII Net Value ( Rs Thousand Cr.)",
      "values": [
       -17.5,
       -34.35,
       -41.44,
       -6.64,
       -122.54,
       -70.14,
       -55.96,
       -49.03,
       -5.78,
       -7.53,
       -44.01,
       -45.16,
       135.88
      ]
     },
     {
      "name": "DII Net Value ( Rs Thousand Cr.)",
      "values": [
       77.08,
       79.62,
       69.22,
       38.42,
       142.96,
       51.06,
       82.67,
       85.8,
       35.1,
       58.27,
       76.03,
       62.22,
       -57.76
      ]
     }
    ],
    "fmt": {
     "suffix": "",
     "dp": 2,
     "thou": true,
     "paren": true
    }
   }
  },
  {
   "layout": "debt",
   "title": "DEBT UPDATE",
   "boxes": [
    [
     "10-year bond yield is 7.26% as in Nov 26 & it was 7.41% as in Oct 26.",
     "CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26."
    ],
    [
     "Trade deficit widened to $39.9 Bn in Oct-26 from $30.2 Bn in Sep-26.",
     "Net direct tax collections stood at ₹14.42 lakh crore as on 10 Nov 2026, registering ~11.8% gain year-on-year."
    ],
    [
     "Composite PMI rose to 56.6 in Nov-26 from 56.2 in Oct-26.",
     "Net GST collection stood at ₹1.78 lakh crore in Nov 2026 vs ₹2.03 lakh crore in Oct 2026."
    ]
   ],
   "heading": "G-Sec Yield Curve",
   "xTitle": "Residual Maturity in year",
   "chart": {
    "type": "line",
    "dir": null,
    "grouping": "standard",
    "title": "",
    "cats": [
     "1",
     "2",
     "3",
     "4",
     "5",
     "6",
     "7",
     "8",
     "9",
     "10"
    ],
    "series": [
     {
      "name": "04-Dec-26",
      "values": [
       6.66,
       7.05,
       7.08,
       7.18,
       7.23,
       7.19,
       7.31,
       7.44,
       7.25,
       7.35
      ]
     },
     {
      "name": "04-Apr-26",
      "values": [
       6.12,
       6.39,
       6.5,
       6.68,
       6.81,
       6.98,
       7.01,
       7.04,
       6.9,
       7
      ]
     }
    ],
    "fmt": {
     "suffix": "%",
     "dp": 2,
     "thou": false,
     "paren": false
    }
   },
   "notes": [
    "Forex reserves fell from $719.75 billion to $700.90 billion, marking a decrease of $18.85 billion or approximately 2.6%",
    "CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26.",
    "IGST commands lions share by contributing 57% in total GST collection."
   ]
  },
  {
   "layout": "line",
   "title": "COMMODITY UPDATE",
   "name": "Gold",
   "yTitle": "Prices (hundred USD)",
   "chart": {
    "type": "line",
    "dir": null,
    "grouping": "standard",
    "title": "",
    "cats": [
     "Nov-25",
     "Dec-25",
     "Jan-26",
     "Feb-26",
     "Mar-26",
     "Apr-26",
     "May-26",
     "Jun-26",
     "Jul-26",
     "Aug-26",
     "Sep-26",
     "Oct-26",
     "Nov-26"
    ],
    "series": [
     {
      "name": "Gold",
      "values": [
       42.55,
       43.57,
       48.65,
       52.78,
       46.72,
       46.3,
       45.93,
       40.39,
       41.07,
       44.82,
       41.57,
       38.75,
       36.27
      ]
     }
    ],
    "fmt": {
     "suffix": "",
     "dp": 2,
     "thou": false,
     "paren": false
    }
   }
  },
  {
   "layout": "line",
   "title": "COMMODITY UPDATE",
   "name": "Brent Crude",
   "yTitle": "Prices (USD/bbl)",
   "chart": {
    "type": "line",
    "dir": null,
    "grouping": "standard",
    "title": "",
    "cats": [
     "Nov-25",
     "Dec-25",
     "Jan-26",
     "Feb-26",
     "Mar-26",
     "Apr-26",
     "May-26",
     "Jun-26",
     "Jul-26",
     "Aug-26",
     "Sep-26",
     "Oct-26",
     "Nov-26"
    ],
    "series": [
     {
      "name": "Brent Crude",
      "values": [
       63.18,
       60.77,
       69.7,
       73.09,
       107.25,
       117.04,
       95.89,
       73.68,
       89.09,
       90.36,
       97.52,
       111.75,
       90.26
      ]
     }
    ],
    "fmt": {
     "suffix": "",
     "dp": 2,
     "thou": false,
     "paren": false
    }
   }
  },
  {
   "layout": "outlook",
   "title": "OVERALL MARKET UPDATE",
   "sections": [
    {
     "head": "Equity Outlook",
     "items": [
      "Domestic fundamentals remain encouraging, with the RBI raising its FY27 growth forecast to 7.5% and corporate earnings showing improvement. However, sticky inflation, limited room for further rate cuts and possible pressure on rural consumption remain key risks.",
      "Improving earnings are providing support to market valuations, although opportunities differ across segments. Large caps offer reasonable valuations and better earnings visibility, while the Nifty Next 50 looks relatively attractive. Mid and small caps offer opportunities, but stock selection remains important.",
      "AI-related volatility is likely to remain a feature of global markets as investors question whether the returns from large AI investments can justify current valuations. Even small setbacks or concerns around funding and profitability could trigger sharp corrections, particularly in technology-heavy markets.",
      "Global markets also face headwinds from tighter monetary conditions, persistent inflation and geopolitical uncertainty. Europe offers some diversification from AI-led volatility, although weak growth remains a concern. China's recovery, meanwhile, continues to face challenges from subdued domestic demand and weakness in the property sector."
     ]
    },
    {
     "head": "Debt Outlook",
     "items": [
      "The RBI's 50 bps December rate hike and retention of its calibrated tightening stance signal that borrowing costs could remain elevated in the medium term. Against this backdrop, the short-to-medium segment offers relatively attractive entry points, as expectations of a higher rate environment are increasingly reflected in yields. ",
      "Longer-dated bonds may continue to face pressure from elevated global yields and the possibility of higher domestic interest rates over the medium term. However, favorable domestic liquidity conditions and policy measures to attract foreign investment into Indian debt markets could provide some support. "
     ]
    },
    {
     "head": "Commodity Outlook",
     "items": [
      "Crude Oil: The medium-term outlook remains tilted towards lower prices, supported by an expected supply surplus, weak demand and the possibility of normalization in Gulf shipping. However, geopolitical disruptions and uncertainty over OPEC+ supply discipline could keep volatility elevated.",
      "Crude Oil – India: Lower crude prices would offer relief to India's import bill, but the benefit may be gradual given elevated freight and insurance costs. Continued dependence on West Asian supplies leaves India vulnerable to renewed disruptions.",
      "Gold: Despite correcting 30–31% from its January peak, gold's structural drivers remain intact, supported by sustained central bank purchases, geopolitical uncertainty and shifting global reserve preferences. We remain constructively optimistic, with the correction offering a more favorable entry point.",
      "Silver: Near-term sentiment remains cautious following a sharper correction, with high prices driving solar-sector thrifting and substitution. However, a sixth consecutive annual supply deficit and continued demand from electrification and electronics provide longer-term support."
     ]
    }
   ]
  }
 ]
};

/* the pictures block as it stands: the month's six pictures before this patch, empty after it */
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const MS = 'var MARKET_UPDATE_IMAGES=[', ms = html.indexOf(MS), me = html.indexOf('];\n', ms);
if (ms < 0 || me < 0) throw new Error('MARKET_UPDATE_IMAGES not found');
const IMAGES_NOW = html.slice(ms, me + 3);

const EXPORTER = String.raw`    /* W-169: the month's Market Update slides built natively from MARKET_UPDATE_DATA (with the analyst's edits from
       the Market Update tab, window.MARKET_UPDATE_EDIT): text, shapes and charts PowerPoint can edit. A text that
       does not fit its box is shrunk, never cut; one that would need less than about 70% of its size is refused with
       a message naming the slide and the box. One logo per slide, the one base() places in the title band. */
    function muDeck(slides){
      var GOLD="BD9568", TAN="DBC8B2", BRN="B79165", GREY="7F7F7F", DARK="161616";
      function ext(a,b){ var o={},k; for(k in a) o[k]=a[k]; for(k in b) o[k]=b[k]; return o; }
      function code(f){ var c=(f.thou?"#,##0":"0")+(f.dp?"."+new Array(f.dp+1).join("0"):"")+(f.suffix?'"'+f.suffix+'"':""); return f.paren?c+";("+c+")":c; }
      function fit(paras, w, h, size, what, n, indent, em){
        var floor=Math.max(8, Math.floor(size*0.7)), z=size;
        function need(s){
          var cpl=Math.max(1, Math.floor((w-0.12-(indent||0))*72/(s*(em||0.47)))), lines=0;
          paras.forEach(function(p){ String(p).split("\n").forEach(function(seg){
            var len=0, l=1; seg.split(/\s+/).forEach(function(wd){ if(len && len+1+wd.length>cpl){ l++; len=wd.length; } else len+=(len?1:0)+wd.length; while(len>cpl){ l++; len-=cpl; } });
            lines+=l; }); });
          return lines*s*1.2/72+(indent?paras.length*2/72:0)+0.06;
        }
        while(z>floor && need(z)>h) z-=0.5;
        if(need(z)>h) throw new Error("Market Update slide "+n+": the text of “"+what+"” is too long for its box, even at "+floor+" pt. Shorten it on the Market Update tab and download again.");
        return z;
      }
      function tx(s, t, o, what, n){ t=String(t==null?"":t); if(!t.trim()) return; s.addText(t, ext(ext({fontFace:F,valign:"middle",margin:3}, o), {fontSize:fit([t],o.w,o.h,o.fontSize,what,n,0,o.bold?0.52:0.47)})); }
      function bl(s, items, o, what, n){
        items=(items||[]).map(String).filter(function(t){ return t.trim(); }); if(!items.length) return;
        var z=fit(items,o.w,o.h,o.fontSize,what,n,0.3);
        s.addText(items.map(function(t){ return {text:t, options:{bullet:{code:"27A2"}, breakLine:true}}; }), ext(ext({fontFace:F,valign:"middle",margin:5,paraSpaceAfter:2}, o), {fontSize:z}));
      }
      function box(s, x, y, w, h, fill){ s.addShape(pptx.ShapeType.roundRect,{x:x,y:y,w:w,h:h,rectRadius:0.12,fill:{color:fill},line:{type:"none"}}); }
      function chart(s, type, c, o, name){
        var data=c.series.map(function(se,k){ return {name:se.name||name||c.title||("Series "+(k+1)), labels:c.cats.map(String), values:se.values.map(function(v){ return (typeof v==="number"&&isFinite(v))?v:0; })}; });
        s.addChart(type, data, ext({showValue:true, dataLabelFormatCode:code(c.fmt), valAxisLabelFormatCode:code(c.fmt), dataLabelFontFace:F, dataLabelFontSize:9,
          catAxisLabelFontFace:F, catAxisLabelFontSize:9, valAxisLabelFontFace:F, valAxisLabelFontSize:9, valGridLine:{style:"none"},
          showLegend:c.series.length>1, legendPos:"b", legendFontFace:F, legendFontSize:10, titleFontFace:F}, o));
      }
      slides.forEach(function(d, i){
        var n=i+1, dark=(d.layout==="flows"||d.layout==="line"), s=base(""), fg=dark?"FFFFFF":"000000";
        if(dark) s.background={color:DARK};
        tx(s, String(d.title||"").toUpperCase(), {x:0.18,y:0.14,w:10.25,h:0.66,fontSize:22,bold:true,color:"FFFFFF",align:"left"}, "title", n);
        if(d.layout==="equity"){
          chart(s, pptx.ChartType.bar, d.global, {x:0.21,y:1.05,w:5.81,h:3.68,barDir:"col",barGrouping:"clustered",chartColors:[GREY,GOLD],valAxisHidden:true,catAxisLabelPos:"low",
            showTitle:!!d.global.title,title:d.global.title,titleFontSize:14,titleColor:"000000"});
          tx(s, d.sector, {x:0.19,y:4.83,w:5.83,h:0.38,fontSize:13,align:"center",color:"000000",line:{color:"D9D9D9",width:0.75}}, "sector line", n);
          [[d.top,0.21,2.82],[d.bottom,3.11,2.91]].forEach(function(cl){
            var b=cl[0]||{}, x=cl[1], w=cl[2];
            tx(s, b.head, {x:x,y:5.29,w:w,h:0.4,fontSize:14,bold:true,color:"FFFFFF",align:"center",fill:{color:BRN}}, "sector heading", n);
            (b.items||[]).slice(0,3).forEach(function(t,j){ tx(s, t, {x:x,y:5.75+j*0.46,w:w,h:0.4,fontSize:14,color:"000000",align:"center",fill:{color:TAN}}, "sector box", n); });
          });
          chart(s, pptx.ChartType.bar, d.nifty, {x:6.2,y:1.05,w:6.98,h:2.6,barDir:"col",barGrouping:"clustered",chartColors:[BRN],valAxisHidden:true,catAxisLabelPos:"low",
            showTitle:!!d.nifty.title,title:d.nifty.title,titleFontSize:14,titleColor:"000000",showLegend:false}, d.nifty.title);
          tx(s, d.nifty.note, {x:6.2,y:3.66,w:6.98,h:0.26,fontSize:10,italic:true,color:"595959",align:"right"}, "Nifty 50 note", n);
          tx(s, d.sip.title, {x:6.2,y:3.95,w:4.4,h:0.32,fontSize:14,bold:true,color:GOLD,align:"left"}, "SIP heading", n);
          tx(s, d.sip.note, {x:10.7,y:3.95,w:2.48,h:0.32,fontSize:10.5,color:"000000",align:"right"}, "SIP unit", n);
          chart(s, pptx.ChartType.bar, d.sip, {x:6.2,y:4.3,w:6.98,h:2.86,barDir:"bar",barGrouping:"clustered",chartColors:[GOLD],valAxisHidden:true,showLegend:false}, d.sip.title);
        } else if(d.layout==="flows"){
          tx(s, d.subtitle, {x:0.18,y:0.95,w:7,h:0.42,fontSize:20,bold:true,color:"FFFFFF",align:"left"}, "subtitle", n);
          chart(s, pptx.ChartType.bar, d.chart, {x:1.35,y:1.4,w:11.8,h:5.25,barDir:"col",barGrouping:"stacked",chartColors:[GREY,GOLD],dataLabelColor:"FFFFFF",
            catAxisLabelColor:"FFFFFF",valAxisLabelColor:"FFFFFF",legendColor:"FFFFFF",legendPos:"t",catAxisLabelPos:"high"});
          tx(s, d.up, {x:0.1,y:2.3,w:1.2,h:1.7,fontSize:11,color:"FFFFFF",align:"center"}, "inflow label", n);
          tx(s, d.down, {x:0.1,y:4.4,w:1.2,h:1.7,fontSize:11,color:"FFFFFF",align:"center"}, "outflow label", n);
          tx(s, d.note, {x:7.6,y:6.7,w:5.55,h:0.44,fontSize:16,color:"FFFFFF",align:"right"}, "note", n);
        } else if(d.layout==="debt"){
          [[0.26,4.22,TAN],[4.68,4.22,BRN],[9.11,3.95,TAN]].forEach(function(g,k){
            box(s, g[0], 1.1, g[1], 1.57, g[2]);
            bl(s, (d.boxes||[])[k], {x:g[0]+0.1,y:1.15,w:g[1]-0.2,h:1.47,fontSize:14,color:"000000"}, "box "+(k+1), n);
          });
          tx(s, d.heading, {x:0.18,y:2.76,w:7.9,h:0.42,fontSize:18,bold:true,color:"000000",align:"left"}, "chart heading", n);
          var all=[]; d.chart.series.forEach(function(se){ se.values.forEach(function(v){ if(typeof v==="number"&&isFinite(v)) all.push(v); }); });
          chart(s, pptx.ChartType.line, d.chart, {x:0.16,y:3.23,w:8.19,h:3.9,chartColors:[BRN,GREY],lineSize:2,lineDataSymbol:"none",showValue:false,
            showCatAxisTitle:!!d.xTitle,catAxisTitle:d.xTitle||"",catAxisTitleFontSize:11,
            valAxisMinVal:all.length?Math.floor(Math.min.apply(null,all))-1:undefined,valAxisMaxVal:all.length?Math.ceil(Math.max.apply(null,all)):undefined,showLegend:true});
          [[3.28,1.28,BRN],[4.78,1.04,TAN],[6.04,1.04,BRN]].forEach(function(g,k){
            tx(s, (d.notes||[])[k], {x:8.49,y:g[0],w:4.62,h:g[1],fontSize:14,color:"000000",align:"center",fill:{color:g[2]}}, "note "+(k+1), n);
          });
        } else if(d.layout==="line"){
          chart(s, pptx.ChartType.line, d.chart, {x:0.9,y:1.05,w:12.2,h:6.05,chartColors:[GOLD],lineSize:2.5,lineDataSymbol:"circle",lineDataSymbolSize:7,
            dataLabelPosition:"t",dataLabelColor:"FFFFFF",catAxisLabelColor:"FFFFFF",valAxisLabelColor:"FFFFFF",showLegend:false,
            showTitle:!!d.name,title:d.name||"",titleColor:GOLD,titleFontSize:24,showValAxisTitle:!!d.yTitle,valAxisTitle:d.yTitle||"",valAxisTitleColor:"FFFFFF"}, d.name);
        } else if(d.layout==="outlook"){
          [[1.0,1.4,2.07,TAN],[3.52,3.87,1.01,BRN],[4.97,5.29,1.83,TAN]].forEach(function(g,k){
            var sec=(d.sections||[])[k]||{};
            tx(s, sec.head, {x:0.37,y:g[0],w:6,h:0.36,fontSize:15,bold:true,color:GOLD,align:"left"}, "heading "+(k+1), n);
            box(s, 0.3, g[1], 12.74, g[2], g[3]);
            bl(s, sec.items, {x:0.42,y:g[1]+0.04,w:12.5,h:g[2]-0.08,fontSize:12,color:"000000"}, (sec.head||"box "+(k+1)), n);
          });
        }
      });
    }
`;

const EXPORTER_CALL = String.raw`    if(ALWAYS()||only==='market') (function(){
      /* pictures win when there are any (an upload, or a month spliced with pictures): an old month's editable
         slides never sit behind new pictures. Picture pages carry their own branding, no logo is stamped. */
      var imgs=(typeof MARKET_UPDATE_IMAGES!=="undefined"&&MARKET_UPDATE_IMAGES.length)?MARKET_UPDATE_IMAGES:[];
      if(imgs.length){ imgs.forEach(function(d){ if(!d)return; var s=pptx.addSlide(); s.background={color:"FFFFFF"}; s.addImage({data:d,x:0,y:0,w:W,h:Hh,sizing:{type:"contain",w:W,h:Hh}}); }); return; }
      var D=(typeof window!=="undefined"&&window.MARKET_UPDATE_EDIT)||((typeof MARKET_UPDATE_DATA!=="undefined")?MARKET_UPDATE_DATA:null);
      if(D&&D.slides&&D.slides.length) muDeck(D.slides);
    })();
`;

const UI = String.raw`  /* ======== Market Update (W-169) ========
     The month's slides as data. Pictures win when there are any (an upload, or a month spliced with pictures): the
     tab then shows them and says they cannot be edited. Edits live in window.MARKET_UPDATE_EDIT, a copy of
     MARKET_UPDATE_DATA that the deck reads: kept when the family changes, lost on reload like the uploads, dropped
     by the × beside "Market Update slides". What is typed is text: it is escaped wherever it is shown. */
  function muEsc(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function muData(){
    if(!window.MARKET_UPDATE_EDIT && typeof MARKET_UPDATE_DATA!=='undefined' && MARKET_UPDATE_DATA) window.MARKET_UPDATE_EDIT=JSON.parse(JSON.stringify(MARKET_UPDATE_DATA));
    return window.MARKET_UPDATE_EDIT||null;
  }
  function muAt(o,p){ return p===''?o:String(p).split('.').reduce(function(a,k){ return a==null?a:a[k]; },o); }
  function muPut(o,p,v){ var ks=String(p).split('.'), last=ks.pop(), t=muAt(o,ks.join('.')); if(t!=null) t[last]=v; }
  function muFmt(v,f){
    if(typeof v!=='number'||!isFinite(v)) return '';
    var parts=Math.abs(v).toFixed(f.dp||0).split('.');
    if(f.thou) parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
    var t=parts.join('.')+(f.suffix||'');
    return v<0?(f.paren?'('+t+')':'-'+t):t;
  }
  function muSvg(c, dark){
    var W=520, H=290, horiz=(c.type==='bar'&&c.dir==='bar'), stacked=(c.grouping==='stacked'), n=c.cats.length, ns=c.series.length;
    var fg=dark?'#FFFFFF':'#222222', cols=c.type==='line'?(ns>1?['#B79165','#7F7F7F']:['#BD9568']):(ns>1?['#7F7F7F','#BD9568']:['#B79165']);
    var top=(c.title?30:14)+(ns>1?22:0), bot=horiz?14:(n>8?50:34), left=horiz?62:12, right=horiz?62:12;
    var lo=Infinity, hi=-Infinity;
    for(var j=0;j<n;j++){
      var ps=0, ng=0;
      c.series.forEach(function(s){ var v=s.values[j]; if(typeof v!=='number'||!isFinite(v)) return;
        if(stacked){ if(v>=0) ps+=v; else ng+=v; } else { lo=Math.min(lo,v); hi=Math.max(hi,v); } });
      if(stacked){ lo=Math.min(lo,ng); hi=Math.max(hi,ps); }
    }
    if(!isFinite(lo)){ lo=0; hi=1; }
    if(c.type==='bar'){ if(lo>0 && lo/hi>5/6) lo=lo-(hi-lo)*0.6; else lo=Math.min(lo,0); hi=Math.max(hi,0); }
    else { var pad=(hi-lo)*0.12||1; lo-=pad; hi+=pad; }
    if(hi===lo) hi=lo+1;
    var L=left, R=W-right, T=top, B=H-bot, band=(horiz?(B-T):(R-L))/Math.max(n,1);
    var val=function(v){ return horiz? L+(v-lo)/(hi-lo)*(R-L) : B-(v-lo)/(hi-lo)*(B-T); };
    var base=c.type==='bar'?val(Math.max(lo,0)):null;
    var o='<svg viewBox="0 0 '+W+' '+H+'" width="100%" style="display:block;font-family:Cambria;" role="img" aria-label="'+muEsc(c.title||'chart')+'">';
    if(c.title) o+='<text x="'+(W/2)+'" y="20" text-anchor="middle" font-size="17" font-weight="bold" fill="'+fg+'">'+muEsc(c.title)+'</text>';
    if(ns>1){ var lw=c.series.reduce(function(t,s){ return t+String(s.name).length*6.4+34; },0), lx=Math.max(4,(W-lw)/2);
      c.series.forEach(function(s,k){ o+='<rect x="'+lx+'" y="'+(top-17)+'" width="11" height="11" fill="'+cols[k%cols.length]+'"/><text x="'+(lx+15)+'" y="'+(top-7)+'" font-size="12" fill="'+fg+'">'+muEsc(s.name)+'</text>'; lx+=String(s.name).length*6.4+34; }); }
    if(c.type==='bar') o+=horiz?'<line x1="'+base+'" y1="'+T+'" x2="'+base+'" y2="'+B+'" stroke="#999"/>':'<line x1="'+L+'" y1="'+base+'" x2="'+R+'" y2="'+base+'" stroke="#999"/>';
    var fs=n>8?11:12;
    for(var k2=0;k2<n;k2++){
      var slot=horiz?(n-1-k2):k2, c0=(horiz?T:L)+slot*band, mid=c0+band/2, lab=muEsc(c.cats[k2]);
      if(horiz) o+='<text x="'+(L-4)+'" y="'+(mid+4)+'" text-anchor="end" font-size="'+fs+'" fill="'+fg+'">'+lab+'</text>';
      else if(n>8) o+='<text transform="translate('+mid+','+(B+12)+') rotate(-35)" text-anchor="end" font-size="'+fs+'" fill="'+fg+'">'+lab+'</text>';
      else o+='<text x="'+mid+'" y="'+(B+16)+'" text-anchor="middle" font-size="'+fs+'" fill="'+fg+'">'+lab+'</text>';
    }
    if(c.type==='bar'){
      var acc={}, accN={};
      c.series.forEach(function(s,k){
        s.values.forEach(function(v,j){
          if(typeof v!=='number'||!isFinite(v)) return;
          var slot=horiz?(n-1-j):j, c0=(horiz?T:L)+slot*band, bw=stacked?band*0.6:band*0.7/ns, off=stacked?band*0.2:band*0.15+k*bw;
          var from=0; if(stacked){ if(v>=0){ from=acc[j]||0; acc[j]=from+v; } else { from=accN[j]||0; accN[j]=from+v; } }
          var a=val(Math.max(lo,from)), b=val(from+v), p1=Math.min(a,b), len=Math.max(Math.abs(b-a),0.5), col=cols[k%cols.length], txt=muEsc(muFmt(v,c.fmt));
          if(horiz){ o+='<rect x="'+p1+'" y="'+(c0+off)+'" width="'+len+'" height="'+bw+'" fill="'+col+'"/><text x="'+(Math.max(a,b)+3)+'" y="'+(c0+off+bw/2+4)+'" font-size="11" fill="'+fg+'">'+txt+'</text>'; }
          else { o+='<rect x="'+(c0+off)+'" y="'+p1+'" width="'+bw+'" height="'+len+'" fill="'+col+'"/>';
            var ty=stacked?(p1+len/2+4):(v>=0?p1-3:p1+len+11); o+='<text x="'+(c0+off+bw/2)+'" y="'+ty+'" text-anchor="middle" font-size="'+(stacked?10:11)+'" fill="'+(stacked?'#FFFFFF':fg)+'">'+txt+'</text>'; }
        });
      });
    } else {
      c.series.forEach(function(s,k){
        var col=cols[k%cols.length], pts=[];
        s.values.forEach(function(v,j){ if(typeof v==='number'&&isFinite(v)) pts.push([L+j*band+band/2, val(v), v]); });
        o+='<polyline fill="none" stroke="'+col+'" stroke-width="2.5"'+(k?' stroke-dasharray="5 4"':'')+' points="'+pts.map(function(p){ return p[0]+','+p[1]; }).join(' ')+'"/>';
        pts.forEach(function(p){ o+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="'+col+'"/><text x="'+p[0]+'" y="'+(p[1]-7)+'" text-anchor="middle" font-size="11" fill="'+fg+'">'+muEsc(muFmt(p[2],c.fmt))+'</text>'; });
      });
    }
    return o+'</svg>';
  }
  function muEd(p, t, cls, tag){ tag=tag||'span'; return '<'+tag+' class="mu-ed'+(cls?' '+cls:'')+'" contenteditable="plaintext-only" spellcheck="false" data-mu="'+p+'">'+muEsc(t)+'</'+tag+'>'; }
  function muList(p, items){
    return '<ul class="mu-ul">'+(items||[]).map(function(t,j){ return '<li>'+muEd(p+'.'+j,t)+'<button type="button" class="mu-x" data-del="'+p+'" data-j="'+j+'" title="Remove this bullet">&times;</button></li>'; }).join('')+
      '</ul><button type="button" class="mu-add" data-add="'+p+'">+ Add a bullet</button>';
  }
  function muChart(p, c, dark){
    var t='<table class="mu-tbl"><tr><th></th>'+c.series.map(function(s,k){ return '<th><input class="mu-in" data-mu="'+p+'.series.'+k+'.name" value="'+muEsc(s.name)+'" aria-label="Series '+(k+1)+' name"></th>'; }).join('')+'</tr>'+
      c.cats.map(function(cat,j){ return '<tr><td><input class="mu-in" data-mu="'+p+'.cats.'+j+'" value="'+muEsc(cat)+'" aria-label="Label '+(j+1)+'"></td>'+
        c.series.map(function(s,k){ return '<td><input class="mu-num" inputmode="decimal" data-mu="'+p+'.series.'+k+'.values.'+j+'" value="'+muEsc(s.values[j])+'" aria-label="'+muEsc(cat)+' value"></td>'; }).join('')+'</tr>'; }).join('')+'</table>';
    return '<div class="mu-chart" data-chart="'+p+'"><div class="mu-svg">'+muSvg(c,dark)+'</div><details class="mu-det"><summary>Chart data (edit a label or number; the chart redraws)</summary>'+t+'</details></div>';
  }
  function muSlide(d, i){
    var P=function(k){ return i+'.'+k; }, dark=(d.layout==='flows'||d.layout==='line'), lg=(typeof BRAND_LOGO!=='undefined'&&BRAND_LOGO)?BRAND_LOGO:'', b='';
    if(d.layout==='equity'){
      var grid=function(k,g){ return '<div><div class="mu-cell mu-brn mu-hd">'+muEd(P(k+'.head'),g.head)+'</div>'+(g.items||[]).map(function(t,j){ return '<div class="mu-cell mu-tan">'+muEd(P(k+'.items.'+j),t)+'</div>'; }).join('')+'</div>'; };
      b='<div class="mu-grid2"><div>'+muChart(P('global'),d.global,false)+'<div class="mu-line">'+muEd(P('sector'),d.sector)+'</div><div class="mu-grid2 mu-even">'+grid('top',d.top)+grid('bottom',d.bottom)+'</div></div>'+
        '<div>'+muChart(P('nifty'),d.nifty,false)+'<div class="mu-small">'+muEd(P('nifty.note'),d.nifty.note)+'</div>'+
        '<div class="mu-row"><span class="mu-head">'+muEd(P('sip.title'),d.sip.title)+'</span><span class="mu-small">'+muEd(P('sip.note'),d.sip.note)+'</span></div>'+muChart(P('sip'),d.sip,false)+'</div></div>';
    } else if(d.layout==='flows'){
      b='<div class="mu-sub">'+muEd(P('subtitle'),d.subtitle)+'</div><div class="mu-flows"><div class="mu-axis"><div>&uarr; '+muEd(P('up'),d.up)+'</div><div>&darr; '+muEd(P('down'),d.down)+'</div></div>'+muChart(P('chart'),d.chart,true)+'</div>'+
        '<div class="mu-right mu-big">'+muEd(P('note'),d.note)+'</div>';
    } else if(d.layout==='debt'){
      b='<div class="mu-grid3">'+(d.boxes||[]).map(function(x,k){ return '<div class="mu-box '+(k===1?'mu-brn':'mu-tan')+'">'+muList(P('boxes.'+k),x)+'</div>'; }).join('')+'</div>'+
        '<div class="mu-grid2 mu-wide"><div><div class="mu-head mu-dk">'+muEd(P('heading'),d.heading)+'</div>'+muChart(P('chart'),d.chart,false)+'<div class="mu-center">'+muEd(P('xTitle'),d.xTitle)+'</div></div>'+
        '<div>'+(d.notes||[]).map(function(t,k){ return '<div class="mu-note-box '+(k===1?'mu-tan':'mu-brn')+'">'+muEd(P('notes.'+k),t)+'</div>'; }).join('')+'</div></div>';
    } else if(d.layout==='line'){
      b='<div class="mu-row"><span class="mu-head">'+muEd(P('name'),d.name)+'</span><span class="mu-small">'+muEd(P('yTitle'),d.yTitle)+'</span></div>'+muChart(P('chart'),d.chart,true);
    } else if(d.layout==='outlook'){
      b=(d.sections||[]).map(function(sec,k){ return '<div class="mu-head">'+muEd(P('sections.'+k+'.head'),sec.head)+'</div><div class="mu-box '+(k===1?'mu-brn':'mu-tan')+'">'+muList(P('sections.'+k+'.items'),sec.items)+'</div>'; }).join('');
    }
    return '<div class="mu-slide'+(dark?' dark':'')+'" data-i="'+i+'"><div class="mu-tool"><span>Slide '+(i+1)+' of the Market Update</span><button type="button" class="mu-reset" data-reset="'+i+'">Reset this slide</button></div>'+
      '<div class="mu-band">'+muEd(P('title'),d.title,'mu-title')+(lg?'<img src="'+lg+'" alt="">':'')+'</div><div class="mu-body">'+b+'</div></div>';
  }
  function renderMarket(){
    var s=document.getElementById('s-market'); if(!s) return;
    var imgs=(typeof MARKET_UPDATE_IMAGES!=='undefined'&&MARKET_UPDATE_IMAGES.length)?MARKET_UPDATE_IMAGES:[], D=imgs.length?null:muData();
    var h='<div class="card"><h3 style="margin:0 0 6px;">Market Update</h3>';
    if(imgs.length){
      h+='<p class="mu-note">These Market Update slides are pictures ('+imgs.length+'), so they cannot be edited here; they go into the deck as they are. The &times; beside “Market Update slides” in the side panel brings back the built-in slides.</p>'+
        imgs.map(function(d,k){ return '<img src="'+d+'" alt="Market Update slide '+(k+1)+'" style="display:block;width:100%;margin:0 0 12px;border:1px solid #ddd;">'; }).join('');
    } else if(!D||!D.slides||!D.slides.length){
      h+='<p class="mu-note">There are no Market Update slides for this month.</p>';
    } else {
      h+='<p class="mu-note">The '+muEsc(D.label||'')+' Market Update slides, as they go into the deck. Click any title, bullet, box or note to change it; open “Chart data” under a chart to change its labels and numbers. '+
        'Edits are kept when you load another family and are lost when the page is reloaded, like the uploaded files.</p><div class="mu-msg" role="status"></div>'+D.slides.map(muSlide).join('');
    }
    s.innerHTML=h+'</div>';
    try{ ensureDlBtns(); }catch(e){}
    if(!D) return;
    var msg=function(t){ var m=s.querySelector('.mu-msg'); if(m) m.textContent=t||''; };
    var redraw=function(el){ var c=el.closest('.mu-chart'); if(!c) return; var p=c.getAttribute('data-chart'), i=+p.split('.')[0];
      c.querySelector('.mu-svg').innerHTML=muSvg(muAt(D.slides,p), /^(flows|line)$/.test(D.slides[i].layout)); };
    s.oninput=function(e){ var el=e.target; if(el.classList&&el.classList.contains('mu-ed')) muPut(D.slides, el.getAttribute('data-mu'), el.textContent); };
    s.onkeydown=function(e){ if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('mu-ed')){ e.preventDefault(); e.target.blur(); } };
    s.onchange=function(e){
      var el=e.target, p=el.getAttribute&&el.getAttribute('data-mu'); if(!p) return;
      if(el.classList.contains('mu-num')){
        var old=muAt(D.slides,p), typed=String(el.value), raw=typed.trim().replace(/,/g,'');
        if(!/^-?\d+(\.\d+)?$/.test(raw)){ el.value=(old==null?'':old); el.classList.add('mu-bad'); msg('“'+typed+'” is not a number, so it was not taken; the old value '+old+' stays.');
          setTimeout(function(){ el.classList.remove('mu-bad'); },1500); return; }
        muPut(D.slides,p,+raw); msg('');
      } else muPut(D.slides,p,el.value);
      redraw(el);
    };
    s.onclick=function(e){
      var el=e.target; if(!el.getAttribute) return;
      var add=el.getAttribute('data-add'), del=el.getAttribute('data-del'), rs=el.getAttribute('data-reset');
      if(add){ var L=muAt(D.slides,add); if(L&&L.push){ L.push(''); renderMarket(); var f=s.querySelector('[data-mu="'+add+'.'+(L.length-1)+'"]'); if(f) f.focus(); } }
      else if(del){ var L2=muAt(D.slides,del); if(L2&&L2.splice){ L2.splice(+el.getAttribute('data-j'),1); renderMarket(); } }
      else if(rs!=null&&rs!==''){ D.slides[+rs]=JSON.parse(JSON.stringify(MARKET_UPDATE_DATA.slides[+rs])); renderMarket(); msg('Slide '+(+rs+1)+' is back as built in.'); }
    };
  }
  window.renderMarketTab=renderMarket;

`;

const CSS = String.raw`.mu-note{font-size:12.5px;color:#555;margin:0 0 10px;}
.mu-msg{font-size:12.5px;color:#931621;min-height:16px;margin:0 0 6px;}
.mu-slide{border:1px solid var(--grey-l);margin:0 0 20px;background:#fff;}
.mu-slide.dark .mu-body{background:#161616;color:#fff;}
.mu-tool{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#666;padding:4px 12px;background:#FAF7F2;}
.mu-reset{font-family:Cambria;font-size:12px;border:1px solid #BD9568;background:#fff;color:#7a5c38;border-radius:3px;padding:2px 10px;cursor:pointer;}
.mu-band{background:#000;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;border-bottom:4px solid #BD9568;}
.mu-band img{height:30px;width:auto;}
.mu-title{font-family:Cambria;font-size:24px;font-weight:bold;text-transform:uppercase;min-width:30%;}
.mu-body{padding:12px 16px;font-family:Cambria;font-size:14px;}
.mu-ed{outline:none;border-radius:2px;white-space:pre-wrap;cursor:text;}
.mu-ed:hover{box-shadow:0 0 0 1px #BD9568;}
.mu-ed:focus{box-shadow:0 0 0 2px #BD9568;}
.mu-ed:empty:before{content:"(empty)";color:#999;}
.mu-grid2{display:grid;grid-template-columns:1fr 1.15fr;gap:14px;}
.mu-grid2.mu-even{grid-template-columns:1fr 1fr;gap:8px;}
.mu-grid2.mu-wide{grid-template-columns:1.8fr 1fr;margin-top:10px;}
.mu-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;}
.mu-box{border-radius:14px;padding:10px 14px;color:#000;}
.mu-tan{background:#DBC8B2;color:#000;}
.mu-brn{background:#B79165;color:#000;}
.mu-hd{color:#fff;font-weight:bold;}
.mu-cell{padding:7px 10px;text-align:center;margin:0 0 6px;}
.mu-line{border:1px solid var(--grey-l);text-align:center;padding:6px;margin:8px 0;}
.mu-ul{margin:0;padding-left:20px;list-style:"\27A2  ";}
.mu-ul li{margin:0 0 4px;}
.mu-x{border:none;background:none;color:#931621;cursor:pointer;font-size:14px;margin-left:4px;}
.mu-add{border:1px dashed #7a5c38;background:rgba(255,255,255,.5);color:#3a2a18;cursor:pointer;font-family:Cambria;font-size:11.5px;margin-top:4px;padding:1px 8px;border-radius:3px;}
.mu-head{font-size:17px;font-weight:bold;color:#BD9568;margin:8px 0 4px;display:inline-block;}
.mu-head.mu-dk{color:#000;}
.mu-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;}
.mu-small{font-size:12px;font-style:italic;display:block;text-align:right;}
.mu-sub{font-size:20px;font-weight:bold;margin:0 0 6px;}
.mu-flows{display:grid;grid-template-columns:110px 1fr;gap:6px;align-items:center;}
.mu-axis{display:flex;flex-direction:column;gap:60px;font-size:12px;text-align:center;}
.mu-right{text-align:right;}
.mu-big{font-size:17px;margin-top:6px;}
.mu-center{text-align:center;font-weight:bold;margin:2px 0;}
.mu-note-box{padding:12px 14px;text-align:center;margin:0 0 10px;}
.mu-det{font-size:12px;margin:2px 0 6px;}
.mu-det summary{cursor:pointer;color:#7a5c38;}
.mu-slide.dark .mu-det summary{color:#DBC8B2;}
.mu-tbl{border-collapse:collapse;margin-top:4px;}
.mu-tbl td,.mu-tbl th{padding:1px 3px;}
.mu-tbl input{width:96px;font-family:Cambria;font-size:12px;padding:1px 4px;border:1px solid #ccc;color:#000;background:#fff;}
.mu-bad{border-color:#931621!important;background:#FCE8E8!important;}
`;

applyPatch('W-169 editable Market Update slides', [
  {
    label: 'data: the month\'s pictures leave the page; the editable slides and the built-in pictures list arrive',
    from: IMAGES_NOW,
    to: 'var MARKET_UPDATE_IMAGES=[];\n' +
        'var MARKET_UPDATE_DATA=' + JSON.stringify(DATA).replace(/</g, '\\u003c') + ';\n' +
        'var MARKET_UPDATE_BUILTIN=MARKET_UPDATE_IMAGES.slice();\n',
  },
  {
    label: 'exporters: the Market Update slides are built natively when there are no pictures',
    from: '    if(ALWAYS()) (function(){ var imgs=(typeof MARKET_UPDATE_IMAGES!=="undefined"&&MARKET_UPDATE_IMAGES.length)?MARKET_UPDATE_IMAGES:[]; imgs.forEach(function(d){ if(!d)return; var s=pptx.addSlide(); s.background={color:"FFFFFF"}; s.addImage({data:d,x:0,y:0,w:W,h:Hh,sizing:{type:"contain",w:W,h:Hh}}); }); })();\n',
    to: EXPORTER + EXPORTER_CALL,
  },
  {
    label: 'reset: the × brings back the built-in slides (KI-009)',
    from: "    } else if(kind==='mkt'){\n      if(typeof MARKET_UPDATE_IMAGES!=='undefined') activeRef.MARKET_UPDATE_IMAGES=MARKET_UPDATE_IMAGES.slice();\n      clearInput('up-mkt');\n    }\n",
    to: "    } else if(kind==='mkt'){\n" +
        "      /* W-169 (KI-009): the month's built-in pictures if it was spliced with pictures, otherwise its editable slides\n" +
        "         without the analyst's edits; the status line says which */\n" +
        "      MARKET_UPDATE_IMAGES=(typeof MARKET_UPDATE_BUILTIN!=='undefined'?MARKET_UPDATE_BUILTIN:[]).slice(); window.MARKET_UPDATE_EDIT=null;\n" +
        "      defaultText+=MARKET_UPDATE_IMAGES.length?(' ('+MARKET_UPDATE_IMAGES.length+' pictures)'):' (editable slides)';\n" +
        "      clearInput('up-mkt'); try{ renderMarket(); }catch(e){}\n" +
        "    }\n",
  },
  {
    label: 'sections: Market Update first in the presentation flow',
    from: "  var TAB_SECTIONS=[\n    ['Portfolio Update',",
    to: "  var TAB_SECTIONS=[\n    ['Market Update',           ['market']],\n    ['Portfolio Update',",
  },
  {
    label: 'tabs: the Market Update tab after Home',
    from: "var TABS=[['home','Home'],['ips','IPS Profile'],",
    to: "var TABS=[['home','Home'],['market','Market Update'],['ips','IPS Profile'],",
  },
  {
    label: 'render list: renderMarket',
    from: "      ['renderHome',renderHome],['renderCost',renderCost],",
    to: "      ['renderHome',renderHome],['renderMarket',renderMarket],['renderCost',renderCost],",
  },
  {
    label: 'UI: the Market Update tab',
    from: '  function renderDisc(){\n',
    to: UI + '  function renderDisc(){\n',
  },
  {
    label: 'upload: the status says pictures, and the tab shows them',
    from: 'if(st)st.textContent="Uploaded ("+MARKET_UPDATE_IMAGES.length+")"; }',
    to: 'if(st)st.textContent="Uploaded pictures ("+MARKET_UPDATE_IMAGES.length+")"; if(window.renderMarketTab) window.renderMarketTab(); }',
  },
  {
    label: 'side panel: the built-in slides are editable',
    from: '<div class="refstatus" id="rs-mkt">Embedded default · Dec 2026 (6)</div>',
    to: '<div class="refstatus" id="rs-mkt">Embedded default · Dec 2026 (editable slides)</div>',
  },
  {
    label: 'styles: the Market Update tab',
    from: '.card{background:#fff;border:1px solid var(--grey-l);margin:16px 0;padding:18px 20px;}\n',
    to: '.card{background:#fff;border:1px solid var(--grey-l);margin:16px 0;padding:18px 20px;}\n' + CSS,
  },
]);
