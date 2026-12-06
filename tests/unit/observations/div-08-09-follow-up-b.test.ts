// covers: M5b E-131 Q-30 D-039
// W-64b (Gate B on 8c816e3: financial L1, L2, L4; code F1, F2, F3). The rule: every reason printed on a card is TRUE for every row it is
// printed for, and names the piece that is actually missing.
//   L1 (a) a category whose benchmark IS documented but has no index-fund proxy here: the reason says so; a MISSING INPUT (NOT AVAILABLE),
//      counted among the funds the rule should judge; (b) Multi Cap: two documented benchmarks, so not compared with a single index; the
//      rule does not apply. "no documented index" only where the documents give none.
//   L2 names are ordered by the fund's HOLDING market value in the scope (with or without a look-through record); ties by name.
//   L4 a single fund with no record: DIV-09 is not applicable (no sleeve of two).
//   F1 at most 6 reasons per list (largest first), then "and R other reasons (K funds)"; five names inside a DIV-09 sleeve's list too;
//      every printed name cut at 120 characters with "...". Counts still add up.
//   F2 the list does not depend on the order the rows come in.
//   F3 no export reads an observation's fills / card_notes or serialises a whole observation, composition or view-model (importing the view-model is allowed).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { bookRow, committedLookthroughContext, committedLookthroughSources, committedRatingMap } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { CATEGORY_NOT_KNOWN, proxiesOf } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { compositionFor, indexStateOf, observationsVM } from '../../../app/src/views/observations-vm.ts';
import { type CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { isInRuleScope, NAME_MAX_CHARS, notJudgedGroups, notJudgedList, notJudgedWhy, REASON_GROUPS_MAX, ruleDoesNotApply } from '../../../app/src/observations/adapter.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const src = committedLookthroughSources();
const proxies = proxiesOf({ EQUITY_ANALYTICS: src.EQUITY_ANALYTICS, MF_PERF: src.MF_PERF, STOCK_RET: src.STOCK_RET, asOn: src.asOn.EQUITY_ANALYTICS });

type Row = { name: string; cat: string; client?: string; dist?: string; mvCr?: number };
function run(rows: Row[]) {
  const book = rows.map((r, i) => bookRow({ name: r.name, asset: 'Equity', client: r.client ?? 'Sample Client A', dist: r.dist ?? 'North', amc: 'X', cat: r.cat, folio: `F${i}`, mv: (r.mvCr ?? 1) * CR }));
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'b.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  if (!isLoaded(loaded)) throw new Error('the synthetic book did not load');
  const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
  const review = { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings };
  const lt = lookthroughForReview(review, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const ix = indexStateOf(proxies, holdings);
  return lt.scopes.map((sc) => {
    const comp = compositionFor({ result: lt, error: null }, sc.basis.key, 'RO', '2026-09-30', undefined, ix).composition;
    return { label: sc.basis.label, kind: sc.basis.scope.kind, comp, vm: observationsVM(comp, {}) };
  });
}
type Scope = ReturnType<typeof run>[number];
const nf = (s: Scope, id: string) => s.vm.notFired.find((x) => x.ruleId === id);
const missingOf = (s: Scope, id: string) => { const r = s.comp.notFired.find((x) => x.ruleId === id); return r && r.kind === 'not-evaluated' ? r.missing : []; };
const noteOf = (s: Scope, id: string): string | undefined => s.vm.groups.flatMap((g) => g.items).filter((c) => c.ruleId === id).flatMap((c) => c.statusNotes).find((n) => n.startsWith(`${id} on this scope:`));
const BANDHAN = 'Bandhan Large Cap Fund-Reg(G)';

describe('W-64b L1: the no-index reasons are true for each case', () => {
  test('(a) "Equity PMS" (benchmark documented, no index-fund proxy here): says so, NOT AVAILABLE, counted as not compared', () => {
    for (const s of run([{ name: 'Sample Papa Equity Portfolio', cat: 'Equity PMS' }])) {
      const m = missingOf(s, 'DIV-08');
      assert.ok(m.length > 0 && m.every((x) => x.status === STATUS.NOT_AVAILABLE), `${s.label}: ${JSON.stringify(m)}`);
      assert.match(m[0]!.reason, /Sample Papa Equity Portfolio: its category's documented benchmark, BSE 500 TRI, has no index-fund proxy available here, so it is not compared \("Equity PMS"\)/);
      assert.doesNotMatch(m[0]!.reason, /no documented index|not an equity scheme/);
      assert.equal(nf(s, 'DIV-08')!.outcome, 'not evaluated');
    }
    const withJudged = run([{ name: BANDHAN, cat: 'Large Cap Fund' }, { name: 'Sample Papa Equity Portfolio', cat: 'Equity PMS' }]).find((s) => s.kind === 'family')!;
    assert.match(noteOf(withJudged, 'DIV-08') ?? nf(withJudged, 'DIV-08')!.line, /tested on 1 of 2 active equity funds; not compared: Sample Papa Equity Portfolio: its category's documented benchmark/);
  });

  test('(b) Multi Cap: two documented benchmarks, not compared with a single index; NOT APPLICABLE', () => {
    for (const s of run([{ name: 'Sample Quebec Multi Cap Fund-Reg(G)', cat: 'Multi Cap Fund' }])) {
      const line = nf(s, 'DIV-08')!;
      assert.equal(line.outcome, 'not applicable', `${s.label}: ${line.line}`);
      assert.match(line.line, /^DIV-08, not applicable: .*Sample Quebec Multi Cap Fund-Reg\(G\): two documented benchmarks for its category, so not compared with a single index \(the reference tables name different indexes for "Multi Cap Fund": /);
      assert.doesNotMatch(line.line, /no documented index/);
    }
  });

  test('the classification of the three cases', () => {
    const base = { key: 'k', label: 'L', kind: 'fund', funds: 1, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null } as const;
    const pms: CategoryRow = { ...base, category: 'Equity PMS', why: 'not an equity scheme with an index of its own (no category index: the documented benchmark of "Equity PMS", BSE 500 TRI, is not one of the proxied indexes)' };
    const multi: CategoryRow = { ...base, category: 'Multi Cap Fund', why: 'not an equity scheme with an index of its own (no category index: the reference tables name different indexes for "Multi Cap Fund": A; B)' };
    const none: CategoryRow = { ...base, category: 'Listed AIF', why: 'not an equity scheme with an index of its own (no category index: no benchmark is documented for "Listed AIF")' };
    assert.deepEqual([pms, multi, none].map(ruleDoesNotApply), [false, true, true]);
    assert.deepEqual([pms, multi, none].map(isInRuleScope), [true, false, false]);
    assert.equal(notJudgedWhy(pms), 'its category\'s documented benchmark, BSE 500 TRI, has no index-fund proxy available here, so it is not compared ("Equity PMS")');
    assert.equal(notJudgedWhy(multi), 'two documented benchmarks for its category, so not compared with a single index (the reference tables name different indexes for "Multi Cap Fund": A; B)');
    assert.equal(notJudgedWhy(none), 'no documented index for its category (no benchmark is documented for "Listed AIF")');
  });
});

describe('W-64b L2: names in order of the fund\'s holding value in the scope, with or without a look-through record', () => {
  // seven Large Cap funds without a look-through record (synthetic), values 1 to 7 Cr, plus Bandhan (judged), on client A, adviser North
  const values = [3, 7, 1, 5, 6, 2, 4];
  const rows: Row[] = [{ name: BANDHAN, cat: 'Large Cap Fund' }, ...values.map((v, i) => ({ name: `Sample Lima ${String.fromCharCode(65 + i)} Large Cap Fund-Reg(G)`, cat: 'Large Cap Fund', mvCr: v }))];
  const scopes = run(rows);
  for (const kind of ['family', 'client', 'advisor']) {
    test(`${kind}: the five largest by holding value (7, 6, 5, 4, 3 Cr) are named, then "and 2 more"`, () => {
      const s = scopes.find((x) => x.kind === kind && noteOf(x, 'DIV-08') !== undefined) ?? scopes.find((x) => x.kind === kind)!;
      const text = noteOf(s, 'DIV-08') ?? nf(s, 'DIV-08')!.line;
      assert.match(text, /7 funds: no look-through record for this fund \(Sample Lima B Large Cap Fund-Reg\(G\), Sample Lima E Large Cap Fund-Reg\(G\), Sample Lima D Large Cap Fund-Reg\(G\), Sample Lima G Large Cap Fund-Reg\(G\), Sample Lima A Large Cap Fund-Reg\(G\) and 2 more\)/, `${s.label}: ${text}`);
    });
  }
  test('a row with no value at all goes last; ties by name', () => {
    const r = (label: string, marketValue?: number): CategoryRow => ({ key: label, label, kind: 'fund', funds: 1, category: null, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null, why: CATEGORY_NOT_KNOWN, ...(marketValue === undefined ? {} : { marketValue }) });
    assert.deepEqual(notJudgedGroups([r('C'), r('B', 2), r('A', 2), r('D', 9)])[0]!.names, ['D', 'A', 'B', 'C']);
  });
});

describe('W-64b L4: a single fund with no record: DIV-09 is not applicable', () => {
  test('every scope', () => {
    for (const s of run([{ name: 'Sample Lima Large Cap Fund-Reg(G)', cat: 'Large Cap Fund' }])) {
      assert.equal(nf(s, 'DIV-09')!.line, 'DIV-09, not applicable: no category sleeve of two or more active funds in the scope', s.label);
      assert.equal(nf(s, 'DIV-08')!.outcome, 'not evaluated', 'DIV-08 still names the missing record');
    }
  });
});

const uRow = (label: string, why: string, marketValue?: number): CategoryRow => ({ key: label, label, kind: 'fund', funds: 1, category: null, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null, why, ...(marketValue === undefined ? {} : { marketValue }) });

describe('W-64b F1: the whole list is bounded; counts add up', () => {
  test('400 reasons of one fund each: 6 printed (largest first), then "and 394 other reasons (394 funds)"', () => {
    const rows = Array.from({ length: 400 }, (_, i) => uRow(`Sample ${String(i).padStart(3, '0')} ${'x'.repeat(2000)}`, `reason ${String(i).padStart(3, '0')} ${'y'.repeat(2000)}`));
    const text = notJudgedList(rows);
    assert.equal(REASON_GROUPS_MAX, 6);
    assert.match(text, /; and 394 other reasons \(394 funds\)$/);
    assert.equal(text.split('; ').length, 7);
    const groups = notJudgedGroups(rows);
    assert.equal(groups.slice(0, 6).reduce((t, g) => t + g.count, 0) + groups.slice(6).reduce((t, g) => t + g.count, 0), 400, 'printed + folded = M - N');
    assert.ok(text.length < 7000, `${text.length} characters`);
  });
  test('the worst case: 6 groups of 6 funds, every name and reason 2,000 characters: 9,826 characters', () => {
    const rows = Array.from({ length: 7 * 6 }, (_, i) => uRow(`Fund ${i} ${'n'.repeat(2000)}`, `reason ${i % 7} ${'r'.repeat(2000)}`, i));
    const text = notJudgedList(rows);
    assert.equal(text.length, 9826);
    assert.match(text, /and 1 other reason \(6 funds\)$/);
  });
  test('a name over 120 characters is cut with "..."', () => {
    const long = `Sample ${'z'.repeat(200)}`;
    const text = notJudgedList([uRow(long, 'r1')]);
    assert.equal(text, `${long.slice(0, NAME_MAX_CHARS - 3)}...: r1`);
  });
  test('DIV-09: a sleeve of 40 funds none with a record: its reason names five, the largest first, then "and 35 more"', () => {
    const rows: Row[] = Array.from({ length: 40 }, (_, i) => ({ name: `Sample Mike ${String(i).padStart(2, '0')} Large Cap Fund-Reg(G)`, cat: 'Large Cap Fund', mvCr: i + 1 }));
    const fam = run(rows).find((s) => s.kind === 'family')!;
    const why = missingOf(fam, 'DIV-09')[0]!.reason;
    assert.match(why, /0 of the 40 funds held in the sleeve have a figure of their own: Sample Mike 39 Large Cap Fund-Reg\(G\) \(no look-through record for this fund\), Sample Mike 38 [^;]* and 35 more/, why);
    assert.ok(why.length < 1000, `${why.length}`);
  });
  test('DIV-09: Bandhan (100 Cr) and 7 funds without a record: the sleeve\'s reason names five, then "and 2 more"', () => {
    const rows: Row[] = [{ name: BANDHAN, cat: 'Large Cap Fund', mvCr: 100 }, ...Array.from({ length: 7 }, (_, i) => ({ name: `Sample Mike ${i} Large Cap Fund-Reg(G)`, cat: 'Large Cap Fund', mvCr: (i + 1) / 10 }))];
    const fam = run(rows).find((s) => s.kind === 'family')!;
    const why = missingOf(fam, 'DIV-09')[0]?.reason ?? nf(fam, 'DIV-09')!.line;
    assert.match(why, /1 of the 8 funds held in the sleeve have a figure of their own; without one: Sample Mike 6 Large Cap Fund-Reg\(G\) \(no look-through record for this fund\), Sample Mike 5 [^;]* and 2 more/, why);
  });
});

describe('W-64b F2: the list does not depend on the row order', () => {
  test('21 shuffles give one list', () => {
    const rows = [uRow('A', 'r1', 1), uRow('B', 'r2', 2), uRow('C', 'r1', 2), uRow('D', 'r3'), uRow('E', 'r2', 2), uRow('F', 'r1', 5), uRow('G', 'r4', 1)];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = new Set<string>();
    for (let k = 0; k < 21; k++) out.add(notJudgedList([...rows].sort(() => rnd() - 0.5)));
    assert.equal(out.size, 1, [...out].join('\n'));
    assert.equal([...out][0], '3 funds: r1 (F, C, A); 2 funds: r2 (B, E); D: r3; G: r4');
  });
});

describe('W-64b F3: no export reads an observation internal field or serialises a whole observation, card or composition', () => {
  // The default markers (category index, proxy fund, wording) live in Observation.fills.card_notes (CARD_NOTES_FILL) and are card-only
  // lines (review item L2). An export may import the observations view-model (slides that print the observations must), but it must
  // never read `fills` / `card_notes` / CARD_NOTES_FILL and never serialise a whole observation, card, composition or view-model.
  // A source scan cannot catch every alias (a renamed variable, a spread, a helper that stringifies for the caller): it is a tripwire.
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
  const exportFiles = (): string[] => files('app/src/exports').filter((x) => /\.(ts|tsx|mjs|js)$/.test(x));
  const READS_FILLS: Array<[RegExp, string]> = [
    [/\.\s*fills\b/, 'property access .fills (also ?.fills)'],
    [/(?<!\b[A-Z]\w*)\[\s*['"`]fills['"`]\s*\]/, "bracket access ['fills'] (a type index such as Result['fills'] is not a read)"],
    [/\{[^{}]*\bfills\b[^{}]*\}\s*=/, 'destructuring { fills }'],
    [/\bcard_notes\b/, 'card_notes'],
    [/\bCARD_NOTES_FILL\b/, 'CARD_NOTES_FILL'],
  ];
  const STRINGIFIES = /JSON\.stringify\([^)]*\b(obs\w*|observation\w*|composition\w*|cards?|card\w*|vm\w*)\b/i;
  test('no export file reads .fills, card_notes or CARD_NOTES_FILL', () => {
    for (const f of exportFiles()) {
      const t = readFileSync(f, 'utf8');
      for (const [re, what] of READS_FILLS) assert.doesNotMatch(t, re, `${f} reads an observation internal field (${what})`);
    }
  });
  test('no export file passes an observation, card, composition or view-model to JSON.stringify', () => {
    for (const f of exportFiles()) assert.doesNotMatch(readFileSync(f, 'utf8'), STRINGIFIES, `${f} serialises an observation`);
  });
  test('the scan itself bites: each pattern matches a sample read, and an import of the view-model passes', () => {
    for (const bad of ['x.fills', 'x?.fills', "x['fills']", 'const { fills } = o;', 'const { a, fills } = o;', "o.fills?.['card_notes']", 'CARD_NOTES_FILL'])
      assert.ok(READS_FILLS.some(([re]) => re.test(bad)), bad);
    for (const bad of ['JSON.stringify(obs)', 'JSON.stringify(composition)', 'JSON.stringify(card, null, 2)', 'JSON.stringify(cards)', 'JSON.stringify(vm)', 'JSON.stringify(observationsVM)'])
      assert.match(bad, STRINGIFIES, bad);
    for (const ok of ["import { observationsVM } from '../../views/observations-vm.ts';", 'const filled = 1;', 'JSON.stringify(rows)'])
      assert.ok(!READS_FILLS.some(([re]) => re.test(ok)) && !STRINGIFIES.test(ok), ok);
  });
});
