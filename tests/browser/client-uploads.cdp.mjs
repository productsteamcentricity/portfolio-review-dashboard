#!/usr/bin/env node
// covers: E-09 E-10 U-11 U-12 W-3 KI-001 M2.3 A15 (the client look-through uploads of section 1, on the built page)
// client-uploads.cdp.mjs: the built page (app/dist/index.html, run `node scripts/build.mjs` first) in headless Edge or Chrome
// with a fresh profile, deleted at the end. Synthetic files only (tests/fixtures/make-books.ts, make-client-uploads.ts),
// written to a temporary folder and deleted at the end; nothing leaves this machine. Local only, not part of CI, as the
// other *.cdp.mjs scripts.
//
//   node tests/browser/client-uploads.cdp.mjs [--browser <exe>] [--json <file>]
//
// Checks (a review holding only the PMS "Alpha", 1 Cr):
//   1. before a review both slots are disabled with the reason; after Accept they take a file;
//   2. the synthetic statement (Alpha PMS 40/30/20/cash 10, Beta AIF Percent, Gamma AIF Fraction) is accepted: the counts,
//      the scale list, the fractions list, the use line, "not used by any holding" and the date line are on the slot;
//   3. section 4: market cap Large 70.00%, Small 20.00%, Others 10.00%; "Alpha" marked "uploaded statement, date not stated";
//   4. Remove: section 4's equity groups read exactly as before the upload;
//   5. a workbook with a sheet named "PMS" is refused, naming the performance input, nothing kept;
//   5b. a statement adding to 90 shows its line (60.00 typed reads 66.67) and, no holding using it, the chip
//      "Read, not used by any holding";
//   6. the bonds file: "Read, not used", "read and checked; not yet used in the look-through";
//   7. a new base file clears both slots;
//   8. no inline style in the group; no console error, exception or log error; no request but the page itself.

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
const CHIP = (slot) => TEXT(`#client-${slot}-slot .chip`);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'a15-files-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'a15-profile-'));
let browser = null;
try {
  if (!fs.existsSync(DIST)) throw new Error('app/dist/index.html is missing: run node scripts/build.mjs');
  const { bookBytes } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-books.ts')).href);
  const { loadSheetJS } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers', 'sheetjs.ts')).href);
  const { SOA_HEADER, alphaRows, twoRows, bondsFile } = await import(pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'make-client-uploads.ts')).href);
  const X = loadSheetJS();
  const xlsxOf = (sheets) => {
    const wb = X.utils.book_new();
    for (const [n, rows] of Object.entries(sheets)) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), n);
    return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
  };
  const write = (name, bytes) => { const p = path.join(dir, name); fs.writeFileSync(p, bytes); return p; };
  const book = write('syn-alpha-pms.xlsx', bookBytes(X, [{
    client: 'Sample Client A', name: 'Alpha', cat: '', asset: 'Equity', folio: 'P1', amc: '', product: 'PMS', dist: 'Centricity', units: 1000,
    invested: 8e6, mv: 1e7, xirr: 10, bmxirr: 9, days: 400, purchase: [2025, 1, 15],
  }]));
  const statement = write('syn-statement.xlsx', xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Beta AIF Percent', 25, 75), ...twoRows('Gamma AIF Fraction', 0.25, 0.75)] }));
  const ninety = write('syn-ninety.xlsx', xlsxOf({ S: [SOA_HEADER,
    ['PMS', 'Ninety PMS', 'Large One Ltd.', '', 60, 'Bank', 'INE000000000', 'Large Cap'],
    ['PMS', 'Ninety PMS', 'Small One Ltd.', '', 20, 'IT', 'INE000000000', 'Small Cap'],
    ['PMS', 'Ninety PMS', 'TREPS', '', 10, '', 'INE000000000', '']] }));
  const perf = write('syn-performance.xlsx', xlsxOf({ PMS: [['Scheme', '1Y'], ['Alpha', 12]] }));
  const bonds = write('syn-bonds.xlsx', xlsxOf({ Bonds: bondsFile() }));

  const exe = findBrowser(opt('--browser'));
  console.log(`browser: ${exe}`);
  browser = await launch(exe, profile);
  const page = await openPage(browser.cdp);
  const go = async (id) => { await page.eval(`location.hash = '#${id}'`); await sleep(500); };
  const load = async () => {
    await page.setFiles('#base-file-input', [book]);
    await page.waitFor(`(() => { const c = document.querySelector('#group-base-file .chip'); return Boolean(c && c.textContent !== 'No file'); })()`, 20000);
    await sleep(300);
    await page.eval(FOCUS('#accept-file'));
    await page.press('Enter');
    await page.waitFor(`(document.querySelector('#group-base-file .chip')?.textContent ?? null) === 'Accepted'`, 10000);
    await sleep(400);
  };
  const equityText = async () => {
    await go('analytics');
    await page.waitFor(`Boolean(document.getElementById('group-lt-equity-mix'))`, 10000);
    return { mcap: await page.eval(TEXT('#lt-equity-mcap')), holdings: await page.eval(TEXT('#group-lt-equity-holdings')), mix: await page.eval(TEXT('#group-lt-equity-mix')), top: await page.eval(TEXT('#group-lt-equity')) };
  };

  await page.navigate(`${pathToFileURL(DIST).href}#uploads`);
  await page.waitFor(`document.getElementById('app')?.dataset.ready === 'true'`);
  // 1
  check(await page.eval(`document.getElementById('client-soa-input')?.disabled === true && document.getElementById('client-bonds-input')?.disabled === true`), '1. before a review both inputs are disabled');
  check(/^Accept a base file first/.test(await page.eval(TEXT('#client-soa-disabled'))), '1. the reason is given', await page.eval(TEXT('#client-soa-disabled')));
  check(await page.eval(`![...document.querySelectorAll('label')].some((l) => /PMS[/]AIF performance/i.test(l.textContent ?? ''))`), '1. no PMS/AIF performance input on the page ("not on this page yet" holds)');
  check(/It is NOT the PMS\/AIF performance file/.test(await page.eval(TEXT('#client-soa-help'))) && /It is NOT the PMS\/AIF performance file/.test(await page.eval(TEXT('#client-bonds-help'))), '1. each slot says which input it is not');
  await load();
  check(await page.eval(`document.getElementById('client-soa-input')?.disabled === false`), '1. after Accept the statement input takes a file');
  const before = await equityText();
  console.log(`  section 4 before: ${before.mcap} | ${before.holdings.slice(0, 300)}`);

  // 2
  await go('uploads');
  await page.setFiles('#client-soa-input', [statement]);
  await page.waitFor(`${CHIP('soa')} === 'In use, see the notes'`, 15000);
  check(/^In use, see the notes\. syn-statement\.xlsx, /.test(await page.eval(TEXT('#client-soa-status'))), '2. the outcome is in the status region (C1)', await page.eval(TEXT('#client-soa-status')));
  const notes = await page.eval(TEXT('#client-soa-notes'));
  console.log(`  statement notes: ${notes}`);
  // textContent: a heading and its lines run together (no space between elements)
  check(await page.eval(TEXT('#client-soa-note-counts')) === 'Read3 schemes found on the sheet "Statement": 1 used by a holding of this review, 2 read but not used, 0 refused. 8 rows read into the schemes not refused.No row skipped.', '2. the counts', await page.eval(TEXT('#client-soa-note-counts')));
  check(/Gamma AIF Fraction: fractions, each times 100\./.test(await page.eval(TEXT('#client-soa-note-scale'))), '2. how each scheme was read');
  check(/Gamma AIF Fraction$/.test(await page.eval(TEXT('#client-soa-note-fractions'))), '2. the fractions list');
  check(await page.eval(TEXT('#client-soa-note-use')) === 'Used in the look-throughAlpha (PMS): used by Alpha (the look-through\'s source for it: the uploaded statement).', '2. the use line', await page.eval(TEXT('#client-soa-note-use')));
  check(await page.eval(TEXT('#client-soa-note-unused')) === 'Not used by any holdingBeta AIF PercentGamma AIF FractionAn uploaded scheme is used only by a holding of the same class (PMS or AIF) whose name matches it.', '2. not used by any holding', await page.eval(TEXT('#client-soa-note-unused')));
  // W-95: no date typed, no Valuation Date in this book and no as-on date set on the page: "date not stated" stays, said why
  check(/date not stated in the client statement.*the base file gives no Valuation Date and the review has no as-on date/.test(await page.eval(TEXT('#client-soa-note-date'))), '2. the date line');
  check((await page.eval(TEXT('#client-soa-note-date'))).includes('Section 4 marks a holding that uses one "uploaded statement, date not stated"'), '2. the date line names the cell of section 4 (W-63c N1)');
  check(!notes.includes('(*)'), '2. no engine key printed');

  // 3
  const after = await equityText();
  console.log(`  section 4 after: ${after.mcap} | ${after.holdings.slice(0, 400)}`);
  check(/Large Cap.*70\.00%/.test(after.mcap) && /Small Cap.*20\.00%/.test(after.mcap) && /Others.*10\.00%/.test(after.mcap), '3. market cap Large 70.00%, Small 20.00%, Others 10.00%', after.mcap);
  // W-63b F1: the holding read from the upload is marked where its date is shown, and the dates note says why
  check(/Holdings included.*Alphauploaded statement, date not stated1\.00100\.00%/.test(after.holdings) && /No holding is left out\./.test(after.holdings), '3. section 4 marks "Alpha": "uploaded statement, date not stated", 100.00%', after.holdings.slice(0, 400));
  check(/^A holding marked "uploaded statement" is read from the client statement uploaded in section 1/.test(await page.eval(TEXT('#lt-equity-upload-dates'))), '3. the dates note explains the mark');

  // 4
  await go('uploads');
  await page.eval(FOCUS('#client-soa-remove'));
  await page.press('Enter');
  await page.waitFor(`${CHIP('soa')} === 'No file'`, 10000);
  const restored = await equityText();
  check(JSON.stringify(restored) === JSON.stringify(before), '4. Remove: section 4 reads exactly as before the upload', { before: before.mcap, restored: restored.mcap });

  // 5
  await go('uploads');
  await page.setFiles('#client-soa-input', [perf]);
  await page.waitFor(`${CHIP('soa')} === 'Refused'`, 10000);
  const refusal = `${await page.eval(TEXT('#client-soa-status'))} ${await page.eval(TEXT('#client-soa-refusal'))}`;
  check(/^Refused\. syn-performance\.xlsx, .* Refused: this looks like a PMS\/AIF performance file .*load it in the PMS\/AIF performance input.*Nothing of the file is kept\.$/.test(refusal), '5. a "PMS" sheet is refused naming the performance input, nothing kept', refusal);

  // 5b (W-63b B2, B3): a statement adding to 90 says so, with its worked figure; a statement no holding uses has the true chip
  await page.setFiles('#client-soa-input', [ninety]);
  await page.waitFor(`${CHIP('soa')} === 'Read, not used by any holding'`, 10000);
  const n100 = await page.eval(TEXT('#client-soa-note-not-100'));
  check(n100 === 'Rows not adding to 100%Ninety PMS: the rows add to 90.00%. On section 4 its market-cap mix is shares of that total (a row typed 60.00 reads 66.67), its sector mix is shares of its rows other than cash, and its company lines are as typed (default awaiting the owner).', '5b. the 90 statement shows its line', n100);
  check(await page.eval(CHIP('soa')) === 'Read, not used by any holding', '5b. a statement no holding uses: "Read, not used by any holding"');

  // 6
  await page.setFiles('#client-bonds-input', [bonds]);
  await page.waitFor(`${CHIP('bonds')} === 'Read, not used'`, 10000);
  const bnotes = await page.eval(TEXT('#client-bonds-notes'));
  console.log(`  bonds notes: ${bnotes}`);
  check(/3 instruments read, 4 rows used, from the sheet "Bonds" \(the simple bonds layout\)\./.test(bnotes) && /Read and checked; not yet used in the look-through \(default awaiting the owner\)/.test(bnotes), '6. the bonds file: read and checked, not yet used', bnotes);

  // 7
  await load();
  check(await page.eval(`${CHIP('soa')} === 'No file' && ${CHIP('bonds')} === 'No file' && !document.getElementById('client-bonds-notes')`), '7. a new base file clears both slots');

  // 8
  check(await page.eval(`document.querySelectorAll('#group-client-uploads [style]').length === 0`), '8. no inline style in the group');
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
console.log(failed ? `client-uploads.cdp: ${failed} of ${results.length} checks FAILED` : `client-uploads.cdp: all ${results.length} checks pass`);
const json = opt('--json');
if (json) fs.writeFileSync(json, JSON.stringify({ results, failed }, null, 2) + '\n');
process.exitCode = failed ? 1 : 0;
