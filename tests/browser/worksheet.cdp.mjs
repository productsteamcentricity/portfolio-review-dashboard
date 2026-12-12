#!/usr/bin/env node
// covers: U-35 BR-3.6
// worksheet.cdp.mjs (W-138): section 6's manual worksheet, part 1, in the built page (app/dist/index.html, run
// `node scripts/build.mjs` first), headless Edge or Chrome with a fresh profile deleted at the end, file mode, no server. A
// synthetic family (syn-standard, tests/fixtures/make-books.ts) written to a temporary folder and deleted at the end. Local
// only, not part of CI (as the other *.cdp.mjs scripts).
//
//   node tests/browser/worksheet.cdp.mjs [--browser <exe>] [--json <file>]
//
// The setup (the file chosen, Accept, the as-on date) is the one sections.cdp.mjs uses; from there the plan is built with
// the KEYBOARD ONLY (Tab, Enter, Space, the arrow keys and typed text): add an Exit, a Partial Rebalance by percent and a
// Top-Up by amount through each box's "+ Add fund"; change a percent and an action; a refusal shown beside its row with R1
// above the table and the row's input tied to it; a text that is not a number keeps the stored value with its message; the
// cash tick; Cancel; "Remove this row" with focus moving to the next row's action select, else to the box's "+ Add fund"
// (TC-18 B10). Throughout: focus stays on the control used, no inline style in the section, no console error. The rules and
// wordings are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (SET 33, TC-18, SET 32).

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

const ARROWS = { ArrowDown: 40, ArrowUp: 38 };
const STATE = `(() => {
  const t = (id) => document.getElementById(id)?.textContent.replace(/\\s+/g, ' ').trim() ?? null;
  const v = (id) => document.getElementById(id)?.value ?? null;
  const rows = [...document.querySelectorAll('#ws-plan tbody tr[data-key]')].map((tr) => tr.dataset.key);
  return {
    active: document.activeElement?.id ?? null, rows, t: Object.fromEntries(['ws-r1', 'ws-line', 'ws-strip-released', 'ws-strip-unallocated', 'ws-strip-total', 'ws-no-rows', 'ws-box-exit-count', 'ws-box-partial-rebalance-count', 'ws-box-top-up-count'].map((k) => [k, t(k)])),
    styled: document.querySelectorAll('#app section.panel [style]').length,
    unallocLabel: document.getElementById('ws-strip-unallocated')?.previousElementSibling?.textContent ?? null,
  };
})()`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w138-ws-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w138-profile-'));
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
  const send = (method, params) => browser.cdp.send(method, params, page.sessionId);
  const type = async (text) => { await send('Input.insertText', { text }); await sleep(150); };
  const arrow = async (key, times = 1) => {
    for (let i = 0; i < times; i++) {
      const vk = ARROWS[key];
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await sleep(250);
    }
  };
  const state = () => page.eval(STATE);
  const focus = (id) => page.eval(`document.getElementById(${JSON.stringify(id)}).focus()`);
  // Reaches a field by Tab from the control before it in the table (Tab into a text field selects its text).
  const tabInto = async (id) => {
    const prev = await page.eval(`(() => { const all = [...document.querySelectorAll('#ws-plan input, #ws-plan select, #ws-plan textarea, #ws-plan button')]; const i = all.findIndex((e) => e.id === ${JSON.stringify(id)}); return all[i - 1].id; })()`);
    await focus(prev);
    await page.press('Tab');
  };
  await page.viewport(1440, 900);
  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
  await page.setFiles('#base-file-input', [book]);
  await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Read, waiting for Accept' ? true : null`, 20000);
  await focus('accept-file');
  await page.press('Enter');
  await page.waitFor(`document.querySelector('#group-base-file .chip')?.textContent === 'Accepted' ? true : null`, 10000);
  await page.eval(`(() => { const el = document.getElementById('as-on-date'); el.value = '2026-09-30'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(800);
  await page.eval(`location.hash = '#rebalancing'`);
  await page.waitFor(`document.getElementById('group-rebalancing') ? true : null`, 5000);

  let s = await state();
  check(s.t['ws-no-rows'] === 'No instruments selected. Use the + Add fund control on any action box above to build the plan.' && s.styled === 0, 'the empty plan, no inline style', s);
  const unit = await page.eval(`document.querySelector('#group-rebalancing .group-note')?.textContent`);
  check(/^Amounts in (Crore|Lakh)$/.test(unit ?? ''), `the group names the unit: "${unit}"`);

  // 1. Exit through its box: Enter opens the form with focus on the fund choice; Tab reaches Done; Enter adds row 1.
  await focus('ws-add-exit');
  await page.press('Enter');
  s = await state();
  check(s.active === 'ws-add-exit-fund', 'B10: "+ Add fund" (Enter) opens the form, focus on the fund choice', s.active);
  const firstFund = await page.eval(`document.getElementById('ws-add-exit-fund').selectedOptions[0].textContent`);
  await page.press('Tab');
  s = await state();
  check(s.active === 'ws-add-exit-done', 'Tab: the fund choice, then Done (a fund one client holds has no client choice)', s.active);
  await page.press('Enter');
  await sleep(300);
  s = await state();
  check(s.rows.length === 1 && s.active === 'ws-row-1-action', 'B10: after Done, focus on the new row\'s action select', s);
  const exitName = await page.eval(`document.getElementById('ws-row-1-name').textContent`);
  check(exitName === firstFund && s.t['ws-box-exit-count'] === '1 instrument', `row 1 is the fund picked (${exitName}); the Exit box counts 1 instrument`, { exitName, firstFund });

  // 2. Partial Rebalance by percent: the second fund, Tab to "% Allocation", type 25, Enter submits.
  await focus('ws-add-partial-rebalance');
  await page.press('Space');
  await arrow('ArrowDown');
  await page.press('Tab'); // Amount
  await page.press('Tab'); // % Allocation
  s = await state();
  check(s.active === 'ws-add-partial-rebalance-pct', 'Tab order in the form: fund, Amount, % Allocation', s.active);
  await type('25');
  await page.press('Enter');
  await sleep(300);
  s = await state();
  const r2 = await page.eval(`({ pct: document.getElementById('ws-row-2-pct')?.value, amount: document.getElementById('ws-row-2-amount')?.value, of: document.getElementById('ws-row-2-of')?.textContent })`);
  check(s.active === 'ws-row-2-action' && r2.pct === '25.00' && /^of \d/.test(r2.of ?? ''), 'Partial Rebalance by percent: row 2 at 25.00 with its amount shown "of <base>"', { active: s.active, r2 });

  // 3. Top-Up by amount: the third fund, Tab to Amount, type 0.05, Enter.
  await focus('ws-add-top-up');
  await page.press('Enter');
  await arrow('ArrowDown', 2);
  await page.press('Tab');
  await type('0.05');
  await page.press('Enter');
  await sleep(300);
  s = await state();
  check(s.active === 'ws-row-3-action' && (await page.eval(`document.getElementById('ws-row-3-amount').value`)) === '0.05', 'Top-Up by amount: row 3 holds 0.05 as typed', s.active);
  check(s.t['ws-box-top-up-count'] === '1 instrument' && s.t['ws-line'] !== null, 'the boxes count the rows; one balance line under the strip', s.t);

  // 4. Change: the percent of row 2 to 50 (Tab into the field selects its text), committed on leaving it.
  await tabInto('ws-row-2-pct');
  await type('50');
  await page.press('Tab');
  s = await state();
  check((await page.eval(`document.getElementById('ws-row-2-pct').value`)) === '50.00' && s.active === 'ws-row-2-action', 'the percent changed to 50.00; focus moved on by Tab as usual', s.active);
  //    and the action of row 3: Top-Up to Partial Rebalance with the arrow key; the figure typed is carried (D99)
  await focus('ws-row-3-action');
  await arrow('ArrowUp');
  s = await state();
  check((await page.eval(`document.getElementById('ws-row-3-action').value`)) === 'Partial Rebalance' && s.active === 'ws-row-3-action' && (await page.eval(`document.getElementById('ws-row-3-amount').value`)) === '0.05',
    'the action select: Top-Up to Partial Rebalance keeps 0.05; focus stays on the select', s.active);

  // 5. A refusal: row 3 asks more than its holding.
  await tabInto('ws-row-3-amount');
  await type('9999');
  await page.press('Tab');
  s = await state();
  const refusal = await page.eval(`document.getElementById('ws-row-3-refusal')?.textContent ?? null`);
  const described = await page.eval(`document.getElementById('ws-row-3-amount').getAttribute('aria-describedby')`);
  check(s.t['ws-r1'] === 'No figure is shown for the plan until the rows marked below are corrected.' && refusal === 'Row 3: the redemption is larger than the holding.' && /ws-row-3-refusal/.test(described ?? ''),
    'refused: R1 above the table, "Row 3: the redemption is larger than the holding." tied to the row\'s input', { r1: s.t['ws-r1'], refusal, described });
  check(s.t['ws-strip-released'] === '\u2014' && s.t['ws-strip-total'] !== '\u2014', 'refused: the plan\'s figures dashed, Total Portfolio CMV shown', s.t);

  // 6. Text that is not a number: the stored value is kept, with X1 beside the field.
  await tabInto('ws-row-2-amount');
  await type('1,5');
  await page.press('Tab');
  const msg = await page.eval(`document.getElementById('ws-row-2-amount-msg')?.textContent ?? null`);
  check(msg === `Type an amount in ${unit.replace('Amounts in ', '')}, for example 1.25.` && (await page.eval(`document.getElementById('ws-row-2-pct').value`)) === '50.00', 'X1 beside the field; the stored percent is kept', msg);
  // put row 3 right again: 0.01
  await tabInto('ws-row-3-amount');
  await type('0.01');
  await page.press('Tab');
  s = await state();
  check(s.t['ws-r1'] === null && s.t['ws-strip-released'] !== '\u2014', 'corrected: R1 gone, the figures back', s.t);

  // 7. The cash tick (Space).
  await focus('ws-cash');
  await page.press('Space');
  s = await state();
  check((await page.eval(`document.getElementById('ws-cash').checked`)) === true && s.active === 'ws-cash' && s.unallocLabel === 'Unallocated Balance kept as cash', 'the cash tick (Space): "Unallocated Balance kept as cash"', s.unallocLabel);

  // 8. Cancel returns focus to "+ Add fund".
  await focus('ws-add-retain');
  await page.press('Enter');
  await page.press('Tab');
  await page.press('Tab');
  s = await state();
  check(s.active === 'ws-add-retain-cancel', 'Tab reaches Cancel', s.active);
  await page.press('Enter');
  s = await state();
  check(s.active === 'ws-add-retain' && !(await page.eval(`!!document.getElementById('ws-add-retain-form')`)), 'Cancel closes the form; focus back on "+ Add fund"', s.active);

  // 9. Remove: focus to the next row's action select; the last one to its box's "+ Add fund".
  await focus('ws-row-1-remove');
  await page.press('Enter');
  s = await state();
  check(s.rows.length === 2 && s.active === 'ws-row-2-action', 'Remove this row: focus on the next row\'s action select', s);
  await focus('ws-row-3-remove');
  await page.press('Enter');
  s = await state();
  check(s.rows.length === 1 && s.active === 'ws-add-partial-rebalance', 'the last row removed: focus on its box\'s "+ Add fund"', s);

  s = await state();
  check(s.styled === 0, 'no inline style in the section', s.styled);
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, 'no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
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
console.log(failed ? `worksheet.cdp: ${failed} of ${results.length} checks FAILED` : `worksheet.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
