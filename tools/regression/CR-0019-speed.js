/* ============================================================================
   CR-0019 (W-194): the page opens and writes decks faster; what it shows and
   what it writes stay the same (tools/patches/2026-12-18-cr0019-speed.js).

   Checked on the shipped index.html:
     1. quick pauses (the helper's own text, run on its own): while a write
        runs, setTimeout(f, 0) runs f in order without the browser's timer, a
        pause with a length and clearTimeout stay the browser's own; the
        browser's timers are back after the write, after a failed write,
        after a throw, and only after the last of two overlapping writes.
     2. both routes that write a .pptx go through the helper; no other route
        writes one.
     3. the same deck, written with and without quick pauses, holds the same
        parts, byte for byte apart from the creation time in
        docProps/core.xml; with quick pauses no 0 ms timer of the browser was
        asked for.
     4. the reference-data working copy, made per part on first use, equals
        the whole copy the page made before (same parts, same order, same
        text); reading a part gives a copy, not REF's own object; an
        assignment replaces a part; REF is never changed; REF holds plain
        data only (no undefined, NaN, -0, shared object or non-plain object),
        so a JSON copy of a part is exact.

     node tools/regression/CR-0019-speed.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const host = require('../engine-host.js');
const { unzip } = require('../../buildtools/build_market.js');

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const html = fs.readFileSync(path.join(host.ROOT, 'index.html'), 'utf8');
const between = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker not found: ' + a); return html.slice(i, j + b.length); };
const QUICK = between('/* CR-0019 quick pauses: begin */', '/* CR-0019 quick pauses: end */');
const LAZY = between('var activeRef = (function(src){', '})(REF);');
const count = (s) => html.split(s).length - 1;

/* a window with its own timers that records what reaches them */
function fakeWindow() {
  const W = { MessageChannel, own: { zero: 0, timed: 0, cleared: 0 } };
  W.setTimeout = function (f, ms) { if (!(ms > 0)) W.own.zero++; else W.own.timed++; return setTimeout.apply(null, arguments); };
  W.clearTimeout = function (id) { W.own.cleared++; return clearTimeout(id); };
  return W;
}
const loadQuick = (W) => vm.runInNewContext(QUICK + '\nquickPauses', { window: W, Promise });
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

(async function main() {
  /* ---------------- 1. the helper ---------------- */
  {
    const W = fakeWindow(), own = { set: W.setTimeout, clear: W.clearTimeout };
    const quickPauses = loadQuick(W);
    ok(W.setTimeout === own.set && W.clearTimeout === own.clear, 'before a write the timers are the window\'s own');
    const seen = [];
    let during = null;
    const r = await quickPauses(() => new Promise((resolve) => {
      during = { swapped: W.setTimeout !== own.set && W.clearTimeout !== own.clear };
      for (let i = 0; i < 5; i++) W.setTimeout((x) => seen.push(x), 0, i);
      W.setTimeout(() => seen.push('undef'));
      const gone = W.setTimeout(() => seen.push('cleared'), 0); W.clearTimeout(gone);
      W.setTimeout(() => seen.push('timed'), 5);
      W.setTimeout(() => resolve('done'), 30);
    }));
    ok(during.swapped, 'during a write setTimeout and clearTimeout are the quick ones');
    ok(r === 'done', 'the write\'s result is passed on');
    ok(JSON.stringify(seen) === JSON.stringify([0, 1, 2, 3, 4, 'undef', 'timed']), '0 ms pauses run in order, with their arguments; a cleared one never runs; a timed one runs by the window\'s timer (' + seen.join(',') + ')');
    ok(W.own.zero === 0 && W.own.timed === 2 && W.own.cleared === 0, 'no 0 ms pause reached the window\'s timer; the two timed ones did (' + JSON.stringify(W.own) + ')');
    ok(W.setTimeout === own.set && W.clearTimeout === own.clear, 'after a write the timers are the window\'s own again');

    let err = null;
    try { await quickPauses(() => Promise.reject(new Error('write failed'))); } catch (e) { err = e; }
    ok(err && err.message === 'write failed', 'a failed write\'s error is passed on');
    ok(W.setTimeout === own.set && W.clearTimeout === own.clear, 'after a failed write the timers are the window\'s own again');

    err = null;
    try { quickPauses(() => { throw new Error('thrown'); }); } catch (e) { err = e; }
    ok(err && err.message === 'thrown', 'a throw inside the work is thrown on at once, as before');
    ok(W.setTimeout === own.set && W.clearTimeout === own.clear, 'after a throw the timers are the window\'s own again');

    let release;
    const a = quickPauses(() => new Promise((res) => { release = res; }));
    const b = quickPauses(() => tick(5));
    await b;
    ok(W.setTimeout !== own.set, 'two overlapping writes: the first still running keeps the quick pauses');
    release(); await a;
    ok(W.setTimeout === own.set && W.clearTimeout === own.clear, 'two overlapping writes: the window\'s own timers are back after the last');

    /* a pause still waiting when the write ends runs by the window's timer */
    const late = [];
    await quickPauses(() => { W.setTimeout(() => late.push(1), 0); return Promise.resolve(); });
    await tick(20);
    ok(late.length === 1, 'a pause still waiting when the write ends still runs, once');

    /* another code's timer replacement made during a write is left in place */
    const mine = function () {};
    await quickPauses(() => { W.setTimeout = mine; return Promise.resolve(); });
    ok(W.setTimeout === mine, 'a setTimeout replaced by other code during a write is not overwritten');
  }

  /* ---------------- 2. the routes ---------------- */
  ok(count("quickPauses(function(){ return p.write({outputType:'blob'}); })") === 2, 'the full deck and the single-slide download write with quick pauses');
  ok(count('p.write(') === 2 && count("Promise.resolve(p.write(") === 0, 'no other route of the page writes a deck');

  /* ---------------- 3. the same deck ---------------- */
  {
    /* the zip library picks setImmediate when it exists (Node), setTimeout(f, 0) when not (the browser): load it as in
       the browser. PptxGenJS numbers charts across every deck of a session, so each deck is written in a fresh load,
       as each is the first deck of a fresh page in the browser. */
    const W = global;
    let zero = 0;
    async function deck(quick) {
      const si = global.setImmediate, ci = global.clearImmediate;
      global.setImmediate = undefined; global.clearImmediate = undefined;
      let H;
      try { H = host.load(); } finally { global.setImmediate = si; global.clearImmediate = ci; }
      const { XLSX, E, REF, Ppt } = H;
      const s = require('../make-sample-base.js').build(H);
      const wb = XLSX.read(s.baseBuf, { type: 'buffer', cellDates: true });
      const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true }));
      const model = E.computeReview(rows, REF, { familyName: 'Probe Family', asOnDate: '30 Sep 2026' });
      const own = W.setTimeout;
      zero = 0;
      W.setTimeout = function (f, ms) { if (!(ms > 0)) zero++; return own.apply(this, arguments); };
      try {
        const write = () => E.buildPPTX(model, Ppt).write({ outputType: 'nodebuffer' });
        if (!quick) return await write();
        const quickPauses = vm.runInThisContext('(function(window){ ' + QUICK + '\nreturn quickPauses; })')(W);
        return await quickPauses(write);
      } finally { W.setTimeout = own; }
    }
    {
      const plain = await deck(false); const zeroPlain = zero;
      const quick = await deck(true); const zeroQuick = zero;
      ok(zeroPlain > 100, 'written as in the browser, the zip library asks for ' + zeroPlain + ' pauses of 0 ms');
      ok(zeroQuick === 0, 'with quick pauses none of them reaches the timer (' + zeroQuick + ')');
      const A = unzip(plain), B = unzip(quick);
      const na = Object.keys(A).sort(), nb = Object.keys(B).sort();
      ok(na.length > 50 && JSON.stringify(na) === JSON.stringify(nb), 'the same ' + na.length + ' parts');
      const stamp = (b) => b.toString('utf8').replace(/<dcterms:(created|modified)[^>]*>[^<]*<\/dcterms:\1>/g, '<dcterms:$1/>');
      /* a chart's embedded workbook is a zip of its own: compared part by part the same way */
      const same = (a, b, n) => {
        if (/\.xlsx$/.test(n)) { const x = unzip(a), y = unzip(b); const k = Object.keys(x).sort();
          return JSON.stringify(k) === JSON.stringify(Object.keys(y).sort()) && k.every((m) => same(x[m](), y[m](), m)); }
        return n === 'docProps/core.xml' ? stamp(a) === stamp(b) : a.equals(b);
      };
      const diff = na.filter((n) => !same(A[n](), B[n](), n));
      const nx = na.filter((n) => /\.xlsx$/.test(n)).length;
      ok(diff.length === 0, 'every part byte-identical, the ' + nx + ' embedded chart workbooks part by part (zip timestamps and the created and modified times in docProps/core.xml set aside)' + (diff.length ? ': ' + diff.slice(0, 5).join(', ') : ''));
    }
  }

  /* ---------------- 4. the working copy ---------------- */
  {
    const REF = global.REFDATA;
    ok(count('var activeRef = JSON.parse(JSON.stringify(REF));') === 0, 'the page no longer copies all of REF while it opens');
    const before = JSON.stringify(REF);
    const make = vm.runInThisContext('(function(REF){ return ' + LAZY.replace(/^var activeRef = /, '') + '; })');
    const whole = JSON.parse(before);
    const lazy = make(REF);
    ok(JSON.stringify(Object.keys(lazy)) === JSON.stringify(Object.keys(whole)), 'the same ' + Object.keys(whole).length + ' parts in the same order');
    ok(JSON.stringify(lazy) === JSON.stringify(whole), 'read whole, the working copy is the text of the old copy');
    const lazy2 = make(REF);
    ok(lazy2.MF_PERF !== REF.MF_PERF && JSON.stringify(lazy2.MF_PERF) === JSON.stringify(REF.MF_PERF), 'a part read is a copy of REF\'s part, not REF\'s own object');
    ok(lazy2.MF_PERF === lazy2.MF_PERF, 'a part is copied once: the same object on the next read');
    lazy2.DATA_DATES.performance = 'changed'; lazy2.MF_PERF = { x: 1 }; lazy2.NEW_PART = 1;
    ok(lazy2.MF_PERF.x === 1 && lazy2.NEW_PART === 1 && lazy2.DATA_DATES.performance === 'changed', 'parts are replaced and changed like plain properties');
    const d = Object.getOwnPropertyDescriptor(lazy2, 'MF_PERF');
    ok(d.writable && d.enumerable && d.configurable && !d.get, 'a part once touched is a plain data property');
    const keysAfter = Object.keys(lazy2);
    ok(keysAfter[keysAfter.length - 1] === 'NEW_PART' && keysAfter.length === Object.keys(whole).length + 1, 'a new part goes last, as on a plain object');
    ok(JSON.stringify(REF) === before, 'REF itself is unchanged');
    /* plain data: what makes a JSON copy exact */
    const bad = [], seen = new Set();
    (function w(v, p) {
      if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
      if (typeof v === 'number') { if (!isFinite(v) || Object.is(v, -0)) bad.push(p); return; }
      if (typeof v !== 'object') { bad.push(p + ':' + typeof v); return; }
      if (seen.has(v)) { bad.push(p + ':shared'); return; } seen.add(v);
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { if (!(i in v)) bad.push(p + '[' + i + ']:hole'); else w(v[i], p + '[' + i + ']'); } return; }
      const pr = Object.getPrototypeOf(v); if (pr !== Object.prototype && pr !== null) { bad.push(p + ':proto'); return; }
      for (const k of Object.keys(v)) { if (v[k] === undefined) bad.push(p + '.' + k + ':undefined'); else w(v[k], p + '.' + k); }
    })(REF, 'REF');
    ok(bad.length === 0, 'REF is plain data, so a JSON copy of each part is exact (' + seen.size + ' objects)' + (bad.length ? ': ' + bad.slice(0, 5).join(', ') : ''));
    /* the engine reads the working copy as it read the whole copy */
    const { build: sample } = require('../make-sample-base.js');
    const H = { XLSX: global.XLSX, REF };
    const s = sample(H);
    const wb = global.XLSX.read(s.baseBuf, { type: 'buffer', cellDates: true });
    const rows = global.ENGINE.parseBaseRows(global.XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true }));
    const meta = { familyName: 'Probe Family', asOnDate: '30 Sep 2026' };
    const m1 = global.ENGINE.computeReview(rows, JSON.parse(before), meta), m2 = global.ENGINE.computeReview(rows, make(REF), meta);
    ok(JSON.stringify(m1) === JSON.stringify(m2), 'the engine\'s whole result is the same with the working copy made per part');
    ok(JSON.stringify(REF) === before, 'REF is unchanged after the engine ran');
  }

  console.log(fail ? fail + ' check(s) FAILED' : 'all checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
