#!/usr/bin/env node
// covers: U-35
// plan-file.cdp.mjs (CR-0073): "Save plan" and "Load plan" in section 6 of the built page (app/dist/index.html, run `node scripts/build.mjs`
// first), headless Edge or Chrome with a fresh profile deleted at the end, file mode, no server. A synthetic family (syn-standard,
// tests/fixtures/make-books.ts) and every file it saves are written to a temporary folder and deleted at the end. Local only, not part of
// CI (as the other *.cdp.mjs scripts).
//
//   node tests/browser/plan-file.cdp.mjs [--browser <exe>] [--json <file>] [--shots <folder>]
//
// With the KEYBOARD ONLY (the file choice itself is the browser's own window, so the file is put in as that window would): a plan of three
// rows is saved as one download; the page is reloaded, which loses the base file and the plan; both are loaded again and the plan reads as
// before; a plan on the screen is replaced only after the question, whose two answers do what they say, with the focus kept; a file that is
// no plan, a plan of another family and a plan with a row that does not fit each say so, row by row. Throughout: nothing of the plan in the
// browser's storage, no request, no inline style, no console error.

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

const STATE = `(() => {
  const t = (id) => document.getElementById(id)?.textContent.replace(/\\s+/g, ' ').trim() ?? null;
  const boxes = [...document.querySelectorAll('#ws-plan input[type=text], #ws-plan textarea, #ws-plan select')].map((e) => (e.tagName === 'SELECT' ? e.selectedOptions[0]?.textContent : e.value));
  return {
    active: document.activeElement?.id ?? null, rows: document.querySelectorAll('#ws-plan tbody tr[data-key]').length, boxes,
    plan: document.getElementById('ws-plan')?.innerText.replace(/\\s+/g, ' ') ?? null, strip: ['ws-strip-released', 'ws-strip-unallocated', 'ws-strip-total', 'ws-line'].map(t),
    said: t('ws-file-said'), ask: t('ws-file-ask'), lines: [...document.querySelectorAll('#ws-file-lines li')].map((e) => e.textContent),
    save: document.getElementById('ws-save-plan')?.disabled ?? null, styled: document.querySelectorAll('#app section.panel [style]').length,
  };
})()`;
const STORAGE = `(async () => JSON.stringify([
  Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, (await indexedDB.databases()).map((d) => d.name), (await caches?.keys?.().catch(() => [])) ?? [],
]))()`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cr73-plan-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cr73-profile-'));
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
  const nextDownload = await allowDownloads(browser.cdp, path.join(dir, 'saved'));
  const send = (method, params) => browser.cdp.send(method, params, page.sessionId);
  const type = async (text) => { await send('Input.insertText', { text }); await sleep(150); };
  const down = async () => {
    for (const t of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: t, key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 });
    await sleep(250);
  };
  const state = () => page.eval(STATE);
  const focus = (id) => page.eval(`document.getElementById(${JSON.stringify(id)}).focus()`);
  const shot = async (name) => {
    if (!opt('--shots')) return;
    const box = await page.eval(`(() => { const r = document.getElementById('group-rebalancing').getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: Math.min(r.height, 900) }; })()`);
    await page.screenshot(path.join(opt('--shots'), `${name}.png`), box);
  };
  /** The base file chosen and accepted, as on 30 Sep 2026, then section 6: as a new visit begins. */
  const begin = async () => {
    await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
    await page.eval(`location.hash = '#uploads'`);
    await page.setFiles('#base-file-input', [book]);
    await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Read, waiting for Accept' ? true : null`, 20000);
    await focus('accept-file');
    await page.press('Enter');
    await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Accepted' ? true : null`, 10000);
    await page.eval(`(() => { const el = document.getElementById('as-on-date'); el.value = '2026-09-30'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(800);
    await page.eval(`location.hash = '#rebalancing'`);
    await page.waitFor(`document.getElementById('ws-load-plan') ? true : null`, 5000);
  };
  /** "Load plan" by Enter: the browser's file window is asked for, and the file put in as that window would. */
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  const load = async (file) => {
    await focus('ws-load-plan');
    const asked = browser.cdp.waitFor((m) => m.sessionId === page.sessionId && m.method === 'Page.fileChooserOpened', 5000);
    await page.press('Enter');
    const chooser = await asked;
    await page.setFiles('#ws-plan-file', [file]);
    await sleep(400);
    return chooser.params.mode;
  };
  const file = (name, text) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return f; };

  await page.viewport(1440, 900);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  const storageBefore = await page.eval(STORAGE);
  await begin();
  let s = await state();
  check(s.save === true && s.rows === 0 && s.said === null && s.styled === 0, 'an empty plan: "Save plan" is off, "Load plan" is there', s);
  check(JSON.stringify(await page.axNames('#ws-save-plan, #ws-load-plan')) === '["Save plan","Load plan"]', 'the two buttons are named by their words');
  await focus('ws-load-plan');
  await page.press('Tab');
  check(await page.eval(`document.activeElement.id !== 'ws-plan-file'`), 'Tab: the hidden file input is never reached');

  // a plan of three rows, by keyboard: an Exit with a typed fund and "When to sell", a Partial Rebalance by percent, a Top-Up by amount
  await focus('ws-add-exit');
  await page.press('Enter');
  await page.press('Tab');
  await page.press('Enter');
  await sleep(300);
  await page.press('Enter'); // "Choose fund"
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 10000, 20);
  await type('Sample Typed Fund');
  await sleep(300);
  await focus('ws-pick-typed');
  await page.press('Enter');
  await sleep(300);
  await page.press('Tab'); // from the amount of the proposed fund to its percentage
  await type('60');
  await page.press('Tab');
  await focus('ws-row-1-when');
  await down();
  await down();
  await focus('ws-add-partial-rebalance');
  await page.press('Enter');
  await down();
  await page.press('Tab');
  await page.press('Tab');
  await type('33.33');
  await page.press('Enter');
  await sleep(300);
  await focus('ws-add-top-up');
  await page.press('Enter');
  await down();
  await down();
  await page.press('Tab');
  await type('0.02');
  await page.press('Enter');
  await sleep(300);
  const made = await state();
  check(made.rows === 3 && made.save === false && made.boxes.includes('Sample Typed Fund') === false && /Sample Typed Fund/.test(made.plan), 'the plan: three rows, one with a typed fund; "Save plan" is on', made);

  // saved: one download, on the key pressed
  await focus('ws-save-plan');
  const coming = nextDownload();
  await page.press('Enter');
  const got = await coming;
  s = await state();
  const text = fs.readFileSync(got.file, 'utf8');
  const x = JSON.parse(text);
  check(got.state === 'completed' && got.name === 'Rebalancing-Plan_2026-09-30.json' && x.rows.length === 3 && s.active === 'ws-save-plan', `Enter on "Save plan": ${got.name}, the focus kept`, { got, active: s.active });
  check(s.said === 'The plan (3 rows) went to this browser\'s downloads as Rebalancing-Plan_2026-09-30.json.', `it says: "${s.said}"`);
  check(x['portfolio as on'] === '2026-09-30' && x.rows[0]['proposed funds'][0].percent === 60 && x.rows[1].percent === 33.33 && x.rows[0]['when to sell'] === 'In March, once long term', 'the file holds what was typed', x.rows);
  await shot('1-saved');

  // the page reloaded: everything is gone; the base file and then the plan are loaded again
  await page.reload();
  await begin();
  s = await state();
  check(s.rows === 0 && s.said === null, 'the page reloaded: no plan');
  const mode = await load(got.file);
  s = await state();
  check(mode === 'selectSingle' && s.rows === 3 && s.ask === null && s.said === 'The saved plan is loaded: 3 rows.' && s.active === 'ws-load-plan', `"Load plan" by Enter opens the browser's file window; no question before an empty plan: "${s.said}"`, s);
  check(s.plan === made.plan && JSON.stringify(s.boxes) === JSON.stringify(made.boxes) && JSON.stringify(s.strip) === JSON.stringify(made.strip), 'every row, box and total reads as before the reload', { was: made, now: s });

  // a plan on the screen: asked first; the focus goes to the question, then Tab to its answers
  await focus('ws-row-3-remove');
  await page.press('Enter');
  await load(got.file);
  s = await state();
  check(s.ask === 'Replace the plan on the screen (2 rows) with the saved one (3 rows)?' && s.active === 'ws-file-ask' && s.rows === 2, `a plan on the screen: "${s.ask}"; nothing is changed yet`, s);
  await shot('2-question');
  await page.press('Tab');
  const first = (await state()).active;
  await page.press('Tab');
  const second = (await state()).active;
  await page.press('Enter');
  s = await state();
  check(first === 'ws-file-replace' && second === 'ws-file-keep' && s.rows === 2 && s.ask === null && s.active === 'ws-load-plan', 'Tab, Tab, Enter: "Keep the plan on the screen" keeps it, the focus back at "Load plan"', { first, second, s });
  await load(got.file);
  await page.press('Escape');
  s = await state();
  check(s.rows === 2 && s.ask === null && s.active === 'ws-load-plan', 'Escape at the question keeps the plan on the screen too (W-319)', s);
  await load(got.file);
  await page.press('Tab');
  await page.press('Enter');
  s = await state();
  check(s.rows === 3 && s.ask === null && s.active === 'ws-load-plan' && JSON.stringify(s.strip) === JSON.stringify(made.strip) && JSON.stringify(s.boxes) === JSON.stringify(made.boxes), '"Replace the plan" replaces it', s);

  // what does not fit is named, row by row
  const odd = structuredClone(x);
  odd.rows[1].holdings[0].fund = 'Sample Fund That Is Gone';
  odd['portfolio as on'] = '2026-06-30';
  await load(file('odd.json', JSON.stringify(odd)));
  s = await state();
  check(/^The plan was saved with the portfolio as on 30 Jun 2026; this review is as on 30 Sep 2026\. Its figures are taken as typed\. Replace the plan on the screen \(3 rows\) with the saved one \(2 of its 3 rows\)\? Left out:$/.test(s.ask ?? '')
    && s.lines.length === 1 && /^Row 2, Partial Rebalance, Sample Fund That Is Gone: .+ does not hold it in this review\.$/.test(s.lines[0]), 'a holding that is gone and another date: said before the answer', s);
  await shot('3-left-out');
  await page.press('Tab');
  await page.press('Enter');
  s = await state();
  check(s.rows === 2 && /^The saved plan is loaded: 2 of 3 rows\. .+ Left out:$/.test(s.said ?? '') && s.lines.length === 1, `and after it: "${s.said}"`, s);
  const other = structuredClone(x);
  for (const r of other.rows) for (const q of r.holdings) q.client = 'Another Family';
  await load(file('other.json', JSON.stringify(other)));
  s = await state();
  check(s.said === 'No row of the saved plan fits this review: nothing was loaded.' && s.lines.length === 3 && s.rows === 2 && s.ask === null, 'a plan of another family: nothing is loaded, each row named', s);
  for (const [name, f] of [['a workbook', book], ['a text', file('x.json', '{"rows": []}')]]) {
    await load(f);
    s = await state();
    check(s.said === 'This is not a saved plan: choose the file that "Save plan" wrote.' && s.rows === 2, `${name} is no plan: "${s.said}"`, s);
  }
  for (const w of [1280, 1024]) { await page.viewport(w, 900); await shot(`4-refused-${w}`); }

  check(await page.eval(STORAGE) === storageBefore, 'the browser\'s storage is as it was before the first file', { before: storageBefore, now: await page.eval(STORAGE) });
  const outside = page.requests.filter((u) => !/^(file|data|blob):/.test(u));
  check(outside.length === 0, 'no request left the page', outside);
  check((await state()).styled === 0 && page.console.length + page.exceptions.length + page.log.length === 0, 'no inline style, no console error', { console: page.console, exceptions: page.exceptions, log: page.log });
} catch (e) {
  check(false, `the script stopped: ${e.stack ?? e}`);
} finally {
  if (browser) await browser.close().catch(() => undefined);
  for (const d of [dir, profile]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `plan-file.cdp: ${failed} of ${results.length} checks FAILED` : `plan-file.cdp: all ${results.length} checks pass`);
if (opt('--json')) fs.writeFileSync(opt('--json'), `${JSON.stringify({ checks: results, failed }, null, 2)}\n`);
process.exitCode = failed ? 1 : 0;
