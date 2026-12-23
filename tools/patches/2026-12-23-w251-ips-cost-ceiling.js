/* ============================================================================
   2026-12-23 — W-251 (KI-546, the owner's ruling of 23 Dec 2026): the IPS
   Portfolio Cost row against its ceiling, one rule on both dashboards.

   The ruling: "Above 75 is a breach". The cost row is judged on the figure as
   computed (the IPS tab's getDeviation already does: 75.2 basis points
   against Max 75 bps is above the ceiling, exactly 75 is inside); the new
   dashboard now judges it the same way (app/src/engine/ips.ts ipsDeviation).

   This script, on the current page:
   1. UI script, window.getIPSData: the cost row's Portfolio Actual prints on
      the side its verdict takes (KI-539's rule, as app/src/views/ips-vm.ts):
      whole basis points, or, when the whole figure would sit on the ceiling
      while the cost is above it, the first of one to four decimals that
      prints it above ("75.2 bps", never "75 bps" beside "+0.20 bps"). A
      distance beyond the band never prints as nil: two decimals, or the
      first of three or four that is not nil ("+0.0001 bps", never
      "+0.00 bps"). The verdict itself is unchanged. fmtActual takes the
      row's band as a third argument; without it, whole basis points as
      before. Every other row prints as before.
   2. UI script renderIPS and the exporters' "ips" slide: hand fmtActual the
      row's band.
   3. Engine block: the shared insight engine's bundle swapped for the one
      built from app/src with the new rule (scripts/build-insights-legacy.mjs;
      the file name and SHA-256 in tools/patches/assets/insights.json). On
      this page the bundle's ipsDeviation reads only the four allocation
      rows (percent), whose rule is unchanged: no CIO text moves here.

   Anchored, each exactly once; a second run writes nothing. The bundle
   swap needs the page to carry the bundle this script replaces
   (insights-5b7d0cc8.js, checked by its SHA-256) or the new one.

     node tools/patches/2026-12-23-w251-ips-cost-ceiling.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/* ---- 1 and 2: the IPS tab and slide ---- */
const FMT_OLD = [
  '    function fmtActual(val, unit){',
  "      if(val==null||val===undefined) return '--';",
  "      if(unit==='yrs') return val.toFixed(2)+' yrs';",
  "      if(unit==='bps') return (val*10000).toFixed(0)+' bps';",
  "      return (val*100).toFixed(2)+'%';",
  '    }',
].join('\n');
const FMT_NEW = [
  '    /* W-251 (KI-546, KI-539\'s rule): the cost row beside its band prints on the side its verdict takes (getDeviation, on the',
  '       value as computed): whole basis points, or, when the whole figure would sit on the ceiling while the cost is above it,',
  '       the first of one to four decimals that prints it above (75.2 against Max 75 bps: "75.2 bps"); a distance beyond the band',
  '       never prints as nil. The rounding of app/src/insights/language/format.ts roundTo, as the new dashboard\'s ips-vm.ts. */',
  '    function ipsRoundTo(x, dp){ var f=Math.pow(10,dp), y=Math.abs(x)*f; return ((x>0?1:x<0?-1:0)*Math.round(y+1e-7*Math.max(1,y)))/f; }',
  '    function fmtActual(val, unit, rangeStr){',
  "      if(val==null||val===undefined) return '--';",
  "      if(unit==='yrs') return val.toFixed(2)+' yrs';",
  "      if(unit==='bps'){",
  '        var x=val*10000, whole=x.toFixed(0), rng=rangeStr===undefined?null:parseIpsRangeNew(rangeStr);',
  "        if(!rng||!(x>rng.max)||+whole>rng.max) return whole+' bps';",
  "        for(var dp=1;dp<=4;dp++) if(ipsRoundTo(x,dp)>rng.max) return ipsRoundTo(x,dp).toFixed(dp)+' bps';",
  "        return ipsRoundTo(x,4).toFixed(4)+' bps';",
  '      }',
  "      return (val*100).toFixed(2)+'%';",
  '    }',
].join('\n');
const DEV_OLD = "      return (dev>=0?'+':'')+dev.toFixed(2)+sfx;";
const DEV_NEW = [
  '      var dtx=dev.toFixed(2);   /* W-251: a distance in basis points never prints as nil (two decimals, else the first of three or four) */',
  "      if(unit==='bps'&&+dtx===0) dtx=ipsRoundTo(dev,3)!==0?ipsRoundTo(dev,3).toFixed(3):ipsRoundTo(dev,4).toFixed(4);",
  "      return (dev>=0?'+':'')+dtx+sfx;",
].join('\n');
const TAB_OLD = '        var actualStr=fmtActual(actual,unit);';
const TAB_NEW = '        var actualStr=fmtActual(actual,unit,rangeStr);   /* W-251: beside its band */';
const SLIDE_OLD = '        var actualStr=D.fmtActual(actual,unit);';
const SLIDE_NEW = '        var actualStr=D.fmtActual(actual,unit,rng);   /* W-251: beside its band */';

/* ---- 3: the insights bundle ---- */
const OLD = { file: 'insights-5b7d0cc8.js', sha256: '5b7d0cc8c2397f50fc8fd890e00bd6a07cdef6ca9be477fabefcfa680180b04b' };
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
  if (shaIn === M.sha256) return [   /* already swapped: both edits report as applied */
    { label: 'engine block: the insights bundle ' + M.file, from: inPage, to: inPage },
    { label: 'engine block: the bundle\'s name and SHA-256 in its comment', from: HEAD(OLD), to: HEAD(M) },
  ];
  if (shaIn !== OLD.sha256) throw new Error('index.html carries an insights bundle (SHA-256 ' + shaIn + ') that is neither ' + OLD.file + ' nor ' + M.file + '; rebuild the page from the base page with the patch scripts');
  return [
    { label: 'engine block: the insights bundle ' + OLD.file + ' -> ' + M.file, from: inPage, to: ASSET.replace(/\n$/, '') },
    { label: 'engine block: the bundle\'s name and SHA-256 in its comment', from: HEAD(OLD), to: HEAD(M) },
  ];
})();

applyPatch('W-251 (KI-546): the IPS cost row against its ceiling, one rule on both dashboards', [
  { label: 'getIPSData fmtActual: the cost row beside its band', from: FMT_OLD, to: FMT_NEW },
  { label: 'getIPSData getDeviation: a distance in basis points never nil', from: DEV_OLD, to: DEV_NEW },
  { label: 'renderIPS: the band handed to fmtActual', from: TAB_OLD, to: TAB_NEW },
  { label: 'exporters "ips" slide: the band handed to fmtActual', from: SLIDE_OLD, to: SLIDE_NEW },
].concat(bundleEdits));
