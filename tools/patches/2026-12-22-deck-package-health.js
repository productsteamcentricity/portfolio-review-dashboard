/* ============================================================================
   2026-12-22 — W-248: a strictly well-formed deck package (current dashboard).

   The rules (exporters script, buildPPTX; the new dashboard's
   app/src/exports/pptx/postprocess.ts applies the same two to its decks):
     - [Content_Types].xml names only parts the package holds: an Override
       whose part is not in the file is left out. (PptxGenJS 3.12 writes one
       slide-master Override per slide; the deck has one slide master.)
     - No two shapes on a slide share an id: a table whose id is taken on its
       slide gets the next free id of that slide. (PptxGenJS numbers a table
       apart from the slide's other shapes.)
   Every other byte of every part stays as the library wrote it: same parts,
   same order, same dates, and the compression PptxGenJS 3.12 itself chooses
   (an outputType given: stored, compression ignored; "STREAM": a nodebuffer;
   no outputType: a blob, deflated when compression is asked). The deck's
   write() keeps its signature (outputType, compression), so the page's two
   download buttons (write({outputType:'blob'}): stored, as before) and every
   test that writes a deck get the corrected package.

   Where: exporters script, the end of buildPPTX (one insertion before its
   "return pptx;"). JSZip is the one PptxGenJS bundles (window.JSZip).
   Pinned by tests/exports/pptx/deck-health.test.ts.

     node tools/patches/2026-12-22-deck-package-health.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const RET_OLD = '      try{ var d=(typeof TOPIC_SLIDES!==\'undefined\')?TOPIC_SLIDES.thank:null; if(d) s.addImage({data:d,x:0,y:0,w:W,h:Hh}); }catch(e){}\n' +
  '    })();\n' +
  '\n' +
  '    return pptx;\n';
const RET_NEW = '      try{ var d=(typeof TOPIC_SLIDES!==\'undefined\')?TOPIC_SLIDES.thank:null; if(d) s.addImage({data:d,x:0,y:0,w:W,h:Hh}); }catch(e){}\n' +
  '    })();\n' +
  '\n' +
  '    /* W-248: the written package names only parts it holds in [Content_Types].xml (PptxGenJS lists a slide master per\n' +
  '       slide), and a table whose shape id is taken on its slide gets the slide\'s next free id (PptxGenJS numbers tables\n' +
  '       apart). Every other part is kept byte for byte, in its order, with its date. */\n' +
  '    (function(p){\n' +
  '      var w0=p.write; if(typeof JSZip==="undefined"||typeof w0!=="function") return;\n' +
  '      function ids(x){ var o=[]; x.replace(/<p:cNvPr id="(\\d+)"/g,function(m,i){ o.push(+i); return m; }); return o; }\n' +
  '      function slideIds(x){\n' +
  '        var frame=/<p:graphicFrame>[\\s\\S]*?<\\/p:graphicFrame>/g, taken={}, max=0, tables=[];\n' +
  '        ids(x.replace(frame,function(f){ if(f.indexOf("<a:tbl>")>=0){ tables.push(1); return ""; } return f; })).forEach(function(i){ taken[i]=1; });\n' +
  '        if(!tables.length) return x;\n' +
  '        ids(x).forEach(function(i){ if(i>max) max=i; });\n' +
  '        return x.replace(frame,function(f){\n' +
  '          if(f.indexOf("<a:tbl>")<0) return f;\n' +
  '          return f.replace(/^(<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id=")(\\d+)"/,function(m,a,i){ i=+i; if(taken[i]) i=++max; taken[i]=1; return a+i+\'"\'; });\n' +
  '        });\n' +
  '      }\n' +
  '      p.write=function(props){\n' +
  '        var o=(props&&typeof props==="object")?props:{outputType:props}, t=o.outputType, type=t==="STREAM"?"nodebuffer":(t||"blob"), deflate=!!o.compression&&(!t||t==="STREAM");   /* the library\'s own choice */\n' +
  '        return w0.call(p,{outputType:"arraybuffer"}).then(function(buf){ return JSZip.loadAsync(buf); }).then(function(z){\n' +
  '          var parts=[z.file("[Content_Types].xml")].concat(z.file(/^ppt\\/slides\\/slide\\d+\\.xml$/));\n' +
  '          return Promise.all(parts.map(function(f){ return f.async("string"); })).then(function(t){\n' +
  '            parts.forEach(function(f,k){\n' +
  '              var x=k===0?t[0].replace(/<Override PartName="\\/([^"]+)"[^>]*\\/>/g,function(m,n){ return z.file(n)?m:""; }):slideIds(t[k]);\n' +
  '              if(x!==t[k]) z.file(f.name,x,{date:f.date});\n' +
  '            });\n' +
  '            return z.generateAsync({type:type,compression:deflate?"DEFLATE":"STORE"});\n' +
  '          });\n' +
  '        });\n' +
  '      };\n' +
  '    })(pptx);\n' +
  '    return pptx;\n';

applyPatch('W-248: the deck package names only parts it holds; no shared shape id on a slide', [
  { label: 'buildPPTX: the written package corrected before it is returned', from: RET_OLD, to: RET_NEW },
]);
