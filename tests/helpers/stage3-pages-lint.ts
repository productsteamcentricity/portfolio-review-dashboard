// The lints of the stage-3 page texts (W-227), in the stage-2 pattern (tests/helpers/stage2-pages-lint.ts) with the language
// layer's own checks (language/lint.ts): every sentence (numbers, rupee format, dashes, advice, filler, labels, small counts),
// every paragraph (length, bases, repeated figures), the inference marker of each finding's class, openers and recurring
// markers per page, repeats across the pages, no internal id, one amount once per item in any unit, a name once per item, no
// pointer to another page, at most four sentences of a page's own, "Nothing to report" only as a page's one line, "For
// information" holding no finding that needs attention, and the evidence tables (a header, a unit and a base on every column;
// every cell a finite number with its text, a named gap with its code in the table's reasons, or a text).
// Page 14: every point is one question, or what must be confirmed first when its evidence is data limited; never an advice
// word ("should", "consider", "recommend", "buy", "sell", "switch", "trim", "consolidate"); a moderate point carries its
// marker, a data-limited one says "to be confirmed".
// W-229 (V-206 recheck at 2943c7f1, W1 to W7): no code-like token anywhere on the four pages (lower-case words joined by
// hyphens that are no ordinary English compound, an ISO day, a quoted code, a bracketed code in a text, a path or a
// camel-case or upper-case name with a dot or an underscore); singular and plural by count; no point presumes an action; a
// point's sentence and its table row carry one figure for one amount; a yearly cost is never in the cell "beyond the
// profile's limit".
// W-231 (V-206 check at 8b4b953c, follow-up 1): a point never names "the portfolio" as its subject when its amount is a part of
// the portfolio (the debt, a sleeve, the money locked): neither in its table row (the subject "the portfolio" with an amount held
// that is less than the whole) nor in its sentence ("the Rs 1.35 Cr in the portfolio").

import { STAGE3_OWN_SENTENCES, type Stage3Page } from '../../app/src/insights/pages-stage3.ts';
import { lintBases, lintDeck, lintInference, lintMarkers, lintOpeners, lintParagraph, lintRepeatedFigures, lintSentence, lintStatic, splitSentences, type LanguageLintFinding } from '../../app/src/insights/language/lint.ts';
import { INTERNAL_ID } from '../../app/src/insights/language/bank/stage2-common.ts';
import { POINT_ADVICE } from '../../app/src/insights/language/bank/stage3-points.ts';
import { amountsOf, ITEM_LIMITS } from './stage2-pages-lint.ts';

export type Stage3Rule = 'internal id' | 'same amount twice' | 'name repeated' | 'pointer' | 'page sentences' | 'nothing to report' | 'table' | 'point' | 'advice' | 'information' | 'code' | 'grammar' | 'action' | 'one figure' | 'unit' | 'subject';

/** Ordinary English compounds the pages use (a hyphenated lower-case word not listed here reads as a code). */
export const ENGLISH_COMPOUNDS: ReadonlySet<string> = new Set([
  'look-through', 'open-ended', 'closed-ended', 'close-ended', 'exit-load', 'cross-checks', 'catch-all', 'lock-in', 'lead-manager', 'fund-manager',
  'long-short', 'large-cap', 'mid-cap', 'small-cap', 'multi-asset', 'smart-beta', 'exchange-traded', 'fixed-maturity', 'short-term', 'long-term',
  'one-day', 'one-year', 'three-year', 'five-year', 'pre-listing', 'pre-ipo', 'well-known', 'year-end', 'regular-plan', 'non-convertible',
]);
/** The code-like tokens of a text (W-229, W6). */
export function codeTokens(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z0-9-])[a-z][a-z0-9]*(?:-[a-z0-9]+)+(?![A-Za-z0-9-])/g)) if (!ENGLISH_COMPOUNDS.has(m[0])) out.push(m[0]);
  for (const re of [/\b\d{4}-\d{2}-\d{2}\b/g, /\bthe code "/g, /\[[a-z]{1,2}\d*\]/g, /\b[a-z]+[A-Z][A-Za-z0-9]*\b/g, /\b[A-Za-z0-9]+_[A-Za-z0-9_]+\b/g, /\b[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]+\b/g, /\bstage[\s-]?\d\b/gi]) for (const m of text.matchAll(re)) out.push(m[0]);
  return out;
}
const GRAMMAR: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:One|one|1) (?:findings|points|holdings|lines|products|funds|inputs|sources|sectors|companies|statements|schemes|analyses)\b/, 'a plural noun after one'],
  [/\b(?:two|three|four|five|six|seven|eight|nine|[2-9]|\d{2,}) (?:finding|point|holding|line|product|fund|input|source|sector|company|statement|scheme)\b(?![-'])/, 'a singular noun after a number above one'],
  [/\b[Nn]one of the two\b/, '"none of the two" for "neither of the two"'],
  [/\bOne (?:finding|point|input)\b(?:(?! and )[^.])*\bare not listed\b/, 'one finding "are"'],
  [/\bthe one [^.?]*\bthey (?:hold|are)\b/, '"the one ... they"'],
];
/** An action a point presumes (W-229, W7): a decision, a sale or any move. */
export const PRESUMED_ACTION = /\b(?:any decision|decision on|decid\w*|when (?:it is|they are) (?:sold|redeemed)|before (?:selling|exiting|redeeming|moving)|exit(?:ing)? (?:the|it|them)|redeem(?:ing)? (?:the|it|them)|replac\w*|mov(?:e|ing) (?:the|it|them|money)|cut\w*|reduc\w*|increas\w*|add(?:ing)? to|act on|take action|rebalanc\w*)\b/i;
export type PageLint3 = { page: string; item: string; finding: LanguageLintFinding | { rule: Stage3Rule; text: string; message: string } };

const POINTER = /\bset out on\b|\bsee (?:the )?(?:page|table|chart)\b|\bPortfolio observations\b|\bpage (?:one|1|two|2|three|3|twelve|12|fourteen|14|fifteen|15)\b|\bon page\b/i;

function itemLints(page: string, text: string, evidence: readonly string[], names: readonly string[], add: (f: PageLint3['finding']) => void): void {
  for (const sen of [...splitSentences(text), ...evidence]) for (const f of lintSentence(sen, { names })) add({ ...f, message: `${f.message} in "${sen}"` });
  for (const f of [...lintParagraph(text, ITEM_LIMITS), ...lintBases(text), ...lintRepeatedFigures(text)]) add(f);
  for (const t of [text, ...evidence]) if (INTERNAL_ID.test(t)) add({ rule: 'internal id', text: t, message: 'an internal id is printed' });
  const am = amountsOf(text);
  for (let i = 0; i < am.length; i++) for (let j = i + 1; j < am.length; j++) {
    if (am[i]!.lo <= am[j]!.hi && am[j]!.lo <= am[i]!.hi && am[i]!.hi > 1) add({ rule: 'same amount twice', text, message: `"${am[i]!.s}" and "${am[j]!.s}" are the same amount` });
  }
  for (const n of new Set(names)) { const k = text.split(n).length - 1; if (k > 1) add({ rule: 'name repeated', text, message: `"${n}" is named ${k} times` }); }
  if (POINTER.test(text)) add({ rule: 'pointer', text, message: 'the page points away instead of carrying its evidence' });
  if (POINT_ADVICE.test(text)) add({ rule: 'advice', text, message: 'an advice word' });
  for (const t of [text, ...evidence]) {
    for (const c of codeTokens(t)) add({ rule: 'code', text: t, message: `a code-like token "${c}"` });
    for (const [re, m] of GRAMMAR) if (re.test(t)) add({ rule: 'grammar', text: t, message: m });
  }
  void page;
}

export function lintStage3Pages(pages: readonly Stage3Page[]): PageLint3[] {
  const out: PageLint3[] = [];
  const all: string[] = [];
  for (const p of pages) {
    const texts: string[] = [];
    for (const s of p.text.sections) for (const it of s.items) {
      const add = (f: PageLint3['finding']): void => { out.push({ page: p.text.title, item: it.text, finding: f }); };
      texts.push(it.text);
      itemLints(p.text.title, it.text, it.evidence, it.names, add);
      const cls = it.findingIds.length > 0 ? p.classOf[it.findingIds[0]!] : undefined;
      if (cls) for (const f of lintInference([it.text], cls)) add(f);
      if (it.findingIds.length > 0 && !cls) add({ rule: 'information', text: it.text, message: 'a finding without its class' });
      if (s.heading === 'For information' && it.findingIds.length > 0) add({ rule: 'information', text: it.text, message: '"For information" holds a finding' });
      all.push(...splitSentences(it.text));
    }
    for (const f of [...lintOpeners(texts.filter((t) => !/^Nothing to report/.test(t))), ...lintMarkers(texts)]) out.push({ page: p.text.title, item: '', finding: f });
    const pg = (rule: Stage3Rule, message: string): void => { out.push({ page: p.text.title, item: '', finding: { rule, text: '', message } }); };
    const own = p.text.sections.flatMap((s) => s.items.flatMap((i) => splitSentences(i.text)));
    if (own.length > STAGE3_OWN_SENTENCES) pg('page sentences', `${own.length} sentences of the page's own, more than ${STAGE3_OWN_SENTENCES}`);
    const nothing = p.text.sections.filter((s) => s.heading === 'Nothing to report');
    if (nothing.length > 0 && (p.text.sections.length > 1 || nothing[0]!.items.length !== 1 || splitSentences(nothing[0]!.items[0]!.text).length !== 1)) pg('nothing to report', '"Nothing to report" is a page\'s one line, alone');
    for (const s of p.text.sections) if (!['Needs attention', 'What is right', 'To confirm', 'For information', 'Nothing to report'].includes(s.heading)) pg('page sentences', `"${s.heading}" is not a house heading`);
    // page 14: each point a question, or what must be confirmed first
    for (const x of p.points ?? []) {
      const add = (f: PageLint3['finding']): void => { out.push({ page: p.text.title, item: x.text, finding: f }); };
      itemLints(p.text.title, x.text, [], x.names, add);
      const first = splitSentences(x.text)[0] ?? '';
      if (x.tier === 'confirmed' && !/\?$/.test(first)) add({ rule: 'point', text: x.text, message: 'a confirmed point is a question' });
      if (x.tier === 'to-confirm' && !/^To be confirmed first\b/.test(first)) add({ rule: 'point', text: x.text, message: 'a data-limited point says what must be confirmed first' });
      if ((x.text.match(/\?/g) ?? []).length > 1) add({ rule: 'point', text: x.text, message: 'one question a point' });
      for (const f of lintInference([x.text], x.cls)) add(f);
      if (PRESUMED_ACTION.test(x.text)) add({ rule: 'action', text: x.text, message: `the point presumes an action ("${PRESUMED_ACTION.exec(x.text)![0]}")` });
      // W1: an amount of the sentence near the row's own figure (within a tenth) is that figure, at its printed value
      // W-236: a point on several subjects (fund houses above the cap) has its row, theirs together, and one line a subject
      // under it: every figure of those rows is the point's
      // W-238 (F10): the table's rows carry the list's numbers
      const rowsOf = (p.evidence.tables.find((t) => t.id === 'points.list')?.rows ?? []).filter((r) => (r.cells.n as { n?: number } | undefined)?.n === x.n);
      const row = rowsOf.find((r) => r.kind !== 'line');
      if (row) {
        const rupees = rowsOf.flatMap((r) => ['size', 'beyond'].map((k) => r.cells[k])).filter((c): c is { n: number; text: string } => !!c && 'n' in c).map((c) => (/a year$/.test(c.text) ? c.n * 1e7 : c.n * 1e7));
        for (const a of amountsOf(x.text)) {
          if (rupees.some((v) => a.lo <= v && v <= a.hi)) continue;
          const near = rupees.find((v) => Math.abs((a.lo + a.hi) / 2 - v) <= 0.1 * v);
          if (near !== undefined) add({ rule: 'one figure', text: x.text, message: `"${a.s}" against the row's ${(near / 1e7).toFixed(4)} Cr: one figure per point` });
        }
      } else add({ rule: 'one figure', text: x.text, message: 'no table row for the point' });
      // W-231: an amount "in the portfolio" is the portfolio's own amount, never a part of it
      if (/\bRs [\d,.]+(?: (?:Cr|lakh))? in the portfolio\b/.test(x.text)) add({ rule: 'subject', text: x.text, message: 'an amount named as "in the portfolio" that is a part of it' });
      all.push(...splitSentences(x.text));
    }
    // W5: a yearly cost never fills "beyond the profile's limit"; every yearly amount says "a year"
    const pl = p.evidence.tables.find((t) => t.id === 'points.list');
    if (pl) for (const r of pl.rows) {
      const size = r.cells.size; const beyond = r.cells.beyond;
      const perYear = !!size && 'n' in size && /a year$/.test(size.text);
      if (perYear && beyond && !('gap' in beyond)) out.push({ page: p.text.title, item: pl.title, finding: { rule: 'unit', text: pl.title, message: 'a yearly cost in the cell "beyond the profile\'s limit"' } });
      // W-231: the subject "the portfolio" carries the portfolio's own amount (all of it), or a cost a year that spans it
      const subj = r.cells.subject; const sh = r.cells.portfolio;
      if (subj && 't' in subj && subj.t === 'the portfolio' && size && 'n' in size && !perYear && !(sh && 'n' in sh && sh.n >= 0.9995)) out.push({ page: p.text.title, item: pl.title, finding: { rule: 'subject', text: pl.title, message: `point ${String((r.cells.n as { n?: number } | undefined)?.n ?? '')}: the subject "the portfolio" with ${size.text}, a part of it` } });
      if (size && 'n' in size && /rupees|Rs [\d,]+$/.test(size.text) && !/a year$/.test(size.text)) out.push({ page: p.text.title, item: pl.title, finding: { rule: 'unit', text: pl.title, message: `a cost not labelled a year: "${size.text}"` } });
    }
    for (const t of p.evidence.tables) {
      const tl = (m: string): void => { out.push({ page: p.text.title, item: t.title, finding: { rule: 'table', text: t.title, message: m } }); };
      for (const w of [t.title, ...t.columns.flatMap((c) => [c.header, c.unit, c.base])]) {
        for (const l of lintStatic(w)) out.push({ page: p.text.title, item: w, finding: l });
        if (INTERNAL_ID.test(w)) tl(`an internal id in "${w}"`);
      }
      for (const c of t.columns) if (!c.header || !c.unit || !c.base) tl(`column ${c.key} lacks a header, a unit or a base`);
      const keys = new Set(t.columns.map((c) => c.key));
      for (const r of t.rows) for (const [k, c] of Object.entries(r.cells)) {
        if (!keys.has(k)) tl(`a cell ${k} has no column`);
        if ('n' in c && (!Number.isFinite(c.n) || !c.text)) tl(`cell ${k} is not a finite number with its text`);
        if ('gap' in c && (!c.gap || !c.code || !(t.reasons ?? []).some((x) => x.code === c.code && x.text === c.gap))) tl(`cell ${k} is a gap without its code in the table's reasons`);
        if ('t' in c && !c.t) tl(`cell ${k} is empty`);
        const shown = 'n' in c ? c.text : 'gap' in c ? c.gap : c.t;
        if (INTERNAL_ID.test(shown) || /\b[0-9a-f]{32,}\b/.test(shown)) tl(`an internal id in a cell: "${shown}"`);
        if (/[\u2013\u2014]/.test(shown)) tl(`a dash in a cell: "${shown}"`);
        for (const c2 of codeTokens(shown)) tl(`a code-like token "${c2}" in a cell: "${shown}"`);
        for (const [re, m] of GRAMMAR) if (re.test(shown)) tl(`${m} in a cell: "${shown}"`);
      }
      for (const w of [t.title, ...t.columns.flatMap((c) => [c.header, c.base]), ...(t.reasons ?? []).map((x) => x.text)]) for (const c2 of codeTokens(w)) tl(`a code-like token "${c2}" in "${w}"`);
    }
    for (const c of p.evidence.charts) for (const w of [c.title, c.leftOut ?? '', ...c.series.flatMap((s) => [s.name, ...s.points.map((x) => x.label)])]) for (const c2 of codeTokens(w)) out.push({ page: p.text.title, item: c.title, finding: { rule: 'code', text: w, message: `a code-like token "${c2}"` } });
    for (const c of p.evidence.charts) for (const sr of c.series) for (const pt of sr.points) if (!Number.isFinite(pt.y) || (pt.x !== undefined && !Number.isFinite(pt.x))) out.push({ page: p.text.title, item: c.title, finding: { rule: 'table', text: c.title, message: `chart point ${pt.label} is not a number` } });
  }
  for (const f of lintDeck(all)) out.push({ page: 'all', item: '', finding: f });
  return out;
}

export const lintMessages = (ls: readonly PageLint3[]): string[] => ls.map((l) => `${l.page}: ${l.finding.rule}: ${l.finding.message} | ${l.item}`);

/** Every printed cell of the pages' tables and every chart label, for the checks of the words a page never prints. */
export const cellTexts = (pages: readonly Stage3Page[]): string[] => pages.flatMap((p) => [
  ...p.evidence.tables.flatMap((t) => t.rows.flatMap((r) => Object.values(r.cells).map((c) => ('n' in c ? c.text : 'gap' in c ? c.gap : c.t)))),
  ...p.evidence.charts.flatMap((c) => c.series.flatMap((s) => s.points.map((x) => x.label))),
]);
