/* ============================================================================
   CR-0020 (W-206): the two CIO pages on the current dashboard, from
   ENGINE.insights (the shared insight engine of the new dashboard), on the
   headless engine and the synthetic sample base (tools/make-sample-base.js).
     1. both parity books' page texts equal the new dashboard's, every
        difference recorded (tests/parity/cio-pages.parity.test.ts)
     2. no rank or score reaches a page or a slide, with a pack-like fixture in
        the reference data and on the window
     3. the analyst's edit is kept with its finding, and set aside when the
        figures change; the deck prints it
     4. the "in the deck" ticks, and their defaults
     5. the scope: a client's run reads that client's holdings only
     6. the page wiring (scope switch, resetFamilyState, render order) and the
        deck: page 1 first in Portfolio Update, page 2 after the Overlap
        Matrix, text boxes and real tables, no picture beyond the house logo
     7. W-221: page 2's slides carry every category and fund, measured rows
        above the foot band, the first six pairs and companies with a line
     8. W-221 (D262): the earlier observation slides only when picked
     9. W-221: no engine version on a client slide
    10. W-221, W-235: an engine that cannot load leaves the rest of the page as
        it is, and the CIO tab says the pages could not be loaded
        (tools/cio-load-probe.js, the page run whole)
    11. W-235 (KI-001, headless): family A's CIO pages, edit and ticks are not
        in family B's; a client's pages name no fund of another client only
     node tools/regression/CR-0020-cio-pages.js [--no-parity]
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { load, ROOT } = require('../engine-host.js');
const H = load(); const { E, REF, XLSX, Ppt } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };

const S = require('../make-sample-base.js').build(H);
const wb = XLSX.read(S.baseBuf, { type: 'buffer', cellDates: true });
const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true }));
const META = { familyName: 'Probe Family', asOnDate: '30 Sep 2026' };
const model = E.computeReview(rows, REF, META);
const asOf = E.insights.isoDate(model.meta.asOnDate);
const run = (m, scopeKey, ref) => E.insights.run({ model: m, scopeKey: scopeKey || 'family', asOf, ref: ref || REF });
const items = (vm) => [].concat.apply([], vm.sections.map((s) => s.items.map((it) => Object.assign({ kind: s.kind }, it))));

/* ---- 0. the engine is in the page ---- */
ok(E.insights && typeof E.insights.run === 'function' && /\+legacy@\d+$/.test(E.insights.version), '0.1 ENGINE.insights is in the engine block (' + (E.insights && E.insights.version) + ')');
ok(asOf === '2026-09-30', '0.2 the as-on date is read as the engine reads it');
const r0 = run(model);
const vm0 = E.insights.page1(r0, { edits: {}, ticks: {} }), p20 = E.insights.page2(r0);
ok(!r0.why && vm0 && vm0.sections.length > 0, '0.3 page 1 is written for the sample family (' + (vm0 ? items(vm0).length : 0) + ' items)');
ok(p20 !== null, '0.4 page 2 is written for the sample family');
const txt0 = E.insights.pagesText(r0);
ok(/^PORTFOLIO OBSERVATIONS$/m.test(txt0) && txt0.indexOf('----') > 0, '0.5 the page text prints both pages');

/* ---- 1. parity with the new dashboard ---- */
if (process.argv.indexOf('--no-parity') < 0) {
  const p = spawnSync(process.execPath, ['--test', path.join(ROOT, 'tests', 'parity', 'cio-pages.parity.test.ts')], { encoding: 'utf8', cwd: ROOT, timeout: 900000 });
  const out = (p.stdout || '') + (p.stderr || '');
  const pass = (out.match(/^ℹ pass (\d+)/m) || [])[1], f = (out.match(/^ℹ fail (\d+)/m) || [])[1];
  ok(p.status === 0 && f === '0' && Number(pass) >= 3, '1.1 family-a and sweep-1, family and client scope: every line only one dashboard prints is a recorded difference (' + pass + ' passed, ' + f + ' failed)');
}

/* ---- 2. no rank, no score ---- */
{
  const PACK = { schema: 'pack-like', asOf: '2026-09-30', funds: {} };
  model.holdings.forEach((h, i) => { PACK.funds[h.name] = { score: 91.37 + i / 1000, rank: 417 + i, ofN: 6311, quartile: 'Q1', reading: 'Persistent underperformer' }; });
  const ref = Object.assign({}, REF, { MF_SCREENER: PACK, SCREENER_PACK: PACK, MF_SCORES: PACK.funds });
  global.SCREENER_PACK = PACK; global.MF_SCREENER = PACK;
  const r = run(model, 'family', ref);
  const t = E.insights.pagesText(r) + '\n' + JSON.stringify(E.insights.deckPage1(E.insights.page1(r, { edits: {}, ticks: {} }))) + '\n' + JSON.stringify(E.insights.page2(r));
  ok(!/91\.3\d|\b41[7-9]\b|\b6,?311\b|\bQ1\b/.test(t), '2.1 no score, rank, universe size or quartile of the pack reaches page 1, page 2 or the deck');
  ok(!/\b(rank|ranked|ranking|score|scored|quartile)\b/i.test(t), '2.2 neither page names a rank or a score');
  const rd = (E.insights.page2(r) || { funds: [] }).funds.map((f) => f.reading);
  const rd0 = (p20 || { funds: [] }).funds.map((f) => f.reading);
  ok(rd.length > 0 && JSON.stringify(rd) === JSON.stringify(rd0) && E.insights.pagesText(r) === txt0, '2.3 the pack changes nothing: the readings column is the returns rule\'s (' + Array.from(new Set(rd)).join(', ') + ')');
  delete global.SCREENER_PACK; delete global.MF_SCREENER;
}

/* ---- 3. edits ---- */
{
  const st = { edits: {}, ticks: {} };
  const it = items(vm0).find((x) => x.kind === 'attention') || items(vm0)[0];
  const e = E.insights.editOf(it, vm0.scopeKey, 'The analyst\'s own words on this point.');
  st.edits[it.key] = e;
  const vm = E.insights.page1(r0, st), got = items(vm).find((x) => x.key === it.key);
  ok(got && got.text === 'The analyst\'s own words on this point.' && got.edit && !got.edit.stale, '3.1 the edit replaces the engine\'s text of its own finding only');
  ok(items(vm).filter((x) => x.key !== it.key).every((x) => x.text === items(vm0).find((y) => y.key === x.key).text), '3.2 every other item keeps the engine\'s text');
  const d = E.insights.deckPage1(vm);
  ok(JSON.stringify(d).indexOf('The analyst\'s own words on this point.') > 0 && d.setAside.length === 0, '3.3 the deck prints the edited text');
  ok(e.key === it.key && e.scopeKey === vm0.scopeKey && e.fingerprint === it.fingerprint && e.ruleId === it.testIds.join(', ') && e.textGenerated === it.generated, '3.4 the edit is kept with its finding: key, scope, tests (' + e.ruleId + '), fingerprint and the engine\'s text');
  /* the figures change: a holding grows; an edit on a finding whose figures moved is marked and the deck prints the engine's text */
  const rows2 = rows.map((x) => Object.assign({}, x));
  const big = rows2.reduce((a, b) => ((+b.cmvCr || 0) > (+a.cmvCr || 0) ? b : a));
  big.cmvCr = big.cmvCr * 1.6; big.cmv = big.cmv * 1.6;
  const r2 = run(E.computeReview(rows2, REF, META));
  /* the edit on a finding that is still there with other figures */
  const moved = items(vm0).find((x) => { const y = items(E.insights.page1(r2, { edits: {}, ticks: {} })).find((z) => z.key === x.key); return y && y.fingerprint !== x.fingerprint && x.inDeck; });
  ok(!!moved, '3.5a a finding of the sample keeps its key and changes its figures when the largest holding grows by 60%');
  const st2 = { edits: {}, ticks: {} }; if (moved) st2.edits[moved.key] = E.insights.editOf(moved, vm0.scopeKey, 'The analyst\'s own words on this point.');
  const vm2 = E.insights.page1(r2, st2), got2 = moved && items(vm2).find((x) => x.key === moved.key);
  if (got2) {
    ok(got2.edit && got2.edit.stale, '3.5 after a change of figures the edit is marked: ' + E.insights.words.stale);
    const d2 = E.insights.deckPage1(vm2);
    ok(d2.setAside.some((x) => x.kind === 'stale') && JSON.stringify(d2.sections).indexOf('The analyst\'s own words on this point.') < 0, '3.6 the deck prints the engine\'s text and names the edit set aside');
  } else ok(true, '3.5 the finding is gone after the change; its edit is not shown');
}

/* ---- 3b. evidence in plain words (round 2) ---- */
{
  const vm = E.insights.page1(r0, { edits: {}, ticks: {} });
  const texts = [];
  items(vm).forEach((it) => { const ev = it.evidence; texts.push(it.text, ev.basis);
    ev.figures.forEach((f) => texts.push(f.label, f.value, f.base, f.source, f.asOf)); ev.holdings.forEach((h) => texts.push(h.name, h.plan, h.distributor));
    ev.funds.forEach((f) => texts.push(f.label)); ev.more.forEach((m) => texts.push(m)); });
  const bad = texts.map((t) => E.insights.lintEvidence(String(t))).filter(Boolean);
  ok(bad.length === 0, '3b.1 the shared lint finds no id, test code or "derived by the test" in any evidence text (' + texts.length + ' texts)' + (bad[0] ? ': ' + bad[0] : ''));
  const asOfs = Array.from(new Set([].concat.apply([], items(vm).map((it) => it.evidence.figures.map((f) => f.asOf)))));
  ok(asOfs.length > 0 && asOfs.every((d) => !/2026-12-21|21 Dec 2026/.test(d) && !/^\d{4}-\d{2}-\d{2}$/.test(d)), '3b.2 the "data as of" is the data\'s date in the house format, never the run\'s day (' + asOfs.join(' / ') + ')');
}

/* ---- 3c. the workbook's two CIO sheets (round 2) ---- */
{
  const st = { edits: {}, ticks: {} };
  const it = items(vm0).find((x) => x.kind === 'attention'); st.edits[it.key] = E.insights.editOf(it, vm0.scopeKey, 'Edited for the workbook check.');
  model.cioXlsxOf = () => E.insights.sheets(r0, st, 'Family Level');
  const wbk = E.buildXLSX(model, XLSX);
  const n1 = 'Portfolio Observations', n2 = 'Funds Doing the Same Job';
  ok(wbk.SheetNames.slice(-2).join('|') === n1 + '|' + n2, '3c.1 the workbook ends with the two CIO sheets of the new dashboard (' + wbk.SheetNames.slice(-2).join(', ') + ')');
  const a1 = XLSX.utils.sheet_to_json(wbk.Sheets[n1], { header: 1, raw: true });
  const hidden = (wbk.Sheets[n1]['!cols'] || []).map((c) => !!(c && c.hidden));
  const shown = [].concat.apply([], a1.map((r) => r.filter((_, i) => !hidden[i]))).filter((v) => typeof v === 'string');
  ok(a1[0].indexOf('Data as of') >= 0 && hidden[a1[0].indexOf('Internal ID')] === true, '3c.2 page 1 sheet: plain columns; the internal ids only in a hidden column');
  ok(shown.every((t) => !E.insights.lintEvidence(t)), '3c.3 no id, test code or "derived by the test" in a shown cell (' + shown.length + ' texts)');
  ok(shown.indexOf('Edited for the workbook check.') >= 0, '3c.4 the analyst\'s edit is the text as printed');
  const a2 = XLSX.utils.sheet_to_json(wbk.Sheets[n2], { header: 1, raw: true });
  ok(a2.some((r) => r[0] === 'Funds') && a2.every((r) => !r.some((v) => /\b(rank|score)\b/i.test(String(v)))), '3c.5 page 2 sheet: the funds with their readings, no rank or score');
  model.cioXlsxOf = null;
  ok(E.buildXLSX(model, XLSX).SheetNames.indexOf(n1) < 0, '3c.6 no CIO sheet when the page has not drawn the pages');
}

/* ---- 4. ticks ---- */
{
  const all = items(vm0);
  const byKind = (k) => all.filter((x) => x.kind === k);
  ok(all.filter((x) => x.kind === 'overall' || x.kind === 'attention' || x.kind === 'right').every((x) => x.inDeck), '4.1 the overall view, Needs attention and What is right are in the deck by default');
  ok(byKind('confirm').concat(byKind('nothing')).every((x) => !x.inDeck), '4.2 To confirm and Nothing to report are not (' + byKind('confirm').length + ' and ' + byKind('nothing').length + ' items)');
  const one = all.find((x) => x.inDeck);
  const st = { edits: {}, ticks: {} }; st.ticks[one.key] = false;
  const d = E.insights.deckPage1(E.insights.page1(r0, st));
  ok(JSON.stringify(d.sections).indexOf(JSON.stringify(one.text).slice(1, 60)) < 0, '4.3 an unticked item leaves the deck');
  const conf = byKind('confirm')[0] || byKind('nothing')[0];
  if (conf) { const s2 = { edits: {}, ticks: {} }; s2.ticks[conf.key] = true;
    ok(JSON.stringify(E.insights.deckPage1(E.insights.page1(r0, s2)).sections).indexOf(JSON.stringify(conf.text).slice(1, 60)) > 0, '4.4 a ticked To confirm item enters the deck'); }
}

/* ---- 5. scope ---- */
{
  const cl = model.clients[0].name;
  const sub = E.computeReview(rows.filter((x) => x.client === cl), REF, META);
  const rc = run(sub, 'client:' + cl);
  ok(/^client:cl_[0-9a-f]{12}$/.test(rc.facts.scopeKey), '5.1 a client scope is keyed as the new dashboard keys it (' + rc.facts.scopeKey + ')');
  const tot = (r) => r.facts.holdings.reduce((s, h) => s + (h.valueCr.kind === 'value' ? h.valueCr.v : 0), 0);
  ok(rc.facts.holdings.length === rows.filter((x) => x.client === cl).length && tot(rc) < tot(r0), '5.2 the client page reads that client\'s holdings only (' + rc.facts.holdings.length + ' of ' + r0.facts.holdings.length + ')');
  ok(E.insights.pagesText(rc) !== txt0, '5.3 the client page differs from the family page');
}

/* ---- 6. the page wiring and the deck ---- */
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(/\['Portfolio Update', +\['cio','ips'/.test(html) && /'overlap','cio2','cost'/.test(html), '6.1 page 1 opens Portfolio Update; page 2 follows Overlap');
  ok(html.indexOf("anScope=b.dataset.sc||null; renderAnalytics(); try{ renderCio(); }catch(e){}") > 0, '6.2 the look-through scope switch redraws the CIO pages');
  ok(html.indexOf('CIO_ST={edits:{},ticks:{},evidence:{}}; CIO_RUN=null; CIO_DRAWN=false;   /* CR-0020 (W-206) */') > 0, '6.3 resetFamilyState clears the edits, ticks and run (KI-001)');
  ok(html.indexOf("['renderOverlap',renderOverlap],['renderCio',renderCio],") > 0, '6.4 the pages render in renderAll');
  ok(html.indexOf("function renderObs(){") > 0 && html.indexOf("only.indexOf('obs')!==-1))))) __obsSlides();") > 0, '6.5 the earlier Observations card and its slides stay (W-221: their slides only when picked while page 1 is in the deck)');
  ok(html.indexOf('<details class="card cio-earlier"><summary') > 0 && html.indexOf("No notable threats flagged from the current data.')+\n      '</div></div>'+(__cioUp?'</details>':'');") > 0, '6.5b round 2: the earlier cards sit collapsed under one heading, "Earlier observation cards" (W-235: only when the CIO pages load)');
  ok(html.indexOf('window.__CIO_EVIDENCE_HTML=cioEvidence;') > 0 && (() => { const a = html.indexOf('/* ===== CR-0020 (W-206): the CIO pages'), b = html.indexOf('/* ===== CR-0020 (W-206): end ===== */'); return a > 0 && b > a && !/derived by the test|\.metric\b/.test(html.slice(a, b)); })(), '6.5c round 2: the evidence panel is drawn from the shared view-model; the page\'s CIO code prints no "derived by the test" and no figure id');
}
(async () => {
  const st = { edits: {}, ticks: {} };
  model.cioDeck = { scope: 'Family Level', asOn: model.meta.asOnDate, version: E.insights.version, page1: E.insights.deckPage1(E.insights.page1(r0, st)), page2: E.insights.page2(r0) };
  const buf = await E.buildPPTX(model, Ppt, ['cio', 'ips', 'amc', 'obs', 'overlap', 'cio2']).write({ outputType: 'nodebuffer' });
  const zip = await global.JSZip.loadAsync(buf);
  const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
  const sl = [];
  for (const n of names) { const x = await zip.file(n).async('string'); sl.push({ x, t: (x.match(/<a:t>[^<]*<\/a:t>/g) || []).map((s) => s.slice(5, -6)).join(' ') }); }
  const iCio = sl.findIndex((s) => /^PORTFOLIO OBSERVATIONS( \(1\/\d\))? /.test(s.t)), iIps = sl.findIndex((s) => /^AMC ALLOCATION/.test(s.t));   /* the IPS slide needs the IPS tab, not drawn headless */
  const iOv = sl.findIndex((s) => /^OVERLAP MATRIX/.test(s.t)), iSj = sl.findIndex((s) => /^MUTUAL FUNDS: HOW MANY FUNDS DO THE SAME JOB/.test(s.t));
  ok(iCio >= 0 && iIps > iCio, '6.6 Portfolio Observations is the first slide of Portfolio Update, before the AMC slide, the next of the section here (slide ' + (iCio + 1) + ')');
  ok(iOv >= 0 && iSj === iOv + 1, '6.7 the same-job slide follows the Overlap Matrix (slide ' + (iSj + 1) + ')');
  const pics = (x) => (x.match(/<p:pic>/g) || []).length;
  const plain = sl[sl.findIndex((s) => /^AMC ALLOCATION/.test(s.t))];
  ok(iCio >= 0 && iSj >= 0 && [sl[iCio], sl[iSj]].every((s) => pics(s.x) <= pics(plain.x) - 0 && pics(s.x) <= 1), '6.8 no picture on the CIO slides beyond the house logo');
  ok(iSj >= 0 && /<a:tbl>/.test(sl[iSj].x), '6.9 page 2 is a real table');
  ok(iCio >= 0 && items(vm0).filter((x) => x.inDeck).every((x) => sl[iCio].t.indexOf(x.text.slice(0, 40).replace(/&/g, '&amp;')) >= 0 || sl.slice(iCio, iIps).some((s) => s.t.indexOf(x.text.slice(0, 40).replace(/&/g, '&amp;')) >= 0)), '6.10 every ticked item is on the slides, as editable text');
  ok(sl[iCio] && /Scope: Family Level\. Portfolio as on 30 Sep 2026\./.test(sl[iCio].t), '6.11 the foot band names the scope and the date');
  ok(sl.filter((s) => /^PORTFOLIO OBSERVATIONS — CURRENT PORTFOLIO|^SWOT ANALYSIS/.test(s.t)).length === 3, '6.12 the earlier observation and SWOT slides are still in the deck');
  model.cioDeck = null;
  const b2 = await E.buildPPTX(model, Ppt, ['cio', 'cio2']).write({ outputType: 'nodebuffer' });
  const z2 = await global.JSZip.loadAsync(b2); let none = true;
  for (const n of Object.keys(z2.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) if (/PORTFOLIO OBSERVATIONS|SAME JOB/.test(await z2.file(n).async('string'))) none = false;
  ok(none, '6.13 with no CIO page drawn, the deck has no CIO slide');
  /* ---- 7. W-221: page 2 of the deck: nothing cut without a word, nothing past the foot (review V-203 item 2) ---- */
  {
    const V = JSON.parse(JSON.stringify(E.insights.page2(r0)));
    const LONG = ['Aditya Birla SL CRISIL-IBX Financial Services 3 to 6 Months Debt Index Fund-Reg(G)', 'DSP Nifty Midcap 150 Quality 50 Index Fund-Reg(G)', 'Aditya Birla SL BSE India Infrastructure Index Fund-Reg(G)'];
    V.funds = Array.from({ length: 25 }, (_, i) => ({ key: 'f' + i, label: LONG[i % 3] + ' ' + (i + 1), category: 'Solution Oriented,ETFs,FOFs', value: 'Rs 1.45 Cr', share: '4.1%', reading: 'Persistent underperformer; Overlapping exposure; Sub-scale position' }));
    V.categories = Array.from({ length: 14 }, (_, i) => ({ category: 'Sectoral and Thematic Equity ' + (i + 1), funds: '9', value: 'Rs 6.85 Cr', share: '45.1%' }));
    V.pairs = Array.from({ length: 15 }, (_, i) => ({ a: LONG[i % 3], b: LONG[(i + 1) % 3], overlap: '44%', common: '73' }));
    V.companies = Array.from({ length: 15 }, (_, i) => ({ label: 'HDFC Bank Ltd. ' + (i + 1), funds: '12', value: 'Rs 1.32 Cr' }));
    model.cioDeck = { scope: 'Family Level', asOn: model.meta.asOnDate, version: E.insights.version, page1: E.insights.deckPage1(E.insights.page1(r0, st)), page2: V };
    const b7 = await E.buildPPTX(model, Ppt, ['cio2']).write({ outputType: 'nodebuffer' });
    const z7 = await global.JSZip.loadAsync(b7);
    const n7 = Object.keys(z7.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    const sj = [];
    for (const n of n7) { const x = await z7.file(n).async('string'); if (/MUTUAL FUNDS: HOW MANY FUNDS DO THE SAME JOB/.test(x)) sj.push(x); }
    const all = sj.join('\n'), EMU = 914400;
    ok(V.categories.every((c) => all.indexOf('<a:t>' + c.category + '</a:t>') >= 0) && V.funds.every((f) => all.indexOf('<a:t>' + f.label.replace(/&/g, '&amp;') + '</a:t>') >= 0), '7.1 every category (14) and every fund (25) is on the page-2 slides (' + sj.length + ' slides)');
    let worst = 0;
    sj.forEach((x) => { const re = /<p:graphicFrame>[\s\S]*?<a:off x="\d+" y="(\d+)"\/>[\s\S]*?<\/p:graphicFrame>/g; let m;
      while ((m = re.exec(x))) { const hs = (m[0].match(/<a:tr h="(\d+)"/g) || []).map((t) => +t.match(/\d+/)[0]); if (hs.length) worst = Math.max(worst, (+m[1] + hs.reduce((a, b) => a + b, 0)) / EMU); } });
    ok(worst > 0 && worst <= 6.85 + 1e-6, '7.2 every page-2 table ends above the foot band, its rows at their measured heights (lowest end ' + worst.toFixed(2) + ' in, limit 6.85)');
    ok(/The 6 closest of 15 pairs are shown; every pair is on the screen/.test(all) && /The 6 companies held through the most funds, of 15, are shown/.test(all), '7.3 the closest pairs and the companies print the first six with a line saying how many of how many');
    /* the fixture books' own page 2 */
    const plan = E.insights.deckPage2(E.insights.page2(r0));
    ok(plan && plan.mode === 'page' && plan.slides.every((sl) => sl.bottom <= 6.85 + 1e-9), '7.4 the sample family\'s page 2 fits (' + (plan && plan.slides ? plan.slides.length : 0) + ' slides)');
  }

  /* ---- 8. W-221 (D262): the earlier observation slides leave the default deck when page 1 is in it ---- */
  {
    model.cioDeck = { scope: 'Family Level', asOn: model.meta.asOnDate, version: E.insights.version, page1: E.insights.deckPage1(E.insights.page1(r0, st)), page2: E.insights.page2(r0) };
    const count = async (only) => { const z = await global.JSZip.loadAsync(await E.buildPPTX(model, Ppt, only).write({ outputType: 'nodebuffer' })); let n = 0, foot = '';
      for (const k of Object.keys(z.files).filter((q) => /^ppt\/slides\/slide\d+\.xml$/.test(q))) { const t = ((await z.file(k).async('string')).match(/<a:t>[^<]*<\/a:t>/g) || []).map((q) => q.slice(5, -6)).join(' ');
        if (/^PORTFOLIO OBSERVATIONS — CURRENT PORTFOLIO|^SWOT ANALYSIS/.test(t)) n++; if (/^PORTFOLIO OBSERVATIONS( \(1\/\d\))? /.test(t)) foot = t; }
      return { n, foot }; };
    const full = await count(undefined), picked = await count(['cio', 'obs']), alone = await count('obs'), noObs = await count(['cio', 'amc']);
    ok(full.n === 0 && noObs.n === 0, '8.1 with Portfolio Observations in the deck, the earlier observation and SWOT slides are not in the full deck (' + full.n + ')');
    ok(picked.n === 3 && alone.n === 3, '8.2 the analyst can still add them: picked in the slide list (' + picked.n + ') or from their tab (' + alone.n + ')');
    model.cioDeck = null;
    ok((await count(undefined)).n === 3, '8.3 with no CIO page in the deck, the earlier slides print as before');
    /* ---- 9. W-221: no engine version on a client slide (review V-203 item 3) ---- */
    ok(full.foot !== '' && full.foot.indexOf('insights@') < 0 && full.foot.indexOf('shared insight engine') < 0 && /Scope: Family Level\. Portfolio as on 30 Sep 2026\. An edited item is the analyst/.test(full.foot), '9.1 the foot of page 1 names the scope and the date, no engine version');
  }

  /* ---- 10. W-221: an insight engine that cannot load leaves every other part of the page as it is (review V-203 item 5) ---- */
  {
    const probe = path.join(ROOT, 'tools', 'cio-load-probe.js');
    const a = spawnSync(process.execPath, [probe], { encoding: 'utf8', cwd: ROOT, timeout: 600000 });
    const b = spawnSync(process.execPath, [probe, '--no-text-encoder'], { encoding: 'utf8', cwd: ROOT, timeout: 600000 });
    const ja = JSON.parse((a.stdout || '').trim().split('\n').pop() || '{}'), jb = JSON.parse((b.stdout || '').trim().split('\n').pop() || '{}');
    ok(ja.version && /\+legacy@/.test(ja.version) && ja.runOk === true, '10.1 the probe loads the engine as the browser does (' + ja.version + ')');
    ok(jb.version === 'unavailable' && /could not load in this browser/.test(String(jb.why)) && jb.keys === ja.keys, '10.2 without a built-in the engine uses (TextEncoder), ENGINE.insights is a named gap and ENGINE keeps every other name (' + jb.why + ')');
    ok(jb.model && jb.model === ja.model && jb.deck === ja.deck && jb.book === ja.book, '10.3 the model, the deck without the CIO slides and the workbook are byte for byte the same (model ' + String(ja.model).slice(0, 12) + ', deck ' + String(ja.deck).slice(0, 12) + ', workbook ' + String(ja.book).slice(0, 12) + ')');
    /* W-235 (review V-203 recheck): the page run whole with an engine that cannot load */
    const wa = ja.whole || {}, wf = jb.whole || {};
    ok(/The CIO pages could not be loaded: the insight engine could not load in this browser/.test(String(wf.cio)) && !/as-on date/.test(String(wf.cio)) && wf.cio2 === '', '10.4 the CIO tab says the pages could not be loaded, never that the review has no as-on date (' + String(wf.cio).split('\n').pop() + ')');
    const ids = Object.keys(wa.screen || {}), same = ids.filter((id) => wa.screen[id] === (wf.screen || {})[id]), differ = ids.filter((id) => same.indexOf(id) < 0).sort();
    ok(ids.length > 20 && differ.join(',') === 's-cio,s-cio2,s-obs', '10.5 every other element the page draws is the same as with the engine loaded; s-obs differs only because the earlier cards are not collapsed without the CIO pages (' + same.length + ' of ' + ids.length + ' equal: ' + differ.join(', ') + ')');
    ok(wf.cioSlides === 0 && wa.cioSlides > 0 && wf.earlierSlides === 3 && wa.earlierSlides === 0 && wf.sheets === wa.sheets - 2 && wf.errors.length === 0, '10.6 without the engine the default deck has no CIO slide and keeps the earlier observation slides, and the workbook has no CIO sheet (' + wf.fullSlides + ' slides, ' + wf.sheets + ' sheets; with the engine ' + wa.cioSlides + ' CIO slides, ' + wa.earlierSlides + ' earlier ones, ' + wa.sheets + ' sheets); no error is logged');
    /* ---- 11. W-235 (KI-001, headless): family isolation on the two CIO tabs ---- */
    const iso = wa.isolation || {};
    ok(iso.run && iso.items > 0 && iso.aHasEdit, '11.1 precondition: family A\'s pages are drawn (' + iso.items + ' items) and an edit and a tick are set');
    ok(iso.bItems > 0 && iso.leaks.length === 0 && !iso.bEdit && iso.bState.edits === 0 && iso.bState.ticks === 0, '11.2 family B\'s CIO tabs, deck content and sheets carry no name of family A and no edit or tick of it (' + iso.bItems + ' items' + (iso.leaks.length ? '; leaks: ' + iso.leaks.join(', ') : '') + ')');
  }
  {
    const others = (cl) => Array.from(new Set(rows.filter((x) => x.client !== cl).map((x) => String(x.name)))).filter((n) => rows.every((x) => x.client !== cl || String(x.name) !== n));
    const bad = [];
    model.clients.forEach((c) => {
      const sub = E.computeReview(rows.filter((x) => x.client === c.name), REF, META);
      const rc = run(sub, 'client:' + c.name, REF);
      const t = E.insights.pagesText(rc) + JSON.stringify(E.insights.page2(rc));
      others(c.name).forEach((n) => { const short = n.replace(/[-(].*$/, '').trim(); if (t.indexOf(n) >= 0) bad.push(c.name + ': ' + n); else if (short.length > 12 && t.indexOf(short) >= 0) bad.push(c.name + ': ' + short); });
    });
    ok(model.clients.length >= 2 && bad.length === 0, '11.3 each client\'s pages name no fund that only another client holds (' + model.clients.length + ' clients)' + (bad.length ? ': ' + bad.slice(0, 3).join('; ') : ''));
  }

  console.log(fail ? fail + ' check(s) FAILED' : 'all checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
