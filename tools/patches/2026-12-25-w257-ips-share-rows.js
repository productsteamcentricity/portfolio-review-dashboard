/* ============================================================================
   2026-12-25 — W-257 (KI-550, CR-0033): the IPS share rows against their
   bands, one rule on both dashboards.

   The rule (the owner's ruling "Only above is a breach"; the Moderator's
   D274 and D280): a share beyond either edge of its band is outside the
   band, a share exactly on an edge is inside. The share is judged at four
   decimals of a percentage point, half away from zero, steady against
   binary noise (a sum of weights on the edge is on it): against 40-60%,
   60 and 60.00004 are inside, 60.0001 and 39.9999 outside. The row's
   Portfolio Actual and its distance print at two decimals; for a share
   outside its band whose distance would then print as nil, or whose figure
   would not print beyond the edge, both print at four ("60.0040%",
   "+0.0040%"). The new dashboard applies the same rule
   (app/src/engine/ips.ts ipsDeviation and roundShare4,
   app/src/views/ips-vm.ts shareTexts).

   This script, on the current page:
   1. UI script, window.getIPSData: ipsShareTexts added; fmtActual prints a
      share row beside its band and getDeviation judges it by that rule. The
      IPS tab and the IPS slide read both. The years row and the cost row
      keep their rules and prints, and a share printed without a band keeps
      two decimals.
   2. Engine block: the shared insight engine's bundle swapped for the one
      built from app/src with the same rule (scripts/build-insights-legacy.mjs;
      the file name and SHA-256 in tools/patches/assets/insights.json): the
      CIO pages read the share rows, and the five limits they judge, as the
      IPS tab does.

   Anchored, each exactly once; a second run writes nothing. The bundle
   swap needs the page to carry the bundle this script replaces
   (insights-0faf2632.js, checked by its SHA-256) or the new one.

     node tools/patches/2026-12-25-w257-ips-share-rows.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/* ---- 1: the IPS tab and slide ---- */
const HELP_OLD = '    function fmtActual(val, unit, rangeStr){';
const HELP_NEW = [
  '    /* W-257 (KI-550, D274, D280): a share row in percent against its band: the share at four decimals beyond an edge is outside,',
  '       on it inside. Its figure and its distance print at two decimals; outside the band, when the distance would then print as',
  '       nil or the figure not beyond the edge, both at four. The same as the new dashboard\'s ips-vm.ts shareTexts. */',
  '    function ipsShareTexts(x, rng){',
  '      var at=ipsRoundTo(x,4), side=at>rng.max?1:at<rng.min?-1:0, edge=side<0?rng.min:rng.max;',
  '      var actual=x.toFixed(2), distance=(x-edge).toFixed(2);',
  '      if(side===0||(+distance!==0&&(+actual-edge)*side>0)) return {side:side,actual:actual,distance:distance};',
  '      return {side:side,actual:at.toFixed(4),distance:ipsRoundTo(at-edge,4).toFixed(4)};',
  '    }',
  HELP_OLD,
].join('\n');
const FMT_OLD = [
  "        return ipsRoundTo(x,4).toFixed(4)+' bps';",
  '      }',
  "      return (val*100).toFixed(2)+'%';",
].join('\n');
const FMT_NEW = [
  "        return ipsRoundTo(x,4).toFixed(4)+' bps';",
  '      }',
  '      var srng=rangeStr===undefined?null:parseIpsRangeNew(rangeStr);   /* W-257: a share beside its band */',
  "      return (srng?ipsShareTexts(val*100,srng).actual:(val*100).toFixed(2))+'%';",
].join('\n');
const DEV_OLD = '      else v=val*100;\n';
const DEV_NEW = [
  '      else {   /* W-257: a share row, judged at four decimals */',
  '        v=val*100;',
  '        var st=ipsShareTexts(v,rng);',
  "        return st.side===0&&v===v?'Nil':(st.side>0?'+':'')+st.distance+'%';",
  '      }',
  '',
].join('\n');

/* ---- 2: the insights bundle ---- */
const OLD = { file: 'insights-0faf2632.js', sha256: '0faf26324ca25101cf84e6dbcea77096ba46e418b95b081d98a61bafd14bf33a' };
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
    { label: 'engine block: the insights bundle ' + OLD.file + ' -> ' + M.file, from: inPage, to: ASSET.replace(/\n$/, '') },
    { label: 'engine block: the bundle\'s name and SHA-256 in its comment', from: HEAD(OLD), to: HEAD(M) },
  ];
})();

applyPatch('W-257 (KI-550): the IPS share rows against their bands, one rule on both dashboards', [
  { label: 'getIPSData ipsShareTexts: a share row\'s verdict, figure and distance', from: HELP_OLD, to: HELP_NEW },
  { label: 'getIPSData fmtActual: a share beside its band', from: FMT_OLD, to: FMT_NEW },
  { label: 'getIPSData getDeviation: a share judged at four decimals', from: DEV_OLD, to: DEV_NEW },
].concat(bundleEdits));
