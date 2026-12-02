// covers: D-026 E-126 M10 M1.1-safety-tooling pack-content-scan prepush-scan
// scripts/validation/pack-content-scan.mjs and the pack rule of prepush-scan.mjs: an MF Screener data pack is never
// committed (D-026). Pure cases, then throwaway git repositories in the temp folder (git runs with an empty global
// configuration). Every pack here is synthetic, and its keys are assembled from pieces, so this file itself passes
// the rule it tests and needs no allow-list entry.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACK_CONTENT_PATTERNS } from '../../scripts/validation/check-next.mjs';
import {
  REFUSING_PATTERNS, FIXTURE_MARKER, PACK_ALLOWLIST_PATH, DEFAULT_PACK_ALLOWLIST, CONTAINER_LIMITS, packContentHits,
  packNameHit, packReasons, packExempt, containerKind, parsePackAllowlist, loadPackAllowlist, sha256,
  main as packScanMain,
} from '../../scripts/validation/pack-content-scan.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const SCAN = path.join(REPO, 'scripts', 'validation', 'pack-content-scan.mjs');
const PREPUSH = path.join(REPO, 'scripts', 'validation', 'prepush-scan.mjs');

// Synthetic pack pieces. The keys are joined here so that no line of this file is pack-shaped.
const key = (...parts) => parts.join('_');
const VERSION = key('contract', 'version');
const SCORE = key('centricity', 'score', 'frac');
const RANK = key('centricity', 'rank', 'in', 'category');
const PARAMS = key('parameter', 'scores');
const CONTRACT = ['pr', 'datapack', 'v1'].join('-');
const FOLDER = ['pr', 'datapack'].join('-');
const FUND = 'Fixture Fund (synthetic)';
const ONE = {
  header: `{"${VERSION}": "${CONTRACT}"}`,
  score: `{"${SCORE}": 0.81}`,
  rank: `{"${RANK}": 3}`,
  params: `{"${PARAMS}": {"fixture_a_frac": 0.5}}`,
  summary: `fund_id,${SCORE},${RANK}\nF1,0.81,3\n`,
};
const PACK = JSON.stringify({ [VERSION]: CONTRACT, funds: [{ fund_id: 'F1', fund_name: FUND, [SCORE]: 0.81, [RANK]: 3,
  [PARAMS]: { fixture_a_frac: 0.5 } }] });
// The pack reader's own code: unquoted keys with a schema after them, the contract version as a plain string.
const READER = `const C = '${CONTRACT}'; const S = { ${SCORE}: { t: 'number' }, ${RANK}: { t: 'number' }, ${VERSION}: { t: 'string' } };`;

/** A zip built here (synthetic): deflated unless `method` says otherwise; options forge the cases the guard refuses. */
function zip(files, { method = 8, flags = 0, statedSize = null, before = Buffer.alloc(0), unlisted = null } = {}) {
  const parts = [];
  const dir = [];
  let off = 0; // offsets from the start of the archive, as an unadjusted self-extracting zip has them
  const add = (name, data, listed) => {
    const raw = Buffer.from(data);
    const comp = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const nb = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(zlib.crc32(raw), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(statedSize ?? raw.length, 22);
    lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(method, 10); ch.writeUInt32LE(zlib.crc32(raw), 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(statedSize ?? raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nb, comp);
    if (listed) dir.push(ch, nb);
    off += 30 + nb.length + comp.length;
  };
  for (const [n, d] of Object.entries(files)) add(n, d, true);
  if (unlisted) add(unlisted[0], unlisted[1], false);
  const cd = Buffer.concat(dir);
  const end = Buffer.alloc(22);
  const count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([before, ...parts, cd, end]);
}
/** A ustar archive built here (synthetic). */
function tar(files) {
  const parts = [];
  for (const [n, d] of Object.entries(files)) {
    const data = Buffer.from(d);
    const h = Buffer.alloc(512);
    h.write(n, 0); h.write('0000644', 100); h.write(data.length.toString(8).padStart(11, '0'), 124);
    h.write('0', 156); h.write('ustar', 257); h.write('00', 263);
    parts.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}
// The pack as delivered: a deflated zip of its folder. Under another name it is still refused (F1 of the Gate B).
const PACK_FOLDER = `${FOLDER}_2026-10-15`;
const PACK_ZIP = zip({ [`${PACK_FOLDER}/manifest.json`]: ONE.header, [`${PACK_FOLDER}/funds.json`]: PACK,
  [`${PACK_FOLDER}/funds_summary.csv`]: ONE.summary });
const ANON_ZIP = zip({ 'a/one.json': PACK, 'a/two.txt': ONE.summary }); // no pack name anywhere: content only
const CLEAN_ZIP = zip({ 'readme.txt': 'nothing to see\n', 'data/a.json': '{"a": 1}\n' });

describe('the rule', () => {
  test('the refusing patterns are check-next\'s pack patterns without the fixture marker', () => {
    assert.equal(PACK_CONTENT_PATTERNS.length, 6);
    assert.equal(REFUSING_PATTERNS.length, 5);
    assert.deepEqual(REFUSING_PATTERNS, PACK_CONTENT_PATTERNS.slice(0, 5));
    assert.equal(PACK_CONTENT_PATTERNS[5].source, FIXTURE_MARKER);
  });

  test('each kind of pack content is found on its own; all five in a whole pack', () => {
    const found = new Set();
    for (const [name, text] of Object.entries(ONE)) {
      const hits = packContentHits(text);
      assert.equal(hits.length, 1, `${name}: ${hits.length} patterns`);
      found.add(hits[0]);
    }
    assert.equal(found.size, 5);
    assert.equal(packContentHits(`${PACK}\n${ONE.summary}`).length, 5);
    assert.equal(packContentHits(Buffer.from(PACK, 'utf8')).length, 4);
  });

  test('the fixture marker alone is no refusal, and it is no pass either', () => {
    assert.deepEqual(packContentHits(`// ${FIXTURE_MARKER}: a synthetic pack is built by the fixture builder\n`), []);
    assert.equal(packContentHits(`{"source_files": ["${FIXTURE_MARKER}"], "${SCORE}": 0.5}`).length, 1);
  });

  test('the reader\'s own code and ordinary text pass', () => {
    assert.deepEqual(packContentHits(READER), []);
    assert.deepEqual(packContentHits(`The pack's ${SCORE} and ${RANK} fields are never published (D-026).`), []);
    assert.deepEqual(packContentHits(''), []);
  });

  test('NUL bytes do not hide content: a UTF-16 copy of a pack is found', () => {
    assert.equal(packContentHits(Buffer.from(PACK, 'utf16le')).length, 4);
    assert.equal(packContentHits(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(ONE.rank, 'utf16le')])).length, 1);
    assert.equal(packContentHits(Buffer.from(ONE.score, 'utf16le').swap16()).length, 1);
    assert.equal(packContentHits(Buffer.from(ONE.score.split('').join('\0'), 'latin1')).length, 1);
  });

  test('name rule: a pack\'s own file names and their copies in any case, the pack folder prefix in any case', () => {
    for (const p of ['manifest.json', 'docs/x/manifest.json', 'tests/VALIDATION_REPORT.md', 'a/b/VALIDATION_FAILED.md',
      'data/funds_summary.csv', 'data/holdings_2026-10-15.json', 'x/stock_prices_month_end.json', 'nav_month_end.json',
      `${FOLDER}_2026-10-15_PROVISIONAL/funds.json`, `tests/fixtures/${FOLDER}-backfill_2026-10-15/readme.txt`,
      `docs/${FOLDER}-notes.md`, `data\\${FOLDER}_x\\a.json`,
      // copies and variants (N2 of the Gate B): any case, anything between the stem and the extension
      'docs/VALIDATION_REPORT (1).md', 'docs/VALIDATION_REPORT - Copy.md', 'docs/VALIDATION_REPORT_2026-11.md',
      'docs/validation_report.md', 'docs/VALIDATION_REPORT.MD', 'docs/holdings_2026-10-31 (1).json',
      'docs/Funds_Summary (2).CSV', `monthly_updates/2026-11/${FOLDER.toUpperCase()}_2026-10-15.zip`]) {
      assert.ok(packNameHit(p), p);
    }
    for (const p of ['app/vendor/MANIFEST.json', 'tests/fixtures/next-build/vendor/MANIFEST.json', 'docs/Manifest.json',
      'data/holdings_2026-10.json', 'data/holdings.json', 'data/my-holdings_2026-10-15.json', 'data/holdings_2026-10-155.json',
      'data/funds.json', 'docs/nav_month_end.json.md', `docs/the-${FOLDER}.md`, 'app/src/ingest/screener-pack/contract.ts',
      'docs/validation-report.md', 'docs/funds_summary.md']) {
      assert.equal(packNameHit(p), null, p);
    }
  });

  test('a file is refused for its content, its name, or both; the reasons never quote the content', () => {
    assert.deepEqual(packReasons('docs/notes.md', '# Notes\n'), []);
    assert.equal(packReasons('docs/funds.json', PACK).length, 1);
    assert.equal(packReasons('docs/VALIDATION_REPORT.md', '# Report\n').length, 1);
    const both = packReasons(`docs/${FOLDER}_2026-10-15/manifest.json`, PACK);
    assert.equal(both.length, 2);
    assert.ok(!both.join(' ').includes('0.81') && !both.join(' ').includes(FUND));
  });

  test('content at the end of a file of several MB is read (no size cut-off)', () => {
    const big = Buffer.concat([Buffer.alloc(6 * 1024 * 1024, 0x61), Buffer.from(`\n${ONE.rank}\n`)]);
    assert.equal(packReasons('docs/big.txt', big).length, 1);
  });
});

describe('containers: recognised by their bytes, opened in memory, refused when they cannot be read', () => {
  const refused = (p, buf) => packReasons(p, buf).join('; ');

  test('the deflated pack zip is refused under any name, folder or extension', () => {
    assert.equal(packContentHits(PACK_ZIP).length, 0, 'the plain bytes hold no pattern: only opening finds it');
    for (const p of ['monthly_updates/2026-11/screener-november.zip', 'docs/reference/pack.bin', 'docs/notes.txt',
      `monthly_updates/2026-11/${FOLDER.toUpperCase()}_2026-10-15.zip`]) {
      assert.match(refused(p, PACK_ZIP), /zip entry .*funds\.json: MF Screener pack content/, p);
    }
    assert.match(refused('docs/reference/pack.bin', ANON_ZIP), /zip entry a\/one\.json: MF Screener pack content/);
    assert.match(refused('docs/reference/pack.bin', ANON_ZIP), /zip entry a\/two\.txt: MF Screener pack content/);
    assert.ok(!refused('docs/reference/pack.bin', ANON_ZIP).includes('0.81'), 'the content is never quoted');
  });

  test('a zip entry with a pack file name is refused by its name', () => {
    assert.match(refused('docs/a.zip', zip({ 'x/VALIDATION_REPORT.md': '# Report\n' })), /zip entry x\/VALIDATION_REPORT\.md: the pack file name/);
  });

  test('gzip, tar, tar.gz, a gzipped zip and an office file are opened', () => {
    assert.match(refused('docs/funds.json.gz', zlib.gzipSync(PACK)), /gzip entry .*: MF Screener pack content/);
    assert.match(refused('docs/a.tar', tar({ 'x/s.txt': ONE.summary })), /tar entry x\/s\.txt: MF Screener pack content/);
    assert.match(refused('docs/a.tgz', zlib.gzipSync(tar({ 'x/f.json': PACK }))), /gzip entry .* > tar entry x\/f\.json: MF Screener/);
    assert.match(refused('docs/x.gz', zlib.gzipSync(PACK_ZIP)), /gzip entry .* > zip entry .*funds\.json: MF Screener/);
    assert.match(refused('docs/book.xlsx', zip({ '[Content_Types].xml': '<x/>', 'xl/worksheets/sheet1.xml': `<c>${ONE.summary}</c>` })),
      /zip entry xl\/worksheets\/sheet1\.xml: MF Screener pack content/);
  });

  test('a zip with data before it (a self-extracting archive) is found and opened', () => {
    const sfx = zip({ 'funds.json': PACK }, { before: Buffer.from('MZ synthetic stub\n'.repeat(40)) });
    assert.deepEqual(containerKind(sfx), { kind: 'zip', readable: true });
    assert.match(refused('tools/setup.exe', sfx), /zip entry funds\.json: MF Screener pack content/);
  });

  test('a container nested up to the depth limit is opened; one deeper is refused', () => {
    let inside = zip({ 'deep/funds.json': PACK });
    for (let i = 1; i < CONTAINER_LIMITS.depth; i++) inside = zip({ [`l${i}.bin`]: inside });
    assert.match(refused('docs/n.dat', inside), /MF Screener pack content/);
    let clean = zip({ 'in.txt': 'clean\n' });
    for (let i = 0; i < CONTAINER_LIMITS.depth; i++) clean = zip({ [`l${i}.zip`]: clean });
    assert.match(refused('docs/n.dat', clean), /nested more than \d+ deep.*: refused/);
  });

  test('a container that cannot be read is refused, never passed (fail closed)', () => {
    const plain = { 'a.txt': 'clean\n' };
    const cases = {
      'an encrypted entry': zip(plain, { flags: 1, method: 0 }),
      'compression method 12': zip(plain, { method: 12 }),
      'no end-of-archive record': PACK_ZIP.subarray(0, 200),
      'data outside its listed entries': zip(plain, { unlisted: ['funds.json', PACK] }),
      'byte bound': zip(plain, { method: 0, statedSize: CONTAINER_LIMITS.bytes + 1 }),
      'not its stated size': zip(plain, { method: 0, statedSize: 3 }),
      'it does not decompress': Buffer.concat([zlib.gzipSync('clean').subarray(0, 12), Buffer.from('garbage')]),
    };
    for (const [why, buf] of Object.entries(cases)) {
      assert.match(refused('docs/x.dat', buf), new RegExp(`container the guard cannot read \\(.*${why.replace(/[()]/g, '.')}.*\\): refused`), why);
    }
    const magic = { '7z': [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], rar: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07],
      xz: [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], zstd: [0x28, 0xb5, 0x2f, 0xfd], bzip2: [...Buffer.from('BZh91AY&SY')] };
    for (const [kind, bytes] of Object.entries(magic)) {
      assert.match(refused('docs/x.dat', Buffer.concat([Buffer.from(bytes), Buffer.alloc(64)])),
        new RegExp(`a ${kind} container, which the guard cannot open: refused`), kind);
    }
  });

  test('a clean container passes; text and ordinary binaries are no container', () => {
    assert.deepEqual(packReasons('docs/clean.zip', CLEAN_ZIP), []);
    assert.deepEqual(packReasons('docs/clean.txt.gz', zlib.gzipSync('clean text\n')), []);
    assert.deepEqual(packReasons('docs/a.tar', tar({ 'a.txt': 'clean\n' })), []);
    for (const b of [Buffer.from('# Notes\n'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]), Buffer.from('PK is a word\n')]) {
      assert.equal(containerKind(b), null);
    }
  });

  test('the allow-list exempts a container only by exact path and SHA-256', () => {
    const p = 'tests/fixtures/pack.zip';
    const byPath = parsePackAllowlist(JSON.stringify({ allowPaths: [{ path: p, why: 'a test entry' }] }), 't');
    assert.equal(packExempt(p, PACK_ZIP, byPath), false, 'a path alone does not exempt a container');
    assert.equal(packExempt(p, Buffer.from(PACK), byPath), true, 'a path alone exempts a plain file');
    const hashed = parsePackAllowlist(JSON.stringify({ allowPaths: [{ path: p, why: 'a test entry', sha256: sha256(PACK_ZIP) }] }), 't');
    assert.equal(packExempt(p, PACK_ZIP, hashed), true);
    assert.equal(packExempt(p, ANON_ZIP, hashed), false, 'other bytes at the same path');
    assert.equal(packExempt('tests/other/pack.zip', PACK_ZIP, hashed), false, 'the same bytes at another path');
    assert.throws(() => parsePackAllowlist(JSON.stringify({ allowPaths: [{ path: p, why: 'x', sha256: 'ABC' }] }), 't'), /64 lower-case hex/);
  });
});

describe('the allow-list', () => {
  let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prd-packallow-')); });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (name, value) => {
    const f = path.join(dir, name);
    fs.writeFileSync(f, typeof value === 'string' ? value : JSON.stringify(value));
    return f;
  };

  test('the repository\'s list sits beside the scan and gives every path a reason', () => {
    assert.equal(path.resolve(REPO, PACK_ALLOWLIST_PATH), path.resolve(DEFAULT_PACK_ALLOWLIST));
    const allow = loadPackAllowlist();
    assert.ok(allow.size >= 1);
    for (const [p, why] of allow) {
      assert.ok(!p.includes('\\') && why.length > 20, p);
    }
  });

  test('an entry without a path or a reason, a path listed twice, and a list of the wrong shape are errors', () => {
    assert.equal(loadPackAllowlist(write('ok.json', { allowPaths: [{ path: 'a\\b.ts', why: 'reason' }] })).get('a/b.ts'), 'reason');
    assert.equal(loadPackAllowlist(write('empty.json', { allowPaths: [] })).size, 0);
    assert.throws(() => loadPackAllowlist(write('nowhy.json', { allowPaths: [{ path: 'a.ts' }] })), /path and a reason/);
    assert.throws(() => loadPackAllowlist(write('blank.json', { allowPaths: [{ path: 'a.ts', why: '  ' }] })), /path and a reason/);
    assert.throws(() => loadPackAllowlist(write('nopath.json', { allowPaths: [{ why: 'reason' }] })), /path and a reason/);
    assert.throws(() => loadPackAllowlist(write('string.json', { allowPaths: ['a.ts'] })), /path and a reason/);
    assert.throws(() => loadPackAllowlist(write('twice.json', { allowPaths: [{ path: 'a.ts', why: 'x' }, { path: 'a.ts', why: 'y' }] })), /listed twice/);
    assert.throws(() => loadPackAllowlist(write('shape.json', { paths: [] })), /must be a list/);
    assert.throws(() => loadPackAllowlist(write('bad.json', '{ not json')));
    assert.throws(() => loadPackAllowlist(path.join(dir, 'missing.json')));
  });

  test('this repository passes the full scan, and every entry of its list is needed', () => {
    const lines = [];
    const code = packScanMain([], { cwd: REPO, log: (l) => lines.push(l), err: (l) => lines.push(l) });
    assert.equal(code, 0, lines.join('\n'));
    assert.match(lines.join('\n'), /result\s+PASS/);
  });
});

const hasGit = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;

describe('on a temporary repository', { skip: hasGit ? false : 'git is not available' }, () => {
  let TMP;
  let ENV;
  let EMPTY;
  before(() => {
    TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'prd-packscan-'));
    const emptyConfig = path.join(TMP, 'empty.gitconfig');
    fs.writeFileSync(emptyConfig, '');
    ENV = { ...process.env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' };
    for (const k of ['PRD_PRIVACY_DENYLIST', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete ENV[k];
    EMPTY = allowFile([]);
  });
  after(() => fs.rmSync(TMP, { recursive: true, force: true }));

  let n = 0;
  function allowFile(paths) {
    const f = path.join(TMP, `allow-${n++}.json`);
    fs.writeFileSync(f, JSON.stringify({ allowPaths: paths.map((p) => ({ path: p, why: 'a test entry' })) }));
    return f;
  }
  function git(dir, ...args) {
    const r = spawnSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  }
  function writeFiles(dir, files) {
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(dir, ...rel.split('/'));
      if (content === null) { fs.rmSync(abs); continue; }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
    }
  }
  function commit(dir, files, message = 'change') {
    writeFiles(dir, files);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', message);
  }
  /** A repository whose first commit is also refs/remotes/origin/main, as after a fetch. */
  function makeRepo(baseFiles = { 'README.md': '# Test\n' }) {
    const dir = fs.mkdtempSync(path.join(TMP, 'repo-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'core.autocrlf', 'false');
    commit(dir, baseFiles, 'base');
    git(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    return dir;
  }
  function run(script, dir, args = []) {
    const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, env: ENV, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  }
  const scan = (dir, args = ['--allowlist', EMPTY]) => run(SCAN, dir, args);
  const prepush = (dir, args = []) => run(PREPUSH, dir, args);

  describe('the full scan', () => {
    test('a clean repository passes; files that only look alike pass', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', 'app/vendor/MANIFEST.json': '{"libraries": []}\n',
        'app/src/reader.ts': `${READER}\n`, 'tests/marker.test.ts': `// ${FIXTURE_MARKER}\n` });
      const r = scan(dir);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /4 tracked files/);
      assert.match(r.out, /result\s+PASS/);
    });

    test('a pack-shaped JSON under docs/ and a pack report under tests/ are refused; the content is not printed', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/data/funds.json': PACK, 'tests/fixtures/VALIDATION_REPORT.md': '# Validation\n\nAll passed.\n',
        'data/summary.txt': ONE.summary, 'docs/ok.md': '# Fine\n' });
      const r = scan(dir);
      assert.equal(r.status, 1, r.out);
      for (const p of ['docs/data/funds.json', 'tests/fixtures/VALIDATION_REPORT.md', 'data/summary.txt']) {
        assert.ok(r.out.includes(`${p}:pack BLOCK`), `${p}\n${r.out}`);
      }
      assert.ok(!r.out.includes('docs/ok.md:pack') && !r.out.includes('README.md:pack'));
      assert.match(r.out, /REFUSED: 3 files/);
      assert.ok(!r.out.includes('0.81') && !r.out.includes(FUND), 'the matched content must not be printed');
    });

    test('a fixture-marked pack outside the allow-list is refused: the marker is no pass', () => {
      const dir = makeRepo();
      commit(dir, { 'tests/fixtures/pack/funds.json': JSON.stringify({ source_files: [FIXTURE_MARKER], [SCORE]: 0.4 }) });
      const r = scan(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('tests/fixtures/pack/funds.json:pack BLOCK'));
    });

    test('an allow-listed path passes; the same content at another path is still refused', () => {
      const dir = makeRepo();
      commit(dir, { 'tests/fixtures/make-pack.ts': `export const pack = ${PACK};\n` });
      assert.equal(scan(dir).status, 1);
      const ok = scan(dir, ['--allowlist', allowFile(['tests/fixtures/make-pack.ts'])]);
      assert.equal(ok.status, 0, ok.out);
      assert.match(ok.out, /allow-list 1 entries/);
      commit(dir, { 'tests/fixtures/copy.ts': `export const pack = ${PACK};\n` });
      const r = scan(dir, ['--allowlist', allowFile(['tests/fixtures/make-pack.ts'])]);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('tests/fixtures/copy.ts:pack BLOCK') && !r.out.includes('make-pack.ts:pack'));
    });

    test('an allow-list entry that is not needed fails: a file that is gone, a file that would pass', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', 'tests/clean.ts': 'export const x = 1;\n' });
      const gone = scan(dir, ['--allowlist', allowFile(['tests/gone.ts'])]);
      assert.equal(gone.status, 1, gone.out);
      assert.match(gone.out, /tests\/gone\.ts:pack BLOCK the allow-list entry is not needed/);
      const clean = scan(dir, ['--allowlist', allowFile(['tests/clean.ts'])]);
      assert.equal(clean.status, 1, clean.out);
      assert.match(clean.out, /tests\/clean\.ts:pack BLOCK the allow-list entry is not needed/);
      assert.match(clean.out, /0 files .* 1 allow-list entry not needed/);
    });

    test('without --rev the working tree is read (tracked files only); with --rev the commit', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', 'docs/a.md': '# A\n' });
      writeFiles(dir, { 'docs/a.md': `# A\n\n${ONE.rank}\n`, 'untracked/funds.json': PACK }); // not committed
      const tree = scan(dir);
      assert.equal(tree.status, 1, tree.out);
      assert.ok(tree.out.includes('docs/a.md:pack BLOCK') && !tree.out.includes('untracked/'));
      assert.equal(scan(dir, ['--rev', 'HEAD', '--allowlist', EMPTY]).status, 0);

      writeFiles(dir, { 'untracked/funds.json': null });
      commit(dir, {}, 'pack content committed');
      writeFiles(dir, { 'docs/a.md': null }); // deleted in the working tree, still in the index and the commit
      const gone = scan(dir);
      assert.equal(gone.status, 1, gone.out);
      assert.ok(gone.out.includes('docs/a.md:pack BLOCK'), gone.out);
      assert.match(gone.out, /1 missing on disk, read from the index/);
      const rev = scan(dir, ['--rev', 'HEAD', '--allowlist', EMPTY]);
      assert.equal(rev.status, 1, rev.out);
      assert.ok(rev.out.includes('docs/a.md:pack BLOCK'));
      assert.match(rev.out, /commit HEAD: 2 tracked files/);
    });

    test('usage and runtime errors exit 2, never 0', () => {
      const dir = makeRepo();
      assert.equal(scan(dir, ['--nope']).status, 2);
      assert.equal(scan(dir, ['--rev']).status, 2);
      assert.equal(scan(dir, ['--rev', 'no-such-ref', '--allowlist', EMPTY]).status, 2);
      assert.equal(scan(dir, ['--allowlist', path.join(TMP, 'missing.json')]).status, 2);
      const bad = path.join(TMP, 'bad-allow.json');
      fs.writeFileSync(bad, JSON.stringify({ allowPaths: [{ path: 'a.ts' }] }));
      assert.equal(scan(dir, ['--allowlist', bad]).status, 2);
      assert.equal(run(SCAN, TMP, ['--allowlist', EMPTY]).status, 2, 'outside a repository');
      assert.equal(scan(dir, ['--rev', 'HEAD']).status, 2, 'a commit without an allow-list');
    });

    test('the pack zip under another name, folder or extension, and a gzip, are refused (F1)', () => {
      const dir = makeRepo();
      const files = { 'monthly_updates/2026-11/screener-november.zip': PACK_ZIP, 'docs/reference/pack.bin': ANON_ZIP,
        [`monthly_updates/2026-11/${FOLDER.toUpperCase()}_2026-10-15.zip`]: PACK_ZIP, 'docs/funds.json.gz': zlib.gzipSync(PACK),
        'docs/clean.zip': CLEAN_ZIP };
      commit(dir, files);
      for (const args of [['--allowlist', EMPTY], ['--rev', 'HEAD', '--allowlist', EMPTY]]) {
        const r = scan(dir, args);
        assert.equal(r.status, 1, r.out);
        for (const p of Object.keys(files).slice(0, 4)) assert.ok(r.out.includes(`${p}:pack BLOCK`), `${p}\n${r.out}`);
        assert.ok(!r.out.includes('docs/clean.zip:pack'), r.out);
        assert.match(r.out, /REFUSED: 4 files/);
      }
    });

    test('a listed container needs its hash: without it, or with another, it is refused and the entry is not needed', () => {
      const dir = makeRepo();
      commit(dir, { 'tests/fixtures/pack.zip': PACK_ZIP });
      const list = (entry) => {
        const f = path.join(TMP, `allow-${n++}.json`);
        fs.writeFileSync(f, JSON.stringify({ allowPaths: [{ path: 'tests/fixtures/pack.zip', why: 'a test entry', ...entry }] }));
        return f;
      };
      assert.equal(scan(dir, ['--allowlist', list({ sha256: sha256(PACK_ZIP) })]).status, 0);
      for (const entry of [{}, { sha256: sha256(ANON_ZIP) }]) {
        const r = scan(dir, ['--allowlist', list(entry)]);
        assert.equal(r.status, 1, r.out);
        assert.ok(r.out.includes('tests/fixtures/pack.zip:pack BLOCK zip entry'), r.out);
        assert.match(r.out, /tests\/fixtures\/pack\.zip:pack BLOCK the allow-list entry is not needed/);
      }
    });

    test('content at the end of a file of several MB is refused (no size cut-off)', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/big.txt': Buffer.concat([Buffer.alloc(6 * 1024 * 1024, 0x61), Buffer.from(`\n${ONE.rank}\n`)]) });
      for (const args of [['--allowlist', EMPTY], ['--rev', 'HEAD', '--allowlist', EMPTY]]) {
        const r = scan(dir, args);
        assert.equal(r.status, 1, r.out);
        assert.ok(r.out.includes('docs/big.txt:pack BLOCK'), r.out);
      }
    });

    test('an entry exempts its exact path only: a file of the same name in another folder is refused', () => {
      const dir = makeRepo();
      commit(dir, { 'tests/fixtures/make-pack.ts': `export const pack = ${PACK};\n`, 'docs/make-pack.ts': `export const pack = ${PACK};\n` });
      for (const args of [[], ['--rev', 'HEAD']]) {
        const r = scan(dir, [...args, '--allowlist', allowFile(['tests/fixtures/make-pack.ts'])]);
        assert.equal(r.status, 1, r.out);
        assert.ok(r.out.includes('docs/make-pack.ts:pack BLOCK') && !r.out.includes('tests/fixtures/make-pack.ts:pack'), r.out);
      }
    });

    test('a link is judged by its path in both forms (its content is its target)', () => {
      const dir = makeRepo();
      const sha = spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, env: ENV, input: 'docs/target.md', encoding: 'utf8' }).stdout.trim();
      git(dir, 'update-index', '--add', '--cacheinfo', `120000,${sha},${FOLDER}_2026-10-15/link`);
      git(dir, 'commit', '-q', '-m', 'a link');
      const r = scan(dir, ['--rev', 'HEAD', '--allowlist', EMPTY]);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes(`${FOLDER}_2026-10-15/link:pack BLOCK`), r.out);
      const p = prepush(dir);
      assert.equal(p.status, 1, p.out);
      assert.ok(p.out.includes(`${FOLDER}_2026-10-15/link:pack BLOCK`), p.out);
    });
  });

  describe('the pre-push scan', () => {
    test('a clean push passes and the summary has the pack line', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/ok.md': '# Fine\n', 'app/src/reader.ts': `${READER}\n` });
      const r = prepush(dir);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /pack\s+0 file versions with MF Screener pack content or a pack file name \(D-026\)/);
      assert.match(r.out, /result\s+PASS/);
    });

    test('a push that adds pack content or a pack file name is refused', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/data/funds.json': PACK, 'tests/x/VALIDATION_FAILED.md': '# Failed\n', 'docs/ok.md': '# Fine\n' });
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('docs/data/funds.json:pack BLOCK') && r.out.includes('tests/x/VALIDATION_FAILED.md:pack BLOCK'), r.out);
      assert.match(r.out, /pack\s+2 file versions/);
      assert.match(r.out, /REFUSED: 2 problems/);
      assert.ok(!r.out.includes('0.81') && !r.out.includes(FUND));
    });

    test('pack content added in one commit and removed in a later one is still refused (it stays in history)', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/funds.json': PACK }, 'add');
      commit(dir, { 'docs/funds.json': null }, 'remove');
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('docs/funds.json:pack BLOCK'), r.out);
    });

    test('a file changed to hold pack content is refused; a path on the pack allow-list passes', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', 'tests/fixtures/make-pack.ts': 'export const pack = null;\n' });
      commit(dir, { 'tests/fixtures/make-pack.ts': `export const pack = ${PACK};\n` });
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('tests/fixtures/make-pack.ts:pack BLOCK'));
      const ok = prepush(dir, ['--pack-allowlist', allowFile(['tests/fixtures/make-pack.ts'])]);
      assert.equal(ok.status, 0, ok.out);
      assert.match(ok.out, /pack\s+0 file versions/);
    });

    test('a push that changes the pack allow-list says so (a warning, not a refusal)', () => {
      const dir = makeRepo();
      commit(dir, { [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [] }) });
      const r = prepush(dir);
      assert.equal(r.status, 0, r.out);
      assert.ok(r.out.includes(`${PACK_ALLOWLIST_PATH}:pack WARN`), r.out);
    });

    test('the pack zip under another name, in monthly_updates/ or with another extension, and a gzip are refused (F1)', () => {
      const dir = makeRepo();
      const files = { 'monthly_updates/2026-11/screener-november.zip': PACK_ZIP, 'docs/reference/pack.bin': ANON_ZIP,
        [`monthly_updates/2026-11/${FOLDER.toUpperCase()}_2026-10-15.zip`]: PACK_ZIP, 'docs/funds.json.gz': zlib.gzipSync(PACK),
        'monthly_updates/2026-11/clean.zip': CLEAN_ZIP };
      commit(dir, files);
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      for (const p of Object.keys(files).slice(0, 4)) assert.ok(r.out.includes(`${p}:pack BLOCK`), `${p}\n${r.out}`);
      assert.ok(!r.out.includes('clean.zip:pack'), r.out);
    });

    test('content at the end of a file of several MB is refused (no size cut-off)', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/big.txt': Buffer.concat([Buffer.alloc(6 * 1024 * 1024, 0x61), Buffer.from(`\n${ONE.rank}\n`)]) });
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('docs/big.txt:pack BLOCK'), r.out);
    });

    test('an entry exempts its exact path only: the same name in another folder, the same bytes at another path', () => {
      const dir = makeRepo();
      const text = `export const pack = ${PACK};\n`;
      commit(dir, { 'tests/fixtures/make-pack.ts': text, 'docs/make-pack.ts': `${text}// another copy\n`, 'zz/copy.ts': text });
      const r = prepush(dir, ['--pack-allowlist', allowFile(['tests/fixtures/make-pack.ts'])]);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('docs/make-pack.ts:pack BLOCK'), r.out);
      assert.ok(r.out.includes('zz/copy.ts:pack BLOCK'), `the same blob at a second path\n${r.out}`);
      assert.ok(!r.out.includes('tests/fixtures/make-pack.ts:pack BLOCK'), r.out);
    });

    test('the allow-list is read from the pushed commit: a local edit does not silence the rule', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [] }) });
      commit(dir, { 'docs/funds.json': PACK });
      writeFiles(dir, { [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [{ path: 'docs/funds.json', why: 'a local edit' }] }) });
      const r = prepush(dir);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes('docs/funds.json:pack BLOCK'), r.out);
      assert.match(r.out, /pack list unchanged; 0 entries, read from HEAD/);
    });

    test('a push that adds an allow-list entry is reported entry by entry, and the listed file\'s change is reported', () => {
      const dir = makeRepo({ 'README.md': '# Test\n', [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [] }) });
      commit(dir, { 'docs/funds.json': PACK,
        [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [{ path: 'docs/funds.json', why: 'a test entry' }] }) });
      const r = prepush(dir);
      assert.equal(r.status, 0, r.out);
      assert.ok(r.out.includes(`${PACK_ALLOWLIST_PATH}:pack WARN this push changes the pack allow-list`), r.out);
      assert.match(r.out, /\+ entry added\s+docs\/funds\.json/);
      assert.match(r.out, /pack list CHANGED in this push \(1 added, 0 removed, 0 changed\)/);
      assert.ok(r.out.includes('docs/funds.json:pack WARN this file is on the pack allow-list'), r.out);
      assert.match(r.out, /1 listed files changed/);
    });

    test('a malformed pack allow-list is an error (exit 2), not a pass', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/ok.md': '# Fine\n' });
      assert.equal(prepush(dir, ['--pack-allowlist', path.join(TMP, 'missing.json')]).status, 2);
      assert.equal(prepush(dir, ['--pack-allowlist']).status, 2);
      commit(dir, { [PACK_ALLOWLIST_PATH]: JSON.stringify({ allowPaths: [{ path: 'a.ts' }] }) });
      assert.equal(prepush(dir).status, 2, 'a malformed list in the pushed commit');
    });
  });
});
