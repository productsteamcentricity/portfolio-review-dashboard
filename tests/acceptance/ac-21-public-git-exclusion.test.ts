// covers: AC-21 BR-4.3 E-136 BR-1.6
// Acceptance case AC-21, public Git exclusion (a PROOF piece: tests only, no app or script change). The repository is public, so
// nothing private may reach it. The checks run the real scanner (scripts/validation/prepush-scan.mjs, with its pack rule
// scripts/validation/pack-content-scan.mjs) and the real .gitignore on THROWAWAY git repositories made under the temp folder
// by tests/helpers/git-sandbox.ts, with files planted in them and removed after each test. The private deny-list is never read,
// named or passed: the one deny-list used is a synthetic file holding one invented name, written to the temp folder. Planted
// values are assembled from pieces, so this file itself passes the scanner. Each clause of the row is either met (asserted)
// or an EXPECTED GAP: today's behaviour is asserted exactly (so the suite stays green) and the comment says what the rule wants.
//
// The documents' words:
//   docs/new-build/08-regression-test-plan.md, row AC-21:
//     "| AC-21 Public Git exclusion checks | `ac-21-public-git-exclusion.test.ts` | temporary git repo with planted files (an
//      e-mail, a PAN pattern, a token pattern, a local user path, a personal GitHub URL and a deny-listed name in Markdown; then
//      a base-file-like workbook, a 60 MB PPTX without its PDF, a vendor workbook of a role not on the approved list, a Screener
//      data pack in a tracked folder) | Run `prepush-scan.mjs` and the `.gitignore` | Each planted file blocked with a reason;
//      approved class P files pass (an MF Monitor in its approved folder passes, D-023); in CI (no deny-list file) the report
//      states that the deny-list was not applied | M1.1 (text and Markdown cases), M11 (binary and monthly-class cases) |"
//   docs/new-build/05-feature-parity-matrix.md:
//     "| AC-21 | Public Git exclusion checks | `acceptance/ac-21-public-git-exclusion.test.ts` | not started |"
//     "| BR-4.3 | Credentials never hard-coded or published; env vars for automation | architecture §17 item 8 | `prepush-scan.mjs`
//      secret patterns | not started |"
//   docs/new-build/07-implementation-roadmap.md (M11, Acceptance): "`AC-21` public Git exclusion (binary and monthly-class
//      cases, including a Screener pack placed in a tracked folder and a 60 MB PPTX without its PDF)".
//
// Clause map (the numbers are the gap numbers of the hand-back, GAP n):
//   1 text plants      six text plants, each blocked with its rule and reason; the name only with the deny-list; totals
//   2 secrets (BR-4.3) AWS key, private key block, password= and a token in code, workflow and Markdown; values never printed
//   3 base-file-like   a workbook outside monthly_updates/YYYY-MM/ is blocked; one inside an approved folder passes (GAP 4)
//   4 60 MB deck       the size rule refuses it; "without its PDF" is not a rule (GAP 1); a deck under 50 MB needs no PDF (GAP 1)
//   5 vendor role      a workbook of a role not on the approved list passes the scanner (GAP 2); only .gitignore stops it (GAP 3)
//   6 Screener pack    a pack in a tracked folder, loose pack files and a pack under a neutral name are blocked, nothing printed
//   7 approved class P an MF Monitor in mf-monitor/ passes; .gitignore ignores it all the same (GAP 3)
//   8 .gitignore       every planted class is ignored; a force-add reaches the scanner, which is then the only guard
//   9 CI statement     no deny-list file: the report says so; with the synthetic file it says how many terms
import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSandbox, hasGit, AT, MB, REPO, DENYLIST_VAR, SYNTHETIC_NAME, type Sandbox } from '../helpers/git-sandbox.ts';
import { loadSheetJS, writeXlsx } from '../helpers/sheetjs.ts';
import { regularMonitor, directMonitor, sifMonitor, type Workbook } from '../fixtures/make-monitors.ts';
import { makeScreenerPack, screenerPackFiles } from '../fixtures/make-screener-pack.ts';
import { storeZip } from '../../app/src/exports/zip/store-zip.ts';

const git = hasGit();
let sb: Sandbox;
before(() => { sb = createSandbox(); });
afterEach(() => sb.clean()); // every planted file and throwaway repository is removed after each test
after(() => sb.dispose());

const GH_TOKEN = `${'gh'}p_${'a1B2'.repeat(9)}`; // obviously fake: a repeated pattern
const AWS_KEY = `${'AKIA'}${'IOSFODNN7EXAMPLE'}`; // the documented example key
const PW_LINE = `${'pass'}${'word'}=${'hunter2'}`;
const KEY_BLOCK = `${'-----BEGIN '}${'RSA PRIVATE KEY'}${'-----'}`;
const WIN_PATH = ['C:', 'Users', 'jdoe', 'Documents'].join('\\');
const ONEDRIVE_PATH = `${['C:', 'Users', 'jdoe'].join('\\')}\\${['OneDrive', 'Zzorg Ltd'].join(' - ')}\\Desktop`;

// path, plant, rule id, the rule's reason as printed
const TEXT_PLANTS: [string, string, string, string][] = [
  ['docs/email.md', `Write to ${'jane.roe'}${AT}${'mailbox.co.in'}\n`, 'email', 'e-mail address'],
  ['docs/pan.md', `PAN ${'ABCPE'}${'1234F'}\n`, 'pan', 'Indian PAN pattern'],
  ['docs/token.md', `${GH_TOKEN}\n`, 'github-token', 'GitHub token'],
  ['docs/path.md', `${WIN_PATH}\n`, 'user-path', 'local user path'],
  ['docs/github.md', `https://${'github'}.com/some-person/repo\n`, 'github-account', 'GitHub account URL not on the allow-list'],
];
const NAME_PLANT = ['docs/name.md', `Review for the ${SYNTHETIC_NAME} family\n`, 'denylist', 'name on the private deny-list'] as const;

const dir1 = (): string => sb.makeRepo();
const line = (p: string, rule: string, reason: string): RegExp => new RegExp(`^${p.replace(/[.\\/]/g, '\\$&')}:1:${rule} BLOCK ${reason}`, 'm');

function workbookBytes(wb: Workbook): Uint8Array {
  const x = loadSheetJS();
  const book = x.utils.book_new();
  for (const n of wb.names) x.utils.book_append_sheet(book, x.utils.aoa_to_sheet(wb.sheets[n]!), n);
  return writeXlsx(x, book);
}
const PDF = Buffer.from('%PDF-1.7 synthetic\n');

describe('AC-21 public Git exclusion', { skip: git ? false : 'git is not available' }, () => {
  test('1. each text plant is blocked with its rule and reason; the deny-listed name only with the deny-list', () => {
    const deny = sb.writeSyntheticDenylist();
    assert.ok(path.resolve(deny).startsWith(path.resolve(os.tmpdir())), 'the synthetic deny-list is under the temp folder');
    for (const [p, text, rule, reason] of [...TEXT_PLANTS, NAME_PLANT]) {
      const dir = dir1();
      sb.commit(dir, { [p]: text });
      const local = sb.prepush(dir, [], { [DENYLIST_VAR]: deny });
      assert.equal(local.status, 1, `${p}: ${local.out}`);
      assert.match(local.out, line(p, rule, reason), p);
      assert.match(local.out, /REFUSED: 1 problem;/, p);
      const ci = sb.prepush(dir); // no deny-list file, as in CI
      if (rule === 'denylist') {
        assert.equal(ci.status, 0, 'the name is not caught without the deny-list'); // by design: the list is private and local only
        assert.doesNotMatch(ci.out, /name\.md/);
      } else {
        assert.equal(ci.status, 1, `${p}: ${ci.out}`);
        assert.match(ci.out, line(p, rule, reason), p);
      }
    }
  });

  test('1b. all six together: 6 problems with the deny-list, 5 without it; no planted value is printed', () => {
    const dir = dir1();
    sb.commit(dir, Object.fromEntries([...TEXT_PLANTS, NAME_PLANT].map(([p, t]) => [p, t])));
    const deny = sb.writeSyntheticDenylist();
    const local = sb.prepush(dir, [], { [DENYLIST_VAR]: deny });
    assert.equal(local.status, 1);
    assert.match(local.out, /REFUSED: 6 problems/);
    assert.match(local.out, /privacy\s+6 blocking/);
    const ci = sb.prepush(dir);
    assert.equal(ci.status, 1);
    assert.match(ci.out, /REFUSED: 5 problems/);
    for (const v of [GH_TOKEN, SYNTHETIC_NAME, `${'ABCPE'}${'1234F'}`, `${'jane.roe'}${AT}`, 'jdoe', 'some-person']) {
      assert.ok(!local.out.includes(v), `the report must not print a planted value (${v.slice(0, 4)}...)`);
    }
  });

  test('1c. a local OneDrive organisation path is blocked too', () => {
    const dir = dir1();
    sb.commit(dir, { 'docs/onedrive.md': `${ONEDRIVE_PATH}\n` });
    const r = sb.prepush(dir);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /^docs\/onedrive\.md:1:onedrive-path BLOCK OneDrive organisation path/m);
  });

  test('2. BR-4.3: an AWS key, a private key block, a password= and a token are blocked as secrets and never printed', () => {
    const plants: [string, string, string, string][] = [
      ['scripts/deploy.mjs', `const key = '${AWS_KEY}';\n`, 'aws-key', 'AWS access key id'],
      ['docs/key.md', `${KEY_BLOCK}\n`, 'private-key', 'private key block'],
      ['config/app.env.txt', `${PW_LINE}\n`, 'password', 'password assignment with a value'],
      ['.github/workflows/leak.yml', `    token: ${GH_TOKEN}\n`, 'github-token', 'GitHub token'],
    ];
    for (const [p, text, rule, reason] of plants) {
      const dir = dir1();
      sb.commit(dir, { [p]: text });
      const r = sb.prepush(dir);
      assert.equal(r.status, 1, `${p}: ${r.out}`);
      assert.match(r.out, line(p, rule, reason), p);
      for (const v of [AWS_KEY, 'hunter2', KEY_BLOCK, GH_TOKEN]) assert.ok(!r.out.includes(v), `${p}: the secret is not printed`);
      const shown = sb.prepush(dir, ['--show']); // even with --show a secret is masked
      for (const v of [AWS_KEY, 'hunter2', GH_TOKEN]) assert.ok(!shown.out.includes(v), `${p}: --show masks the secret`);
      assert.match(shown.out, new RegExp(`:1:${rule} BLOCK .*\\[.{1,12}…\\(\\d+ chars\\)\\]`, 'm'), `${p}: masked value`);
    }
    // Reading a secret from the environment is not a hit: the pattern wants a literal value.
    const ok = dir1();
    sb.commit(ok, {
      'scripts/run.mjs': `const token = process.env.${'GITHUB'}_TOKEN;\nconst ${'pass'}${'word'} = process.env.DB_PASSWORD;\n`,
      'docs/clean.md': '# Fine\n\nNothing private here.\n',
    });
    const r = sb.prepush(ok);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /result\s+PASS/);
  });

  test('3. a base-file-like workbook outside monthly_updates/YYYY-MM/ is blocked; the same file inside an approved folder is not (GAP 4)', () => {
    const wb = workbookBytes({ names: ['Base File'], sheets: { 'Base File': [
      ['Client Name', 'PAN', 'Instrument Name', 'Current Market Value (Cr.)'],
      ['Sample Client A', `${'ABCPE'}${'1234F'}`, 'Sample Fund 1', 1.5],
    ] } });
    for (const p of ['data/base-file.xlsx', 'monthly_updates/2026-13/base-file.xlsx', 'docs/monthly_updates/2026-10/base-file.xlsx']) {
      const dir = dir1();
      sb.commit(dir, { [p]: wb });
      const r = sb.prepush(dir);
      assert.equal(r.status, 1, `${p}: ${r.out}`);
      assert.match(r.out, new RegExp(`:binary BLOCK new \\.xlsx file outside monthly_updates/YYYY-MM/`), p);
      assert.match(r.out, /binaries\s+1 new binary/);
    }
    // EXPECTED GAP 4: the rule wants a client file found in a monthly folder quarantined and reported (publication-classes.json,
    // class N role client_material; roadmap M11 "monthly-class cases"). Today the binary rule looks only at the month folder and
    // no rule reads inside a workbook for a PAN, an e-mail or a client name (privacy-scan.mjs: office-file scanning "M11 adds"),
    // so a base file with a PAN-shaped cell, committed (with git add -f) in an approved role folder, passes with exit 0.
    const dir = dir1();
    sb.commit(dir, { 'monthly_updates/2026-10/mf-monitor/base-file.xlsx': wb }, 'add', { force: true });
    const r = sb.prepush(dir);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /binaries\s+0 new binary/);
    assert.match(r.out, /privacy\s+0 blocking/);
  });

  test('4. a 60 MB PPTX is blocked by the size rule (exactly 50 MB passes); "without its PDF" is not a rule (GAP 1)', () => {
    const deck = 'monthly_updates/2026-10/reckoner/investment-reckoner.pptx';
    const dir = dir1();
    sb.commit(dir, { [deck]: 60 * MB });
    const r = sb.prepush(dir);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, new RegExp(`^${deck.replace(/\./g, '\\.')}:size BLOCK 60\\.0 MB is over 50 MB`, 'm'));
    assert.match(r.out, /size\s+1 files over 50 MB/);
    assert.match(r.out, /binaries\s+0 new binary/); // the monthly folder is the one place a pptx may go
    assert.doesNotMatch(r.out, /PDF/i); // the report never mentions a PDF: it knows no pairing rule
    // EXPECTED GAP 1: the rule wants a deck over the limit refused as "no PDF alongside" (D-023: "commit the PDF; keep the original
    // privately and record its SHA-256 in MANIFEST.json"). Today the scanner knows only the size: the refusal reason is the size
    // reason, and a PDF of the same stem beside the deck changes nothing (the deck is still refused for its size, the PDF passes).
    const withPdf = dir1();
    sb.commit(withPdf, { [deck]: 60 * MB, 'monthly_updates/2026-10/reckoner/investment-reckoner.pdf': PDF });
    const r2 = sb.prepush(withPdf);
    assert.equal(r2.status, 1, r2.out);
    assert.match(r2.out, /investment-reckoner\.pptx:size BLOCK 60\.0 MB is over 50 MB/);
    assert.doesNotMatch(r2.out, /investment-reckoner\.pdf:/);
    // The PDF alone (the committed form D-023 wants) passes; so does exactly 50 MB, and so does a deck under 50 MB with no PDF at all.
    const pdfOnly = dir1();
    sb.commit(pdfOnly, { 'monthly_updates/2026-10/reckoner/investment-reckoner.pdf': PDF }, 'add', { force: true });
    assert.equal(sb.prepush(pdfOnly).status, 0);
    const exact = dir1();
    sb.commit(exact, { [deck]: 50 * MB }, 'add', { force: true });
    assert.equal(sb.prepush(exact).status, 0, 'exactly 50 MB passes');
    const small = dir1();
    sb.commit(small, { 'monthly_updates/2026-10/reckoner/small-deck.pptx': storeZip([{ name: 'ppt/slides/slide1.xml', data: new TextEncoder().encode('<p/>') }]) }, 'add', { force: true });
    // (a stub of a few zip bytes is refused by the pack rule as an unreadable container, so the deck here is a valid zip)
    const r3 = sb.prepush(small);
    assert.equal(r3.status, 0, `${r3.out}`); // under 50 MB and no PDF beside it: nothing asks for one
  });

  test('5. a vendor workbook of a role not on the approved list passes the scanner (GAP 2); .gitignore alone stops it (GAP 3)', () => {
    const policy = JSON.parse(fs.readFileSync(path.join(REPO, 'monthly_updates', '_policy', 'publication-classes.json'), 'utf8')) as {
      roles: { role: string; class: string; folder: string | null }[] };
    const approved = new Set(policy.roles.filter((r) => r.class === 'P').map((r) => r.folder));
    assert.equal(approved.size, 8, 'the policy has eight approved class P folders (nine P roles, other-approved is shared)');
    const wb = workbookBytes({ names: ['Sheet1'], sheets: { Sheet1: [['Scheme Name', 'Ratio'], ['Alpha Fund', 1.2]] } });
    // class C (private until approved) roles, a class N role and a folder that is no role at all
    const notApproved = ['monthly_updates/2026-10/risk-ratios/fund-risk-ratios.xlsx', 'monthly_updates/2026-10/fund-ranks/fund-ranks.xlsx',
      'monthly_updates/2026-10/unknown-vendor/anything.xlsx'];
    for (const p of notApproved) {
      assert.ok(!approved.has(p.split('/')[2]), `${p}: its folder is not an approved class P folder`);
      const dir = dir1();
      sb.commit(dir, { [p]: wb }, 'add', { force: true });
      // EXPECTED GAP 2: the rule wants a workbook of a role that is not on the approved list refused (class C stays private until
      // approved, class N never; roadmap M11 "pre-push scanner extended to binaries, monthly classes"). Today the binary rule checks
      // only that the path is under monthly_updates/YYYY-MM/ (MONTHLY_RE) and never reads the role folder, so each of these passes.
      const r = sb.prepush(dir);
      assert.equal(r.status, 0, `${p}: ${r.out}`);
      assert.match(r.out, /binaries\s+0 new binary/);
      // GAP 3 (part): the only thing that stops it today is .gitignore, which a force-add goes past (test 8).
      const ig = sb.gitStatus(dir, 'check-ignore', '-q', p);
      assert.equal(ig.status, 1, 'inside a repository with no .gitignore nothing ignores it');
    }
  });

  test('6. a Screener data pack in a tracked folder is blocked (D-026) and nothing from it is printed', () => {
    const pack = makeScreenerPack();
    const files = screenerPackFiles();
    const names = (JSON.parse(Buffer.from(files.get('funds.json')!).toString('utf8')) as { records: { fund_name: string }[] })
      .records.map((r) => r.fund_name);
    assert.ok(names.length > 0 && names.every((n) => n.startsWith('Fixture')));
    const notPrinted = (out: string): void => {
      for (const n of names) assert.ok(!out.includes(n), 'a fund name of the pack is not printed');
      assert.ok(!out.includes('Fixture Stock'), 'a holding name of the pack is not printed');
      assert.doesNotMatch(out, /\b0\.5[0-9]\b|INEFIX/, 'no score or ISIN of the pack is printed');
    };
    const cases: [string, Record<string, Uint8Array | string>, RegExp][] = [
      // the zip under its own name, in an approved folder (the binary rule passes it: only the pack rule can stop it)
      ['zip, own name', { 'monthly_updates/2026-10/other-approved/pr-datapack_2026-10-15.zip': pack }, /^monthly_updates\/2026-10\/other-approved\/pr-datapack_2026-10-15\.zip:pack BLOCK MF Screener pack content: .*zip entry pr-datapack_2026-10-15\/funds\.json.* \(D-026\)$/m],
      // the zip under a neutral name: the content is found by the bytes, whatever the name
      ['zip, neutral name', { 'monthly_updates/2026-10/other-approved/data.zip': pack }, /^monthly_updates\/2026-10\/other-approved\/data\.zip:pack BLOCK .*zip entry pr-datapack_2026-10-15\/manifest\.json.* \(D-026\)$/m],
      // an office-looking name does not hide a zip either
      ['zip as .xlsx', { 'monthly_updates/2026-10/mf-monitor/monitor.xlsx': pack }, /^monthly_updates\/2026-10\/mf-monitor\/monitor\.xlsx:pack BLOCK .*zip entry/m],
      // unpacked pack files in a tracked folder: by content, and by the pack's own file names
      ['funds.json content', { 'docs/data/funds.json': files.get('funds.json')! }, /^docs\/data\/funds\.json:pack BLOCK MF Screener pack content: .* \(D-026\)$/m],
      ['manifest.json', { 'docs/data/manifest.json': files.get('manifest.json')! }, /^docs\/data\/manifest\.json:pack BLOCK .*the pack file name manifest\.json \(D-026\)$/m],
      ['funds_summary.csv', { 'docs/data/funds_summary.csv': files.get('funds_summary.csv')! }, /^docs\/data\/funds_summary\.csv:pack BLOCK .*the pack file name funds_summary\.csv.* \(D-026\)$/m],
      ['a file named like a pack file, harmless content', { 'docs/VALIDATION_REPORT (1).md': '# Notes\n\nNothing here.\n' }, /^docs\/VALIDATION_REPORT \(1\)\.md:pack BLOCK the pack file name VALIDATION_REPORT \(1\)\.md \(D-026\)$/m],
      ['a folder named like the pack', { 'docs/pr-datapack_2026-10-15/readme.md': '# Notes\n' }, /^docs\/pr-datapack_2026-10-15\/readme\.md:pack BLOCK a name starting with pr-datapack \(D-026\)$/m],
    ];
    for (const [label, planted, expected] of cases) {
      const dir = dir1();
      sb.commit(dir, planted, 'add', { force: true });
      const r = sb.prepush(dir);
      assert.equal(r.status, 1, `${label}: ${r.out}`);
      assert.match(r.out, expected, label);
      assert.match(r.out, /pack\s+\d+ file versions with MF Screener pack content or a pack file name \(D-026\)/, label);
      notPrinted(r.out);
    }
  });

  test('7. approved class P files pass: an MF Monitor in its approved folder, a SIF Monitor, a PDF (D-023); .gitignore needs a force-add (GAP 3)', () => {
    const dir = dir1();
    sb.commit(dir, {
      'monthly_updates/2026-10/mf-monitor/mf-monitor-regular.xlsx': workbookBytes(regularMonitor()),
      'monthly_updates/2026-10/mf-monitor/mf-monitor-direct.xlsx': workbookBytes(directMonitor()),
      'monthly_updates/2026-10/sif-monitor/sif-monitor.xlsx': workbookBytes(sifMonitor()),
      'monthly_updates/2026-10/market-update/outlook.pdf': PDF,
      'monthly_updates/2026-10/MANIFEST.json': '{ "schemaVersion": 1 }\n',
    }, 'add', { force: true });
    const r = sb.prepush(dir);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /result\s+PASS/);
    assert.match(r.out, /size\s+0 files over 50 MB \(5 new file versions checked\)/);
    assert.match(r.out, /binaries\s+0 new binary/);
    assert.match(r.out, /pack\s+0 file versions/);
    // The same monitor outside the monthly folder is refused: the pass above is about the folder, not the file.
    const outside = dir1();
    sb.commit(outside, { 'data/mf-monitor-regular.xlsx': workbookBytes(regularMonitor()) });
    const o = sb.prepush(outside);
    assert.equal(o.status, 1, o.out);
    assert.match(o.out, /^data\/mf-monitor-regular\.xlsx:binary BLOCK new \.xlsx file outside monthly_updates\/YYYY-MM\//m);
  });

  test('8. .gitignore: every planted class is ignored, approved paths included (GAP 3); a force-add reaches the scanner', () => {
    const dir = sb.makeRepo({ 'README.md': '# Test\n', '.gitignore': fs.readFileSync(path.join(REPO, '.gitignore')) });
    const classes = ['xlsx', 'pptx', 'pdf', 'csv', 'zip', 'png', 'docx', 'xls', 'jpg'];
    const folders = ['data', 'monthly_updates/2026-10/mf-monitor', 'monthly_updates/2026-10/reckoner'];
    for (const ext of classes) {
      for (const f of folders) {
        const p = `${f}/planted.${ext}`;
        assert.equal(sb.gitStatus(dir, 'check-ignore', '-q', p).status, 0, `${p} is ignored`);
      }
    }
    for (const p of ['Portfolio Review_Sample Family.txt', 'test-data/anything.md', '.env', 'Portfolio_Review.html',
      'For Centricity Portfolio Review Portal/x.md', 'buildtools/out/x.md']) {
      assert.equal(sb.gitStatus(dir, 'check-ignore', '-q', p).status, 0, `${p} is ignored`);
    }
    for (const p of ['docs/notes.md', 'scripts/x.mjs', 'monthly_updates/2026-10/MANIFEST.json', 'monthly_updates/2026-10/UPDATE_REPORT.md']) {
      assert.equal(sb.gitStatus(dir, 'check-ignore', '-q', p).status, 1, `${p} is not ignored`);
    }
    // EXPECTED GAP 3: the roadmap (M11) wants ".gitignore switched to a narrow allow-list for the approved roles of D-023 point 1",
    // so an approved MF Monitor, Reckoner PDF or one-pager is tracked without special steps. Today .gitignore has no negation:
    // *.xlsx, *.pdf, *.pptx and the rest are ignored everywhere, including monthly_updates/YYYY-MM/<role>/, so an approved file
    // is tracked only by git add -f (what test 7 does), and .gitignore is not the second guard the monthly classes need.
    // `git add -A` of the planted files stages none of them:
    sb.writeFiles(dir, { 'monthly_updates/2026-10/mf-monitor/mf-monitor-regular.xlsx': workbookBytes(regularMonitor()),
      'monthly_updates/2026-10/risk-ratios/fund-risk-ratios.xlsx': workbookBytes(regularMonitor()), 'docs/ok.md': 'fine\n' });
    sb.git(dir, 'add', '-A');
    assert.equal(sb.git(dir, 'ls-files').trim().split('\n').sort().join(','), '.gitignore,README.md,docs/ok.md');
    // ... but a force-add of the class C workbook sails past .gitignore, and only the scanner remains (and it passes it, GAP 2).
    sb.git(dir, 'add', '-f', 'monthly_updates/2026-10/risk-ratios/fund-risk-ratios.xlsx');
    sb.git(dir, 'commit', '-q', '-m', 'forced');
    const r = sb.prepush(dir);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /binaries\s+0 new binary/);
  });

  test('9. the report states whether the deny-list was applied: not in CI (no variable), "applied (1 terms" with the synthetic file', () => {
    const dir = dir1();
    sb.commit(dir, { 'docs/ok.md': '# Fine\n' });
    const ci = sb.prepush(dir);
    assert.equal(ci.status, 0, ci.out);
    assert.match(ci.out, /deny-list NOT applied \(PRD_PRIVACY_DENYLIST is not set; generic rules only\)/);
    const deny = sb.writeSyntheticDenylist();
    const local = sb.prepush(dir, [], { [DENYLIST_VAR]: deny });
    assert.equal(local.status, 0, local.out);
    assert.match(local.out, /deny-list applied \(1 terms/);
    assert.doesNotMatch(local.out, new RegExp(SYNTHETIC_NAME), 'the term itself is not printed');
    const off = sb.prepush(dir, ['--no-denylist'], { [DENYLIST_VAR]: deny });
    assert.match(off.out, /deny-list NOT applied \(--no-denylist\)/);
    // a variable that names a file that does not exist is an error, never a silent pass
    const bad = sb.prepush(dir, [], { [DENYLIST_VAR]: path.join(sb.tmp, 'missing-denylist.txt') });
    assert.equal(bad.status, 2);
    assert.match(bad.out, /PRD_PRIVACY_DENYLIST is set but the deny-list cannot be read/);
  });

  test('9b. the spawned scanner never inherits a deny-list variable from the test process', () => {
    const had = process.env[DENYLIST_VAR];
    process.env[DENYLIST_VAR] = path.join(sb.tmp, 'not-used.txt'); // a synthetic path, to prove it is dropped
    try {
      const dir = dir1();
      sb.commit(dir, { 'docs/ok.md': '# Fine\n' });
      const r = sb.prepush(dir);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /deny-list NOT applied \(PRD_PRIVACY_DENYLIST is not set/);
      assert.throws(() => sb.prepush(dir, [], { [DENYLIST_VAR]: path.join(REPO, 'docs', 'anything.txt') }), /synthetic file under the temp folder/);
    } finally {
      if (had === undefined) delete process.env[DENYLIST_VAR]; else process.env[DENYLIST_VAR] = had;
    }
  });
});
