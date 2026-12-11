#!/usr/bin/env node
// covers: U-04 KI-089
// repick.cdp.mjs (W-113): picking the same base file twice, and a different file after Remove, on the built page
// (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome with a fresh profile, deleted at
// the end. File mode, no server. Synthetic base files only (tests/fixtures/make-books.ts), written to a temporary folder and
// deleted at the end. Local only, not part of CI (the pattern of CI does not match *.cdp.mjs); the store-level proof of the
// same rule is tests/regression/ki-089-repick-same-file.test.ts, which this script re-points to the browser and does not
// duplicate.
//
//   node tests/browser/repick.cdp.mjs [--browser <exe>] [--json <file>]
//
// Expected values, worked out by hand from the rules of the slot (app/src/ui/upload-slot.ts slotView and shownStage):
//   - before a file: chip "No file", the stage strip at Upload;
//   - a file read and not yet accepted: chip "Read, waiting for Accept", the strip at Preview;
//   - accepted: chip "Accepted", the strip at Review;
//   - KI-089: every pick remounts the file input (a new element), so the same file can be picked again, and the second pick
//     starts a complete stage cycle again from the start: the chip goes back from "Accepted" to "Read, waiting for Accept",
//     the strip from Review back to Preview, and Accept is needed again;
//   - after Remove: "No file" and Upload; a different file picked then runs the same cycle and is named in the status line.
// No console error, exception or log error, no request but the page (a pick reads the file in the browser only).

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

const SLOT = `(() => {
  const g = document.getElementById('group-base-file');
  const cur = g ? g.querySelector('.stage-current') : null;
  return {
    chip: g?.querySelector('.chip')?.textContent ?? null,
    status: document.getElementById('base-file-status')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
    acceptUnavailable: document.getElementById('accept-file')?.getAttribute('aria-disabled') === 'true',
    stage: cur ? cur.textContent.split(',')[0].replace('✓', '').trim() : null,
  };
})()`;
// An element marker: the input that was on the page before a pick carries it; a remounted input does not.
const MARK_INPUT = `(() => { const el = document.getElementById('base-file-input'); el.__marked = true; return true; })()`;
const INPUT_IS_NEW = `document.getElementById('base-file-input') && document.getElementById('base-file-input').__marked !== true`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w113-repick-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w113-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { syntheticFixtures, overviewFixtures } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const xlsx = loadSheetJS();
  const all = [...syntheticFixtures(xlsx), ...overviewFixtures(xlsx)];
  const files = {};
  for (const id of ['syn-standard', 'syn-single-entity']) {
    const f = all.find((x) => x.id === id);
    if (!f) throw new Error(`no fixture ${id}`);
    files[id] = path.join(dir, `${id}.xlsx`);
    fs.writeFileSync(files[id], f.bytes);
  }

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  await page.viewport(1440, 900);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);

  // Picks a file and waits until the slot shows the "read, waiting for Accept" state of THAT file with a new input.
  const pick = async (file, step) => {
    await page.eval(MARK_INPUT);
    await page.setFiles('#base-file-input', [file]);
    const name = JSON.stringify(path.basename(file));
    const ok = await page.waitFor(`(${INPUT_IS_NEW}) && document.getElementById('base-file-status')?.textContent.includes(${name}) && document.querySelector('#group-base-file .chip')?.textContent === 'Read, waiting for Accept' ? true : null`, 20000).catch(() => null);
    const s = await page.eval(SLOT);
    check(ok === true, `${step}: the pick is read: chip "Read, waiting for Accept", the file named, a new file input element`, s);
    check(s.stage === 'Preview', `${step}: the stage strip is at Preview`, s);
    check(s.acceptUnavailable === false, `${step}: Accept is available again (a new cycle needs it)`, s);
  };
  const accept = async (step) => {
    await page.eval(`document.getElementById('accept-file').focus()`);
    await page.press('Enter');
    const ok = await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Accepted' ? true : null`, 10000).catch(() => null);
    await sleep(300);
    const s = await page.eval(SLOT);
    check(ok === true && s.stage === 'Review', `${step}: Accept gives chip "Accepted" and the strip at Review`, s);
  };

  const s0 = await page.eval(SLOT);
  check(s0.chip === 'No file' && s0.stage === 'Upload' && s0.acceptUnavailable, '0. before a file: chip "No file", the strip at Upload, Accept not available', s0);

  // KI-089: the same file twice, two complete cycles
  await pick(files['syn-standard'], '1. first pick of syn-standard');
  await accept('1. first cycle');
  await pick(files['syn-standard'], '2. the same file picked again (KI-089)');
  const again = await page.eval(SLOT);
  check(again.chip !== 'Accepted' && again.stage !== 'Review', '2. the second pick did not stay on the first cycle\'s Accepted / Review', again);
  await accept('2. second cycle');

  // A different file after Remove
  await page.eval(`document.getElementById('remove-file').click()`);
  const removed = await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'No file' ? true : null`, 10000).catch(() => null);
  const s3 = await page.eval(SLOT);
  check(removed === true && s3.stage === 'Upload' && s3.acceptUnavailable, '3. Remove: chip "No file", the strip at Upload, Accept not available', s3);
  await pick(files['syn-single-entity'], '3. a different file (syn-single-entity) after Remove');
  await accept('3. third cycle');
  const s4 = await page.eval(SLOT);
  check(/syn-single-entity\.xlsx/.test(s4.status ?? '') && !/syn-standard/.test(s4.status ?? ''), '3. the status line names the new file and not the first', s4);

  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '4. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '4. no request but the page itself', foreign);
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
console.log(failed ? `repick.cdp: ${failed} of ${results.length} checks FAILED` : `repick.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
