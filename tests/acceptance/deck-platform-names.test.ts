// covers: AC-20 E-23
// CR-0064 (D462, D463) in the spelling of the platform's holdings report, on invented books (tests/fixtures/platform-books.ts): two plans of
// one scheme are one scheme on every slide; a switch of plan changes no fund, and half a switch is said to be a part; the fund house of a
// bought fund is read from mutual fund rows only, whatever a share or a portfolio service of the group has in its cells.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, exchange, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { equityBook } from '../helpers/argument-books.ts';
import { advisingOf, planFaults } from '../helpers/commentary-checks.ts';
import { readSnapshot, stripFaults, tagFaults } from '../helpers/snapshot-checks.ts';
import { bothPlansBook, PLATFORM, PLATFORM_BOOKS, switchBook, twoMemberSwitchBook, twoOptionsBook } from '../fixtures/platform-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';

const NAME = /ICICI Pru(?:dential)? Large Cap/;
const text = (d: BookDeck, ...ids: string[]): string => d.inv.slides.filter((_s, i) => ids.length === 0 || ids.includes(d.ofSlide[i]!)).flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
/** The table rows of a slide that name the scheme. */
const rowsOf = (d: BookDeck, id: string): string[] => text(d, id).split('\n').filter((t) => t.includes('\t') && NAME.test(t));
const observations = (d: BookDeck): string => advisingOf(d).filter((t) => t.at === 'C-44').map((t) => t.text).join('\n');
const deck = (b: DeckBook, plan?: ReturnType<typeof move>): Promise<BookDeck> => deckOfBook(b, { channel: 'release', profile: 1, ...(plan ? { rebalance: plan } : {}) });
const clean = (d: BookDeck): void => { const p = readSnapshot(d); assert.deepEqual([...planFaults(d), ...tagFaults(p, d), ...stripFaults(p, d)], []); assert.doesNotMatch(text(d), /\b(?:NaN|Infinity|undefined)\b/); };

test('both plans of a scheme are one scheme on every slide: 3 schemes, 48.65%', async () => {
  const d = await deck(bothPlansBook());
  assert.match(text(d, 'C-54'), /^3\nMutual funds held\neach scheme once/m);
  assert.match(text(d, 'C-07'), /Mutual funds\n3\b/);
  for (const id of ['C-54', 'C-07', 'C-44', 'C-45']) assert.match(text(d, id), /48\.65/, id); // 1.80 of 3.70 Crore
  for (const id of ['C-54', 'C-45', 'C-19']) assert.equal(rowsOf(d, id).length, 1, `${id}: ${rowsOf(d, id).join(' / ')}`);
  assert.match(rowsOf(d, 'C-19')[0]!, /\t1\.80\t/);
  assert.doesNotMatch(text(d, 'C-54', 'C-07', 'C-19', 'C-44', 'C-45'), /32\.43/, 'the share of one plan alone');
  clean(d);
});

const TO = (n: number) => [[PLATFORM.listedDirect, n]] as const;
const SWITCHES = [
  { name: 'the whole of it', book: switchBook, plan: move(PLATFORM.regular, 10000, TO(10000)), says: "The adviser's plan moves it to the Direct plan.", share: '39.47', funds: 4 },
  { name: 'half of it: a part', book: switchBook, plan: move(PLATFORM.regular, 5000, TO(10000)), says: "The adviser's plan moves part of it to the Direct plan.", share: '39.47', funds: 4 },
  { name: 'one of the two members who hold it: a part', book: twoMemberSwitchBook, plan: move(PLATFORM.regular, 10000, TO(10000), 0), says: "The adviser's plan moves part of it to the Direct plan.", share: '39.47', funds: 4 },
  { name: 'both members', book: twoMemberSwitchBook, plan: move(PLATFORM.regular, 10000, TO(10000)), says: "The adviser's plan moves it to the Direct plan.", share: '39.47', funds: 4 },
  { name: 'the Direct plan back to the Regular one', book: bothPlansBook, plan: move(PLATFORM.direct, 10000, [[PLATFORM.listedRegular, 10000]]), says: "The adviser's plan moves it to the Regular plan.", share: '48.65', funds: 3 },
  { name: 'half of the Direct plan back: a part', book: bothPlansBook, plan: move(PLATFORM.direct, 5000, [[PLATFORM.listedRegular, 10000]]), says: "The adviser's plan moves part of it to the Regular plan.", share: '48.65', funds: 3 },
];
describe('a switch of plan in the platform\'s spelling', () => {
  for (const x of SWITCHES) test(x.name, async () => {
    const d = await deck(x.book(), x.plan), strip = readSnapshot(d).strip.measures;
    assert.ok(observations(d).includes(x.says), observations(d));
    assert.doesNotMatch(observations(d), /plan (?:exits|reduces|adds to) (?:it|this|ICICI)/);
    assert.ok(observations(d).includes("The adviser's plan keeps all three."), 'the houses');
    assert.deepEqual(strip.filter((m) => m.label === 'Mutual funds').map((m) => [m.before, m.after]), [[String(x.funds), String(x.funds)]]);
    for (const id of ['C-54:pre', 'C-54:post']) { const own = rowsOf(d, id); assert.equal(own.length, 1, id); assert.ok(own[0]!.startsWith(`ICICI Prudential Large Cap\t${x.share}\t`), own[0]); }
    assert.match(text(d, 'C-54:post'), new RegExp(`The mutual funds stay at ${x.funds}\\b`));
    clean(d);
    // seeded: half a switch said to be the whole, and the other way round, are told apart
    assert.equal(/moves part of/.test(observations(d)), /a part$/.test(x.name));
  });
});

test('the Direct plan typed as the platform writes it is the same scheme: a switch, no exit', async () => {
  const d = await deck(switchBook(), exchange(PLATFORM.regular, PLATFORM.direct, true));
  assert.ok(observations(d).includes("The adviser's plan moves it to the Direct plan."), observations(d));
  assert.match(text(d, 'C-27'), /Switch to the Direct plan/);
  assert.doesNotMatch(text(d, 'C-07', 'C-27', 'C-44'), /Exits this|plan exits|Exit the holding|Change the asset allocation/);
  clean(d);
});

for (const [old, cat] of [['ICICI Prudential Equity & Debt Fund', 'Aggressive Hybrid Fund'], ['Kotak Infrastructure & Economic Reform Fund', 'Sectoral/Thematic']] as const) test(`a scheme held under a former name, its Direct plan typed in the same words: a switch, no exit: ${old}`, async () => {
  const b = switchBook(), held = `${old} - Growth`, amc = old.startsWith('Kotak') ? 'Kotak Mahindra Mutual Fund' : b.book[0]!.amc;
  const d = await deck({ ...b, book: b.book.map((r) => (r.name === PLATFORM.regular ? { ...r, name: held, cat, amc, ...(cat === 'Aggressive Hybrid Fund' ? { asset: 'Hybrid' } : {}) } : r)) }, exchange(held, `${old} - Direct Plan - Growth`, true));
  assert.ok(observations(d).includes("The adviser's plan moves it to the Direct plan."), observations(d));
  assert.match(text(d, 'C-27'), /Switch to the Direct plan/);
  assert.doesNotMatch(text(d, 'C-07', 'C-27', 'C-44'), /Exits this|plan exits|Exit the holding|Change the asset allocation/);
  assert.match(text(d, 'C-54:post'), /39\.47/); // 1.50 of 3.80 Crore, as before
  clean(d);
});

test('the growth and the monthly payout option of a scheme are one scheme: 3 schemes, 48.65%', async () => {
  const b = bothPlansBook(), d = await deck({ ...b, book: b.book.map((r) => (r.name === PLATFORM.direct ? { ...r, name: 'ICICI Prudential Large Cap Fund - Monthly IDCW Payout' } : r)) });
  assert.match(text(d, 'C-54'), /^3\nMutual funds held\neach scheme once/m);
  for (const id of ['C-54', 'C-44']) assert.match(text(d, id), /48\.65/, id); // 1.80 of 3.70 Crore
  assert.doesNotMatch(text(d, 'C-54', 'C-07', 'C-44'), /32\.43/, 'the share of one option alone');
  clean(d);
});

test('two options of one scheme, the base file alone: the sentence on its house counts one scheme, as the slides beside it do', async () => {
  const d = await deck(twoOptionsBook()), t = text(d, 'C-44');
  assert.match(t, /SBI Mutual Fund manages \u20b91\.80 Cr, above the single-AMC cap/);
  assert.doesNotMatch(t, /in two schemes|Schemes of one AMC/);
  assert.match(text(d, 'C-54'), /^4\nMutual funds held\neach scheme once/m);
  assert.match(text(d, 'C-54'), /58\.06/); // 1.80 of 3.10 Crore
  clean(d);
});

/** The books of the house rule: a share or a portfolio service of a group whose fund house the plan buys. */
const line = (name: string, amc: string, cat: string, product: string): BookRow => ({ ...equityBook().book[0]!, name, amc, cat, product, folio: 'XX-1', invested: 5_000_000, mv: 6_000_000, ...(product === 'PMS' ? { units: null } : {}) });
const HOUSES = [
  { name: 'a share with "Direct Equity" as its house', add: line('HDFC Bank Ltd.', 'Direct Equity', 'Large Cap', 'Direct Equity') },
  { name: 'a share with "HDFC Bank" as its house', add: line('HDFC Bank Ltd.', 'HDFC Bank', 'Large Cap', 'Direct Equity') },
  { name: 'a portfolio service with "HDFC PMS" as its house', add: line('HDFC PMS Large Cap Strategy', 'HDFC PMS', 'PMS', 'PMS') },
];
describe('the house of a bought fund is read from mutual fund rows only', () => {
  for (const x of HOUSES) test(x.name, async () => {
    // Axis Large Cap 1.50, SBI Focused 1.00, Mirae Asset Large Cap 0.90 and HSBC Corporate Bond 0.40 Crore of mutual funds, and the line beside
    const b = switchBook(), names: Array<[string, string]> = [['Axis Large Cap Fund - Growth', 'Axis'], ['SBI Focused Fund - Growth', 'SBI'], ['Mirae Asset Large Cap Fund - Growth', 'Mirae Asset'], ['HSBC Corporate Bond Fund - Growth', 'HSBC']];
    const d = await deck({ ...b, book: [...b.book.map((r, i) => ({ ...r, name: names[i]![0], amc: names[i]![1] })), x.add] }, move('Axis Large Cap Fund - Growth', 10000, [['HDFC Flexi Cap Fund(G)', 10000]]));
    const inp = deckInputsOf(d.store.get(), 'compute')!, r = rebalancingAnalytics(inp, inp.scenario!.after!, 'crore')!;
    assert.equal(inp.scenario!.after!.outcome.after.find((h) => h.instrumentName === 'HDFC Flexi Cap Fund(G)')!.amcLabel, 'HDFC');
    assert.equal(r.houses.after!.rows.find((h) => h.name === 'HDFC')!.pct!.toFixed(2), '39.47'); // 1.50 of 3.80 Crore
    const row = readSnapshot(d).rows.find((q) => /^Fund houses above the cap$/.test(q.headline))!;
    assert.match(row.tag, /Takes HDFC above the cap, 0\.00% to 39\.47%/);
    assert.doesNotMatch(row.tag, /Direct Equity|Bank|PMS/);
    assert.ok(r.houses.after!.rows.every((h) => !/Direct Equity|Bank|PMS/.test(h.name)));
    clean(d);
  });
});

test('every book of the fixture gives a deck without a fault', async () => {
  for (const b of PLATFORM_BOOKS) clean(await deck(b()));
});
