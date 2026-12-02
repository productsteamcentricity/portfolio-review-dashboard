#!/usr/bin/env node
// pack-content-scan.mjs: no MF Screener data pack in the repository (D-026). The repository is public, and Screener
// scores and ranks are never published; check-next.mjs guards the built page, this guards every tracked file.
// Zero dependencies (Node 24 built-ins). Read-only: it never changes the repository or the git configuration.
//
// A file is refused when
//   (a) its content matches a pack-content pattern of check-next.mjs (PACK_CONTENT_PATTERNS) other than the fixture
//       marker: the contract header, a score, a rank, parameter scores, or the summary file's header line. The
//       marker alone is no refusal (it marks synthetic content), and it is no pass either; or
//   (b) its path carries a pack's own file name (PACK_FILE_NAMES, a dated holdings file) or has a folder or file name
//       starting with the pack folder prefix. Case-sensitive on purpose (app/vendor/MANIFEST.json is not a pack file);
// unless its path is on the allow-list (pack-content-allowlist.json beside this file: the files that hold the patterns
// or synthetic packs, one reason each). A new allow-list entry is reviewed by the Guardian. An entry the rule no
// longer needs (the file is gone, or would not be refused) fails the full scan, so the list stays as short as it can be.
//
// Content is read as bytes with every NUL byte removed, so a file git calls binary (index.html) and a UTF-16 copy of
// a pack are read too. What was matched is never printed, only the path and the rule.
//
// Usage: node scripts/validation/pack-content-scan.mjs [--rev <ref>] [--allowlist <file>]
//   (no --rev)  every tracked file, as it is in the working tree (what CI runs after its checkout)
//   --rev       every file of that commit, read from git (nothing is checked out)
// prepush-scan.mjs applies the same rule to every file version a push would add.
// Exit: 0 pass, 1 refused, 2 usage or runtime error.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACK_CONTENT_PATTERNS } from './check-next.mjs';
import { git } from './privacy-scan.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PACK_ALLOWLIST = path.join(HERE, 'pack-content-allowlist.json');
export const PACK_ALLOWLIST_PATH = 'scripts/validation/pack-content-allowlist.json';

/** The synthetic fixture marker (tests/fixtures/make-screener-pack.ts writes it): never a refusal here. */
export const FIXTURE_MARKER = ['FIXTURE', 'SCREENER', 'PACK'].join('-');
/** The patterns that refuse a tracked file: every pack-content pattern except the fixture marker. */
export const REFUSING_PATTERNS = PACK_CONTENT_PATTERNS.filter((re) => re.source !== FIXTURE_MARKER);

/** A pack's own file names (case-sensitive). Generic names (funds.json and the like) are left to the content rule. */
export const PACK_FILE_NAMES = new Set(['manifest.json', 'VALIDATION_REPORT.md', 'VALIDATION_FAILED.md',
  'funds_summary.csv', 'stock_prices_month_end.json', 'nav_month_end.json']);
export const PACK_HOLDINGS_RE = /^holdings_\d{4}-\d{2}-\d{2}\.json$/;
export const PACK_FOLDER_PREFIX = 'pr-datapack';

/** The sources of the refusing patterns found in a file's bytes (or text). NUL bytes are removed first. */
export function packContentHits(content) {
  const text = (Buffer.isBuffer(content) ? content.toString('latin1') : String(content)).replace(/\0/g, '');
  return REFUSING_PATTERNS.filter((re) => re.test(text)).map((re) => re.source);
}

/** Name rule: what in the path is a pack's own name, or null. */
export function packNameHit(filePath) {
  const parts = String(filePath).replace(/\\/g, '/').split('/').filter(Boolean);
  const base = parts[parts.length - 1] ?? '';
  if (PACK_FILE_NAMES.has(base) || PACK_HOLDINGS_RE.test(base)) return `the pack file name ${base}`;
  const seg = parts.find((s) => s.startsWith(PACK_FOLDER_PREFIX));
  return seg === undefined ? null : `a name starting with ${PACK_FOLDER_PREFIX}`;
}

/** The reasons a file is refused before the allow-list is applied: [] when it is not. */
export function packReasons(filePath, content) {
  const reasons = [];
  const hits = packContentHits(content);
  if (hits.length) reasons.push(`MF Screener pack content: ${hits.join(' , ')}`);
  const name = packNameHit(filePath);
  if (name) reasons.push(name);
  return reasons;
}

/** Reads the allow-list: Map of path to reason. Every entry needs a path and a reason; a path appears once. */
export function loadPackAllowlist(file = DEFAULT_PACK_ALLOWLIST) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!raw || !Array.isArray(raw.allowPaths)) throw new Error(`pack allow-list ${file}: "allowPaths" must be a list`);
  const out = new Map();
  for (const e of raw.allowPaths) {
    const ok = e && typeof e.path === 'string' && e.path.trim() !== '' && typeof e.why === 'string' && e.why.trim() !== '';
    if (!ok) throw new Error(`pack allow-list ${file}: every entry needs a path and a reason ("why")`);
    const p = e.path.replace(/\\/g, '/');
    if (out.has(p)) throw new Error(`pack allow-list ${file}: ${p} is listed twice`);
    out.set(p, e.why);
  }
  return out;
}

/** The contents of git blobs, in the order asked, read in batches of at most ~256 MB. `blobs`: [{ sha, size }]. */
export function readBlobs(blobs, cwd, each, batchBytes = 256 * 1024 * 1024) {
  let i = 0;
  while (i < blobs.length) {
    let j = i;
    let sum = 0;
    do { sum += blobs[j].size; j++; } while (j < blobs.length && sum + blobs[j].size <= batchBytes);
    const res = spawnSync('git', ['cat-file', '--batch'], { cwd, input: `${blobs.slice(i, j).map((b) => b.sha).join('\n')}\n`,
      maxBuffer: 2 * 1024 * 1024 * 1024, windowsHide: true });
    if (res.error) throw new Error(`git cat-file: ${res.error.message}`);
    if (res.status !== 0) throw new Error(`git cat-file --batch: ${res.stderr.toString('utf8').trim()}`);
    let off = 0;
    for (let k = i; k < j; k++) {
      const nl = res.stdout.indexOf(10, off);
      const [sha, type, size] = res.stdout.subarray(off, nl).toString('utf8').split(' ');
      if (sha !== blobs[k].sha || type !== 'blob') throw new Error(`git cat-file: ${blobs[k].sha} is not a readable blob`);
      const n = Number(size);
      each(blobs[k], res.stdout.subarray(nl + 1, nl + 1 + n));
      off = nl + 1 + n + 1;
    }
    i = j;
  }
}

/**
 * The rule over file versions held in git (a push's new blobs, or a commit's tree): [{ path, reasons }] for every
 * refused one, in the order given. `blobs`: [{ sha, path, size }]. A path on the allow-list is not refused.
 */
export function packRefusalsOfBlobs(blobs, cwd, allow = new Map()) {
  const refused = [];
  readBlobs(blobs, cwd, (b, buf) => {
    const reasons = packReasons(b.path, buf);
    if (reasons.length && !allow.has(b.path)) refused.push({ path: b.path, reasons });
  });
  return refused;
}

/** Every file of a commit: [{ sha, path, size }] (links and submodules are left out). */
export function treeBlobs(rev, cwd) {
  const out = [];
  for (const l of git(['ls-tree', '-r', '-l', '-z', rev], cwd).split('\0')) {
    if (!l) continue;
    const tab = l.indexOf('\t');
    const [mode, type, sha, size] = l.slice(0, tab).split(/\s+/);
    if (type === 'blob' && mode !== '120000') out.push({ sha, path: l.slice(tab + 1), size: Number(size) });
  }
  return out;
}

/**
 * The full scan: every tracked file (of the working tree, or of `rev`). Returns { files, bytes, refused, unneeded }:
 * `refused` [{ path, reasons }] and `unneeded` the allow-list entries that no file needs.
 */
export function scanTree({ cwd, rev = null, allow = new Map() }) {
  const needed = new Set();
  const refused = [];
  let files = 0;
  let bytes = 0;
  const one = (p, buf) => {
    files++;
    bytes += buf.length;
    const reasons = packReasons(p, buf);
    if (!reasons.length) return;
    if (allow.has(p)) needed.add(p);
    else refused.push({ path: p, reasons });
  };
  if (rev) {
    readBlobs(treeBlobs(rev, cwd), cwd, (b, buf) => one(b.path, buf));
  } else {
    for (const p of git(['ls-files', '-z'], cwd).split('\0')) {
      if (!p) continue;
      const abs = path.join(cwd, ...p.split('/'));
      const st = fs.lstatSync(abs, { throwIfNoEntry: false });
      if (!st) continue; // deleted in the working tree and not yet committed: nothing to read
      one(p, st.isFile() ? fs.readFileSync(abs) : Buffer.alloc(0)); // a link or a submodule: the name rule only
    }
  }
  return { files, bytes, refused, unneeded: [...allow.keys()].filter((p) => !needed.has(p)) };
}

export const formatPackRefusal = (r) => `${r.path}:pack BLOCK ${r.reasons.join('; ')} (D-026)`;

const USAGE = 'usage: node scripts/validation/pack-content-scan.mjs [--rev <ref>] [--allowlist <file>]';

export function main(argv = process.argv.slice(2), { cwd = process.cwd(), log = console.log, err = console.error } = {}) {
  const o = { rev: null, allowlist: DEFAULT_PACK_ALLOWLIST };
  try {
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      const val = () => {
        if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
        return argv[++i];
      };
      if (a === '--rev') o.rev = val();
      else if (a === '--allowlist') o.allowlist = val();
      else if (a === '--help' || a === '-h') { log(USAGE); return 0; }
      else throw new Error(`unknown argument ${a}`);
    }
  } catch (e) {
    err(`pack-content-scan: ${e.message}\n${USAGE}`);
    return 2;
  }
  try {
    const top = git(['rev-parse', '--show-toplevel'], cwd).trim();
    if (o.rev) {
      try {
        git(['rev-parse', '--verify', '--quiet', `${o.rev}^{commit}`], top);
      } catch {
        throw new Error(`${o.rev} is not a commit here`);
      }
    }
    const allow = loadPackAllowlist(o.allowlist);
    const r = scanTree({ cwd: top, rev: o.rev, allow });
    for (const f of r.refused) log(formatPackRefusal(f));
    for (const p of r.unneeded) {
      log(`${p}:pack BLOCK the allow-list entry is not needed (the file is not tracked or would not be refused): remove it`);
    }
    const problems = r.refused.length + r.unneeded.length;
    log(`pack-content-scan: ${o.rev ? `commit ${o.rev}` : 'the working tree'}: ${r.files} tracked files `
      + `(${r.bytes} bytes) read; allow-list ${allow.size} entries`);
    log(`  result    ${problems ? `REFUSED: ${r.refused.length} file${r.refused.length === 1 ? '' : 's'} with MF Screener `
      + `pack content or a pack file name, ${r.unneeded.length} allow-list entr${r.unneeded.length === 1 ? 'y' : 'ies'} `
      + 'not needed (D-026: a Screener pack is never committed)' : 'PASS'}`);
    return problems ? 1 : 0;
  } catch (e) {
    err(`pack-content-scan: ${e.message}`);
    return 2;
  }
}

const isMain = import.meta.main ?? (process.argv[1] && path.resolve(process.argv[1]).toLowerCase()
  === fileURLToPath(import.meta.url).toLowerCase());
if (isMain) process.exitCode = main();
