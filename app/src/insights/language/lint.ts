// The lints of the insight language (W-200; the owner's rules 9.1 and the ticket's rules of the language, FRAMEWORK c).
// Each check reports the rule it breaks and the text; nothing is altered. The observation lint (observations/lint.ts:
// dashes, hyphen as a dash, minus, placeholders, NaN, hindsight, repeated sentences) is reused as it is; the rest is added
// here because it is checkable on the text. Word lists marked "default awaiting the owner" are the worker's.

import { lintObservationText, lintRepeats, sentencesOf, type ObservationLintRule } from '../../observations/lint.ts';
import { ADVICE_WORDS } from '../../observations/compose.ts';
import type { EvidenceClass } from '../finding.ts';
import { COUNT_ADJECTIVES, COUNT_NOUNS } from './format.ts';
import { execUnpreceded, precededBy, replaceUnpreceded, splitAfter } from '../../model/unpreceded.ts';

export type LanguageLintRule = ObservationLintRule
  | 'percentage points' | 'rupee format' | 'mixed rupee units' | 'share decimals' | 'too many numbers' | 'date format'
  | 'advice word' | 'market event' | "label not the owner's" | 'rank printed' | 'filler' | 'generic statement'
  | 'chart narration' | 'no client figure' | 'inference on a fact' | 'unmarked inference' | 'same opener'
  // W-201 (D237.4, D237.5, E)
  | 'too many sentences' | 'too many words' | 'small count in digits' | 'recurring marker' | 'base changed' | 'repeated figure'
  // W-205 round 4
  | 'count agreement'
  // W-223: a part of a sentence template ([?flag ...], [ ... ], {kind:path}) printed as it stands
  | 'template marker';

export type LanguageLintFinding = { rule: LanguageLintRule; text: string; message: string };

/** At most this many numbers in one sentence. */
export const MAX_NUMBERS = 4;

const PP = /\bp\.?p\.?\b|\bppts?\b|\bpts?\b|percentage points?|\d\s?pt\b/i;
const RS_NO_AMOUNT = /\bRs\.?(?!\s\d)/;
// W-205: an amount under Rs 1 lakh prints in whole rupees ("Rs 32,550"), so a whole number under 1,00,000 needs no unit
const RS_NO_UNIT = /\bRs\s(?!(?:\d{1,2},\d{3}|\d{1,3})(?![\d,.]))\d[\d,]*(?:\.\d+)?(?!\d|\.\d|\s(?:Cr|lakh)\b)/;
const CR_DECIMALS = /\bRs\s\d[\d,]*(?:\.\d(?!\d)|(?!\.))\sCr\b|\bRs\s\d[\d,]*\.\d{3,}\sCr\b/;
const LAKH_DECIMALS = /\bRs\s\d[\d,]*(?:\.\d{2,})?\slakh\b|\bRs\s\d[\d,]*\slakh\b/;
const OTHER_RUPEE = /₹|\bINR\b|\bcrores?\b|\blakhs\b|\blacs?\b|\bRs\.\s/i;
/** W-223: a template's own marks: a conditional or context segment's bracket, or a slot's brace. */
const TEMPLATE_MARK = /\[\?|[[\]{}]/;
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/;
/** Q-65: no named market event and no geopolitical claim. Default awaiting the owner: the list. */
const MARKET_EVENT = /\b(?:wars?|elections?|union budget|pandemic|covid|tariffs?|sanctions?|geopolitic\w*|crisis|recession|invasion|rate (?:cut|hike)s?|the fed|federal reserve|rbi policy|brexit|crash)\b/i;
/** The owner's labels are the only readings printed (ticket, 18 Dec 2026): these are refused. "on average" is no label. */
const NOT_OWNER_LABEL = /\bearns? its place\b|\bneeds? review\b|\breview\b|\bduplicates?\b|\btoo small\b|\baverage\b/i;
const RANK = /\brank(?:s|ed|ing)?\b|\bscreener\b|\bquartiles?\b/i;
/** Adjectives and fillers that carry no fact. Default awaiting the owner: the list. */
const FILLER = /\b(?:significant(?:ly)?|substantial(?:ly)?|robust|notabl[ey]|importantly|worth noting|in conclusion|overall|very|highly|clearly|crucial|essential|delve|landscape|holistic|seamless|comprehensive|well-diversified|meaningful(?:ly)?|remarkabl[ey]|impressive|excellent|healthy|solid|strong(?:ly)?|weak(?:er|est|ly)?|massive|huge|alarming(?:ly)?|worrying(?:ly)?)\b/i;
const GENERIC = /\bdiversification is\b|\bmarkets? (?:are|can be|remain) volatile\b|\bpast performance\b|\blong[- ]term investors?\b|\bperiodic rebalancing\b|\bstay invested\b|\btime in the market\b|\bin today's market\b|\bit is important to\b|\binvestors (?:need|must)\b/i;
const CHART = /\b(?:the|this) (?:chart|graph|table|figure)(?: above| below)? (?:shows?|illustrates?|depicts?)\b|\bas (?:shown|seen|illustrated)\b|\bthe (?:chart|graph)\b/i;
/** How an inference is marked (FRAMEWORK c): a fact never carries these; a moderate or data-limited finding always does. */
export const INFERENCE_MARKERS: readonly RegExp[] = [
  /\bas reported\b/i, /\bas the scheme names state\b/i, /\bgoing by the scheme names\b/i, /\bfrom the scheme names\b/i, /\bthe scheme names? states?\b/i, /\blooked through\b/i, /\bto be confirmed\b/i,
  /\bappears?\b/i, /\bcovers? [\d.,]+%/i, /\bthe cost section assumes\b/i, /\bon the [\d.,]+%/i, /\bwith a reading\b/i,
];

const TENORS = /\b(?:one|three|five)(?:(?:,\s*|\s+and\s+)(?:one|three|five))*[\s-]years?\b/gi;
const DATE = /\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\b/g;
const NUMERIC = /\d[\d,]*(?:\.\d+)?/g;
const WORD_NUMBERS: Readonly<Record<string, number>> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const WORD = /\b(?:two|three|four|five|six|seven|eight|nine)\b/gi;
const LEAD_ONE = /^(?:One|Zero)\b/;

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text with the given names blanked (longest first), so a number in a fund's name is no figure of ours. */
export function withoutNames(text: string, names: readonly string[]): string {
  let t = text;
  // W-221: no lookbehind (model/unpreceded.ts): a name that follows a letter or digit is no match, as before
  for (const n of [...new Set(names)].filter((x) => x.trim() !== '').sort((a, b) => b.length - a.length)) t = replaceUnpreceded(t, new RegExp(`${escape(n)}(?![A-Za-z0-9])`, 'g'), precededBy(/[A-Za-z0-9]/), ' NAME ');
  return t;
}

/** The numbers a sentence states, as digit strings in order (a date counts once, as "date"). Tenor words ("over one and
 * three years") name a period, not a figure; a name's own digits are not counted. */
export function numberTokens(sentence: string, names: readonly string[] = []): string[] {
  let t = withoutNames(sentence, names).replace(TENORS, ' TENOR ');
  const out: string[] = [];
  t = t.replace(DATE, () => { out.push('date'); return ' DATE '; });
  const lead = LEAD_ONE.exec(t.trim());
  if (lead) out.push(lead[0] === 'One' ? '1' : '0');
  for (const m of t.matchAll(NUMERIC)) out.push(m[0].replace(/,/g, ''));
  for (const m of t.matchAll(WORD)) out.push(String(WORD_NUMBERS[m[0].toLowerCase()]));
  return out;
}

export const countNumbers = (sentence: string, names: readonly string[] = []): number => numberTokens(sentence, names).length;

/** The checks of the text alone that apply to a template's static words as well as to a printed sentence. */
export function lintStatic(text: string): LanguageLintFinding[] {
  const out: LanguageLintFinding[] = lintObservationText(text).filter((f) => f.rule !== 'unfilled placeholder');
  const add = (rule: LanguageLintRule, re: RegExp, message: string, on = text): void => { const m = re.exec(on); if (m) out.push({ rule, text, message: `${message}: "${m[0]}"` }); };
  add('percentage points', PP, 'a difference of percentages is written in basis points');
  add('advice word', ADVICE_WORDS, 'an instruction or advice word');
  add('market event', MARKET_EVENT, 'a named market event or geopolitical claim (Q-65)');
  add("label not the owner's", NOT_OWNER_LABEL, "a reading label that is not the owner's", text.replace(/\bon average\b/gi, ''));
  add('rank printed', RANK, 'a rank is never printed');
  add('filler', FILLER, 'a word that carries no fact');
  add('generic statement', GENERIC, 'a statement that could be made of any client');
  add('chart narration', CHART, 'narration of a chart');
  add('date format', ISO_DATE, 'a date is written "30 Nov 2026"');
  return out;
}

/** Every check of one printed sentence. `names` are the client names the finding carries (funds, categories, benchmarks). */
export function lintSentence(text: string, opts: { names?: readonly string[] } = {}): LanguageLintFinding[] {
  const names = opts.names ?? [];
  const bare = withoutNames(text, names);
  const out = lintStatic(bare).map((f) => ({ ...f, text }));
  const add = (rule: LanguageLintRule, message: string): void => { out.push({ rule, text, message }); };
  if (RS_NO_AMOUNT.test(bare) || RS_NO_UNIT.test(bare) || OTHER_RUPEE.test(bare)) add('rupee format', 'rupees are "Rs 3.93 Cr" or "Rs 35.2 lakh"');
  if (CR_DECIMALS.test(bare)) add('rupee format', 'Crore takes two decimals');
  if (LAKH_DECIMALS.test(bare) && !/\bRs\s\d[\d,]*\.\d\slakh\b/.test(bare)) add('rupee format', 'lakh takes one decimal');
  if (/\bCr\b/.test(bare) && /\blakh\b/.test(bare)) add('mixed rupee units', 'Crore and lakh in one sentence');
  for (const m of bare.matchAll(/(\d[\d,]*(?:\.\d+)?)%(?=\)|[^.;:%]{0,30}?\bof (?:the )?(?:portfolio|book|equity fund money|fund money|money)\b)/g)) {
    if (!/^\d[\d,]*\.\d$/.test(m[1]!)) add('share decimals', `the share ${m[0]} takes one decimal`);
  }
  const tm = TEMPLATE_MARK.exec(bare);
  if (tm) add('template marker', `a part of the sentence template is printed as it stands: "${bare.slice(Math.max(0, tm.index - 10), tm.index + 12)}"`);
  const n = countNumbers(text, names);
  if (n > MAX_NUMBERS) add('too many numbers', `${n} numbers, more than ${MAX_NUMBERS}`);
  if (n === 0 && !names.some((x) => x.trim() !== '' && text.includes(x))) add('no client figure', 'the sentence carries no client figure or name');
  // W-205 round 4: a count of one takes a singular noun ("one line", never "one lines"), in words or in digits
  const one = execUnpreceded(bare, ONE_PLURAL, NOT_AFTER_FIGURE);
  if (one) add('count agreement', `a count of one takes the singular: "${one[0]}"`);
  const small = execUnpreceded(bare, SMALL_COUNT, NOT_AFTER_FIGURE);
  if (small) add('small count in digits', `a count under ten is written as a word: "${small[0]}"`);
  return out;
}

/** Sentences of a paragraph; a company's "Ltd." (and the like) ends no sentence. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of splitAfter(text, '.!?')) {
    cur = cur ? `${cur} ${part}` : part;
    if (!/\b(?:Ltd|Co|Inc|Corp|Pvt|No|Bros)\.$/.test(cur)) { out.push(cur.trim()); cur = ''; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((s) => s !== '');
}

/** W-221: a count that follows a digit, a point or a comma is part of a figure (model/unpreceded.ts, in place of a lookbehind). */
const NOT_AFTER_FIGURE = precededBy(/[\d.,]/);
const ONE_PLURAL = new RegExp(`\\b(?:one|1)\\s+(?:(?:${COUNT_ADJECTIVES.map((a) => a.replace('-', '\\-')).join('|')})\\s+)*(?:${Object.keys(COUNT_NOUNS).join('|')})\\b`, 'gi');

/** D237.5: a count of things under ten in digits ("4 funds"); a measured figure ("4.5%", "Rs 4.00 Cr") is no count. */
const SMALL_COUNT = /\b[1-9] (?:of (?:the|them|their)\b|(?:equity |debt |index |hybrid |other )?(?:funds?|schemes?|lines?|pairs?|compan(?:y|ies)|holdings?|categories|category|strateg(?:y|ies)|distributors?|issuers?|managers?|houses?|names?|relationships?|positions?|shares?|sectors?)\b)/g;

/** D237.4: an observation on page 1 is at most four sentences and about seventy words (the hard limit is eighty). */
export function lintParagraph(text: string, limits: { sentences: number; words: number } = { sentences: 4, words: 80 }): LanguageLintFinding[] {
  const out: LanguageLintFinding[] = [];
  const n = splitSentences(text).length;
  const w = text.trim().split(/\s+/).filter((x) => x !== '').length;
  if (n > limits.sentences) out.push({ rule: 'too many sentences', text, message: `${n} sentences, more than ${limits.sentences}` });
  if (w > limits.words) out.push({ rule: 'too many words', text, message: `${w} words, more than ${limits.words}` });
  return out;
}

/** W-201 (E): phrases that read as a template when they recur; each may appear at most once on a page. */
export const RECURRING_MARKERS: readonly RegExp[] = [/is the question for the fund pages/gi, /by stated category/gi, /going by the scheme names/gi];

/** The recurring markers over one page's texts: each at most once. */
export function lintMarkers(texts: readonly string[]): LanguageLintFinding[] {
  const all = texts.join(' \n ');
  const out: LanguageLintFinding[] = [];
  for (const re of RECURRING_MARKERS) {
    const n = (all.match(re) ?? []).length;
    if (n > 1) out.push({ rule: 'recurring marker', text: re.source, message: `"${re.source}" appears ${n} times on the page` });
  }
  return out;
}

/** The inference rule over one finding's sentences: high evidence carries no marker; moderate and data-limited carry one,
 * and data-limited says "to be confirmed". */
export function lintInference(sentences: readonly string[], cls: EvidenceClass): LanguageLintFinding[] {
  const text = sentences.join(' ');
  const marked = INFERENCE_MARKERS.some((re) => re.test(text));
  if (cls === 'high' && marked) return [{ rule: 'inference on a fact', text, message: 'a fact carries an inference marker' }];
  if (cls !== 'high' && !marked) return [{ rule: 'unmarked inference', text, message: `${cls} evidence without its marker` }];
  if (cls === 'data-limited' && !/\bto be confirmed\b/i.test(text)) return [{ rule: 'unmarked inference', text, message: 'data-limited evidence must say "to be confirmed"' }];
  return [];
}

export const firstWord = (text: string): string => (text.trim().split(/\s+/)[0] ?? '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();

/** No two observations on a page open with the same word. */
export function lintOpeners(paragraphs: readonly string[]): LanguageLintFinding[] {
  const seen = new Map<string, string>();
  const out: LanguageLintFinding[] = [];
  for (const p of paragraphs) {
    const w = firstWord(p);
    if (seen.has(w)) out.push({ rule: 'same opener', text: p, message: `opens with "${w}", as another observation on the page does` });
    else seen.set(w, p);
  }
  return out;
}

/** A sentence of eight words or more is printed once per deck (the observation lint's rule). */
export const lintDeck = (texts: readonly string[]): LanguageLintFinding[] => lintRepeats(texts);

export { sentencesOf };

const BASE_AFTER = /^[^.;]{0,40}?\bof (?:the |its |their )?(?:Rs [\d,.]+ (?:Cr|lakh) (?:of |in )?)?(portfolio|equity fund money|mutual fund money|fund money|equity|debt|book)\b/;

/** W-201 round 2 (the Moderator's 1): a percentage printed twice in one observation carries the same base word. */
export function lintBases(paragraph: string): LanguageLintFinding[] {
  const seen = new Map<string, string>();
  const out: LanguageLintFinding[] = [];
  for (const m of paragraph.matchAll(/(\d[\d,]*(?:\.\d+)?)%/g)) {
    const base = BASE_AFTER.exec(paragraph.slice(m.index! + m[0].length))?.[1];
    if (!base) continue;
    const was = seen.get(m[1]!);
    if (was !== undefined && was !== base) out.push({ rule: 'base changed', text: paragraph, message: `${m[0]} is printed of the ${was} and of the ${base}` });
    seen.set(m[1]!, base);
  }
  return out;
}

/** W-201 round 2 (the Moderator's 2): no share, amount or basis-point figure is printed in two sentences of one observation. */
export function lintRepeatedFigures(paragraph: string): LanguageLintFinding[] {
  const out: LanguageLintFinding[] = [];
  const seen = new Set<string>();
  for (const s of splitSentences(paragraph)) {
    // a gap on the client's own cash flows (XIRR) is another measure than the published returns' gap: its basis points are
    // its own figure even when they happen to equal the other
    const ownFlows = /\bXIRR\b|cash flows/.test(s);
    const here = new Set([...s.matchAll(/Rs [\d,]+(?:\.\d+)? (?:Cr|lakh)|\d[\d,]*(?:\.\d+)?%|\d[\d,]*(?:\.\d+)? basis points?/g)].map((m) => (ownFlows && /basis/.test(m[0]) ? `xirr:${m[0]}` : m[0])));
    for (const t of here) if (seen.has(t)) out.push({ rule: 'repeated figure', text: paragraph, message: `${t} is printed in two sentences` });
    for (const t of here) seen.add(t);
  }
  return out;
}
