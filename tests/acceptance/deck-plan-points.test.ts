// covers: AC-20 E-23
// CR-0059 (D443, D444, D447, D448): what the deck says of a plan's points. A share after money is taken out is of what stays invested; a scheme that
// another member of the family buys states its share; a line below zero is no part of the mutual-fund book; a
// point is answered by a trade in its subject, never by a dilution. Invented books.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { consolidate, deckOfBook, exchange, exitWhole, type BookDeck } from '../helpers/deck-books-run.ts';
import { largeBook } from '../fixtures/deck-books.ts';
import { hybridBook, negativeBook, twoMemberBook } from '../helpers/argument-books.ts';
import { readSnapshot, snapshotSlideFaults, stripFaults, tagFaults, type Printed } from '../helpers/snapshot-checks.ts';
import { argumentOf, claimOf, truthFaults } from '../helpers/argument-checks.ts';
import { ctxOf, deckFigureFaults, factsOfLine, figureFaults, shapeText, slidesOf } from '../helpers/commentary-checks.ts';

const KOTAK = 'Kotak Multi Asset Allocation Fund-Reg(G)', BOND = 'HSBC Corporate Bond Fund-Reg(G)', LARGE = 'Axis Large Cap Fund-Reg(G)';
const two = twoMemberBook().book;
const make = {
  cash: () => deckOfBook(largeBook(), { channel: 'release', profile: 1, rebalance: exitWhole(largeBook().book.find((r) => r.asset === 'Debt' && r.product === 'Mutual Funds')!.name) }),
  hybridCash: () => deckOfBook(hybridBook(), { channel: 'release', profile: 1, rebalance: exitWhole(KOTAK) }),
  members: () => deckOfBook(twoMemberBook(), { channel: 'release', profile: 1, rebalance: exchange(two[2]!.name, two[0]!.name) }),
  negative: () => deckOfBook(negativeBook(), { channel: 'release', profile: 1, rebalance: exchange(BOND, LARGE) }),
  merged: () => deckOfBook(largeBook(), { channel: 'release', profile: 1, rebalance: consolidate(4) }),
} as const;
const kept = new Map<string, Promise<BookDeck>>();
const deck = (k: keyof typeof make): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
const lines = (d: BookDeck): string[] => slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n'));
const planLine = (d: BookDeck): string => argumentOf(d).find((q) => claimOf(q.text) === 'OBS-PLAN')!.text;
const row = (p: Printed, h: RegExp): Printed['rows'][number] => p.rows.find((r) => h.test(r.headline))!;
const retag = (p: Printed, h: RegExp, tag: string, head = 'IN THE PLAN'): Printed => ({ ...p, rows: p.rows.map((r) => (h.test(r.headline) ? { ...r, tag, head } : r)) });

describe('what the deck says of the points of a plan', () => {
  test('every deck here holds against the checks of its slides and of its observations', async () => {
    for (const k of Object.keys(make) as Array<keyof typeof make>) {
      const d = await deck(k), p = readSnapshot(d);
      assert.deepEqual([...snapshotSlideFaults(d, p), ...tagFaults(p, d), ...stripFaults(p, d), ...deckFigureFaults(d).bad, ...truthFaults(argumentOf(d), ctxOf(d))], [], k);
    }
  });

  test('D443: money taken out as cash: every share after the plan is of what stays invested', async () => {
    for (const k of ['cash', 'hybridCash'] as const) {
      // CR-0061 (D484): one issuer above the limit has a row on the large book beside the breaches of the other limits. Its share is of
      // the debt, before and after the plan (CR-0058): no share of the portfolio, and no other base passes for it
      const d = await deck(k), p = readSnapshot(d), moved = p.rows.filter((r) => /^(?:Raises|Lowers) (?:it|equity) to [\d.]+%/.test(r.tag)), plan = planLine(d);
      const ofDebt = moved.filter((r) => / of the debt$/.test(r.tag)), raised = moved.filter((r) => !ofDebt.includes(r));
      assert.deepEqual(ofDebt.map((r) => r.headline), k === 'cash' ? ['One issuer above the limit'] : [], k);
      for (const r of ofDebt) assert.ok(tagFaults(retag(p, new RegExp(`^${r.headline}$`), r.tag.replace('the debt', () => 'what stays invested')), d).length > 0, `${k}: ${r.headline}`);
      // CR-0061 (the second reading of the review): beside the row of an issuer above its limit the row on the same company, which
      // breaches nothing, gives way: it said the issuer's amount a second time. On the large book the asset class is then the one row left
      assert.ok(raised.length >= (ofDebt.length > 0 ? 1 : 2), k);
      for (const r of raised) {
        assert.match(r.tag, /% of what stays invested$/, `${k} ${r.headline}`);
        for (const was of [r.tag.replace('what stays invested', 'the portfolio'), r.tag.replace(' of what stays invested', '')]) assert.ok(tagFaults(retag(p, new RegExp(`^${r.headline}$`), was), d).length > 0, `${k}: ${was}`);
      }
      assert.match(plan, /After it, (?:by asset class, )?equity is [\d.]+% and debt [\d.]+% of what stays invested\./, k);
      assert.doesNotMatch(plan, /After it.*% of the portfolio/, k);
      // Rebalance and Why and the analytics after the plan say it in the same words
      const why = [...slidesOf(d, 'C-54:post'), ...slidesOf(d, 'C-55')].flatMap((s) => s.shapes.filter((x) => / text$/.test(x.name)).map((x) => x.text)).join('\n');
      assert.match(why, /goes from [\d.]+% to [\d.]+%.* of what stays invested\./, k);
      assert.doesNotMatch(why, /to [\d.]+% of the portfolio/, k);
      const line = lines(d).find((t) => /adviser's plan is a first stage/.test(t))!;
      assert.ok(figureFaults(line.replace(/(debt [\d.]+%) of what stays invested/, '$1 of the portfolio'), factsOfLine(d, line)!, ctxOf(d)).length > 0, k);
    }
    // nothing is taken out: of the portfolio
    assert.doesNotMatch(lines(await deck('merged')).join('\n') + readSnapshot(await deck('merged')).rows.map((r) => r.tag).join('\n'), /what stays invested/);
  });

  test('D444: a scheme another member of the family buys: the tag gives its share, worked again from the holdings', async () => {
    const d = await deck('members'), p = readSnapshot(d), after = d.store.get().afterPlan!.outcome.after, cr = (hs: typeof after): number => hs.reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    const own = after.filter((h) => h.instrumentName === two[0]!.name), H = /^One scheme above the limit$/;
    assert.equal(new Set(own.map((h) => h.clientId)).size, 2);
    assert.equal(row(p, H).tag, `Raises it to ${((cr(own) / cr(after)) * 100).toFixed(2)}% of the portfolio`);
    for (const was of ['Adds to this scheme', 'Raises it to 34.88% of the portfolio']) assert.ok(tagFaults(retag(p, H, was), d).length > 0, was);
  });

  test('a line below zero is no part of the mutual-fund book, on the strip and in its check', async () => {
    const d = await deck('negative'), p = readSnapshot(d), at = (label: string) => p.strip.measures.find((m) => m.label === label)!;
    assert.deepEqual([at('Mutual funds').before, at('Mutual funds').after], ['4', '3']);
    for (const [label, before] of [['Mutual funds', '5'], ['Largest fund house', '35.29%']] as const) assert.ok(stripFaults({ ...p, strip: { ...p.strip, measures: p.strip.measures.map((m) => (m.label === label ? { ...m, before } : m)) } }, d).length > 0, label);
  });

  test('D447: the list of what the plan leaves open names a class outside its range, with its share after the plan', async () => {
    const d = await deck('merged'), plan = planLine(d), after = d.store.get().afterPlan!.outcome.after, all = after.reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    const share = (k: string): string => ((after.reduce((t, h) => t + (h.assetClass === k && h.cmv.kind === 'value' ? h.cmv.v : 0), 0) / all) * 100).toFixed(2);
    assert.ok(plan.includes(`equity above its range (${share('Equity')}% against 60%), debt below its range (${share('Debt')}% against 40%)`), plan);
    const line = lines(d).find((t) => /adviser's plan addresses part/.test(t))!, was = `${share('Equity')}%`;
    assert.ok(figureFaults(line.replace(`(${was} against`, '(71.00% against'), factsOfLine(d, line)!.map((f) => (f.text === was ? { ...f, text: '71.00%' } : f)), ctxOf(d)).length > 0);
  });

  test('D448: a share that falls by dilution alone answers no point', async () => {
    const d = await deck('merged'), p = readSnapshot(d), r = row(p, /^One issuer above the limit$/);
    // CR-0061 (the second reading of the review): the company of this deck is also the issuer above the limit for one issuer. Its row as
    // a company breached nothing and said the issuer's amount a second time: it gives way, and the issuer's row speaks of the company
    assert.equal(row(p, /^One company in many places$/), undefined);
    // the plan exits six funds and sells none of the company's own shares or bonds: its share of the debt is no lower after it
    assert.equal(r.head, 'IN THE PLAN');
    assert.match(r.tag, /^Raises it to [\d.]+% of the debt$/);
    // CR-0061 (D484): the breaches of limits are seated first, so the six rows of this deck are the number of funds, the funds of one
    // category and four breaches; the plan acts on the first two (it exits six funds, one of them of the category). The rows on the
    // houses and on the issuer are in the plan and are no answer: one house stays above the cap, and the issuer is more of the debt
    assert.match(p.view.reason, /acts on two of the six points/);
    assert.deepEqual(p.rows.filter((x) => x.head === 'IN THE PLAN').map((x) => x.headline), ['More funds than separate ideas', 'Several funds doing one job', 'Fund houses above the cap', 'One issuer above the limit']);
    // a tag that says the plan lowers it is refused: the plan sells nothing that holds the company
    assert.ok(tagFaults(retag(p, /^One issuer above the limit$/, 'Lowers it to 40.83% of the debt'), d).some((t) => /, and the plan sells nothing that holds /.test(t)));
  });
});
