/* ============================================================================
   2026-12-18 — CR-0019 (W-194): the page opens and writes decks faster; what
   it shows and what it writes stay the same.

   1. Deck writing. The zip library inside PptxGenJS pauses with
      setTimeout(f, 0) after every small step (thousands of times for a full
      deck), and the browser stretches each nested pause to at least 4 ms.
      While a deck is being written (the full deck and the single-slide
      download, the page's two routes that write a .pptx), a pause of 0 ms
      goes through a MessageChannel instead: still a task of its own, in the
      same order, without the 4 ms. A pause with a length is the browser's
      own; the browser's own timers are back as soon as the last write ends,
      also when it fails. The library's text is not edited. The same remedy
      as the new build's app/src/services/quick-pauses.ts (D228).
   2. Opening. The UI script kept a working copy of the whole embedded
      reference data (activeRef), made by a JSON round trip of all of it
      while the page opened. Each part of the copy (MF_PERF, EQUITY_ANALYTICS,
      ...) is now made by the same JSON round trip the first time it is read,
      or not at all when an upload replaces it first. The embedded data
      (REF) is never written, so a part copied later holds what it would
      have held at opening.

   Pinned by tools/regression/CR-0019-speed.js.

     node tools/patches/2026-12-18-cr0019-speed.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

/* one self-contained expression between the two marker comments, so the regression test can run it on its own */
const QUICK = [
  '  /* CR-0019 quick pauses: begin */',
  '  var quickPauses=(function(W){',
  '    /* while a deck is written, setTimeout(f, 0) runs f through a MessageChannel: its own task, in the same order,',
  '       without the browser\'s 4 ms minimum; a pause with a length and every other timer stay the browser\'s own */',
  '    var running=0, restore=null;',
  '    function install(){',
  '      var Ch=W.MessageChannel; if(!Ch) return null;',
  '      var ownSet=W.setTimeout, ownClear=W.clearTimeout, waiting={}, order=[], next=-1000000, ch=new Ch();',
  '      ch.port1.onmessage=function(){ var id=order.shift(); if(id===undefined) return;',
  '        var f=waiting[id]; delete waiting[id]; if(f) f(); };',
  '      var set=function(f,ms){',
  '        if(typeof f!==\'function\' || (ms!==undefined && ms>0)) return ownSet.apply(W,arguments);',
  '        var a=Array.prototype.slice.call(arguments,2), id=next--;',
  '        waiting[id]=function(){ f.apply(W,a); }; order.push(id); ch.port2.postMessage(0); return id; };',
  '      var clear=function(id){',
  '        if(typeof id===\'number\' && Object.prototype.hasOwnProperty.call(waiting,id)){ delete waiting[id]; return; }',
  '        return ownClear.apply(W,arguments); };',
  '      W.setTimeout=set; W.clearTimeout=clear;',
  '      return function(){',
  '        if(W.setTimeout===set) W.setTimeout=ownSet;',
  '        if(W.clearTimeout===clear) W.clearTimeout=ownClear;',
  '        /* what still waits runs by the browser\'s own timer, in order; then the channel is closed */',
  '        order.forEach(function(id){ var f=waiting[id]; if(f) ownSet.call(W,f,0); });',
  '        waiting={}; order=[]; try{ ch.port1.close(); }catch(e){}',
  '      };',
  '    }',
  '    function end(){ if(--running===0){ var r=restore; restore=null; if(r) r(); } }',
  '    /* work() returns the write\'s promise; a throw inside work() is thrown on, as before */',
  '    return function(work){',
  '      if(running++===0) restore=install();',
  '      var pr;',
  '      try{ pr=Promise.resolve(work()); }catch(e){ end(); throw e; }',
  '      return pr.then(function(v){ end(); return v; }, function(e){ end(); throw e; });',
  '    };',
  '  })(window);',
  '  /* CR-0019 quick pauses: end */',
  ''
].join('\n');

const LAZY = [
  '  /* mutable working copy (embedded defaults). CR-0019: each part is copied from REF by the same JSON round trip',
  '     the first time it is read (or not at all when an upload replaces it first), not all of it while the page opens */',
  '  var activeRef = (function(src){',
  '    var o={};',
  '    Object.keys(src).forEach(function(k){',
  '      function put(v){ Object.defineProperty(o,k,{value:v,writable:true,enumerable:true,configurable:true}); return v; }',
  '      Object.defineProperty(o,k,{enumerable:true,configurable:true,',
  '        get:function(){ return put(JSON.parse(JSON.stringify(src[k]))); },',
  '        set:function(v){ put(v); }});',
  '    });',
  '    return o;',
  '  })(REF);',
  ''
].join('\n');

applyPatch('CR-0019 speed: quick pauses while a deck is written; the reference-data working copy made per part on first use', [
  {
    label: 'opening: the working copy of the reference data is made per part on first use',
    from: '  var activeRef = JSON.parse(JSON.stringify(REF));   // mutable working copy (embedded defaults)\n',
    to: LAZY,
  },
  {
    label: 'deck writing: the quick-pauses helper',
    from: '  function slidePPTX(tabKey){\n',
    to: QUICK + '  function slidePPTX(tabKey){\n',
  },
  {
    label: 'single-slide download: written with quick pauses',
    from: "tab has no slide.',true); return; }\n      Promise.resolve(p.write({outputType:'blob'})).then(function(blob){",
    to: "tab has no slide.',true); return; }\n      quickPauses(function(){ return p.write({outputType:'blob'}); }).then(function(blob){",
  },
  {
    label: 'full deck download: written with quick pauses',
    from: "var p=E.buildPPTX(model,Ppt,slidePickArg());\n      Promise.resolve(p.write({outputType:'blob'})).then(function(blob){",
    to: "var p=E.buildPPTX(model,Ppt,slidePickArg());\n      quickPauses(function(){ return p.write({outputType:'blob'}); }).then(function(blob){",
  },
]);
