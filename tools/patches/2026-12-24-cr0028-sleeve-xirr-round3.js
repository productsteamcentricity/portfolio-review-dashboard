/* ============================================================================
   2026-12-24 — CR-0028 round 3 (W-246; the owner's ruling of 23 Dec 2026,
   "Keep the Grand Total as it is today"; on 2026-12-22-cr0028-sleeve-xirr.js
   and 2026-12-23-cr0028-sleeve-xirr-round2.js). Dated the 24th so that it
   sorts after 2026-12-23-w251-ips-cost-ceiling.js in file-name order.

   A client sheet's Grand Total row takes the rule it had before CR-0028: with
   an IRR file, the client's XIRR and BMXIRR over all its transactions; for a
   client the file does not have, or with no file, the holdings' figures
   averaged by market value, with the dagger and its counted note where some
   holdings have none (KI-006). The asset and product rows keep the sleeve rule
   of CR-0028 (the pooled transactions of the schemes held today, at least 90%
   of the value). The new dashboard does the same
   (app/src/engine/aggregate/holdings-sheet.ts).

   The words follow: the client's notes say what the Grand Total is wherever it
   can differ from the rows above it (instruments no holding resolves to count
   in it and in no asset or product row); the captions of the holdings tab and
   slide speak of the asset and product rows. The insights bundle, which
   carries the new dashboard's holdings captions, is swapped for the rebuilt
   one as in 2026-12-23-w251-ips-cost-ceiling.js.

   Anchors are taken byte for byte from the page's blocks, each exactly once; a
   second run writes nothing. Pinned by tools/regression/CR-0028-sleeve-xirr.js.

     node tools/patches/2026-12-24-cr0028-sleeve-xirr-round3.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { applyPatch } = require('../patch-lib.js');

/* ---- the insights bundle: main's (OLD) for the one insights.json names ---- */
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const OLD = { file: 'insights-e5ee69b0.js', sha256: 'e5ee69b0f874c8fc22a301428aa55d82300c22d571dd8f8c846bcd7370816012' };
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
  const o = page.indexOf(OPEN, h);
  const c = o < 0 ? -1 : page.indexOf('\n  }catch(e){ ' + M.global + '=null; _cioLoadWhy=', o);
  if (o < 0 || c < 0) throw new Error('the insights bundle\'s glue was not found in index.html');
  const inPage = page.slice(o + OPEN.length, c);
  const shaIn = sha256(inPage + '\n');
  if (shaIn === M.sha256) return [];   /* the page already carries the new bundle (an earlier script or run put it there) */
  if (shaIn !== OLD.sha256) throw new Error('index.html carries an insights bundle (SHA-256 ' + shaIn + ') that is neither ' + OLD.file + ' nor ' + M.file + '; rebuild the page from the base page with the patch scripts');
  return [
    { label: 'engine block: the insights bundle ' + OLD.file + ' -> ' + M.file, from: inPage, to: ASSET.replace(/\n$/, '') },
    { label: 'engine block: the bundle\'s name and SHA-256 in its comment', from: HEAD(OLD), to: HEAD(M) },
  ];
})();

/* ---- the Grand Total row, its notes and the captions ---- */
const L = (a) => a.join('\n') + '\n';
const edits = [
  { label: 'engine: the rule\'s comment (asset and product rows)',
    from: "(a client sheet's asset, product and Grand Total rows, a SWOT sleeve)",
    to: "(a client sheet's asset and product rows, a SWOT sleeve; not its Grand Total: the owner's ruling of 23 Dec 2026)" },
  { label: 'engine: the Grand Total row',
    from: L([
      '      var _vg=sleeveXirr(C2.rows); _sNote("Grand Total",_vg);   /* CR-0028 */',
      '      outRows.push({level:"grand",label:"Grand Total",inv:C2.ni?C2.inv:null,cmv:ctot,gl:C2.ni?C2.gl:null,invMissing:C2.im,',
      '        alloc:100, xirr:_vg.f!=null?_vg.f*100:null, bmxirr:_vg.b!=null?_vg.b*100:null,',
      '        xcov:sleeveCov(_vg.cov,_vg.f), bcov:sleeveCov(_vg.bc,_vg.b), xwhy:_vg.why, bwhy:_vg.bwhy});',
    ]),
    to: L([
      '      /* CR-0028 round 3 (the owner\'s ruling of 23 Dec 2026, "Keep the Grand Total as it is today"): the client\'s figure over all',
      '         its transactions; with none, the holdings\' figures averaged by market value */',
      '      var _vg=irrCli(cn);',
      '      outRows.push({level:"grand",label:"Grand Total",inv:C2.ni?C2.inv:null,cmv:ctot,gl:C2.ni?C2.gl:null,invMissing:C2.im,',
      '        alloc:100, xirr:_vg?(_vg.f!=null?_vg.f*100:null):(gcx?gx/gcx*100:null), bmxirr:_vg?(_vg.b!=null?_vg.b*100:null):(gcb?gb/gcb*100:null),',
      '        xcov:_vg?null:(ctot?gcx/ctot*100:null), bcov:_vg?null:(ctot?gcb/ctot*100:null)});',
      '      if(_vg&&(_vg.f==null||_vg.b==null)) irrGBlank=true;',
    ]) },
  { label: 'engine: the client note on the Grand Total',
    from: L(['      if(_cn.length) covNote=_cn.join(" ");']),
    to: L([
      '      /* round 3: with no IRR file, what the Grand Total is beside rows that need one; KI-006 (a blank, a footnote and a count):',
      '         how many holdings an averaged Grand Total leaves out */',
      '      if(!IRRO&&_cn.length) _cn.push("The Grand Total is the holdings\' figures averaged by market value.");',
      '      var _gr=outRows[outRows.length-1];',
      '      if((_gr.xcov!=null&&_gr.xcov<99.995)||(_gr.bcov!=null&&_gr.bcov<99.995)){',
      '        var _nx=C2.rows.filter(function(h){return h.xirrFrac==null;}).length, _nb=C2.rows.filter(function(h){return h.bmxirrFrac==null;}).length;',
      '        var _fx=function(v){ return (Math.round(v*100)/100).toFixed(2); };',
      '        _cn.push("\u2020 The Grand Total averages only holdings with a value: "+_nx+" without XIRR ("+_fx(ctot?gcx/ctot*100:0)+"% of CMV covered), "+_nb+" without BMXIRR ("+_fx(ctot?gcb/ctot*100:0)+"%).");',
      '      }',
      '      if(_cn.length) covNote=_cn.join(" ");',
    ]) },
  { label: 'engine: the IRR note, a client not joined',
    from: '+_jr.why+". Each holding\'s XIRR/BMXIRR is the base file\'s."):"§ No transactions for this client in the IRR file: each holding\'s XIRR/BMXIRR is the base file\'s.";',
    to: '+_jr.why+". Each holding\'s XIRR/BMXIRR is the base file\'s; the Grand Total averages them by market value."):"§ No transactions for this client in the IRR file: each holding\'s XIRR/BMXIRR is the base file\'s; the Grand Total averages them by market value.";' },
  { label: 'engine: the IRR note, instruments of no holding',
    from: L([
      '          /* CR-0028: a row pools its holdings\' flows only; an instrument no holding resolves to is in no row and is counted here */',
      '          if(_ext) _np.push(_pl(_ext,"instrument","instruments")+" not held or not matched to a holding "+(_ext>1?"are":"is")+" in no row of this sheet ("+unit.m(_x.pIn+_x.uIn)+" invested, "+unit.m(_x.pOut+_x.uOut)+" redeemed or closing value); "+(_ext>1?"they count":"it counts")+" in the Fund IRR sheet");',
      '          if(_x.benchOnly) _np.push(_x.benchOnly+" benchmark series with no fund transactions "+(_x.benchOnly>1?"count":"counts")+" only in the Fund IRR sheet");',
    ]),
    to: L([
      '          /* CR-0028: an asset or product row pools its holdings\' flows only; an instrument no holding resolves to is in the Grand',
      '             Total (round 3) and is counted here */',
      '          if(_ext) _np.push(_pl(_ext,"instrument","instruments")+" not held or not matched to a holding "+(_ext>1?"count":"counts")+" in the Grand Total and in no asset or product row ("+unit.m(_x.pIn+_x.uIn)+" invested, "+unit.m(_x.pOut+_x.uOut)+" redeemed or closing value)");',
      '          if(_x.benchOnly) _np.push(_x.benchOnly+" benchmark series with no fund transactions "+(_x.benchOnly>1?"count":"counts")+" only in the Grand Total BMXIRR");',
      '          if(irrGBlank) _np.push("Grand Total XIRR or BMXIRR blank: no rate from the client\'s transactions or benchmark series");',
    ]) },
  { label: 'engine: the IRR note says what the Grand Total is',
    from: '          if(_np.length) irrNote="§ Transaction-based XIRR/BMXIRR: "+_np.join("; ")+".";',
    to: [
      '          /* round 3: said wherever the Grand Total can differ from the rows above it */',
      '          if(_np.length||_cn.length) _np.unshift("the Grand Total is over all of the client\'s transactions");',
      '          if(_np.length) irrNote="§ Transaction-based XIRR/BMXIRR: "+_np.join("; ")+".";',
    ].join('\n') },
  { label: 'UI: the holdings caption',
    from: "); a row of several holdings is the XIRR of their pooled transactions.'):'XIRR/BMXIRR: each holding\\'s is the base file\\'s; a row of several holdings needs the IRR file\\'s transactions.'",
    to: "); an asset or product row of several holdings is the XIRR of their pooled transactions.'):'XIRR/BMXIRR: each holding\\'s is the base file\\'s; an asset or product row of several holdings needs the IRR file\\'s transactions; the Grand Total is CMV-weighted.'" },
  { label: 'exporters: the holdings slide caption',
    from: "\"); a row of several holdings is the XIRR of their pooled transactions.\"):\"XIRR/BMXIRR: each holding's is the base file's; a row of several holdings needs the IRR file's transactions.\"",
    to: "\"); an asset or product row of several holdings is the XIRR of their pooled transactions.\"):\"XIRR/BMXIRR: each holding's is the base file's; an asset or product row of several holdings needs the IRR file's transactions; the Grand Total is CMV-weighted.\"" },
];

applyPatch('2026-12-24 CR-0028 round 3 (the Grand Total keeps its rule)', edits.concat(bundleEdits));
