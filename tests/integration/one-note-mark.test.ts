// covers: AC-20 E-25 E-80
// CR-0086 (the owner, 31 Dec 2026: "only use asterisk symbol for notes *. Don't use complicated symbols for note making"): every text of the
// decks, the workbooks and the page's sections of the fixture books is read; the only mark that points to a note is "*", it stands once,
// straight after the figure or the name, and wherever it stands a note that opens with it stands on the same slide, sheet or screen.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runNew } from '../parity/both-new.ts';
import { runLive } from '../parity/both-live.ts';
import { deckDataInput } from '../fixtures/deck-data-book.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';
import { deckOfBook, move } from '../helpers/deck-books-run.ts';
import { familyBook } from '../fixtures/deck-books.ts';
import { deckLines, bookLines } from '../helpers/metric-statements.ts';
import { htmlLines, screenLines, type Line } from '../helpers/screen-text.ts';
import { SOLD, STAGES_BOOK, sellWhole, transactions } from '../helpers/plan-stages-book.ts';
import { NOTE_MARK } from '../../app/src/views/note-mark.ts';

/** Every other mark this project has printed: a dagger, a section sign, a raised letter or digit, a letter in brackets, a letter straight after a figure, a doubled or numbered asterisk. */
const OTHER: ReadonlyArray<readonly [string, RegExp]> = [
  ['a symbol', /[\u2020\u2021\u00a7\u00b9\u00b2\u00b3\u2070-\u209f\u1d2c-\u1d6a]/],
  ['a letter in brackets', /(?:[\d%]|NA|\u2014) ?\((?:w|a|b|c|d|p|s)\)|\((?:w|p)\)|\[[a-z]\d*\]/],
  ['a letter after a figure', /(?:^|[\s|])(?:-?[\d,]+\.\d+%?|NA)(?:a|\s?[bcdpsw])(?=$|[\s|,;.])/],
  ['a letter that opens a note', /(?:^|\. )[acdpsw]: |\bmarked (?:a|c|d|p|s|w)\b|\b[psw] marks\b/],
  ['two asterisks', /\*\s?\*/],
  ['an asterisk with a letter or a number', /\*[\p{L}\p{N}]/u],
];
/** The month's market slides are the vendor's own pictures of its tables, with its own words; its editor tells the analyst how to type bold. */
const VENDOR = /\*Data as on|^10Y Equity Returns\*|\*\*two stars\*\*/;
const marksOf = (lines: readonly Line[]): string[] => lines.filter((l) => !VENDOR.test(l.text)).flatMap((l) => OTHER.filter(([, re]) => re.test(l.text)).map(([what, re]) => `${what}: ${l.place}: ${re.exec(l.text)![0]} in ${l.text.slice(0, 160)}`));
const isNote = (t: string): boolean => /(?:^|[\s|])\* [A-Z\d]/.test(t);
/** The places that show the mark after a figure or a name and have no note that opens with it. */
function unexplained(lines: readonly Line[]): string[] {
  const at = new Map<string, Line[]>();
  for (const l of lines) if (!VENDOR.test(l.text)) at.set(l.place, [...(at.get(l.place) ?? []), l]);
  return [...at].filter(([, ls]) => ls.some((l) => /[^\s*|]\*/.test(l.text)) && !ls.some((l) => isNote(l.text))).map(([p, ls]) => `${p}: ${ls.find((l) => /[^\s*|]\*/.test(l.text))!.text.slice(0, 160)}`);
}

describe('CR-0086: one mark for a note, the asterisk', () => {
  test('the reader finds each of the marks used before', () => {
    const said = (t: string): number => marksOf([{ place: 'x', text: t }]).length;
    for (const t of ['7.21% (w)', '7.21% (w)\u2020', 'Sample Fund\u2020', 'Sample Fund \u2021', 'Equity\u00a7', '0.18p', '6.90 s', 'Equity | 1.55p | 2.00', '12.00% (c)', '3.00% (a)', 'NA (p)', '[a]', 'p: invested value', 'A figure marked p covers', 's marks an older figure',
      '** Tax implication', '*Product is', '*1', '0.18**']) assert.ok(said(t) > 0, t);
    for (const t of ['7.21%*', 'Sample Fund*', '* Total rows: XIRR and BMXIRR are averages.', 'Total | 3.10* | 100.00%*', 'Sample Fund-Reg(G)', 'Plan (a new fund)', '0.35 s-curve', 'NA']) assert.equal(said(t), 0, t);
    assert.equal(NOTE_MARK, '*');
  });

  const check = async (what: string, lines: readonly Line[], marked = true): Promise<void> => {
    assert.ok(lines.length > 50, `${what}: ${lines.length} lines read`);
    assert.deepEqual(marksOf(lines), [], what);
    assert.deepEqual(unexplained(lines), [], `${what}: a mark without its note`);
    if (marked) assert.ok(lines.some((l) => /[^\s*|]\*/.test(l.text)), `${what}: the mark is used`);
  };

  for (const [id, input] of [['a base file alone', () => secondInput('base')], ['transactions for a part', () => deckDataInput('partial')], ['transactions', () => secondInput('irr')]] as const) {
    test(`${id}: the family's deck, each client's, the workbook and the page`, async () => {
      const r = await runNew(input());
      await check(`${id}, deck`, await deckLines(r.deck));
      for (const c of r.clientDecks) await check(`${id}, deck of ${c.client}`, await deckLines(c.deck), false);
      await check(`${id}, workbook`, bookLines(r.book), false);
      await check(`${id}, page`, await screenLines(r.store));
    });
  }

  for (const [id, input] of [['a base file alone', () => deckDataInput('base')], ['transactions for a part', () => secondInput('partial')], ['transactions', () => deckDataInput('irr')]] as const) {
    test(`the current dashboard, ${id}: its deck, workbook and page (W-324)`, async () => {
      const r = await runLive(input());
      await check(`current, ${id}, deck`, await deckLines(r.deck));
      await check(`current, ${id}, workbook`, bookLines(r.book));
      await check(`current, ${id}, page`, htmlLines(r.html));
    });
  }

  test('a plan that buys a Direct plan: the after-plan slides, the workbook and the page', async () => {
    const b = familyBook(), from = b.book.find((r) => /Large Cap/.test(r.name))!.name;
    const d = await deckOfBook(b, { channel: 'release', profile: 1, rebalance: move(from, 10000, [['SBI Focused Fund(G)-Direct Plan', 10000]]) });
    await check('plan, deck', await deckLines(d.bytes));
    await d.store.exportWorkbook();
    await check('plan, workbook', bookLines(d.wiring.last.xlsx!.bytes), false);
    await check('plan, page', await screenLines(d.store));
  });

  test('a plan whose sales wait for a later date: Cost and Tax Impact, What to Sell, and When, the sheet and section 6 (CR-0082)', async () => {
    const d = await deckOfBook({ id: 'stages', title: 'the two ways', holdings: STAGES_BOOK.book.length, members: 2, distributors: 1, book: STAGES_BOOK.book }, { channel: 'release', profile: 1,
      rebalance: (s) => { transactions(STAGES_BOOK)(s); sellWhole([...SOLD])(s); } });
    await d.store.exportWorkbook();
    const deck = await deckLines(d.bytes), book = bookLines(d.wiring.last.xlsx!.bytes), page = await screenLines(d.store);
    for (const [what, lines] of [['deck', deck], ['workbook', book], ['page', page]] as const) {
      assert.ok(lines.some((l) => /surcharge alone/.test(l.text)), `${what}: the two ways are there`);
      await check(`two ways, ${what}`, lines, false);
    }
  });
});
