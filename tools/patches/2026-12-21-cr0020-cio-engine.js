/* ============================================================================
   2026-12-21 — W-206 (CR-0020 part B): the shared insight engine in the
   current dashboard's engine block, as ENGINE.insights.

   The two CIO pages ("Portfolio Observations" and "Mutual Funds: how many
   funds do the same job") are written by ONE engine for both dashboards
   (the owner's order of 18 Dec 2026: "Do not build two independent sets of
   observation logic"). scripts/build-insights-legacy.mjs bundles
   app/src/insights (its tests, selection, language), the legacy adapter
   (app/src/insights/legacy-adapter.ts: this page's model to the engine's
   facts) and the pages' view-models into one asset,
   tools/patches/assets/insights-<sha8>.js, named with its SHA-256 in
   tools/patches/assets/insights.json. This patch inserts that asset once,
   inside the engine block's closure just before the export line, so the glue
   below can hand the engine's own company key (normCo) to the adapter; no
   sixth script block. The UI (block 11) and the deck (block 08) reach it only
   as ENGINE.insights (tools/patches/2026-12-21-cr0020-cio-pages.js).

   ENGINE.insights:
     run({model, familyModel, scopeKey, asOf, ref, erTable, ips, cost})  the engine on one
         scope: {run, facts}, or {why} when the engine could not load or
         stopped (W-221: every call is wrapped; the rest of the page is untouched;
         W-235: familyModel, the family's model at a client scope, whose
         performance sheet the client's funds are read in, as on the new dashboard)
     page1(r, state) / page2(r) / deckPage1(vm) / deckPage2(vm2) / editOf(item,
         scope, text)  the CIO pages' view-models (the new dashboard's own) and
         the measured layout of the page-2 slides (W-221)
     pagesText(r), isoDate(text), lintEvidence(text), sheets(r, state, scope),
     words, version, loadWhy

   tools/check-invariants.js pins the name and checks that the block carries
   the committed asset byte for byte; CI checks the asset equals a fresh build.

     node tools/patches/2026-12-21-cr0020-cio-engine.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const DIR = path.join(__dirname, 'assets');
const M = JSON.parse(fs.readFileSync(path.join(DIR, 'insights.json'), 'utf8'));
const ASSET = fs.readFileSync(path.join(DIR, M.file), 'utf8');
const sha = crypto.createHash('sha256').update(ASSET, 'utf8').digest('hex');
if (sha !== M.sha256 || M.file !== 'insights-' + sha.slice(0, 8) + '.js') throw new Error('insights asset ' + M.file + ' does not match its SHA-256 in insights.json');
if (ASSET.indexOf('</script') >= 0 || ASSET.indexOf('\u0000') >= 0 || ASSET.indexOf('\r') >= 0) throw new Error('insights asset is not fit for the engine block');

const ANCHOR = '  if (typeof module!=="undefined" && module.exports){ module.exports = API; global.ENGINE = API; }';
const GLUE = [
  '  /* CR-0020 (W-206): the shared insight engine (' + M.file + ', SHA-256 ' + M.sha256 + '), built by',
  '     scripts/build-insights-legacy.mjs from app/src/insights; never edit it here. The glue hands the adapter this',
  '     engine\'s company key (normCo) and builds the stock index once per STOCK_RET.',
  '     W-221: the asset is ES2015 syntax (the oldest the build can write); it is evaluated inside try, and every call into it',
  '     is wrapped, so a browser without a built-in it uses gets the CIO pages as a named gap and every other tab as before. */',
  '  var _cioLoadWhy=null;',
  '  try{',
  ASSET.replace(/\n$/, ''),
  '  }catch(e){ ' + M.global + '=null; _cioLoadWhy=String(e&&e.message||e); }',
  '  var _cioSt=null, _cioStOf=null;',
  '  var _cioWhy=function(e){ return {why:_cioLoadWhy!==null?"The CIO pages could not be loaded: the insight engine could not load in this browser ("+_cioLoadWhy+").":"The CIO pages are not drawn: the insight engine stopped ("+String(e&&e.message||e)+")."}; };',
  '  var _cioSafe=function(f,dflt){ return function(){ if(!' + M.global + ') return typeof dflt==="function"?dflt.apply(null,arguments):dflt;',
  '    try{ return f.apply(null,arguments); }catch(e){ try{ console.error("[Centricity] insights:",e); }catch(x){} return typeof dflt==="function"?dflt.apply(null,[e]):dflt; } }; };',
  '  API.insights={ version:' + M.global + '?' + M.global + '.version:"unavailable", loadWhy:_cioLoadWhy,',
  '    run:_cioSafe(function(o){ var ref=o.ref||{}; if(_cioStOf!==ref.STOCK_RET||!_cioSt){ _cioStOf=ref.STOCK_RET; _cioSt=' + M.global + '.stockIndex(ref.STOCK_RET||{}); }',
  '      return ' + M.global + '.run({model:o.model, familyModel:o.familyModel||null, scopeKey:o.scopeKey||"family", asOf:o.asOf, ref:ref, stocks:_cioSt, normCo:normCo,',
  '        erTable:o.erTable||null, ips:o.ips||null, cost:o.cost||null}); }, function(e){ return _cioWhy(e); }),',
  '    page1:_cioSafe(function(r,s){ return ' + M.global + '.page1(r,s); },null), page2:_cioSafe(function(r){ return ' + M.global + '.page2(r); },null),',
  '    deckPage1:_cioSafe(function(v){ return ' + M.global + '.deckPage1(v); },null), deckPage2:_cioSafe(function(v){ return ' + M.global + '.deckPage2(v); },null),',
  '    editOf:_cioSafe(function(i,k,t){ return ' + M.global + '.editOf(i,k,t); },null), pagesText:_cioSafe(function(r){ return ' + M.global + '.pagesText(r); },""),',
  '    isoDate:_cioSafe(function(x){ return ' + M.global + '.isoDate(x); },null), lintEvidence:_cioSafe(function(t){ return ' + M.global + '.lintEvidence(t); },null),',
  '    sheets:_cioSafe(function(r,s,l){ return ' + M.global + '.sheets(r,s,l); },function(){ return []; }),',
  '    words:' + M.global + '?' + M.global + '.words:{page1Title:"Portfolio Observations",page2Title:"Mutual Funds: how many funds do the same job",stale:"",noEquityFund:"",deckDefault:{}} };',
  ''
].join('\n');

/* a page that carries another build of the asset is refused: the anchor would still match and a second copy would go in.
   Rebuild such a page from the base page with the scripts instead. */
{
  const page = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const marker = '  /* CR-0020 (W-206): the shared insight engine (';
  if (page.indexOf(marker) >= 0 && page.indexOf(GLUE) < 0)
    throw new Error('index.html carries another build of the insights asset: rebuild the page from the base page with the patch scripts');
}

applyPatch('2026-12-21 CR-0020 shared insight engine (ENGINE.insights)', [
  { label: 'the insights asset and ENGINE.insights, before the export line of the engine block', from: ANCHOR, to: GLUE + ANCHOR },
]);
