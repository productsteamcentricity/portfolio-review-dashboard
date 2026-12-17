// covers: W-115a2
// W-115a2 fix round (the Moderator's decision D140 (1) under the owner's delegation of 10 Dec 2026; he can overturn it): the
// SWOT box says where a quadrant's findings can be read ONLY when that is true for all of them, from what THIS deck's
// Observations and Review Snapshot slides print (observation ids, never words): all on the Observations slide; all on the
// Review Snapshot and not on the Observations slide; on neither; any mixed case prints no where-sentence. Review V-150b F1
// (its family V07: a picked deck with no Observations slide whose Snapshot prints the three texts) and V-150a F1 (mixed).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckTexts, scanDeck } from '../helpers/deck-engine-text-scan.ts';
import { families, fullDeckOf, type Fam } from '../helpers/w115a-families.ts';
import { emptyBoxText, whereOf, type C14Input } from '../../app/src/exports/pptx/components/C-14-swot.ts';

const LEAD = '3 findings belong here.';
const f16 = (): Fam => families().find((x) => x.id === 'F16-shares-partial-lookthrough')!;

async function swotAndSnapshot(f: Fam): Promise<{ box: string; snapshot: string[]; hits: number }> {
  const { bytes, names } = await fullDeckOf(f);
  const texts = await deckTexts(bytes);
  const box = texts.find((x) => x.c14 && x.text.startsWith('3 findings belong here'))!.text;
  const r = await scanDeck(bytes, names);
  // the finding texts printed outside the SWOT slide (in these picked decks only the Review Snapshot prints them)
  // C-14's own hits (slide and notes). A picked deck without the Observations slide also shows a pre-existing C-07 line
  // (screen-deck.ts noObservations: "... the observations are in section 3 of the review"), outside this piece: reported to
  // the Moderator, not asserted here.
  return { box, snapshot: texts.filter((x) => !x.c14 && !x.part.includes('notes') && /Diagnosis: /.test(x.text)).map((x) => x.text), hits: r.c14.length };
}

// W-185 (D211 (e), the Moderator's decision under the owner's delegation of 10 Dec 2026): the deck's C-14 prints the live page's SWOT,
// no longer the rule-bank pointers, so no deck carries this box; the where-sentence stays tested on renderC14 and whereOf below.
describe('C-14 where-sentence through the real store (F16: CON-01, CON-04 and CON-06 feed Weaknesses with no SWOT wording)', { skip: 'W-185: C-14 no longer draws the rule-bank pointers (D211 (e))' }, () => {
  test('the full deck: all three on the Observations slide', async () => {
    const r = await swotAndSnapshot(f16());
    assert.equal(r.box, `${LEAD} They are on the Observations slide.`);
    assert.equal(r.hits, 0);
  });
  test('V07: a picked deck with the Review Snapshot and no Observations slide: the Snapshot prints the three, so the box says so', async () => {
    // was (first Gate A) "... Their texts are not in this deck." while the Snapshot printed them; base "... They are in section 3 of the review, not in this deck."
    const r = await swotAndSnapshot({ ...f16(), id: 'V07-no-observations-slide', picks: ['C-07', 'C-08', 'C-14'] });
    assert.equal(r.box, `${LEAD} They are on the Review Snapshot slide.`);
    assert.ok(r.snapshot.length >= 3, `the Snapshot prints the three findings: ${JSON.stringify(r.snapshot)}`);
    console.log(`# W-115a2 V07 Snapshot: ${JSON.stringify(r.snapshot).slice(0, 600)}`);
    assert.equal(r.hits, 0);
  });
  test('a picked deck with neither slide: their texts are not in this deck', async () => {
    const r = await swotAndSnapshot({ ...f16(), id: 'neither', picks: ['C-08', 'C-14'] });
    assert.equal(r.box, `${LEAD} Their texts are not in this deck.`);
    assert.equal(r.snapshot.length, 0);
    assert.equal(r.hits, 0);
  });
});

describe('C-14 where-sentence: the mixed and unknown cases print no where-sentence (V-150a F1)', () => {
  const ids = ['a', 'b', 'c'];
  test('whereOf by id', () => {
    assert.deepEqual(whereOf(ids, { snapshotIds: new Set() }, new Set(ids)), { slide: 'Observations' });
    assert.deepEqual(whereOf(ids, { observationsInDeck: false, snapshotIds: new Set(ids) }), { slide: 'Review Snapshot' });
    assert.deepEqual(whereOf(ids, { snapshotIds: new Set(ids) }, new Set()), { slide: 'Review Snapshot' }, 'left out of the Observations slide, printed on the Snapshot');
    assert.equal(whereOf(ids, { observationsInDeck: false, snapshotIds: new Set() }), 'not-in-deck');
    assert.equal(whereOf(ids, { snapshotIds: new Set() }, new Set(['a', 'b'])), null, 'two on the Observations slide, one nowhere: mixed');
    assert.equal(whereOf(ids, { snapshotIds: new Set(['c']) }, new Set(['a', 'b'])), null, 'two on the Observations slide, one on the Snapshot only: mixed');
    assert.equal(whereOf(ids, { observationsInDeck: false, snapshotIds: new Set(['a']) }), null, 'one on the Snapshot, two nowhere: mixed');
    assert.equal(whereOf(ids, { observationsInDeck: false }), null, 'the Snapshot not known: no where-sentence');
  });
  test('the box of the mixed case: the count only (was "... Their texts are not in this deck.", untrue for the two on the slide)', () => {
    const obs = (id: string) => ({ observation: { id, ruleId: 'CON-04', swot: ['W'] }, pointers: {} });
    const input = { composition: { swot: { S: { pointers: [] }, W: { pointers: [] }, O: { pointers: [] }, T: { pointers: [] } }, shown: ids.map(obs), suppressed: [], notFired: [] }, vm: { notFired: [], notTested: [] }, rules: [], snapshotIds: new Set<string>() } as unknown as C14Input;
    assert.equal(emptyBoxText('W', input, new Set(['a', 'b'])), LEAD);
    assert.equal(emptyBoxText('W', input, new Set(ids)), `${LEAD} They are on the Observations slide.`);
  });
});
