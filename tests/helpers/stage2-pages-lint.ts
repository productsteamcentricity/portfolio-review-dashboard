// The lints of the stage-2 page texts (W-208 round 3), with the language layer's own checks (language/lint.ts): every
// sentence (numbers, rupee format, dashes, advice, filler, labels, small counts), every paragraph (length, bases, repeated
// figures), the inference marker of each item's class, openers and recurring markers per page, repeats across the pages,
// and every printable field free of internal ids (texts and evidence labels).
// W-208 round 4 (D257): one amount once per item in any unit, a holding named once per item, a small rupee amount rounded
// after "about", no pointer to another page, at most four sentences of a page's own and one line on the page-1 conclusion,
// "Nothing to report" only as a page's one line, and the evidence tables: a header, a unit and a base on every column,
// every cell a finite number with its printed text, a named gap, or a text, and no internal id in any of them.

import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { STAGE2_OWN_SENTENCES, type Stage2Page } from '../../app/src/insights/pages-stage2.ts';
import { lintBases, lintDeck, lintInference, lintMarkers, lintOpeners, lintParagraph, lintRepeatedFigures, lintSentence, lintStatic, splitSentences, type LanguageLintFinding } from '../../app/src/insights/language/lint.ts';
import { evidenceRowsOf, INTERNAL_ID } from '../../app/src/insights/language/bank/stage2-common.ts';

/** A supporting page's item: up to six sentences (four of the observation and the attached tax line) and 130 words. */
export const ITEM_LIMITS = { sentences: 6, words: 130 } as const;

export type Stage2Rule = 'internal id' | 'same amount twice' | 'name repeated' | 'small rupees unrounded' | 'pointer' | 'page sentences' | 'support line' | 'nothing to report' | 'table';
export type PageLint = { page: string; item: string; finding: LanguageLintFinding | { rule: Stage2Rule; text: string; message: string } };

/** The rupee amounts an item prints, each as the interval its printed rounding allows, rupees. */
export function amountsOf(text: string): Array<{ s: string; lo: number; hi: number }> {
  const out: Array<{ s: string; lo: number; hi: number }> = [];
  for (const m of text.matchAll(/Rs (\d[\d,]*(?:\.(\d+))?)( Cr| lakh)?/g)) {
    const v = Number(m[1]!.replace(/,/g, ''));
    const unit = m[3] === ' Cr' ? 1e7 : m[3] === ' lakh' ? 1e5 : 1;
    const step = (m[2] ? 10 ** -m[2].length : 1) * unit;
    out.push({ s: m[0], lo: v * unit - step / 2, hi: v * unit + step / 2 });
  }
  return out;
}
const POINTER = /\bset out on\b|\bsee (?:the )?(?:page|table|chart)\b|\bPortfolio observations\b|\bpage (?:one|1|two|2)\b/i;
export const SUPPORT_HEADING = 'Behind the key observation';

export function lintStage2Pages(pages: readonly Stage2Page[], findings: readonly InsightFinding[] = []): PageLint[] {
  const out: PageLint[] = [];
  const all: string[] = [];
  for (const p of pages) {
    const texts: string[] = [];
    for (const s of p.text.sections) for (const it of s.items) {
      const add = (f: PageLint['finding']): void => { out.push({ page: p.text.title, item: it.text, finding: f }); };
      texts.push(it.text);
      for (const sen of [...splitSentences(it.text), ...it.evidence]) for (const f of lintSentence(sen, { names: it.names })) add({ ...f, message: `${f.message} in "${sen}"` });
      for (const f of [...lintParagraph(it.text, ITEM_LIMITS), ...lintBases(it.text), ...lintRepeatedFigures(it.text)]) add(f);
      const cls = it.findingIds.length > 0 ? p.classOf[it.findingIds[0]!] : undefined;
      if (cls) for (const f of lintInference([it.text], cls)) add(f);
      for (const t of [it.text, ...it.evidence]) if (INTERNAL_ID.test(t)) add({ rule: 'internal id', text: t, message: 'an internal id is printed' });
      // D257 3a: one figure, one unit, once: no amount twice in an item, in any unit
      const am = amountsOf(it.text);
      for (let i = 0; i < am.length; i++) for (let j = i + 1; j < am.length; j++) {
        if (am[i]!.lo <= am[j]!.hi && am[j]!.lo <= am[i]!.hi && am[i]!.hi > 1) add({ rule: 'same amount twice', text: it.text, message: `"${am[i]!.s}" and "${am[j]!.s}" are the same amount` });
      }
      // D257 3b: a holding is named once in an item
      for (const n of new Set(it.names)) {
        const k = it.text.split(n).length - 1;
        if (k > 1) add({ rule: 'name repeated', text: it.text, message: `"${n}" is named ${k} times` });
      }
      // D257 3c: a rupee amount under Rs 1 lakh is rounded (to the thousand from Rs 10,000, to the hundred below) after "about"
      for (const m of it.text.matchAll(/Rs (\d{1,2},\d{3}|\d{1,3})(?![\d.,]*\s*(?:Cr|lakh))/g)) {
        const v = Number(m[1]!.replace(/,/g, ''));
        const ok = (v >= 10000 ? v % 1000 === 0 : v % 100 === 0) && /\b(?:about|up to)\s+$/.test(it.text.slice(0, m.index));
        if (!ok && v > 0) add({ rule: 'small rupees unrounded', text: it.text, message: `"Rs ${m[1]}" is not rounded after "about"` });
      }
      if (POINTER.test(it.text)) add({ rule: 'pointer', text: it.text, message: 'the page points away instead of carrying its evidence' });
      all.push(...splitSentences(it.text));
    }
    for (const f of [...lintOpeners(texts.filter((t) => !/^Nothing to report/.test(t))), ...lintMarkers(texts)]) out.push({ page: p.text.title, item: '', finding: f });
    const pg = (rule: Stage2Rule, message: string): void => { out.push({ page: p.text.title, item: '', finding: { rule, text: '', message } }); };
    const own = p.text.sections.filter((s) => s.heading !== SUPPORT_HEADING).flatMap((s) => s.items.flatMap((i) => splitSentences(i.text)));
    if (own.length > STAGE2_OWN_SENTENCES) pg('page sentences', `${own.length} sentences of the page's own, more than ${STAGE2_OWN_SENTENCES}`);
    const sup = p.text.sections.filter((s) => s.heading === SUPPORT_HEADING);
    if (sup.length > 1 || sup.some((s) => s.items.length !== 1 || splitSentences(s.items[0]!.text).length !== 1)) pg('support line', 'the page-1 conclusion takes one line, once');
    const nothing = p.text.sections.filter((s) => s.heading === 'Nothing to report');
    if (nothing.length > 0 && (p.text.sections.length > 1 || nothing[0]!.items.length !== 1 || splitSentences(nothing[0]!.items[0]!.text).length !== 1)) pg('nothing to report', '"Nothing to report" is a page\'s one line, alone');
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
        if ('gap' in c && !c.gap) tl(`cell ${k} is a gap without a reason`);
        // W-208 round 5: a gap prints its code; the reason is listed once under the table
        if ('gap' in c && (!c.code || !(t.reasons ?? []).some((x) => x.code === c.code && x.text === c.gap))) tl(`cell ${k} is a gap without its code in the table's reasons`);
        if ('t' in c && !c.t) tl(`cell ${k} is empty`);
        const shown = 'n' in c ? c.text : 'gap' in c ? c.gap : c.t;
        if (INTERNAL_ID.test(shown)) tl(`an internal id in a cell: "${shown}"`);
      }
    }
    for (const c of p.evidence.charts) for (const sr of c.series) for (const pt of sr.points) if (!Number.isFinite(pt.y) || (pt.x !== undefined && !Number.isFinite(pt.x))) out.push({ page: p.text.title, item: c.title, finding: { rule: 'table', text: c.title, message: `chart point ${pt.label} is not a number` } });
  }
  for (const f of lintDeck(all)) out.push({ page: 'all', item: '', finding: f });
  // the evidence labels of every stage-2 finding
  for (const f of findings) for (const r of evidenceRowsOf(f)) {
    for (const t of [r.label, r.base, r.source]) {
      for (const l of lintStatic(t)) out.push({ page: 'evidence', item: t, finding: l });
      if (INTERNAL_ID.test(t)) out.push({ page: 'evidence', item: t, finding: { rule: 'internal id', text: t, message: 'an internal id in an evidence label' } });
    }
    if (INTERNAL_ID.test(r.value)) out.push({ page: 'evidence', item: r.value, finding: { rule: 'internal id', text: r.value, message: 'an internal id in an evidence value' } });
  }
  return out;
}
