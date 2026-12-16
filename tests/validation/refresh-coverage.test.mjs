// covers: E-89 E-99 D-035 D-024 D-034 (the monthly refresh covers /next/: "Same refresh, same day (Recommended)", 8 and 9 Dec 2026)
// scripts/validation/refresh-coverage.mjs on synthetic trees in the temp folder: a tiny index.html, the data/refdata
// files rendered from it, a hybrid rows file, price days, the owner tables and a built page made of refdata blocks.
// Each check a to e fails on its own broken input and passes on the matched one; the script writes nothing and its
// source opens no connection. No build runs here: the real-files PASS run is a worker step (ticket check 7, amendment 3).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as rc from '../../scripts/validation/refresh-coverage.mjs';
import { renderRefdata, REFDATA_KEYS } from '../../scripts/data-extract.ts';
import { REFDATA_BLOCKS, jsonBlock } from '../../scripts/build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, '..', '..', 'scripts', 'validation', 'refresh-coverage.mjs');

let TMP;
before(() => { TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-coverage-')); });
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const fundBlock = (prefix) => Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map((x, i) => [`${prefix} Fund ${x}`, { r1: i + 0.5, r3: -0 }]));

/** A synthetic REFDATA with every legacy key; `tag` gives HYBRID key "Hybrid Fund B" a vintage tag. */
function refdata({ tag, emptyHybrid } = {}) {
  const r = Object.fromEntries(REFDATA_KEYS.map((k) => [k, {}]));
  r.FUND_RANKS = { 'Synthetic Fund A': { code: '100001' } };
  r.DATA_DATES = { analytics: '31 Oct 2026', performance: '31 Oct 2026', direct: '31 Oct 2026', sif: '31 Oct 2026', sifDirect: '31 Oct 2026' };
  r.MF_PERF = fundBlock('Regular');
  r.MF_PERF_DIRECT = fundBlock('Direct');
  r.SIF_PERF = fundBlock('Sif');
  r.SIF_PERF_DIRECT = fundBlock('SifDirect');
  r.STOCK_RET = { STK1: { r1: 1 } };
  r.HYBRID_ANALYTICS = { 'Hybrid Fund A': { eq: {}, db: {} }, 'Hybrid Fund B': { eq: {}, db: {} } };
  if (tag) r.HYBRID_ANALYTICS['Hybrid Fund B'].vintage = tag;
  if (emptyHybrid) r.HYBRID_ANALYTICS = {};
  return r;
}

const pageOf = (ref) => `<!doctype html><html><head></head><body>\n<script>window.REFDATA = ${JSON.stringify(ref)};</script>\n`
  + `<script>window.MF_ER_TABLE = {"X":{"er":1}};</script>\n`
  // W-171: the live page's Market Update block, which the built page carries as refdata-MARKET_UPDATE
  + `<script>var MARKET_UPDATE_IMAGES=[];\nvar MARKET_UPDATE_DATA={"label":"Synthetic","slides":[]};\nvar MARKET_UPDATE_BUILTIN=MARKET_UPDATE_IMAGES.slice();</script>\n</body></html>\n`;

const write = (root, rel, text) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };

/** A matched tree: every check passes. Returns its root and the built page's path. */
function tree(name, { tag, rowsAsOn, emptyHybrid } = {}) {
  const root = path.join(TMP, name);
  const html = pageOf(refdata({ tag, emptyHybrid }));
  write(root, 'index.html', html);
  for (const [f, text] of renderRefdata(html)) write(root, `data/refdata/${f}`, text);
  const asOnB = rowsAsOn ?? (tag ? '2026-09-30' : '2026-10-31');
  if (emptyHybrid) write(root, rc.ROWS_FILE, '{}');
  else write(root, rc.ROWS_FILE, JSON.stringify({ 'Hybrid Fund A': { asOn: '2026-10-31', file: 'hybrid' }, 'Hybrid Fund B': { asOn: asOnB, file: 'hybrid' } }));
  write(root, rc.PRICE_DAYS_FILE, JSON.stringify({ months: { '2026-10': { MF_PERF: '2026-11-02' } } }));
  write(root, 'data/owner/fund-aliases.json', '{"aliases":{}}');
  write(root, 'data/owner/rating-map.json', '{"AAA":"AAA"}');
  const built = path.join(root, 'built.html');
  write(root, 'built.html', builtPage(root));
  return { root, built };
}

/** A built page holding one refdata block per REFDATA_BLOCKS entry, read from the tree; `edit` may change blocks. */
function builtPage(root, edit = () => {}) {
  const blocks = new Map(REFDATA_BLOCKS.map(([n, f]) => [n, JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'))]));
  edit(blocks);
  return `<!doctype html><html><head></head><body>\n${[...blocks].map(([n, v]) => jsonBlock(`refdata-${n}`, v)).join('\n')}\n</body></html>\n`;
}

const failsOf = (res) => res.lines.filter((l) => l.startsWith('  FAIL')).map((l) => l.trim().split(/\s+/)[1]);
const editJson = (root, rel, fn) => { const p = path.join(root, rel); const v = JSON.parse(fs.readFileSync(p, 'utf8')); fn(v); fs.writeFileSync(p, JSON.stringify(v)); };

describe('refresh-coverage: matched input passes', () => {
  test('a to e pass; e prints the sampled names and "equal" only; both hashes printed', () => {
    const { root, built } = tree('ok');
    const res = rc.run({ root, built });
    assert.equal(res.fails, 0, res.lines.join('\n'));
    assert.deepEqual([...new Set(res.lines.filter((l) => l.startsWith('  PASS')).map((l) => l.trim().split(/\s+/)[1]))], ['a', 'b', 'c', 'd', 'e']);
    const e = res.lines.filter((l) => l.startsWith('  PASS  e'));
    assert.equal(e.length, 12);
    for (const l of e) assert.match(l, /^ {2}PASS {2}e {2}(MF_PERF|MF_PERF_DIRECT|SIF_PERF|SIF_PERF_DIRECT) "[^"]+ Fund [ACE]" equal$/);
    assert.ok(res.lines.some((l) => /^live page index\.html .* MD5 [0-9a-f]{32} {2}SHA-256 [0-9a-f]{64}$/.test(l)));
    assert.ok(res.lines.some((l) => /^built page built\.html .* SHA-256 [0-9a-f]{64}$/.test(l)));
    assert.match(res.lines.at(-1), /^refresh-coverage: PASS$/);
  });
  test('without --built only a to c run', () => {
    const { root } = tree('nobuilt');
    const res = rc.run({ root });
    assert.equal(res.fails, 0);
    assert.ok(!res.lines.some((l) => /^ {2}PASS {2}[de]/.test(l)));
  });
});

describe('refresh-coverage: each check fails on its own broken input', () => {
  test('a: a data/refdata file that differs from index.html', () => {
    const { root, built } = tree('a');
    fs.appendFileSync(path.join(root, 'data/refdata/BENCH_RET.json'), ' ');
    const res = rc.run({ root, built });
    assert.deepEqual(failsOf(res), ['a']);
    assert.match(res.lines.join('\n'), /FAIL {2}a {2}data\/refdata differs BENCH_RET\.json/);
  });
  test('a: an extra .json file in data/refdata', () => {
    const { root } = tree('a2');
    write(root, 'data/refdata/EXTRA.json', '{}\n');
    assert.deepEqual(failsOf(rc.run({ root })), ['a']);
  });
  test('b: a rows asOn that is not DATA_DATES.analytics', () => {
    const { root, built } = tree('b', { rowsAsOn: '2026-09-30' });
    const res = rc.run({ root, built });
    assert.deepEqual(failsOf(res), ['b']);
    assert.match(res.lines.join('\n'), /Hybrid Fund B: asOn 2026-09-30, expected 2026-10-31 \(DATA_DATES\.analytics\)/);
  });
  test('b: a rows key absent from HYBRID_ANALYTICS', () => {
    const { root } = tree('b2');
    editJson(root, rc.ROWS_FILE, (v) => { v['Hybrid Fund Z'] = { asOn: '2026-10-31' }; });
    const res = rc.run({ root });
    assert.deepEqual(failsOf(res), ['b']);
    assert.match(res.lines.join('\n'), /rows key not in HYBRID_ANALYTICS: Hybrid Fund Z/);
  });
  test('b: a carried key (vintage tag) passes at its tag and fails at DATA_DATES.analytics', () => {
    const { root, built } = tree('b3', { tag: '30 Sep 2026' });
    const ok = rc.run({ root, built });
    assert.equal(ok.fails, 0, ok.lines.join('\n'));
    assert.match(ok.lines.join('\n'), /1 keys at their vintage tag/);
    const { root: r2 } = tree('b4', { tag: '30 Sep 2026', rowsAsOn: '2026-10-31' });
    const res = rc.run({ root: r2 });
    assert.deepEqual(failsOf(res), ['b']);
    assert.match(res.lines.join('\n'), /Hybrid Fund B: asOn 2026-10-31, expected 2026-09-30 \(its vintage tag "30 Sep 2026"\)/);
  });
  test('c: no price-days entry for the data month', () => {
    const { root, built } = tree('c');
    write(root, rc.PRICE_DAYS_FILE, JSON.stringify({ months: { '2026-09': {} } }));
    const res = rc.run({ root, built });
    assert.deepEqual(failsOf(res), ['c']);
    assert.match(res.lines.join('\n'), /no entry for the month 2026-10/);
  });
  test('d: a block that differs from its file (STOCK_RET, not sampled by e)', () => {
    const { root, built } = tree('d');
    write(root, 'built.html', builtPage(root, (b) => { b.get('STOCK_RET').STK1.r1 = 2; }));
    const res = rc.run({ root, built });
    assert.deepEqual(failsOf(res), ['d']);
    assert.match(res.lines.join('\n'), /refdata-STOCK_RET differs from data\/refdata\/STOCK_RET\.json/);
  });
  test('d: a missing block, an extra block and a built data month that is not the live month', () => {
    const { root, built } = tree('d2');
    write(root, 'built.html', builtPage(root, (b) => { b.delete('RATING_MAP'); b.set('EXTRA', {}); b.get('VINTAGE').dataMonth = '2026-09'; }));
    const text = rc.run({ root, built }).lines.join('\n');
    assert.match(text, /refdata-RATING_MAP missing from the built page/);
    assert.match(text, /refdata-EXTRA in the built page is not in REFDATA_BLOCKS/);
    assert.match(text, /built VINTAGE dataMonth 2026-09, live DATA_DATES\.performance month 2026-10/);
  });
  test('e: a sampled fund that differs on the built page fails e for that fund only (d fails too, by construction)', () => {
    const { root, built } = tree('e');
    write(root, 'built.html', builtPage(root, (b) => { b.get('MF_PERF_DIRECT')['Direct Fund C'].r1 = 9; }));
    const res = rc.run({ root, built });
    assert.deepEqual(failsOf(res), ['d', 'e']);
    const e = res.lines.filter((l) => /^ {2}(PASS|FAIL) {2}e/.test(l));
    assert.deepEqual(e.filter((l) => l.startsWith('  FAIL')), ['  FAIL  e  MF_PERF_DIRECT "Direct Fund C" not equal']);
    assert.equal(e.length, 12);
  });
  test('e: a fund that is not sampled is left to d', () => {
    const { root, built } = tree('e2');
    write(root, 'built.html', builtPage(root, (b) => { b.get('MF_PERF')['Regular Fund B'].r1 = 9; }));
    assert.deepEqual(failsOf(rc.run({ root, built })), ['d']);
  });
});

describe('refresh-coverage: helpers', () => {
  test('sampleKeys: first, middle floor(n/2) and last in sorted order', () => {
    assert.deepEqual(rc.sampleKeys({ d: 1, a: 1, c: 1, b: 1 }), ['a', 'c', 'd']);
    assert.deepEqual(rc.sampleKeys({ b: 1, a: 1, c: 1, e: 1, d: 1 }), ['a', 'c', 'e']);
    assert.deepEqual(rc.sampleKeys({ a: 1 }), ['a']);
    assert.deepEqual(rc.sampleKeys({}), []);
  });
  test('jsonEqual ignores key order and treats 0 and -0 as equal; arrays keep order', () => {
    assert.ok(rc.jsonEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }));
    assert.ok(rc.jsonEqual({ a: -0 }, { a: 0 }));
    assert.ok(!rc.jsonEqual([1, 2], [2, 1]));
    assert.ok(!rc.jsonEqual({ a: 1 }, { a: 1, b: null }));
  });
  test('isoOfTag reads "D Mon YYYY" and "YYYY-MM-DD" and refuses anything else', () => {
    assert.equal(rc.isoOfTag('30 Sep 2026'), '2026-09-30');
    assert.equal(rc.isoOfTag('2026-09-30'), '2026-09-30');
    assert.equal(rc.isoOfTag('31 Sep 2026'), null);
    assert.equal(rc.isoOfTag('Sep 2026'), null);
    assert.equal(rc.isoOfTag(undefined), null);
  });
});

describe('refresh-coverage: fix 1 (review w97-v110 F1, F2, N3)', () => {
  const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  const noStack = (r) => assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at |ENOENT|Error:/);
  test('F1: a missing index.html is a plain FAIL line and exit 1, no stack trace', () => {
    const { root } = tree('f1a');
    fs.rmSync(path.join(root, 'index.html'));
    const r = cli(['--root', root]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^ {2}FAIL {2}a {2}index\.html not found$/m);
    noStack(r);
  });
  test('F1: a missing rows file and a missing built page are plain FAIL lines, exit 1', () => {
    const { root } = tree('f1b');
    fs.rmSync(path.join(root, rc.ROWS_FILE));
    const r = cli(['--root', root, '--built', path.join(root, 'no-such-page.html')]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^ {2}FAIL {2}b {2}data\/refdata\/vendor-rows\/HYBRID_NEGATIVE_ROWS\.json not found$/m);
    assert.match(r.stdout, /^ {2}FAIL {2}d {2}no-such-page\.html not found$/m);
    noStack(r);
  });
  test('F2: --built with no value is a usage error, exit 1, no check run', () => {
    const { root } = tree('f2a');
    const r = cli(['--root', root, '--built']);
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /refresh-coverage: usage error: --built needs a file/);
    assert.doesNotMatch(r.stdout, /PASS/);
    noStack(r);
  });
  test('F2: --built with an empty value (an unset shell variable) is a usage error, exit 1', () => {
    const { root } = tree('f2b');
    const r = cli(['--root', root, '--built', '']);
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /refresh-coverage: usage error: --built needs a file/);
    assert.doesNotMatch(r.stdout, /PASS/);
  });
  test('F2: without --built the output says in words that checks d and e were not run', () => {
    const { root } = tree('f2c');
    const r = cli(['--root', root]);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /checks d and e were NOT run/);
    assert.match(r.stdout.trim().split('\n').at(-1), /^refresh-coverage: PASS on checks a to c only; checks d and e were NOT run/);
  });
  test('N3: an empty rows file is a FAIL of b when HYBRID_ANALYTICS is not empty', () => {
    const { root } = tree('n3');
    write(root, rc.ROWS_FILE, '{}');
    const res = rc.run({ root });
    assert.deepEqual(failsOf(res), ['b']);
    assert.match(res.lines.join('\n'), /HYBRID_NEGATIVE_ROWS\.json has no keys, but HYBRID_ANALYTICS has 2/);
  });
  test('N3: an empty rows file passes b when HYBRID_ANALYTICS is empty too', () => {
    const { root, built } = tree('n3b', { emptyHybrid: true });
    const res = rc.run({ root, built });
    assert.equal(res.fails, 0, res.lines.join('\n'));
  });
});

describe('refresh-coverage: read-only and offline', () => {
  const listing = (dir) => fs.readdirSync(dir, { recursive: true }).sort().map((f) => {
    const s = fs.statSync(path.join(dir, f));
    return `${f} ${s.size} ${s.mtimeMs}`;
  });
  test('the command line writes nothing (listing and mtimes equal) and exits 0 on PASS, 1 on FAIL', () => {
    const { root, built } = tree('ro');
    const before = listing(root);
    const out = execFileSync(process.execPath, [SCRIPT, '--root', root, '--built', built], { cwd: root, encoding: 'utf8' });
    assert.match(out, /refresh-coverage: PASS/);
    assert.deepEqual(listing(root), before);
    write(root, rc.PRICE_DAYS_FILE, '{"months":{}}');
    const after1 = listing(root);
    assert.throws(() => execFileSync(process.execPath, [SCRIPT, '--root', root], { cwd: root, stdio: 'pipe' }), (e) => e.status === 1);
    assert.deepEqual(listing(root), after1);
  });
  test('its source imports only node: built-ins, data-extract.ts and build.mjs, and names no connection API', () => {
    const src = fs.readFileSync(SCRIPT, 'utf8');
    const imports = [...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    assert.ok(imports.length > 0);
    for (const i of imports) assert.ok(/^node:(fs|path|crypto|url)$/.test(i) || i === '../data-extract.ts' || i === '../build.mjs', i);
    assert.doesNotMatch(src, /\b(https?|net|fetch|http2|dgram|tls)\b/i);
    assert.doesNotMatch(src, /\bimport\s*\(|require\s*\(|writeFile|appendFile|mkdir|rmSync|unlink|rename/);
  });
});
