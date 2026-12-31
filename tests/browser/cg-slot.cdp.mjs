#!/usr/bin/env node
// covers: U-71 U-72 E-150 KI-001 D-036 (CR-0069: the capital gains report's slot of section 1 and its two blocks in section 7)
// cg-slot.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome with
// a fresh profile, deleted at the end. Synthetic files only (tests/helpers/tax-tab-book.ts, tests/fixtures/make-cg-sales.ts),
// written to a temporary folder and deleted at the end; nothing leaves this machine. Local only, not part of CI, as the
// other *.cdp.mjs scripts.
//
//   node tests/browser/cg-slot.cdp.mjs [--browser <exe>] [--json <file>] [--shots <folder>]
//
// Checks (the worked case of make-cg-sales.ts, by hand there; Tax year 2026-27, as on 30 Sep 2026):
//   1. before a base file the slot waits with the reason; the blank template downloads all the same; section 7 says where to load
//      the report, with a link that leads there;
//   2. the report picked: "Read, waiting for Accept" and what the read found; accepted with the keyboard: in the register; a
//      link beside it leads to section 7;
//   3. section 7 without a transactions file: the year's sales by scheme, a scheme opened with the keyboard;
//   4. with it: "1 of 4 sales agrees; ...", the three sales that need a look before the fold with the one that agrees; the two
//      links at the top of the section say so in short and scroll to the blocks, clear of what is pinned on top; the section stays;
//      with the keyboard, and with the mouse at a desktop's and a phone's width; the mouse on section 1's link leads here too;
//   5. the gains realised, the tax before surcharge, and with 15% typed in the box, the tax with it; 25% gives the same, and says
//      that the surcharge is limited to 15% on this tax; the harvest says why the exemption the investor has used is not known: the
//      transactions file has a sale that the report leaves out;
//   6. a report of two years: the exemption an investor has used stands in the harvest, from the report, once the slab rate it
//      depends on is typed; the year picked in one block is the year of both, with the keyboard;
//   7. Remove: section 7 reads exactly as before the report; a new base file clears the slot;
//   8. every box and list of the two blocks has a name; no inline style; the page never scrolls sideways, on a phone's width
//      too; no violation of the page's CSP, console error or exception; no request but the page itself;
//   9. a PAN in the names of the base file and of the transactions file is nowhere in the page, in any section, nor in a file box;
//  10. a blank file is refused as blank; a report whose rows do not add up to its own totals says so in section 7 too.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { allowDownloads, findBrowser, launch, openPage, sleep } from './lib/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'app', 'dist', 'index.html');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SHOTS = opt('--shots');

const results = [];
const check = (ok, message, detail) => {
  results.push({ ok: Boolean(ok), message });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}${ok || detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
};
const TEXT = (sel) => `(document.querySelector(${JSON.stringify(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`;
const FOCUS = (sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.focus(); return document.activeElement === el; })()`;
const CHIP = TEXT('#group-capital-gains .chip');
// An entry as a person makes it: the text in the box, then the box is left (its change event).
const TYPE = (label, value) => `(() => {
  const el = [...document.querySelectorAll('input, select')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)});
  if (!el) return false;
  el.focus(); el.value = ${JSON.stringify(value)};
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`;
const SET_DATE = (iso) => `(() => {
  const el = document.getElementById('as-on-date');
  el.value = ${JSON.stringify(iso)};
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return el.value;
})()`;
// The rows of a table of a group, as arrays of cell texts.
const ROWS = (sel) => `[...document.querySelectorAll(${JSON.stringify(`${sel} tbody > tr`)})].map((tr) => [...tr.cells].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()))`;
const SIDEWAYS = `document.documentElement.scrollWidth > document.documentElement.clientWidth`;
// What reaches past the page's right edge outside a box that scrolls by itself: the first few, for the message of a failed check.
const WIDER = `[...document.querySelectorAll('#app *')].filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !el.closest('.table-scroll')).slice(0, 8).map((el) => el.tagName + (el.id ? '#' + el.id : '') + '.' + el.className + ' ' + Math.round(el.getBoundingClientRect().right) + ' ' + el.textContent.slice(0, 40))`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'w297-files-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'w297-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const load = (...p) => import(pathToFileURL(path.join(ROOT, ...p)).href);
  const { tabFiles, TAB_BOOK } = await load('tests', 'helpers', 'tax-tab-book.ts');
  const { statementBytes, toLotSpec } = await load('tests', 'fixtures', 'make-cg-tax-lots.ts');
  const { workedBook, taxYearBook } = await load('tests', 'fixtures', 'make-cg-sales.ts');
  const X = (await load('tests', 'helpers', 'sheetjs.ts')).loadSheetJS();
  const write = (name, bytes) => { const p = path.join(dir, name); fs.writeFileSync(p, bytes); return p; };
  const worked = workedBook();
  // the transactions file of the page: the tab book's own rows, so that there is a harvest, and the worked case's
  const files = tabFiles({ book: TAB_BOOK.book, flows: [...TAB_BOOK.flows, ...worked.flows] });
  // both names hold a token of the PAN's shape, made here so that none stands in the repository
  const PAN = ['ABCPE', '1234', 'F'].join('');
  const book = write(`syn-base ${PAN}.xlsx`, files.base);
  const irr = write(`syn-transactions_${PAN}.xlsx`, files.irr);
  const report = write('syn-gains.xlsx', statementBytes(worked.lots.map(toLotSpec), X));
  const years = write('syn-gains-two-years.xlsx', statementBytes(taxYearBook().lots.map(toLotSpec), X));
  const { cgFixtures } = await load('tests', 'fixtures', 'make-cg-statements.ts');
  const fixture = (id) => write(`${id}.xlsx`, cgFixtures(X).find((f) => f.id === id).bytes);
  const blank = fixture('cg-template-blank'), mismatch = fixture('cg-statement-footer-mismatch');

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const nextDownload = await allowDownloads(browser.cdp, path.join(dir, 'downloads'));
  const page = await openPage(browser.cdp);
  await page.viewport(1366, 900);
  const go = async (id) => { await page.eval(`location.hash = '#${id}'`); await sleep(500); };
  const shot = async (name, sel) => {
    if (!SHOTS) return;
    await page.eval('scrollTo(0, 0)'); // the bar that stays on top is then above the group, not over it
    await sleep(200);
    const clip = await page.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.left + scrollX - 8), y: Math.max(0, r.top + scrollY - 8), width: r.width + 16, height: r.height + 16 }; })()`);
    if (clip) await page.screenshot(path.join(SHOTS, `${name}.png`), clip);
  };
  const pick = async (input, file, chip, want) => {
    await page.setFiles(input, [file]);
    await page.waitFor(`${chip} === ${JSON.stringify(want)}`, 20000);
    return page.eval(chip);
  };
  const accept = async (button, chip) => {
    await page.eval(FOCUS(button));
    await page.press('Enter');
    await page.waitFor(`${chip} === 'Accepted'`, 10000);
    await sleep(300);
    return page.eval(chip);
  };
  const BASE = TEXT('#group-base-file .chip');
  const IRR = TEXT('#group-irr-file .chip');
  const base = async () => {
    await page.setFiles('#base-file-input', [book]);
    await page.waitFor(`${BASE} !== 'No file' && ${BASE} !== 'Accepted'`, 20000);
    await accept('#accept-file', BASE);
  };
  const section7 = async () => { await go('taxation'); return page.eval(TEXT('#app')); };

  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
  // 1
  check(await page.eval(`document.getElementById('cg-file-input')?.disabled === true`) && /base file/i.test(await page.eval(TEXT('#cg-file-disabled'))), '1. before a base file the slot waits, and says why', await page.eval(TEXT('#cg-file-disabled')));
  check(await page.eval(`document.getElementById('accept-cg-file')?.getAttribute('aria-disabled') === 'true'`), '1. nothing to accept yet');
  {
    const done = nextDownload(20000);
    await page.eval(FOCUS('#download-cg-template'));
    await page.press('Enter');
    const d = await done;
    check(d.state === 'completed' && /\.xlsx$/.test(d.name ?? ''), '1. the blank template downloads with no file loaded', d);
  }
  await base();
  await page.eval(SET_DATE('2026-09-30'));
  await sleep(300);
  check(await page.eval(`document.getElementById('cg-file-input')?.disabled === false`), '1. with the base file accepted the slot takes a file');
  const before = await section7();
  const WHERE = 'For the gains already realised this year, with their tax, and a check of the year\u2019s sales, load and accept the capital gains report in section 1 (Uploads and inputs).';
  check(await page.eval(TEXT('#cg-where')) === WHERE, '1. without a report section 7 says where to load it', await page.eval(TEXT('#cg-where')));
  await page.eval(FOCUS('#cg-where a'));
  await page.press('Enter');
  await sleep(500);
  check(await page.eval(`location.hash === '#uploads' && document.getElementById('cg-file-input') !== null`), '1. and its link leads there, with the keyboard', await page.eval('location.hash'));
  await section7();
  await shot('0-no-report-no-transactions', '#group-tax');
  await page.viewport(390, 844, true);
  console.log(`  section 7 on a phone's width before a report: ${JSON.stringify(await page.eval(WIDER))}`);
  await page.viewport(1366, 900);

  // 2
  await go('uploads');
  const read = await pick('#cg-file-input', report, CHIP, 'Read, waiting for Accept');
  check(read === 'Read, waiting for Accept', '2. the report is read and waits for Accept', read);
  const notes = await page.eval(TEXT('#cg-import-notes'));
  console.log(`  what the read found: ${notes}`);
  check(/sale/.test(notes) && /Sample Client A/.test(notes) && /2026-27/.test(notes) && /Left out, and why/.test(notes), '2. it says the sales, the investor, the year and what was left out', notes);
  check(await section7() === before, '2. a report that waits for Accept changes nothing in section 7');
  await go('uploads');
  await shot('1-slot-read', '#group-capital-gains');
  check(await accept('#accept-cg-file', CHIP) === 'Accepted', '2. accepted with the keyboard');
  const register = await page.eval(`[...document.querySelectorAll('#source-register tbody tr')].map((tr) => tr.textContent.replace(/\\s+/g, ' ').trim())`);
  check(register.some((r) => /Capital gains report/.test(r) && /syn-gains\.xlsx/.test(r)), '2. the source register lists it', register);
  await shot('2-slot-accepted', '#group-capital-gains');
  await page.eval(FOCUS('#cg-to-tax'));
  await page.press('Enter');
  await sleep(500);
  check(await page.eval(`location.hash === '#taxation' && document.getElementById('group-cg-realised') !== null`), '2. a link beside it leads to section 7, with the keyboard', await page.eval('location.hash'));

  // 3
  await section7();
  check(await page.eval(`document.getElementById('cg-where') === null`), '3. with the report the line on where to load it is gone');
  const LINKS = 'From the capital gains report, further down: Gains already realised this year and Check of the year\u2019s sales';
  check(await page.eval(TEXT('#cg-links')) === `${LINKS}.`, '3. and in its place the way to its two blocks', await page.eval(TEXT('#cg-links')));
  check(/^The report holds 3 sales in Tax year 2026-27/.test(await page.eval(TEXT('#cg-sales-line'))), '3. without a transactions file: the year\u2019s sales of the report', await page.eval(TEXT('#cg-sales-line')));
  const schemes = await page.eval(ROWS('.cg-schemes'));
  check(schemes.length === 3, '3. one row for each scheme', schemes);
  await page.eval(FOCUS('.cg-schemes button'));
  await page.press('Enter');
  check(await page.eval(`document.querySelectorAll('.cg-scheme-sales').length === 1 && document.activeElement?.getAttribute('aria-expanded') === 'true'`), '3. a scheme opens with the keyboard, and the focus stays on it');
  await shot('3-sales-listed', '#group-cg-sales');

  // 4
  await go('uploads');
  await pick('#irr-file-input', irr, IRR, 'Read, waiting for Accept');
  check(await accept('#accept-irr-file', IRR) === 'Accepted', '4. the transactions file is accepted');
  await section7();
  const line = await page.eval(TEXT('#cg-sales-line'));
  check(line === '1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file.', '4. the one line that answers', line);
  const tables = await page.eval(`[...document.querySelectorAll('#group-cg-sales table.cg-sales')].map((t) => ({ rows: t.tBodies[0].rows.length, folded: Boolean(t.closest('details')) && !t.closest('details').open }))`);
  check(JSON.stringify(tables) === JSON.stringify([{ rows: 3, folded: false }, { rows: 1, folded: true }]), '4. the three that need a look, then the one that agrees under a closed fold', tables);
  await shot('4-check', '#group-cg-sales');
  check(await page.eval(TEXT('#cg-links')) === `${LINKS} (3 of 4 do not agree).`, '4. the line at the top of the section says what the check found', await page.eval(TEXT('#cg-links')));
  await shot('4b-links', '#group-tax');
  for (const id of ['group-cg-realised', 'group-cg-sales']) {
    await page.eval('scrollTo(0, 0)');
    await page.eval(FOCUS(`#cg-links a[href="#${id}"]`));
    await page.press('Enter');
    await sleep(500);
    const at = await page.eval(`(() => {
      const pinned = ['.app-header', '.top-bar'].map((s) => document.querySelector(s)).filter((e) => e && getComputedStyle(e).position === 'sticky').map((e) => e.getBoundingClientRect().bottom);
      const top = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top;
      return { section: document.querySelector('section.panel')?.id, clear: Math.round(top - Math.max(0, ...pinned)), top: Math.round(top), of: innerHeight };
    })()`);
    check(at.section === 'taxation' && at.clear >= 0 && at.top < at.of * 0.75, `4. the link to ${id} scrolls to it, clear of what is pinned on top, and the section stays`, at);
    if (SHOTS) await page.screenshot(path.join(SHOTS, `4c-${id}.png`));
  }
  // the same links pressed with the mouse: the middle of the link's own box, once it is seen to be on top there
  const middle = (sel) => page.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({ block: 'center' }); const r = el.getClientRects()[0], x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, on: el.contains(document.elementFromPoint(x, y)) }; })()`);
  for (const [w, h, name] of [[1366, 900, 'desktop'], [390, 800, 'phone']]) {
    await page.viewport(w, h);
    for (const id of ['group-cg-realised', 'group-cg-sales']) {
      await page.eval('scrollTo(0, 0)');
      const at = await middle(`#cg-links a[href="#${id}"]`);
      await sleep(300);
      await page.click(at);
      await sleep(600);
      const got = await page.eval(`(() => { const g = document.getElementById('${id}'), r = g.getBoundingClientRect(); return { top: Math.round(r.top), seen: g.contains(document.elementFromPoint(innerWidth / 2, r.top + 14)), section: document.querySelector('section.panel')?.id }; })()`);
      check(at.on && got.seen && got.top < h * 0.75 && got.section === 'taxation', `4. the mouse on the link leads to ${id}, clear of what is pinned on top (${name})`, { at, got });
      await page.press('Tab');
      check(await page.eval(`document.getElementById('${id}').contains(document.activeElement)`), `4. and the next Tab goes into it (${name})`);
    }
  }
  await page.viewport(1366, 900);
  await go('uploads');
  const toTax = await middle('#cg-to-tax');
  await sleep(300);
  await page.click(toTax);
  await sleep(600);
  check(toTax.on && await page.eval('location.hash') === '#taxation', '4. the mouse on section 1\u2019s link leads to section 7', toTax);

  // 5
  const gains = await page.eval(TEXT('#cg-realised-line'));
  check(gains === 'Net gain of \u20b91,78,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b97,358, before surcharge.', '5. the year\u2019s gains and the tax before surcharge', gains);
  check(/1 sale of Sample Client A is only in the transactions file: its gain is not in these figures\./.test(await page.eval(TEXT('#group-cg-realised'))), '5. and that a sale of the transactions file is not in them');
  const used = `document.querySelector('.tax-assume input[aria-label="Exemption already used by Sample Client A"]')?.closest('td').textContent.replace(/\\s+/g, ' ').trim() ?? null`;
  check(/the report does not hold the whole year: the transactions file has a sale it leaves out/.test(await page.eval(used) ?? ''), '5. the harvest says why the exemption used is not known', await page.eval(used));
  await shot('5-realised', '#group-cg-realised');
  check(await page.eval(TYPE('Surcharge rate on the realised gains of Sample Client A', '15')), '5. the surcharge box is there by its name');
  await page.waitFor(`${TEXT('#cg-realised-line')} !== ${JSON.stringify(gains)}`, 5000);
  const typed = await page.eval(TEXT('#cg-realised-line'));
  check(typed === 'Net gain of \u20b91,78,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b98,462.', '5. with 15% typed, the tax with the surcharge', typed);
  await shot('6-realised-with-surcharge', '#group-cg-realised');
  await page.eval(TYPE('Surcharge rate on the realised gains of Sample Client A', '25'));
  await page.waitFor(`/limited to/.test(${TEXT('#group-cg-realised')})`, 5000);
  check(await page.eval(TEXT('#cg-realised-line')) === typed && /limited to 15% on the tax at 12\.5% and 20%/.test(await page.eval(TEXT('#group-cg-realised'))), '5. 25% typed: the same tax, and that it is limited to 15%', await page.eval(TEXT('#group-cg-realised')));
  await shot('6b-surcharge-limited', '#group-cg-realised');
  await page.eval(TYPE('Surcharge rate on the realised gains of Sample Client A', '15'));
  await page.waitFor(`!/limited to/.test(${TEXT('#group-cg-realised')})`, 5000);
  await shot('7-harvest', '#group-tax-harvest');

  // 6
  await go('uploads');
  await pick('#cg-file-input', years, CHIP, 'Read, waiting for Accept');
  await accept('#accept-cg-file', CHIP);
  await shot('8-slot-two-years', '#group-capital-gains');
  await section7();
  const usedB = used.replace('Client A', 'Client B');
  check(/it depends on the slab rate/.test(await page.eval(usedB) ?? ''), '6. the exemption used by B waits for the slab rate', await page.eval(usedB));
  await page.eval(TYPE('Slab rate on the realised gains of Sample Client B', '30'));
  await page.waitFor(`/from the capital gains report/.test(${usedB})`, 5000);
  const usedNow = await page.eval(`[document.querySelector('.tax-assume input[aria-label="Exemption already used by Sample Client B"]')?.value ?? null, ${usedB}, document.querySelector('.tax-assume input[aria-label="Slab rate of Sample Client B"]')?.value ?? null]`);
  check(usedNow[0] === '30000' && /\(from the capital gains report\)/.test(usedNow[1]) && usedNow[2] === '30', '6. the slab rate typed once: the harvest has it, and the exemption used from the report', usedNow);
  await shot('8b-two-investors', '#group-cg-realised');
  await shot('8c-harvest-from-report', '#group-tax-harvest');
  await page.eval(`(() => { const b = [...document.querySelectorAll('#group-cg-sales .chip-toggle')].find((x) => x.textContent === 'FY 2025-26'); b?.focus(); return Boolean(b); })()`);
  await page.press('Enter');
  const notesOf = await page.eval(`['group-cg-realised', 'group-cg-sales'].map((id) => document.querySelector('#' + id + ' .chip-toggle.on')?.textContent ?? null)`);
  check(notesOf.every((y) => y === 'FY 2025-26'), '6. the year picked in one block is the year of both', notesOf);
  check(/FY 2025-26/.test(await page.eval(TEXT('#cg-realised-line'))), '6. and its gains are shown', await page.eval(TEXT('#cg-realised-line')));
  await shot('9-last-year', '#group-cg-realised');

  // 8 (while both blocks stand)
  const unnamed = (await page.axNames('#group-cg-realised input, #group-cg-realised select, #group-cg-realised button, #group-cg-sales button')).filter((n) => !n);
  check(unnamed.length === 0, '8. every box, list and button of the two blocks has a name', unnamed);
  check(await page.eval(`document.querySelectorAll('#group-cg-realised [style], #group-cg-sales [style]').length === 0`), '8. no inline style in section 7\u2019s blocks');
  check(!(await page.eval(SIDEWAYS)), '8. section 7 does not scroll sideways');
  await page.viewport(390, 844, true);
  check(!(await page.eval(SIDEWAYS)), '8. nor on a phone\u2019s width', await page.eval(WIDER));
  await go('uploads');
  check(!(await page.eval(SIDEWAYS)), '8. nor does section 1, on a phone\u2019s width');
  await page.viewport(1366, 900);

  // 9 (while the three files stand)
  const names = await page.eval(`[...document.querySelectorAll('#source-register tbody tr')].map((tr) => tr.textContent).filter((t) => t.includes('[PAN removed]')).length`);
  check(names === 2, '9. the source register has both names, without the PAN', names);
  await shot('10-names', '#source-register');
  const holds = [];
  for (const id of ['uploads', 'overview', 'observations', 'analytics', 'holdings', 'rebalancing', 'taxation', 'market-updates', 'annexure']) {
    await go(id);
    if (await page.eval(`document.documentElement.outerHTML.includes(${JSON.stringify(PAN)}) || document.title.includes(${JSON.stringify(PAN)}) || [...document.querySelectorAll('input')].some((i) => i.value.includes(${JSON.stringify(PAN)}))`)) holds.push(id);
  }
  check(holds.length === 0, '9. no section holds the PAN of a file\u2019s name', holds);
  await go('uploads');
  check(await page.eval(`[...document.querySelectorAll('input[type=file]')].every((i) => i.files.length === 0)`), '9. no file box keeps the file, whose name the browser would show');

  // 7
  await page.eval(FOCUS('#remove-cg-file'));
  await page.press('Enter');
  await page.waitFor(`${CHIP} === 'No file'`, 10000);
  check(await page.eval(CHIP) === 'No file', '7. Remove empties the slot', await page.eval(CHIP));
  await section7();
  check(await page.eval(TEXT('#cg-where')) === WHERE && await page.eval(`document.getElementById('group-cg-sales') === null`), '7. with the transactions file alone, the line on where to load it is back');
  await shot('11-no-report', '#group-tax');
  await go('uploads');
  await page.eval(FOCUS('#remove-irr-file'));
  await page.press('Enter');
  await page.waitFor(`${IRR} === 'No file'`, 10000);
  check(await section7() === before, '7. section 7 reads exactly as before the report');

  // 10
  await go('uploads');
  check(await pick('#cg-file-input', blank, CHIP, 'Refused') === 'Refused' && /Refused: the file is blank: the sheet "Capital Gains" has its column headings and no row under them\./.test(await page.eval(TEXT('#group-capital-gains'))), '10. the blank template is refused as blank', await page.eval(TEXT('#group-capital-gains')));
  await shot('12-blank', '#group-capital-gains');
  await pick('#cg-file-input', mismatch, CHIP, 'Read, waiting for Accept');
  await accept('#accept-cg-file', CHIP);
  await section7();
  check(/^The rows do not add up to the report\u2019s own totals .*The figures here are those of the rows\.$/.test(await page.eval(TEXT('#cg-totals-off'))), '10. rows that do not add up to the report\u2019s totals: said in section 7 too', await page.eval(TEXT('#cg-totals-off')));
  await shot('13-totals-off', '#group-cg-realised');

  // 7, once more
  await go('uploads');
  await pick('#cg-file-input', report, CHIP, 'Read, waiting for Accept');
  await accept('#accept-cg-file', CHIP);
  await base();
  check(await page.eval(`${CHIP} === 'No file' && !document.getElementById('cg-import-notes')`), '7. a new base file clears it', await page.eval(CHIP));

  // 8
  check(await page.eval(`document.querySelectorAll('#group-capital-gains [style]').length === 0`), '8. no inline style in the slot');
  check((await page.eval('(window.__cspv || []).slice()')).length === 0, '8. no violation of the page\u2019s CSP');
  check(page.console.length === 0 && page.exceptions.length === 0 && page.log.length === 0, '8. no console error, exception or log error', { console: page.console, exceptions: page.exceptions, log: page.log });
  const foreign = page.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:'));
  check(foreign.length === 0, '8. no request but the page itself', foreign);
} catch (e) {
  check(false, `the run failed: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (browser) await browser.close();
  for (const d of [dir, profile]) {
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* the browser may still hold a file */ }
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `cg-slot.cdp: ${failed} of ${results.length} checks FAILED` : `cg-slot.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
