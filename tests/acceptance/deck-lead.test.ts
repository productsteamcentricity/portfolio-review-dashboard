// covers: E-114 U-46
// CR-0057: each group of leads of kinds.ts on a synthetic book of its own: the Portfolio Observations open with it and "Our view" of the
// Review Snapshot says it. The check fails on the words of another group.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { largeBook, smallBook } from '../fixtures/deck-books.ts';
import { growthBook, withTransactions } from '../helpers/argument-books.ts';
import { deckOfBook, type BookDeck } from '../helpers/deck-books-run.ts';
import { variedBook, variedDeck } from '../helpers/varied-books.ts';
import { leadFaults, openingLine } from '../helpers/join-checks.ts';
import { designOf, readSnapshot } from '../helpers/snapshot-checks.ts';

const R = { channel: 'release' as const };

test('every group of leads, each on a book of its own: the opening paragraph and our view are one finding; the words of another group fail', async () => {
  const varied = (n: number) => (): Promise<BookDeck> => variedDeck(variedBook(n));
  // the opening paragraph, as printed, and what our view says of it
  const GROUPS: ReadonlyArray<readonly [group: string, make: () => Promise<BookDeck>, id: string, opens: RegExp, view: RegExp, reason?: RegExp]> = [
    ['fees', () => deckOfBook(growthBook(), { ...R, after: withTransactions(growthBook(), 0) }), 'OBS-FEES', /active fees/i, /active fees have added little or nothing to its return\.$/],
    ['duplication, weak funds', varied(4), 'OBS-SLEEVE', /active funds/i, /weak funds of one category repeat each other\.$/],
    ['duplication, the same shares', () => deckOfBook(largeBook(), R), 'CIO-A1', /different companies/, /many of its funds hold the same shares\.$/],
    ['breach', () => deckOfBook(smallBook(), R), 'CIO-B5', /limit/, /one (?:scheme|holding) is larger than its limit\.$/],
    // one company above its limit: the direct shares that the funds hold as well are a finding of the same kind, and not the lead
    ['breach, one company', varied(2), 'CIO-B1', /^Exposure to/, /too much of it rests on one company\.$/, /^A setback there would reach several holdings at once\./],
    // the company is one line of shares, and no fund holds it: our view does not speak of several holdings
    ['breach, a company held one way', varied(32), 'CIO-B1', /^Exposure to/, /too much of it rests on one company\.$/, /^The result of one company can move the whole portfolio\./],
    ['breach, one issuer of the debt', varied(16), 'CIO-F1', /limit/, /one issuer carries too much of its debt\.$/],
    ['crowding', varied(15), 'CIO-A2', /overlap|share/i, /several of its funds own the same shares\.$/],
    ['shape, no cushion', varied(12), 'no-cushion', /^Limited downside protection/, /little or no debt is held directly to absorb a decline in its equity\.$/],
    ['shape, neutral', varied(13), 'shape', /./, /^(?!.*(?:active fees have added|weak funds of one|many of its funds hold|little or no debt))/],
  ];
  const bad: string[] = [], verdicts = new Map<string, string>(), decks = new Map<string, BookDeck>();
  for (const [group, make, id, opens, view, reason] of GROUPS) {
    const d = await make(), first = openingLine(d)!, { verdict: v, reason: why } = readSnapshot(d).view;
    if (first.id !== id || !opens.test(first.text)) bad.push(`${group}: opens with ${first.id}: ${first.text}`);
    if (!view.test(v)) bad.push(`${group}: our view is "${v}"`);
    if (reason && !reason.test(why)) bad.push(`${group}: the reason is "${why}"`);
    bad.push(...leadFaults(d).bad.map((x) => `${group}: ${x}`));
    verdicts.set(group, v); decks.set(group, d);
  }
  assert.deepEqual(bad, []);
  for (const [group, d] of decks) assert.ok(leadFaults(d, verdicts.get(group === 'fees' ? 'shape, no cushion' : 'fees')!).bad.length > 0, group);
});

test('a company held one way, as shares or as debt: neither its row nor our view speaks of several holdings', async () => {
  const bad: string[] = [];
  // CR-0061 (the second reading of the review): on book 13 the company is held as debt alone, and that debt is above the limit for one
  // issuer. The issuer's row says it; the row on the company, which breached nothing and said the same amount, gives way to it
  for (const [n, headline, why] of [[61, 'One company above its limit', /^The result of one company can move the whole portfolio\./], [13, null, /./], [44, 'Exposure to one company', /./]] as const) {
    const d = await variedDeck(variedBook(n)), r = designOf(d).rows.find((x) => x.kind === 'CIO-B1'), p = readSnapshot(d);
    if (headline === null ? r !== undefined || !p.rows.some((x) => x.headline === 'One issuer above the limit') || p.rows.some((x) => /^(?:Exposure to one company|One company)/.test(x.headline)) : r?.headline !== headline || !p.rows.some((x) => x.headline === headline)) bad.push(`book ${n}: ${r?.headline ?? 'no row'}`);
    if (!why.test(p.view.reason) || /several holdings at once/.test(p.view.reason)) bad.push(`book ${n}: ${p.view.reason}`);
  }
  assert.deepEqual(bad, []);
});
