/* ============================================================================
   2026-12-30 - W-310 (CR-0080): the shared insight engine of the current page, swapped for the one built from app/src with CR-0080
   (scripts/build-insights-legacy.mjs; the file name and SHA-256 in tools/patches/assets/insights.json). One difference: the CIO pages
   read a holding's XIRR and BMXIRR from its row (computeReview's figure, the one every table shows), no longer from the Fund IRR tree by
   client and fund name, whose figure covers every distributor of the fund. The two are the same for a fund of one distributor. No
   insight or rule changes. Run after 2026-12-30-w310-1-irr-join.js.

   Anchored, each exactly once; a second run writes nothing. The swap needs the page to carry the bundle this script replaces
   (insights-567d957d.js, checked by its SHA-256) or the new one.

     node tools/patches/2026-12-30-w310-2-insights-bundle.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/* ---- the insights bundle ---- */
const OLD = { file: 'insights-567d957d.js', sha256: '567d957d611f5de686e9384ce6fa037c6743aa27fb9ff67f6ada21e30869b29e' };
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

applyPatch('W-310 (CR-0080): the shared insight engine reads a holding\'s own XIRR', bundleEdits);
