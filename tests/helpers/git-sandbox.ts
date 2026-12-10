// Throwaway git repositories for the public-repository exclusion tests (AC-21): the same pattern as
// tests/validation/prepush-scan.test.mjs (helpers git, writeFiles, commit, makeRepo, prepush), copied because that file
// exports none. Everything lives under os.tmpdir() and is removed by dispose(). Git runs with an empty global
// configuration, no system configuration and an explicit committer identity passed through environment variables, so the
// developer's git settings (and the real repository's) are neither read nor changed. The private deny-list is never
// used: the only deny-list is the synthetic one written by writeSyntheticDenylist().
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PREPUSH = path.join(REPO, 'scripts', 'validation', 'prepush-scan.mjs');
export const MB = 1024 * 1024;
export const AT = '@';
export const DENYLIST_VAR = 'PRD_PRIVACY_DENYLIST';
/** One invented name (the same as tests/validation/prepush-scan.test.mjs). */
export const SYNTHETIC_NAME = 'Zorblax Quentaville';

/** A file's content: text or bytes, a number (a sparse file of that many bytes), or null (delete the file). */
export type FileSpec = string | Uint8Array | number | null;
export type Files = Record<string, FileSpec>;
export type ScanResult = { status: number | null; out: string };

export function hasGit(): boolean {
  return spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;
}

export function createSandbox() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prd-ac21-'));
  const emptyConfig = path.join(tmp, 'empty.gitconfig');
  fs.writeFileSync(emptyConfig, '');
  const env: Record<string, string | undefined> = { ...process.env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: `test${AT}example.invalid`,
    GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: `test${AT}example.invalid` };
  for (const k of [DENYLIST_VAR, 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
  let count = 0;

  function git(dir: string, ...args: string[]): string {
    const r = spawnSync('git', args, { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  }

  /** git with the exit status returned instead of thrown (for check-ignore, which exits 1 for "not ignored"). */
  function gitStatus(dir: string, ...args: string[]): { status: number | null; out: string } {
    const r = spawnSync('git', args, { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  }

  function writeFiles(dir: string, files: Files): void {
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(dir, ...rel.split('/'));
      if (content === null) { fs.rmSync(abs); continue; }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      if (typeof content === 'number') { fs.writeFileSync(abs, ''); fs.truncateSync(abs, content); } // size only
      else fs.writeFileSync(abs, content);
    }
  }

  /** Writes the files and commits them; force adds files .gitignore would skip (git add -f -A). */
  function commit(dir: string, files: Files, message = 'change', { force = false } = {}): void {
    writeFiles(dir, files);
    git(dir, 'add', ...(force ? ['-f'] : []), '-A');
    git(dir, 'commit', '-q', '-m', message);
  }

  /** A repository whose first commit is also refs/remotes/origin/main, as after a fetch. */
  function makeRepo(baseFiles: Files = { 'README.md': '# Test\n' }): string {
    const dir = fs.mkdtempSync(path.join(tmp, `repo${++count}-`));
    git(dir, 'init', '-q', '-b', 'main');
    commit(dir, baseFiles, 'base');
    git(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    return dir;
  }

  /** The synthetic deny-list: one invented name, in a file under the temp folder. Returns its path. */
  function writeSyntheticDenylist(): string {
    const file = path.join(tmp, `denylist-${++count}.txt`);
    fs.writeFileSync(file, `# synthetic\n${SYNTHETIC_NAME}\n`);
    return file;
  }

  /** Runs the real scanner in a repository. The deny-list variable is never inherited; extraEnv may set it to a file under the temp folder. */
  function prepush(dir: string, args: string[] = [], extraEnv: Record<string, string> = {}): ScanResult {
    const given = extraEnv[DENYLIST_VAR];
    if (given !== undefined && !path.resolve(given).toLowerCase().startsWith(path.resolve(os.tmpdir()).toLowerCase() + path.sep)) {
      throw new Error('a test may point the deny-list variable only at a synthetic file under the temp folder');
    }
    const r = spawnSync(process.execPath, [PREPUSH, ...args], { cwd: dir, env: { ...env, ...extraEnv } as NodeJS.ProcessEnv, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  }

  /** Removes every repository and file made so far in this sandbox (the empty git config stays until dispose). */
  function clean(): void {
    for (const e of fs.readdirSync(tmp)) if (e !== 'empty.gitconfig') fs.rmSync(path.join(tmp, e), { recursive: true, force: true });
  }
  function dispose(): void {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  return { tmp, env, git, gitStatus, writeFiles, commit, makeRepo, writeSyntheticDenylist, prepush, clean, dispose };
}

export type Sandbox = ReturnType<typeof createSandbox>;
