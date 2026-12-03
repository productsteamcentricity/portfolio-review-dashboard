#!/usr/bin/env node
// history-check.mjs: acceptance case AC-22. Detects that the public branch's history was rewritten (a force-push) or
// that the branch or the baseline tag was deleted or moved. Zero dependencies (Node 24 built-ins). Read-only: it runs
// only git rev-parse, git cat-file and git merge-base --is-ancestor. It never fetches, writes a ref or pushes.
//
// The record is a tracked JSON file (default scripts/validation/history-record.json):
//   { "baselineTag": "<tag name>", "baselineSha": "<40 hex>", "tips": [ { "sha": "<40 hex>", "note": "<text>" } ] }
// Checks: the branch ref exists; the baseline tag exists and points at baselineSha; every recorded tip exists and is
// an ancestor of (or equal to) the branch. A tip is added to the record by an ordinary pull request after each merge
// worth recording; the check needs no secret and writes nothing.
//
// Usage: node scripts/validation/history-check.mjs [--repo <dir>] [--record <file>] [--branch <ref>]
// Exit: 0 history only moved forward, 1 history was rewritten or a branch or tag was removed or moved (one line says
// why), 2 cannot check (record missing or unreadable, not a git repository, branch not fetched). 2 is never a pass.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_RECORD = path.join(HERE, 'history-record.json');
const SHA_RE = /^[0-9a-f]{40}$/;

function git(repo, args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  return { status: r.status, out: (r.stdout || '').trim() };
}

/** Returns { code, message }. code 0 pass, 1 history rewritten, 2 cannot check. */
export function checkHistory({ repo, recordFile = DEFAULT_RECORD, branch = 'origin/main' }) {
  let rec;
  try { rec = JSON.parse(fs.readFileSync(recordFile, 'utf8')); }
  catch (e) { return { code: 2, message: `CANNOT CHECK: record file unreadable (${path.basename(recordFile)}): ${e.code || e.message}` }; }
  const tips = Array.isArray(rec.tips) ? rec.tips : [];
  if (!rec.baselineTag || !SHA_RE.test(rec.baselineSha || '') || !tips.length || tips.some((t) => !SHA_RE.test(t && t.sha || ''))) {
    return { code: 2, message: 'CANNOT CHECK: the record needs baselineTag, a 40-hex baselineSha and at least one tip with a 40-hex sha' };
  }
  if (git(repo, ['rev-parse', '--git-dir']).status !== 0) return { code: 2, message: `CANNOT CHECK: not a git repository: ${repo}` };
  const head = git(repo, ['rev-parse', '--verify', '--quiet', `${branch}^{commit}`]);
  if (head.status !== 0) return { code: 1, message: `FAIL: branch ${branch} does not exist here (deleted on the remote, or not fetched: fetch it and run again)` };
  const tag = git(repo, ['rev-parse', '--verify', '--quiet', `refs/tags/${rec.baselineTag}^{commit}`]);
  if (tag.status !== 0) return { code: 1, message: `FAIL: baseline tag ${rec.baselineTag} is missing (deleted, or tags not fetched)` };
  if (tag.out !== rec.baselineSha) return { code: 1, message: `FAIL: baseline tag ${rec.baselineTag} moved: now ${tag.out}, recorded ${rec.baselineSha}` };
  for (const t of tips) {
    if (git(repo, ['cat-file', '-e', `${t.sha}^{commit}`]).status !== 0) {
      return { code: 1, message: `FAIL: recorded commit ${t.sha} is gone from the history of ${branch} (history rewritten)` };
    }
    if (git(repo, ['merge-base', '--is-ancestor', t.sha, head.out]).status !== 0) {
      return { code: 1, message: `FAIL: recorded commit ${t.sha} is not an ancestor of ${branch} (history rewritten)` };
    }
  }
  return { code: 0, message: `PASS: ${tips.length} recorded commit(s) are ancestors of ${branch}; baseline tag ${rec.baselineTag} unchanged` };
}

function main(argv) {
  const opt = { repo: process.cwd(), recordFile: DEFAULT_RECORD, branch: 'origin/main' };
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--repo', '--record', '--branch'].includes(k) || argv[i + 1] === undefined) {
      console.error('usage: history-check.mjs [--repo <dir>] [--record <file>] [--branch <ref>]');
      return 2;
    }
    if (k === '--repo') opt.repo = path.resolve(argv[i + 1]);
    else if (k === '--record') opt.recordFile = path.resolve(argv[i + 1]);
    else opt.branch = argv[i + 1];
  }
  const r = checkHistory(opt);
  console.log(`history-check: ${r.message}`);
  return r.code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
