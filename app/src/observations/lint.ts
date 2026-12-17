// The lint of observation text (module M5a; docs/new-build/observation-rule-bank.md §5 and §4 item 10; D-029).
// It reports, never alters: a text that fails is returned unchanged with one finding per breach, each naming its rule.
// The dash rule reuses exports/pptx/text-lint.ts (D-029, also the deck's lint); the rules below add what §5 states for
// observation text and can be checked on the text alone. Not checked here, because they need a list the text does not
// carry: product yield claims, named market events, personal names, destination fund names in RO.

import { lintText } from '../exports/pptx/text-lint.ts';

/** The rule a finding breaks. D-029: the first four. */
export type ObservationLintRule =
  | 'dash' | 'hyphen used as a dash' | 'minus sign' | 'the word minus'
  | 'slide number' | 'unfilled placeholder' | 'not a value' | 'hindsight' | 'repeated sentence' | 'pointer length';

export type ObservationLintFinding = { rule: ObservationLintRule; text: string; message: string };

const HYPHEN_AS_DASH = /(?:^|\s)-{1,2}(?=\s|$)|[^\s-]--[^\s-]/;
const UNICODE_MINUS = /−/;
const WORD_MINUS = /\bminus\b/i;
const PLACEHOLDER = /\{[^{}]*\}/;
const NOT_A_VALUE = /\b(?:NaN|undefined|null)\b/;
const HINDSIGHT = /\b(?:missed opportunit(?:y|ies)|could have|should have|would have)\b/i;
/** §4 item 10: a SWOT pointer has at most 18 words. */
export const POINTER_MAX_WORDS = 18;
/** §5: a sentence of this many words or more may not repeat within a deck. */
export const REPEAT_MIN_WORDS = 8;

/** The findings for one sentence, title, pointer or footnote of observation text; [] when clean. */
export function lintObservationText(text: string): ObservationLintFinding[] {
  const out: ObservationLintFinding[] = [];
  const add = (rule: ObservationLintRule, message: string): void => { out.push({ rule, text, message }); };
  for (const m of lintText([{ text, context: 'text' }])) add(/slide number/.test(m) ? 'slide number' : 'dash', m);
  // An index's own name is spelled "NIFTY 500 - TRI": its hyphen is no dash of ours, so it never sets an analyst's edit aside.
  if (HYPHEN_AS_DASH.test(text.replace(/ - TRI\b/g, ' TRI'))) add('hyphen used as a dash', 'a hyphen-minus stands as a dash; it belongs only inside numbers and compound words');
  if (UNICODE_MINUS.test(text)) add('minus sign', 'a negative number takes a hyphen-minus, not the Unicode minus sign');
  if (WORD_MINUS.test(text)) add('the word minus', 'a negative number takes a hyphen-minus, not the word "minus"');
  const ph = PLACEHOLDER.exec(text);
  if (ph) add('unfilled placeholder', `the placeholder ${ph[0]} is not filled`);
  const nv = NOT_A_VALUE.exec(text);
  if (nv) add('not a value', `the text carries "${nv[0]}"`);
  const h = HINDSIGHT.exec(text);
  if (h) add('hindsight', `hindsight phrase "${h[0]}"`);
  return out;
}

/** A SWOT pointer: the text rules and at most 18 words. */
export function lintPointer(text: string): ObservationLintFinding[] {
  const out = lintObservationText(text);
  const words = wordsOf(text).length;
  if (words > POINTER_MAX_WORDS) out.push({ rule: 'pointer length', text, message: `${words} words, more than ${POINTER_MAX_WORDS}` });
  return out;
}

const wordsOf = (s: string): string[] => s.trim().split(/\s+/).filter((w) => w !== '');

/** Splits text into sentences at a full stop, question or exclamation mark followed by a space or the end. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s !== '');
}

/**
 * Sentences of eight or more words that occur more than once across the texts of one deck (§5). Compared after folding
 * case and spacing; reported once per repeat, at its second occurrence, in the texts' order.
 */
export function lintRepeats(texts: readonly string[]): ObservationLintFinding[] {
  const seen = new Set<string>();
  const out: ObservationLintFinding[] = [];
  for (const text of texts) {
    for (const s of sentencesOf(text)) {
      const words = wordsOf(s);
      if (words.length < REPEAT_MIN_WORDS) continue;
      const key = words.join(' ').toLowerCase();
      if (seen.has(key)) out.push({ rule: 'repeated sentence', text, message: `the sentence "${s}" is repeated` });
      else seen.add(key);
    }
  }
  return out;
}
