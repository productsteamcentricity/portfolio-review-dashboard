// covers: D-029 REQ-047 M5a
// The lint of observation text (app/src/observations/lint.ts; rule bank §5, §4 item 10; D-029): one refused text for
// each D-029 rule and each other rule it checks; clean text passes; the text is never altered.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { lintObservationText, lintPointer, lintRepeats } from '../../../app/src/observations/lint.ts';

const rules = (t: string) => lintObservationText(t).map((f) => f.rule);

describe('D-029', () => {
  test('an en or em dash in a sentence', () => {
    assert.deepEqual(rules('Two funds overlap – heavily.'), ['dash']);
    assert.deepEqual(rules('Two funds overlap — heavily.'), ['dash']);
  });
  test('the missing-value marker inside a sentence (allowed only alone in a cell or tile)', () => {
    assert.deepEqual(rules('The return is — for this fund.'), ['dash']);
    assert.deepEqual(rules('—'), ['dash']);
  });
  test('a hyphen standing as a dash', () => {
    assert.deepEqual(rules('Two funds overlap - heavily.'), ['hyphen used as a dash']);
    assert.deepEqual(rules('Two funds overlap--heavily.'), ['hyphen used as a dash']);
    assert.deepEqual(rules('The fund trails the NIFTY 500 - TRI.'), [], 'an index\'s own name');
  });
  test('a negative number with the Unicode minus sign, or the word minus', () => {
    assert.deepEqual(rules('The fund returned −3.2% against its benchmark.'), ['minus sign']);
    assert.deepEqual(rules('The fund returned minus 3.2% against its benchmark.'), ['the word minus']);
  });
  test('clean text passes: a hyphen-minus in a number and in a compound word', () => {
    assert.deepEqual(rules('The large-cap fund returned -3.2% over 3 years, a 1.5-point gap.'), []);
  });
});

describe('rule bank §5 and §4 item 10', () => {
  test('an unfilled placeholder, a value that is not one, a hindsight phrase, a slide number', () => {
    assert.deepEqual(rules('The pair shares {pct} of holdings.'), ['unfilled placeholder']);
    assert.deepEqual(rules('The pair shares NaN of holdings.'), ['not a value']);
    assert.deepEqual(rules('The client could have sold earlier.'), ['hindsight']);
    assert.deepEqual(rules('See slide 9 for the detail.'), ['slide number']);
  });
  test('a pointer of more than 18 words', () => {
    const p = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen';
    assert.deepEqual(lintPointer(p).map((f) => f.rule), ['pointer length']);
    assert.deepEqual(lintPointer(p.split(' ').slice(0, 18).join(' ')), []);
  });
  test('a sentence of eight or more words repeated across a deck; a seven-word one may repeat', () => {
    const eight = 'The two largest funds hold the same stocks.';
    const seven = 'The two largest funds hold similar stocks.';
    assert.deepEqual(lintRepeats([`${eight} More.`, `First. ${eight.toUpperCase()}`]).map((f) => f.rule), ['repeated sentence']);
    assert.deepEqual(lintRepeats([seven, seven]), []);
  });
  test('the finding carries the text as given', () => {
    const t = 'Overlap — high.';
    assert.equal(lintObservationText(t)[0]!.text, t);
  });
});
