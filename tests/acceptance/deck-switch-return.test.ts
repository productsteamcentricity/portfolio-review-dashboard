// covers: AC-20 E-23
// CR-0077 at the join of the deck's pieces (review V-270): a plan that moves a scheme to its own Direct plan raises the weighted return
// by that plan's cost and by nothing else. Portfolio Analytics after the plan says so beside that return ("A scheme moved to its own
// Direct plan is the same fund: its return differs only by the plan's cost."), and so does the workbook's Rebalancing Analytics; the
// foot's own sentence on a switch gives way where the paragraph says it; and where the plan is nothing but switches of plan the
// averages are not said to move "with the mix as well as with the funds". A switch back to the Regular plan keeps the foot's sentence.
// Invented books in the spelling of a holdings report (tests/fixtures/platform-books.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { analyticsTexts } from '../helpers/commentary-checks.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { bothPlansBook, PLATFORM, switchBook } from '../fixtures/platform-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import { SAME_FUND } from '../../app/src/commentary/rebalancing-analytics.ts';
import { switchMarks, type SwitchMarks } from '../../app/src/commentary/scheme-switch.ts';
import { REBALANCING_ANALYTICS_SHEET } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';

const FOOT = 'A switch between two plans of one scheme is no change of fund.';
const MIX = 'with the mix as well as with the funds';
const FOCUSED = 'SBI Focused Fund - Regular Plan - Growth', MIDCAP = 'HDFC Mid Cap Fund - Growth';
const deck = (b: DeckBook, plan: (s: Store) => void): Promise<BookDeck> => deckOfBook(b, { channel: 'release', profile: 1, rebalance: plan });
/** Every text of Portfolio Analytics after the plan, its footnote among them. */
const post = (d: BookDeck): string => { const s = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-54:post'); assert.ok(s.length > 0, 'the deck has Portfolio Analytics after the plan'); return s.flatMap((x) => x.shapes.map((q) => q.text)).join('\n'); };
/** The paragraph of that slide on the weighted three-year return. */
const record = (d: BookDeck): string => { const p = analyticsTexts(d).filter((t) => t.at === 'C-54:post' && /three-year return/.test(t.text)); assert.equal(p.length, 1, `one paragraph gives the weighted three-year return: ${analyticsTexts(d).map((t) => `[${t.at}] ${t.text}`).join(' / ')}`); return p[0]!.text; };
/** The notes of the workbook's Rebalancing Analytics sheet. */
async function notes(d: BookDeck): Promise<string[]> {
  await d.store.exportWorkbook();
  const rows = sheetTable(sheetByName(readXlsx(d.wiring.last.xlsx!.bytes), REBALANCING_ANALYTICS_SHEET));
  const out = rows.filter((r) => r[0] === 'Note').map((r) => String(r[1] ?? ''));
  assert.ok(out.length >= 3, 'the sheet has its notes');
  return out;
}
const marks = (d: BookDeck): SwitchMarks => { const inp = deckInputsOf(d.store.get(), 'compute')!; return switchMarks(inp.review.holdings, inp.scenario!.after!.outcome); };
/** The sentence stands once on the slide, after the return it explains, and the foot does not say it a second time; the workbook has it. */
async function saysSameFund(d: BookDeck): Promise<string> {
  const p = record(d), at = p.indexOf(` ${SAME_FUND} `), from = p.indexOf('three-year return goes from');
  assert.ok(from >= 0, `the weighted three-year return moves: ${p}`);
  assert.ok(at > from, `the sentence follows the return it explains: ${p}`);
  assert.equal(post(d).split(SAME_FUND).length, 2, 'said once on the slide');
  assert.ok(!post(d).includes(FOOT), 'the foot does not say it a second time');
  assert.equal((await notes(d)).filter((n) => n === SAME_FUND).length, 1, 'the workbook says it once among its notes');
  return p;
}

for (const [name, part] of [['the whole of a scheme', 10000], ['half of a scheme', 5000]] as const) {
  test(`${name} moves to its own Direct plan and the plan does nothing else: the same fund, said beside the weighted return; no mix moves`, async () => {
    const d = await deck(switchBook(), move(PLATFORM.regular, part, [[PLATFORM.listedDirect, 10000]]));
    assert.deepEqual(marks(d), { toDirect: true, only: true });
    const p = await saysSameFund(d);
    assert.ok(!p.includes(MIX), `nothing but a switch of plan: the averages do not move with the mix: ${p}`);
    assert.match(p, /(?:This average of past records is|These averages of past records are) not a forecast\.$/);
  });
}

test('a switch to the Direct plan beside another move: the same fund is said, and the averages still move with the mix', async () => {
  const d = await deck(switchBook(), (s) => { move(PLATFORM.regular, 10000, [[PLATFORM.listedDirect, 10000]])(s); move(MIDCAP, 5000, [[FOCUSED, 10000]])(s); });
  assert.deepEqual(marks(d), { toDirect: true, only: false });
  assert.ok((await saysSameFund(d)).includes(MIX));
});

test('a scheme sold whole, part into its own Direct plan and part into another scheme: the part that moved is the same fund', async () => {
  const d = await deck(switchBook(), move(PLATFORM.regular, 10000, [[PLATFORM.listedDirect, 6000], [FOCUSED, 4000]]));
  assert.deepEqual(marks(d), { toDirect: true, only: false });
  assert.ok((await saysSameFund(d)).includes(MIX));
});

test('a switch back to the Regular plan: no word on the Direct plan\'s cost, and the foot keeps its sentence', async () => {
  const d = await deck(bothPlansBook(), move(PLATFORM.direct, 10000, [[PLATFORM.listedRegular, 10000]]));
  assert.deepEqual(marks(d), { toDirect: false, only: true });
  assert.ok(!post(d).includes(SAME_FUND));
  assert.ok(post(d).includes(FOOT), 'the foot says that a switch of plan is no change of fund');
  assert.ok(!record(d).includes(MIX), 'nothing but a switch of plan');
  assert.ok(!(await notes(d)).includes(SAME_FUND));
});

test('a plan without a switch of plan: nothing of this is said, and the paragraph is as before', async () => {
  const d = await deck(switchBook(), move(MIDCAP, 5000, [[FOCUSED, 10000]]));
  assert.deepEqual(marks(d), { toDirect: false, only: false });
  assert.ok(!post(d).includes(SAME_FUND) && !post(d).includes(FOOT));
  assert.ok(record(d).includes(MIX));
  assert.ok(!(await notes(d)).includes(SAME_FUND));
});
