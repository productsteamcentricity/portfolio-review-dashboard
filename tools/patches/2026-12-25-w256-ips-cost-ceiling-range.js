/* ============================================================================
   2026-12-25 — W-256 (KI-555, a follow-up of CR-0029): the shared insight
   engine's bundle, rebuilt from app/src.

   The rule of the IPS Portfolio Cost row is unchanged: the cost at four
   decimals of a basis point against the ceiling, above it a breach, on it
   inside. In app/src/engine/ips.ts, roundBp4's allowance is held at a fifth
   of the last decimal, so the rule holds at every ceiling from 1 to 1000
   bps, the range the new dashboard accepts for an analyst's own ceiling. Up
   to 200 bps every figure rounds as before; this page's ceilings are 50, 60,
   75, 90 and 110 bps, so no figure and no verdict of this page changes. The
   bundle holds that function, and the page carries a fresh build of app/src.

   This script swaps the bundle in the engine block (scripts/
   build-insights-legacy.mjs; file name and SHA-256 in
   tools/patches/assets/insights.json) and its name in the comment above it.
   Nothing else on the page changes. A second run writes nothing. The page
   must carry the bundle this script replaces (insights-e486d489.js, checked
   by its SHA-256) or the new one.

     node tools/patches/2026-12-25-w256-ips-cost-ceiling-range.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

const OLD = { file: 'insights-e486d489.js', sha256: 'e486d489e006ae1fa9f9ef094887a022fc36aa60255edc09590bdcb8cce66c95' };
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

applyPatch('W-256 (KI-555): the insights bundle rebuilt, the cost rounding\'s allowance capped', bundleEdits);
