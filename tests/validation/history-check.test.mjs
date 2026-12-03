// covers: AC-22 NB-FU
// scripts/validation/history-check.mjs on throwaway repositories in the OS temp folder (never the project repository).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkHistory } from '../../scripts/validation/history-check.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(HERE, '..', '..', 'scripts', 'validation', 'history-check.mjs');
const hasGit = spawnSync('git', ['--version']).status === 0;
const EMPTY_CFG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hc-cfg-')), 'gitconfig');
fs.writeFileSync(EMPTY_CFG, '');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: EMPTY_CFG, GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
let TMP; let n = 0;
const git = (cwd, ...a) => {
  const r = spawnSync('git', a, { cwd, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const commit = (cwd, msg) => { fs.writeFileSync(path.join(cwd, `f${++n}.txt`), msg); git(cwd, 'add', '-A'); git(cwd, 'commit', '-q', '-m', msg); return git(cwd, 'rev-parse', 'HEAD'); };

/** A repository whose "origin/main" is a local ref; returns the dir and the shas. */
function scenario() {
  const dir = fs.mkdtempSync(path.join(TMP, 's-'));
  git(dir, 'init', '-q', '-b', 'main');
  const base = commit(dir, 'base');
  git(dir, 'tag', 'baseline-t');
  const tip = commit(dir, 'tip');
  git(dir, 'update-ref', 'refs/remotes/origin/main', tip);
  const rec = path.join(dir, '..', `rec-${n}.json`);
  const write = (o) => fs.writeFileSync(rec, JSON.stringify(o));
  write({ baselineTag: 'baseline-t', baselineSha: base, tips: [{ sha: tip }] });
  return { dir, base, tip, rec, write };
}

describe('history-check (AC-22)', { skip: !hasGit && 'git not available' }, () => {
  before(() => { TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-test-')); });
  after(() => { fs.rmSync(TMP, { recursive: true, force: true }); fs.rmSync(path.dirname(EMPTY_CFG), { recursive: true, force: true }); });

  test('forward-only history passes', () => {
    const s = scenario();
    const next = commit(s.dir, 'next');
    git(s.dir, 'update-ref', 'refs/remotes/origin/main', next);
    assert.equal(checkHistory({ repo: s.dir, recordFile: s.rec }).code, 0);
  });

  test('rewritten history fails', () => {
    const s = scenario();
    git(s.dir, 'checkout', '-q', '-B', 'other', s.base);
    const other = commit(s.dir, 'rewritten');
    git(s.dir, 'update-ref', 'refs/remotes/origin/main', other);
    const r = checkHistory({ repo: s.dir, recordFile: s.rec });
    assert.equal(r.code, 1);
    assert.match(r.message, /not an ancestor/);
  });

  test('a recorded commit that no longer exists fails', () => {
    const s = scenario();
    s.write({ baselineTag: 'baseline-t', baselineSha: s.base, tips: [{ sha: 'a'.repeat(40) }] });
    assert.equal(checkHistory({ repo: s.dir, recordFile: s.rec }).code, 1);
  });

  test('a deleted branch fails', () => {
    const s = scenario();
    git(s.dir, 'update-ref', '-d', 'refs/remotes/origin/main');
    const r = checkHistory({ repo: s.dir, recordFile: s.rec });
    assert.equal(r.code, 1);
    assert.match(r.message, /does not exist/);
  });

  test('a moved baseline tag fails', () => {
    const s = scenario();
    git(s.dir, 'tag', '-f', 'baseline-t', s.tip);
    const r = checkHistory({ repo: s.dir, recordFile: s.rec });
    assert.equal(r.code, 1);
    assert.match(r.message, /moved/);
  });

  test('a deleted baseline tag fails', () => {
    const s = scenario();
    git(s.dir, 'tag', '-d', 'baseline-t');
    const r = checkHistory({ repo: s.dir, recordFile: s.rec });
    assert.equal(r.code, 1);
    assert.match(r.message, /missing/);
  });

  test('a missing or malformed record is "cannot check", never a pass', () => {
    const s = scenario();
    assert.equal(checkHistory({ repo: s.dir, recordFile: path.join(s.dir, 'nope.json') }).code, 2);
    fs.writeFileSync(s.rec, '{ not json');
    assert.equal(checkHistory({ repo: s.dir, recordFile: s.rec }).code, 2);
    s.write({ baselineTag: 'baseline-t', baselineSha: s.base, tips: [] });
    const r = checkHistory({ repo: s.dir, recordFile: s.rec });
    assert.equal(r.code, 2);
    assert.match(r.message, /CANNOT CHECK/);
  });

  test('not a git repository is "cannot check"', () => {
    const s = scenario();
    const plain = fs.mkdtempSync(path.join(TMP, 'plain-'));
    assert.equal(checkHistory({ repo: plain, recordFile: s.rec }).code, 2);
  });

  test('the command line gives the exit codes and one plain line, and changes no ref', () => {
    const s = scenario();
    const before = git(s.dir, 'for-each-ref');
    const run = (...a) => spawnSync('node', [CLI, '--repo', s.dir, '--record', s.rec, ...a], { encoding: 'utf8', env: ENV });
    const ok = run();
    assert.equal(ok.status, 0);
    assert.equal(ok.stdout.trim().split('\n').length, 1);
    git(s.dir, 'tag', '-d', 'baseline-t');
    assert.equal(run().status, 1);
    git(s.dir, 'tag', 'baseline-t', s.base);
    assert.equal(git(s.dir, 'for-each-ref'), before);
    assert.equal(run('--bogus', 'x').status, 2);
  });
});
