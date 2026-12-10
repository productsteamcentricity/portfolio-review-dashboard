#!/usr/bin/env node
// covers: E-15 KI-051 M2.2 A17 (the "Other, not classified" notice of section 2, on the built page)
// not-classified.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome
// with a fresh profile, deleted at the end. Synthetic books only, written to a temporary folder and deleted at the end;
// nothing leaves this machine. Local only, not part of CI, as the other *.cdp.mjs scripts.
//
//   node tests/browser/not-classified.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks:
//   1. syn-standard (every product a mutual fund or PMS): section 2 shows no notice;
//   2. a synthetic book with a structured product of 5 Cr, an unknown product text of 3 Cr and a fund of 92 Cr: the notice
//      is the last group of section 2 and reads "2 holdings (8.00% of the portfolio) could not be classified", the list
//      (largest first, value, share, reason), the keeps line and the owner-default note; the allocation table still has the
//      two holdings under their own product labels;
//   3. no console error, exception or log error; no request but the page itself.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { findBrowser, launch, openPage, sleep } from './lib/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'app', 'dist', 'index.html');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

const results = [];
const check = (ok, message, detail) => {
  results.push({ ok: Boolean(ok), message });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}${ok || detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
};
const TEXT = (sel) => `(document.querySelector(${JSON.stringify(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`;
const FOCUS = (sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.focus(); return document.activeElement === el; })()`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'a17-books-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'a17-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { syntheticFixtures, bookBytes } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const CR = 1e7;
  const row = (name, asset, product, mv, folio) => ({
    client: 'Sample Client A', name, cat: '', asset, folio, amc: '', product, dist: 'Centricity', units: 1000,
    invested: Math.round(mv * 0.8), mv, xirr: 10, bmxirr: 9, days: 400, purchase: [2025, 1, 15],
  });
  const standard = path.join(dir, 'syn-standard.xlsx');
  fs.writeFileSync(standard, syntheticFixtures().find((f) => f.id === 'syn-standard').bytes);
  const withNotice = path.join(dir, 'syn-not-classified.xlsx');
  fs.writeFileSync(withNotice, bookBytes(loadSheetJS(), [
    row('Made Up Wrapper 2', 'Debt', 'Mystery Wrapper', 3 * CR, 'N2'),
    row('Made Up Note 1', 'Debt', 'Structured Product', 5 * CR, 'N1'),
    row('Made Up Fund 3', 'Equity', 'Mutual Funds', 92 * CR, 'F3'),
  ]));

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  const go = async (id) => { await page.eval(`location.hash = '#${id}'`); await sleep(500); };
  const load = async (book) => {
    await page.navigate('about:blank');
    await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
    await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
    await page.setFiles('#base-file-input', [book]);
    await page.waitFor(`(() => { const c = document.querySelector('#group-base-file .chip'); return Boolean(c && c.textContent !== 'No file'); })()`, 20000);
    await sleep(300);
    await page.eval(FOCUS('#accept-file'));
    await page.press('Enter');
    await page.waitFor(`(document.querySelector('#group-base-file .chip')?.textContent ?? null) === 'Accepted'`, 10000);
    await sleep(400);
    await go('overview');
    // section 2 drawn (its allocation table; the Presentation group is in the Downloads panel since ticket W90)
    await page.waitFor(`Boolean(document.getElementById('allocation-table'))`, 10000);
  };

  // 1
  await load(standard);
  check(await page.eval(`document.getElementById('group-not-classified') === null`), '1. a book of funds and PMS: section 2 shows no not-classified notice');

  // 2
  await load(withNotice);
  await page.waitFor(`Boolean(document.getElementById('group-not-classified'))`, 10000);
  check(await page.eval(TEXT('#not-classified-headline')) === '2 holdings (8.00% of the portfolio) could not be classified', '2. the headline reads 2 holdings (8.00% of the portfolio)', await page.eval(TEXT('#not-classified-headline')));
  const table = await page.eval(TEXT('#not-classified-table'));
  console.log(`  notice text: ${await page.eval(TEXT('#group-not-classified'))}`);
  check(/Made Up Note 15\.005\.00%.*structured.*Made Up Wrapper 23\.003\.00%no rule or fund word matches "Mystery Wrapper"/i.test(table), '2. the list: largest first, value, share, the classifier\'s reason', table);
  check(await page.eval(TEXT('#not-classified-keeps')) === 'Their figures stay in the allocation under the base file\'s own product label.', '2. the keeps line');
  check(/Default awaiting the owner/.test(await page.eval(TEXT('#not-classified-default'))), '2. the owner-default note');
  check(await page.eval(`(() => { const n = document.getElementById('group-not-classified'); const groups = [...document.querySelectorAll('#overview .group')]; return Boolean(n) && groups[groups.length - 1] === n; })()`), '2. the notice is the last group of section 2');
  const alloc = await page.eval(TEXT('#allocation-table'));
  check(/Structured Product/.test(alloc) && /Mystery Wrapper/.test(alloc), '2. the allocation still holds both holdings under their own product labels', alloc.slice(0, 300));
  check(await page.eval(`document.querySelectorAll('#group-not-classified [style]').length === 0`), '2. no inline style in the notice');

  // 3
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '3. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '3. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `not-classified.cdp: ${failed} of ${results.length} checks FAILED` : `not-classified.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
