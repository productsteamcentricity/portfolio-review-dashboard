// covers: W-115d1b
// W-115d1b (ticket item B11; ticket check 27 amendments 2 and 5; the Moderator's decisions D145 (3), D148, D150 (M7) and D151
// under the owner's delegation of 10 Dec 2026, he can overturn each): the permanent deck scan keeps each pattern's flags, catches
// every form of the must-catch list in any letter case on a slide and on a notes page, and raises none of the honest phrases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED, ASSERTED_W115B, ASSERTED_W115D, globalOf, HONEST_PHRASES, scanTexts, type ScanText } from '../../helpers/deck-engine-text-scan.ts';

/** The must-catch list: ticket B11's caught list, the drafter's forms and amendment 5's widenings. */
const MUST: readonly string[] = [
  // owner, parity row, live page, the default marks, ids (B11)
  'Owner ruled it.', 'Ask the Owner.', 'awaiting the owner', 'OWNER QUESTION', 'Parity row E-35.', 'as the parity row says', 'The live page shows it.',
  'as the Live Page does', 'Uses a Default value.', 'used by default', 'the bucket (default)', 'This wording is a default.', 'defaults awaiting the owner',
  '(D11)', '(E-142)', '(OD-4)', '(D126)', '(Q46)', '(D27a)', '(PD-64)', '(KI-342)', 'Per D126 it holds.', 'Decision D-123 applies.', 'Set 56 says so.',
  'see D27a', 'KI-342 open',
  // one voice (B11 and amendments 2, 5)
  'in section 3 of the review', 'ticked in Section 4', 'uploaded in SECTION 1', 'section 5 opens', 'the same cut-offs as the screen', 'as on the screen',
  'In the screen', 'shown on the Screen', 'the review screen', 'from the screen', "the screen's words", 'a finding fired', '2 did not fire',
  'Fired observations', 'DID NOT FIRE', 'the rule fires', '1 further pointer is not on the slide', 'Pointers are left out',
  'no test of this review feeds this quadrant', 'every other test that feeds it fired', 'Feeds this quadrant', 'their SWOT wording is not written yet',
  'fails the text check', '(four a quadrant, by materiality)', '(six rows at most, each family kept)', 'Each family kept.', 'ranked By Materiality',
  'Some tests are not built yet.', 'NOT BUILT', 'no rule of this family is built yet.',
  // W-156 (D163 (5)): the four forms the scan missed
  '1 other test does not fire.', 'the tests do not fire', 'This test is not yet built.', 'was never built', 'every finding with a text to print',
  'see sections 3 and 4', 'SECTIONS 3 AND 4', 'in sections 2',
];
const textsOf = (s: string): ScanText[] => [
  { part: 'ppt/slides/slide4.xml', slide: 4, c14: false, text: s },
  { part: 'ppt/notesSlides/notesSlide4.xml', slide: 4, c14: false, text: s },
];

test('B11: every form of the must-catch list is caught on a slide AND on its notes page, as written and in upper and lower case', () => {
  const missed: string[] = [];
  let caught = 0;
  for (const m of MUST) for (const s of new Set([m, m.toUpperCase(), m.toLowerCase()])) {
    // the id forms are case-sensitive by design (ticket B11: "ids (capitals, no i)"): tested as written only
    const idForm = /^\(?(?:D|E|Q|KI|OD|PD|CR|TC)-?\d|^Per D|^Decision D|^Set \d|^see D|^KI-/.test(m);
    if (idForm && s !== m) continue;
    const r = scanTexts(textsOf(s));
    const parts = new Set(r.hits.map((h) => h.part));
    if (parts.size === 2) caught++; else missed.push(s);
  }
  assert.deepEqual(missed, [], 'forms the scan misses');
  console.log(`# W-115d1b scan: ${caught} must-catch strings caught on slide and notes, 0 missed`);
});

test('B11: none of the honest phrases (the reference data\'s company names among them) is raised', () => {
  const raised = HONEST_PHRASES.flatMap((s) => scanTexts(textsOf(s)).hits.map((h) => `${h.form}: ${s}`));
  assert.deepEqual(raised, [], 'honest phrases raised');
  assert.ok(HONEST_PHRASES.length >= 26);
  console.log(`# W-115d1b scan: ${HONEST_PHRASES.length} honest phrases, 0 raised`);
});

test('amendment 5: each loop keeps the pattern\'s own flags (an /i form fires in upper case); "g" is added only when absent', () => {
  assert.equal(globalOf(/a/i).flags, 'gi');
  assert.equal(globalOf(/a/gi).flags, 'gi');
  assert.equal(globalOf(/a/).flags, 'g');
  for (const f of [...ASSERTED, ...ASSERTED_W115B, ...ASSERTED_W115D]) assert.ok(globalOf(f.re).flags.includes('g'), f.id);
  assert.equal(scanTexts(textsOf('THE REVIEW SCREEN')).hits.length, 2);
  // the id forms stay after the placeholder exemption (amendment 5): the C-05 placeholder's "(Q-07)" is not a hit
  assert.ok(ASSERTED_W115B.some((f) => f.id === 'decision-id') && !ASSERTED.some((f) => f.id === 'decision-id'));
});

test('W-156 (D163 (5); V-169a note): the sections form reports the whole "sections N and M", in any case', () => {
  const hit = (s: string) => scanTexts(textsOf(s)).hits.filter((x) => x.form === 'sections n').map((x) => x.match);
  assert.deepEqual(hit('see sections 3 and 4 of the review'), ['sections 3 and 4', 'sections 3 and 4']);
  assert.deepEqual(hit('SECTIONS 2 AND 5'), ['SECTIONS 2 AND 5', 'SECTIONS 2 AND 5']);
  assert.deepEqual(hit('in sections 2'), ['sections 2', 'sections 2']);
});
