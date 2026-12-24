// covers: BR-1.1 M1.1-ci
// Tests of .github/workflows/ci.yml: the job "tests" runs the whole suite in IST and in UTC, each zone in parts that the
// test runner deals out itself (--test-shard). The parts named in the matrix are exactly the parts the command divides
// by, no part or step is conditional or allowed to fail, and the runner's own division, run here with the workflow's
// own command on a small folder, gives every file to exactly one part.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TEXT = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

/** The text of one job, from its name to the next line indented as a job (or a comment above it). */
function jobText(name) {
  const m = TEXT.match(new RegExp(`\\n  ${name}:\\n((?:(?: {4}.*)?\\n)+)`));
  assert.ok(m, `job ${name}`);
  return m[1];
}

/** One trigger of the "on:" block: its own line (without a comment) and every line indented under it. */
function triggerText(name) {
  const on = TEXT.match(/^on:[^\S\n]*(?:#.*)?\n((?:(?:[^\S\n]+.*|#.*)?\n)+)/m);
  assert.ok(on, 'the "on:" block, one trigger a line');
  const m = on[1].replace(/(^|\s)#.*$/gm, '$1').match(new RegExp(`^  ${name}:.*\\n(?:(?: {3,}.*)?[^\\S\\n]*\\n)*`, 'm'));
  assert.ok(m, `trigger ${name}`);
  return m[0];
}

const runsOf = (job) => [...job.matchAll(/^ {6}(?:- | {2})run: (.+)$/gm)].map((m) => m[1]);
const TEST_RUN = /^node --test --test-shard=\$\{\{ matrix\.part \}\}\/(\d+) "tests\/\*\*\/\*\.test\.mjs" "tests\/\*\*\/\*\.test\.ts"$/;

describe('ci.yml: the whole suite in two time zones, in parts', () => {
  const job = jobText('tests');
  const command = runsOf(job).find((r) => r.startsWith('node --test'));
  const total = Number(TEST_RUN.exec(command ?? '')?.[1]);
  const parts = JSON.parse(/^ {8}part: (\[[\d, ]+\])$/m.exec(job)[1]);

  test('one test command, over both patterns, and the matrix names every part it divides by, in both zones', () => {
    assert.match(command, TEST_RUN);
    assert.equal((TEXT.match(/node --test/g) || []).length, 1, 'the suite runs in this job only');
    assert.deepEqual(parts, Array.from({ length: total }, (_, i) => i + 1));
    assert.match(job, /^ {8}zone: \[Asia\/Kolkata, UTC\]$/m);
    assert.match(job, /^ {10}TZ: \$\{\{ matrix\.zone \}\}$/m);
    assert.match(job, new RegExp(`^ {4}name: tests \\(\\$\\{\\{ matrix\\.zone \\}\\}, part \\$\\{\\{ matrix\\.part \\}\\} of ${total}\\)$`, 'm'));
    assert.ok(!/^ {8}(?:include|exclude):/m.test(job), 'no combination added or taken out');
  });

  test('nothing in the jobs "tests" and "next" is conditional or allowed to fail; the clean-tree check comes last', () => {
    for (const j of [job, jobText('next')]) {
      assert.ok(!/^\s*(?:- )?(?:if|needs|continue-on-error|max-parallel):/m.test(j));
      assert.equal(runsOf(j).at(-1), 'node scripts/validation/release-check.mjs --ci');
    }
    assert.match(job, /^ {6}fail-fast: false\b/m);
    assert.match(TEXT, /\n {2}pull_request:\n/, 'every pull request, no path filter');
    assert.match(TEXT, /\n {2}push:\n {4}branches: \[main\][^\n]*\n {2}pull_request:/, 'every push to main, no path filter');
  });

  test('neither pull_request nor push carries a path filter, so no change can skip the tests', () => {
    for (const name of ['pull_request', 'push']) {
      assert.doesNotMatch(triggerText(name), /["']?\bpaths(?:-ignore)?["']?\s*:/, `${name}: no paths or paths-ignore`);
    }
  });

  test('the runner gives every file to exactly one part', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prd-ci-parts-'));
    try {
      const files = ['a.test.mjs', 'b.test.ts', 'c.test.mjs', 'sub/a.test.ts', 'sub/b.test.mjs', 'sub/deep/z.test.ts', 'z.test.mjs'];
      for (const f of files) {
        const abs = path.join(dir, 'tests', f);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, `import { test } from 'node:test';\ntest(${JSON.stringify(`file:${f}`)}, () => {});\n`);
      }
      const args = [...command.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      const env = { ...process.env };
      delete env.NODE_TEST_CONTEXT; // set for this file by the outer runner; a nested runner would report to it
      const ran = parts.map((p) => {
        const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-shard=${p}/${total}`, ...args],
          { cwd: dir, env, encoding: 'utf8' });
        assert.equal(r.status, 0, r.stdout + r.stderr);
        return [...r.stdout.matchAll(/# Subtest: file:(\S+)/g)].map((m) => m[1]);
      });
      assert.deepEqual(ran.flat().sort(), [...files].sort(), 'every file once');
      assert.ok(ran.every((r) => r.length > 0), 'no part is empty');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
