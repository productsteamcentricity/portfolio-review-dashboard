#!/usr/bin/env node
// covers: E-147 M10u D-026 (this ticket: the MF Screener data pack as the last source of fund returns, section 5 on the built page)
// performance-pack.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or
// Chrome with a fresh profile, deleted at the end. A synthetic base file (syn-standard) and a synthetic pack
// (tests/fixtures/make-screener-pack.ts, with every score, rank and parameter field taken out before it is written: the
// pack carries returns and dates only), both in a temporary folder deleted at the end. Local only, as the other *.cdp.mjs.
//
//   node tests/browser/performance-pack.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks:
//   1. syn-standard accepted with no pack: the weighted-return table and its notes, no pack line;
//   2. the pack stored: the weighted figures are unchanged (the synthetic codes are not in the scheme-code list), and
//      the notes add the pack's lines: the refusal in the engine's words, the join counted (1,249 = 0 + 1,249, digits grouped), the 13
//      Direct-plan names left out, the Direct line marked as a default awaiting the owner;
//   3. Remove of the pack: the notes are exactly those of step 1;
//   4. no fund name, score, rank or other field of the pack in the page's text; no console error, exception or log error; no request but the page.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { findBrowser, launch, openPage } from './lib/cdp.mjs';
import { makeScreenerPack } from '../fixtures/make-screener-pack.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'app', 'dist', 'index.html');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (ok, message, detail) => {
  results.push({ ok: Boolean(ok), message });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}${ok || detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
};

const CHIP = `document.querySelector('#screener-pack-slot .chip')?.textContent ?? null`;
const BAR = `document.getElementById('review-screener-status')?.textContent ?? null`;
const WEIGHTED = `(() => {
  const t = document.querySelector('table.weighted-returns');
  if (!t) return null;
  return {
    rows: [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('th, td')].map((c) => c.textContent.trim())),
    notes: [...document.querySelectorAll('#group-weighted-returns .notes li')].map((li) => li.textContent.trim()),
  };
})()`;
const SCORE_FIELDS = ['centricity_score_frac', 'centricity_score_status', 'centricity_rank_in_category', 'rank_of_count', 'parameter_scores', 'ranking_basis', 'rank_change_in_category'];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w67-files-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w67-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { syntheticFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const base = path.join(dir, 'syn-standard.xlsx');
  fs.writeFileSync(base, syntheticFixtures(loadSheetJS()).find((x) => x.id === 'syn-standard').bytes);
  const packFile = path.join(dir, 'pr-datapack_2026-10-15.zip');
  const strip = (files) => { for (const r of files.get('funds.json').records) for (const k of SCORE_FIELDS) delete r[k]; };
  fs.writeFileSync(packFile, makeScreenerPack({ cycle: '2026-10-15', monthEnds: ['2026-09-30'], edit: strip }));

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
  await page.waitFor(`(${BAR}) === 'MF Screener data: not loaded' ? true : null`);

  // 1
  await page.setFiles('#base-file-input', [base]);
  await page.waitFor(`document.getElementById('accept-file') ? true : null`, 20000);
  await page.eval(`document.getElementById('accept-file').click()`);
  await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Accepted' ? true : null`, 10000);
  await page.eval(`location.hash = '#holdings'`);
  await sleep(400);
  const w1 = await page.waitFor(`(${WEIGHTED})`, 10000);
  check(w1 !== null && w1.rows.length > 0 && w1.notes.length > 0 && w1.notes.every((n) => !/Screener/.test(n)), '1. no pack: the weighted table and its notes, no pack line', w1);

  // 2
  await page.eval(`location.hash = '#uploads'`);
  await page.setFiles('#screener-pack-input', [packFile]);
  const chip2 = await page.waitFor(`(${CHIP}) === 'Stored' ? ${CHIP} : null`, 20000);
  check(chip2 === 'Stored', '2. the synthetic pack (returns and dates only) is stored');
  await page.eval(`location.hash = '#holdings'`);
  const w2 = await page.waitFor(`(() => { const w = ${WEIGHTED}; return w && w.notes.some((n) => /Screener/.test(n)) ? w : null; })()`, 10000);
  const added = w2 ? w2.notes.slice(w1.notes.length) : [];
  check(w2 !== null && JSON.stringify(w2.rows) === JSON.stringify(w1.rows) && JSON.stringify(w2.notes.slice(0, w1.notes.length)) === JSON.stringify(w1.notes),
    '2. the figures and their notes are unchanged (no synthetic code is in the scheme-code list)', w2);
  check(added[0] === 'MF Screener data pack (cycle 15 Oct 2026): not used for fund returns: no vendor name maps to a fund in the pack.', '2. the refusal in the engine\'s words', added);
  check(/^Joined by AMFI scheme code: 1,249 Regular-plan names have a code; 0 are in the pack; 1,249 are not: .+ and 1,244 more\.$/.test(added[1] ?? ''), '2. the join counted, five names then "and K more"', added[1]);
  check(/^13 names of the scheme-code list are left out of the join: .*\(the name is a Direct plan\).* and 8 more\.$/.test(added[2] ?? ''), '2. the 13 Direct-plan names left out', added[2]);
  check(added[3] === 'Direct plans: the MF Screener data pack gives no Direct-plan returns here; only Regular-plan names are joined to it (default awaiting the owner).' && added.length === 4, '2. the Direct line, last', added);

  // 3
  await page.eval(`location.hash = '#uploads'`);
  await page.eval(`document.getElementById('screener-pack-remove').click()`);
  await page.waitFor(`(${BAR}) === 'MF Screener data: not loaded' ? true : null`, 10000);
  await page.eval(`location.hash = '#holdings'`);
  const w3 = await page.waitFor(`(() => { const w = ${WEIGHTED}; return w && w.notes.every((n) => !/Screener/.test(n)) ? w : null; })()`, 10000);
  check(w3 !== null && JSON.stringify(w3) === JSON.stringify(w1), '3. Remove of the pack: the table and notes are those of step 1', w3);

  // 4
  const text = await page.eval(`document.body.innerText`);
  check(text.length > 0 && !/Fixture AMC|FIXTURE-SCREENER-PACK|centricity_|rank_of_count|parameter_scores|rank_in_category/.test(text), '4. no fund name, score, rank or other field of the pack in the page\'s text');
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '4. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '4. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `performance-pack.cdp: ${failed} of ${results.length} checks FAILED` : `performance-pack.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
