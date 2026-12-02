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
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACK_CONTENT_PATTERNS } from '../../scripts/validation/check-next.mjs';
import {
  REFUSING_PATTERNS, FIXTURE_MARKER, PACK_ALLOWLIST_PATH, DEFAULT_PACK_ALLOWLIST, packContentHits, packNameHit,
  packReasons, loadPackAllowlist, main as packScanMain,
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

  test('name rule: a pack\'s own file names and the pack folder prefix, case-sensitive', () => {
    for (const p of ['manifest.json', 'docs/x/manifest.json', 'tests/VALIDATION_REPORT.md', 'a/b/VALIDATION_FAILED.md',
      'data/funds_summary.csv', 'data/holdings_2026-10-15.json', 'x/stock_prices_month_end.json', 'nav_month_end.json',
      `${FOLDER}_2026-10-15_PROVISIONAL/funds.json`, `tests/fixtures/${FOLDER}-backfill_2026-10-15/readme.txt`,
      `docs/${FOLDER}-notes.md`, `data\\${FOLDER}_x\\a.json`]) {
      assert.ok(packNameHit(p), p);
    }
    for (const p of ['app/vendor/MANIFEST.json', 'tests/fixtures/next-build/vendor/MANIFEST.json', 'docs/Manifest.json',
      'docs/validation_report.md', 'data/holdings_2026-10.json', 'data/holdings.json', 'data/my-holdings_2026-10-15.json',
      'data/funds.json', 'docs/nav_month_end.json.md', `docs/the-${FOLDER}.md`, 'app/src/ingest/screener-pack/contract.ts']) {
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
      writeFiles(dir, { 'docs/a.md': null }); // deleted in the working tree, still in the commit
      assert.equal(scan(dir).status, 0);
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

    test('a malformed pack allow-list is an error (exit 2), not a pass', () => {
      const dir = makeRepo();
      commit(dir, { 'docs/ok.md': '# Fine\n' });
      assert.equal(prepush(dir, ['--pack-allowlist', path.join(TMP, 'missing.json')]).status, 2);
      assert.equal(prepush(dir, ['--pack-allowlist']).status, 2);
    });
  });
});
