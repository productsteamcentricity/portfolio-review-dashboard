// covers: M5b E-131 Q-30 D-039
// W-64 (follow-ups of the Gate B passes on bd94630, V-57c K1 to K3 and V-58c L2): one rule decides every case: every clause on a
// card states an ENGINE figure under its true name; every fund the rule should judge is either compared or accounted for by name
// or by a counted group with its reason; nothing is guessed.
//   K1 the "not compared" lists are grouped BY REASON: a reason with more than five funds prints its count, five names (largest
//      market value first; ties by name) and "and K more", K exact; the group counts add to M - N. A list where every reason has
//      five or fewer is unchanged (every fund named, in row order).
//   K2 DIV-08 / DIV-09 carry NOT APPLICABLE when the data is there and the rule does not apply ("not applicable: <reason>" on the
//      screen); NOT AVAILABLE stays for a missing input; every other rule's not-evaluated line keeps its format.
//   K3 an equity holding whose category has no documented index (an equity PMS / AIF too) is not called "not an equity scheme".
//   L2 nothing in the export entry points serialises Observation.fills; a card's text is a string.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { bookRow, committedLookthroughContext, committedLookthroughSources, committedRatingMap, sweepBook } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { fixtureById } from '../../helpers/node-wiring.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { CATEGORY_NOT_KNOWN, NOT_EQUITY_WITH_INDEX, proxiesOf } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { compositionFor, indexStateOf, observationsVM } from '../../../app/src/views/observations-vm.ts';
import { div08OutcomeNote, type CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { div09OutcomeNote } from '../../../app/src/observations/rules/div-09.ts';
import { isInRuleScope, NAMES_PER_REASON, NO_DOCUMENTED_INDEX, notJudgedGroups, notJudgedList, notJudgedWhy, ruleDoesNotApply } from '../../../app/src/observations/adapter.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { Composition } from '../../../app/src/observations/compose.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const src = committedLookthroughSources();
const proxies = proxiesOf({ EQUITY_ANALYTICS: src.EQUITY_ANALYTICS, MF_PERF: src.MF_PERF, STOCK_RET: src.STOCK_RET, asOn: src.asOn.EQUITY_ANALYTICS });

function run(bytes: Uint8Array) {
  const loaded = loadBaseFile(bytes, 'b.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  if (!isLoaded(loaded)) throw new Error('the book did not load');
  const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
  const review = { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings };
  const lt = lookthroughForReview(review, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const ix = indexStateOf(proxies, holdings);
  return lt.scopes.map((sc) => {
    const comp = compositionFor({ result: lt, error: null }, sc.basis.key, 'RO', '2026-09-30', undefined, ix).composition;
    return { label: sc.basis.label, kind: sc.basis.scope.kind, comp, vm: observationsVM(comp, {}) };
  });
}
const book = (rows: Array<[name: string, cat: string]>) => bookBytes(xlsx, rows.map(([name, cat], i) => bookRow({ name, asset: 'Equity', client: 'Sample Client A', dist: 'North', amc: 'X', cat, folio: `F${i}`, mv: 1 * CR })));
type Scope = ReturnType<typeof run>[number];
const divNote = (s: Scope, id: string): string | undefined => s.vm.groups.flatMap((g) => g.items).filter((c) => c.ruleId === id).flatMap((c) => c.statusNotes).find((n) => n.startsWith(`${id} on this scope:`));

const UNKNOWN = `${CATEGORY_NOT_KNOWN}: its holdings give no category, or different ones`;
const row = (label: string, o: Partial<CategoryRow> = {}): CategoryRow => ({
  key: `k|${label}`, label, kind: 'fund', funds: 1, category: null, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null, why: UNKNOWN, ...o,
});
const judged = (label: string): CategoryRow => row(label, { category: 'Large Cap Fund', index: 'Nifty 100', proxyFund: 'P', proxyAsOn: '2026-09-30', activeShare: 50, overlap: 50, why: undefined });

describe('W-64 K1: the not-compared list is grouped by reason, five names each, every fund counted', () => {
  test('82 funds of one reason and one judged: "tested on 1 of 83", the count, five names and "and 77 more"; counts add to M - N', () => {
    const unknown = Array.from({ length: 82 }, (_, i) => row(`Sample Fund ${String(i).padStart(2, '0')}`, { marketValue: i % 10 }));
    const rows = [judged('Sample Judged Large Cap'), ...unknown];
    const note = div08OutcomeNote(rows, true)!;
    assert.match(note, /^tested on 1 of 83 active equity funds; not compared: 82 funds: category not known: its holdings give no category, or different ones \(/);
    assert.match(note, / and 77 more\)$/);
    // largest market value first (9), ties by name: 09, 19, 29, 39, 49
    assert.ok(note.includes('(Sample Fund 09, Sample Fund 19, Sample Fund 29, Sample Fund 39, Sample Fund 49 and 77 more)'), note);
    const inScope = rows.filter(isInRuleScope);
    const tested = inScope.filter((r) => notJudgedWhy(r) === null).length;
    const groups = notJudgedGroups(inScope);
    assert.equal(groups.reduce((t, g) => t + g.count, 0), inScope.length - tested, 'the group counts add to M - N');
    assert.ok(note.length < 400, `${note.length} characters`);
  });

  test('a fund without a market value is named after those with one; ties by name', () => {
    const rows = ['E', 'D', 'C', 'B', 'A', 'F'].map((l, i) => row(l, i < 2 ? {} : { marketValue: 1 }));
    assert.deepEqual(notJudgedGroups(rows)[0]!.names, ['A', 'B', 'C', 'F', 'D', 'E']);
  });

  test('W-64b F1/F2: the largest reason first; a reason of one fund as "name: reason", of more as "K funds: reason (names)"', () => {
    const rows = [row('Z One'), row('A Two', { equityScheme: false, why: `${NOT_EQUITY_WITH_INDEX} (x)` }), row('M Three')];
    assert.equal(notJudgedList(rows), `2 funds: ${UNKNOWN} (M Three, Z One); A Two: ${NOT_EQUITY_WITH_INDEX} (x)`);
    assert.equal(NAMES_PER_REASON, 5);
  });

  test('DIV-09: sleeves are grouped the same way and counted as sleeves', () => {
    const sleeves = Array.from({ length: 7 }, (_, i) => row(`Sleeve ${i}`, { kind: 'sleeve', funds: 2, category: `Cat ${i}`, equityScheme: false, why: 'not an equity scheme with an index of its own (h)' }));
    const note = div09OutcomeNote(sleeves)!;
    assert.equal(note, 'tested on 0 of 7 sleeves of two or more active funds; not compared: 7 sleeves: not an equity scheme with an index of its own (h) (Sleeve 0, Sleeve 1, Sleeve 2, Sleeve 3, Sleeve 4 and 2 more)');
  });

  const sweep = sweepBook();
  const extra = bookRow({ name: 'Bandhan Large Cap Fund-Reg(G)', asset: 'Equity', client: sweep[0]!.client, dist: sweep[0]!.dist, amc: 'X', cat: 'Large Cap Funds', folio: 'ZZ', mv: 1e7 });
  const scopes = run(bookBytes(xlsx, [...sweep, extra]));
  // The sweep book samples the committed look-through blocks by rule (tests/helpers/lookthrough.ts sweepBook), so its counts
  // are facts of the month's data: October 2026 gave 83 / 31 / 43 active equity funds (family / client B / adviser),
  // November 2026 (129 sampled equity schemes of a larger EQUITY_ANALYTICS, against 128, mostly other names) gives 84 / 32 / 40.
  test('the sweep book plus one judged fund: the family DIV-08 note names 5 of the 83 and says "and 78 more"', () => {
    const fam = scopes.find((s) => s.kind === 'family')!;
    const note = divNote(fam, 'DIV-08')!;
    assert.match(note, /tested on 1 of 84 active equity funds; not compared: 83 funds: category not known: its holdings give no category, or different ones \((?:[^,]+, ){4}[^,]+ and 78 more\); outside this rule: /);
    assert.ok(note.length < 1000, `${note.length} characters (9,616 before)`);
  });
  test('the sweep book: client B "31 funds ... and 26 more" (4,204 characters before), the adviser "39 funds ... and 34 more" (5,426 before)', () => {
    const b = divNote(scopes.find((s) => s.label === 'Sample Client B')!, 'DIV-08')!;
    assert.match(b, /tested on 1 of 32 active equity funds; not compared: 31 funds: category not known: [^;]+ and 26 more\)/);
    const adv = divNote(scopes.find((s) => s.kind === 'advisor' && divNote(s, 'DIV-08') !== undefined)!, 'DIV-08')!;
    assert.match(adv, /tested on 1 of 40 active equity funds; not compared: 39 funds: category not known: [^;]+ and 34 more\)/);
    assert.ok(b.length < 1000 && adv.length < 1000, `${b.length} / ${adv.length}`);
  });
  test('the sweep book: every card note and not-fired entry is under 1,000 characters on every scope', () => {
    for (const s of scopes) {
      for (const n of s.vm.groups.flatMap((g) => g.items).flatMap((c) => c.statusNotes)) assert.ok(n.length < 1000, `${s.label}: ${n.length}`);
      for (const r of s.vm.notFired) assert.ok([r.line, ...r.missing].join(' ').length < 1000, `${s.label} ${r.ruleId}`);
    }
  });

  test('family-a: the family DIV-08 note names every fund (every reason has five or fewer), K3 wording included', () => {
    const fam = run(fixtureById('family-a').bytes).find((s) => s.kind === 'family')!;
    assert.equal(divNote(fam, 'DIV-08'), 'DIV-08 on this scope: tested on 4 of 5 active equity funds; not compared: Sample Unknown Opportunities Fund: no look-through record for this fund; '
      + 'outside this rule: 2 funds: not an equity scheme with an index of its own (its asset class or category is not that of an unhedged equity scheme) (360 ONE Multi Asset Allocation Fund-Reg(G), Altiva Equity Ex-Top 100 Long-Short Fund-Reg(G)); '
      + 'Alchemy Leaders of Tomorrow: no documented index for its category (no benchmark is documented for "Listed AIF"); '
      + '2Point2 Capital - Long term Value: no documented index for its category (no benchmark is documented for "Mid & Small Cap"); '
      + 'the large-cap clause (negative three-year alpha) was not tested: no engine gives a three-year alpha per fund to the observations.');
  });
});

describe('W-64 K2: "not applicable" when the rule does not apply; "not available" only for a missing input', () => {
  test('one large-cap fund (no sleeve of two): DIV-09 is "not applicable" with its reason, status NOT APPLICABLE', () => {
    for (const s of run(book([['Bandhan Large Cap Fund-Reg(G)', 'Large Cap Fund']]))) {
      const r = s.comp.notFired.find((x) => x.ruleId === 'DIV-09')!;
      assert.ok(r.kind === 'not-evaluated' && r.missing.every((m) => m.status === STATUS.NOT_APPLICABLE), `${s.label}: ${JSON.stringify(r)}`);
      const line = s.vm.notFired.find((x) => x.ruleId === 'DIV-09')!;
      assert.equal(line.outcome, 'not applicable');
      assert.equal(line.line, 'DIV-09, not applicable: no category sleeve of two or more active funds in the scope');
      assert.doesNotMatch(line.line, /NOT AVAILABLE/);
    }
  });

  test('no look-through record at all: DIV-08 and DIV-09 stay "not evaluated", NOT AVAILABLE, with their reasons', () => {
    for (const s of run(book([['Sample Lima Large Cap Fund-Reg(G)', 'Large Cap Fund'], ['Sample Mike Large Cap Fund-Reg(G)', 'Large Cap Fund']]))) {
      for (const id of ['DIV-08', 'DIV-09']) {
        const line = s.vm.notFired.find((x) => x.ruleId === id)!;
        assert.equal(line.outcome, 'not evaluated', `${s.label} ${id}`);
        assert.match(line.line, /NOT AVAILABLE IN SUPPLIED DATA/);
        assert.ok(line.missing.length > 0 && line.missing.every((m) => /NOT AVAILABLE IN SUPPLIED DATA: ./.test(m)), JSON.stringify(line.missing));
      }
      assert.match(s.vm.notFired.find((x) => x.ruleId === 'DIV-08')!.missing[0]!, /no look-through record for this fund/);
    }
  });

  test('the classification: outside the rule is "does not apply"; an unknown category or no record is a missing input', () => {
    assert.equal(ruleDoesNotApply(row('a', { equityScheme: false })), true);
    assert.equal(ruleDoesNotApply(row('b', { category: 'Multi Cap Fund', why: `${NOT_EQUITY_WITH_INDEX} (no category index: two benchmarks)` })), true);
    assert.equal(ruleDoesNotApply(row('c')), false, 'category not known');
    assert.equal(ruleDoesNotApply(row('d', { category: 'Large Cap Fund', index: 'Nifty 100', why: 'no look-through record for this fund' })), false);
  });

  test('another rule\'s not-evaluated line keeps its format, even with a NOT APPLICABLE input', () => {
    const c = { scopeKey: 'family', shown: [], qualifiers: [], suppressed: [], problems: [], lint: [],
      notFired: [{ kind: 'not-evaluated', ruleId: 'PERF-07', ruleVersion: 1, reason: 'not evaluated: missing input shares (quants.fundShare: NOT APPLICABLE)', missing: [{ key: 'shares', path: 'quants.fundShare', status: STATUS.NOT_APPLICABLE, reason: 'quants.fundShare: no mutual fund in the scope' }] }],
    } as unknown as Composition;
    const r = observationsVM(c, {}).notFired[0]!;
    assert.equal(r.outcome, 'not evaluated');
    assert.equal(r.line, 'PERF-07, not evaluated: missing input shares (quants.fundShare: NOT APPLICABLE)');
    assert.deepEqual(r.missing, ['quants.fundShare: NOT APPLICABLE: quants.fundShare: no mutual fund in the scope']);
  });
});

describe('W-64 K3: an equity holding whose category has no documented index is not called "not an equity scheme"', () => {
  test('the reason says what is true; a non-equity scheme keeps its own reason', () => {
    const pms = row('Sample PMS', { category: 'Mid & Small Cap', why: `${NOT_EQUITY_WITH_INDEX} (no category index: no benchmark is documented for "Mid & Small Cap")` });
    assert.equal(notJudgedWhy(pms), `${NO_DOCUMENTED_INDEX} (no benchmark is documented for "Mid & Small Cap")`);
    const hybrid = row('Sample Hybrid', { category: 'Balanced Advantage', equityScheme: false, why: `${NOT_EQUITY_WITH_INDEX} (its asset class or category is not that of an unhedged equity scheme)` });
    assert.equal(notJudgedWhy(hybrid), `${NOT_EQUITY_WITH_INDEX} (its asset class or category is not that of an unhedged equity scheme)`);
    assert.equal(notJudgedWhy(row('Sample Unknown')), UNKNOWN, 'a category not known stays as it is');
  });
});

describe('W-64 L2: no export serialises Observation.fills; a card\'s text is a string', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
  test('no file under app/src/exports reads an observation\'s fills or the card-only notes', () => {
    const all = files('app/src/exports').filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
    assert.ok(all.length > 0);
    for (const f of all) assert.doesNotMatch(readFileSync(f, 'utf8'), /\.fills\b|\bfills\s*[[?]|card_notes|CARD_NOTES_FILL/, f);
  });
  test('the view-model reads fills only for the card-only notes, never into the text', () => {
    const vm = readFileSync('app/src/views/observations-vm.ts', 'utf8');
    assert.deepEqual(vm.match(/\.fills\b[^\n]*/g)?.map((x) => x.includes('CARD_NOTES_FILL')), [true]);
  });
  test('family-a: every card\'s text and parts are strings, and no card-only default line is in them', () => {
    for (const s of run(fixtureById('family-a').bytes)) {
      for (const c of s.vm.groups.flatMap((g) => g.items)) {
        assert.equal(typeof c.text, 'string', `${s.label} ${c.ruleId}`);
        for (const p of c.parts) assert.equal(typeof p.text, 'string');
        assert.doesNotMatch(c.text!, /awaiting the owner/);
      }
    }
  });
});
