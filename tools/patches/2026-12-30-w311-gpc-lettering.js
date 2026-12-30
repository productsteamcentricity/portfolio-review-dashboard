/* ============================================================================
   2026-12-30 - W-311 (CR-0081): the lettering of the "Centricity Global Private Client" logo.
     - Its picture, in the light and in the dark form, is the one of buildtools/logos/logos.json, made from the company's own
       slides (buildtools/logos/make-logos.mjs): the mark, the word "Centricity" and the tagline in its script, each in its
       own place. Colours as before: white or black, the tagline gold. The other two logos stay byte for byte.
     - In a deck it is 2.6 in wide on a dark band, the band's limit as before, and as large on a divider's white corner,
       whose limit for it was 2.4 in.

   Anchored, each exactly once; a second run writes nothing. The pictures this script replaces are known by their SHA-256. A
   page rebuilt from its base holds the new ones already (2026-12-18-logos-masters.js reads the same logos.json): there only
   the exporter's two places are written.

     node tools/patches/2026-12-30-w311-gpc-lettering.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

const ROOT = path.join(__dirname, '..', '..');
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const GPC = JSON.parse(fs.readFileSync(path.join(ROOT, 'buildtools', 'logos', 'logos.json'), 'utf8')).logos.find((l) => l.id === 'gpc');

/* ---- the two pictures ---- */
const OLD = {
  gpc: 'ab7a914470143d0c9ab1db1786e9cb492be191ba4e8fb6d9e88781588b5936a5',
  gpcDark: '179acde9654cb49a35aab9aee8e391df9ab19c8d7732e4a870c45f722068bc15',
};
const LOGOS = (() => {
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), open = 'var BRAND_LOGOS={', at = page.indexOf(open);
  if (at < 0 || page.indexOf(open, at + 1) >= 0) throw new Error('index.html must hold BRAND_LOGOS exactly once');
  return page.slice(at, page.indexOf('};', at));
})();
const picture = (key, now, what) => {
  const m = new RegExp('[{,]' + key + ':"([^"]*)"').exec(LOGOS);
  if (!m) throw new Error('index.html holds no ' + key + ' in BRAND_LOGOS');
  if (m[1] === now) return [];
  if (sha256(m[1]) !== OLD[key]) throw new Error('the picture ' + key + ' in index.html is neither the one this script replaces nor the one of logos.json');
  return [{ label: 'data: ' + what, from: key + ':"' + m[1] + '"', to: key + ':"' + now + '"' }];
};

applyPatch('W-311 (CR-0081): the lettering of the Centricity Global Private Client logo', [
  ...picture('gpc', GPC.light, 'the third logo for a dark ground, from the company\'s own slides'),
  ...picture('gpcDark', GPC.dark, 'the third logo for a light ground, from the company\'s own slides'),
  {
    label: 'deck: how large the third logo stands (comment)',
    from: 'The Global Private Client logo, its tagline under its word, stands 0.62 in high on a dark band\n' +
      '       (the title\'s own margins, 0.14 in, above and below), the others 0.54 in; on the dividers\' white corner it stands\n' +
      '       as large (0.62 in, top 0.16 in, right edge 12.15 in), the others 0.42 in. An uploaded picture has one form only, so\n',
    to: 'The Global Private Client logo, whose tagline runs past its word, is 2.6 in wide on a dark band\n' +
      '       (0.60 in high; CR-0081), clear of the title\'s box, the others are 0.54 in high; on the dividers\' white corner it is\n' +
      '       as large (top 0.16 in, right edge 12.15 in), the others are 0.42 in high. An uploaded picture has one form only, so\n',
  },
  {
    label: 'deck: on a divider\'s white corner the third logo is as large as on the title band',
    from: '__BH>0.54?__logoAt(__LGD,__BH,2.4,12.15,0.16):',
    to: '__BH>0.54?__logoAt(__LGD,__BH,2.6,12.15,0.16):',
  },
]);
