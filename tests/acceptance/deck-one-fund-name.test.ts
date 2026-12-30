// covers: AC-20 E-23
// CR-0064 at the join of the deck's pieces: one name for one fund on every slide. A sentence (commentary/say.ts) names a fund as its
// line in Portfolio Analytics does (engine/match/scheme-key.ts, schemeName): without its plan and option, in the spelling of the fund
// lists ("X Fund(G)-Direct Plan") and in the platform's ("X Fund - Direct Plan - Growth"). Before, a sentence took ONE ending off, so a
// Direct plan read "X Fund(G)" in Portfolio Observations beside "X" in Portfolio Analytics. Invented books (tests/fixtures/platform-books.ts).
// Not here: the slides of the CIO pages (C-45 to C-49) and the cost lines, which name a fund by their own view model: CR-0064, section 8.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, type BookDeck } from '../helpers/deck-books-run.ts';
import { advisingOf, analyticsTexts } from '../helpers/commentary-checks.ts';
import { bothPlansBook, PLATFORM } from '../fixtures/platform-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { Said } from '../../app/src/commentary/say.ts';
import { schemeName } from '../../app/src/engine/match/scheme-key.ts';

test('a sentence names a fund without its plan and option, however the file writes them', () => {
  const said = new Said('crore');
  for (const [written, name] of [
    ['Axis Large Cap Fund-Reg(G)', 'Axis Large Cap'], ['Axis Large Cap Fund(G)-Direct Plan', 'Axis Large Cap'],
    [PLATFORM.listedRegular, 'ICICI Pru Large Cap'], [PLATFORM.listedDirect, 'ICICI Pru Large Cap'],
    [PLATFORM.regular, 'ICICI Prudential Large Cap'], [PLATFORM.direct, 'ICICI Prudential Large Cap'],
  ] as const) {
    assert.equal(said.fund(written), name, written);
    assert.equal(said.fund(written), schemeName(written), `${written}: the name of Portfolio Analytics' line`);
  }
});

/** The book with the two plans of its scheme as the fund lists write them. */
const listed = (b: DeckBook): DeckBook => ({ ...b, id: `${b.id}-listed` as never, book: b.book.map((r) => ({ ...r, name: r.name === PLATFORM.regular ? PLATFORM.listedRegular : r.name === PLATFORM.direct ? PLATFORM.listedDirect : r.name })) });
/** The names of the fund lines of a slide type's fund tables. */
const fundLines = (d: BookDeck, id: string): string[] => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id).flatMap((s) => s.tables.filter((t) => /funds table/.test(t.name)).flatMap((t) => t.rows.slice(1).map((r) => r.cells[0]!.text)));
/** The sentences that say.ts writes: the Snapshot, the Observations, the insight lines and the paragraphs of the analytics; not the CIO pages. */
const sentences = (d: BookDeck): Array<{ at: string; text: string }> => [...advisingOf(d), ...analyticsTexts(d)].filter((t) => !/^C-4[5-9]\b/.test(t.at));

const SCHEME = /ICICI Pru(?:dential)? Large Cap/;
for (const [what, book, short] of [
  ['the platform\'s spelling', bothPlansBook(), 'ICICI Prudential Large Cap'],
  ['the fund lists\' spelling', listed(bothPlansBook()), 'ICICI Pru Large Cap'],
] as const) {
  test(`both plans of a scheme held, in ${what}: every sentence names the scheme as its line in Portfolio Analytics does`, async () => {
    const d = await deckOfBook(book, { channel: 'release', profile: 1, toggles: true });
    const lines = fundLines(d, 'C-54');
    assert.equal(lines.filter((n) => n.startsWith('ICICI Pru')).join(' / '), short, `the scheme has one line in Portfolio Analytics, of this name: ${lines.join(' / ')}`);
    // the scheme, not its fund house ("ICICI Prudential Mutual Fund")
    const naming = sentences(d).filter((t) => SCHEME.test(t.text));
    assert.ok(naming.length > 0, 'the deck names the scheme in a sentence');
    for (const t of naming) {
      // every mention is that name, and nothing of a plan or an option follows it
      assert.deepEqual([...new Set(t.text.match(new RegExp(SCHEME.source, 'g')))], [short], `${t.at}: ${t.text}`);
      assert.doesNotMatch(t.text, new RegExp(`${short}(?:\\s+Fund\\b|\\s*\\(G\\)|\\s*-\\s|\\s+(?:Growth|Direct|Regular)\\b)`), `${t.at}: ${t.text}`);
    }
  });
}
