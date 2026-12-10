#!/usr/bin/env node
// covers: U-56 U-67 E-124 M13 (W-51: error cards, the validation catalogue on screen, the F2 tick, on the built page)
// error-cards.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome
// with a fresh profile, deleted at the end. Synthetic books only (tests/fixtures/make-books.ts), written to a temporary
// folder and deleted at the end; nothing leaves this machine. Local only, not part of CI, as the other *.cdp.mjs scripts.
//
//   node tests/browser/error-cards.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks:
//   1. syn-standard accepted (as-on 30 Sep 2026): the Validation group shows the catalogue with a High card ("above the 5%
//      limit", Acknowledge), the IRR check "Not run: no IRR file read", the gate state in words and the wording note;
//      the downloads (the Downloads panel under the review bar since ticket W90; read while it is closed) are not available and
//      name the High result;
//   2. Acknowledge (keyboard): the card says "Acknowledged on", the button is gone, the downloads are available;
//   3. the page reloaded with the MF_PERF data block removed before the file (no match report) and no IRR file: the tick box
//      names both checks; the downloads are blocked with "Two High checks did not run"; ticked (keyboard): checked
//      and disabled, "Ticked on <time>", the downloads available;
//   4. a forced error in section 2 (the canvas refuses a 2D context, so the pie's effect throws): section 2 shows its error
//      card (number, title, the message as text, "The rest of the page still works"); Try again brings the card back while
//      the cause stands and the section once it is gone (W-51b); sections 1 and 4 still show; with the canvas restored,
//      section 2 shows again (its allocation table); while it is in error the downloads name it;
//   5. no console error, exception or log error; no request but the page itself.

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
const SET_DATE = (iso) => `(() => { const el = document.getElementById('as-on-date'); el.value = ${JSON.stringify(iso)}; el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; })()`;
const DECK_DISABLED = `document.getElementById('download-deck')?.getAttribute('aria-disabled') === 'true'`;
const BASE_CHIP = `document.querySelector('#group-base-file .chip')?.textContent ?? null`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w51-books-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w51-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { syntheticFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const book = path.join(dir, 'syn-standard.xlsx');
  fs.writeFileSync(book, syntheticFixtures().find((f) => f.id === 'syn-standard').bytes);

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  const url = pathToFileURL(DIST).href;
  const go = async (id) => { await page.eval(`location.hash = '#${id}'`); await sleep(500); };
  let loaded = false;
  const load = async (removeMatchData) => {
    // a second load only changes the hash, which fires no load event: the page is reloaded instead (a fresh store)
    if (loaded) { await page.eval(`location.hash = '#uploads'`); await page.reload(); } else await page.navigate(`${url}#uploads`);
    loaded = true;
    await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
    if (removeMatchData) await page.eval(`document.getElementById('refdata-MF_PERF')?.remove(); true`);
    await page.setFiles('#base-file-input', [book]);
    await page.waitFor(`(() => { const c = document.querySelector('#group-base-file .chip'); return Boolean(c && c.textContent !== 'No file'); })()`, 20000);
    await sleep(300);
    await page.eval(FOCUS('#accept-file'));
    await page.press('Enter');
    await page.waitFor(`(${BASE_CHIP}) === 'Accepted'`, 10000);
    await page.eval(SET_DATE('2026-09-30'));
    await sleep(400);
  };

  // 1
  await load(false);
  const cat1 = await page.waitFor(`/Validation catalogue/.test(${TEXT('#catalogue-results')}) && ${TEXT('#catalogue-results')}`);
  check(/6 holdings with no instrument match are 100\.0% of the market value, above the 5% limit\./.test(cat1 || ''), '1. a High card of the catalogue: 6 holdings, 100.0%, above the 5% limit', cat1);
  check(await page.eval(`Boolean(document.querySelector('#catalogue-results .catalogue-card-high button'))`), '1. the High card has Acknowledge');
  check(/Not run: no IRR file read/.test(cat1) && !/Passed[^.]*no IRR/.test(cat1), '1. the IRR check is "Not run: no IRR file read", never passed');
  check(/^Waiting for the analyst/.test(await page.eval(TEXT('#catalogue-state'))), '1. the gate state in words', await page.eval(TEXT('#catalogue-state')));
  check(/The wording of these checks is a default awaiting the owner\./.test(cat1), '1. the default wording is marked on screen');
  await go('overview');
  const gate1 = await page.waitFor(TEXT('#downloads-gate'));
  check((await page.eval(DECK_DISABLED)) && /above the 5% limit/.test(gate1), '1. the Downloads panel: the downloads are not available and name the High result', gate1);

  // 2
  await go('uploads');
  check(await page.eval(FOCUS('#catalogue-results .catalogue-card-high button')), '2. Acknowledge takes the focus');
  await page.press('Enter');
  const card2 = await page.waitFor(`/Acknowledged on /.test(${TEXT('#catalogue-results .catalogue-card-high')}) && ${TEXT('#catalogue-results .catalogue-card-high')}`);
  check(Boolean(card2) && !(await page.eval(`Boolean(document.querySelector('#catalogue-results .catalogue-card-high button'))`)), '2. acknowledged: "Acknowledged on <time>", no button', card2);
  check(await page.eval(`document.activeElement !== document.body`), '2. the focus did not fall to the body');
  await go('overview');
  check(!(await page.eval(DECK_DISABLED)), '2. the Downloads panel: the downloads are available', await page.eval(TEXT('#downloads-gate')));

  // 3
  await load(true);
  const tick3 = await page.waitFor(`Boolean(document.getElementById('catalogue-not-run-tick')) && ${TEXT('#catalogue-tick')}`);
  check(/matching has not run for every included holding/.test(tick3 || '') && /no IRR file read/.test(tick3 || ''), '3. one tick box naming both checks and why each did not run', tick3);
  check(await page.eval(`document.getElementById('catalogue-not-run-tick').checked === false`), '3. not ticked');
  await go('overview');
  const gate3 = await page.waitFor(TEXT('#downloads-gate'));
  check((await page.eval(DECK_DISABLED)) && /Two High checks did not run/.test(gate3), '3. the Downloads panel: the downloads are blocked with the not-run reason', gate3);
  await go('uploads');
  check(await page.eval(FOCUS('#catalogue-not-run-tick')), '3. the tick box takes the focus');
  await page.press('Space');
  const ticked = await page.waitFor(`(() => { const t = document.getElementById('catalogue-not-run-tick'); return t && t.checked && t.disabled && /Ticked on /.test(${TEXT('#catalogue-tick')}); })()`);
  check(ticked, '3. ticked: checked, disabled, "Ticked on <time>"', await page.eval(TEXT('#catalogue-tick')));
  await go('overview');
  check(!(await page.eval(DECK_DISABLED)), '3. the Downloads panel: the downloads are available after the tick', await page.eval(TEXT('#downloads-gate')));

  // 4
  await go('uploads');
  await page.eval(`window.__w51Ctx = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function () { throw new Error('forced by the browser check <b>w51</b>'); }; true`);
  await go('overview');
  const card4 = await page.waitFor(`Boolean(document.getElementById('error-card-overview')) && ${TEXT('#error-card-overview')}`);
  check(/^Section 2, Portfolio overview, could not be shown/.test(card4 || ''), '4. section 2 shows its error card with its number and title', card4);
  check(/Error: forced by the browser check <b>w51<\/b>/.test(card4 || '') && !(await page.eval(`Boolean(document.querySelector('#error-card-overview b'))`)), '4. the message is shown as text, not markup');
  check(/The rest of the page still works/.test(card4 || ''), '4. "the rest of the page still works"');
  check((await page.eval(DECK_DISABLED)) && /Section 2, Portfolio overview, could not be shown/.test(await page.eval(TEXT('#downloads-gate'))),
    '4. the Downloads panel (ticket W90): the downloads are blocked and name section 2', await page.eval(TEXT('#downloads-gate')));
  check(await page.eval(`Boolean(document.querySelector('nav a[data-section="uploads"]')) && Boolean(document.querySelector('.review-bar'))`), '4. the navigation and the review bar stay');
  // W-51b: Try again with the cause still there brings the card back; with the cause gone, the section shows again
  await page.eval(`document.getElementById('error-card-overview-retry').click(); true`);
  await sleep(600);
  check(await page.eval(`Boolean(document.getElementById('error-card-overview'))`), '4. Try again while the cause stands: the card comes back');
  await page.eval(`HTMLCanvasElement.prototype.getContext = window.__w51Ctx; true`);
  await page.eval(`document.getElementById('error-card-overview-retry').click(); true`);
  check(await page.waitFor(`Boolean(document.getElementById('allocation-table')) && !document.getElementById('error-card-overview')`), '4. Try again with the cause gone: section 2 shows again');
  await page.eval(`HTMLCanvasElement.prototype.getContext = function () { throw new Error('forced by the browser check <b>w51</b>'); }; true`);
  await go('uploads');
  check(await page.waitFor(`Boolean(document.getElementById('catalogue-results'))`), '4. section 1 still shows (the Validation group)');
  await go('analytics');
  check(await page.waitFor(`/The equity look-through/.test(document.getElementById('analytics')?.innerText ?? '') && !document.querySelector('.error-card')`), '4. section 4 still shows (its own sentence: this page run has no look-through data)', await page.eval(`(document.getElementById('analytics')?.innerText ?? '').slice(0, 400)`));
  await page.eval(`HTMLCanvasElement.prototype.getContext = window.__w51Ctx; true`);
  await go('overview');
  check(await page.waitFor(`Boolean(document.getElementById('allocation-table')) && !document.getElementById('error-card-overview')`), '4. with the canvas restored, section 2 shows again');
  check(!(await page.eval(DECK_DISABLED)), '4. section 2 shown again: the downloads are available again', await page.eval(TEXT('#downloads-gate')));

  // 5
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '5. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '5. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `error-cards.cdp: ${failed} of ${results.length} checks FAILED` : `error-cards.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
