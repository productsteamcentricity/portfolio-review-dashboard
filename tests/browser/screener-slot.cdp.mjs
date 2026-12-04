#!/usr/bin/env node
// covers: E-126 AC-16 M10 D-026 (W-45: the MF Screener data pack slot of section 1 on the built page)
// screener-slot.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or
// Chrome with a fresh profile, deleted at the end. Synthetic packs only (tests/fixtures/make-screener-pack.ts), written to
// a temporary folder and deleted at the end: no real pack, and nothing from one, is read or written (D-026). Local only,
// not part of CI, as the other *.cdp.mjs scripts.
//
//   node tests/browser/screener-slot.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks:
//   1. on opening: the review bar says "MF Screener data: not loaded"; the slot carries the absence sentence;
//   2. a synthetic pack of cycle 2026-10-15 picked in the slot: "Stored", the review bar shows "cycle 15 Oct 2026", the
//      source register lists the pack at "Review (accepted)";
//   3. after a reload the review bar still shows its cycle (the browser's IndexedDB kept it);
//   4. a tampered pack: refused at Validate naming funds.json; the stored pack is kept;
//   5. Remove: "not loaded" again; section 5 carries the absence sentence;
//   6. no fund name or pack field in the text of sections 1, 2, 4 and 5; no console error, exception or log error; no request but the page.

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

const results = [];
const check = (ok, message, detail) => {
  results.push({ ok: Boolean(ok), message });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}${ok || detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
};

const BAR = `document.getElementById('review-screener-status')?.textContent ?? null`;
const SLOT = `document.getElementById('group-screener-pack')?.textContent ?? ''`;
const CHIP = `document.querySelector('#screener-pack-slot .chip')?.textContent ?? null`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w45-packs-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w45-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const oct = path.join(dir, 'pr-datapack_2026-10-15.zip');
  const bad = path.join(dir, 'pr-datapack_2026-11-15.zip');
  fs.writeFileSync(oct, makeScreenerPack({ cycle: '2026-10-15', monthEnds: ['2026-09-30'] }));
  fs.writeFileSync(bad, makeScreenerPack({ cycle: '2026-11-15', monthEnds: ['2026-10-31'], tamper: (b) => { const f = b.get('funds.json'); f[Math.floor(f.length / 2)] ^= 0x01; } }));

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  const url = pathToFileURL(DIST).href;
  await page.navigate(`${url}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);

  // 1
  const bar1 = await page.waitFor(`(${BAR}) === 'MF Screener data: not loaded' ? ${BAR} : null`);
  check(bar1 === 'MF Screener data: not loaded', '1. the review bar says "MF Screener data: not loaded"', bar1);
  const slot1 = await page.eval(SLOT);
  check(slot1.includes('MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown.'), '1. the slot carries the absence sentence naming the slot');

  // 2
  await page.setFiles('#screener-pack-input', [oct]);
  const chip2 = await page.waitFor(`(${CHIP}) === 'Stored' ? ${CHIP} : null`, 20000);
  check(chip2 === 'Stored', '2. the synthetic 2026-10-15 pack is stored', await page.eval(SLOT));
  const bar2 = await page.eval(BAR);
  check(/^MF Screener data: cycle 15 Oct 2026, /.test(bar2 ?? ''), '2. the review bar shows the cycle 15 Oct 2026', bar2);
  const reg2 = await page.eval(`document.getElementById('group-sources')?.textContent ?? ''`);
  check(/MF Screener data pack/.test(reg2) && /Review \(accepted\)/.test(reg2), '2. the source register lists the pack at Review');

  // 3
  await page.reload();
  const bar3 = await page.waitFor(`/cycle 15 Oct 2026/.test(${BAR} ?? '') ? ${BAR} : null`);
  check(/^MF Screener data: cycle 15 Oct 2026/.test(bar3 ?? ''), '3. after a reload the review bar still shows the cycle', bar3);

  // 4
  await page.setFiles('#screener-pack-input', [bad]);
  const chip4 = await page.waitFor(`/^Refused/.test(${CHIP} ?? '') ? ${CHIP} : null`, 20000);
  const slot4 = await page.eval(SLOT);
  check(chip4 === 'Refused: the stored pack is kept' && /funds\.json/.test(slot4), '4. a tampered pack is refused naming funds.json', { chip4 });
  check(/cycle 15 Oct 2026/.test(await page.eval(BAR) ?? ''), '4. the stored pack is kept');

  // 5
  await page.eval(`document.getElementById('screener-pack-remove').click()`);
  const bar5 = await page.waitFor(`(${BAR}) === 'MF Screener data: not loaded' ? ${BAR} : null`);
  check(bar5 === 'MF Screener data: not loaded', '5. Remove: "not loaded" again', bar5);
  await page.eval(`location.hash = '#holdings'`);
  const s5 = await page.waitFor(`document.getElementById('s5-screener-absence')?.textContent ?? null`);
  check(/^MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown\. Load it in the "MF Screener data pack" slot of section 1/.test(s5 ?? ''), '5. section 5 carries the absence sentence', s5);

  // 6
  // the page's text in every section (the reader's own schema lines in the script name the pack's fields, so the text is read)
  const text = await page.eval(`(async () => { let t = ''; for (const id of ['uploads', 'overview', 'analytics', 'holdings']) { location.hash = '#' + id; await new Promise((r) => setTimeout(r, 300)); t += document.body.innerText; } return t; })()`);
  check(text.length > 0 && !/Fixture AMC|FIXTURE-SCREENER-PACK|centricity_score/.test(text), '6. no fund name or pack field of the pack in the text of any section');
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '6. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '6. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `screener-slot.cdp: ${failed} of ${results.length} checks FAILED` : `screener-slot.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
