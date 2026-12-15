#!/usr/bin/env node
// refresh-coverage.mjs: does the month's refresh cover the new application (/next/) as well as the live page? The
// owner's ruling of 8 and 9 Dec 2026, "Same refresh, same day (Recommended)": each monthly refresh updates both
// dashboards from the same files, and his one word "publish" covers both. Zero dependencies (Node 24 built-ins).
//
//   node scripts/validation/refresh-coverage.mjs [--root <dir>] [--built <file>]
//
//   --root    the repository to read (default: this one): index.html, data/refdata/, the hybrid rows file,
//             app/src/config/price-days.json and the files of REFDATA_BLOCKS, all relative to it
//   --built   a built page of the new application (scripts/build.mjs --out <file>); adds checks d and e. Without it
//             the output says that checks d and e were NOT run. --built or --root with no value, or an empty one (an
//             unset shell variable), is a usage error (exit 1).
//
// Read-only: it writes no file and opens no connection. It prints names, dates and hashes, never a figure.
// Exit 1 on any FAIL, 0 when every check passes. A missing or unreadable input is a plain FAIL line naming the file.
//   a. data/refdata/*.json equal what scripts/data-extract.ts renders from index.html (as data-extract --check).
//   b. Every key of data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json is a key of HYBRID_ANALYTICS, and its asOn is
//      the ISO day of that entry's `vintage` tag when it carries one (a look-through carried forward,
//      docs/MONTHLY_REFRESH.md step 7f), else the ISO day of DATA_DATES.analytics.
//   c. app/src/config/price-days.json has an entry under `months` for VINTAGE.json's dataMonth.
//   d. (--built) every refdata-<NAME> block of the built page is JSON-equal to its REFDATA_BLOCKS file, no block is
//      missing or extra, and the built refdata-VINTAGE dataMonth is the month of the live page's
//      DATA_DATES.performance.
//   e. (--built) for the first, middle (index floor(n/2)) and last key, in sorted key order, of MF_PERF, MF_PERF_DIRECT
//      and SIF_PERF, the live page's entry and the built page's entry are deep-equal (key order ignored). Prints the
//      name and "equal" only.
// It also prints the live page's MD5 and SHA-256 and, with --built, the built page's SHA-256.
// The JSON blocks of the built page carry -0 as 0 (build.mjs jsonBlock uses JSON.stringify), so 0 and -0 compare equal.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { renderRefdata, embeddedBlocks } from '../data-extract.ts';
import { REFDATA_BLOCKS } from '../build.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const ROWS_FILE = 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json';
export const PRICE_DAYS_FILE = 'app/src/config/price-days.json';
export const PARITY_BLOCKS = Object.freeze(['MF_PERF', 'MF_PERF_DIRECT', 'SIF_PERF', 'SIF_PERF_DIRECT']);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "YYYY-MM-DD" of a vintage tag written "D Mon YYYY" (as DATA_DATES) or "YYYY-MM-DD"; null when it is neither. */
export function isoOfTag(text) {
  if (typeof text !== 'string') return null;
  let y, m, d;
  let r = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(text);
  if (r) { y = +r[1]; m = +r[2]; d = +r[3]; } else {
    r = /^\s*(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -](\d{4})\s*$/.exec(text);
    if (!r) return null;
    d = +r[1]; m = MONTHS.indexOf(r[2].toLowerCase()) + 1; y = +r[3];
  }
  const t = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Deep equality of JSON values; object key order ignored; 0 and -0 equal. */
export function jsonEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && jsonEqual(a[k], b[k]));
}

/** The refdata-<NAME> JSON blocks of a built page, parsed, by NAME. */
export function builtBlocks(html) {
  const out = new Map();
  const re = /<script type="application\/json" id="refdata-([A-Za-z][A-Za-z0-9_-]*)">/g;
  let m;
  while ((m = re.exec(html))) {
    const end = html.indexOf('</script>', re.lastIndex);
    if (end < 0) throw new Error(`refdata-${m[1]} has no end tag`);
    if (out.has(m[1])) throw new Error(`refdata-${m[1]} appears twice`);
    out.set(m[1], JSON.parse(html.slice(re.lastIndex, end)));
    re.lastIndex = end;
  }
  return out;
}

/** first, middle (floor(n/2)) and last key in sorted order; fewer when the block has fewer keys. */
export function sampleKeys(obj) {
  const keys = Object.keys(obj).sort();
  if (!keys.length) return [];
  return [...new Set([keys[0], keys[Math.floor(keys.length / 2)], keys[keys.length - 1]])];
}

const hash = (algo, buf) => crypto.createHash(algo).update(buf).digest('hex');
/** A file read whose failure carries a plain message naming the file ("<name> not found" or "<name> unreadable"). */
function fileFail(name, e) {
  const err = new Error(e && e.code === 'ENOENT' ? `${name} not found` : `${name} unreadable${e && e.code ? ` (${e.code})` : ' (not JSON)'}`);
  err.plain = true;
  return err;
}
function readBytes(p, name) { try { return fs.readFileSync(p); } catch (e) { throw fileFail(name, e); } }
function readText(p, name) { return readBytes(p, name).toString('utf8'); }
function readJsonAt(p, name) { const t = readText(p, name); try { return JSON.parse(t); } catch { throw fileFail(name, null); } }
function listDir(p, name) { try { return fs.readdirSync(p); } catch (e) { throw fileFail(name, e); } }

/** Runs the checks; returns { lines, fails } (each FAIL also in lines). Reads only. */
export function run({ root = REPO, built = null } = {}) {
  const lines = [];
  let fails = 0;
  const pass = (c, text) => lines.push(`  PASS  ${c}  ${text}`);
  const fail = (c, text) => { fails++; lines.push(`  FAIL  ${c}  ${text}`); };
  const guard = (c, fn) => { try { fn(); } catch (e) { fail(c, e && e.plain ? e.message : `could not be checked: ${e && e.message ? e.message : e}`); } };
  const rel = (p) => path.relative(root, p).split(path.sep).join('/');
  const readJson = (p) => readJsonAt(p, rel(p));

  const htmlPath = path.join(root, 'index.html');
  const refDir = path.join(root, 'data', 'refdata');
  let liveBytes = null;
  guard('a', () => { liveBytes = readBytes(htmlPath, 'index.html'); });
  let rendered = null, live = null;
  if (liveBytes) {
    lines.push(`live page index.html  ${liveBytes.length} bytes  MD5 ${hash('md5', liveBytes)}  SHA-256 ${hash('sha256', liveBytes)}`);
    const html = liveBytes.toString('utf8');
    guard('a', () => { rendered = renderRefdata(html); live = embeddedBlocks(html).REFDATA; });
  }
  const vintage = rendered ? JSON.parse(rendered.get('VINTAGE.json')) : null;
  const dataMonth = vintage ? vintage.dataMonth : null;
  const analyticsEntry = vintage ? Object.values(vintage.blocks).find((b) => b.asOnFrom === 'DATA_DATES.analytics') : undefined;
  const analyticsIso = analyticsEntry ? analyticsEntry.asOn : null;

  // a. data/refdata against index.html
  if (rendered) guard('a', () => {
    const problems = [];
    for (const [f, text] of rendered) {
      const p = path.join(refDir, f);
      if (!fs.existsSync(p)) problems.push(`missing ${f}`);
      else if (readText(p, rel(p)) !== text) problems.push(`differs ${f}`);
    }
    for (const f of listDir(refDir, 'data/refdata').filter((x) => x.endsWith('.json'))) if (!rendered.has(f)) problems.push(`not generated ${f}`);
    if (problems.length) for (const p of problems) fail('a', `data/refdata ${p} (run node scripts/data-extract.ts)`);
    else pass('a', `data/refdata equals index.html (${rendered.size} files); VINTAGE dataMonth ${dataMonth}`);
  });

  // b. the hybrid rows' asOn against DATA_DATES.analytics or the entry's vintage tag
  guard('b', () => {
    if (!liveBytes) { fail('b', 'not checked: index.html not readable'); return; }
    if (analyticsIso === null) throw new Error('DATA_DATES.analytics is missing or not a date');
    const rows = readJson(path.join(root, ROWS_FILE));
    const ha = readJson(path.join(refDir, 'HYBRID_ANALYTICS.json'));
    const keys = Object.keys(rows).sort();
    let tagged = 0, bad = 0;
    const liveHa = live && live.HYBRID_ANALYTICS && typeof live.HYBRID_ANALYTICS === 'object' ? live.HYBRID_ANALYTICS : ha;
    const haCount = Object.keys(liveHa).length;
    if (!keys.length && haCount) { fail('b', `${ROWS_FILE} has no keys, but HYBRID_ANALYTICS has ${haCount} (the live page)`); return; }
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(ha, k)) { bad++; fail('b', `rows key not in HYBRID_ANALYTICS: ${k}`); continue; }
      const tag = ha[k] && typeof ha[k] === 'object' ? ha[k].vintage : undefined;
      let expected = analyticsIso, from = 'DATA_DATES.analytics';
      if (tag !== undefined) {
        tagged++;
        expected = isoOfTag(tag); from = `its vintage tag "${tag}"`;
        if (expected === null) { bad++; fail('b', `${k}: vintage tag "${tag}" is not a date`); continue; }
      }
      const asOn = rows[k] && typeof rows[k] === 'object' ? rows[k].asOn : undefined;
      if (asOn !== expected) { bad++; fail('b', `${k}: asOn ${asOn === undefined ? 'missing' : asOn}, expected ${expected} (${from})`); }
    }
    if (!bad) pass('b', `${ROWS_FILE}: ${keys.length} keys, all in HYBRID_ANALYTICS; asOn ${analyticsIso} (DATA_DATES.analytics)${tagged ? `, ${tagged} keys at their vintage tag` : ', no vintage tag'}`);
  });

  // c. a price-days entry for the data month
  guard('c', () => {
    if (!liveBytes) { fail('c', 'not checked: index.html not readable'); return; }
    const pd = readJson(path.join(root, PRICE_DAYS_FILE));
    if (typeof dataMonth !== 'string') fail('c', 'VINTAGE dataMonth is not available (DATA_DATES.performance missing or not a date)');
    else if (pd && pd.months && pd.months[dataMonth] && typeof pd.months[dataMonth] === 'object') pass('c', `${PRICE_DAYS_FILE} has the month ${dataMonth}`);
    else fail('c', `${PRICE_DAYS_FILE} has no entry for the month ${dataMonth} (docs/MONTHLY_REFRESH.md step 8, price days)`);
  });

  if (built) {
    let builtBytes = null;
    guard('d', () => { builtBytes = readBytes(built, path.basename(built)); });
    if (builtBytes) lines.push(`built page ${path.basename(built)}  ${builtBytes.length} bytes  SHA-256 ${hash('sha256', builtBytes)}`);
    else fail('e', 'not checked: the built page is not readable');
    let blocks = null;
    if (builtBytes) guard('d', () => { blocks = builtBlocks(builtBytes.toString('utf8')); });
    // d. every embedded block equal to its file; the built data month is the live page's
    if (blocks) guard('d', () => {
      let bad = 0;
      const names = new Set();
      for (const [name, file] of REFDATA_BLOCKS) {
        names.add(name);
        if (!blocks.has(name)) { bad++; fail('d', `refdata-${name} missing from the built page`); continue; }
        if (!jsonEqual(blocks.get(name), readJson(path.join(root, file)))) { bad++; fail('d', `refdata-${name} differs from ${file}`); }
      }
      for (const name of blocks.keys()) if (!names.has(name)) { bad++; fail('d', `refdata-${name} in the built page is not in REFDATA_BLOCKS`); }
      const bv = blocks.get('VINTAGE');
      const builtMonth = bv && typeof bv === 'object' ? bv.dataMonth : undefined;
      if (typeof dataMonth !== 'string' || builtMonth !== dataMonth) {
        bad++; fail('d', `built VINTAGE dataMonth ${builtMonth}, live DATA_DATES.performance month ${dataMonth}`);
      }
      if (!bad) pass('d', `${REFDATA_BLOCKS.length} refdata blocks equal their files; built dataMonth ${builtMonth} = live DATA_DATES.performance month`);
    });
    // e. sample funds deep-equal on both pages
    if (blocks && !live) fail('e', 'not checked: index.html not readable');
    if (blocks && live) guard('e', () => {
      for (const name of PARITY_BLOCKS) {
        const l = live[name], b = blocks.get(name);
        if (!l || typeof l !== 'object' || !b || typeof b !== 'object') { fail('e', `${name} missing on the ${!l ? 'live' : 'built'} page`); continue; }
        const keys = sampleKeys(l);
        if (!keys.length) { fail('e', `${name} is empty on the live page`); continue; }
        for (const k of keys) {
          if (!Object.prototype.hasOwnProperty.call(b, k)) fail('e', `${name} "${k}" missing on the built page`);
          else if (!jsonEqual(l[k], b[k])) fail('e', `${name} "${k}" not equal`);
          else pass('e', `${name} "${k}" equal`);
        }
      }
    });
  }
  const notRun = 'checks d and e were NOT run (they need --built <page>)';
  if (!built) lines.push(`  NOT RUN  d, e  ${notRun}`);
  lines.push(built ? (fails ? `refresh-coverage: ${fails} FAIL` : 'refresh-coverage: PASS')
    : (fails ? `refresh-coverage: ${fails} FAIL on checks a to c; ${notRun}` : `refresh-coverage: PASS on checks a to c only; ${notRun}`));
  return { lines, fails };
}

/** The value of an option, null when the option is absent; throws a usage error when it is given without a value. */
function opt(argv, name) {
  const i = argv.indexOf(name);
  if (i < 0) return null;
  const v = argv[i + 1];
  if (v === undefined || v.trim() === '' || v.startsWith('--')) throw Object.assign(new Error(`${name} needs a file`), { usage: true });
  return v;
}

function main(argv) {
  let root, built;
  try {
    root = opt(argv, '--root') ? path.resolve(opt(argv, '--root')) : REPO;
    built = opt(argv, '--built') ? path.resolve(opt(argv, '--built')) : null;
  } catch (e) {
    console.error(`refresh-coverage: usage error: ${e.message}; usage: node scripts/validation/refresh-coverage.mjs [--root <dir>] [--built <file>]`);
    return 1;
  }
  try {
    const { lines, fails } = run({ root, built });
    for (const l of lines) console.log(l);
    return fails ? 1 : 0;
  } catch (e) {
    console.log(`refresh-coverage: FAIL ${e && e.message ? e.message : e}`);
    return 1;
  }
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
