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
// (TC-18 B10). W-276 (CR-0053): after an Exit or a Partial Rebalance (added, or chosen in the action select) focus goes to "Choose fund";
// a separate Top-Up is linked to an exit in one click. W-139 (part 2): that button opens the fund picker over the real fund list (timed: the list is built on first
// use), a search, a result picked by Enter, a destination by share and a typed name by amount, Retain and Top-Up disabled
// while the row has proposed funds, a New Addition from a search with the client chosen by the arrow key, the engine's
// sentence beside it until its amount is typed, Cancel, and "Remove <fund>". CR-0070: an amount or a percent for every action (in
// the add form, a held row, a proposed fund and a New Addition): the other box fills itself while one is typed in, the plan
// changes when the box is left, a keystroke draws nothing again (counted and timed); the units of the plan under each amount, read
// only, gone while another figure is typed; "When to sell" chosen by the arrow key moves no figure. Throughout: focus stays on the
// control used, no inline style in the section, no console error. The rules and wordings are the Moderator's decisions under the owner's
// delegation of 10 Dec 2026 (D120, D116, SET 33, TC-18, SET 32).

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
  check(s.rows.length === 1 && s.active === 'ws-row-1-add-dest', 'W-276: after Done, focus on the new Exit\'s "Choose fund"', s);
  const exitName = await page.eval(`document.getElementById('ws-row-1-name').textContent`);
  check(exitName === firstFund && s.t['ws-box-exit-count'] === '1 instrument', `row 1 is the fund picked (${exitName}); the Exit box counts 1 instrument`, { exitName, firstFund });

  // 2. Partial Rebalance by percent: the second fund, Tab to "% Allocation", type 25, Enter submits.
  await focus('ws-add-partial-rebalance');
  await page.press('Space');
  await arrow('ArrowDown');
  await page.press('Tab'); // Amount
  await page.press('Tab'); // % Allocation
  s = await state();
  check(s.active === 'ws-add-partial-rebalance-pct', 'Tab order in the form: fund, Amount, its percent', s.active);
  // D481: Done with nothing typed asks for either; the message goes with the first key, in the other box too, and the typed text stays
  await page.press('Enter');
  await sleep(200);
  const asked = await page.eval(`document.getElementById('ws-add-partial-rebalance-amount-msg')?.textContent ?? null`);
  await type('2');
  const first = await page.eval(`({ msg: document.getElementById('ws-add-partial-rebalance-amount-msg')?.textContent ?? null, invalid: document.getElementById('ws-add-partial-rebalance-amount').getAttribute('aria-invalid'), pct: document.getElementById('ws-add-partial-rebalance-pct').value, counts: document.getElementById('ws-add-partial-rebalance-pct').closest('[data-counts]')?.dataset.counts ?? null, active: document.activeElement.id })`);
  check(asked === 'Type an amount or a percentage.' && first.msg === null && first.invalid === null && first.pct === '2' && first.counts === 'pct' && first.active === 'ws-add-partial-rebalance-pct',
    `D481: Done with both boxes empty: "${asked}"; the first key takes it away and marks the box that counts`, { asked, first });
  // CR-0070: an amount typed first, then a percent (with its sign): the one typed last is the one that counts, and the other box follows it
  await page.press('Tab', { shift: true });
  await type('0.01');
  const pctOfTyped = await page.eval(`document.getElementById('ws-add-partial-rebalance-pct').value`);
  await page.press('Tab');
  await type('25 %');
  const form = await page.eval(`({ amount: document.getElementById('ws-add-partial-rebalance-amount').value, label: document.querySelector('label[for="ws-add-partial-rebalance-pct"]').textContent })`);
  check(/^\d+\.\d\d$/.test(pctOfTyped) && pctOfTyped !== '25.00' && /^\d+\.\d\d$/.test(form.amount) && form.amount !== '0.01' && form.label === '% of this holding',
    `CR-0070: in the form the other box fills itself while typing: 0.01 gives ${pctOfTyped}, then 25 % gives ${form.amount}, "${form.label}"`, form);
  await page.press('Enter');
  await sleep(300);
  s = await state();
  const r2 = await page.eval(`({ pct: document.getElementById('ws-row-2-pct')?.value, amount: document.getElementById('ws-row-2-amount')?.value, of: document.getElementById('ws-row-2-of')?.textContent })`);
  check(s.active === 'ws-row-2-add-dest' && r2.pct === '25.00' && r2.amount === form.amount && /^of \d/.test(r2.of ?? ''), 'Partial Rebalance by percent: row 2 at 25.00 with the amount the form showed, "of <base>"', { active: s.active, r2 });
  // CR-0070: the units sold under each amount, read only, and one note under the table
  const UNITS = /^[\d,]+\.\d{3} units$/;
  const unitsOf = (n) => page.eval(`document.getElementById('ws-row-${n}-units')?.textContent ?? null`);
  const [u1, u2, unitsNote] = [await unitsOf(1), await unitsOf(2), await page.eval(`document.getElementById('ws-units-note')?.textContent ?? null`)];
  check(UNITS.test(u1 ?? '') && UNITS.test(u2 ?? '') && /^Units are worked from the amounts at the market value per unit of the portfolio file/.test(unitsNote ?? ''), `the units under the amounts: "${u1}" and "${u2}"; one note under the table`, { u1, u2, unitsNote });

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
  const releasedBefore = s.t['ws-strip-released'];
  // CR-0070: what a keystroke does: the other box, the units of the plan gone, and nothing else (no other element of the section
  // changes, so nothing was drawn)
  await page.eval(`(() => { window.__changes = 0; const own = document.getElementById('ws-row-2-units'); new MutationObserver((m) => { window.__changes += m.filter((x) => !own.contains(x.target)).length; }).observe(document.getElementById('group-rebalancing'), { subtree: true, childList: true, attributes: true, characterData: true }); })()`);
  await type('5');
  await type('0');
  const typing = await page.eval(`({ amount: document.getElementById('ws-row-2-amount').value, units: document.getElementById('ws-row-2-units').textContent, changes: window.__changes })`);
  s = await state();
  check(/^\d+\.\d\d$/.test(typing.amount) && typing.amount !== r2.amount && typing.units === '' && typing.changes === 0 && s.t['ws-strip-released'] === releasedBefore,
    `CR-0070: while 50 is typed the amount shows ${typing.amount} at once; nothing is drawn again and the plan stands until the box is left`, typing);
  const keyMs = await page.eval(`(() => { const el = document.getElementById('ws-row-2-pct'); const t = performance.now(); for (let i = 0; i < 200; i++) { el.value = String(i % 100); el.dispatchEvent(new Event('input', { bubbles: true })); } const ms = (performance.now() - t) / 200; el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); return Math.round(ms * 1000) / 1000; })()`);
  check(keyMs < 2, `a keystroke in the table takes ${keyMs} ms`, keyMs);
  await page.press('Tab');
  s = await state();
  const r2b = await page.eval(`({ pct: document.getElementById('ws-row-2-pct').value, amount: document.getElementById('ws-row-2-amount').value })`);
  check(r2b.pct === '50.00' && r2b.amount === typing.amount && s.t['ws-strip-released'] !== releasedBefore && s.active === 'ws-row-2-action', 'the percent changed to 50.00, the amount is the one shown while typing; focus moved on by Tab as usual', { active: s.active, r2b });
  const u2b = await unitsOf(2);
  check(UNITS.test(u2b ?? '') && u2b !== u2, `the box left: the units are those of 50.00, "${u2b}" (were "${u2}")`, u2b);
  //    D481: the amount worked out from it passed through: the percent still counts; the very figure it shows typed in: the amount counts
  const marks = () => page.eval(`(() => {
    const look = (id) => { const el = document.getElementById(id); return [document.getElementById(el.getAttribute('aria-describedby').split(' ')[0]).textContent, getComputedStyle(el.parentElement, '::before').content, getComputedStyle(el).color].join(' '); };
    return { counts: document.querySelector('tr[data-key="ws-row-2"]').dataset.counts, amount: look('ws-row-2-amount'), pct: look('ws-row-2-pct') };
  })()`);
  await tabInto('ws-row-2-amount');
  await page.press('Tab');
  const through = await marks();
  await tabInto('ws-row-2-amount');
  await type(typing.amount);
  const typedNow = await page.eval(`document.querySelector('tr[data-key="ws-row-2"]').dataset.counts`);
  await page.press('Tab');
  await sleep(150);
  const back = await marks();
  check(through.counts === 'pct' && /^worked out "=" /.test(through.amount) && /^typed none /.test(through.pct) && through.amount.replace(/^.*"=" /, '') !== through.pct.replace(/^.*none /, ''),
    'D481: passed through, the percent still counts; the amount has "=" before it, in a lighter ink, and says "worked out"', through);
  check(typedNow === 'amount' && back.counts === 'amount' && /^typed none /.test(back.amount) && /^worked out "=" /.test(back.pct) && (await page.eval(`document.getElementById('ws-row-2-amount').value`)) === typing.amount,
    `D481: ${typing.amount} typed over the same ${typing.amount}: the amount counts from the first key on, and the percent is worked out`, { typedNow, back });
  await tabInto('ws-row-2-pct');
  await type('50%');
  await page.press('Tab');
  //    CR-0070: "When to sell" of row 2, by the arrow key: the choice stays, and no figure of the plan moves
  const figures = `JSON.stringify([...document.querySelectorAll('[id^="ws-strip-"], #ws-plan input, #ws-plan output')].map((e) => [e.id, e.value ?? e.textContent]))`;
  const figuresBefore = await page.eval(figures);
  const whenWas = await page.eval(`document.getElementById('ws-row-2-when').selectedOptions[0].textContent`);
  await tabInto('ws-row-2-when');
  await arrow('ArrowDown', 2);
  s = await state();
  const when = await page.eval(`({ value: document.getElementById('ws-row-2-when').value, text: document.getElementById('ws-row-2-when').selectedOptions[0].textContent, label: document.querySelector('label[for="ws-row-2-when"]').textContent })`);
  check(whenWas === 'As soon as long term' && when.value === 'march' && when.text === 'In March, once long term' && when.label.startsWith('When to sell, row 2') && s.active === 'ws-row-2-when' && (await page.eval(figures)) === figuresBefore,
    `"${when.label}": "${whenWas}", then "${when.text}" by the arrow key; focus stays and no figure moves`, { when, active: s.active });
  //    and the action of row 3: Top-Up to Partial Rebalance with the arrow key; the figure typed is carried (D99)
  await focus('ws-row-3-action');
  await arrow('ArrowUp');
  s = await state();
  check((await page.eval(`document.getElementById('ws-row-3-action').value`)) === 'Partial Rebalance' && s.active === 'ws-row-3-add-dest' && (await page.eval(`document.getElementById('ws-row-3-amount').value`)) === '0.05',
    'the action select: Top-Up to Partial Rebalance keeps 0.05; W-276: focus goes to "Choose fund"', s.active);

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
  // D481: the message wraps, so the table is no wider than its place; it goes at once when the other box writes over the refused text
  const wide = await page.eval(`(() => { const el = document.querySelector('#ws-plan').closest('.table-scroll'); return [el.scrollWidth, el.clientWidth]; })()`);
  check(wide[0] <= wide[1], `the message wraps: the table is ${wide[0]} px in ${wide[1]} px at 1440 px`, wide);
  const refusedBox = () => page.eval(`({ value: document.getElementById('ws-row-2-amount').value, invalid: document.getElementById('ws-row-2-amount').getAttribute('aria-invalid'), shown: (document.getElementById('ws-row-2-amount-msg')?.getClientRects().length ?? 0) > 0 })`);
  const atRest = await refusedBox();
  await tabInto('ws-row-2-pct');
  await type('40');
  const over = await refusedBox();
  await type('x');
  const again = await refusedBox();
  await page.press('Tab');
  await tabInto('ws-row-2-pct');
  await type('50');
  await page.press('Tab');
  const after = await refusedBox();
  check(atRest.value === '1,5' && atRest.invalid === 'true' && atRest.shown && /^\d+\.\d\d$/.test(over.value) && over.invalid === null && !over.shown && again.value === '1,5' && again.invalid === 'true' && again.shown
    && /^\d+\.\d\d$/.test(after.value) && after.invalid === null && !after.shown, 'D481: a refused text written over goes with its message, stands again while the other box holds no number, and is gone once that box is left', { atRest, over, again, after });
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

  // ---- W-139 (part 2): proposed funds, a New Addition, the fund picker, keyboard only ----
  const tx = (id) => page.eval(`document.getElementById(${JSON.stringify(id)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const vx = (id) => page.eval(`document.getElementById(${JSON.stringify(id)})?.value ?? null`);
  const act = () => page.eval(`document.activeElement?.id ?? null`);
  const rowKeys = () => page.eval(`[...document.querySelectorAll('#ws-plan tbody tr[data-key]')].map((tr) => tr.dataset.key)`);
  const lastKey = async () => (await rowKeys()).at(-1).replace('ws-row-', '');
  // 10. "Choose fund" under the Partial Rebalance row (Enter): the picker opens with focus in "Search the fund list"; the list is
  //     built on this first use (timed with the open); a search filters (timed in the page, one frame included).
  const pr = await lastKey();
  await focus(`ws-row-${pr}-add-dest`);
  let t0 = Date.now();
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 10000, 20);
  const openMs = Date.now() - t0;
  check((await tx('ws-pick-status')) !== null && /^\d+ funds match\.$/.test(await tx('ws-pick-status')), `"Choose fund" (Enter) opens the picker, focus in the search box; status "${await tx('ws-pick-status')}"; opened in ${openMs} ms (the fund list built on first use)`);
  const filterMs = await page.eval(`(async () => { const el = document.getElementById('ws-pick-search'); const t = performance.now(); el.value = 'hdfc mid'; el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); const ms = performance.now() - t; el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 50)); return Math.round(ms); })()`);
  await focus('ws-pick-search');
  await type('hdfc mid');
  const st = await tx('ws-pick-status');
  check(/^\d+ funds? match(es)?\.$/.test(st ?? '') && (await page.eval(`document.getElementById('ws-pick-status').getAttribute('role')`)) === 'status', `typing "hdfc mid": the polite status "${st}"; a filter and its render took ${filterMs} ms in the page`);
  await page.press('Tab');
  const firstResult = await act();
  const firstName = await page.eval(`document.activeElement?.querySelector('.ws-pick-name')?.textContent ?? null`);
  check(/^ws-pick-r\d+$/.test(firstResult ?? '') && /hdfc/i.test(firstName ?? ''), `Tab reaches the first result button (${firstName})`, firstResult);
  await page.press('Enter');
  await sleep(300);
  check((await act()) === `ws-row-${pr}-d0-amount` && (await tx(`ws-row-${pr}-d0-name`)) === firstName, 'Enter picks it: the proposed fund is under the row; focus on its amount', await act());
  // by share: Tab to "% of the money released", type 40
  await page.press('Tab');
  check((await act()) === `ws-row-${pr}-d0-pct`, 'Tab: the amount, then the share', await act());
  await type('40');
  await page.press('Tab');
  await sleep(200);
  check((await vx(`ws-row-${pr}-d0-pct`)) === '40.00' && /^\d+\.\d\d$/.test((await vx(`ws-row-${pr}-d0-amount`)) ?? ''), `a destination by share: 40.00, its amount shown ${await vx(`ws-row-${pr}-d0-amount`)}`);
  // 11. a typed name by amount: "+ Add another fund", type a name no list holds, Tab reaches "Use the typed name", Enter, type 0.01
  await focus(`ws-row-${pr}-add-dest`);
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 5000, 20);
  await type('Synthetic Typed Fund');
  check((await tx('ws-pick-status')) === '0 funds match.', 'a name no list holds: "0 funds match."', await tx('ws-pick-status'));
  await page.press('Tab');
  check((await act()) === 'ws-pick-typed' && (await tx('ws-pick-typed')) === 'Use the typed name Synthetic Typed Fund', 'Tab reaches "Use the typed name" with the typed text', await tx('ws-pick-typed'));
  await page.press('Enter');
  await sleep(300);
  check((await act()) === `ws-row-${pr}-d1-amount`, 'the typed name is the second proposed fund; focus on its amount', await act());
  await type('0.01');
  await page.press('Tab');
  await sleep(200);
  check((await vx(`ws-row-${pr}-d1-amount`)) === '0.01' && (await tx(`ws-row-${pr}-d1-note`)) === 'Not classified: typed by the analyst; no data', 'a destination by amount, 0.01 as typed; "Not classified: typed by the analyst; no data"', await tx(`ws-row-${pr}-d1-note`));
  check((await tx(`ws-row-${pr}-unallocated`)) === null || /^Unallocated \d+\.\d\d (Crore|Lakh)$/.test(await tx(`ws-row-${pr}-unallocated`)), `the row's line: ${await tx(`ws-row-${pr}-unallocated`)}`);
  // Retain and Top-Up are disabled in the row's action select while it has proposed funds (TC-18 C6)
  check((await page.eval(`[...document.getElementById('ws-row-${pr}-action').options].filter((o) => o.disabled).map((o) => o.value).join('|')`)) === 'Retain|Top-Up', 'C6: Retain and Top-Up disabled while the row has proposed funds');
  // fix round D125 (3): the visible reason, tied to the select; V-145a F2: a proposed fund's inputs and Remove name their row
  check((await tx(`ws-row-${pr}-hint`)) === 'Remove the proposed funds first to change this row to Retain or Top-Up.' && /ws-row-\d+-hint/.test((await page.eval(`document.getElementById('ws-row-${pr}-action').getAttribute('aria-describedby')`)) ?? ''), 'D125 (3): the hint is visible under the action select and describes it');
  const dd = await page.eval(`['ws-row-${pr}-d0-amount', 'ws-row-${pr}-d0-pct', 'ws-row-${pr}-d1-remove'].map((id) => document.getElementById(id).getAttribute('aria-describedby'))`);
  check(dd.every((x) => x.includes(`ws-row-${pr}-n`) && x.includes(`ws-row-${pr}-name`)), 'V-145a F2: the proposed funds\' inputs and Remove name their row', dd);
  // 12. a New Addition from a search: "+ Add new instrument", the client chosen with the arrow key, a fund picked, its amount
  await focus('ws-add-new-addition');
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 5000, 20);
  if (await page.eval(`!!document.getElementById('ws-pick-client')`)) {
    await page.press('Tab', { shift: true });
    await arrow('ArrowDown');
    await page.press('Tab');
  }
  check((await act()) === 'ws-pick-search', 'the client chosen (Shift+Tab, arrow key), back in the search box', await act());
  await type('hdfc');
  await page.press('Tab');
  await page.press('Tab');
  const naName = await page.eval(`document.activeElement?.querySelector('.ws-pick-name')?.textContent ?? null`);
  await page.press('Space');
  await sleep(300);
  const na = await lastKey();
  check((await act()) === `ws-row-${na}-amount` && (await tx(`ws-row-${na}-name`)) === naName, `Space picks the second result (${naName}): a New Addition row, focus on its amount`, await act());
  check((await tx(`ws-row-${na}-refusal`)) === `Row ${(await rowKeys()).length}: an addition must be above zero.` && (await tx('ws-r1')) !== null, 'D120 (b): with no amount yet the row stays, the engine\'s sentence beside it, R1 above the table', await tx(`ws-row-${na}-refusal`));
  await type('0.05');
  await page.press('Tab');
  await sleep(200);
  check((await vx(`ws-row-${na}-amount`)) === '0.05' && /^\d+\.\d\d$/.test((await vx(`ws-row-${na}-pct`)) ?? '') && (await tx('ws-box-new-addition-count')) === '1 instrument', `the amount 0.05 as typed, ${await vx(`ws-row-${na}-pct`)} percent of the portfolio beside it; the New Addition box counts it`, { a: await vx(`ws-row-${na}-amount`), b: await tx('ws-box-new-addition-count') });
  check((await tx(`ws-row-${na}-refusal`)) === null, 'the refusal is gone once an amount is typed');
  // CR-0070: the same New Addition by percent: 5 % of the portfolio its label names
  const naLabel = await page.eval(`document.querySelector('label[for="ws-row-${na}-pct"]').firstChild.textContent`);
  check((await act()) === `ws-row-${na}-pct` && /^% of the portfolio( \(this client\))?$/.test(naLabel) && /^of \d/.test((await tx(`ws-row-${na}-pct-of`)) ?? ''), `Tab reaches its percent, "${naLabel}" "${await tx(`ws-row-${na}-pct-of`)}"`, await act());
  await type('5');
  const naTyping = await vx(`ws-row-${na}-amount`);
  await page.press('Tab');
  await sleep(200);
  check((await vx(`ws-row-${na}-pct`)) === '5.00' && (await vx(`ws-row-${na}-amount`)) === naTyping && /^\d+\.\d\d$/.test(naTyping) && (await tx(`ws-row-${na}-refusal`)) === null, `a New Addition by percent: 5.00, the amount ${naTyping} from the first keystroke on`, { pct: await vx(`ws-row-${na}-pct`), amount: await vx(`ws-row-${na}-amount`) });
  // CR-0073: with a New Addition, whose client is chosen from a list, the plan keeps to its place at 1280 px too; the client's whole name is under the list
  for (const w of [1280, 1440]) {
    await page.viewport(w, 900);
    await sleep(200);
    const box = await page.eval(`(() => { const el = document.querySelector('#ws-plan').closest('.table-scroll'), c = document.getElementById('ws-row-${na}-client'); return { table: el.scrollWidth, place: el.clientWidth, list: c?.offsetWidth ?? null, chosen: c?.selectedOptions[0].textContent ?? null, under: document.getElementById('ws-row-${na}-client-name')?.textContent ?? null, columns: [...document.querySelectorAll('#ws-plan thead th')].map((x) => x.offsetWidth) }; })()`);
    check(box.list !== null && box.table <= box.place && (box.under === null || box.chosen.startsWith(box.under)), `a New Addition with its list of clients at ${w} px: the table is ${box.table} px in ${box.place} px, the list ${box.list} px; under it ${JSON.stringify(box.under)}`, box);
  }
  // fix round V-145a F4: a half-typed amount in "+ Add fund" and a half-typed search are both kept when the other opens
  await focus('ws-add-partial-rebalance');
  await page.press('Enter');
  await focus('ws-add-partial-rebalance-amount');
  await type('0.3');
  await focus(`ws-row-${pr}-add-dest`);
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 5000, 20);
  await type('abc');
  check((await vx('ws-add-partial-rebalance-amount')) === '0.3' && (await vx('ws-pick-search')) === 'abc', 'V-145a F4: opening the picker keeps the form\'s typed amount', { a: await vx('ws-add-partial-rebalance-amount') });
  await focus('ws-add-partial-rebalance-cancel');
  await page.press('Enter');
  check(!(await page.eval(`!!document.getElementById('ws-add-partial-rebalance-form')`)) && (await vx('ws-pick-search')) === 'abc', 'the form\'s Cancel closes the form only; the picker keeps its text');
  await focus('ws-pick-cancel');
  await page.press('Enter');
  check((await act()) === `ws-row-${pr}-add-dest` && !(await page.eval(`!!document.getElementById('ws-pick')`)), 'the picker\'s Cancel closes it; focus back on "+ Add another fund"', await act());
  // 13. Cancel returns focus to the opener
  await focus('ws-add-new-addition');
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 5000, 20);
  await focus('ws-pick-cancel');
  await page.press('Enter');
  check((await act()) === 'ws-add-new-addition' && !(await page.eval(`!!document.getElementById('ws-pick')`)), 'Cancel closes the picker; focus back on "+ Add new instrument"', await act());
  // 14. remove a proposed fund: focus to the row's "+ Add another fund"
  await focus(`ws-row-${pr}-d1-remove`);
  const removeName = await page.eval(`document.getElementById('ws-row-${pr}-d1-remove').textContent.replace(/\\s+/g, ' ').trim()`);
  await page.press('Enter');
  await sleep(300);
  check((await act()) === `ws-row-${pr}-add-dest` && !(await page.eval(`!!document.getElementById('ws-row-${pr}-d1')`)) && removeName === 'Remove Synthetic Typed Fund', `"${removeName}" removes it; focus on the row's "+ Add another fund"`, await act());

  // 15. W-276: a held fund as the destination, what is left in one click, and a separate Top-Up linked to an exit
  await focus('ws-add-exit');
  await page.press('Enter');
  await page.press('Tab');
  await page.press('Enter');
  await sleep(300);
  const ex = await lastKey();
  check((await act()) === `ws-row-${ex}-add-dest` && (await tx(`ws-row-${ex}-add-dest`)) === 'Choose fund' && (await tx(`ws-row-${ex}-empty`)) === 'Not allocated: kept as cash', 'an Exit with no fund: "Not allocated: kept as cash" (the tick is on), focus on "Choose fund"', await tx(`ws-row-${ex}-reinvest`));
  await page.press('Enter');
  await page.waitFor(`document.activeElement?.id === 'ws-pick-search' ? true : null`, 5000, 20);
  await page.press('Tab');
  const heldName = await page.eval(`document.activeElement?.querySelector('.ws-pick-name')?.textContent ?? null`);
  check((await act()) === 'ws-pick-h0' && (await tx('ws-pick-held-head')) === 'Already held by this client', `Tab from the search box reaches the first fund held (${heldName})`, await act());
  await page.press('Enter');
  await sleep(300);
  await focus(`ws-row-${ex}-d0-rest`);
  await page.press('Enter');
  await sleep(300);
  check((await vx(`ws-row-${ex}-d0-pct`)) === '100.00' && (await tx(`ws-row-${ex}-unallocated`)) === null && (await act()) === `ws-row-${ex}-d0-amount`, '"Allocate the remaining": 100.00% of the release, nothing unallocated; focus on the amount', await vx(`ws-row-${ex}-d0-pct`));
  await focus(`ws-row-${ex}-d0-remove`);
  await page.press('Enter');
  await sleep(300);
  const released = (await tx(`ws-row-${ex}-amount`)).replace(/,/g, '');
  await focus('ws-add-top-up');
  await page.press('Enter');
  await arrow('ArrowDown', 2); // a fund of the same client (another client's gets no offer)
  await page.press('Tab');
  await type(`${released}1`); // reads the same as the release, but is not it
  await page.press('Enter');
  await sleep(300);
  const tu = await lastKey();
  const tuName = await tx(`ws-row-${tu}-name`);
  check(/^Fund this from the exit of .+\?$/.test((await tx(`ws-row-${tu}-link0-q`)) ?? ''), `a Top-Up of the amount released: "${await tx(`ws-row-${tu}-link0-q`)}"`);
  await focus(`ws-row-${tu}-link0`);
  await page.press('Enter');
  await sleep(300);
  check((await tx(`ws-row-${ex}-d0-name`)) === tuName && (await vx(`ws-row-${ex}-d0-pct`)) === '100.00' && !(await rowKeys()).includes(`ws-row-${tu}`) && (await act()) === `ws-row-${ex}-d0-amount`, 'linked in one click: the Top-Up is the exit\'s proposed fund, its row is gone, focus on the amount', await rowKeys());
  check(/^Amount set to the full release, \u20b9[\d,.]+\.$/.test((await tx(`ws-row-${ex}-linked`)) ?? ''), `the amount moved to the release, and the screen says so: "${await tx(`ws-row-${ex}-linked`)}"`);
  await page.press('Tab'); // to the share, its text selected
  await type('50');
  await page.press('Tab');
  await sleep(300);
  check((await vx(`ws-row-${ex}-d0-pct`)) === '50.00' && (await tx(`ws-row-${ex}-linked`)) === null, 'the line goes when the amount is changed', await tx(`ws-row-${ex}-linked`));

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
