#!/usr/bin/env node
// covers: U-01 BR-3.1 BR-3.2 BR-3.3 BR-3.4 BR-3.5 BR-3.6 BR-3.7 BR-3.8 BR-3.9 BR-3.10
// sections.cdp.mjs (W-113): the nine sections of the built page (app/dist/index.html, run `node scripts/build.mjs` first) in
// headless Edge or Chrome with a fresh profile, deleted at the end. File mode, no server. A synthetic family (syn-standard,
// tests/fixtures/make-books.ts) written to a temporary folder and deleted at the end. Local only, not part of CI (CI's
// pattern does not match *.cdp.mjs; only tests/browser/cdp-port.test.mjs runs there), as the other *.cdp.mjs scripts.
//
//   node tests/browser/sections.cdp.mjs [--browser <exe>] [--json <file>]
//
// Expected values are written here by hand, from docs/PRD.md section 3 (the nine sections, in this order) and from the
// stable ids the existing scripts already use; no generated sentence is asserted. For each of the nine tabs, once with a
// real click on the tab and once by the address (location.hash), and in two states of the page (no file; a base file
// accepted with its as-on date):
//   - the panel shown is the section's own: its <section id>, its heading "<n> <title>" with id "<id>-title", exactly one
//     tab marked aria-current and it is the section's, the document title names the section;
//   - every section holds its built content: once a review exists the groups listed in GROUPS (BR-3.1 to BR-3.9; section 6,
//     the manual worksheet, since W-138); before a file the empty sentence of the section or its absence sentence;
//   - section 7 (BR-3.7) in the two states this book reaches, no review and a review with no transactions file: the sentence
//     that says what to load. NOT TESTED HERE: its tables, which need that file. W-171: section 8 (BR-3.8) holds the month's
//     Market Update slides before and after a file.
//   - an address that names no section changes nothing on screen;
//   - no console error, exception or log error, and no request but the page itself (blob and data URLs aside).
// BR-3.10 ("no useful functionality deleted") needs the parity review of the whole matrix and is NOT testable here: this
// script asserts only that nine tabs exist in the order of the brief and that the MF Screener link is the one outside link,
// with target _blank and rel noopener noreferrer; it never clicks it (no network).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { sleep, findBrowser, launch, openPage } from './lib/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'app', 'dist', 'index.html');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

const results = [];
const check = (ok, message, detail) => {
  results.push({ ok: Boolean(ok), message });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}${ok || detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
};

// docs/PRD.md section 3, in order: id, number, title.
const NINE = [
  ['uploads', 1, 'Uploads and inputs'], ['overview', 2, 'Portfolio overview'], ['observations', 3, 'Portfolio observations'],
  ['analytics', 4, 'Analytics and overlap'], ['holdings', 5, 'Holdings and performance'], ['rebalancing', 6, 'Rebalancing'],
  ['taxation', 7, 'Taxation'], ['market-updates', 8, 'Market updates'], ['annexure', 9, 'Annexure'],
];
// The group headings (ids of the <h3>) each section holds once a base file is accepted: BR-3.1 to BR-3.9.
const GROUPS = {
  uploads: ['group-base-file', 'group-irr-file', 'group-monitors', 'group-screener-pack', 'group-templates', 'group-inputs', 'group-validation', 'group-sources'],
  overview: ['group-allocation', 'group-charts', 'group-clients', 'group-distributors', 'group-notes'],
  observations: ['group-scope', 'group-review-mode', 'group-observations'],
  analytics: ['group-scope', 'group-lt-equity', 'group-lt-debt', 'group-overlap'],
  holdings: ['group-holdings', 'group-performance', 'group-weighted-returns', 'group-portfolio-quants'],
  rebalancing: ['group-rebalancing'],
  taxation: ['group-tax'],
  'market-updates': ['group-market-update'], // W-171: the month's slides, with or without a review
  annexure: ['group-cost'],
};
// Before a file: what a section shows instead (element id, the sentence of its empty state, or the one its group says).
const EMPTY = {
  overview: { lead: /^Nothing to show yet: upload and accept a base file in section 1\.$/ },
  observations: { id: 'observations-empty' },
  analytics: { id: 'analytics-empty' },
  holdings: { id: 's5-screener-absence' },
  rebalancing: { id: 'ws-empty' },
  taxation: { tax: /^Upload a base file to view Taxation\.$/ },
  'market-updates': { id: 'market-slide-1' }, // W-171: the slides need no base file
  annexure: { lead: /^Upload a base file to view Portfolio Cost\.$/ },
};
const TAX_NEEDS_FILE = /^Load the IRR transaction file in section 1 /; // section 7 of a review with no transactions file

const TAB_CENTRE = (id) => `(() => {
  const r = document.querySelector('nav a[data-section="${id}"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`;
const SHOWN = `(() => ({
  h2: document.querySelector('#app h2')?.id ?? null,
  h2text: document.querySelector('#app h2')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
  panel: document.querySelector('#app section.panel')?.id ?? null,
  labelledby: document.querySelector('#app section.panel')?.getAttribute('aria-labelledby') ?? null,
  current: [...document.querySelectorAll('nav a[aria-current]')].map((a) => a.dataset.section),
  title: document.title,
  groups: [...document.querySelectorAll('#app .panel h3')].map((h) => h.id.replace(/-heading$/, '')),
  lead: document.querySelector('#app .empty-lead')?.textContent.trim() ?? null,
  tax: document.querySelector('#group-tax p.muted')?.textContent.trim() ?? null,
  ids: [...document.querySelectorAll('#app .panel [id]')].map((e) => e.id),
  hash: location.hash,
}))()`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w113-sections-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w113-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { syntheticFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const fixture = syntheticFixtures(loadSheetJS()).find((x) => x.id === 'syn-standard');
  if (!fixture) throw new Error('no fixture syn-standard');
  const book = path.join(dir, 'syn-standard.xlsx');
  fs.writeFileSync(book, fixture.bytes);

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  await page.viewport(1440, 900);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);

  // The navigation as built: nine tabs in order with their names; the one outside link (BR-3.10, U-57; never clicked).
  const nav = await page.eval(`({
    tabs: [...document.querySelectorAll('nav a[data-section]')].map((a) => [a.dataset.section, a.getAttribute('aria-label'), a.getAttribute('href')]),
    outside: [...document.querySelectorAll('a[href]')].filter((a) => !a.getAttribute('href').startsWith('#')).map((a) => [a.getAttribute('href'), a.target, a.rel]),
  })`);
  check(JSON.stringify(nav.tabs) === JSON.stringify(NINE.map(([id, n, title]) => [id, `${n} ${title}`, `#${id}`])), 'BR-3.10: nine tabs, in the order of the brief, named "<n> <title>", each linking to its own address', nav.tabs);
  check(nav.outside.length === 1 && nav.outside[0][0] === 'https://centricity-mf-dashboard.pages.dev/' && nav.outside[0][1] === '_blank' && nav.outside[0][2] === 'noopener noreferrer',
    'BR-3.10, U-57: the one outside link is the MF Screener link, in a new tab, noopener noreferrer (not clicked)', nav.outside);

  // One visit to a section: by a real click on its tab or by its address; then what is on screen.
  const visit = async (id, how) => {
    if (how === 'click') {
      await page.click(await page.eval(TAB_CENTRE(id)));
    } else {
      await page.eval(`location.hash = '#${id}'`);
    }
    await page.waitFor(`document.querySelector('#app h2')?.id === '${id}-title' ? true : null`, 5000);
    await sleep(250);
    return page.eval(SHOWN);
  };
  const panelIsOwn = (s, [id, n, title], label) => {
    check(s.panel === id && s.h2 === `${id}-title` && s.labelledby === `${id}-title`, `${label}: the panel shown is "${id}" with its own heading id`, s);
    check(s.h2text === `${n} ${title}`, `${label}: the heading reads "${n} ${title}"`, s.h2text);
    check(s.current.length === 1 && s.current[0] === id, `${label}: exactly one tab is marked current, and it is "${id}"`, s.current);
    check(s.title === `${title} | Portfolio Review preview`, `${label}: the document title names the section`, s.title);
    check(s.hash === `#${id}`, `${label}: the address is "#${id}"`, s.hash);
  };

  const sweep = async (state) => {
    for (const how of ['hash', 'click']) {
      // from the end of the row back to the start for the second round, so every visit really changes the section
      const order = how === 'hash' ? NINE : [...NINE].reverse();
      for (const row of order) {
        const [id] = row;
        const label = `[${state}, ${how}] ${row[1]} ${id}`;
        const s = await visit(id, how);
        panelIsOwn(s, row, label);
        if (state === 'with review') {
          const missing = GROUPS[id].filter((g) => !s.groups.includes(g));
          check(missing.length === 0, `${label}: the built content is on screen (${GROUPS[id].length} groups)`, { missing, groups: s.groups });
          if (id === 'taxation') check(TAX_NEEDS_FILE.test(s.tax ?? ''), `${label}: with no transactions file it says which file to load`, s.tax);
        } else {
          const e = EMPTY[id];
          const ok = id === 'uploads' ? GROUPS.uploads.filter((g) => g !== 'group-validation').every((g) => s.groups.includes(g))
            : e.id ? s.ids.includes(e.id) : e.tax ? e.tax.test(s.tax ?? '') : e.lead.test(s.lead ?? '');
          check(ok, `${label}: before a file, ${id === 'uploads' ? 'the upload groups are there' : 'the empty or absence state of the section'}`, { lead: s.lead, groups: s.groups, ids: s.ids.slice(0, 6), tax: s.tax });
        }
      }
    }
    // an address that names no section changes nothing on screen
    await page.eval(`location.hash = '#holdings'`);
    await page.waitFor(`document.querySelector('#app h2')?.id === 'holdings-title' ? true : null`, 5000);
    await page.eval(`location.hash = '#no-such-section'`);
    await sleep(500);
    const stay = await page.eval(SHOWN);
    check(stay.h2 === 'holdings-title' && stay.current[0] === 'holdings', `[${state}] an address that names no section leaves the section on screen as it was`, stay);
  };

  await sweep('no file');

  // a review: syn-standard accepted, with an as-on date (as overview.cdp.mjs does)
  await page.eval(`location.hash = '#uploads'`);
  await page.waitFor(`document.querySelector('#app h2')?.id === 'uploads-title' ? true : null`, 5000);
  await page.setFiles('#base-file-input', [book]);
  await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Read, waiting for Accept' ? true : null`, 20000);
  await page.eval(`document.getElementById('accept-file').focus()`);
  await page.press('Enter');
  await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Accepted' ? true : null`, 10000);
  await page.eval(`(() => { const el = document.getElementById('as-on-date'); el.value = '2026-09-30'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(800);
  await sweep('with review');

  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, 'no console error, exception or log error in any section', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, 'no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  await sleep(500);
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `sections.cdp: ${failed} of ${results.length} checks FAILED` : `sections.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
