// covers: CR-0020 (ticket W221) no lookbehind in the current dashboard's engine block: the helpers give the lookbehind's own result
// W-221 (review V-203 item 5): model/unpreceded.ts replaces each lookbehind the insight engine's bundle carried (the language
// lint's names, counts and sentences; the workbook's lone-surrogate rule; the PAN-shaped token). Node has lookbehind, so each
// helper is compared with the expression it replaces on a seeded set of texts built from the characters that matter.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execUnpreceded, precededBy, replaceUnpreceded, splitAfter } from '../../../app/src/model/unpreceded.ts';
import { cleanText } from '../../../app/src/exports/xlsx/xml.ts';
import { scrubText } from '../../../app/src/ingest/capital-gains.ts';
import { withoutNames, splitSentences } from '../../../app/src/insights/language/lint.ts';

let seed = 221;
const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const texts = (alphabet: string[], n: number, len: number): string[] => Array.from({ length: n }, () => Array.from({ length: 1 + rnd(len) }, () => alphabet[rnd(alphabet.length)]).join(''));

describe('W-221: the lookbehind helpers equal the lookbehind', () => {
  test('replace: a match after a refused character is no match; the search goes on from the next position', () => {
    for (const t of texts(['a', 'b', '1', ' ', '.', 'ab', 'Name', 'xName'], 2000, 12)) {
      assert.equal(replaceUnpreceded(t, /ab(?![A-Za-z0-9])/g, precededBy(/[A-Za-z0-9]/), ' N '), t.replace(/(?<![A-Za-z0-9])ab(?![A-Za-z0-9])/g, ' N '), t);
      assert.equal(replaceUnpreceded(t, /a+/g, precededBy(/[b1]/), '_'), t.replace(/(?<![b1])a+/g, '_'), t);
    }
  });
  test('exec: the first accepted match, as the lookbehind finds it', () => {
    for (const t of texts(['one ', '1 ', '2', '.', ',', 'x', 'fund', 'funds', ' '], 2000, 8)) {
      const a = execUnpreceded(t, /\b(?:one|1)\s+funds\b/gi, precededBy(/[\d.,]/));
      const b = /(?<![\d.,])\b(?:one|1)\s+funds\b/i.exec(t);
      assert.deepEqual(a ? [a.index, a[0]] : null, b ? [b.index, b[0]] : null, t);
    }
  });
  test('split: at each run of white space after an end of sentence', () => {
    for (const t of texts(['a', '.', '!', '?', ' ', '  ', '\t', 'b.'], 2000, 14)) assert.deepEqual(splitAfter(t, '.!?'), t.split(/(?<=[.!?])\s+/), JSON.stringify(t));
  });
  test('the rules that use them: lone surrogates, PAN-shaped tokens, names and sentences', () => {
    const ILL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
    for (const t of texts(['a', '\uD83D', '\uDE00', '\u0001', ' ', '\uFFFF'], 2000, 10)) assert.equal(cleanText(t), t.replace(ILL, ''), JSON.stringify(t));
    const PAN = /(?<![A-Za-z0-9])[A-Z]{3}[ABCFGHJLPT][A-Z](?:[ \xA0-]{1,3}[0-9]{4}(?:[ \xA0-]{1,3})?|[0-9]{4}[ \xA0-]{1,3})[A-Z](?![A-Za-z0-9])/g;
    for (const t of ['ABCPD 1234 E', 'xABCPD 1234 E', 'ABCPD 1234 E ABCPD-1234-F', '1ABCPD 1234E']) assert.equal(scrubText(t).text.includes('ABCPD') ? 1 : 0, t.replace(PAN, '#').includes('ABCPD') ? 1 : 0, t);
    assert.equal(withoutNames('HDFC Bank and XHDFC Bank, HDFC Bank.', ['HDFC Bank']), ' NAME  and XHDFC Bank,  NAME .');
    assert.deepEqual(splitSentences('Rs 3.27 Cr sits in HDFC Bank Ltd. and two more. The rest is debt!  Done?'), ['Rs 3.27 Cr sits in HDFC Bank Ltd. and two more.', 'The rest is debt!', 'Done?']);
  });
});
