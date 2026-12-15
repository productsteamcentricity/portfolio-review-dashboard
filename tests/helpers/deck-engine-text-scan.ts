// The permanent scan for engine text on the client deck (W-115a1; the Moderator's decision D102 under the owner's delegation
// of 10 Dec 2026, he can overturn it: a slide of the client deck and its speaker notes print no engine key, no status in
// capitals, no rule id, no decision id, no composer reason and no working mark; W-115b asserts the marks, see ASSERTED_W115B). It reads a saved .pptx as zip/XML: every
// ppt/slides, ppt/notesSlides and ppt/charts part; the `<a:t>` runs of each `<a:p>` joined into one paragraph and the chart
// values (`<c:v>`) one by one, XML unescaped (ticket check 11 amendment 6; ticket check 19 amendment 10).
//
// ASSERTED (zero hits wanted): the capital statuses of model/status.ts and "Data quality: OK"; every metric path of RULES and
// a dotted key in a namespace of those paths; the threshold keys and any snake_case or camelCase word; a rule id; the composer
// and framework words ("not evaluated", ", silent", "trigger not met", "gate failed", "fill", "optional input", "not
// applicable:", "this build", "(evaluated: ", "suppressed by", "lint"). A rule-id, camelCase or "fill" match inside one of the
// review's holding names is not a hit (a scheme named "NIFTY-50 ..." is a name). ASSERTED since W-115b (ASSERTED_W115B): the
// working marks and the decision-id pattern of D108; REPORTED only: /\bdefaults?\b/; the C-05 disclaimer placeholder is exempt
// from both by equality. W-115a2 closed the SWOT gap: the slides and notes pages of C-14 are asserted as every other
// slide (their hits are in `hits`, and copied to `c14` for the report's counts), and two forms join the asserted set: "not
// tested on this scope" (ticket check 19 amendment 10, "once a2 has merged") and "section 3" (D109: no sentence on a client
// slide points to a screen section; the deck has none). Other section numbers ("the funds ticked in section 4", E11, W-115c/d)
// are REPORTED only until their piece merges.
//
// W-115d1b (the Moderator's decisions D145 (3), D148, D150 (M7) and D151 under the owner's delegation of 10 Dec 2026; he can
// overturn each; ticket item B11 and ticket check 27 amendments 2 and 5): every loop keeps each pattern's own flags (an /i form
// fires in any letter case); the program's words of one voice join the asserted set (ASSERTED_W115D: a section of the screen,
// the screen, "fired" / "fires" / "did not fire", "pointer", "feeds this quadrant", "SWOT wording", "text check", the slide
// methods, "not built"); the owner, parity-row, live-page and default-mark forms read any letter case without raising honest
// credit or policy words; the id forms stay after the placeholder exemption. HONEST_PHRASES lists the words none may raise
// (the reference data's company names among them: "Avanti Feeds", "Roopa Screen", "HD Fire Protect", "Logix Built").

import { STATUS } from '../../app/src/model/status.ts';
import { RULES } from '../../app/src/observations/rules/index.ts';
import { OBSERVATION_THRESHOLDS } from '../../app/src/observations/thresholds.ts';
import { DISCLAIMER_PLACEHOLDER as C05_PLACEHOLDER } from '../../app/src/exports/pptx/components/C-05-disclaimer.ts';
import { loadPptxGenJS } from './pptxgenjs.ts';

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every metric path the rules read (exact strings from the registry, not a guess). */
export const RULE_PATHS: readonly string[] = [...new Set(RULES.flatMap((r) => Object.values(r.inputs as Record<string, { path: string }>).map((s) => s.path)))];
/** The first segments of those paths (amc, perf, quants, lookthrough, overlap, index, de, ...) plus "risk". */
export const PATH_NAMESPACES: readonly string[] = [...new Set([...RULE_PATHS.map((p) => p.split(/[.[]/)[0]!), 'risk'])];

export type ScanForm = { id: string; re: RegExp; inName?: boolean };
/** The asserted forms; `inName`: a match inside a holding name of the review is not a hit. */
export const ASSERTED: readonly ScanForm[] = [
  { id: 'status', re: new RegExp(`${Object.values(STATUS).map(esc).join('|')}|Data quality: OK`, 'g') },
  { id: 'path', re: new RegExp(RULE_PATHS.map(esc).join('|'), 'g') },
  { id: 'dotted', re: new RegExp(`\\b(?:${PATH_NAMESPACES.map(esc).join('|')})\\.[A-Za-z]`, 'g') },
  { id: 'threshold', re: new RegExp(`\\b(?:${Object.keys(OBSERVATION_THRESHOLDS.values).map(esc).join('|')})\\b`, 'g') },
  { id: 'snake', re: /\b[a-z0-9]+_[a-z0-9_]+\b/g, inName: true },
  { id: 'camel', re: /\b[a-z]+[A-Z][a-zA-Z]+\b/g, inName: true },
  { id: 'rule-id', re: /\b[A-Z]{2,5}-\d{2}\b/g, inName: true },
  { id: 'not evaluated', re: /not evaluated/g },
  { id: ', silent', re: /, silent/g },
  { id: 'trigger not met', re: /trigger not met/g },
  { id: 'gate failed', re: /gate failed/g },
  { id: 'fill', re: /\bfill\b/g, inName: true },
  { id: 'optional input', re: /optional input/g },
  { id: 'not applicable:', re: /not applicable:/g },
  { id: 'this build', re: /this build/g },
  { id: '(evaluated: ', re: /\(evaluated: /g },
  { id: 'suppressed by', re: /suppressed by/g },
  { id: 'lint', re: /\blint\b/g, inName: true },
  { id: 'not tested on this scope', re: /not tested on this scope/g },
  // W-115d1b: widened to every section of the screen in any letter case (never "Section 80C", "Section 2(42A)"); see ASSERTED_W115D
  { id: 'section 3', re: /\bsection [1-5]\b(?![(\d])/gi },
];
/**
 * W-115b: ASSERTED since the working marks left the client deck (the owner's ruling 24 of 10 Dec 2026, "Remove them now"; the
 * Moderator's decisions D102, D108, D111 under the owner's delegation of 10 Dec 2026, he can overturn each): ticket check 11
 * amendment 6's mark list, D108's decision-id pattern, and the drafter T-25's new forms: "owner" (a holding name holding the word
 * is a name), "parity row", "the live page", and "a default" / "the default" / "defaults awaiting" (the labels "In default" and
 * "Of which in default" stay legal: the bare /\bdefaults?\b/ stays reported). The C-05 disclaimer placeholder is the one
 * exemption, by equality (D27g: the owner's point). Kept in their own list (ticket check 21 amendment 7).
 */
export const ASSERTED_W115B: readonly ScanForm[] = [
  { id: 'mark', re: /awaiting the owner|not yet confirmed by the owner|pending the owner|with the owner|until the owner|question for the owner|owner question|engine's owner|Moderator|\(default\)|EXPECTED GAP|(?:^|[^A-Za-z0-9])(?:Q|KI)-\d+|\(Q\d+\)/g },
  // W-115d1b (B11): the decision ids in brackets and bare, capitals only (never "(A1)", "(AAA)", "Fund (1)", "D-Mart")
  { id: 'decision-id', re: /\((?:D|E|Q|KI|OD|PD|CR|TC|SET)-?\d{1,4}[a-z]?\)/g },
  { id: 'decision-id-bare', re: /\b(?:D|PD|OD|KI|CR)-?\d{2,4}[a-z]?\b|\bSet \d{1,3}\b|\bDecision\s+[A-Z]{1,2}-?\d+/g },
  // W-115d1b (B11): any letter case; never "the owner of the policy", "Policy owner"
  { id: 'owner', re: /(?<!\bpolicy\s)\bowner\b(?!\s+of\s+(?:the|a|this|that)\s+(?:policy|account|property|holding|asset|unit)s?\b)/gi, inName: true },
  { id: 'parity row', re: /\bparity row\b/gi },
  { id: 'the live page', re: /\blive page\b/gi },
  // W-115d1b (B11; D150 (M7)): the MARK forms of "default" only; "default risk", "In default", "The default was cured." are honest
  { id: 'a default', re: /\bdefaults?\s+(?:awaiting|not yet confirmed|pending|until)\b|\b(?:is|are|as)\s+an?\s+default\b|\b(?:a|the)\s+default\s+(?:value|wording|setting|choice)\b|\bby default\b|\(default\)/gi },
];
/** W-115d1b (B11; ticket check 27 amendments 2 and 5): one voice on a client slide; any letter case; after the exemption. A bare
 * "feeds", "fire" or "built" is never a form (reference companies: "Avanti Feeds Ltd.", "HD Fire Protect Ltd.", "Logix Built
 * Solutions Ltd."). */
export const ASSERTED_W115D: readonly ScanForm[] = [
  { id: 'screen', re: /\bthe (?:review )?screen\b/gi },
  { id: 'fired', re: /\bfired\b|\bdid not fire\b|\bfires\b/gi },
  { id: 'pointer', re: /\bpointers?\b/gi },
  { id: 'feeds', re: /\bfeeds? (?:it|this quadrant|the quadrant)\b/gi },
  { id: 'SWOT wording', re: /\bSWOT wording\b/gi },
  { id: 'text check', re: /\btext check\b/gi },
  { id: 'method', re: /\bfour a quadrant\b|\bsix rows at most\b|\beach family kept\b|\bby materiality\b/gi },
  { id: 'not built', re: /\bnot built\b|\bbuilt yet\b/gi },
  // W-156 (the Moderator's decision D163 (5) under the owner's delegation of 10 Dec 2026; he can overturn it): the four forms
  // the scan missed; none prints today. "Section 80C", "Sections 80C and 80D" never match (no word boundary inside "80C")
  { id: 'does not fire', re: /\b(?:does|do|did) not fire\b/gi },
  { id: 'not yet built', re: /\bnot yet built\b|\bnever built\b/gi },
  { id: 'text to print', re: /\btext to print\b/gi },
  { id: 'sections n', re: /\bsections \d+(?: and \d+)?\b/gi },
];
/**
 * W-163 (the Moderator's decision D189 (2) under the owner's delegation of 10 Dec 2026; he can overturn it): the words a client
 * slide no longer prints, in their own list. "BMXIRR" stays legal in the C-21 column header ("BMXIRR %") and after "benchmark
 * XIRR (" (the first sentence that uses it); "scope" inside a holding's name is a name. Each form's must-catch strings and the
 * honest phrases it must not raise: tests/exports/pptx/w-163-plain-words.test.ts.
 */
export const ASSERTED_W163: readonly ScanForm[] = [
  { id: 'holdings sheet', re: /\bholdings sheet\b/gi },
  { id: 'base file', re: /\bbase files?\b/gi },
  { id: 'IRR file', re: /\bIRR files?\b/gi },
  { id: 'BMXIRR', re: /(?<!benchmark XIRR \()\bBMXIRR\b(?! %)/g },
  { id: 'Asset Name', re: /\bAsset Name\b/g },
  { id: 'selected funds', re: /\bselected funds?\b/gi },
  { id: 'Fills of', re: /\bFills of\b/g },
  { id: 'scope', re: /\bscope(?:s|'s)?\b/gi, inName: true },
];
/** W-115d1b (B11; ticket check 27 amendment 5): phrases no asserted form may raise (tests/exports/pptx/w-115d1b-scan.test.ts). */
export const HONEST_PHRASES: readonly string[] = [
  'default risk', 'the default rate rose', 'in the default category', 'In default', 'Of which in default', 'the default on the bond',
  'a default of the issuer', 'The default was cured.', 'The owner of the policy is the client.', 'Policy owner details.', 'Fund (1) holds it',
  'Note (12) below', '(A1)', '(AAA)', '(A1+)', 'Avanti Feeds Ltd.', 'Khanna Feed Ltd.', 'Taiyo Feed Mill Ltd.', 'Roopa Screen Ltd.',
  'HD Fire Protect Ltd.', 'Logix Built Solutions Ltd.', 'Kirloskar Oil Engines Ltd.', 'feeder fund', 'Section 80C', 'Section 2(42A)', 'D-Mart',
  // W-156 (ticket check 29 amendment 8)
  'Sections 80C and 80D', 'Fire and built-up property',
  // W-163 (D189): the decided words and the legal BMXIRR forms
  "the totals of the client's holdings.", 'the portfolio file', 'the transactions file', 'BMXIRR %', 'XIRR and benchmark XIRR (BMXIRR):',
  'Asset Class', 'holdings whose asset class is blank.', 'these funds', 'Colours on this slide:', 'this portfolio', 'Microscope Ltd.',
  'Telescopic Industries Ltd.', 'the database file', 'XIRR files', 'refills of',
];
/** Reported only: "default" (the C-16 labels "In default" are legal) and other section numbers (W-115d's). */
export const REPORTED: readonly ScanForm[] = [
  { id: 'default', re: /\bdefaults?\b/g },
  { id: 'section-n', re: /\bsection [0-9]\b/g },
];

export type ScanText = { part: string; slide: number; c14: boolean; text: string };
export type ScanHit = { form: string; part: string; slide: number; match: string; text: string };
export type ScanResult = { texts: ScanText[]; hits: ScanHit[]; c14: ScanHit[]; reported: ScanHit[] };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string): string => s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (all, e: string) => (e.startsWith('#x')
  ? String.fromCodePoint(parseInt(e.slice(2), 16)) : e.startsWith('#') ? String.fromCodePoint(parseInt(e.slice(1), 10)) : ENT[e] ?? all));

/** The paragraphs of one XML part: `<a:t>` joined per `<a:p>`; chart values `<c:v>` each on its own. */
export function paragraphsOf(xml: string): string[] {
  const out: string[] = [];
  for (const p of xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g) ?? []) {
    const t = [...p.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => unescape(m[1]!)).join('');
    if (t !== '') out.push(t);
  }
  for (const m of xml.matchAll(/<c:v>([\s\S]*?)<\/c:v>/g)) { const t = unescape(m[1]!); if (t !== '' && !/^-?[\d.eE+-]+$/.test(t)) out.push(t); }
  return out;
}

const numOf = (name: string): number => Number(/(\d+)\.xml$/.exec(name)?.[1] ?? 0);

/** Every text of the deck's slides, notes pages and charts, with the slide each belongs to. */
export async function deckTexts(bytes: Uint8Array): Promise<ScanText[]> {
  const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ files: Record<string, unknown>; file(n: string): { async(t: 'string'): Promise<string> } | null }> };
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);
  const read = async (n: string): Promise<string> => (await zip.file(n)?.async('string')) ?? '';
  const c14Slides = new Set<number>();
  const chartSlide = new Map<string, number>();
  for (const n of names.filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x))) {
    if (/<p:cNvPr [^>]*name="C-14[ "]/.test(await read(n))) c14Slides.add(numOf(n));
    const rels = await read(`ppt/slides/_rels/slide${numOf(n)}.xml.rels`);
    for (const m of rels.matchAll(/Target="\.\.\/charts\/(chart\d+\.xml)"/g)) chartSlide.set(`ppt/charts/${m[1]}`, numOf(n));
  }
  const out: ScanText[] = [];
  for (const n of names.filter((x) => /^ppt\/(slides\/slide|notesSlides\/notesSlide|charts\/chart)\d+\.xml$/.test(x)).sort()) {
    let slide = numOf(n);
    if (n.includes('notesSlides')) {
      const m = /Target="\.\.\/slides\/slide(\d+)\.xml"/.exec(await read(`ppt/notesSlides/_rels/notesSlide${slide}.xml.rels`));
      if (m) slide = Number(m[1]);
    } else if (n.includes('charts')) slide = chartSlide.get(n) ?? 0;
    for (const text of paragraphsOf(await read(n))) out.push({ part: n, slide, c14: c14Slides.has(slide), text });
  }
  return out;
}

/** W-115d1b (ticket check 27 amendment 5): the pattern with its own flags, 'g' added when absent (matchAll needs it). */
export const globalOf = (re: RegExp): RegExp => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);

/** Scans texts for the forms; `names` are the review's holding names (a rule-id, camelCase or "fill" inside one is a name). */
export function scanTexts(texts: readonly ScanText[], names: readonly string[] = []): ScanResult {
  const hits: ScanHit[] = [];
  const c14: ScanHit[] = [];
  const reported: ScanHit[] = [];
  const inName = (t: string, at: number, len: number): boolean => names.some((nm) => {
    if (nm === '') return false;
    for (let i = t.indexOf(nm); i >= 0; i = t.indexOf(nm, i + 1)) if (at >= i && at + len <= i + nm.length) return true;
    return false;
  });
  for (const x of texts) {
    for (const f of ASSERTED) {
      for (const m of x.text.matchAll(globalOf(f.re))) {
        if (f.inName && inName(x.text, m.index!, m[0].length)) continue;
        const hit = { form: f.id, part: x.part, slide: x.slide, match: m[0], text: x.text };
        hits.push(hit);
        if (x.c14) c14.push(hit);
      }
    }
    if (x.text === C05_PLACEHOLDER) continue;
    for (const f of [...ASSERTED_W115B, ...ASSERTED_W115D, ...ASSERTED_W163]) {
      for (const m of x.text.matchAll(globalOf(f.re))) {
        if (f.inName && inName(x.text, m.index!, m[0].length)) continue;
        const hit = { form: f.id, part: x.part, slide: x.slide, match: m[0], text: x.text };
        hits.push(hit);
        if (x.c14) c14.push(hit);
      }
    }
    for (const f of REPORTED) for (const m of x.text.matchAll(globalOf(f.re))) reported.push({ form: f.id, part: x.part, slide: x.slide, match: m[0], text: x.text });
  }
  return { texts: [...texts], hits, c14, reported };
}

export async function scanDeck(bytes: Uint8Array, names: readonly string[] = []): Promise<ScanResult> {
  return scanTexts(await deckTexts(bytes), names);
}

/** Counts by form, for a report line ("status 0, rule-id 0, ..."). */
export function countsByForm(hits: readonly ScanHit[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of hits) out[h.form] = (out[h.form] ?? 0) + 1;
  return out;
}
