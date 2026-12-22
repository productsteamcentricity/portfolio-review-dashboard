// covers: E-13 KI-050 OD-5 PD-36 M2.1
// The owner's fund aliases (data/owner/fund-aliases.json; app/src/engine/match/owner-aliases.ts), approved line by
// line on 25 Nov 2026 (PD-36). Per line: the old name resolves to the renamed fund in the Regular and the Direct
// universe. Guards: line 17 never catches ICICI Pru Savings Fund (a different debt fund), line 15 never resolves to the
// Aggressive Hybrid Active FOF. The collision scan (MOD-04's standing rule, 25 Nov 2026) checks every alias key against
// every name in data/refdata.
// Lines 18 to 22 (the owner's "Approve all five" of 28 Nov 2026) are not renames: each is AMFI's official spelling of a
// scheme the vendor spells differently. Per line: each official AMFI name whose key is the line's (12 of the four
// schemes' 14 names, with their codes) resolves to the vendor's fund in its own plan; without the line each is unmatched,
// never another fund; the line carries its own approval date and approver. The other two official names, the Kotak
// scheme's income option written with AMFI's long form of IDCW, reach lines 19 and 20 since KI-321 (the words
// "capital withdrawal" after "cum" are read as option words). The Direct list's record of each
// target is its same-scheme Direct twin, which is the line's own direct target.
// Refresh-proof (the coupling rule): a line whose target is not in today's reference data is reported, not failed, and
// the collision scan fails only while the reference names equal the recorded basis; after a refresh it reports.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { NEW_BUILD_MATCHING, matchInstrument, matchInstrumentDetail } from '../../../app/src/engine/match/instrument.ts';
import { flatBrackets, ownerAliasOf, parseOwnerAliases, type OwnerAliasTable } from '../../../app/src/engine/match/owner-aliases.ts';
import { buildCrosswalk, makeUniverse, resolveInstrument } from '../../../app/src/engine/match/crosswalk.ts';
import { nameKey, normalizeV2, withoutFormerly, withoutLongIdcw } from '../../../app/src/engine/match/normalize.ts';
import { directTwin } from '../../../app/src/engine/match/rekey.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const readJson = (rel: string): unknown => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const FILE = readJson('data/owner/fund-aliases.json') as { aliases: Array<Record<string, unknown>> };
const table = parseOwnerAliases(FILE);
const opts = { ownerAliases: table };
const REG = Object.keys(readJson('data/refdata/MF_PERF.json') as object);
const DIR = Object.keys(readJson('data/refdata/MF_PERF_DIRECT.json') as object);

/** A valid one-line table, for the parser's refusals. */
const one = (over: Record<string, unknown> = {}, top: Record<string, unknown> = {}): unknown => ({
  table: 'fund-aliases', decision: 'PD-36', approved: '2026-11-25', ...top,
  aliases: [{ line: 1, oldName: 'Zeta Old Fund', key: 'zeta old fund', regular: 'Zeta New Fund-Reg(G)', direct: 'Zeta New Fund(G)-Direct Plan', evidence: ['https://example.org/notice'], ...over }],
});

describe('owner fund aliases: the file', () => {
  test('22 lines: 21 owner-approved under PD-36 (16 of 25 Nov 2026, lines 18 to 22 of 28 Nov 2026) and line 23, the Moderator\'s decision D233 of 18 Dec 2026; line 10 on hold and absent', () => {
    assert.equal(table.decision, 'PD-36');
    assert.equal(table.approved, '2026-11-25');
    const lines = [...table.byKey.values()].map((a) => a.line).sort((a, b) => a - b);
    assert.deepEqual(lines, [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
    // The file's date is that of lines 1 to 17; a later line says when and by whom it was approved.
    for (const a of table.byKey.values()) {
      assert.deepEqual([a.approved, a.approvedBy], a.line === 23 ? ['2026-12-18', 'the Moderator (D233; the owner may overturn it)'] : a.line >= 18 ? ['2026-11-28', 'the owner'] : [undefined, undefined], `line ${a.line}`);
    }
    for (const raw of FILE.aliases) if ((raw.line as number) >= 18 && (raw.line as number) <= 22) assert.equal(raw.renamed, null, `line ${String(raw.line)} is a spelling, not a rename`);
  });

  test('a line\'s own approval: both fields or neither, a date on or after the file\'s', () => {
    assert.doesNotThrow(() => parseOwnerAliases(one({ approved: '2026-11-28', approvedBy: 'the owner' })));
    assert.throws(() => parseOwnerAliases(one({ approved: '2026-11-28' })), /both approved and approvedBy/);
    assert.throws(() => parseOwnerAliases(one({ approvedBy: 'the owner' })), /both approved and approvedBy/);
    assert.throws(() => parseOwnerAliases(one({ approved: '28 Nov 2026', approvedBy: 'the owner' })), /on or after the file/);
    assert.throws(() => parseOwnerAliases(one({ approved: '2026-11-24', approvedBy: 'the owner' })), /on or after the file/);
    assert.throws(() => parseOwnerAliases(one({ approved: '2026-11-28', approvedBy: '' })), /approvedBy/);
  });

  test('every line has public evidence in the evidence file; the table itself carries no remote URL', () => {
    const ev = readJson('data/owner/fund-aliases-evidence.json') as { table: string; lines: Record<string, unknown> };
    assert.equal(ev.table, 'fund-aliases-evidence');
    for (const a of table.byKey.values()) {
      const urls = ev.lines[String(a.line)];
      assert.ok(Array.isArray(urls) && urls.length > 0 && urls.every((u) => typeof u === 'string' && u.startsWith('https://')), `line ${a.line}`);
    }
    assert.deepEqual(Object.keys(ev.lines).map(Number).sort((x, y) => x - y), [...table.byKey.values()].map((a) => a.line).sort((x, y) => x - y));
    assert.equal(/https?:/.test(JSON.stringify(FILE)), false);
  });

  test('the parser refuses malformed or inconsistent lines', () => {
    assert.doesNotThrow(() => parseOwnerAliases(one()));
    assert.throws(() => parseOwnerAliases(one({}, { table: 'other' })), /table/);
    assert.throws(() => parseOwnerAliases(one({}, { approved: '25 Nov 2026' })), /approved/);
    assert.throws(() => parseOwnerAliases(one({ key: 'zeta old' })), /not the normalised old name/);
    assert.throws(() => parseOwnerAliases(one({ evidence: [] })), /no evidence/);
    assert.throws(() => parseOwnerAliases(one({ regular: 'Zeta Old Fund-Reg(G)' })), /its own old name/);
    assert.throws(() => parseOwnerAliases(one({ requiresPhrase: 'Old' })), /lower-case words/);
    assert.throws(() => parseOwnerAliases(one({ requiresPhrase: 'new' })), /lacks its own requiresPhrase/);
    const twice = one() as { aliases: unknown[] };
    twice.aliases.push({ ...(twice.aliases[0] as object), line: 2 });
    assert.throws(() => parseOwnerAliases(twice), /repeats the key/);
  });

  test('without the option the matcher is the legacy one: no owner-alias step', () => {
    for (const a of table.byKey.values()) {
      const d = matchInstrumentDetail(`${a.oldName}(G)`, '', REG);
      assert.notEqual(d.step, 'owner-alias');
      assert.equal(d.key, matchInstrument(`${a.oldName}(G)`, '', REG));
    }
  });
});

/* CR-0021: lines 18 and 21 are also pins of the live page's ALIASES (it does not read this list), mirrored in the port's
 * PINS; the pin step answers before the owner-alias step, with the same fund (crosswalk: both 'alias-pin', 'pinned').
 * The page's other pins of this list (lines 1 to 9, 12, 14 to 16) are not in the port: the new dashboard reads the list
 * itself, with its guards (the second key, the plan targets). */
const PINNED_LINES: ReadonlySet<number> = new Set([18, 21]);
const stepOf = (line: number): 'pin' | 'owner-alias' => (PINNED_LINES.has(line) ? 'pin' : 'owner-alias');

describe('owner fund aliases: each approved line (real data/refdata)', () => {
  for (const raw of FILE.aliases) {
    const a = table.byKey.get(raw.key as string)!;
    test(`line ${a.line}: ${a.oldName} -> ${a.regular}`, (t) => {
      if (!REG.includes(a.regular) || !DIR.includes(a.direct)) {
        t.diagnostic(`REPORT ONLY: line ${a.line} target not in today's MF_PERF / MF_PERF_DIRECT (a refresh renamed it?); review the line`);
        return;
      }
      for (const spelling of [`${a.oldName}(G)`, `${a.oldName}-Reg(G)`, `${a.oldName} - Regular Plan - Growth`]) {
        assert.deepEqual(matchInstrumentDetail(spelling, '', REG, undefined, opts), { key: a.regular, step: stepOf(a.line) }, spelling);
      }
      const d = `${a.oldName} - Direct Plan - Growth`;
      assert.deepEqual(matchInstrumentDetail(d, '', DIR, undefined, opts), { key: a.direct, step: 'owner-alias' }, d);
      /* a Direct holding matched in the Regular universe takes the Regular target (the legacy routing) */
      assert.equal(matchInstrument(d, '', REG, undefined, opts), a.regular);
    });
  }

  /* Without its alias, what the new build's matcher (NEW_BUILD_MATCHING: KI-036, KI-101, the stricter regime the owner
   * chose on 26 Nov 2026, the second normaliser and the candidate-side word guard) gives each old name. Twenty-one give no
   * match (the AMFI spellings of lines 19, 20 and 22 and line 23 among them; line 13 since CR-0021, a name carrying the number 35
   * takes only a candidate carrying it); one (line 12, a Multicap rename) still gives another fund, which its alias covers. Any
   * change here shows. */
  const WITHOUT_ALIAS: Readonly<Record<number, string | null>> = {
    1: null, 2: null, 3: null, 4: null,
    5: null, 6: null, 7: null,
    8: null, 9: null, 11: null, 12: 'Kotak Multi Cap Fund-Reg(G)', 13: null, 14: null, 15: null, 16: null,
    17: null,
    18: 'UTI Focused Fund-Reg(G)', 19: null, 20: null, 21: 'Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)', 22: null, 23: null,
  };
  test('per line: without the alias, the corrected matcher gives no match or the recorded other fund; with it, the right fund', (t) => {
    const corrected = { ...NEW_BUILD_MATCHING };
    for (const a of table.byKey.values()) {
      const want = WITHOUT_ALIAS[a.line];
      assert.ok(want !== undefined, `line ${a.line} has no recorded answer`);
      if (want !== null && !REG.includes(want)) { t.diagnostic(`REPORT ONLY: line ${a.line}: ${want} is not in today's MF_PERF`); continue; }
      assert.equal(matchInstrument(`${a.oldName}(G)`, '', REG, undefined, corrected), want, `line ${a.line} without the alias`);
      if (REG.includes(a.regular)) assert.equal(matchInstrument(`${a.oldName}(G)`, '', REG, undefined, { ...corrected, ownerAliases: table }), a.regular, `line ${a.line} with the alias`);
    }
  });
});

/* Lines 18 to 22: the official AMFI names of the four schemes whose key is a line's key, 12 of their 14 (AMFI's public NAV
 * file, read on 23 Nov 2026; the scheme code beside each), with the plan the name says. The other two are
 * AMFI_INCOME_OPTION_NAMES below. The Regular names' codes are the vendor's own codes for the targets
 * (data/refdata/FUND_RANKS_CODES.json), which is the evidence that the two names are one scheme. */
const AMFI_NAMES: ReadonlyArray<{ line: number; code: string; name: string; plan: 'regular' | 'direct' }> = [
  { line: 18, code: '149090', name: 'UTI Focused Fund (30 stocks) - Regular Plan - Growth Option', plan: 'regular' },
  { line: 18, code: '149091', name: 'UTI Focused Fund (30 stocks) - Direct Plan - Growth Option', plan: 'direct' },
  { line: 18, code: '149092', name: 'UTI Focused Fund (30 stocks) - Regular Plan - IDCW Payout Option', plan: 'regular' },
  { line: 18, code: '149093', name: 'UTI Focused Fund (30 stocks) - Direct Plan - IDCW Payout Option', plan: 'direct' },
  { line: 20, code: '133796', name: 'Kotak Infrastructure & Economic Reform Fund - Standard Plan-Growth', plan: 'regular' },
  { line: 19, code: '133801', name: 'Kotak Infrastructure & Economic Reform Fund- Direct Plan- Growth Option', plan: 'direct' },
  { line: 21, code: '153363', name: 'Navi Nifty Smallcap 250 Momentum quality index fund- Regular Plan', plan: 'regular' },
  { line: 21, code: '153362', name: 'Navi Nifty Smallcap 250 Momentum quality index fund- Direct Plan', plan: 'direct' },
  { line: 22, code: '154194', name: 'Baroda BNP Paribas Best-in-Class Strategy Fund - Regular - Growth Option', plan: 'regular' },
  { line: 22, code: '154195', name: 'Baroda BNP Paribas Best-in-Class Strategy Fund - Direct - Growth Option', plan: 'direct' },
  { line: 22, code: '154191', name: 'Baroda BNP Paribas Best-in-Class Strategy Fund - Regular - IDCW Payout Option', plan: 'regular' },
  { line: 22, code: '154193', name: 'Baroda BNP Paribas Best-in-Class Strategy Fund - Direct - IDCW Payout Option', plan: 'direct' },
];

/* The Kotak scheme's income option: AMFI writes "Payout of Income Distribution cum capital withdrawal option". The
 * legacy key keeps the words "capital withdrawal", so it is no line's key; since KI-321 the new build asks the owner's
 * list by the key without those option words, which is line 20's ("... Standard Plan") and line 19's. */
const AMFI_INCOME_OPTION_NAMES: ReadonlyArray<{ line: number; code: string; name: string; plan: 'regular' | 'direct' }> = [
  { line: 20, code: '133799', name: 'Kotak Infrastructure & Economic Reform Fund - Standard Plan-Payout of Income Distribution cum capital withdrawal option', plan: 'regular' },
  { line: 19, code: '133800', name: 'Kotak Infrastructure & Economic Reform Fund- Direct Plan- Payout of Income Distribution cum capital withdrawal option', plan: 'direct' },
];

describe('owner fund aliases: lines 18 to 22, the official AMFI names (the owner, 28 Nov 2026)', () => {
  const byLine = new Map([...table.byKey.values()].map((a) => [a.line, a] as const));
  const RANKS = readJson('data/refdata/FUND_RANKS_CODES.json') as Record<string, unknown>;
  const corrected = { ...NEW_BUILD_MATCHING };

  test('the evidence in the repository: the vendor\'s rank file gives each Regular target the AMFI code of the official name', (t) => {
    for (const n of AMFI_NAMES.filter((x) => x.plan === 'regular' && / Growth|Regular Plan$/.test(x.name) && !/IDCW/.test(x.name))) {
      const target = byLine.get(n.line)!.regular;
      if (!(target in RANKS)) { t.diagnostic(`REPORT ONLY: ${target} is not in today\'s FUND_RANKS_CODES`); continue; }
      assert.equal(String(RANKS[target]), n.code, `${target} has AMFI code ${n.code}`);
    }
  });

  for (const line of [18, 19, 20, 21, 22]) {
    const a = byLine.get(line)!;
    const names = AMFI_NAMES.filter((n) => n.line === line);
    test(`line ${line}: ${names.length} official AMFI name${names.length === 1 ? '' : 's'} of "${a.oldName}" resolve to the vendor\'s fund, each in its own plan`, (t) => {
      assert.ok(names.length > 0);
      if (!REG.includes(a.regular) || !DIR.includes(a.direct)) { t.diagnostic(`REPORT ONLY: line ${line} target not in today\'s MF_PERF / MF_PERF_DIRECT`); return; }
      for (const n of names) {
        assert.equal(nameKey(n.name), a.key, `${n.code}: the name\'s key is the line\'s`);
        const universe = n.plan === 'direct' ? DIR : REG;
        const target = n.plan === 'direct' ? a.direct : a.regular;
        // Without the line: no match at all, never another fund. With it: the vendor\'s name for the same scheme.
        // CR-0021: a Regular name of a pinned line (18, 21) takes the page's pin even without the line; a Direct name does not
        // (the pin's target is the Regular key)
        const pinned = PINNED_LINES.has(line) && n.plan !== 'direct';
        assert.equal(matchInstrument(n.name, '', universe, undefined, corrected), pinned ? target : null, `${n.code} without the line`);
        assert.deepEqual(matchInstrumentDetail(n.name, '', universe, undefined, { ...corrected, ownerAliases: table }), { key: target, step: pinned ? 'pin' : 'owner-alias' }, `${n.code} with the line`);
      }
    });
  }

  test('the two income-option names of the Kotak scheme reach lines 19 and 20 by their key without the long form of IDCW (KI-321)', (t) => {
    assert.equal(AMFI_NAMES.length, 12);
    for (const n of AMFI_INCOME_OPTION_NAMES) {
      const a = byLine.get(n.line)!;
      assert.ok(![...table.byKey.keys()].includes(nameKey(n.name)), `${n.code}: its legacy key is no line\'s`);
      assert.equal(nameKey(withoutLongIdcw(n.name)), a.key, `${n.code}: without the option words its key is line ${n.line}\'s`);
      if (!REG.includes(a.regular) || !DIR.includes(a.direct)) { t.diagnostic(`REPORT ONLY: line ${n.line} target not in today\'s MF_PERF / MF_PERF_DIRECT`); continue; }
      // each in its own plan's list; in the Regular list a Direct name falls to the scheme's one row there
      assert.equal(matchInstrument(n.name, '', n.plan === 'direct' ? DIR : REG, undefined, { ...corrected, ownerAliases: table }), n.plan === 'direct' ? a.direct : a.regular, n.code);
      assert.equal(matchInstrument(n.name, '', REG, undefined, { ...corrected, ownerAliases: table }), a.regular, `${n.code} in the Regular list`);
      // without the lines: a blank, never another fund; and the legacy matcher's own lists are not asked by the new key
      assert.equal(matchInstrument(n.name, '', n.plan === 'direct' ? DIR : REG, undefined, corrected), null, `${n.code} without the lines`);
    }
  });

  test('the Direct list\'s record: the same-scheme Direct twin of each Regular target is the line\'s own direct target', (t) => {
    for (const line of [18, 19, 20, 21, 22]) {
      const a = byLine.get(line)!;
      if (!REG.includes(a.regular) || !DIR.includes(a.direct)) { t.diagnostic(`REPORT ONLY: line ${line} target not in today\'s MF_PERF / MF_PERF_DIRECT`); continue; }
      // the page matches a holding in MF_PERF and reads its Direct figures from this twin (KI-054: the same scheme only)
      assert.equal(directTwin(a.regular, DIR), a.direct, `line ${line}`);
      assert.equal(nameKey(a.regular), nameKey(a.direct), `line ${line}: one scheme name in both plans`);
    }
  });

  test('the lines move no other answer: every MF_PERF and MF_PERF_DIRECT name resolves the same with and without lines 18 to 22', () => {
    const older = parseOwnerAliases({ ...(FILE as object), aliases: FILE.aliases.filter((x) => (x.line as number) < 18) });
    let moved = 0;
    for (const [universe, names] of [[REG, REG], [DIR, DIR]] as const) {
      for (const n of names) {
        const before = matchInstrument(n, '', universe, undefined, { ...corrected, ownerAliases: older });
        const after = matchInstrument(n, '', universe, undefined, { ...corrected, ownerAliases: table });
        if (before !== after) moved++;
      }
    }
    assert.equal(moved, 0);
  });
});

describe('owner fund aliases: guards', () => {
  const CH_REG = 'ICICI Pru Conservative Hybrid Fund-Reg(G)';
  const CH_DIR = 'ICICI Pru Conservative Hybrid Fund(G)-Direct Plan';
  const SAV = 'ICICI Pru Savings Fund(G)';

  test('line 17 never catches ICICI Pru Savings Fund (same normalised key, a different debt fund)', () => {
    const cands = [CH_REG, CH_DIR, SAV];
    for (const s of ['ICICI Pru Savings Fund(G)', 'ICICI Prudential Savings Fund - Regular Plan - Growth', 'ICICI Prudential Savings Fund - Direct Plan - Growth', 'ICICI Pru Savings Fund-Reg(IDCW)']) {
      assert.equal(nameKey(s), 'icici pru sav fund', s);
      const got = matchInstrument(s, 'ICICI Prudential', cands, undefined, opts);
      assert.notEqual(got, CH_REG, s);
      assert.notEqual(got, CH_DIR, s);
      assert.equal(ownerAliasOf(s, nameKey(s), table), undefined, s);
    }
  });

  test('line 17 applies to the Regular Savings Fund itself, in both plans', () => {
    const cands = [SAV, CH_REG, CH_DIR];
    assert.equal(matchInstrument('ICICI Prudential Regular Savings Fund - Growth', '', cands, undefined, opts), CH_REG);
    assert.equal(matchInstrument('ICICI Pru Regular Savings Fund-Reg(G)', '', cands, undefined, opts), CH_REG);
    assert.equal(matchInstrument('ICICI Prudential Regular Savings Fund - Direct Plan - Growth', '', cands, undefined, opts), CH_DIR);
  });

  test('line 15 resolves to the Aggressive Hybrid Fund, never the Active FOF', () => {
    const fof = 'ICICI Pru Aggressive Hybrid Active FOF(G)';
    const cands = [fof, 'ICICI Pru Aggressive Hybrid Fund(G)', 'ICICI Pru Aggressive Hybrid Fund(G)-Direct Plan'];
    assert.equal(matchInstrument('ICICI Prudential Equity & Debt Fund - Growth', '', cands, undefined, opts), 'ICICI Pru Aggressive Hybrid Fund(G)');
    assert.equal(matchInstrument('ICICI Pru Equity & Debt Fund(G)-Direct Plan', '', cands, undefined, opts), 'ICICI Pru Aggressive Hybrid Fund(G)-Direct Plan');
    if (REG.includes(fof)) assert.equal(matchInstrument('ICICI Pru Equity & Debt Fund(G)', '', REG, undefined, opts), 'ICICI Pru Aggressive Hybrid Fund(G)');
  });

  test('an alias never applies where its target is not a candidate (no class crossing); the normal steps go on', () => {
    const cands = ['Kotak Global Emerging Market Overseas Equity Active FOF(G)', 'Kotak Small Cap Fund-Reg(G)'];
    const d = matchInstrumentDetail('Kotak Emerging Equity Fund-Reg(G)', 'Kotak', cands, undefined, opts);
    assert.notEqual(d.step, 'owner-alias');
  });

  test('the crosswalk reports an owner alias as a pinned alias', () => {
    const cw = buildCrosswalk({ fundRankCodes: {}, stocks: {} });
    const u = makeUniverse('MF_PERF', { 'HDFC Flexi Cap Fund(G)': {}, 'HDFC Equity Savings Fund(G)': {} }, 'MF', 'instrument', 'MF');
    const r = resolveInstrument({ name: 'HDFC Equity Fund - Growth', amc: 'HDFC' }, u, cw, opts);
    assert.equal(r.vendorKey, 'HDFC Flexi Cap Fund(G)');
    assert.deepEqual(r.resolution, { method: 'alias-pin', confidence: 'pinned' });
    const legacy = resolveInstrument({ name: 'HDFC Equity Fund - Growth', amc: 'HDFC' }, u, cw);
    assert.equal(legacy.resolution.method, 'name-match');
  });
});

/* Names in data/refdata that share an alias key and pass its guard, reviewed on 25 Nov 2026: each is the same scheme
 * under its pre-rename name in an older table (lines 11, 15, 16, 17; the renames of 26 Aug 2026). */
const REVIEWED_COLLISIONS = new Set([
  "FUND_RANKS_CODES|Aditya Birla SL Equity Hybrid '95 Fund(G)",
  "MF_ER_TABLE|Aditya Birla SL Equity Hybrid '95 Fund(G)",
  "MF_ER_TABLE|Aditya Birla SL Equity Hybrid '95 Fund(G)-Direct Plan",
  "MF_ER_TABLE|Aditya Birla SL Equity Hybrid '95 Fund(IDCW)",
  "MF_ER_TABLE|Aditya Birla SL Equity Hybrid '95 Fund(IDCW)-Direct Plan",
  'FUND_RANKS_CODES|ICICI Pru Equity & Debt Fund(G)',
  'MF_ER_TABLE|ICICI Pru Equity & Debt Fund(G)',
  'MF_ER_TABLE|ICICI Pru Equity & Debt Fund(G)-Direct Plan',
  'FUND_RANKS_CODES|Canara Rob Equity Hybrid Fund-Reg(G)',
  'MF_ER_TABLE|Canara Rob Equity Hybrid Fund(G)-Direct Plan',
  'MF_ER_TABLE|Canara Rob Equity Hybrid Fund-Reg(G)',
  'FUND_RANKS_CODES|ICICI Pru Regular Savings Fund-Reg(G)',
  'MF_ER_TABLE|ICICI Pru Regular Savings Fund(G)-Direct Plan',
  'MF_ER_TABLE|ICICI Pru Regular Savings Fund-Reg(G)',
]);
/** SHA-256 of the sorted, de-duplicated top-level names of every data/refdata block, when the scan was reviewed. */
const NAMES_BASIS = '00b22b61ae94f0bdde0fefddfba12a9dc63d29dc37c9ee542cb7a17c50678394';

describe('owner fund aliases: collision scan (every alias key against every reference name)', () => {
  test('no reference name outside the reviewed list shares an alias key and passes its guard', (t) => {
    const dir = path.join(ROOT, 'data/refdata');
    const found: string[] = [];
    const all = new Set<string>();
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as unknown;
      if (!j || typeof j !== 'object' || Array.isArray(j)) continue;
      const block = f.replace(/[.]json$/, '');
      for (const n of Object.keys(j)) {
        all.add(n);
        const a = ownerAliasOf(n, nameKey(n), table);
        if (a) found.push(`${block}|${n}`);
      }
    }
    const basis = crypto.createHash('sha256').update([...all].sort().join(String.fromCharCode(10))).digest('hex');
    const unreviewed = found.filter((x) => !REVIEWED_COLLISIONS.has(x));
    t.diagnostic(`names ${all.size}, basis ${basis}; collisions ${found.length} (reviewed ${found.length - unreviewed.length})`);
    for (const x of unreviewed) t.diagnostic(`UNREVIEWED collision: ${x}`);
    if (basis !== NAMES_BASIS) {
      t.diagnostic('REPORT ONLY: data/refdata names differ from the reviewed basis (a refresh); review any collision above');
      return;
    }
    assert.deepEqual(unreviewed, []);
  });
});

// covers: KI-325
// The owner's list is asked by the second normaliser's key when the legacy key has no line (the Moderator's ruling of
// 29 Nov 2026 on a measured plan; the owner approved the lines, PD-36, not this rule). Known answers: the owner's lines
// say which fund an old scheme name is; the same old name with its compound word spaced out is still that name. Before
// KI-325 two such spellings were matched by the name rules to ANOTHER fund (Kotak Multi Cap, Motilal Oswal Multi Cap),
// a third gave a blank. The same rule lets an old name with a "(Formerly ...)" bracket reach its line (all 21), and
// one written with two spaces inside its fund-house compound (lines 13 and 22). The measure of the plan is kept as a test: no fund-table name and no official AMFI name gains an alias match.
describe('KI-325: the second normaliser\'s key, only when the legacy key has no line', () => {
  const page = { ...NEW_BUILD_MATCHING, ownerAliases: table };
  const v2 = (s: string): string => normalizeV2(s).join(' ');
  /* as matchInstrumentDetail asks: the legacy key without the long form of IDCW, then (fallback) the second key */
  const lineOf = (name: string, fallback: boolean): number | undefined => ownerAliasOf(name, nameKey(withoutLongIdcw(name)), table, fallback ? v2(name) : undefined)?.line;
  const byLine = new Map([...table.byKey.values()].map((a) => [a.line, a] as const));
  const SPACED = [
    { line: 12, name: 'Kotak Standard Multi - Cap Fund' },
    { line: 13, name: 'Motilal Oswal Multi - Cap 35 Fund' },
    { line: 21, name: 'Navi Nifty Small - Cap 250 Momentum quality index fund' },
  ];

  test('known answers: an old name written "Multi - Cap" or "Small - Cap" takes its owner\'s line, in each plan; without the lines it does not', (t) => {
    for (const c of SPACED) {
      const a = byLine.get(c.line)!;
      /* CR-0021: the legacy normaliser now keeps one space between words, so the spaced hyphen compounds there too and
         the legacy key is the line's (before, only the second key was) */
      assert.equal(nameKey(c.name), a.key, `${c.name}: the legacy key is the line\'s`);
      assert.equal(v2(c.name), v2(a.oldName), `${c.name}: the second key is the old name\'s`);
      assert.equal(lineOf(c.name, false), c.line);
      assert.equal(lineOf(c.name, true), c.line);
      if (!REG.includes(a.regular) || !DIR.includes(a.direct)) { t.diagnostic(`REPORT ONLY: line ${c.line} target not in today\'s MF_PERF / MF_PERF_DIRECT`); continue; }
      assert.deepEqual(matchInstrumentDetail(c.name, '', REG, undefined, page), { key: a.regular, step: stepOf(c.line) }, c.name);
      assert.equal(matchInstrument(`${c.name} - Direct Plan`, '', DIR, undefined, page), a.direct, `${c.name}, Direct`);
      const alone = matchInstrument(c.name, '', REG, undefined, { ...NEW_BUILD_MATCHING });
      t.diagnostic(`${c.name}: the name rules alone give ${alone}; the owner\'s line ${c.line} gives ${a.regular}`);
      if (PINNED_LINES.has(c.line)) assert.equal(alone, a.regular, `${c.name}: the page's pin of line ${c.line} gives the fund (CR-0021)`);
      else assert.notEqual(alone, a.regular, `${c.name}: it is the line that gives the fund`);
    }
  });

  /* An old name written the ways the two normalisers read differently: a compound with spaces round its hyphen, a
     slash or an ampersand; two spaces between words; letters glued to or split from digits; a "(Formerly ...)",
     "(erstwhile ...)" or "(Earlier Known as ...)" bracket, closed or left open; "S&P BSE"; "Exchange Traded Fund".
     Not every form applies to every old name (none has "BSE" or "ETF" today). */
  const spellings = (old: string): string[] => {
    const s = new Set<string>();
    const lower = old.toLowerCase();
    for (const [joined, spaced] of [['multicap', 'Multi - Cap'], ['flexicap', 'Flexi - Cap'], ['midcap', 'Mid - Cap'], ['smallcap', 'Small - Cap'], ['largecap', 'Large - Cap']] as const) {
      for (const form of [joined, joined.replace('cap', ' cap'), joined.replace('cap', '-cap')]) {
        const i = lower.indexOf(form);
        if (i < 0) continue;
        for (const sep of [' - ', ' / ', ' & ', '  ']) s.add(old.slice(0, i) + spaced.replace(' - ', sep) + old.slice(i + form.length));
      }
    }
    s.add(old.replace(/ /g, '  '));
    s.add(`${old} (Earlier Known as Zeta Scheme)`);
    s.add(`${old} (Formerly Zeta Scheme`);
    s.add(`${old} (Formerly Known as Zeta Scheme)`);
    s.add(`${old} (erstwhile Zeta Scheme)`);
    s.add(old.replace(/([A-Za-z]) ([0-9])/g, '$1$2'));
    s.add(old.replace(/([A-Za-z])([0-9])/g, '$1 $2'));
    s.add(old.replace(/\bBSE\b/g, 'S&P BSE'));
    s.add(old.replace(/\bETF\b/g, 'Exchange Traded Fund'));
    s.delete(old);
    return [...s];
  };

  test('each of the 21 lines: its old name as written, and written these other ways, reaches its own line or none, never another line', (t) => {
    let tried = 0;
    let reached = 0;
    for (const a of table.byKey.values()) {
      assert.equal(lineOf(a.oldName, false), a.line, `line ${a.line} as written, by its legacy key`);
      assert.equal(lineOf(a.oldName, true), a.line, `line ${a.line} as written`);
      for (const s of spellings(a.oldName)) {
        tried += 1;
        const got = lineOf(s, true);
        assert.ok(got === undefined || got === a.line, `line ${a.line} "${s}" reached line ${String(got)}`);
        // a spelling whose brackets are nested or unbalanced (the open "(Formerly Zeta Scheme") is declined: no line
        if (v2(s) === v2(a.oldName) && flatBrackets(s)) { assert.equal(got, a.line, `line ${a.line} "${s}"`); reached += 1; }
        if (!flatBrackets(s) && nameKey(withoutLongIdcw(s)) !== a.key) assert.equal(got, undefined, `line ${a.line} "${s}": declined`);
      }
    }
    t.diagnostic(`${tried} spellings of the 21 old names; ${reached} have the old name\'s second key and reach its line`);
    assert.ok(tried >= 21 * 5 && reached >= 21 * 4, `${tried} tried, ${reached} reached`);
  });

  test('no fund-table name and no official AMFI name gains or changes an alias match (a later line that would capture a current fund fails here)', () => {
    const official = [
      ...(readJson('tests/parity/amfi-names.json') as { pairs: Array<{ amfiName: string }> }).pairs.map((p) => p.amfiName),
      ...(readJson('tests/parity/amfi-income-names.json') as { names: Array<{ amfiName: string }> }).names.map((n) => n.amfiName),
    ];
    assert.ok(official.length >= 1700 && REG.length + DIR.length > 3000);
    assert.deepEqual([...REG, ...DIR, ...official].filter((n) => lineOf(n, true) !== lineOf(n, false)), []);
    // a current fund whose second key is a line's must already have that line's legacy key (line 17's twin: guarded below)
    assert.deepEqual([...REG, ...DIR].filter((k) => table.byKeyV2.has(v2(k)) && !table.byKey.has(nameKey(k))), []);
    // through the matcher, in each plan's own table: every fund-table name resolves as it does without the second key
    const legacyOnly = { ...NEW_BUILD_MATCHING, ownerAliases: { ...table, byKeyV2: new Map() } };
    for (const [names, label] of [[REG, 'MF_PERF'], [DIR, 'MF_PERF_DIRECT']] as const) {
      assert.deepEqual(names.filter((n) => matchInstrument(n, '', names, undefined, page) !== matchInstrument(n, '', names, undefined, legacyOnly)), [], label);
    }
  });

  test('line 17\'s phrase guard under the second key: a Savings Fund name takes the Regular Savings line only when the phrase stands in the name itself, not in a former name', () => {
    const a = byLine.get(17)!;
    assert.equal(a.requiresPhrase, 'regular savings');
    // the two funds share a key under both normalisers; only the phrase tells them apart
    assert.equal(nameKey('ICICI Prudential Savings Fund'), a.key);
    assert.equal(v2('ICICI Prudential Savings Fund'), v2(a.oldName));
    for (const n of ['ICICI Prudential Savings Fund', 'ICICI Prudential Savings Fund (Formerly Known as Zeta Plan)', 'ICICI Prudential Savings Fund (erstwhile Flexible Income Plan) - Growth', 'ICICI Pru Savings Fund-Reg(G)']) {
      assert.equal(lineOf(n, true), undefined, n);
      assert.notEqual(matchInstrumentDetail(n, '', REG, undefined, page).step, 'owner-alias', n);
    }
    // the phrase inside the bracket the second key drops is not the name's own (the financial review's F-1): no line,
    // where reading the whole name would have given line 17's fund, another fund
    const FORMER = [
      'ICICI Prudential Savings Fund (Formerly Known as ICICI Prudential Regular Savings Fund)',
      'ICICI Prudential Savings Fund (erstwhile Regular Savings Plan)',
      'ICICI Prudential Savings Fund (Formerly Regular Savings Fund',
      // a bracket inside the bracket (the delta review's D-1): the former name is taken whole
      'ICICI Prudential Savings Fund (Formerly Known as ICICI Prudential MIP (25) Regular Savings Fund)',
      'ICICI Prudential Savings Fund (erstwhile MIP (25) (Regular Savings Plan)) - Growth',
    ];
    for (const n of FORMER) {
      assert.equal(v2(n), v2(a.oldName), n);
      assert.equal(lineOf(n, true), undefined, n);
      for (const [names, target] of [[REG, a.regular], [DIR, a.direct]] as const) {
        const d = matchInstrumentDetail(n, '', names, undefined, page);
        assert.notEqual(d.step, 'owner-alias', n);
        assert.notEqual(d.key, target, n);
      }
    }
    assert.equal(withoutFormerly('Zeta Fund (Formerly Known as Zeta MIP (25) Regular Savings Fund) - Growth').replace(/\s+/g, ' ').trim(), 'zeta fund - growth');
    assert.equal(withoutFormerly('Zeta Fund (Formerly Zeta (Old'), 'zeta fund  ');
    assert.equal(withoutFormerly('Zeta (India) Fund'), 'zeta (india) fund');
    // where the dropped bracket stands between the words of the phrase, the name itself carries the phrase: line 17
    assert.equal(lineOf('ICICI Prudential Regular (Formerly Known as MIP 25) Savings Fund', true), 17);
    // the name with the phrase reaches the line, also where only the second key finds it
    for (const n of [a.oldName, `${a.oldName} (Formerly Known as Zeta Plan)`]) assert.equal(lineOf(n, true), 17, n);
    assert.equal(lineOf(`${a.oldName} (Formerly Known as Zeta Plan)`, false), undefined, 'the legacy key alone does not find it');
  });

  test('the parser refuses two lines that share one second-normaliser key; today\'s file has 22 distinct ones', () => {
    const line = (n: number, oldName: string, to: string): Record<string, unknown> => ({ line: n, oldName, key: nameKey(oldName), regular: `${to} Fund-Reg(G)`, direct: `${to} Fund(G)-Direct Plan`, evidence: ['https://example.org/notice'] });
    /* CR-0021: "Multi - Cap" and "Multicap" now share the legacy key too; a former-name bracket still differs there only */
    const A1 = 'Zeta Equity Fund', A2 = 'Zeta Equity Fund (Formerly Zeta Growth Fund)';
    assert.notEqual(nameKey(A1), nameKey(A2));
    assert.equal(v2(A1), v2(A2));
    const two = { table: 'fund-aliases', decision: 'PD-36', approved: '2026-11-25', aliases: [line(1, A1, 'Zeta A'), line(2, A2, 'Zeta B')] };
    assert.throws(() => parseOwnerAliases(two), /lines 1 and 2 share the second-normaliser key/);
    assert.equal(table.byKeyV2.size, 22);
    assert.equal(table.byKey.size, 22);
  });

  test('the legacy path is untouched: without options (as the tax engine calls the matcher) the owner\'s list is not asked; with the legacy normaliser there is no second key', () => {
    for (const c of SPACED) {
      assert.notEqual(matchInstrumentDetail(c.name, '', REG).step, 'owner-alias', c.name);   /* a pinned line (18, 21) answers by its pin */
      /* CR-0021: with the lines, the legacy key now reaches the line by itself (one space between words) */
      assert.equal(matchInstrumentDetail(c.name, '', REG, undefined, { ownerAliases: table }).step, stepOf(c.line), `${c.name}, the lines with the legacy normaliser`);
      assert.equal(ownerAliasOf(c.name, nameKey(c.name), table)?.line, c.line);
    }
  });

  /* Known answers worked by hand (the financial delta review's N-2):
     - "Aditya Birla SL (Formerly Known as ABSL (India) Frontline) Equity Fund": no legacy line. The second key drops the
       former-name bracket only to its first closing bracket, so it reads "aditya birla sl frontline equity fund", line
       8's old name (Aditya Birla SL Large Cap Fund): another fund. The brackets are nested, so the second key is not
       asked: no line, and the name gets the legacy key's answer alone, as on main: unmatched in MF_PERF and in
       MF_PERF_DIRECT (never line 8's fund).
     - The same name with the inner bracket taken out: flat brackets, second key "aditya birla sl equity fund", line 9
       (Aditya Birla SL Flexi Cap Fund), as before.
     - "Aditya Birla SL Equity Fund (Formerly Known as ABSL Frontline": the bracket is never closed; declined, unmatched.
     - "Kotak Standard Multi - Cap Fund" and "Motilal Oswal Multi - Cap 35 Fund": flat, lines 12 and 13 as before. */
  test('the second key is not asked for a name whose brackets are nested or unbalanced: it keeps the legacy key\'s answer (N-2)', () => {
    const legacyOnly = { ...NEW_BUILD_MATCHING, ownerAliases: { ...table, byKeyV2: new Map() } };
    const l8 = byLine.get(8)!;
    const NESTED = 'Aditya Birla SL (Formerly Known as ABSL (India) Frontline) Equity Fund';
    assert.equal(v2(NESTED), v2(l8.oldName), 'the second key reads words of the former name');
    assert.equal(flatBrackets(NESTED), false);
    assert.equal(lineOf(NESTED, true), undefined);
    for (const [names, label] of [[REG, 'MF_PERF'], [DIR, 'MF_PERF_DIRECT']] as const) {
      const d = matchInstrumentDetail(NESTED, '', names, undefined, page);
      assert.deepEqual(d, matchInstrumentDetail(NESTED, '', names, undefined, legacyOnly), `${label}: the legacy key's answer`);
      assert.equal(d.key ?? undefined, undefined, `${label}: unmatched, as on main`);
    }
    const FLAT = 'Aditya Birla SL (Formerly Known as ABSL India Frontline) Equity Fund';
    assert.equal(flatBrackets(FLAT), true);
    assert.equal(lineOf(FLAT, true), 9);
    const OPEN = 'Aditya Birla SL Equity Fund (Formerly Known as ABSL Frontline';
    assert.equal(v2(OPEN), v2(byLine.get(9)!.oldName));
    assert.equal(lineOf(OPEN, true), undefined, 'an unclosed bracket: declined');
    for (const n of ['Zeta ) Fund (', 'Zeta (A) (B) Fund', 'Zeta ((A)) Fund', 'Zeta (A Fund', 'Zeta A) Fund']) assert.equal(flatBrackets(n), n === 'Zeta (A) (B) Fund', n);
    for (const c of SPACED.slice(0, 2)) assert.equal(lineOf(c.name, true), c.line, c.name);
  });

  /* Known answers worked by hand (the financial delta review of the decline rule, F-1: crossed bracket kinds). In
     "Aditya Birla SL (Formerly Known as ABSL [India) Frontline] Equity Fund" the round brackets alone are flat, but the
     second key drops "(formerly known as absl [india)" and reads "frontline": line 8's old name, another fund. Every
     bracket kind now counts as one, and each must be closed by its own kind: the name is crossed, so declined, and it
     gets the legacy key's answer, as on main (unmatched). The same for each variant below; flat brackets of any kind
     still let a single "(Formerly ...)" bracket reach its line, and "Multi - Cap" still reaches lines 12 and 13. */
  test('every bracket kind counts: a name with nested, crossed or mismatched brackets of any kind keeps the legacy key\'s answer (F-1)', () => {
    const legacyOnly = { ...NEW_BUILD_MATCHING, ownerAliases: { ...table, byKeyV2: new Map() } };
    const fw = (c: number): string => String.fromCharCode(c);
    const DECLINED = [
      'Aditya Birla SL (Formerly Known as ABSL [India) Frontline] Equity Fund',
      'Aditya Birla SL (Formerly Known as ABSL {India) Frontline} Equity Fund',
      'Aditya Birla SL (Formerly Known as ABSL <India) Frontline> Equity Fund',
      'Aditya Birla SL [Formerly Known as ABSL [India] Frontline] Equity Fund',
      'Aditya Birla SL {Formerly Known as ABSL {India} Frontline} Equity Fund',
      'Aditya Birla SL (Formerly Known as ABSL [India] Frontline) Equity Fund',
      'Aditya Birla SL (Formerly Known as ABSL India Frontline] Equity Fund',
      'Aditya Birla SL [Formerly Known as ABSL India Frontline) Equity Fund',
      `Aditya Birla SL (Formerly Known as ABSL ${fw(0xff3b)}India) Frontline${fw(0xff3d)} Equity Fund`,
      `Aditya Birla SL ${fw(0xff08)}Formerly Known as ABSL (India) Frontline${fw(0xff09)} Equity Fund`,
      `Aditya Birla SL (Formerly Known as ABSL India Frontline${fw(0xff09)} Equity Fund`,
      `Aditya Birla SL (Formerly Known as ABSL ${fw(0x300c)}India) Frontline${fw(0x300d)} Equity Fund`,
      'ICICI Prudential Savings Fund (Formerly Known as ICICI Prudential MIP [25) Regular Savings Fund]',
    ];
    for (const n of DECLINED) {
      assert.equal(flatBrackets(n), false, n);
      assert.equal(lineOf(n, true), undefined, n);
      for (const names of [REG, DIR]) assert.deepEqual(matchInstrumentDetail(n, '', names, undefined, page), matchInstrumentDetail(n, '', names, undefined, legacyOnly), n);
    }
    assert.equal(v2(DECLINED[0]), v2(byLine.get(8)!.oldName), 'the crossed name reads line 8\'s old name');
    assert.equal(matchInstrumentDetail(DECLINED[0], '', REG, undefined, page).key ?? undefined, undefined, 'unmatched, as on main');
    // flat brackets of any kind, each closed by its own kind
    for (const n of ['Zeta [A] (B) {C} <D> Fund', `Zeta ${fw(0xff08)}A${fw(0xff09)} [B] Fund`]) assert.equal(flatBrackets(n), true, n);
    assert.equal(lineOf('Aditya Birla SL (Formerly Known as ABSL India Frontline) Equity Fund', true), 9);
    assert.equal(lineOf('Kotak Standard Multi - Cap Fund [Growth]', true), 12);
    for (const c of SPACED.slice(0, 2)) assert.equal(lineOf(c.name, true), c.line, c.name);
  });

  test('an empty second key: the parser refuses the line, and the lookup never asks with one (N-3)', () => {
    const bare = '(Formerly Known as Zeta Fund)';
    assert.equal(v2(bare), '');
    assert.throws(() => parseOwnerAliases(one({ oldName: bare, key: nameKey(bare) })), /line 1 old name has an empty second-normaliser key/);
    // a table built past the parser, with a line under the empty second key: names with no word of their own find nothing
    const forged: OwnerAliasTable = { ...table, byKeyV2: new Map([['', byLine.get(12)!]]) };
    for (const n of ['', '-', 'Regular Plan - Growth Option', bare]) {
      assert.equal(v2(n), '', n);
      assert.equal(ownerAliasOf(n, nameKey(withoutLongIdcw(n)), forged, v2(n)), undefined, `"${n}"`);
    }
  });

  test('the order of the two keys: the legacy key first; the second only when the legacy key finds no line (Gate B N1)', () => {
    /* line 1's legacy key is "omega s p bse 100 fund" (the word "regular" is dropped); line 2's second key is
       "omega bse 100 fund". "Omega S&P BSE 100 Fund" has line 1's legacy key and line 2's second key. */
    const line = (n: number, oldName: string, to: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ line: n, oldName, key: nameKey(oldName), regular: `${to} Fund-Reg(G)`, direct: `${to} Fund(G)-Direct Plan`, evidence: ['https://example.org/notice'], ...extra });
    const t2 = parseOwnerAliases({ table: 'fund-aliases', decision: 'PD-36', approved: '2026-11-25', aliases: [line(1, 'Omega Regular S P BSE 100 Fund', 'Omega A', { requiresPhrase: 'regular s p' }), line(2, 'Omega BSE 100 Fund', 'Omega B')] });
    const ask = (n: string): number | undefined => ownerAliasOf(n, nameKey(withoutLongIdcw(n)), t2, v2(n))?.line;
    for (const n of ['Omega Regular S&P BSE 100 Fund', 'Omega S&P BSE 100 Fund']) {
      assert.equal(nameKey(n), 'omega s p bse 100 fund', n);
      assert.equal(v2(n), 'omega bse 100 fund', n);
    }
    assert.equal(ask('Omega Regular S&P BSE 100 Fund'), 1, 'both keys find a line: the legacy key\'s line');
    assert.equal(ask('Omega S&P BSE 100 Fund'), undefined, 'the legacy line\'s guard refuses: the second key is not asked');
    assert.equal(ownerAliasOf('Omega S&P BSE 100 Fund', 'no line', t2, 'omega bse 100 fund')?.line, 2, 'no legacy line: the second key');
  });
});
