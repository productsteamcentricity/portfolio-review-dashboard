#!/usr/bin/env node
// covers: U-13 U-25 W-2 (the transactions (IRR) slot of section 1 and the returns of section 4, M3a wiring, NB-03)
// irr-slot.cdp.mjs: the IRR slot of section 1 and the scope picker of section 4 in a real browser (headless Edge or
// Chrome), driven with real keys through tests/browser/lib/cdp.mjs, as overview.cdp.mjs is. Local only, not part of
// CI. Synthetic files only (syn-standard from tests/fixtures/make-books.ts, irr-matched from
// tests/fixtures/make-irr-files.ts), written to a temporary folder and deleted at the end; nothing leaves this machine.
//
//   npm run build && node tests/browser/irr-slot.cdp.mjs [--served | --file | --url <url>] [--port 8162]
//                                                        [--browser <exe>] [--json <file>]
//
// Without a mode it runs served by scripts/serve.mjs (http://127.0.0.1:<port>/next/; port 8162 by default, used by no
// other script); --file opens app/dist/index.html from disk, --url one address (the Pages preview after a deploy).
//
// Checks:
//   1. the page loads under its CSP with no violation, console error or exception, and requests nothing but itself;
//   2. before a base file the IRR slot waits: "Waiting for the base file", its input disabled, the reason shown, and
//      its Accept not available;
//   3. syn-standard picked and accepted with the keyboard (the base slot reads "Accepted"); the IRR slot is then open;
//   4. irr-matched picked: "Read, waiting for Accept", its import notes with the notice "Issues in the transactions
//      (IRR) file do not block the workbook download yet." (MOD-04 condition 2); accepted with the keyboard: "Accepted",
//      the notice still shown, and the IRR file in the source register;
//   5. section 4: the scope picker lists the family, both clients and both advisers (irr-matched carries the base
//      book's distributor names); the family's fund XIRR is a figure; picking "Adviser: Centricity" shows its fund
//      XIRR "7.76%" (worked by hand in tests/unit/engine/review-returns.test.ts: A's Bluechip alone, -10,000 on 1 Apr
//      2023, -5,000 on 1 Apr 2024, +17,000 on 31 Mar 2025, r = 7.7634%) and its tree holds the Bluechip instrument; the
//      family's partial benchmark coverage and the dates line (Gate B R2 and R3) are shown;
//   5g. W-53b: section 3 on the sweep book: every scope's PERF observations and PERF rules not fired are the view-model's
//      (W-60: DIV-08 and DIV-09 too, on the index-fund proxies of the embedded blocks; step 5 compares every rule's cards)
//   5h. W-60b: family-a: a FIRED DIV-08 card on the page (fund, figure, category index, proxy and date; the default lines on the
//      card only, never in the editor's prefill)
//      strings; the family shows a PERF-06 card, "wording awaiting the owner" on no PERF-06 card (W-82);
//   6. no CSP violation, console error or exception at the end, and no request but the page (and blob or data URLs).
// M4b V3 (W-29): section 4 has one scope picker (#analytics-scope) for the look-through and the returns. Step 3 also checks
// that section 4 opens with the base file alone (the picker and the equity look-through, the returns' own "nothing yet"
// sentence); step 5 picks every scope and checks that each equity figure on screen is the view-model's string, the
// view-model computed in Node on the same file and the committed blocks (tests/helpers/node-wiring.ts).
// M4b V4 (W-32): step 5b also checks the debt look-through of every scope: the exposure, yield and duration, every row of the
// bucket, rating, sector and issuer tables (the folded issuers too), the lines from the debt look-through to the allocation's
// Debt and cash, and the dates line (the MF Monitor's own date for yield and duration, none lent to the debt block).
// M4b V5 (W-33): step 5b also checks the overlap of every scope: every matrix cell and the counts are the view-model's strings
// (every fund ticked, threshold 0). Step 5d, on the sweep book's family (over 200 funds): the threshold at 45%, a fund
// unticked and a quick-select chip each give the view-model's pairs and counts; the matrix scrolls inside its own box and the
// page has no sideways scroll.
// M4b V6 (W-37): step 5e picks every scope of syn-standard in section 2's own picker (#amc-scope-picker) and checks the fund
// houses: the scope, the cap sentence, the "exact share" default sentence on the family only, every house row, the line "AMC
// not given" and the total the view-model's strings (views/amc.ts buildAmcVM in Node), and no cap verdict on a client's or an
// adviser's scope. Step 5f checks the sweep book's family and one of its clients the same way (the previous family's houses gone).
// The pairs list at 45% on the sweep family is capped (W-37 Part 1): its drawn rows equal the view-model's.
// W-39: step 5e also asserts that section 2 never scrolls the page sideways (review V-32 F5), on every scope, and that the
// note on what lies outside the book is the view-model's; step 5b also checks, on every scope, the top three sectors (the
// engine's sectorTop3, the catch-all lines never ranked), the sentences naming the lines left out of the ranking, and the
// overlap's data-date sentence (the funds with no date named); step 5d's 207-fund matrix now carries the hidden "n companies
// in common" of every non-zero cell, and the page still has no sideways scroll.
// A28 (M5): step 3c opens section 3 with the base file alone (as-on 30 Sep 2026): Portfolio Review Only on, With Rebalancing
// disabled with its three checks named; every scope picked in the same picker, and each observation's parts, its data-quality
// status, the group headings and each rule not fired on screen are the view-model's strings (views/observations-vm.ts, in
// Node on the same file); then an observation's text is edited with the keyboard (the edited text and its lint findings
// shown, the generated parts kept) and taken back. W-48b: no SWOT block; on a client's or an advisor's scope the family-only
// rules are listed under "Not tested on this scope", never among the rules not fired; each editor's label names its rule;
// an edited text with a 400-character unbroken word does not widen the page.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { sleep, findBrowser, launch, openPage } from './lib/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'app', 'dist', 'index.html');
const NOTICE = 'Issues in the transactions (IRR) file do not block the workbook download yet.'; // views/returns.ts IRR_ISSUES_NOTICE

// ---------------------------------------------------------------------------------------------------------------
// Page probes (evaluated in the page; the CDP evaluation itself is not subject to the page's CSP)

const READY = `document.getElementById('app')?.dataset.ready === 'true'`;
const VIOLATIONS = `(window.__cspv || []).slice()`;
const FOCUS = (selector) => `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.focus(); return document.activeElement === el; })()`;
const TAB_CENTRE = (id) => `(() => {
  const r = document.querySelector('nav a[data-section="${id}"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`;
const HEADING = `document.querySelector('#app h2')?.id ?? null`;
const SET_DATE = (iso) => `(() => {
  const el = document.getElementById('as-on-date');
  el.value = ${JSON.stringify(iso)};
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return el.value;
})()`;

// The base-file slot's chip.
const BASE_CHIP = `document.querySelector('#group-base-file .chip')?.textContent ?? null`;
// The IRR slot: chip, input state, the waiting reason, Accept, status line, import notes, the source register.
const IRR = `(() => {
  const g = document.getElementById('group-irr-file');
  const input = document.getElementById('irr-file-input');
  const text = (id) => document.getElementById(id)?.textContent.replace(/\\s+/g, ' ').trim() ?? null;
  return {
    found: Boolean(g && input),
    chip: g?.querySelector('.chip')?.textContent ?? null,
    disabled: input ? input.disabled : null,
    waiting: text('irr-file-disabled'),
    acceptUnavailable: document.getElementById('accept-irr-file')?.getAttribute('aria-disabled') === 'true',
    reason: text('accept-irr-reason'),
    status: text('irr-file-status'),
    notes: text('irr-import-notes'),
    register: [...document.querySelectorAll('#source-register tbody tr')].map((tr) => tr.textContent.replace(/\\s+/g, ' ').trim()),
  };
})()`;
// Section 4: the scope picker's options and choice, the headline figures, the tree's instrument rows.
const RETURNS = `(() => {
  const sel = document.getElementById('analytics-scope');
  const text = (id) => document.getElementById(id)?.textContent.replace(/\\s+/g, ' ').trim() ?? null;
  return {
    found: Boolean(sel),
    options: sel ? [...sel.options].map((o) => o.textContent.trim()) : [],
    chosen: sel ? sel.options[sel.selectedIndex]?.textContent.trim() ?? null : null,
    fund: text('returns-fund'),
    bench: text('returns-bench'),
    flows: text('returns-flows'),
    coverage: text('returns-bench-coverage'),
    dates: text('returns-dates'),
    tree: [...document.querySelectorAll('#irr-tree tbody tr')].map((tr) => tr.textContent.replace(/\\s+/g, ' ').trim()),
    empty: document.querySelector('#app .empty-lead')?.textContent ?? null,
  };
})()`;
// The equity look-through on screen: the exposure, and the text of every element carrying a view-model key.
const LOOKTHROUGH = `(() => {
  const text = (el) => el.textContent.replace(/\\s+/g, ' ').trim();
  const keyed = {};
  for (const el of document.querySelectorAll('#app [data-key]')) keyed[el.getAttribute('data-key')] = text(el);
  return {
    exposure: document.getElementById('lt-equity-exposure') ? text(document.getElementById('lt-equity-exposure')) : null,
    coverage: document.getElementById('lt-equity-coverage') ? text(document.getElementById('lt-equity-coverage')) : null,
    returnsEmpty: document.getElementById('returns-empty') ? text(document.getElementById('returns-empty')) : null,
    none: (document.getElementById('app')?.textContent ?? '').includes('No holding is left out.'),
    mixCoverage: document.getElementById('lt-equity-mix-coverage') ? text(document.getElementById('lt-equity-mix-coverage')) : null,
    mixBasis: document.getElementById('lt-equity-mix-basis') ? text(document.getElementById('lt-equity-mix-basis')) : null,
    debtAsOf: document.getElementById('lt-debt-asof') ? text(document.getElementById('lt-debt-asof')) : null,
    debtExposure: document.getElementById('lt-debt-exposure') ? text(document.getElementById('lt-debt-exposure')) : null,
    overlapScope: document.getElementById('overlap-scope') ? text(document.getElementById('overlap-scope')) : null,
    overlapCounts: document.getElementById('overlap-counts') ? text(document.getElementById('overlap-counts')) : null,
    /* W-39 */
    top3: document.getElementById('lt-equity-top3') ? text(document.getElementById('lt-equity-top3')) : null,
    sectorsNotRanked: document.getElementById('lt-equity-sectors-not-ranked') ? text(document.getElementById('lt-equity-sectors-not-ranked')) : null,
    companiesNotRanked: document.getElementById('lt-equity-companies-not-ranked') ? text(document.getElementById('lt-equity-companies-not-ranked')) : null,
    overlapAsOf: document.getElementById('overlap-asof') ? text(document.getElementById('overlap-asof')) : null,
    keyed,
  };
})()`;
// W-37: the fund houses of section 2: the scope, the sentences, and the text of every row carrying a view-model key.
const AMC = `(() => {
  const text = (id) => { const el = document.getElementById(id); return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null; };
  const keyed = {};
  for (const el of document.querySelectorAll('#group-amc [data-key]')) keyed[el.getAttribute('data-key')] = el.textContent.replace(/\\s+/g, ' ').trim();
  /* W-39: the outside note, and whether the page scrolls sideways (review V-32 F5) */
  const d = document.documentElement;
  return { scope: text('amc-scope'), cap: text('amc-cap'), exact: text('amc-exact'), table: text('amc-table'), outsideNote: text('amc-note-outside-book'), pageWide: d.scrollWidth > d.clientWidth, keyed };
})()`;
// A28: section 3: the mode radios, the refusal, the group headings, every keyed element's text.
const OBS = `(() => {
  const text = (el) => el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
  const keyed = {};
  for (const el of document.querySelectorAll('#app [data-key]')) keyed[el.getAttribute('data-key')] = text(el);
  const radio = (m) => { const r = document.getElementById('review-mode-' + m); return r ? { checked: r.checked, disabled: r.disabled } : null; };
  return {
    ro: radio('RO'), rb: radio('RB'), refusal: text(document.getElementById('review-mode-refusal')),
    headings: [...document.querySelectorAll('.obs-group h4')].map(text), lead: text(document.getElementById('observations-lead')),
    keyed, edited: text(document.getElementById('obs-edited-risk-1')), editLint: text(document.getElementById('obs-edit-lint-risk-1')),
    swot: Boolean(document.getElementById('group-swot')) || /None identified/.test(document.getElementById('app')?.textContent ?? ''),
    summary: text(document.querySelector('#obs-card-risk-1 summary')),
    pageWide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
})()`;
const SET_EDIT = (n, value) => `(() => {
  const d = document.querySelector('#obs-card-${n} details');
  const t = document.getElementById('obs-text-${n}');
  if (!d || !t) return false;
  d.open = true;
  t.value = ${JSON.stringify(value)};
  return true;
})()`;

/** A28: section 3's view-model of every scope of a base file, computed in Node as the page computes it (as-on 30 Sep 2026). */
async function expectedObservations(bytes, fileName) {
  const { nodeWiring } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'node-wiring.ts')).href);
  const { memoryPrefs } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sample-review.ts')).href);
  const { createStore } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'ui', 'store.ts')).href);
  const { ymdToDay } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'engine', 'dates.ts')).href);
  const { scopeOptions } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'views', 'scope-options.ts')).href);
  const { compositionFor, indexStateOf, observationsVM, rebalancingRefusal } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'views', 'observations-vm.ts')).href);
  const { FILE_BLOCK_TEXT } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'node-wiring.ts')).href);
  const { pageIndexProxies } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'data', 'index-proxy-sources.ts')).href);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName, bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  const st = store.get();
  const scopes = scopeOptions(st.lookthrough.result, null, st.review.clients).map((o) => {
    // W-53b: the section's own call, with the store's performance tables and the review's holdings; W-60: and the page's
    // index-fund proxies, chosen from the committed blocks the page embeds
    const vm = observationsVM(compositionFor(st.lookthrough, o.key, 'RO', '2026-09-30', { performance: st.performance, holdings: st.review.holdings }, indexStateOf(pageIndexProxies(FILE_BLOCK_TEXT), st.review.holdings)).composition, {});
    return {
      label: o.label, headings: vm.groups.map((g) => g.heading),
      cards: vm.groups.flatMap((g) => g.items).map((c) => ({ key: c.key, ruleId: c.ruleId, severity: c.severity, parts: c.parts.map((p) => p.text), status: `Data quality: ${c.status}.` })),
      notFired: vm.notFired.map((n) => ({ key: `not-fired:${n.ruleId}`, text: n.line })),
      notTested: vm.notTested.map((n) => ({ key: `not-tested:${n.ruleId}`, text: n.line, notFiredKey: `not-fired:${n.ruleId}` })),
      firstCard: vm.groups[0]?.items[0] ? { ruleId: vm.groups[0].items[0].ruleId, subject: vm.groups[0].items[0].subject } : null,
    };
  });
  return { scopes, refusal: rebalancingRefusal({ kind: 'empty' }, null, false, 'crore').map((r) => `${r.check}: ${r.reason}`) };
}

// Chooses the option with this text in the scope picker, as the select's change event reports a choice.
const CHOOSE_SCOPE = (label, id = 'analytics-scope') => `(() => {
  const sel = document.getElementById(${JSON.stringify(id)});
  const o = sel ? [...sel.options].find((x) => x.textContent.trim() === ${JSON.stringify(label)}) : null;
  if (!o) return false;
  sel.focus();
  sel.value = o.value;
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`;

// ---------------------------------------------------------------------------------------------------------------

/** The equity view-model strings of every scope of syn-standard, computed in Node as the page computes them. */
async function expectedLookthrough(bytes, fileName) {
  const { nodeWiring } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'node-wiring.ts')).href);
  const { memoryPrefs } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sample-review.ts')).href);
  const { createStore } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'ui', 'store.ts')).href);
  const { equityVM, allocationVM, debtVM } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'views', 'lookthrough.ts')).href);
  const { asOnOf } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'data', 'refdata.ts')).href);
  const { buildAmcVM } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'views', 'amc.ts')).href);
  const { FILE_BLOCK_TEXT } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'node-wiring.ts')).href);
  /* W-32: no monitor is uploaded here, so the yield and the duration carry the embedded MF Monitor block's date */
  const mfAsOn = asOnOf('MF_PERF', FILE_BLOCK_TEXT);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName, bytes });
  store.dispatch({ type: 'accept' });
  const st = store.get();
  /* W-33: the overlap view-model of a scope for a choice, as section 4 builds it */
  const { overlapOf } = await overlapTools();
  const names = new Map(st.review.holdings.map((h) => [h.id, h.instrumentName]));
  const o = { unit: st.review.displayUnit, holdingLabel: (id) => names.get(id) ?? 'Holding without a name' };
  return st.lookthrough.result.scopes.map((sc) => {
    const vm = equityVM(sc, o);
    const al = allocationVM(sc, o);
    const lo = al.leftOut;
    const d = debtVM(sc, { ...o, mfAsOn });
    const tab = (t) => [...t.rows, ...(t.total ? [t.total] : []), ...t.foldedRows];
    const debtRows = [...tab(d.buckets), ...d.bucketsOfCredit, ...tab(d.ratingGroups), ...tab(d.ratings), ...tab(d.sectors), ...tab(d.issuers)];
    const rows = [...vm.marketCap.rows, ...vm.sectors.rows, ...vm.companies.rows, ...al.rows, al.total,
      /* W-29b (B1): every holding behind "Not looked through", the holdings together, the unexplained part and the line */
      ...[...lo.byDesign, ...lo.noData].map((x) => ({ key: x.cr.key, cr: x.cr, pct: x.pct })),
      ...(lo.leftOutTotal ? [lo.leftOutTotal] : []), ...(lo.unexplained ? [lo.unexplained.row] : []), ...(lo.none === null ? [lo.line] : [])];
    return {
      label: sc.basis.scope.kind === 'family' ? 'Family' : `${sc.basis.scope.kind === 'client' ? 'Client' : 'Adviser'}: ${sc.basis.label}`,
      exposure: vm.exposure.display.text, coverage: vm.coverage.text, none: lo.none !== null, mixBasis: vm.mix.text,
      /* W-39: the top three sectors (the engine's sectorTop3) and the lines left out of the ranking */
      top3: `${vm.topThreeLabel}: ${vm.topThreeSectors.display.text}`, top3Engine: sc.equity.sectorTop3.pct.kind === 'value' ? sc.equity.sectorTop3.pct.v : null,
      top3Vm: vm.topThreeSectors.value.kind === 'value' ? vm.topThreeSectors.value.v : null,
      sectorsNotRanked: vm.sectorsNotRanked, companiesNotRanked: vm.companiesNotRanked,
      ledger: Object.fromEntries(vm.effective.map((r) => [r.pct.key, r.pct.display.text])),
      rows: [...rows, ...debtRows].map((r) => ({ key: r.key, cr: r.cr.display.text, pct: r.pct.display.text })),
      debt: {
        asOn: d.asOn, exposure: d.exposure.display.text,
        ledger: Object.fromEntries([d.exposure, d.ytm.figure, d.modifiedDuration.figure].map((f) => [f.key, f.display.text])),
        lines: d.vsAllocation.lines.map((l) => ({ key: l.key, cr: l.cr.display.text })),
      },
      /* W-37: the fund houses of the scope, as section 2 builds them */
      amc: (() => {
        const a = buildAmcVM({ amc: sc.amc, holdings: st.review.holdings, unit: st.review.displayUnit });
        return { cap: a.capSentence, tested: a.cap.tested, outsideNote: a.notes.find((n) => n.id === 'outside-book')?.text ?? null, rows: [...a.rows, ...(a.total ? [a.total] : [])].map((r) => ({ key: r.key, name: r.name, cr: r.cr.display.text, pct: r.pct.display.text, capText: r.capText })) };
      })(),
      overlap: (() => {
        const ov = overlapOf(sc.overlap, st.review.holdings, st.review.displayUnit, null, 0);
        return { counts: ov.counts, asOn: ov.vm.asOn, cells: ov.cells, notCovered: ov.notCovered, scope: sc.overlap, holdings: st.review.holdings, unit: st.review.displayUnit };
      })(),
    };
  });
}

/** W-33: the overlap view-model of one choice, and what the screen prints of it (the counts line, each cell, each pair row). */
async function overlapTools() {
  const { selectOverlap } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'engine', 'overlap.ts')).href);
  const { buildOverlapVM } = await import(pathToFileURL(path.join(ROOT, 'app', 'src', 'views', 'overlap.ts')).href);
  const { loadTsx } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'render-tsx.ts')).href);
  const { overlapCountText } = await loadTsx(path.join(ROOT, 'app', 'src', 'ui', 'components', 'overlap-controls.tsx'));
  const overlapOf = (result, holdings, unit, selected, thresholdPct) => {
    const vm = buildOverlapVM({ result, holdings, unit, selection: selectOverlap(result, { selected: selected ?? result.funds.map((f) => f.index), thresholdPct }) });
    return {
      vm, counts: overlapCountText(vm),
      cells: vm.matrix.cells.flat().map((c) => [c.key, c.text]),
      pairs: vm.pairs.map((p) => [p.key, p.figure.display.text]),
      notCovered: vm.notCovered.map((x) => x.key),
    };
  };
  return { overlapOf };
}

async function writeFixtures(dir) {
  const { syntheticFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { irrFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-irr-files.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const xlsx = loadSheetJS();
  fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [id, all] of [['syn-standard', syntheticFixtures(xlsx)], ['irr-matched', irrFixtures(xlsx)]]) {
    const f = all.find((x) => x.id === id);
    if (!f) throw new Error(`no fixture ${id}`);
    files[id] = path.join(dir, `${id}.xlsx`);
    fs.writeFileSync(files[id], f.bytes);
    if (id === 'syn-standard') files.lookthrough = await expectedLookthrough(f.bytes, 'syn-standard.xlsx');
    if (id === 'syn-standard') files.observations = await expectedObservations(f.bytes, 'syn-standard.xlsx'); // A28
  }
  // M4b V3 (W-29): the look-through sweep book (real scheme names of the public reference data, synthetic clients)
  const { sweepBook } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'lookthrough.ts')).href);
  const { bookBytes } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const sweep = bookBytes(xlsx, sweepBook());
  files['lt-sweep'] = path.join(dir, 'lt-sweep.xlsx');
  fs.writeFileSync(files['lt-sweep'], sweep);
  files.sweepLookthrough = await expectedLookthrough(sweep, 'lt-sweep.xlsx');
  files.sweepObservations = await expectedObservations(sweep, 'lt-sweep.xlsx'); // W-53b
  // W-60b C1: family-a fires DIV-08 on the embedded index-fund proxies (a large-cap fund against the Nifty 100)
  const { fixtureById } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'node-wiring.ts')).href);
  const famA = fixtureById('family-a').bytes;
  files['family-a'] = path.join(dir, 'family-a.xlsx');
  fs.writeFileSync(files['family-a'], famA);
  files.familyAObservations = await expectedObservations(famA, 'family-a.xlsx');
  return files;
}

async function main(argv) {
  const opt = { port: 8162, json: null, browser: null, modes: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port') opt.port = Number(argv[++i]);
    else if (argv[i] === '--json') opt.json = argv[++i];
    else if (argv[i] === '--browser') opt.browser = argv[++i];
    else if (argv[i] === '--served') opt.modes.push('served');
    else if (argv[i] === '--file') opt.modes.push('file');
    else if (argv[i] === '--url') opt.modes.push(`url:${argv[++i]}`);
  }
  if (opt.modes.length === 0) opt.modes = ['served'];
  if (opt.modes.some((m) => !m.startsWith('url:')) && !fs.existsSync(DIST)) throw new Error('app/dist/index.html not found: run npm run build first');
  const exe = findBrowser(opt.browser);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'prd-irr-slot-'));
  const results = [];
  const expect = (name, ok, detail) => {
    results.push({ name, ok: Boolean(ok), detail });
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  };
  let server = null;
  if (opt.modes.includes('served')) {
    const { createServer } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'serve.mjs')).href);
    server = createServer(opt.port);
    await new Promise((r) => server.listen(opt.port, '127.0.0.1', r));
  }
  let browser = null;
  try {
    const files = await writeFixtures(path.join(work, 'files'));
    console.log(`browser: ${exe}`);
    browser = await launch(exe, path.join(work, 'profile'));
    for (const m of opt.modes) {
      const mode = m === 'served' ? { name: 'served', url: `http://127.0.0.1:${opt.port}/next/` }
        : m === 'file' ? { name: 'from disk', url: pathToFileURL(DIST).href }
          : { name: 'url', url: m.slice(4) };
      await runMode({ browser, mode, files, expect });
    }
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
    await sleep(500);
    try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\nirr-slot.cdp: ${results.length - failed.length} of ${results.length} passed`);
  if (opt.json) fs.writeFileSync(opt.json, `${JSON.stringify({ browser: path.basename(exe), results }, null, 2)}\n`);
  return failed.length ? 1 : 0;
}

async function runMode({ browser, mode, files, expect }) {
  console.log(`\n=== ${mode.name}: ${mode.url} ===`);
  const page = await openPage(browser.cdp);
  await page.viewport(1440, 900);
  await page.navigate(mode.url);
  await page.waitFor(READY);
  const tab = async (id) => {
    await page.click(await page.eval(TAB_CENTRE(id)));
    await page.waitFor(`(${HEADING}) === '${id}-title'`, 5000);
  };
  const clean = async () => {
    const v = await page.eval(VIOLATIONS);
    return { ok: v.length === 0 && page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0,
      detail: { violations: v, console: page.console, exceptions: page.exceptions, log: page.log } };
  };

  // 1. Load
  const load = await page.eval(`({ ready: ${READY}, cspFirst: document.head.firstElementChild?.getAttribute('http-equiv') === 'Content-Security-Policy' })`);
  expect('the page loads under its CSP (the CSP first in <head>, the app ready)', load.ready && load.cspFirst, load);
  const c1 = await clean();
  expect('no CSP violation, console error or exception on load', c1.ok, c1.detail);
  const loadRequests = page.requests.filter((u) => !/^(?:data|blob):/.test(u));
  expect('the page requested nothing but itself', loadRequests.length === 1 && loadRequests[0] === mode.url, page.requests);

  // 2. The IRR slot before a base file
  const s0 = await page.eval(IRR);
  expect('before a base file the IRR slot waits: "Waiting for the base file", its input disabled, the reason shown, Accept not available',
    s0.found && s0.chip === 'Waiting for the base file' && s0.disabled === true && /^Accept a base file first/.test(s0.waiting ?? '')
      && s0.acceptUnavailable && s0.notes === null, s0);

  // 3. The base file: pick, accept with the keyboard, then the as-on date
  await page.eval(FOCUS('#base-file-input'));
  await page.setFiles('#base-file-input', [files['syn-standard']]);
  await page.waitFor(`(() => { const s = document.getElementById('base-file-status'); const c = document.querySelector('#group-base-file .chip'); return Boolean(s && s.textContent.includes('syn-standard.xlsx') && c && c.textContent !== 'No file'); })()`, 20000);
  await sleep(400);
  await page.eval(FOCUS('#accept-file'));
  await page.press('Enter');
  const baseChip = await page.waitFor(`(${BASE_CHIP}) === 'Accepted' && (${BASE_CHIP})`, 10000);
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(300);
  const s1 = await page.eval(IRR);
  expect('syn-standard accepted: the base slot reads "Accepted" and the IRR slot is open ("No file", its input enabled)',
    baseChip === 'Accepted' && s1.chip === 'No file' && s1.disabled === false && s1.waiting === null, { baseChip, irr: s1 });
  // 3b. M4b V3 (W-29): section 4 opens with the base file alone
  await tab('analytics');
  await page.waitFor(`Boolean(document.getElementById('analytics-scope'))`, 10000);
  const l0 = await page.eval(LOOKTHROUGH);
  expect('section 4 opens with the base file alone: the picker, the equity look-through of the family, the own "nothing yet" sentence of the returns',
    (l0.exposure ?? '').startsWith(files.lookthrough[0].exposure) && l0.returnsEmpty === 'Nothing to show yet: upload and accept a base file and a transactions (IRR) file in section 1.', l0);
  // 3c. A28 (M5): section 3, every scope; the mode selector; an edit with the keyboard
  await tab('observations');
  await page.waitFor(`Boolean(document.getElementById('review-mode-RO'))`, 10000);
  const o0 = await page.eval(OBS);
  expect('section 3: Portfolio Review Only on; With Rebalancing disabled, its three checks named as the view-model gives them',
    o0.ro?.checked === true && o0.rb?.checked === false && o0.rb?.disabled === true && files.observations.refusal.every((r) => (o0.refusal ?? '').includes(r)), o0.refusal);
  for (const want of files.observations.scopes) {
    const picked = await page.eval(CHOOSE_SCOPE(want.label));
    await sleep(400);
    const got = await page.eval(OBS);
    const bad = [];
    if (JSON.stringify(got.headings.filter((x) => x !== 'Qualifiers')) !== JSON.stringify(want.headings)) bad.push({ headings: got.headings, want: want.headings });
    for (const c of want.cards) {
      const t = got.keyed[c.key] ?? '';
      for (const p of [...c.parts, c.status]) if (!t.includes(p)) bad.push({ k: c.key, got: t, want: p });
    }
    for (const n of want.notFired) if (!(got.keyed[n.key] ?? '').startsWith(n.text)) bad.push({ k: n.key, got: got.keyed[n.key], want: n.text });
    for (const n of want.notTested) {
      if (got.keyed[n.key] !== n.text) bad.push({ k: n.key, got: got.keyed[n.key], want: n.text });
      if (n.notFiredKey in got.keyed) bad.push({ k: n.notFiredKey, shownAsNotFired: got.keyed[n.notFiredKey] });
    }
    if (got.swot) bad.push({ swot: 'a SWOT block or a "None identified" line is on screen' });
    if (want.firstCard && got.summary !== `Edit the text of ${want.firstCard.ruleId}${want.firstCard.subject ? `, ${want.firstCard.subject}` : ''}`) bad.push({ summary: got.summary, want: want.firstCard });
    expect(`section 3, "${want.label}" picked: ${want.cards.length} observations (parts and data-quality status), the headings, ${want.notFired.length} rules not fired and ${want.notTested.length} not tested on this scope are the view-model's strings; no SWOT; the editor names its rule`,
      picked && bad.length === 0, bad.slice(0, 5));
  }
  await page.eval(CHOOSE_SCOPE(files.observations.scopes[0].label));
  await sleep(400);
  const obsFam = files.observations.scopes[0];
  expect('section 3, the family: at least one observation to edit', obsFam.cards.length > 0, obsFam.cards.length);
  expect('section 3: a client or an advisor scope lists at least one rule as "not tested on this scope"',
    files.observations.scopes.slice(1).some((x) => x.notTested.length > 0), files.observations.scopes.map((x) => x.notTested.length));
  if (obsFam.cards.length > 0) {
    const wording = `An analyst wording — with a dash. ${'X'.repeat(400)}`;
    await page.eval(SET_EDIT('risk-1', wording));
    await page.eval(FOCUS('#obs-save-risk-1'));
    await page.press('Enter');
    await sleep(400);
    const e1 = await page.eval(OBS);
    expect('an edit saved with the keyboard: the edited text and its lint finding shown, the generated parts kept; a 400-character word does not widen the page',
      e1.pageWide === false && e1.edited === wording && (e1.editLint ?? '').startsWith('D-029 dash:') && obsFam.cards[0].parts.every((p) => (e1.keyed[obsFam.cards[0].key] ?? '').includes(p)), e1);
    await page.eval(FOCUS('#obs-revert-risk-1'));
    await page.press('Enter');
    await sleep(400);
    const e2 = await page.eval(OBS);
    expect('"Back to the generated text" removes the edit', e2.edited === null, e2.edited);
  }
  await tab('uploads');

  // 4. The IRR file: pick, the notes and the notice, accept with the keyboard
  await page.eval(FOCUS('#irr-file-input'));
  await page.setFiles('#irr-file-input', [files['irr-matched']]);
  const read = await page.waitFor(`(() => { const s = document.getElementById('irr-file-status'); const c = document.querySelector('#group-irr-file .chip'); return Boolean(s && s.textContent.includes('irr-matched.xlsx') && c && c.textContent !== 'No file'); })()`, 20000);
  await sleep(400);
  const s2 = await page.eval(IRR);
  expect('irr-matched read: "Read, waiting for Accept", Accept available, the import notes with "7 fund flows and 5 benchmark flows read"',
    read && s2.chip === 'Read, waiting for Accept' && !s2.acceptUnavailable && (s2.notes ?? '').includes('7 fund flows and 5 benchmark flows read'), s2);
  expect(`the notice is shown: "${NOTICE}"`, (s2.notes ?? '').includes(NOTICE), s2.notes);
  await page.eval(FOCUS('#accept-irr-file'));
  await page.press('Enter');
  await page.waitFor(`document.querySelector('#group-irr-file .chip')?.textContent === 'Accepted'`, 10000);
  await sleep(300);
  const s3 = await page.eval(IRR);
  expect('Accept with the keyboard: "Accepted", the notice still shown, the IRR file in the source register',
    s3.chip === 'Accepted' && (s3.notes ?? '').includes(NOTICE) && s3.register.length === 2 && s3.register.some((r) => r.includes('irr-matched.xlsx')), s3);

  // 5. Section 4: the scope picker, the family's figure, an adviser's figure
  await tab('analytics');
  await page.waitFor(`Boolean(document.getElementById('analytics-scope'))`, 5000);
  const r0 = await page.eval(RETURNS);
  const wanted = ['Family', 'Client: Sample Client A', 'Client: Sample Client B'];
  expect('section 4: the scope picker lists the family, both clients and at least one adviser, the family chosen',
    r0.found && wanted.every((w, i) => r0.options[i] === w) && r0.options.some((o) => o.startsWith('Adviser: ')) && r0.chosen === 'Family', r0.options);
  expect('the family\'s fund XIRR is a figure (n.nn%)', /^-?\d+\.\d\d%/.test(r0.fund ?? ''), { fund: r0.fund, bench: r0.bench });
  expect('the family\'s partial benchmark coverage (2 of 3 instruments) and the dates line (last flow 31 Mar 2025, as on 30 Sep 2026) are shown',
    /^The benchmark XIRR covers 2 of the 3 instruments/.test(r0.coverage ?? '') && r0.dates === "Last fund flow of the review's clients in the transactions file: 31 Mar 2025. As-on date of the review: 30 Sep 2026.",
    { coverage: r0.coverage, dates: r0.dates });
  const chose = await page.eval(CHOOSE_SCOPE('Adviser: Centricity'));
  const r1 = await page.waitFor(`(() => { const r = ${RETURNS}; return r.chosen === 'Adviser: Centricity' && r.fund !== ${JSON.stringify(r0.fund)} ? r : null; })()`, 5000);
  const r1v = r1 || await page.eval(RETURNS);
  expect('"Adviser: Centricity" picked: its fund XIRR shows "7.76%" (hand-worked), its flows "3 fund flows", its tree the Bluechip instrument',
    chose && r1v.chosen === 'Adviser: Centricity' && /^7\.76%/.test(r1v.fund ?? '') && /^3 fund flows/.test(r1v.flows ?? '')
      && r1v.tree.some((t) => t.includes('Sample Bluechip Fund')) && !r1v.tree.some((t) => t.includes('Sample Corporate Bond Fund')),
    { chose, chosen: r1v.chosen, fund: r1v.fund, flows: r1v.flows, tree: r1v.tree });

  // 5b. M4b V3 (W-29): every scope picked; each equity figure on screen is the view-model's string
  const sameScreen = async (wantAll, what) => {
    for (const want of wantAll) {
      const ok = await page.eval(CHOOSE_SCOPE(want.label));
      await sleep(400);
      /* W-33: a matrix of some hundred funds takes a moment to draw */
      await page.waitFor(`document.getElementById('overlap-scope')?.textContent === ${JSON.stringify(want.label)} && document.getElementById('overlap-counts')?.textContent === ${JSON.stringify(want.overlap.counts)}`, 30000);
      const got = await page.eval(LOOKTHROUGH);
      const bad = [];
      /* a missing figure is the dash with its status for screen readers after it */
      if (!(got.exposure ?? '').startsWith(want.exposure)) bad.push({ exposure: got.exposure, want: want.exposure });
      if (!(got.coverage ?? '').includes(want.coverage)) bad.push({ coverage: got.coverage, want: want.coverage });
      /* W-29b (B1): "No holding is left out." exactly when nothing is behind the line "Not looked through" */
      if (got.none !== want.none) bad.push({ none: got.none, want: want.none });
      /* W-29b (B2): coverage beside the market cap, sector and company group, and what its shares are of */
      if (!(got.mixCoverage ?? '').includes(want.coverage) || got.mixBasis !== want.mixBasis) bad.push({ mix: [got.mixCoverage, got.mixBasis], want: [want.coverage, want.mixBasis] });
      for (const [k, v] of Object.entries(want.ledger)) if (!(got.keyed[k] ?? '').startsWith(v)) bad.push({ k, got: got.keyed[k], want: v });
      /* W-32: the debt look-through of the same scope */
      if (got.debtAsOf !== want.debt.asOn) bad.push({ debtAsOf: got.debtAsOf, want: want.debt.asOn });
      if (!(got.debtExposure ?? '').startsWith(want.debt.exposure)) bad.push({ debtExposure: got.debtExposure, want: want.debt.exposure });
      for (const [k, v] of Object.entries(want.debt.ledger)) if (!(got.keyed[k] ?? '').startsWith(v)) bad.push({ k, got: got.keyed[k], want: v });
      for (const l of want.debt.lines) if (!(got.keyed[l.key] ?? '').includes(l.cr)) bad.push({ k: l.key, got: got.keyed[l.key], want: l.cr });
      for (const r of want.rows) {
        const t = got.keyed[r.key] ?? '';
        if (!t.includes(r.cr) || !t.includes(r.pct)) bad.push({ k: r.key, got: t, want: [r.cr, r.pct] });
      }
      /* W-33: the overlap of the same scope: the counts line, every cell, every fund not covered */
      if (got.overlapScope !== want.label) bad.push({ overlapScope: got.overlapScope, want: want.label });
      if (got.overlapCounts !== want.overlap.counts) bad.push({ overlapCounts: got.overlapCounts, want: want.overlap.counts });
      for (const [k, v] of want.overlap.cells) if (!(got.keyed[k] ?? '').startsWith(v)) bad.push({ k, got: got.keyed[k], want: v });
      for (const k of want.overlap.notCovered) if (got.keyed[k] === undefined) bad.push({ notCovered: k });
      /* W-39: the top three is the engine's figure to the last digit and on screen; the not-ranked sentences; the data date */
      if (want.top3Vm !== want.top3Engine) bad.push({ top3Vm: want.top3Vm, engine: want.top3Engine });
      if (!(got.top3 ?? '').startsWith(want.top3)) bad.push({ top3: got.top3, want: want.top3 });
      if (got.sectorsNotRanked !== want.sectorsNotRanked) bad.push({ sectorsNotRanked: got.sectorsNotRanked, want: want.sectorsNotRanked });
      if (got.companiesNotRanked !== want.companiesNotRanked) bad.push({ companiesNotRanked: got.companiesNotRanked, want: want.companiesNotRanked });
      if (got.overlapAsOf !== want.overlap.asOn) bad.push({ overlapAsOf: got.overlapAsOf, want: want.overlap.asOn });
      expect(`${what}, "${want.label}" picked: exposure ${want.exposure}, effective equity, the split, every table row and every holding left out, the debt look-through (exposure, yield, duration, dates, buckets, ratings, sectors, issuers, the lines to the allocation) and the overlap (counts, ${want.overlap.cells.length} cells, ${want.overlap.notCovered.length} not covered) on screen are the view-model's strings (${want.rows.length} rows)`,
        ok && bad.length === 0, bad.slice(0, 5));
    }
  };
  await sameScreen(files.lookthrough, 'syn-standard');

  // 5e. M4b V6 (W-37): the fund houses of section 2, every scope picked in its own picker
  const sameAmc = async (wantAll, what) => {
    await tab('overview');
    await page.waitFor(`Boolean(document.getElementById('group-amc'))`, 10000);
    for (const want of wantAll) {
      const ok = await page.eval(CHOOSE_SCOPE(want.label, 'amc-scope-picker'));
      await page.waitFor(`document.getElementById('amc-scope')?.textContent === ${JSON.stringify(want.label)}`, 10000);
      const got = await page.eval(AMC);
      const bad = [];
      if (got.cap !== want.amc.cap) bad.push({ cap: got.cap, want: want.amc.cap });
      if ((got.exact !== null) !== want.amc.tested) bad.push({ exact: got.exact, tested: want.amc.tested });
      if (!want.amc.tested && /Above the cap|Within the cap/.test(got.table ?? '')) bad.push({ verdictWithoutTest: got.table });
      for (const r of want.amc.rows) {
        const t = got.keyed[r.key] ?? '';
        if (!t.startsWith(r.name) || !t.includes(r.cr) || !t.includes(r.pct) || (r.capText !== null && !t.endsWith(r.capText))) bad.push({ k: r.key, got: t, want: r });
      }
      if (Object.keys(got.keyed).length !== want.amc.rows.length) bad.push({ rows: Object.keys(got.keyed).length, want: want.amc.rows.length });
      if (got.outsideNote !== want.amc.outsideNote) bad.push({ outsideNote: got.outsideNote, want: want.amc.outsideNote });
      expect(`${what}, section 2, "${want.label}" picked: the fund houses (${want.amc.rows.length} rows, ${want.amc.tested ? 'the cap tested' : 'no cap test'}) are the view-model's strings`, ok && bad.length === 0, bad.slice(0, 5));
      /* W-39 item 7 (review V-32 F5): section 2 never scrolls the page sideways */
      expect(`${what}, section 2, "${want.label}" picked: the page has no sideways scroll`, got.pageWide === false, { pageWide: got.pageWide });
    }
  };
  await sameAmc(files.lookthrough, 'syn-standard');

  // 5c. M4b V3 (W-29): a new base file (the sweep book) clears the previous family (KI-001): the family picked again, each
  // scope of the new file on screen as its view-model
  await tab('uploads');
  await page.eval(FOCUS('#base-file-input'));
  await page.setFiles('#base-file-input', [files['lt-sweep']]);
  await page.waitFor(`(() => { const s = document.getElementById('base-file-status'); const c = document.querySelector('#group-base-file .chip'); return Boolean(s && s.textContent.includes('lt-sweep.xlsx') && c && c.textContent !== 'No file'); })()`, 30000);
  await sleep(400);
  await page.eval(FOCUS('#accept-file'));
  await page.press('Enter');
  await page.waitFor(`(${BASE_CHIP}) === 'Accepted'`, 60000);
  await tab('analytics');
  await page.waitFor(`Boolean(document.getElementById('analytics-scope'))`, 10000);
  const sw = await page.eval(RETURNS);
  expect('the sweep book accepted: section 4 back on the family, the returns cleared with the IRR file, one option per scope of the new file',
    sw.chosen === 'Family' && sw.options.length === files.sweepLookthrough.length && sw.fund === null, { chosen: sw.chosen, options: sw.options, fund: sw.fund });
  await sameScreen(files.sweepLookthrough, 'sweep book');

  // 5d. W-33: the overlap controls on the sweep book's family; the page never scrolls sideways
  const fam = files.sweepLookthrough[0];
  await page.eval(CHOOSE_SCOPE(fam.label));
  await page.waitFor(`document.getElementById('overlap-scope')?.textContent === ${JSON.stringify(fam.label)} && document.getElementById('overlap-counts')?.textContent === ${JSON.stringify(fam.overlap.counts)}`, 30000);
  const box = await page.eval(`(() => { const m = document.getElementById('overlap-matrix'); const b = m?.parentElement; const d = document.documentElement;
    return { funds: m ? m.querySelectorAll('thead th').length - 1 : 0, boxScrolls: Boolean(b && b.scrollWidth > b.clientWidth && b.scrollHeight > b.clientHeight), pageWide: d.scrollWidth > d.clientWidth, numbered: m ? [...m.querySelectorAll('thead abbr')].slice(0, 3).map((a) => a.textContent) : [] }; })()`);
  expect(`the family's matrix (${box.funds} funds) has numbered columns and scrolls inside its own box; the page has no sideways scroll`,
    box.funds >= 30 && box.boxScrolls && !box.pageWide && box.numbered.join() === '1,2,3', box);
  const { overlapOf } = await overlapTools();
  const famOf = (selected, t) => overlapOf(fam.overlap.scope, fam.overlap.holdings, fam.overlap.unit, selected, t);
  const sameOverlap = async (want, what) => {
    await page.waitFor(`document.getElementById('overlap-counts')?.textContent === ${JSON.stringify(want.counts)}`, 30000);
    const got = await page.eval(LOOKTHROUGH);
    const bad = [];
    if (got.overlapCounts !== want.counts) bad.push({ counts: got.overlapCounts, want: want.counts });
    for (const [k, v] of [...want.cells, ...want.pairs]) if (!(got.keyed[k] ?? '').includes(v)) bad.push({ k, got: got.keyed[k], want: v });
    const extra = Object.keys(got.keyed).filter((k) => k.startsWith('overlap.pair.')).length - want.pairs.length;
    if (extra !== 0) bad.push({ pairRows: extra });
    expect(`${what}: "${want.counts}", every cell and pair row the view-model's string (${want.cells.length} cells, ${want.pairs.length} pairs)`, bad.length === 0, bad.slice(0, 5));
  };
  await page.eval(`(() => { const el = document.getElementById('overlap-threshold'); el.value = '45'; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sameOverlap(famOf(null, 45), 'the threshold at 45%');
  await page.eval(`(() => { const el = document.querySelector('#overlap-fund-list input[data-fund="0"]'); el.click(); return el.checked; })()`);
  const allFunds = fam.overlap.scope.funds.map((f) => f.index);
  await sameOverlap(famOf(allFunds.filter((i) => i !== 0), 45), 'fund 1 unticked, at 45%');
  const chip = famOf(null, 45).vm.chips.find((c) => c.dimension === 'category');
  await page.eval(`(() => { const b = document.querySelector('[data-chip=${JSON.stringify(chip.id)}]'); b.click(); return true; })()`);
  await sameOverlap(famOf(chip.fundIndexes, 45), `the chip "${chip.label}" on (${chip.fundIndexes.length} funds), at 45%`);

  // 5f. M4b V6 (W-37): the sweep book's fund houses, the family and one client (the previous family's rows gone)
  await sameAmc([files.sweepLookthrough[0], files.sweepLookthrough.find((x) => x.label.startsWith('Client: '))], 'sweep book');

  // 5g. W-53b: section 3 on the sweep book (real scheme names of the public reference data): the returns rules evaluated on
  // screen. Each scope's PERF observations (parts, severity, data quality) and PERF rules not fired are the view-model's,
  // computed in Node with the store's performance tables; on the family at least one PERF-06 card, "wording awaiting the
  // owner" on no PERF-06 card (W-82, the owner's ruling) and its evidence naming a benchmark with both figures (M2).
  await tab('uploads');
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(300);
  await tab('observations');
  await page.waitFor(`Boolean(document.getElementById('review-mode-RO'))`, 10000);
  for (const want of files.sweepObservations.scopes) {
    const picked = await page.eval(CHOOSE_SCOPE(want.label));
    await sleep(400);
    const got = await page.eval(OBS);
    const bad = [];
    const perfCards = want.cards.filter((c) => /^(PERF-|DIV-0[89]$)/.test(c.ruleId)); // W-60: and DIV-08, DIV-09 on the embedded proxies
    for (const c of perfCards) {
      const t = got.keyed[c.key] ?? '';
      for (const p of [...c.parts, c.status, `Severity: ${c.severity}.`]) if (!t.includes(p)) bad.push({ k: c.key, got: t.slice(0, 300), want: p });
    }
    for (const n of want.notFired.filter((x) => /^not-fired:(PERF-|DIV-0[89]$)/.test(x.key))) if (!(got.keyed[n.key] ?? '').startsWith(n.text)) bad.push({ k: n.key, got: got.keyed[n.key], want: n.text });
    expect(`section 3 on the sweep book, "${want.label}": ${perfCards.length} PERF and DIV-08/09 observations and those rules not fired are the view-model's strings`, picked && bad.length === 0, bad.slice(0, 5));
  }
  // W-53c (review V-52 F3): on the PAGE's text of the family's PERF-06 cards: each evidence line names a fund and a
  // benchmark with both figures, and its "pp behind" equals the two printed figures' difference (never 0.00); W-82: an attention
  // card prints the owner's switch-review sentence (W-93) and "wording awaiting the owner" is on no PERF-06 card nor in the editor's prefill.
  await page.eval(CHOOSE_SCOPE(files.sweepObservations.scopes[0].label));
  await sleep(400);
  const pageFam = await page.eval(`(() => {
    const out = [];
    for (const el of document.querySelectorAll('#app li.obs-card[data-key^="PERF-06@"]')) {
      out.push({ key: el.getAttribute('data-key'), text: el.textContent.replace(/\\s+/g, ' ').trim(), prefill: el.querySelector('textarea')?.value ?? null });
    }
    return out;
  })()`);
  // W-101 fix 1: the benchmark name holds no ";" or "%", so a lagging line is never read across an "ahead" or "level" line
  // (or the card's next part, as the page's text runs together) before it
  const LINE = /([^;:.]+?) (1Y|3Y|5Y): (-?\d+\.\d\d)% against ([^;%]+?) (-?\d+\.\d\d)%, (\d+\.\d\d) pp behind/g;
  const lines = pageFam.flatMap((c) => [...c.text.matchAll(LINE)].map((m) => ({ fund: m[1].trim(), tenor: m[2], a: m[3], bench: m[4], b: m[5], d: m[6] })));
  // W-93: a lagging line is 0.10 pp or more behind; an in-line line reads ", in line (0.0n pp behind)" and is not matched here
  // W-102 (V-106b re-check NOTE 1): a lagging line LINE cannot read (a benchmark name holding ";" or "%") fails loudly: per
  // card, the lagging endings the page printed ("%, n.nn pp behind"; an in-line line has no "%, " before its figure) must
  // equal the lines LINE matched
  const LAG_END = /%, \d+\.\d\d pp behind/g;
  const skipped = pageFam.map((c) => ({ key: c.key, printed: (c.text.match(LAG_END) ?? []).length, matched: [...c.text.matchAll(LINE)].length }))
    .filter((x) => x.printed !== x.matched);
  const unreconciled = lines.filter((l) => l.fund === '' || l.bench === '' || l.d === '0.00' || Number(l.d) < 0.1 || (Number(l.b) - Number(l.a)).toFixed(2) !== l.d);
  expect(`section 3 on the sweep book, the family, on the page: ${pageFam.length} PERF-06 cards, ${lines.length} evidence lines, each naming the fund and the benchmark with both figures and a difference equal to theirs; an attention card with the owner's switch-review sentence; "wording awaiting the owner" on no PERF-06 card and never in the editor's prefill`,
    pageFam.length > 0 && lines.length > 0 && unreconciled.length === 0 && skipped.length === 0
      && pageFam.some((c) => c.text.includes('Severity: attention.') && /so (it warrants|they warrant) a switch review rather than continued monitoring\./.test(c.text))
      && pageFam.every((c) => !c.text.includes('wording awaiting the owner'))
      && pageFam.every((c) => c.prefill === null || !c.prefill.includes('wording awaiting the owner')),
    { cards: pageFam.map((c) => c.key), unreconciled: unreconciled.slice(0, 3), skipped: skipped.slice(0, 3), sample: lines.slice(0, 2) });

  // 5h. W-60b C1: family-a, whose family fires DIV-08 on the embedded proxies: the FIRED card on the page carries the view-model's
  // parts (the fund, its active share, the category index, the proxy fund and its date), the two default lines appear on the card,
  // and neither default line is in the editor's prefill (the text an analyst edits or exports).
  await tab('uploads');
  await page.eval(FOCUS('#base-file-input'));
  await page.setFiles('#base-file-input', [files['family-a']]);
  await page.waitFor(`(() => { const s = document.getElementById('base-file-status'); const c = document.querySelector('#group-base-file .chip'); return Boolean(s && s.textContent.includes('family-a.xlsx') && c && c.textContent !== 'No file'); })()`, 30000);
  await sleep(400);
  await page.eval(FOCUS('#accept-file'));
  await page.press('Enter');
  await page.waitFor(`(${BASE_CHIP}) === 'Accepted'`, 60000);
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(300);
  await tab('observations');
  await page.waitFor(`Boolean(document.getElementById('review-mode-RO'))`, 10000);
  await page.eval(CHOOSE_SCOPE(files.familyAObservations.scopes[0].label));
  await sleep(400);
  const div08Want = files.familyAObservations.scopes[0].cards.filter((c) => c.ruleId === 'DIV-08');
  const div08Page = await page.eval(`(() => [...document.querySelectorAll('#app li.obs-card[data-key^="DIV-08@"]')].map((el) => ({
    key: el.getAttribute('data-key'), text: el.textContent.replace(/\\s+/g, ' ').trim(), prefill: el.querySelector('textarea')?.value ?? null })))()`);
  const DEFAULT_LINES = ["The category index is the index of the category's documented benchmark: a default awaiting the owner.", 'The proxy fund (the largest index fund or ETF of that index by AUM, Q-30) is a default awaiting the owner.'];
  const badA = [];
  for (const w of div08Want) {
    const got = div08Page.find((x) => x.key === w.key);
    if (!got) { badA.push({ k: w.key, missing: true }); continue; }
    for (const p of [...w.parts, ...DEFAULT_LINES]) if (!got.text.includes(p)) badA.push({ k: w.key, want: p, got: got.text.slice(0, 300) });
    if (!/active share \d+\.\d\d% of its portfolio against the Nifty \d+[^,]*, its category index \(index proxied by [^,]+, holdings of \d{4}-\d\d-\d\d\)/.test(got.text)) badA.push({ k: w.key, pattern: 'fund, figure, index, proxy and date' });
    if (got.prefill !== null && /default awaiting/.test(got.prefill)) badA.push({ k: w.key, prefill: got.prefill.slice(0, 200) });
  }
  expect(`section 3 on family-a, the family: ${div08Want.length} FIRED DIV-08 card(s) on the page, with the fund, its active share, the category index, the proxy fund and its date, the two default lines on the card and never in the editor's prefill`,
    div08Want.length > 0 && badA.length === 0, { keys: div08Page.map((x) => x.key), bad: badA.slice(0, 4) });

  // 6. The end
  const c6 = await clean();
  expect('no CSP violation, console error or exception at the end', c6.ok, c6.detail);
  const all = page.requests.filter((u) => !/^(?:data|blob):/.test(u));
  expect('no request but the page itself (and blob or data URLs)', all.length === 1 && all[0] === mode.url, page.requests);
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
  console.error(`irr-slot.cdp: ${err && err.stack ? err.stack : err}`);
  process.exitCode = 2;
});
