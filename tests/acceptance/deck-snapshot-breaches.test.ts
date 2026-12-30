// covers: AC-20 E-23
// CR-0061, the review's delta, 1: on the Review Snapshot a finding is judged BY ITSELF, the parts the engine merged into it apart.
//   A breach of a stated limit that is merged into a softer finding has a row and a seat of its own. Of several companies above the limit
//   for one stock, or issuers above the limit for one issuer, the row is of the largest and counts the others; where the Observations open
//   with one of them, the row is of that one, so that the paragraph, "Our view" and the row stay one finding. Beside the row of an issuer
//   above its limit the row on the same company that breaches nothing gives way, so that one amount is said once; and no card praises the
//   debt, whether the issuer's row has a seat or not: the yield to maturity and the modified duration of the debt then stand at the head
//   of the strip (D521).
// Each rule on the PRINTED slide of a built deck, and each check shown failing on a broken slide. The books are generated ones of the
// spread (tests/helpers/varied-books.ts): every amount and return is invented. The rules on what a row may lose for room, on the large
// caps among the funds behind and on what stands under "What is working" are in deck-snapshot-room.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookDeck } from '../helpers/deck-books-run.ts';
import { variedBook, variedDeck } from '../helpers/varied-books.ts';
import { breachesOf, breachFaults, debtFigureFaults, readSnapshot, saysBreach, snapshotSlideFaults, type Printed } from '../helpers/snapshot-checks.ts';
import { leadFaults, openingLine } from '../helpers/join-checks.ts';
import { breachesLimit } from '../../app/src/insights/select.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { cioWordedRunOfState, deckInputsOf } from '../../app/src/ui/store.ts';
import { deckLookthroughOf } from '../../app/src/views/deck-picker-vm.ts';

const make = {
  // an issuer above its limit merged into the finding on the same company (Balanced profile)
  merged: () => variedDeck(variedBook(41)),
  // a stock above its limit merged into "shares the funds already own" (Growth profile)
  twice: () => variedDeck(variedBook(47)),
  // the same company as a row of its own and as the issuer's row, no profile
  noProfile: () => variedDeck(variedBook(83)),
  // more breaches than seats, two companies above the limit for one stock (Balanced profile)
  seven: () => variedDeck(variedBook(161)),
  // three companies above the limit for one stock; the Observations open with one that does not hold the most (Growth profile)
  opens: () => variedDeck(variedBook(32)),
} as const;
type Key = keyof typeof make;
const kept = new Map<Key, Promise<BookDeck>>();
const deck = (k: Key): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
type Row = Printed['rows'][number];
const row = (p: Printed, h: RegExp): Row | undefined => p.rows.find((r) => h.test(r.headline));
/** The slide with one row changed: for the test of a check. */
const with1 = (p: Printed, r: Row, o: Partial<Row>): Printed => ({ ...p, rows: p.rows.map((x) => (x === r ? { ...x, ...o } : x)) });
const ranked = (d: BookDeck): InsightFinding[] => (cioWordedRunOfState(d.store.get()) as unknown as { run: { selection: { ranked: InsightFinding[] } } }).run.selection.ranked;
const fig = <T>(f: InsightFinding): T => f.figures as unknown as T;
const COMPANY = /^(?:One company in many places|One company above its limit|Exposure to one company)$/, ISSUER = /^One issuer above the limit$/;
const YIELD = 'Debt yield to maturity', DURATION = 'Debt modified duration, years';
const labels = (p: Printed): string[] => p.strip.measures.map((m) => m.label);
const cards = (p: Printed): string => p.cards.map((c) => c.text).join(' ');
/** The engine's own figures of the debt of the deck's scope. */
const debtOf = (d: BookDeck) => deckLookthroughOf(deckInputsOf(d.store.get(), 'compute')!, d.plan.scope.key)!.debt;

describe('CR-0061, the review\'s delta: a finding that breaches a limit is judged by itself', () => {
  test('every deck here holds against all the checks of its slide', async () => {
    for (const k of Object.keys(make) as Key[]) { const d = await deck(k); assert.deepEqual(snapshotSlideFaults(d, readSnapshot(d)), [], k); }
  });

  test('an issuer above its limit, merged into the finding on the same company, has the row; the company row that breaches nothing gives way', async () => {
    const d = await deck('merged'), p = readSnapshot(d), issuer = breachesOf(d).find((f) => f.testId === 'CIO-F1')!;
    // the engine ranks ONE observation of the company: the company inside the limit for one stock, with its debt above the limit for one
    // issuer merged into it. By the engine's test the observation breaches a limit; by itself the finding on the company breaches none
    const carries = ranked(d).find((f) => (f.children ?? []).some((c) => c.testId === 'CIO-F1'))!;
    assert.equal(carries.testId, 'CIO-B1');
    assert.ok(breachesLimit(carries) && !breachesLimit({ ...carries, children: [] }) && fig<{ aboveLimit: boolean }>(carries).aboveLimit === false);
    const x = fig<{ issuer: { label: string }; pctOfDebt: number; limitPct: number }>(issuer), who = x.issuer.label.replace(/ Ltd\.?$/, '');
    assert.ok(x.pctOfDebt > x.limitPct);
    const r = row(p, ISSUER)!;
    assert.ok(saysBreach(issuer, r));
    assert.equal(r.figure, `${x.pctOfDebt.toFixed(2)}%`);
    assert.match(r.text, new RegExp(`^${who} is \u20b9[\\d.]+ Cr of the debt, against a limit of ${x.limitPct}% for one issuer\\.`));
    // one amount once: no row on the company beside it, and no card that praises the debt
    assert.equal(row(p, COMPANY), undefined);
    assert.doesNotMatch(cards(p), /yield to maturity|high grade|steady part/);
    assert.deepEqual(breachFaults(p, d), []);
    // the check fails on the slide as it was: the softer row of the company in the place of the issuer's
    const soft = { headline: 'One company in many places', figure: '6.30%', caption: 'rests on one company', text: `${who}: \u20b90.10 Cr in shares, \u20b90.12 Cr through four funds and \u20b91.00 Cr as its debt. No single line of the holdings shows the full amount.` };
    assert.ok(breachFaults(with1(p, r, soft), d).some((t) => /^above a stated limit and said in no row: CIO-F1 .*, and "One company in many places" is printed$/.test(t)));
    // on both rows together, and on a card that praises the debt beside the issuer
    assert.ok(breachFaults({ ...p, rows: [...p.rows, { ...r, ...soft }] }, d).some((t) => /the company breaches no limit of its own, and its debt is said twice$/.test(t)));
    // a row on the company's shares and funds alone says nothing twice (the engine joins a bond's issuer to the company's shares only
    // where it can: else they are two findings, and two rows)
    assert.ok(!breachFaults({ ...p, rows: [...p.rows, { ...r, ...soft, text: `${who}: \u20b90.10 Cr in shares and \u20b90.12 Cr through four funds. No single line of the holdings shows the full amount.` }] }, d).some((t) => /said twice/.test(t)));
    assert.ok(breachFaults({ ...p, cards: [...p.cards, { figure: '7.27%', text: 'The yield to maturity of the debt, with a modified duration of 0.54 years. It is the steady part of the return.' }] }, d).some((t) => /^an issuer is above its limit, and a card praises the debt/.test(t)));
  });

  test('a stock above its limit, merged into "shares the funds already own", has the row with its limit', async () => {
    const d = await deck('twice'), p = readSnapshot(d), stock = breachesOf(d).find((f) => f.testId === 'CIO-B1')!;
    const carries = ranked(d).find((f) => (f.children ?? []).some((c) => c.testId === 'CIO-B1' && fig<{ aboveLimit: boolean }>(c).aboveLimit))!;
    assert.equal(carries.testId, 'CIO-C2');
    assert.ok(!breachesLimit({ ...carries, children: [] }));
    const x = fig<{ company: { label: string }; pctOfEquity: number; limitPct: number }>(stock), who = x.company.label.replace(/ Ltd\.?$/, ''), r = row(p, COMPANY)!;
    assert.ok(x.pctOfEquity > x.limitPct && saysBreach(stock, r));
    // the limit opens the row, and how the company is held follows it
    assert.match(r.text, new RegExp(`^${who} is ${x.pctOfEquity.toFixed(2)}% of the equity, above the limit of ${x.limitPct}% for one stock\\. It is held as \u20b9[\\d.]+ Cr in shares`));
    assert.equal(row(p, /^Shares the funds already own$/), undefined);
    assert.deepEqual(breachFaults(p, d), []);
    // the check fails on the softer row of the same kind, which names no limit, and on another share of the equity
    assert.ok(breachFaults(with1(p, r, { headline: 'Shares the funds already own', text: '\u20b93.24 Cr of the direct shares is in six companies the funds also hold. Holding a company both ways adds size, not variety.' }), d).some((t) => /^above a stated limit and said in no row: CIO-B1 /.test(t)));
    assert.ok(breachFaults(with1(p, r, { text: r.text.replace(`${x.pctOfEquity.toFixed(2)}%`, '12.10%') }), d).length > 0);
  });

  test('two companies above the limit for one stock: the row is of the larger and counts the other; more breaches than seats, and nothing softer is printed', async () => {
    const d = await deck('seven'), p = readSnapshot(d), hard = breachesOf(d), stocks = hard.filter((f) => f.testId === 'CIO-B1').sort((a, b) => fig<{ pctOfEquity: number }>(b).pctOfEquity - fig<{ pctOfEquity: number }>(a).pctOfEquity);
    assert.equal(stocks.length, 2);
    const r = row(p, COMPANY)!;
    assert.ok(saysBreach(stocks[0]!, r) && !saysBreach(stocks[1]!, r));
    assert.match(r.text, / for one stock; one other company is above it as well\./);
    // eight findings breach a limit by themselves and six rows fit. Each row says one of them; of the two others one is counted by the row
    // of the larger company, and the issuer above its limit has no row: no softer row stands before it
    assert.ok(hard.length === 8 && p.rows.length === 6);
    assert.ok(p.rows.every((q) => hard.filter((f) => saysBreach(f, q)).length === 1), 'each of the six rows says one finding that breaches a limit by itself');
    assert.deepEqual(hard.filter((f) => !p.rows.some((q) => saysBreach(f, q))).map((f) => f.testId).sort(), ['CIO-B1', 'CIO-F1']);
    assert.deepEqual(breachFaults(p, d), []);
    // the check fails without the count, with another count, and where a softer row has the seat of a breach
    assert.ok(breachFaults(with1(p, r, { text: r.text.replace('; one other company is above it as well.', '.') }), d).some((t) => /1 other company is above the same limit/.test(t)));
    assert.ok(breachFaults(with1(p, r, { text: r.text.replace('one other company is', 'two other companies are') }), d).length > 0);
    const last = p.rows[p.rows.length - 1]!;
    assert.ok(breachFaults(with1(p, last, { headline: 'Small holdings that change little', text: 'Together they are 11.02% of the portfolio (\u20b91.05 Cr), and the largest of them is 4.39%.' }), d).some((t) => /, and "Small holdings that change little" is printed$/.test(t)));
  });

  test('the Observations open with a company above its limit while another holds more: the row is of the one they open with, and counts the others', async () => {
    const d = await deck('opens'), p = readSnapshot(d), stocks = breachesOf(d).filter((f) => f.testId === 'CIO-B1').sort((a, b) => fig<{ pctOfEquity: number }>(b).pctOfEquity - fig<{ pctOfEquity: number }>(a).pctOfEquity);
    assert.equal(stocks.length, 3);
    const names = stocks.map((f) => fig<{ company: { label: string } }>(f).company.label.replace(/ Ltd\.?$/, ''));
    // the paragraph that opens the Observations is on one of the three, and not on the one with the largest share of the equity
    const first = openingLine(d)!, at = names.findIndex((n) => first.text.startsWith(`Exposure to ${n} is `));
    assert.equal(first.id, 'CIO-B1');
    assert.ok(at > 0, first.text);
    // the row is of that company, opens the slide, states its limit and counts the two others; "Our view" is of the same finding
    const r = row(p, COMPANY)!;
    assert.ok(saysBreach(stocks[at]!, r) && p.rows.indexOf(r) === 0);
    assert.match(r.text, new RegExp(`^${names[at]} is [\\d.]+% of the equity, above the limit of \\d+% for one stock; two other companies are above it as well\\.`));
    assert.deepEqual([...breachFaults(p, d), ...leadFaults(d).bad], []);
    // the check fails on the row of a company that neither opens the Observations nor holds the most
    const other = names.findIndex((_n, i) => i > 0 && i !== at), share = fig<{ pctOfEquity: number }>(stocks[other]!).pctOfEquity.toFixed(2);
    assert.ok(breachFaults(with1(p, r, { text: r.text.replace(names[at]!, () => names[other]!).replace(/is [\d.]+% of the equity/, () => `is ${share}% of the equity`) }), d).some((t) => / holds more against the same limit$/.test(t)));
  });

  test('without a profile too: the issuer\'s amount is in one row only, and the debt is described at the foot', async () => {
    const d = await deck('noProfile'), p = readSnapshot(d), r = row(p, ISSUER)!, amount = /\u20b9[\d.]+ Cr/.exec(r.text)![0];
    assert.equal(row(p, COMPANY), undefined);
    assert.equal(p.rows.filter((q) => q.text.includes(amount)).length, 1);
    assert.deepEqual(labels(p).slice(0, 2), [YIELD, DURATION]);
    assert.doesNotMatch(cards(p), /yield to maturity|modified duration/);
  });

  test('D521: beside an issuer above its limit no card gives the yield and the duration of the debt: both stand at the head of the strip', async () => {
    // after the asset mix, where a class is outside its range
    for (const k of ['merged', 'seven', 'noProfile'] as const) {
      const d = await deck(k), p = readSnapshot(d), at = labels(p).indexOf(YIELD);
      assert.ok(debtOf(d).ytm.value.kind === 'value' && debtOf(d).modifiedDuration.value.kind === 'value', k);
      assert.doesNotMatch(cards(p), /yield to maturity|modified duration/, k);
      assert.ok(at >= 0 && at <= 1 && labels(p)[at + 1] === DURATION && labels(p).slice(0, at).every((l) => /^(?:Equity|Hybrid|Debt)\b/.test(l)), `${k}: ${labels(p).join(' | ')}`);
      assert.ok(p.strip.measures.length <= 4, k);
      assert.deepEqual(debtFigureFaults(p, d), [], k);
      // the check fails on a strip without them
      assert.deepEqual(debtFigureFaults({ ...p, strip: { ...p.strip, measures: p.strip.measures.filter((m) => m.label !== YIELD && m.label !== DURATION) } }, d), ['the yield to maturity of the debt is on no card and not in the strip', 'the modified duration of the debt is on no card and not in the strip'], k);
    }
    // no issuer above its limit and the duration inside the profile's range: the card on the debt gives both, and the strip does not repeat them
    const d = await deck('twice'), p = readSnapshot(d);
    assert.match(cards(p), /The yield to maturity of the debt, with a modified duration of [\d.]+ years\./);
    assert.ok(!labels(p).includes(YIELD) && !labels(p).includes(DURATION));
    assert.deepEqual(debtFigureFaults(p, d), []);
  });
});
