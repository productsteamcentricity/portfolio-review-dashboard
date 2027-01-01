/* ============================================================================
   2027-01-01 - W-325 (CR-0076, D554): arbitrage funds count as cash and debt on the current page too
   ("Yes, both pages", the owner, 1 Jan 2027; his rule of 30 Dec 2026).

   An arbitrage fund has net equity 0: its hedged shares and its cash count as cash inside the equity
   analytics, the rest as debt. Arbitrage funds only; every other hybrid fund is unchanged, and so are
   the IPS asset-class and cash rows, the tax class and the averages of yield and duration.

   One function gives the two parts (arbitrageSplit: the new dashboard's engine/lookthrough/arbitrage.ts),
   and everything reads it:
     - equity analytics: market caps and top sectors with one line "Cash & Equivalents" inside the 100%;
       debt analytics: the debt part alone; a fund that cannot be split counts as before and is named;
     - equityAnalytics.shares (ENGINE.arbitrage.sharesOf): the same block without that cash. What judges a size, a
       sector or a company reads it: observations, SWOT, insights, five IPS rows, the CIO pages;
     - overlap: arbitrage funds are left out; the AI Analyst says so;
     - Current vs Sample: wholly in the Debt row; the impact of a plan: both sides by the same rule.
   This page's data does not list the rows the vendor gives as negative (short futures): the two parts do
   not need them, and a record that adds to more than 100% is that case; one below 100% is not split.

   The shared insight engine is rebuilt (app/src/insights/legacy-entry.ts; name and SHA-256 in
   tools/patches/assets/insights.json): its adapter reads a fund whose record lists no share as one nobody
   looked through, and no input of the page can say otherwise; the sentences are the new dashboard's own.
   No screen, deck or workbook of the new dashboard changes.

   Anchored, each exactly once; a second run writes nothing. Run after 2026-12-31-w324-one-asterisk.js.

     node tools/patches/2027-01-01-w325-arbitrage-page.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');
const R = String.raw;
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/* ---- the insights bundle (as 2026-12-30-w310-2-insights-bundle.js) ---- */
const OLD = { file: 'insights-64503d1e.js', sha256: '64503d1ee55686a2ae5a3418cc04e0872daf654e0b91b7988c2b2eba50067cb2' };
const DIR = path.join(__dirname, 'assets');
const M = JSON.parse(fs.readFileSync(path.join(DIR, 'insights.json'), 'utf8'));
const ASSET = fs.readFileSync(path.join(DIR, M.file), 'utf8');
if (sha256(ASSET) !== M.sha256 || M.file !== 'insights-' + M.sha256.slice(0, 8) + '.js') throw new Error('insights asset ' + M.file + ' does not match its SHA-256 in insights.json');
if (ASSET.indexOf('</script') >= 0 || ASSET.indexOf('\u0000') >= 0 || ASSET.indexOf('\r') >= 0) throw new Error('insights asset is not fit for the engine block');
const HEAD = (m) => '  /* CR-0020 (W-206): the shared insight engine (' + m.file + ', SHA-256 ' + m.sha256 + '), built by';
const bundleEdits = (() => {
  const page = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const marker = '  /* CR-0020 (W-206): the shared insight engine (';
  const h = page.indexOf(marker);
  if (h < 0 || page.indexOf(marker, h + 1) >= 0) throw new Error('index.html must carry the insights bundle exactly once');
  const OPEN = '  var _cioLoadWhy=null;\n  try{\n';
  const CLOSE = '\n  }catch(e){ ' + M.global + '=null; _cioLoadWhy=';
  const o = page.indexOf(OPEN, h);
  const c = o < 0 ? -1 : page.indexOf(CLOSE, o);
  if (o < 0 || c < 0) throw new Error('the insights bundle\'s glue was not found in index.html');
  const inPage = page.slice(o + OPEN.length, c);
  const shaIn = sha256(inPage + '\n');
  /* already swapped (a second run, or a page rebuilt from its base, whose earlier scripts take the bundle insights.json names) */
  if (shaIn === M.sha256) {
    if (page.indexOf(HEAD(M)) !== h) throw new Error('the insights bundle ' + M.file + ' is in index.html under another name');
    return [];
  }
  if (shaIn !== OLD.sha256) throw new Error('index.html carries an insights bundle (SHA-256 ' + shaIn + ') that is neither ' + OLD.file + ' nor ' + M.file + '; rebuild the page from the base page with the patch scripts');
  return [
    { label: 'engine: the insights bundle ' + OLD.file + ' -> ' + M.file, from: inPage, to: ASSET.replace(/\n$/, '') },
    { label: 'engine: the bundle\'s name and SHA-256 in its comment', from: HEAD(OLD), to: HEAD(M) },
  ];
})();

/* ---- the engine ---- */
const FUNCTIONS = R`  /* CR-0076 (W-325): an arbitrage fund in two parts, by the owner's rule of 30 Dec 2026: its hedged shares and its cash, which the
     equity analytics count as cash, and the rest, which is debt. The new dashboard's engine/lookthrough/arbitrage.ts, line for line; the
     one place that decides it. The debt part is the debt and cash of the record less its cash, the lines of its rating mix the house
     rating map files under "Cash & Equivalents"; the cash part is 100 less the debt part. No guess: a record without a rating split, or
     whose parts do not reach 100, is not split. This page's data leaves out the vendor's negative rows (short futures, negative cash), so a
     record of more than 100 is one whose negative rows are not here; the two parts do not need them. */
  var ARB_CASH="Cash & Equivalents", ARB={
    note:"Arbitrage funds: their hedged shares and cash are shown as cash; the rest is in debt.",
    overlap:"Arbitrage funds are left out: their shares are counted as cash.",
    noPair:"arbitrage funds are left out, and fewer than two other funds with equity are held",
    signal:"Arbitrage funds are left out of the overlap: their shares are counted as cash.",
    onlyShares:"the only shares of the portfolio are those of arbitrage funds, which are counted as cash",
    onlyLooked:"the only shares of the portfolio that are looked through are those of arbitrage funds, which are counted as cash",
    positions:"The shares of arbitrage funds are not counted: they are shown as cash.",
    average:"An arbitrage fund counts in this average with its debt and its cash together.",
    debtSlide:"The yield and duration count the cash of arbitrage funds; the rating and issuer percentages do not.",
    ips:"Market caps, sectors and stocks are measured here on the shares alone, without the cash of arbitrage funds.",
    cvs:"Arbitrage funds count as debt here: their shares are fully hedged.",
    impact:"Cash & Equivalents: the shares and cash of arbitrage funds, counted as cash.",
    srcCash:"Arbitrage fund: its shares and cash, as cash", srcDebt:"Arbitrage fund: its debt, without the cash",
    noShares:"the source lists no shares for it",
    noRatings:"the source gives no rating split of its debt and cash, so its cash is not known",
    notHundred:"its shares, short futures, debt and cash do not add up to 100% in the source" };
  /* an arbitrage fund, by its category, its name or its record's; no fund of funds, and no share held directly */
  function isArbitrageHolding(h){
    if(!h||h.directEquity||h.heldShare) return false;
    var nm=String(h.name||""), cat=String(h.category||"");
    if(/\bfofs?\b|fund of funds?/i.test(nm+" "+cat)) return false;
    return /arbitrage/i.test(cat)||/\barbitrage\b/i.test(nm)||/\barbitrage\b/i.test(String(h.eqKey||h.hyKey||h.dbKey||""));
  }
  function arbitrageSplit(hy){
    var ROUND=0.001, TOL=0.02, same=function(a,b){ return Math.abs(a-b)<=ROUND; };
    if(!hy||!hy.eq) return {notSplit:ARB.noShares};
    var d=hy.db, sum=function(ls){ return ls.reduce(function(t,l){ return t+l.a; },0); };
    if(!d||Math.abs(Object.keys(d.rating||{}).reduce(function(t,k){ return t+(+d.rating[k]||0); },0)-100)>TOL) return {notSplit:ARB.noRatings};
    if(d.weight==null||hy.eq.weight==null||(+hy.eq.weight)+(+d.weight)<100-TOL) return {notSplit:ARB.notHundred};
    var W=+d.weight, linesOf=function(o){ return Object.keys(o||{}).map(function(k){ return {k:k,a:(+o[k]||0)*W/100}; }); };
    var isCash=function(l){ return ratingGroup(l.k)===ARB_CASH; };
    var ratings=linesOf(d.rating), cash=sum(ratings.filter(isCash)), rest=W-cash;
    if(rest<-ROUND) return {notSplit:ARB.notHundred};
    var debtPct=rest>ROUND?rest:0;
    if(debtPct===0) return {cashPct:100,debtPct:0,debt:null};
    var issuers=linesOf(d.issuer), by=function(x){ return function(p,q){ return Number(same(q.a,x))-Number(same(p.a,x)); }; };
    /* the lines of the issuer list that are the fund's cash, with the amounts to take off them: a line named like cash that the source
       rates as something else stays, and a line of another name can be the cash (a derivative position), by its size */
    var off=issuers.filter(function(l){ return notAnIssuer(l.k)==="Cash & Equivalent"; }).map(function(l){ return {k:l.k,a:l.a}; }), gap=cash-sum(off);
    if(gap<-ROUND){ var over=-gap;
      off.slice().sort(function(p,q){ return by(over)(p,q)||q.a-p.a; }).forEach(function(l){ var stays=Math.min(Math.max(l.a,0),Math.max(-gap,0)); l.a-=stays; gap+=stays; }); }
    if(gap>ROUND){
      var others=issuers.filter(function(l){ var k=notAnIssuer(l.k); return k!==null&&k!=="Cash & Equivalent"&&(same(l.a,gap)||k==="Derivatives"); });
      others.sort(by(gap)).forEach(function(l){ var a=Math.min(Math.max(l.a,0),Math.max(gap,0)); if(a>0) off.push({k:l.k,a:a}); gap-=a; }); }
    /* cash the list does not name is in what it leaves out, where that is large enough; else no line can be told from it */
    var left=(cash-sum(off)>W-sum(issuers)+ROUND)?[]:issuers.map(function(l){ var t=off.filter(function(o){ return o.k===l.k; }), a=l.a-sum(t);
      return t.length&&Math.abs(a)<=ROUND?null:{k:l.k,a:a}; }).filter(Boolean);
    /* the sector line the source files each cash line under, measured by the new dashboard on every record of the reference data */
    var sec={}, want={}, cut={}, oth="Others", sectorOf=function(k){
      return /\bclearing\s+corporation\s+of\s+india\b/i.test(k)?"Finance":/\btri[\s-]?party\b|\btreps\b|\brepo\s+instruments\b|\bderivat/i.test(k)?"Miscellaneous":oth; };
    linesOf(d.sector).forEach(function(l){ sec[l.k]=(sec[l.k]||0)+l.a; });
    off.forEach(function(l){ var s=sectorOf(l.k); want[s]=(want[s]||0)+l.a; });
    var ot=(want[oth]||0)+(cash-sum(off)); delete want[oth];
    var take=function(k,a){ var now=(sec[k]||0)-a; if(now<-ROUND) return false; sec[k]=now; cut[k]=true; return true; };
    Object.keys(want).forEach(function(k){ if(!take(k,want[k])) ot+=want[k]; });
    var sectors=take(oth,ot)?Object.keys(sec).filter(function(k){ return !(cut[k]&&Math.abs(sec[k])<=ROUND); }).map(function(k){ return {k:k,a:sec[k]}; }):[];
    var rowsOf=function(ls){ return ls.map(function(l){ return {label:l.k,pct:l.a/debtPct*100}; }); };
    return {cashPct:100-debtPct, debtPct:debtPct, debt:{weightPct:debtPct, ratings:rowsOf(ratings.filter(function(l){ return !isCash(l); })), issuers:rowsOf(left), sectors:rowsOf(sectors)}};
  }
  /* the equity block a judgment reads, whatever is judged (a size, a sector, a company): the shares alone. The tables print the other */
  function sharesOf(ea){ return (ea&&ea.shares)||ea; }
  function arbitrageWords(ea){ var a=ea&&ea.arbitrage; return a?[a.note,a.asHeld].filter(Boolean).join(" "):""; }
`;
const BRANCH = R`      /* CR-0076: an arbitrage fund by its two parts: cash in the equity block (no size, sector or company), the rest in the debt block.
         What it adds to each sleeve is kept as held beside, for the IPS allocation and cash rows, which the rule does not move */
      if (isArbitrageHolding(h)){
        var _ap=(h.eqKey&&EQ[h.eqKey])?{notSplit:ARB.noRatings}:(h.hyKey&&HY[h.hyKey])?arbitrageSplit(HY[h.hyKey]):(h.dbKey&&DB[h.dbKey])?{notSplit:ARB.noShares}:null;
        if (_ap&&_ap.notSplit){ if(!arbAsHeld.some(function(x){ return x.name===h.name; })) arbAsHeld.push({name:h.name,reason:_ap.notSplit}); }
        else if (_ap){
          var _ah=HY[h.hyKey], _aw=(_ah.eq.weight||0)/100*Cv, _ad=hyDebtPct(_ah)/100*Cv, _ac=_ap.cashPct/100*Cv;
          Object.keys(_ah.eq.mcap).forEach(function(b){ addPct(arbHeld.mcap,b,_ah.eq.mcap[b]/100*_aw); }); arbHeld.exp+=_aw;
          arbFunds.push({key:h.hyKey,name:h.name,cashPct:_ap.cashPct,debtPct:_ap.debtPct,debt:_ap.debt});
          arbCash+=_ac;
          noteFund(eqFunds,h,h.hyKey,ARB.srcCash,_ac,_aw);
          dbCash(h,_ah.db.rating,_ad);
          if (_ap.debt){
            var _ae=_ap.debtPct/100*Cv;
            [[db_sector,"sectors"],[db_rating,"ratings"],[db_issuer,"issuers"]].forEach(function(x){ _ap.debt[x[1]].forEach(function(l){ addPct(x[0],l.label,l.pct/100*_ae); }); });
            db_exp+=_ae;
            noteFund(dbFunds,h,h.hyKey,ARB.srcDebt,_ae,_ad);
          } else { h.__fedDb=true; var _ai=rows.indexOf(h); if(_ai>=0&&_ad>0) dbSleeve[_ai]=(dbSleeve[_ai]||0)+_ad; }
          return;
        }
      }
      // pure equity analytics
      if (h.eqKey && EQ[h.eqKey]){
`;
const PRINTED = R`      allPct: { sectors: pctMap(eq_sector,eq_exp), stocks: pctMap(eq_stock,eq_exp) }
    };
    /* CR-0076: with the cash of arbitrage funds in the scope the block printed is the shares and that cash, one line inside the 100%;
       equityAnalytics.shares is the block above, on the shares alone, for whatever judges a size, a sector or a company (sharesOf);
       asHeld.mcap, the sizes with the funds as held, for the IPS cash row. A scope without such a fund has none of the three. */
    var _arbSaid=arbAsHeld.length?"Arbitrage funds counted as held: "+arbAsHeld.map(function(x){ return x.name+" ("+x.reason+")"; }).join("; ")+".":null;
    if (arbCash>0){
      var _own=equityAnalytics, _pe=eq_exp+arbCash, _line=function(){ return {k:ARB_CASH,pct:arbCash/_pe*100,beside:true}; },
          _of=function(list){ return list.map(function(x){ var y={}; Object.keys(x).forEach(function(k){ y[k]=x[k]; }); y.pct=x.pct*eq_exp/_pe; return y; }); },
          _ofMap=function(o){ var r={}; Object.keys(o).forEach(function(k){ r[k]=o[k]*eq_exp/_pe; }); return r; };
      _own.funds=eqFunds.filter(function(f){ return f.src!==ARB.srcCash; }).map(function(f){ var y={}; Object.keys(f).forEach(function(k){ y[k]=f[k]; }); y.pct=eq_exp>0?f.exp/eq_exp*100:0; return y; });
      if (!(eq_exp>0)) _own.why=eqExcl.some(function(x){ return !x.commodity; })?ARB.onlyLooked:ARB.onlyShares;
      var _hm={}; [eq_mcap,arbHeld.mcap].forEach(function(o){ Object.keys(o).forEach(function(k){ addPct(_hm,k,o[k]); }); });
      equityAnalytics={ hasData:true, exposureCr:_pe, sleeveCr:eqSleeve, uniqueStockCount:uniqueStockCount, totalStockCount:totalStockCount, uniqueStockSrc:uqSrc,
        uniqueStockNote:_own.why?_own.why.charAt(0).toUpperCase()+_own.why.slice(1)+".":uniqueStockNote+" "+ARB.positions,
        mcap:_of(_own.mcap).concat(_line()), funds:eqFunds, excluded:eqExcl, sectors:_of(_own.sectors).concat(_line()), stocks:_of(_own.stocks),
        allPct:{ sectors:_ofMap(_own.allPct.sectors), stocks:_ofMap(_own.allPct.stocks) },
        shares:_own, asHeld:{ mcap:normArr(_hm,eq_exp+arbHeld.exp) }, arbitrage:{ note:ARB.note, asHeld:_arbSaid, cashPct:arbCash/_pe*100, funds:arbFunds } };
    } else if (_arbSaid) equityAnalytics.arbitrage={ note:null, asHeld:_arbSaid, cashPct:0, funds:[] };
`;
const engineEdits = [
  { label: 'engine: an arbitrage fund in its two parts (one function)', from: R`  function computeReview(rows, REF, opts){` + '\n', to: FUNCTIONS + R`  function computeReview(rows, REF, opts){` + '\n' },
  { label: 'engine: the cash of arbitrage funds beside the blocks',
    from: R`    var eqSleeve=[], dbSleeve=[];   /* CR-0027: each holding's exposure, by its position in rows (crore) */` + '\n',
    to: R`    var eqSleeve=[], dbSleeve=[];   /* CR-0027: each holding's exposure, by its position in rows (crore) */` + '\n' +
      R`    var arbCash=0, arbHeld={mcap:{},exp:0}, arbFunds=[], arbAsHeld=[], arbOut={};   /* CR-0076 */` + '\n' },
  { label: 'engine: what a holding adds, and what it adds as held', from: R`    function noteFund(list,h,key,src,exp){`, to: R`    function noteFund(list,h,key,src,exp,held){   /* held (CR-0076): an arbitrage fund's sleeve as held, for the IPS rows */` },
  { label: 'engine: the sleeves stay as held', from: R`if(_sx>=0) _sa[_sx]=(_sa[_sx]||0)+exp;   /* CR-0027 */`, to: R`if(_sx>=0) _sa[_sx]=(_sa[_sx]||0)+(held==null?exp:held);   /* CR-0027 */` },
  { label: 'engine: an arbitrage fund in the two blocks', from: R`      // pure equity analytics` + '\n' + R`      if (h.eqKey && EQ[h.eqKey]){` + '\n', to: BRANCH },
  { label: 'engine: each holding\'s share of the printed block', from: R`    finishFunds(eqFunds,eq_exp); finishFunds(dbFunds,db_exp);`, to: R`    finishFunds(eqFunds,eq_exp+arbCash); finishFunds(dbFunds,db_exp);` },
  { label: 'engine: the printed equity block and the shares alone', from: R`      allPct: { sectors: pctMap(eq_sector,eq_exp), stocks: pctMap(eq_stock,eq_exp) }` + '\n    };\n', to: PRINTED },
  { label: 'engine: the words of the debt block',
    from: R`hybridCount: _dmf.hybridCount, avgWho: _dmf.who, basis: _dmf.basis` + '\n    };\n',
    to: R`hybridCount: _dmf.hybridCount, avgWho: _dmf.who, basis: _dmf.basis` + '\n    };\n' +
      R`    if (arbCash>0) debtAnalytics.arbitrage={ average:_dmf.hybridCount>0?ARB.average:null, slide:_dmf.hybridCount>0?ARB.debtSlide:null };   /* CR-0076 */` + '\n' +
      R`    else if (_arbSaid && !equityAnalytics.hasData) debtAnalytics.arbitrage={ average:null, slide:null, asHeld:_arbSaid };` + '\n' },
  { label: 'engine: arbitrage funds are in no overlap',
    from: R`      if(!key) return;` + '\n' + R`      var label=h.name;` + '\n',
    to: R`      if (isArbitrageHolding(h)){ arbOut[key||""]=1; return; }   /* CR-0076: left out, its shares are counted as cash */` + '\n' + R`      if(!key) return;` + '\n' + R`      var label=h.name;` + '\n' },
  { label: 'engine: the sentence of the overlap',
    from: R`      overlap.matrix.push(rrow);` + '\n    }\n',
    to: R`      overlap.matrix.push(rrow);` + '\n    }\n' +
      R`    if (Object.keys(arbOut).length){ overlap.arbitrageNote=ARB.overlap; if(!overlap.eligible && ovFunds.length+Object.keys(arbOut).filter(Boolean).length>=2) overlap.why=ARB.noPair; }   /* CR-0076 */` + '\n' },
  /* observations and SWOT */
  { label: 'engine: the observations judge the shares held',
    from: R`    // ============ 1a. CURRENT PORTFOLIO — Asset Allocation ============` + '\n',
    to: R`    // ============ 1a. CURRENT PORTFOLIO — Asset Allocation ============` + '\n' +
      R`    /* CR-0076: a judgment on a size, a sector or a stock reads the shares held, and says so, where the cash of arbitrage funds is printed beside them */` + '\n' +
      R`    var eqJ=sharesOf(equityAnalytics), _ofS=eqJ===equityAnalytics?"of the equity sleeve":"of the shares held", _ofE=eqJ===equityAnalytics?"of equity":"of the shares held";` + '\n' },
  { label: 'engine: the sizes as printed', from: R`return pct2(m.pct)+" "+m.k.toLowerCase().replace(" cap","-cap"); }).join(", ");`, to: R`return pct2(m.pct)+" "+(m.beside?"cash of arbitrage funds":m.k.toLowerCase().replace(" cap","-cap")); }).join(", ");` },
  { label: 'engine: the words on the mix', from: R`    if (equityAnalytics.hasData){` + '\n' + R`      var _mcCP={}; equityAnalytics.mcap.forEach(`, to: R`    if (eqJ.hasData){` + '\n' + R`      var _mcCP={}; eqJ.mcap.forEach(` },
  { label: 'engine: the mix is said where there are shares', from: R`      (equityAnalytics.hasData?(". Within the equity sleeve,`, to: R`      (eqJ.hasData?(". Within the equity sleeve,` },
  { label: 'engine: the largest sector', from: R`    var topSector = (equityAnalytics.hasData && equityAnalytics.sectors.length) ? equityAnalytics.sectors[0] : null;`, to: R`    var topSector = (eqJ.hasData && eqJ.sectors.length) ? eqJ.sectors[0] : null;` },
  { label: 'engine: the largest stock', from: R`    var topStock  = (equityAnalytics.hasData && equityAnalytics.stocks.length) ? equityAnalytics.stocks[0] : null;`, to: R`    var topStock  = (eqJ.hasData && eqJ.stocks.length) ? eqJ.stocks[0] : null;` },
  { label: 'engine: the tiers of sizes', from: R`    if (equityAnalytics.hasData){` + '\n' + R`      var _mcTiers={}; equityAnalytics.mcap.forEach(`, to: R`    if (eqJ.hasData){` + '\n' + R`      var _mcTiers={}; eqJ.mcap.forEach(` },
  { label: 'engine: the top three sectors', from: R`    var _sec3=(equityAnalytics.hasData?equityAnalytics.sectors.filter(`, to: R`    var _sec3=(eqJ.hasData?eqJ.sectors.filter(` },
  { label: 'engine: the base of the top three sectors', from: R`" = "+pct2(_sec3pct)+" of the equity sleeve, so the book`, to: R`" = "+pct2(_sec3pct)+" "+_ofS+", so the book` },
  { label: 'engine: the base of a single sector', from: R`concFacts.push("a single equity sector ("+topSector.k+", "+pct2(topSector.pct)+" of the equity sleeve)");`, to: R`concFacts.push("a single equity sector ("+topSector.k+", "+pct2(topSector.pct)+" "+_ofS+")");` },
  { label: 'engine: the base of a single stock', from: R`concFacts.push("a single stock ("+topStock.k+", "+pct2(topStock.pct)+" of the equity sleeve)");`, to: R`concFacts.push("a single stock ("+topStock.k+", "+pct2(topStock.pct)+" "+_ofS+")");` },
  { label: 'engine: the top stocks',
    from: R`    if (equityAnalytics.hasData && equityAnalytics.stocks.length>=5){` + '\n' + R`      var _nTop=equityAnalytics.stocks.length>=10?10:5;` + '\n' + R`      var _topSt=equityAnalytics.stocks.slice(0,_nTop)`,
    to: R`    if (eqJ.hasData && eqJ.stocks.length>=5){` + '\n' + R`      var _nTop=eqJ.stocks.length>=10?10:5;` + '\n' + R`      var _topSt=eqJ.stocks.slice(0,_nTop)` },
  { label: 'engine: the base of the top stocks', from: R`" stocks account for "+pct2(_topSt)+" of the equity sleeve, concentrating`, to: R`" stocks account for "+pct2(_topSt)+" "+_ofS+", concentrating` },
  { label: 'engine: the sizes of the opportunity', from: R`    if (equityAnalytics.hasData){` + '\n' + R`      var _mcO={}; equityAnalytics.mcap.forEach(`, to: R`    if (eqJ.hasData){` + '\n' + R`      var _mcO={}; eqJ.mcap.forEach(` },
  { label: 'engine: the base of the threat, sector', from: R`mktConcFacts.push(topSector.k+" ("+pct2(topSector.pct)+" of equity)");`, to: R`mktConcFacts.push(topSector.k+" ("+pct2(topSector.pct)+" "+_ofE+")");` },
  { label: 'engine: the base of the threat, stock', from: R`mktConcFacts.push(topStock.k+" ("+pct2(topStock.pct)+" of equity)");`, to: R`mktConcFacts.push(topStock.k+" ("+pct2(topStock.pct)+" "+_ofE+")");` },
  /* the AI Analyst */
  { label: 'engine: the overlap signal of an arbitrage fund',
    from: R`    idxs = (idxs || []).filter(function(i){ return i >= 0; });` + '\n',
    to: R`    if (isArbitrageHolding(h)) return aiaSig("overlap", "Overlap", "na", { leftOut: true }, ARB.signal);   /* CR-0076: by rule, no want of data */` + '\n' + R`    idxs = (idxs || []).filter(function(i){ return i >= 0; });` + '\n' },
  { label: 'engine: a signal left out by rule is no missing data', from: R`        var why = it.signals.filter(function(s){ return s.verdict === "na"; })`, to: R`        var why = it.signals.filter(function(s){ return s.verdict === "na" && !(s.evidence && s.evidence.leftOut); })` },
  { label: 'engine: the functions, for the exporters and the screens', from: R`    fmt:{pct2:pct2,cr2:cr2,ws:ws}` + '\n  };\n', to: R`    arbitrage:{words:ARB,isFund:isArbitrageHolding,split:arbitrageSplit,sharesOf:sharesOf,said:arbitrageWords},   /* CR-0076 */` + '\n' + R`    fmt:{pct2:pct2,cr2:cr2,ws:ws}` + '\n  };\n' },
];

/* ---- slides and workbook ---- */
const exporterEdits = [
  { label: 'slides: the market-cap mix of the insight',
    from: R`var mc=model.equityAnalytics.hasData?(" Market-cap mix: "+model.equityAnalytics.mcap.map(function(m){return m.k.replace(" Cap","")+" "+m.pct.toFixed(2)+"%";})`,
    to: R`var mc=ENGINE.arbitrage.sharesOf(model.equityAnalytics).hasData?(" Market-cap mix: "+model.equityAnalytics.mcap.map(function(m){return (m.beside?"Cash of arbitrage funds":m.k.replace(" Cap",""))+" "+m.pct.toFixed(2)+"%";})` },
  { label: 'slides: the insight on the largest sector and the ten stocks',
    from: R`      if(model.equityAnalytics.hasData){ var s0=model.equityAnalytics.sectors[0]; var top10=model.equityAnalytics.stocks.slice(0,10).reduce(function(t,x){return t+x.pct;},0); o.equity=(s0?s0.k+" is the largest sector at "+s0.pct.toFixed(2)+"% of equity; ":"")+"the top-10 stocks account for "+top10.toFixed(2)+"% of the equity sleeve."; }`,
    to: R`      var _eqS=ENGINE.arbitrage.sharesOf(model.equityAnalytics), _held=_eqS!==model.equityAnalytics;   /* CR-0076: on the shares held */
      if(_eqS.hasData){ var s0=_eqS.sectors[0]; var top10=_eqS.stocks.slice(0,10).reduce(function(t,x){return t+x.pct;},0); o.equity=(s0?s0.k+" is the largest sector at "+s0.pct.toFixed(2)+"% of "+(_held?"the shares held":"equity")+"; ":"")+"the top-10 stocks account for "+top10.toFixed(2)+"% of the "+(_held?"shares held":"equity sleeve")+"."; }` },
  { label: 'slides: the colour of the cash',
    from: R`    function analyticsEquitySlide(ea, title, note, insightTxt){` + '\n',
    to: R`    /* CR-0076: the cash of arbitrage funds is the last column and the last bar, in its own colour; the other lines keep theirs */
    function eqBars(list){ return list.some(function(x){ return x.beside; })?list.map(function(x){ return x.beside?"595959":C.gold; }):[C.gold]; }
    function analyticsEquitySlide(ea, title, note, insightTxt){
      var _cashIn=ea.mcap.some(function(x){ return x.beside; });
` },
  { label: 'slides: the title of the market caps', from: R`s.addText("Market-Cap Allocation (% of equity)",`, to: R`s.addText("Market-Cap Allocation"+(_cashIn?" and Cash":"")+" (% of equity)",` },
  { label: 'slides: the columns of the market caps', from: R`{x:0.2,y:2.07,w:6.3,h:2.00,barDir:"col",chartColors:[C.gold],`, to: R`{x:0.2,y:2.07,w:6.3,h:2.00,barDir:"col",chartColors:eqBars(ea.mcap),` },
  { label: 'slides: the title of the sectors', from: R`s.addText("Top Sectors (% of equity)",`, to: R`s.addText("Top Sectors"+(_cashIn?" and Cash":"")+" (% of equity)",` },
  { label: 'slides: the sectors and the cash', from: R`      var sec=ea.sectors.slice(0,10).slice().reverse();`, to: R`      var sec=ea.sectors.slice().reverse();   /* the ten largest (computeReview), then the cash of arbitrage funds */` },
  { label: 'slides: the bars of the sectors', from: R`{x:0.2,y:4.53,w:6.3,h:1.94,barDir:"bar",chartColors:[C.gold],`, to: R`{x:0.2,y:4.53,w:6.3,h:1.94,barDir:"bar",chartColors:eqBars(sec),` },
  { label: 'slides: the rule under the equity split',
    from: R`      if(insightTxt) insight(s, insightTxt, 0.2, 6.55, 12.95, 0.3);` + '\n' + R`      foot(s, note);`,
    to: R`      if(insightTxt) insight(s, insightTxt, 0.2, 6.55, 12.95, 0.3);` + '\n' + R`      var _arbW=ENGINE.arbitrage.said(ea); foot(s, (_arbW?_arbW+" ":"")+note, _arbW?7.5:8);` },
  { label: 'slides: the longer note under the equity split stays on two lines',
    from: R`    function foot(s, txt){` + '\n' + R`      s.addText(txt,{x:0.18,y:6.92,w:W-0.4,h:0.26,fontFace:F,fontSize:8,`,
    to: R`    function foot(s, txt, size){` + '\n' + R`      s.addText(txt,{x:0.18,y:6.92,w:W-0.4,h:0.26,fontFace:F,fontSize:size||8,` },
  { label: 'slides: the rule is said once in that note',
    from: R`Equity sleeve weighted by holding CMV; block sums to 100.00%. "+model.equityAnalytics.uniqueStockNote,`,
    to: R`Equity sleeve weighted by holding CMV; block sums to 100.00%. "+ENGINE.arbitrage.sharesOf(model.equityAnalytics).uniqueStockNote,` },
  { label: 'slides: the averages under the debt split', from: R`      foot(sd, note);` + '\n      return sd;', to: R`      foot(sd, note+(da.arbitrage?[da.arbitrage.slide,da.arbitrage.asHeld].filter(Boolean).map(function(t){ return " "+t; }).join(""):""));` + '\n      return sd;' },
  { label: 'slides: no equity slide without a share', from: R`    if (SHOW('analytics') && model.equityAnalytics.hasData){`, to: R`    if (SHOW('analytics') && ENGINE.arbitrage.sharesOf(model.equityAnalytics).hasData){   /* CR-0076: that cash alone is no equity to show */` },
  { label: 'slides: the overlap', from: R`      foot(so, (INS.overlap?INS.overlap+"  ":"")+"Overlap = `, to: R`      foot(so, (INS.overlap?INS.overlap+"  ":"")+(model.overlap.arbitrageNote?model.overlap.arbitrageNote+" ":"")+"Overlap = ` },
  { label: 'slides: the equity after the plan', from: R`      if(P.equity && P.equity.hasData){`, to: R`      if(P.equity && ENGINE.arbitrage.sharesOf(P.equity).hasData){` },
  { label: 'slides: the overlap after the plan', from: R`on the same basis as the pre-rebalancing matrix. Analytics as on '+model.meta.dataDates.analytics+'.',`, to: R`on the same basis as the pre-rebalancing matrix. '+(_pov.arbitrageNote?_pov.arbitrageNote+' ':'')+'Analytics as on '+model.meta.dataDates.analytics+'.',` },
  { label: 'slides: the cash closes the table of the impact',
    from: R`        rows.slice(0,14).forEach(function(o,i){`,
    to: R`        var _cashL=rows.filter(function(o){ return o.beside; });   /* CR-0076: last, and never left out */` + '\n' + R`        rows.filter(function(o){ return !o.beside; }).slice(0,14-_cashL.length).concat(_cashL).forEach(function(o,i){` },
  { label: 'slides: whose cash it is',
    from: R`        cmp(s1,'Top Underlying Holdings',P.eqStocks,8.92,1.02,4.22);` + '\n' + R`        foot(s1,'Current portfolio vs the portfolio after the rebalancing plan. Each column normalises to 100.00% on its own basis, so a change reflects a shift in mix, not in value.'+`,
    to: R`        cmp(s1,'Top Underlying Holdings',P.eqStocks,8.92,1.02,4.22);` + '\n' + R`        foot(s1,(P.cashNote?P.cashNote+' ':'')+'Current portfolio vs the portfolio after the rebalancing plan. Each column normalises to 100.00% on its own basis, so a change reflects a shift in mix, not in value.'+` },
  { label: 'slides: the IPS table says what its rows are measured on',
    from: R`        if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote||D.arbitrageNote)) foot(s,[D.unsplitNote,D.unclassedNote,D.arbitrageNote].filter(Boolean).join(' '));`,
    to: R`        if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote||D.arbitrageNote||D.arbitragePartsNote)) foot(s,[D.unsplitNote,D.unclassedNote,D.arbitrageNote,D.arbitragePartsNote].filter(Boolean).join(' '));` },
  { label: 'slides: Current vs Sample',
    from: R`align:'left',valign:'top'});` + '\n' + R`      s.addText('Illustrative projections based on assumed returns.`,
    to: R`align:'left',valign:'top'});` + '\n' + R`      if(_snap&&_snap.arbitrageNote) s.addText(String(_snap.arbitrageNote),{x:9.3,y:(_un&&_un.note)?4.1:1.22,w:3.85,h:0.5,fontFace:F,fontSize:8,italic:true,color:'6B6B6B',align:'left',valign:'top'});   /* CR-0076 */` + '\n' + R`      s.addText('Illustrative projections based on assumed returns.` },
  { label: 'workbook: the rule under the sectors',
    from: R`      ea.sectors.forEach(function(s){ e.push([s.k,s.pct]); });` + '\n',
    to: R`      ea.sectors.forEach(function(s){ e.push([s.k,s.pct]); });` + '\n' + R`      if(ENGINE.arbitrage.said(ea)) e.push([],[ENGINE.arbitrage.said(ea)]);   /* CR-0076 */` + '\n' },
  { label: 'workbook: the averages of the debt',
    from: R`      d.push([],["Credit Rating","%"]);` + '\n',
    to: R`      if(da.arbitrage) [da.arbitrage.average,da.arbitrage.asHeld].filter(Boolean).forEach(function(t){ d.push([t]); });   /* CR-0076 */` + '\n' + R`      d.push([],["Credit Rating","%"]);` + '\n' },
  { label: 'workbook: the overlap',
    from: R`      aoa("Overlap Matrix",ov,`, to: R`      if(model.overlap.arbitrageNote) ov.push([model.overlap.arbitrageNote]);   /* CR-0076 */` + '\n' + R`      aoa("Overlap Matrix",ov,` },
  { label: 'workbook: a signal left out by rule', from: R`row.push(g?(g.verdict==="na"?"no data":g.verdict):"");`, to: R`row.push(g?(g.verdict==="na"?(g.evidence&&g.evidence.leftOut?"left out":"no data"):g.verdict):"");` },
];

/* ---- screens ---- */
const uiEdits = [
  { label: 'screen: a deck without a share has no equity slide', from: R`return !!(mdl.equityAnalytics && (mdl.equityAnalytics.hasData||mdl.debtAnalytics.hasData));`, to: R`return !!(mdl.equityAnalytics && (E.arbitrage.sharesOf(mdl.equityAnalytics).hasData||mdl.debtAnalytics.hasData));` },
  { label: 'screen: the rule under the equity split',
    from: R`        fundBox(ea.funds,ea.excluded,'Equity',AM.unit&&AM.unit.cap)+`, to: R`        arbNoteHTML(E.arbitrage.said(ea))+` + '\n' + R`        fundBox(ea.funds,ea.excluded,'Equity',AM.unit&&AM.unit.cap)+` },
  { label: 'screen: the averages of the debt',
    from: R`        fundBox(da.funds,da.excluded,'Debt',AM.unit&&AM.unit.cap)+`, to: R`        arbNoteHTML(da.arbitrage&&[da.arbitrage.average,da.arbitrage.asHeld].filter(Boolean).join(' '))+` + '\n' + R`        fundBox(da.funds,da.excluded,'Debt',AM.unit&&AM.unit.cap)+` },
  { label: 'screen: the sentence and the colour of the cash',
    from: R`  function barOpts(horiz){`, to: R`  /* CR-0076: one sentence on arbitrage funds; their cash is the last column and the last bar, in its own colour */
  function arbNoteHTML(t){ return t?'<div class="sub arb-note">'+fbxEsc(t)+'</div>':''; }
  function eqBarFill(list){ return list.some(function(x){ return x.beside; })?list.map(function(x){ return x.beside?'#595959':'#BD9568'; }):'#BD9568'; }
  function barOpts(horiz){` },
  { label: 'screen: the columns of the market caps',
    from: R`anCharts.push(new Chart(document.getElementById('eqMcap'),{type:'bar',data:{labels:ea.mcap.map(function(x){return x.k;}),datasets:[{data:ea.mcap.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:'#BD9568'}]}`,
    to: R`anCharts.push(new Chart(document.getElementById('eqMcap'),{type:'bar',data:{labels:ea.mcap.map(function(x){return x.k;}),datasets:[{data:ea.mcap.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:eqBarFill(ea.mcap)}]}` },
  { label: 'screen: the bars of the sectors',
    from: R`      var sec=ea.sectors.slice(0,10);` + '\n' + R`      anCharts.push(new Chart(document.getElementById('eqSec'),{type:'bar',data:{labels:sec.map(function(x){return x.k;}),datasets:[{data:sec.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:'#BD9568'}]}`,
    to: R`      var sec=ea.sectors;   /* the ten largest (computeReview), then the cash of arbitrage funds */` + '\n' + R`      anCharts.push(new Chart(document.getElementById('eqSec'),{type:'bar',data:{labels:sec.map(function(x){return x.k;}),datasets:[{data:sec.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:eqBarFill(sec)}]}` },
  { label: 'screen: why there is no overlap',
    from: R`<div class="empty">Overlap matrix needs at least 2 funds with stock-level reference data.</div>`,
    to: R`<div class="empty">'+(ov&&ov.why?'No overlap matrix: '+ov.why+'.':'Overlap matrix needs at least 2 funds with stock-level reference data.'+(ov&&ov.arbitrageNote?' '+ov.arbitrageNote:''))+'</div>` },
  { label: 'screen: the overlap leaves arbitrage funds out', from: R`Analytics as on '+model.meta.dataDates.analytics+'.'+(subNote||'')+' Filtering by Client`, to: R`Analytics as on '+model.meta.dataDates.analytics+'.'+(subNote||'')+(ov.arbitrageNote?' '+ov.arbitrageNote:'')+' Filtering by Client` },
  /* the plan */
  { label: 'screen: the rule under the equity after the plan',
    from: R`Equity sleeve weighted by rebalanced CMV; block sums to 100.00%.</div>'+` + '\n', to: R`Equity sleeve weighted by rebalanced CMV; block sums to 100.00%.</div>'+arbNoteHTML(E.arbitrage.said(ea))+` + '\n' },
  { label: 'screen: the averages after the plan',
    from: R`block sums to 100.00%. '+rbEsc2(da.basis)+'</div>'+` + '\n', to: R`block sums to 100.00%. '+rbEsc2(da.basis)+'</div>'+arbNoteHTML(da.arbitrage&&[da.arbitrage.average,da.arbitrage.asHeld].filter(Boolean).join(' '))+` + '\n' },
  { label: 'screen: the columns after the plan',
    from: R`rbCharts.push(new Chart(document.getElementById('rbEqMcap'),{type:'bar',data:{labels:ea.mcap.map(function(x){return x.k;}),datasets:[{data:ea.mcap.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:'#BD9568'}]}`,
    to: R`rbCharts.push(new Chart(document.getElementById('rbEqMcap'),{type:'bar',data:{labels:ea.mcap.map(function(x){return x.k;}),datasets:[{data:ea.mcap.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:eqBarFill(ea.mcap)}]}` },
  { label: 'screen: the bars after the plan',
    from: R`        var sec=ea.sectors.slice(0,10);` + '\n' + R`        rbCharts.push(new Chart(document.getElementById('rbEqSec'),{type:'bar',data:{labels:sec.map(function(x){return x.k;}),datasets:[{data:sec.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:'#BD9568'}]}`,
    to: R`        var sec=ea.sectors;` + '\n' + R`        rbCharts.push(new Chart(document.getElementById('rbEqSec'),{type:'bar',data:{labels:sec.map(function(x){return x.k;}),datasets:[{data:sec.map(function(x){return +x.pct.toFixed(2);}),backgroundColor:eqBarFill(sec)}]}` },
  { label: 'screen: the cash closes the tables of the impact',
    from: R`    ord.sort(function(x,y){ return Math.max(m[y].a,m[y].b)-Math.max(m[x].a,m[x].b); });`,
    to: R`    /* CR-0076: the cash of arbitrage funds is no size and no sector: it stands last */` + '\n' + R`    var last={}; [cur,post].forEach(function(l){ (l||[]).forEach(function(o){ if(o.beside) last[o[labKey]]=1; }); });` + '\n' +
      R`    ord.sort(function(x,y){ return (last[x]||0)-(last[y]||0)||Math.max(m[y].a,m[y].b)-Math.max(m[x].a,m[x].b); });` },
  { label: 'screen: the impact on equity needs a share on one side',
    from: R`    if(ce&&ce.hasData&&pe2&&pe2.hasData){`, to: R`    if(rbEquityPair(ce,pe2)){` },
  { label: 'screen: whose cash it is',
    from: R`<h3 style="margin:0;">Rebalancing Impact — Equity</h3><button type="button" class="rbdl" data-k="rbimpact" style="font-family:Cambria;font-size:12px;padding:5px 12px;border:1px solid #BD9568;border-radius:4px;cursor:pointer;background:#fff;color:#5C3E17;">&#8681; Download slide (PPTX)</button></div>'` + '\n' + R`        + '<div class="sub">Current portfolio vs the portfolio after the rebalancing plan. Each column normalises to 100.00% on its own basis.'+note+'</div>'`,
    to: R`<h3 style="margin:0;">Rebalancing Impact — Equity</h3><button type="button" class="rbdl" data-k="rbimpact" style="font-family:Cambria;font-size:12px;padding:5px 12px;border:1px solid #BD9568;border-radius:4px;cursor:pointer;background:#fff;color:#5C3E17;">&#8681; Download slide (PPTX)</button></div>'` + '\n' + R`        + '<div class="sub">Current portfolio vs the portfolio after the rebalancing plan. Each column normalises to 100.00% on its own basis.'+note+'</div>'+arbNoteHTML(rbCashNote(ce,pe2))` },
  { label: 'screen: the two questions of the impact',
    from: R`  function rbPostAnalyticsHTML(){` + '\n',
    to: R`  /* CR-0076: with no shares but those of arbitrage funds before and after the plan there is no equity to compare */
  function rbEquityPair(a,b){ return !!(a&&a.hasData&&b&&b.hasData&&(E.arbitrage.sharesOf(a).hasData||E.arbitrage.sharesOf(b).hasData)); }
  function rbCashNote(a,b){ return [a,b].some(function(x){ return !!(x&&x.shares); })?E.arbitrage.words.impact:''; }
  function rbPostAnalyticsHTML(){
` },
  { label: 'deck data: the cash closes the tables of the impact',
    from: R`            o.sort(function(p,q){ return Math.max(q.a,q.b)-Math.max(p.a,p.b); }); return o; };`,
    to: R`            (a||[]).concat(b||[]).forEach(function(x){ if(x.beside) m[x.k].beside=true; });   /* CR-0076 */` + '\n' + R`            o.sort(function(p,q){ return (p.beside?1:0)-(q.beside?1:0)||Math.max(q.a,q.b)-Math.max(p.a,p.b); }); return o; };` },
  { label: 'deck data: the impact on equity', from: R`            equity:(ce&&ce.hasData&&pe&&pe.hasData)?[1]:[],`, to: R`            equity:rbEquityPair(ce,pe)?[1]:[], cashNote:rbCashNote(ce,pe),` },
  /* the AI Analyst */
  { label: 'screen: the chip of a signal left out by rule', from: R`(g.verdict === 'na' ? ' — no data' : '') + '</span>';`, to: R`(g.verdict === 'na' ? (g.evidence && g.evidence.leftOut ? ' — left out' : ' — no data') : '') + '</span>';` },
  { label: 'screen: the verdict of a signal left out by rule', from: R`(g.verdict === 'na' ? 'no data' : g.verdict) + '</td>'`, to: R`(g.verdict === 'na' ? (g.evidence && g.evidence.leftOut ? 'left out' : 'no data') : g.verdict) + '</td>'` },
  /* IPS */
  { label: 'IPS: sizes, sectors and stocks on the shares held',
    from: R`    var lgCap=null, mdCap=null, smCap=null;` + '\n' + R`    (model.equityAnalytics&&model.equityAnalytics.mcap||[]).forEach(function(m){`,
    to: R`    /* CR-0076: the rows on a size, a sector or a stock are measured on the shares held, without the cash of arbitrage funds */` + '\n' + R`    var _shares=E.arbitrage.sharesOf(model.equityAnalytics)||null, _cashIn=!!(model.equityAnalytics&&model.equityAnalytics.shares);` + '\n' +
      R`    var lgCap=null, mdCap=null, smCap=null;` + '\n' + R`    (_shares&&_shares.mcap||[]).forEach(function(m){` },
  { label: 'IPS: the cash row on the funds as held',
    from: R`    (model.equityAnalytics&&model.equityAnalytics.mcap||[]).forEach(function(m){ if(/others?/i.test(m.k||'')) eqOthersPct=m.pct/100; });`,
    to: R`    ((_cashIn?model.equityAnalytics.asHeld:model.equityAnalytics||{}).mcap||[]).forEach(function(m){ if(/others?/i.test(m.k||'')) eqOthersPct=m.pct/100; });   /* CR-0076: on the funds as held */` },
  { label: 'IPS: the largest sector',
    from: R`    if(model.equityAnalytics&&model.equityAnalytics.sectors&&model.equityAnalytics.sectors.length)` + '\n' + R`      snSector=model.equityAnalytics.sectors[0].pct/100;`,
    to: R`    if(_shares&&_shares.sectors&&_shares.sectors.length)` + '\n' + R`      snSector=_shares.sectors[0].pct/100;` },
  { label: 'IPS: the largest stock',
    from: R`    if(model.equityAnalytics&&model.equityAnalytics.stocks&&model.equityAnalytics.stocks.length)` + '\n' + R`      snStock=model.equityAnalytics.stocks[0].pct/100;`,
    to: R`    if(_shares&&_shares.stocks&&_shares.stocks.length)` + '\n' + R`      snStock=_shares.stocks[0].pct/100;` },
  { label: 'IPS: the sentence on those rows',
    from: R`      arbitrage:{cr:arbDebt,share:totalCMV>0?arbDebt/totalCMV:0}, arbitrageNote:arbitrageNote,   /* CR-0027 round 4 */` + '\n',
    to: R`      arbitrage:{cr:arbDebt,share:totalCMV>0?arbDebt/totalCMV:0}, arbitrageNote:arbitrageNote,   /* CR-0027 round 4 */` + '\n' +
      R`      arbitragePartsNote:_cashIn?E.arbitrage.words.ips+(_shares.why?' '+_shares.why.charAt(0).toUpperCase()+_shares.why.slice(1)+'.':''):null,   /* CR-0076 */` + '\n' },
  { label: 'IPS: the sentence under the table',
    from: R`      (_IPS.arbitrageNote?'<p class="ips-note ips-arbitrage-note">'+_IPS.arbitrageNote+'</p>':'')+   /* CR-0027 round 4 */` + '\n',
    to: R`      (_IPS.arbitrageNote?'<p class="ips-note ips-arbitrage-note">'+_IPS.arbitrageNote+'</p>':'')+   /* CR-0027 round 4 */` + '\n' +
      R`      (_IPS.arbitragePartsNote?'<p class="ips-note ips-arbitrage-parts-note">'+_IPS.arbitragePartsNote+'</p>':'')+   /* CR-0076 */` + '\n' },
  /* Current vs Sample */
  { label: 'Current vs Sample: an arbitrage fund is debt',
    from: R`        var b=_cvsBucket(h);` + '\n',
    to: R`        var b=_cvsBucket(h);` + '\n' + R`        /* CR-0076: all of an arbitrage fund is in the Debt row of its product, whatever class the base file gives it, as on the IPS rows */` + '\n' +
      R`        if((!b||b[0]<2)&&window.ENGINE.arbitrage.isFund(h)){ arb=true; b=_cvsBucket(Object.assign({},h,{asset:'Debt'})); }` + '\n' },
  { label: 'Current vs Sample: whether a column has one', from: R`      var unCr=0, unNames=[], unFof=false;` + '\n', to: R`      var unCr=0, unNames=[], unFof=false, arb=false;` + '\n' },
  { label: 'Current vs Sample: the column says so', from: R`      return {pct:acc, total:tot, unPct:unPct, unCr:unCr, unNames:unNames, unFof:unFof};`, to: R`      return {pct:acc, total:tot, unPct:unPct, unCr:unCr, unNames:unNames, unFof:unFof, arb:arb};` },
  { label: 'Current vs Sample: the sentence',
    from: R`    var _cvsUn={ca:_cvsCur.unPct||0,`, to: R`    var _cvsArb=(_cvsCur.arb||(_cvsProp&&_cvsProp.total>0&&_cvsProp.arb))?window.ENGINE.arbitrage.words.cvs:'';   /* CR-0076 */` + '\n' + R`    var _cvsUn={ca:_cvsCur.unPct||0,` },
  { label: 'Current vs Sample: the sentence on the screen',
    from: R`margin:8px 0 0;">'+rbEsc(_cvsUnNote(cvsUnRet))+'</p>';` + '\n',
    to: R`margin:8px 0 0;">'+rbEsc(_cvsUnNote(cvsUnRet))+'</p>';` + '\n' + R`      if(_cvsArb) h+='<p class="cvs-arb" style="font-family:Cambria,serif;font-size:11px;color:#5C3E17;margin:8px 0 0;">'+rbEsc(_cvsArb)+'</p>';` + '\n' },
  { label: 'Current vs Sample: the sentence for the slide',
    from: R`      }),cmv:cmv,infl:infl,` + '\n', to: R`      }),cmv:cmv,infl:infl,arbitrageNote:_cvsArb||null,` + '\n' },
];

applyPatch('W-325 (CR-0076): arbitrage funds count as cash and debt on the current page', bundleEdits.concat(engineEdits, exporterEdits, uiEdits));
