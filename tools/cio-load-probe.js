/* ============================================================================
   cio-load-probe.js (W-221, W-235; CR-0020): the current page's engine loaded
   as the browser loads it, with or without a built-in the shared insight
   engine uses (--no-text-encoder: no TextEncoder, which the engine's id hash
   needs when it loads). Prints one JSON line:
     - ENGINE's names, ENGINE.insights.version and what its run gives;
     - SHA-256 fingerprints of the sample family's model, of its deck without
       the CIO slides (the slides' XML) and of its workbook (every sheet's
       cells), as W-221 had them;
     - W-235: the page run whole (its own UI script, headless, as
       tests/parity/both-live.ts runs it): the fingerprint of every element
       the UI script drew (screen), of the full default deck and of the
       workbook the download buttons write, and the text of the two CIO tabs.
   --page <file> runs another copy of the page (a base page, to prove that a
   CIO engine that cannot load leaves every existing tab, slide and sheet byte
   for byte as the base page has them). tools/regression/CR-0020-cio-pages.js
   (section 10) runs it both ways on index.html.
     node tools/cio-load-probe.js [--no-text-encoder] [--page <index.html>]
   ========================================================================== */
'use strict';
const args = process.argv.slice(2);
if (args.indexOf('--no-text-encoder') >= 0) { delete global.TextEncoder; }
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { load, ROOT } = require('./engine-host.js');
const PAGE = args.indexOf('--page') >= 0 ? path.resolve(args[args.indexOf('--page') + 1]) : path.join(ROOT, 'index.html');
const H = load(PAGE); const { E, REF, XLSX, Ppt } = H;
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const S = require('./make-sample-base.js').build(H);
const wb = XLSX.read(S.baseBuf, { type: 'buffer', cellDates: true });
const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true }));
const model = E.computeReview(rows, REF, { familyName: 'Probe Family', asOnDate: '30 Sep 2026' });
const modelText = JSON.stringify(model);
const r = !E.insights ? null : E.insights.run({ model, scopeKey: 'family', asOf: '2026-09-30', ref: REF });

/* the slides' XML, ids and names masked (pptx object ids and slide names are numbered per file) */
async function deckText(buf) {
  const z = await global.JSZip.loadAsync(buf);
  const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
  let deck = '', cio = 0, earlier = 0;
  for (const n of names) {
    const x = await z.file(n).async('string');
    const t = (x.match(/<a:t>[^<]*<\/a:t>/g) || []).map((q) => q.slice(5, -6)).join(' ');
    if (/^PORTFOLIO OBSERVATIONS — CURRENT PORTFOLIO|^SWOT ANALYSIS/.test(t)) earlier++;
    else if (/^PORTFOLIO OBSERVATIONS( \(\d+\/\d+\))? |^MUTUAL FUNDS: HOW MANY FUNDS DO THE SAME JOB/.test(t)) cio++;
    deck += x.replace(/ id="\d+"/g, '').replace(/name="[^"]*"/g, '') + '\n';
  }
  return { deck, slides: names.length, cio, earlier };
}
const bookText = (book) => book.SheetNames.map((n) => n + '\n' + JSON.stringify(XLSX.utils.sheet_to_json(book.Sheets[n], { header: 1, raw: true }))).join('\n');

/* ---- the page whole: its UI script on a stand-in document (the shape tests/parity/both-live.ts uses) ---- */
function uiBlockOf(text) {
  const re = /<script([^>]*)>/g; let m;
  while ((m = re.exec(text))) { const e = text.indexOf('</script>', m.index); if (e < 0) break; const b = text.slice(m.index + m[0].length, e); if (b.indexOf('function renderCost()') >= 0) return b; re.lastIndex = e; }
  throw new Error('the UI script was not found');
}
function stubPage() {
  const els = new Map(), html = Object.create(null);
  const mk = (id) => {
    let inner = '', ident = id;
    const e = { style: {}, dataset: {}, attrs: {}, value: '', checked: false, textContent: '', className: '', files: [], options: [], children: [],
      classList: { add() {}, remove() {}, toggle: () => false, contains: () => false },
      setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute: (k) => (k in e.attrs ? e.attrs[k] : null), removeAttribute() {},
      addEventListener() {}, removeEventListener() {}, appendChild(c) { return c; }, removeChild() {}, remove() {}, focus() {}, click() {},
      insertAdjacentHTML(_w, h) { e.innerHTML = inner + h; }, insertBefore(c) { return c; },
      querySelector: () => mk(''), querySelectorAll: () => [], closest: () => null, scrollIntoView() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      getContext: () => null, contains: () => false };
    Object.defineProperty(e, 'id', { get: () => ident, set: (v) => { ident = v; els.set(v, e); } });
    Object.defineProperty(e, 'innerHTML', { get: () => inner, set: (v) => {
      inner = String(v); if (ident) html[ident] = inner;
      const re = /<[a-z]+[^>]*\bid="([^"]+)"[^>]*>/g; let m;
      while ((m = re.exec(inner))) { const x = byId(m[1]); const val = /\bvalue="([^"]*)"/.exec(m[0]); if (val) x.value = val[1]; }
    } });
    return e;
  };
  const byId = (id) => { let e = els.get(id); if (!e) { e = mk(id); els.set(id, e); } return e; };
  const document = { getElementById: byId, createElement: () => mk(''), createElementNS: () => mk(''), createTextNode: (t) => t, querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, body: mk(''), head: mk(''), documentElement: mk(''), activeElement: null };
  return { document, html };
}
const HOOK = '\n;globalThis.__CIO_PROBE__={load:function(rows,family,asOn,irr){ if(currentRows) resetFamilyState(); if(irr) activeRef.IRR=irr; currentRows=rows; currentFamily=family; currentDate=asOn; loadModel(); return model; },' +
  ' pick:function(){ try{ cvsFlush(); }catch(e){} model.overlapView=null; return slidePickArg(); }, model:function(){ return model; },' +
  /* W-235: the CIO pages' own state, for the headless family-isolation check (KI-001); a page without them has none */
  ' cio:function(){ return typeof CIO_ST==="undefined"?null:CIO_ST; }, renderCio:function(){ if(typeof renderCio==="function") renderCio(); }};\n';
async function wholePage() {
  const ui = uiBlockOf(fs.readFileSync(PAGE, 'utf8'));
  const at = ui.lastIndexOf('})();');
  const g = global, store = new Map(), errors = [];
  const { document, html } = stubPage();
  g.document = document;
  Object.defineProperty(g, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } } });
  g.Chart = Object.assign(function Chart() { this.destroy = () => {}; this.update = () => {}; }, { register() {} });
  g.scrollTo = () => {}; if (!g.addEventListener) g.addEventListener = () => {};
  const keep = g.console; g.console = Object.assign({}, keep, { error: (...a) => errors.push(a.map(String).join(' ')), warn: (...a) => errors.push(a.map(String).join(' ')) });
  try {
    vm.runInThisContext(ui.slice(0, at) + HOOK + ui.slice(at), { filename: 'index.html#11_app_ui' });
    const iw = XLSX.read(S.irrBuf, { type: 'buffer', cellDates: true });
    const irr = E.parsers.parseIRR(iw.SheetNames, (n) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
    const P = g.__CIO_PROBE__;
    P.load(rows, 'Probe Family', '30 Sep 2026', irr);
    const m = P.model(), pick = P.pick();
    const d = await deckText(await E.buildPPTX(m, Ppt, pick).write({ outputType: 'nodebuffer' }));
    const bk = E.buildXLSX(m, XLSX);
    const screen = {};
    Object.keys(html).sort().forEach((id) => { screen[id] = sha(html[id]).slice(0, 16); });
    const plain = (id) => String(html[id] || '').replace(/<[^>]*>/g, '\n').split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
    const cio = plain('s-cio'), cio2 = plain('s-cio2');
    /* W-235 (KI-001, headless): family A with an analyst's edit and an item out of the deck, then family B in the same page:
       nothing of A in B's CIO tabs, deck content or CIO sheets, and B's CIO state is its own */
    let isolation = null;
    const st = P.cio();
    if (st && m.cioDeck) {
      const A_NAMES = Array.from(new Set(rows.map((x) => String(x.name)).concat(rows.map((x) => String(x.client))))).filter((x) => x.length > 3);
      const run = m.cioDeck.page1 ? true : false;
      const items = [];
      (function () { const h = String(html['s-cio'] || ''); const re = /class="cio-item" data-key="([^"]+)"/g; let x; while ((x = re.exec(h))) items.push(x[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); })();
      if (items.length) { st.edits[items[0]] = { key: items[0], scopeKey: 'family', text: 'Family A edit: the analyst\'s own words for the isolation check.', fingerprint: 'x', ruleId: 'x', textGenerated: '' }; st.ticks[items[0]] = false; P.renderCio(); }
      const aHasEdit = /Family A edit: the analyst/.test(String(html['s-cio'] || ''));
      const B = require('./make-sample-base.js').buildFamilyB(H);
      const wbB = XLSX.read(B.baseBuf, { type: 'buffer', cellDates: true });
      const rowsB = E.parseBaseRows(XLSX.utils.sheet_to_json(wbB.Sheets['Base File'], { header: 1, raw: true }));
      P.load(rowsB, 'Probe Family B', '30 Sep 2026', null);
      const mB = P.model(), stB = P.cio();
      const bText = [plain('s-cio'), plain('s-cio2'), JSON.stringify(mB.cioDeck || null), JSON.stringify(mB.cioXlsxOf ? mB.cioXlsxOf() : [])].join('\n');
      const leaks = A_NAMES.filter((n) => bText.indexOf(n) >= 0 && rowsB.every((x) => String(x.name) !== n && String(x.client) !== n));
      isolation = { run, items: items.length, aHasEdit, bItems: (String(html['s-cio'] || '').match(/class="cio-item"/g) || []).length,
        leaks, bEdit: /Family A edit|\(edited/.test(bText), bState: { edits: Object.keys(stB.edits).length, ticks: Object.keys(stB.ticks).length } };
    }
    return { screen, fullDeck: sha(d.deck), fullSlides: d.slides, cioSlides: d.cio, earlierSlides: d.earlier, fullBook: sha(bookText(bk)), sheets: bk.SheetNames.length, cio, cio2, errors, isolation };
  } finally { g.console = keep; }
}

(async () => {
  const keys = ['home', 'market', 'ips', 'asset', 'distalloc', 'clalloc', 'amc', 'obs', 'holdings', 'analytics', 'overlap', 'cost', 'irr', 'perf', 'rebal', 'tax'];
  const d = await deckText(await E.buildPPTX(model, Ppt, keys).write({ outputType: 'nodebuffer' }));
  const book = E.buildXLSX(model, XLSX);
  const w = await wholePage();
  console.log(JSON.stringify({ page: path.basename(PAGE), version: E.insights ? E.insights.version : null, loadWhy: E.insights ? E.insights.loadWhy : null, why: r && r.why ? r.why : null, runOk: !!(r && r.run),
    keys: Object.keys(E).filter((k) => k !== 'insights').sort().join(','), model: sha(modelText), deck: sha(d.deck), book: sha(bookText(book)), slides: d.slides, whole: w }));
})().catch((e) => { console.log(JSON.stringify({ error: String(e && e.stack || e) })); process.exit(1); });
