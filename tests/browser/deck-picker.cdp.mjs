#!/usr/bin/env node
// covers: W-7 U-45 U-46 U-47 U-68 M9a (A31: the deck picker, in the Downloads panel under the review bar since ticket W90, on the built page)
// deck-picker.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome
// with a fresh profile, deleted at the end. Synthetic books only (tests/fixtures/make-books.ts), written to a temporary
// folder and deleted at the end; nothing leaves this machine. Local only, not part of CI, as the other *.cdp.mjs scripts.
//
//   node tests/browser/deck-picker.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks:
//   1. syn-standard accepted (as-on 30 Sep 2026): the Presentation group shows the default note, the scope, the sections
//      with their slides and states; the deck downloads are blocked with the gate's reasons until the High result is
//      acknowledged;
//      a click and Enter on a refused button start no download (W-56b C2); the scope gaps are named (F4);
//   2. acknowledged: a pick (C-01 off) changes "n slides selected"; with the title C-02 off too (W-120: the Opening section
//      holds both), the section tick of Opening reads off;
//   3. each kind of download by a real click: the full deck, the selected slides, Portfolio overview: the file saved under
//      the screen's name, a zip package of more than 0 bytes;
//   4. nothing selected (every picked slide ticked off): the reason is shown and a click starts no download;
//   5. no console error, exception or log error; no request but the page itself;
//   6. A33 (M4c): AMC allocation can be picked (syn-standard's funds have a fund house); Equity analytics, Debt analytics and
//      Overlap matrix are unavailable with their reasons (syn-standard's made-up schemes have no look-through record);
//   7. A35 (M5): Review snapshot and Observations can be picked; SWOT unavailable with its reason.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { allowDownloads, findBrowser, launch, openPage, sleep } from './lib/cdp.mjs';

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
const CENTRE = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`;
const DISABLED = (id) => `document.getElementById(${JSON.stringify(id)})?.getAttribute('aria-disabled') === 'true'`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'a31-books-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'a31-profile-'));
const saved = fs.mkdtempSync(path.join(os.tmpdir(), 'a31-downloads-'));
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
  const nextDownload = await allowDownloads(browser.cdp, saved);
  const go = async (id) => { await page.eval(`location.hash = '#${id}'`); await sleep(500); };
  // Ticket W90: the picker is in the Downloads panel under the review bar; the bar's button opens it (it stays open).
  const openPanel = async () => {
    if (await page.eval(`document.getElementById('top-downloads')?.getAttribute('aria-expanded') === 'true'`)) return;
    await page.click(await page.eval(CENTRE('#top-downloads')));
    await sleep(300);
  };
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
  await page.setFiles('#base-file-input', [book]);
  await page.waitFor(`(() => { const c = document.querySelector('#group-base-file .chip'); return Boolean(c && c.textContent !== 'No file'); })()`, 20000);
  await sleep(300);
  await page.eval(FOCUS('#accept-file'));
  await page.press('Enter');
  await page.waitFor(`(document.querySelector('#group-base-file .chip')?.textContent ?? null) === 'Accepted'`, 10000);
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(400);

  // 1
  await go('overview');
  await openPanel();
  const group = await page.waitFor(`Boolean(document.getElementById('deck-picker')) && ${TEXT('#group-presentation')}`, 10000);
  check(/Default awaiting the owner: where this group sits inside the Downloads panel\./.test(group || ''), '1. the Presentation group says where it sits is a default awaiting the owner', (group || '').slice(0, 200));
  check(/Deck scope: Family/.test(await page.eval(TEXT('#deck-scope'))), '1. the deck scope is the family', await page.eval(TEXT('#deck-scope')));
  check(/Asset allocation/.test(group || '') && /Unavailable: Not built yet in this version/.test(group || '') && /Always in a deck/.test(group || ''), '1. the sections with their slides and states');
  const gate1 = await page.eval(TEXT('#deck-gate'));
  check((await page.eval(DISABLED('deck-download-full'))) && /above the 5% limit/.test(gate1), '1. the deck downloads are blocked with the gate\'s reasons', gate1);
  // W-56b C2: a click on, and Enter on, a button the gate refuses: no file, the reasons stay shown.
  {
    const none = nextDownload(3000);
    await page.click(await page.eval(CENTRE('#deck-download-full')));
    // W-56c (code FU-4): the focus result is checked, so the Enter check cannot pass without the button focused (a
    // refused button is aria-disabled, not disabled: it takes the focus).
    const focused = await page.eval(FOCUS('#deck-download-section-portfolio-overview'));
    await page.press('Enter');
    let started = true;
    try { await none; } catch { started = false; }
    check(focused === true && !started && /above the 5% limit/.test(await page.eval(TEXT('#deck-gate'))),
      '1. a click and Enter on a refused (focused) button: no file, the reasons shown', { focused, started });
  }
  check(/Not in a deck for this scope: Holdings/.test(await page.eval(TEXT('#deck-scope-gaps'))), '1. the built slides this scope leaves out are named above the buttons', await page.eval(TEXT('#deck-scope-gaps')));
  await go('uploads');
  await page.eval(FOCUS('#catalogue-results .catalogue-card-high button'));
  await page.press('Enter');
  await page.waitFor(`/Acknowledged on /.test(${TEXT('#catalogue-results .catalogue-card-high')})`);
  await go('overview');
  check(!(await page.eval(DISABLED('deck-download-full'))), '1. acknowledged: the full deck download is available', await page.eval(TEXT('#deck-gate')));

  // 6 (A33)
  {
    const g = await page.eval(TEXT('#group-presentation'));
    const amc = await page.eval(`(() => { const el = document.getElementById('deck-pick-C-11'); return Boolean(el) && !el.disabled; })()`);
    check(amc && /AMC allocation/.test(g) && /Equity analytics/.test(g) && /Unavailable: This scope has no equity looked through/.test(g)
      && /Unavailable: This scope has no debt looked through/.test(g) && /Unavailable: Fewer than two funds of this scope have a company list/.test(g),
      '6. AMC allocation can be picked; Equity analytics, Debt analytics and Overlap matrix unavailable with their reasons', { amc, g: g.slice(0, 300) });
  }

  // 7 (A35): Review snapshot (Review Only mode) and Observations (CON-01 fired for the family) can be picked; the SWOT is
  // unavailable with its reason (no fired rule of syn-standard has a SWOT pointer).
  {
    const g = await page.eval(TEXT('#group-presentation'));
    const on = (id) => page.eval(`(() => { const el = document.getElementById('deck-pick-${id}'); return Boolean(el) && !el.disabled; })()`);
    const c07 = await on('C-07');
    const c13 = await on('C-13');
    const c14 = await on('C-14');
    check(c07 && c13 && !c14 && /Unavailable: No fired observation of this scope has a SWOT pointer/.test(g),
      '7. Review snapshot and Observations can be picked; SWOT unavailable with its reason', { c07, c13, c14 });
  }

  // 2
  const before = await page.eval(TEXT('#deck-selected'));
  await page.click(await page.eval(CENTRE('#deck-pick-C-01')));
  await sleep(400);
  const after = await page.eval(TEXT('#deck-selected'));
  check(before !== after && /^1 slide selected|^\d+ slides selected/.test(after), '2. a pick changes "n slides selected"', { before, after });
  await page.click(await page.eval(CENTRE('#deck-pick-C-02'))); // W-120: the title slide is in Opening too
  await sleep(400);
  check(await page.eval(`document.getElementById('deck-pick-C-01').checked === false && document.getElementById('deck-pick-C-02').checked === false && document.getElementById('deck-section-opening').checked === false`), '2. the slides and their section tick read off');

  // 3
  for (const [id, re] of [['deck-download-full', /^Family_Portfolio_Review_2026-09-30_PREVIEW\.pptx$/], ['deck-download-picked', /^Family_Selected_Slides_2026-09-30_PREVIEW\.pptx$/], ['deck-download-section-portfolio-overview', /^Family_Portfolio_overview_2026-09-30_PREVIEW\.pptx$/]]) {
    const done = nextDownload(30000);
    await page.click(await page.eval(CENTRE(`#${id}`)));
    let dl;
    try { dl = await done; } catch { dl = { state: 'no download within 30 s', name: null, file: null }; }
    await sleep(300);
    const bytes = dl.file && fs.existsSync(dl.file) ? fs.readFileSync(dl.file) : null;
    check(dl.state === 'completed' && re.test(dl.name ?? '') && bytes !== null && bytes.length > 0 && bytes[0] === 0x50 && bytes[1] === 0x4b,
      `3. ${id}: saved as ${dl.name}, ${bytes ? bytes.length : 0} bytes`, { state: dl.state, name: dl.name });
  }

  // 4
  const on = await page.eval(`[...document.querySelectorAll('#deck-picker input[id^="deck-pick-"]')].filter((x) => x.checked && !x.disabled).map((x) => x.id)`);
  for (const id of on) { await page.click(await page.eval(CENTRE(`#${id}`))); await sleep(300); }
  const detail = await page.eval(TEXT('#deck-detail-picked'));
  check(/Nothing selected: no content slide would be in the deck/.test(detail) && (await page.eval(DISABLED('deck-download-picked'))), '4. nothing selected: the reason is shown, the button is not available', detail);
  const none = nextDownload(3000);
  await page.click(await page.eval(CENTRE('#deck-download-picked')));
  let started = true;
  try { await none; } catch { started = false; }
  check(!started, '4. a click starts no download');

  // 5
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '5. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '5. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile, saved]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `deck-picker.cdp: ${failed} of ${results.length} checks FAILED` : `deck-picker.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
