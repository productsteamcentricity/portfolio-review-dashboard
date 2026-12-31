// covers: D-039
// CR-0038: the footnote and the plain words of the allocation and analytics slides (app/src/exports/pptx/deck-notes.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutToWidth, deckFootnote, headerUnit, plainFigure, plainInsight, plainNote, plainReading, proposedTitle, staleSentence, uploadSentence } from '../../../app/src/exports/pptx/deck-notes.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { fig, missing } from './sample-vm.ts';
import { PARTIAL_NOTE } from '../../../app/src/views/note-mark.ts';

test('the footnote: each sentence once, in order, in its fullest form that fits; the rest reported', () => {
  assert.deepEqual(deckFootnote(['One.', null, 'Two.', 'One.', ''], cambria), { text: 'One. Two.', dropped: [] });
  const long = 'A plain synthetic sentence that takes much of the line. '.repeat(3).trim();
  const one = deckFootnote(['First.', [long.repeat(2), 'Short form.'], 'Last.'], cambria, 1);
  assert.equal(one.text, 'First. Short form. Last.');
  const two = deckFootnote([long, `${long} B.`, `${long} C.`, 'Last.'], cambria, 1);
  assert.deepEqual([two.text, two.dropped], [`${long} Last.`, [`${long} B.`, `${long} C.`]]);
});

test('no marker beside a figure, and none explained; a dash is "NA"', () => {
  assert.equal(plainInsight('Largest is 41.25%* and 8.77%* (partial coverage, stale data).'), 'Largest is 41.25% and 8.77%.');
  assert.equal(plainNote(PARTIAL_NOTE), null);
  assert.equal(plainNote('A dash marks a figure that is missing.'), 'NA marks a figure that is missing.');
  assert.equal(plainNote('Why a dash: no date.'), 'Why NA: no date.');
  assert.equal(plainNote('* The data is old.'), 'The data is old.');
  assert.equal(plainFigure(fig('a', 1.5, '1.50', { marker: 'p' })), '1.50');
  assert.equal(plainFigure(missing('b', 'NOT AVAILABLE IN SUPPLIED DATA')), 'NA');
  assert.equal(staleSentence([fig('a', 1, '1.00', { marker: 's' })]), 'Some figures rest on older data.');
  assert.equal(staleSentence([fig('a', 1, '1.00')]), null);
});

test('the unit of a header with the rupee sign, never "(L)" or "(Cr.)"', () => {
  assert.deepEqual(['CMV (Cr.)', 'CMV (L)', 'CMV (Lakhs)', '% CMV'].map((h) => headerUnit(h, '\u20B9 Lakh')), ['CMV (\u20B9\u00A0Lakh)', 'CMV (\u20B9\u00A0Lakh)', 'CMV (\u20B9\u00A0Lakh)', '% CMV']);
});

test('uploads by count; the proposed title; a name cut with an ellipsis', () => {
  assert.equal(uploadSentence([], ['fund', 'funds']), null);
  assert.match(uploadSentence([{ mark: 'uploaded factsheet' }, { mark: 'uploaded factsheet' }] as never, ['fund', 'funds'])!, /^2 funds are read from an /);
  assert.equal(proposedTitle('Overlap Matrix'), 'Overlap Matrix (Proposed)');
  assert.equal(cutToWidth('Short', 100, 10, false, cambria), 'Short');
  const cut = cutToWidth('A Synthetic Fund Name Of Many Words', 90, 10, false, cambria);
  assert.ok(cut.endsWith('...') && cambria.width(cut, 10, false) <= 90, cut);
});

test('the readings of a fund in plain words; every other word and figure stands', () => {
  assert.equal(plainReading('Consistent outperformer; Overlapping exposure'), 'Ahead of peers; overlaps other funds');
  assert.equal(plainReading('Persistent underperformer'), 'Behind peers');
  assert.equal(plainReading('3 funds are sub-scale and 17.29% is held.'), '3 funds are small and 17.29% is held.');
  assert.equal(plainReading('nothing to say'), 'nothing to say');
});
