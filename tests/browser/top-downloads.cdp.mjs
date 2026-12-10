#!/usr/bin/env node
// covers: U-45 U-46 U-47 U-68 KI-394 (ticket W90: the Downloads button in the review bar and its panel, on the built page)
// top-downloads.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome
// with a fresh profile, deleted at the end. Synthetic books only (tests/fixtures/make-books.ts), written to a temporary
// folder and deleted at the end; nothing leaves this machine. Local only, not part of CI, as the other *.cdp.mjs scripts.
//
//   node tests/browser/top-downloads.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks (real keys and clicks):
//   1. no base file: the button is in the review bar, closed, never disabled; Enter opens the panel and puts the focus on
//      it (a visible ring); Tab reaches the slide download first, which is not available and is described by the reason
//      "No accepted review."; Escape closes and the focus is back on the button; Space opens again;
//   2. syn-standard accepted, as-on 30 Sep 2026, the High result acknowledged: the Tab order inside the panel follows the
//      page (the slide, the workbook, the deck picker's ticks, its downloads), each with a visible ring; Tab out of the
//      panel leaves it open;
//   3. at 1280 x 800 and 1024 x 768, at the end of a long section, the panel open: the review bar is pinned just under the
//      header (8 to 20 px), the button and the panel are on screen and nothing in the bar overlaps; the page does not
//      scroll sideways; a section change keeps the panel open and puts the focused heading under the block, in view
//      (headingTop + 40 <= innerHeight); the same with the panel closed;
//   4. the workbook by a real click: while it is prepared the button in the bar is busy and Escape does not close the
//      panel; the file is saved; the focus stays on the workbook button;
//   5. at 320 px: nothing pinned, the panel in the page flow, no sideways scroll;
//   6. no console error, exception or log error; no request but the page itself.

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
const TAB_CENTRE = (id) => `(() => {
  const a = document.querySelector('nav a[data-section="${id}"]');
  const row = a.closest('.nav-sections'); // where the tab row scrolls sideways (1024 px), bring the tab into it first
  if (row && row.scrollWidth > row.clientWidth) row.scrollLeft = a.offsetLeft - row.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
  const r = a.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`;
/** What has focus, whether it shows a ring (an outline that is drawn), and whether it is hidden under the pinned header. */
const FOCUSED = `(() => {
  const f = document.activeElement;
  if (!f || f === document.body) return { id: 'body' };
  const cs = getComputedStyle(f);
  const r = f.getBoundingClientRect();
  return { id: f.id || f.tagName, ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1, top: Math.round(r.top), bottom: Math.round(r.bottom), inPanel: Boolean(f.closest('#downloads-panel')) };
})()`;
const STATE = `(() => {
  const b = document.getElementById('top-downloads');
  const p = document.getElementById('downloads-panel');
  return { expanded: b?.getAttribute('aria-expanded') ?? null, disabled: Boolean(b?.disabled) || b?.getAttribute('aria-disabled') === 'true', busy: b?.getAttribute('aria-busy') ?? null, hidden: p ? p.hidden : null };
})()`;
// Makes the section on screen long (a test-only spacer inside its panel) and scrolls to its end.
const LONG_AND_SCROLLED = `(() => {
  const panel = document.querySelector('#app .panel');
  if (!panel.querySelector('.spike-spacer')) {
    const spacer = document.createElement('div');
    spacer.className = 'spike-spacer';
    spacer.setAttribute('aria-hidden', 'true');
    spacer.style.height = '3000px';
    panel.appendChild(spacer);
  }
  scrollTo(0, document.documentElement.scrollHeight);
  return Math.round(scrollY);
})()`;
const LAYOUT = `(() => {
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
  const header = rect(document.querySelector('.app-header'));
  const bar = rect(document.querySelector('.review-bar'));
  const block = document.querySelector('.top-bar');
  const button = document.getElementById('top-downloads');
  const b = rect(button);
  const panel = document.getElementById('downloads-panel');
  const p = panel && !panel.hidden ? rect(panel) : null;
  const items = [...document.querySelectorAll('.review-bar > *')].map((el) => ({ el: el.id || el.className, r: el.getBoundingClientRect() })).filter((x) => x.r.width > 0);
  const overlaps = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i].r; const c = items[j].r;
    if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) overlaps.push(items[i].el + ' / ' + items[j].el);
  }
  const hit = b ? document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2) : null;
  const h2 = document.querySelector('#app h2');
  const f = document.activeElement;
  return {
    position: block ? getComputedStyle(block).position : null, header, bar, button: b, panel: p, overlaps,
    buttonOnTop: Boolean(hit && (hit === button || button.contains(hit))),
    innerWidth, innerHeight, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    blockBottom: rect(block)?.bottom ?? null, heading: h2 ? h2.id : null, headingTop: h2 ? Math.round(h2.getBoundingClientRect().top) : null,
    focused: !f || f === document.body ? 'body' : (f.id || f.tagName), scrollY: Math.round(scrollY),
  };
})()`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w90-books-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w90-profile-'));
const saved = fs.mkdtempSync(path.join(os.tmpdir(), 'w90-downloads-'));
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
  const tab = async (id) => {
    await page.click(await page.eval(TAB_CENTRE(id)));
    await page.waitFor(`document.activeElement?.id === '${id}-title'`, 5000);
    await sleep(200);
  };
  await page.viewport(1440, 900);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);

  // 1
  const s0 = await page.eval(STATE);
  check(s0.expanded === 'false' && !s0.disabled && s0.hidden === true && await page.eval(`Boolean(document.querySelector('.review-bar #top-downloads'))`),
    '1. the Downloads button is in the review bar, closed, not disabled; the panel hidden', s0);
  await page.eval(FOCUS('#top-downloads'));
  await page.press('Enter');
  await sleep(300);
  const s1 = await page.eval(STATE);
  const f1 = await page.eval(FOCUSED);
  check(s1.expanded === 'true' && s1.hidden === false && f1.id === 'downloads-panel' && f1.ring, '1. Enter opens the panel and the focus moves to it, with a visible ring', { s1, f1 });
  await page.press('Tab');
  const f2 = await page.eval(FOCUSED);
  const why = await page.eval(`(() => { const b = document.getElementById('download-deck'); return { off: b.getAttribute('aria-disabled'), by: b.getAttribute('aria-describedby'), text: ${TEXT('#downloads-gate')} }; })()`);
  check(f2.id === 'download-deck' && f2.ring && why.off === 'true' && why.by === 'downloads-gate' && why.text === 'Exports are blocked until these are resolved:No accepted review.',
    '1. Tab reaches the slide download, not available, described by "No accepted review."', { f2, why });
  await page.press('Escape');
  await sleep(200);
  const s2 = await page.eval(STATE);
  const f3 = await page.eval(FOCUSED);
  check(s2.expanded === 'false' && s2.hidden === true && f3.id === 'top-downloads' && f3.ring, '1. Escape inside the panel closes it and puts the focus on the button', { s2, f3 });
  await page.press('Space');
  await sleep(300);
  check((await page.eval(STATE)).hidden === false && (await page.eval(FOCUSED)).id === 'downloads-panel', '1. Space opens it again');
  await page.eval(FOCUS('#top-downloads'));
  await page.press('Escape');
  await sleep(200);
  check((await page.eval(STATE)).hidden === true && (await page.eval(FOCUSED)).id === 'top-downloads', '1. Escape on the button closes it');

  // 2
  await page.setFiles('#base-file-input', [book]);
  await page.waitFor(`(() => { const c = document.querySelector('#group-base-file .chip'); return Boolean(c && c.textContent !== 'No file'); })()`, 20000);
  await sleep(300);
  await page.eval(FOCUS('#accept-file'));
  await page.press('Enter');
  await page.waitFor(`(document.querySelector('#group-base-file .chip')?.textContent ?? null) === 'Accepted'`, 10000);
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(400);
  await page.eval(FOCUS('#catalogue-results .catalogue-card-high button'));
  await page.press('Enter');
  await page.waitFor(`/Acknowledged on /.test(${TEXT('#catalogue-results .catalogue-card-high')})`);
  await page.eval(FOCUS('#top-downloads'));
  await page.press('Enter');
  await sleep(300);
  const order = [];
  let ringless = 0;
  for (let i = 0; i < 80; i++) {
    await page.press('Tab');
    const f = await page.eval(FOCUSED);
    if (!f.inPanel) { order.push(`(out) ${f.id}`); break; }
    if (!f.ring && !/^deck-(pick|section)-/.test(f.id)) ringless++; // a checkbox shows the browser's own focus ring
    order.push(f.id);
  }
  const inPanel = order.filter((x) => !x.startsWith('(out)'));
  const firstDeck = inPanel.findIndex((x) => x.startsWith('deck-download-'));
  const lastPick = inPanel.map((x) => /^deck-(pick|section)-/.test(x)).lastIndexOf(true);
  check(inPanel[0] === 'download-deck' && inPanel[1] === 'download-workbook' && inPanel[2]?.startsWith('deck-') && lastPick < firstDeck && firstDeck > 0 && ringless === 0,
    `2. the Tab order in the panel: the slide, the workbook, the ${lastPick - 1} slide ticks, then the deck downloads; every button with a visible ring`, { order, ringless });
  console.log(`  Tab order: ${inPanel.slice(0, 4).join(', ')} ... ${inPanel.slice(firstDeck).join(', ')}; then ${order[order.length - 1]}`);
  check((await page.eval(STATE)).hidden === false, '2. Tab out of the panel leaves it open');

  // 3
  for (const [w, h] of [[1280, 800], [1024, 768]]) {
    await page.viewport(w, h);
    for (const open of [true, false]) {
      if ((await page.eval(STATE)).hidden === open) { await page.click(await page.eval(CENTRE('#top-downloads'))); await sleep(300); }
      for (const [from, to] of [['uploads', 'overview'], ['overview', 'holdings']]) {
        if ((await page.eval(`document.activeElement?.id`)) !== `${from}-title`) await tab(from);
        await page.eval(LONG_AND_SCROLLED);
        await sleep(200);
        const end = await page.eval(LAYOUT);
        const gap = end.bar.top - end.header.bottom;
        check(end.position === 'sticky' && gap >= 8 && gap <= 20 && end.buttonOnTop && end.button.bottom <= end.innerHeight && end.overlaps.length === 0 && !end.sideways
          && (!open || (end.panel && end.panel.top >= end.bar.bottom && end.panel.bottom <= end.innerHeight)),
          `3. ${w} px, panel ${open ? 'open' : 'closed'}, end of section ${from}: the bar pinned ${gap} px under the header, the button on top and on screen, nothing overlaps, no sideways scroll`, end);
        await tab(to);
        const after = await page.eval(LAYOUT);
        check(after.focused === `${to}-title` && (await page.eval(STATE)).hidden === !open && after.headingTop >= after.blockBottom && after.headingTop + 40 <= after.innerHeight
          && after.bar.top - after.header.bottom >= 8 && after.bar.top - after.header.bottom <= 20,
          `3. ${w} px, panel ${open ? 'open' : 'closed'}: a click on tab ${to} keeps the panel as it was and puts the focused heading under the block, in view`, after);
      }
    }
  }
  await page.viewport(1440, 900);

  // 4
  if ((await page.eval(STATE)).hidden) { await page.click(await page.eval(CENTRE('#top-downloads'))); await sleep(300); }
  // The workbook of syn-standard is made in well under a second, too fast for a key press sent from here to land while it
  // is prepared: the page itself waits for the busy state and then sends Escape (a keydown event) to the focused button and
  // to the bar's button, and reads the panel at once.
  const done = nextDownload(30000);
  const at = await page.eval(CENTRE('#download-workbook'));
  await page.eval(`window.__w90 = new Promise((resolve) => {
    const top = document.getElementById('top-downloads');
    const panel = document.getElementById('downloads-panel');
    const seen = () => {
      if (top.getAttribute('aria-busy') !== 'true') return;
      observer.disconnect();
      const focused = document.activeElement?.id ?? null;
      const label = document.getElementById('download-workbook').textContent;
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      top.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      top.click();
      resolve({ focused, label, hidden: panel.hidden, expanded: top.getAttribute('aria-expanded') });
    };
    const observer = new MutationObserver(seen);
    observer.observe(top, { attributes: true, attributeFilter: ['aria-busy'] });
    setTimeout(() => { observer.disconnect(); resolve({ timeout: true }); }, 20000);
  }); true`);
  await page.click(at);
  const whileBusy = await page.eval(`window.__w90`);
  let dl;
  try { dl = await done; } catch { dl = { state: 'no download within 30 s', name: null, file: null }; }
  await sleep(400);
  check(whileBusy.focused === 'download-workbook' && whileBusy.label === 'Preparing the workbook' && whileBusy.hidden === false && whileBusy.expanded === 'true'
    && (await page.eval(STATE)).hidden === false,
    '4. while the workbook is prepared: the bar\'s button is busy, the workbook button reads "Preparing the workbook" and keeps the focus; Escape and a click on the bar\'s button do not close the panel', whileBusy);
  check(dl.state === 'completed' && /_Portfolio_Overview_2026-09-30_PREVIEW\.xlsx$/.test(dl.name ?? ''), `4. the workbook is saved as ${dl.name}`, dl);
  const f4 = await page.eval(FOCUSED);
  check(f4.id === 'download-workbook' && (await page.eval(STATE)).busy === null, '4. afterwards the focus is still on the workbook button and nothing is busy', f4);

  // 5
  await page.viewport(320, 640, true);
  await tab('uploads');
  if ((await page.eval(STATE)).hidden) { await page.click(await page.eval(CENTRE('#top-downloads'))); await sleep(300); }
  const narrow = await page.eval(LAYOUT);
  check(narrow.position === 'static' && !narrow.sideways && narrow.panel && narrow.panel.right <= 320 && narrow.overlaps.length === 0,
    '5. 320 px: nothing pinned, the panel in the page flow, no sideways scroll, nothing overlaps in the bar', narrow);
  await page.viewport(1440, 900);

  // 6
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '6. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '6. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile, saved]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `top-downloads.cdp: ${failed} of ${results.length} checks FAILED` : `top-downloads.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
