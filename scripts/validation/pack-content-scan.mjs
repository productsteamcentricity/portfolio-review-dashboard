#!/usr/bin/env node
// pack-content-scan.mjs: no MF Screener data pack in the repository (D-026). The repository is public, and Screener
// scores and ranks are never published; check-next.mjs guards the built page, this guards every tracked file.
// Zero dependencies (Node 24 built-ins). Read-only: it never changes the repository or the git configuration.
//
// A file is refused when
//   (a) its content matches a pack-content pattern of check-next.mjs (PACK_CONTENT_PATTERNS) other than the fixture
//       marker: the contract header, a score, a rank, parameter scores, or the summary file's header line. The
//       marker alone is no refusal (it marks synthetic content), and it is no pass either; or
//   (b) its path carries a pack's own file name or has a folder or file name starting with the pack folder prefix
//       (see packNameHit); or
//   (c) it is a container, recognised by its first bytes whatever its name or folder: a zip (also an office file, and
//       a zip with data before it), a gzip or a tar is opened in memory and every entry goes through (a), (b) and (c)
//       under its own name. A container the guard cannot read (another format such as 7z, rar, xz, bzip2, zstd or
//       cab; an encrypted entry; ZIP64; a compression method other than stored or deflate; a broken or truncated
//       archive; data outside its listed entries), one nested deeper than CONTAINER_LIMITS.depth, or one whose
//       contents exceed CONTAINER_LIMITS.bytes or .entries is refused, not passed;
// unless its path is on the allow-list (pack-content-allowlist.json beside this file: the files that hold the patterns
// or synthetic packs, one reason each). A container is exempt only when its entry also gives the file's SHA-256. A new
// allow-list entry is reviewed by the Guardian. An entry the rule no longer needs (the file is gone, would not be
// refused, or its hash no longer matches) fails the full scan, so the list stays as short as it can be.
//
// Content is read as bytes with every NUL byte removed, so a file git calls binary (index.html) and a UTF-16 copy of
// a pack are read too. What was matched is never printed, only the path, the entry and the rule.
//
// Usage: node scripts/validation/pack-content-scan.mjs [--rev <ref>] [--allowlist <file>]
//   (no --rev)  every tracked file, as it is in the working tree (what CI runs after its checkout); a tracked file
//               missing on disk is read from the index; the allow-list is the working tree's
//   --rev       every file of that commit, read from git (nothing is checked out); the allow-list is that commit's
//   --allowlist another allow-list file (both forms)
// prepush-scan.mjs applies the same rule (packReasons, packExempt) to every file version a push would add.
// Exit: 0 pass, 1 refused, 2 usage or runtime error.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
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

/**
 * A pack's own file names, as [stem, extension]. Matched in any case and with anything between the stem and the
 * extension, so a copy or a dated variant is caught too ("VALIDATION_REPORT (1).md", "funds_summary - Copy.csv").
 * manifest.json is matched exactly (app/vendor/MANIFEST.json is a library list, not a pack file). Generic names
 * (funds.json and the like) are left to the content rule.
 */
export const PACK_NAME_STEMS = [['validation_report', '.md'], ['validation_failed', '.md'], ['funds_summary', '.csv'],
  ['stock_prices_month_end', '.json'], ['nav_month_end', '.json']];
export const PACK_MANIFEST_NAME = 'manifest.json';
export const PACK_HOLDINGS_RE = /^holdings_\d{4}-\d{2}-\d{2}(?!\d)[^/]*\.json$/i;
export const PACK_FOLDER_PREFIX = 'pr-datapack';

/** Bounds for opening containers: deeper, larger or longer is refused. `bytes` counts every unpacked byte of a file. */
export const CONTAINER_LIMITS = Object.freeze({ depth: 4, bytes: 256 * 1024 * 1024, entries: 10000 });

/** The sources of the refusing patterns found in a file's bytes (or text). NUL bytes are removed first. */
export function packContentHits(content) {
  const text = (Buffer.isBuffer(content) ? content.toString('latin1') : String(content)).replace(/\0/g, '');
  return REFUSING_PATTERNS.filter((re) => re.test(text)).map((re) => re.source);
}

/** Name rule: what in the path is a pack's own name, or null. */
export function packNameHit(filePath) {
  const parts = String(filePath).replace(/\\/g, '/').split('/').filter(Boolean);
  const base = parts[parts.length - 1] ?? '';
  const low = base.toLowerCase();
  const ext = path.posix.extname(low);
  if (base === PACK_MANIFEST_NAME || PACK_HOLDINGS_RE.test(base)
    || PACK_NAME_STEMS.some(([stem, e]) => low.startsWith(stem) && ext === e)) return `the pack file name ${base}`;
  const seg = parts.find((s) => s.toLowerCase().startsWith(PACK_FOLDER_PREFIX));
  return seg === undefined ? null : `a name starting with ${PACK_FOLDER_PREFIX}`;
}

// ---- Containers -------------------------------------------------------------------------------------------------

const ZIP_LOCAL = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const ZIP_EOCD = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
/** Formats the guard recognises and cannot open: always refused. */
const UNREADABLE = [
  ['7z', [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]], ['rar', [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]],
  ['xz', [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]], ['zstd', [0x28, 0xb5, 0x2f, 0xfd]],
  ['cab', [0x4d, 0x53, 0x43, 0x46, 0, 0, 0, 0]], ['bzip2', [0x42, 0x5a, 0x68, -1, 0x31, 0x41, 0x59, 0x26, 0x53, 0x59]],
];
const startsWith = (buf, bytes) => buf.length >= bytes.length && bytes.every((b, i) => b < 0 || buf[i] === b);

function findEocd(buf) {
  if (buf.length < 22) return -1;
  const i = buf.lastIndexOf(ZIP_EOCD, buf.length - 22);
  return i >= 0 && i >= buf.length - 22 - 0xffff ? i : -1;
}

/** The container a file is, by its bytes: { kind, readable } or null. */
export function containerKind(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 2) return null;
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf.length >= 4 && [[3, 4], [5, 6], [7, 8]]
    .some(([a, b]) => buf[2] === a && buf[3] === b)) return { kind: 'zip', readable: true };
  if (buf[0] === 0x1f && buf[1] === 0x8b) return { kind: 'gzip', readable: true };
  if (buf.length >= 512 && buf.toString('latin1', 257, 262) === 'ustar') return { kind: 'tar', readable: true };
  for (const [kind, bytes] of UNREADABLE) if (startsWith(buf, bytes)) return { kind, readable: false };
  if (findEocd(buf) >= 0) return { kind: 'zip', readable: true }; // data before the archive (a self-extracting one)
  return null;
}

function openZip(buf, ctx) {
  const e = findEocd(buf);
  if (e < 0) return { problem: 'no end-of-archive record' };
  const count = buf.readUInt16LE(e + 10);
  const cdSize = buf.readUInt32LE(e + 12);
  const cdOff = buf.readUInt32LE(e + 16);
  if (buf.readUInt16LE(e + 4) !== 0 || buf.readUInt16LE(e + 6) !== 0) return { problem: 'a split archive' };
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) return { problem: 'ZIP64' };
  const cdStart = e - cdSize;
  const shift = cdStart - cdOff;
  if (cdStart < 0 || shift < 0) return { problem: 'a broken directory' };
  const entries = [];
  const covered = [];
  let p = cdStart;
  for (let k = 0; k < count; k++) {
    if (p + 46 > e || buf.readUInt32LE(p) !== 0x02014b50) return { problem: 'a broken directory' };
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28);
    const lo = buf.readUInt32LE(p + 42);
    const name = buf.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nl);
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    if (csize === 0xffffffff || usize === 0xffffffff || lo === 0xffffffff) return { problem: 'ZIP64' };
    if (flags & 0x1) return { problem: 'an encrypted entry' };
    if (++ctx.entries > CONTAINER_LIMITS.entries) return { problem: `over ${CONTAINER_LIMITS.entries} entries` };
    const L = shift + lo;
    if (L + 30 > cdStart || buf.readUInt32LE(L) !== 0x04034b50) return { problem: 'an entry without its local header' };
    const start = L + 30 + buf.readUInt16LE(L + 26) + buf.readUInt16LE(L + 28);
    const end = start + csize;
    if (end > cdStart) return { problem: 'an entry past the directory' };
    covered.push([L, end]);
    if (usize > CONTAINER_LIMITS.bytes - ctx.bytes) return { problem: `over the ${CONTAINER_LIMITS.bytes} byte bound` };
    let data;
    if (method === 0) data = buf.subarray(start, end);
    else if (method === 8) {
      try {
        data = zlib.inflateRawSync(buf.subarray(start, end), { maxOutputLength: Math.max(usize, 1) });
      } catch {
        return { problem: 'an entry that does not inflate to its stated size' };
      }
    } else return { problem: `compression method ${method}` };
    if (data.length !== usize) return { problem: 'an entry that is not its stated size' };
    ctx.bytes += data.length;
    entries.push({ name, data });
  }
  // A local entry the directory does not list is hidden from an unzip tool's listing: refused, not skipped.
  covered.sort((a, b) => a[0] - b[0]);
  let c = 0;
  for (let i = buf.indexOf(ZIP_LOCAL); i >= 0 && i < cdStart; i = buf.indexOf(ZIP_LOCAL, i + 1)) {
    while (c < covered.length && covered[c][1] <= i) c++;
    if (!(c < covered.length && covered[c][0] <= i)) return { problem: 'data outside its listed entries' };
  }
  return { entries };
}

function openGzip(buf, ctx) {
  let name = null;
  if (buf.length >= 10 && buf[3] & 0x08) { // the original file name, when the gzip keeps it
    let o = 10;
    if (buf[3] & 0x04 && buf.length >= 12) o += 2 + buf.readUInt16LE(10);
    const z = buf.indexOf(0, o);
    if (z > o) name = buf.toString('latin1', o, z);
  }
  let data;
  try {
    data = zlib.gunzipSync(buf, { maxOutputLength: Math.max(CONTAINER_LIMITS.bytes - ctx.bytes, 1) });
  } catch (err) {
    return { problem: err?.code === 'ERR_BUFFER_TOO_LARGE' ? `over the ${CONTAINER_LIMITS.bytes} byte bound`
      : 'it does not decompress' };
  }
  ctx.bytes += data.length;
  ctx.entries++;
  return { entries: [{ name: name ?? '(its compressed content)', data }] };
}

function openTar(buf, ctx) {
  const entries = [];
  const cut = (b, from, to) => b.toString('utf8', from, to).replace(/\0[\s\S]*$/, '');
  let o = 0;
  let longName = null;
  while (o + 512 <= buf.length) {
    const h = buf.subarray(o, o + 512);
    if (h.every((b) => b === 0)) break;
    if (h[124] & 0x80) return { problem: 'a size in base-256' };
    const size = parseInt(cut(h, 124, 136).trim() || '0', 8);
    if (!Number.isSafeInteger(size) || size < 0) return { problem: 'a broken header' };
    const type = String.fromCharCode(h[156]);
    let name = cut(h, 0, 100);
    const prefix = h.toString('latin1', 257, 262) === 'ustar' ? cut(h, 345, 500) : '';
    if (prefix) name = `${prefix}/${name}`;
    const start = o + 512;
    if (start + size > buf.length) return { problem: 'a truncated archive' };
    const data = buf.subarray(start, start + size);
    o = start + Math.ceil(size / 512) * 512;
    if (type === 'L') { longName = cut(data, 0, data.length); continue; }
    if (type === 'x') { longName = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(data.toString('utf8'))?.[1] ?? longName; continue; }
    if (type === 'g') continue;
    if (++ctx.entries > CONTAINER_LIMITS.entries) return { problem: `over ${CONTAINER_LIMITS.entries} entries` };
    entries.push({ name: longName ?? name, data: ['0', '\0', '7'].includes(type) ? data : Buffer.alloc(0) });
    longName = null;
  }
  return { entries };
}

const OPEN = { zip: openZip, gzip: openGzip, tar: openTar };

/** Reasons from inside a container, each prefixed with the entry it is in; [] for a file that is no container. */
function containerReasons(buf, ctx, depth, where) {
  const c = containerKind(buf);
  if (!c) return [];
  const at = where ? ` (in ${where})` : '';
  if (!c.readable) return [`a ${c.kind} container, which the guard cannot open${at}: refused`];
  if (depth >= CONTAINER_LIMITS.depth) return [`a ${c.kind} container nested more than ${CONTAINER_LIMITS.depth} deep${at}: refused`];
  const opened = OPEN[c.kind](buf, ctx);
  if (opened.problem) return [`a ${c.kind} container the guard cannot read (${opened.problem})${at}: refused`];
  const out = [];
  for (const e of opened.entries) {
    const chain = `${where ? `${where} > ` : ''}${c.kind} entry ${e.name}`;
    const hits = packContentHits(e.data);
    if (hits.length) out.push(`${chain}: MF Screener pack content: ${hits.join(' , ')}`);
    const name = packNameHit(e.name);
    if (name) out.push(`${chain}: ${name}`);
    out.push(...containerReasons(e.data, ctx, depth + 1, chain));
  }
  return out;
}

/** The reasons a file's content is refused, whatever its path: pattern hits and, for a container, its entries. */
export function packContentReasons(content) {
  const reasons = [];
  const hits = packContentHits(content);
  if (hits.length) reasons.push(`MF Screener pack content: ${hits.join(' , ')}`);
  if (Buffer.isBuffer(content)) reasons.push(...containerReasons(content, { bytes: 0, entries: 0 }, 0, ''));
  return reasons;
}

/** The reasons a file is refused before the allow-list is applied: [] when it is not. */
export function packReasons(filePath, content) {
  const reasons = packContentReasons(content);
  const name = packNameHit(filePath);
  if (name) reasons.push(name);
  return reasons;
}

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** True when the allow-list exempts this file: its exact path, and for a container also its exact SHA-256. */
export function packExempt(filePath, content, allow) {
  if (!allow.has(filePath)) return false;
  if (!containerKind(content)) return true;
  const want = allow.sha256?.get(filePath);
  return want !== undefined && want === sha256(content);
}

/**
 * Parses an allow-list: Map of path to reason, with `.sha256` a Map of path to hash for the entries that give one.
 * Every entry needs a path and a reason; a path appears once; a hash is 64 lower-case hex digits.
 */
export function parsePackAllowlist(text, label) {
  const raw = JSON.parse(text);
  if (!raw || !Array.isArray(raw.allowPaths)) throw new Error(`pack allow-list ${label}: "allowPaths" must be a list`);
  const out = new Map();
  out.sha256 = new Map();
  for (const e of raw.allowPaths) {
    const ok = e && typeof e.path === 'string' && e.path.trim() !== '' && typeof e.why === 'string' && e.why.trim() !== '';
    if (!ok) throw new Error(`pack allow-list ${label}: every entry needs a path and a reason ("why")`);
    const p = e.path.replace(/\\/g, '/');
    if (out.has(p)) throw new Error(`pack allow-list ${label}: ${p} is listed twice`);
    if (e.sha256 !== undefined) {
      if (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256)) {
        throw new Error(`pack allow-list ${label}: the sha256 of ${p} must be 64 lower-case hex digits`);
      }
      out.sha256.set(p, e.sha256);
    }
    out.set(p, e.why);
  }
  return out;
}

/** Reads the allow-list from a file. */
export function loadPackAllowlist(file = DEFAULT_PACK_ALLOWLIST) {
  return parsePackAllowlist(fs.readFileSync(file, 'utf8'), file);
}

/** Reads the allow-list of a commit: the Map, or null when that commit has none. */
export function loadPackAllowlistAt(rev, cwd) {
  try {
    git(['cat-file', '-e', `${rev}:${PACK_ALLOWLIST_PATH}`], cwd);
  } catch {
    return null;
  }
  return parsePackAllowlist(git(['cat-file', 'blob', `${rev}:${PACK_ALLOWLIST_PATH}`], cwd), `${rev}:${PACK_ALLOWLIST_PATH}`);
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
 * refused one, in the order given. `blobs`: [{ sha, path, size, paths? }]. A blob found at several paths is judged
 * at each of them (`paths`), so a listed path does not exempt the same bytes elsewhere.
 */
export function packRefusalsOfBlobs(blobs, cwd, allow = new Map()) {
  const refused = [];
  readBlobs(blobs, cwd, (b, buf) => {
    const content = packContentReasons(buf);
    for (const p of b.paths?.length ? b.paths : [b.path]) {
      const name = packNameHit(p);
      const reasons = name ? [...content, name] : content;
      if (reasons.length && !packExempt(p, buf, allow)) refused.push({ path: p, reasons });
    }
  });
  return refused;
}

/** Every file of a commit: [{ sha, path, size }], links included (their content is the target); submodules left out. */
export function treeBlobs(rev, cwd) {
  const out = [];
  for (const l of git(['ls-tree', '-r', '-l', '-z', rev], cwd).split('\0')) {
    if (!l) continue;
    const tab = l.indexOf('\t');
    const [, type, sha, size] = l.slice(0, tab).split(/\s+/);
    if (type === 'blob') out.push({ sha, path: l.slice(tab + 1), size: Number(size) });
  }
  return out;
}

/**
 * The full scan: every tracked file (of the working tree, or of `rev`). Returns { files, bytes, refused, unneeded,
 * fromIndex }: `refused` [{ path, reasons }], `unneeded` the allow-list entries that no file needs, `fromIndex` the
 * number of tracked files missing on disk and read from the index instead.
 */
export function scanTree({ cwd, rev = null, allow = new Map() }) {
  const needed = new Set();
  const refused = [];
  let files = 0;
  let bytes = 0;
  let fromIndex = 0;
  const one = (p, buf) => {
    files++;
    bytes += buf.length;
    const reasons = packReasons(p, buf);
    if (!reasons.length) return;
    if (packExempt(p, buf, allow)) needed.add(p);
    else refused.push({ path: p, reasons });
  };
  if (rev) {
    readBlobs(treeBlobs(rev, cwd), cwd, (b, buf) => one(b.path, buf));
  } else {
    const missing = [];
    const seen = new Set();
    for (const l of git(['ls-files', '-s', '-z'], cwd).split('\0')) {
      if (!l) continue;
      const tab = l.indexOf('\t');
      const [mode, sha] = l.slice(0, tab).split(' ');
      const p = l.slice(tab + 1);
      if (seen.has(p)) continue; // a path in conflict has several stages: read it once
      seen.add(p);
      if (mode === '160000') { one(p, Buffer.alloc(0)); continue; } // a submodule: the name rule only
      const abs = path.join(cwd, ...p.split('/'));
      const st = fs.lstatSync(abs, { throwIfNoEntry: false });
      if (!st) { missing.push({ sha, path: p, size: 0 }); continue; } // deleted on disk: the index still has it
      if (st.isSymbolicLink()) one(p, Buffer.from(fs.readlinkSync(abs), 'utf8'));
      else one(p, st.isFile() ? fs.readFileSync(abs) : Buffer.alloc(0));
    }
    fromIndex = missing.length;
    readBlobs(missing, cwd, (b, buf) => one(b.path, buf));
  }
  return { files, bytes, refused, unneeded: [...allow.keys()].filter((p) => !needed.has(p)), fromIndex };
}

export const formatPackRefusal = (r) => `${r.path}:pack BLOCK ${r.reasons.join('; ')} (D-026)`;

const USAGE = 'usage: node scripts/validation/pack-content-scan.mjs [--rev <ref>] [--allowlist <file>]';

export function main(argv = process.argv.slice(2), { cwd = process.cwd(), log = console.log, err = console.error } = {}) {
  const o = { rev: null, allowlist: null };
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
    let allow;
    if (o.allowlist) allow = loadPackAllowlist(o.allowlist);
    else if (o.rev) {
      allow = loadPackAllowlistAt(o.rev, top);
      if (!allow) throw new Error(`${o.rev} has no ${PACK_ALLOWLIST_PATH}`);
    } else allow = loadPackAllowlist(path.join(top, ...PACK_ALLOWLIST_PATH.split('/')));
    const r = scanTree({ cwd: top, rev: o.rev, allow });
    for (const f of r.refused) log(formatPackRefusal(f));
    for (const p of r.unneeded) {
      log(`${p}:pack BLOCK the allow-list entry is not needed (the file is not tracked, would not be refused, or its `
        + 'hash does not match): remove or correct it');
    }
    const problems = r.refused.length + r.unneeded.length;
    log(`pack-content-scan: ${o.rev ? `commit ${o.rev}` : 'the working tree'}: ${r.files} tracked files `
      + `(${r.bytes} bytes) read${r.fromIndex ? ` (${r.fromIndex} missing on disk, read from the index)` : ''}; `
      + `allow-list ${allow.size} entries`);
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
