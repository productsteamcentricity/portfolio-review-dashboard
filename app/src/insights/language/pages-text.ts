// The complete text of page 1 ("Portfolio observations") and page 2 ("Mutual funds: how many funds do the same job"), as
// the screen and the slide print them (W-201, F). Page 1: the overall view (two sentences at most), "Needs attention" in
// D237.1's order, "What is right", "To confirm" (what is missing and its rupee value) and a neutral fact line for each family
// that must appear and had nothing to report. Each observation on page 1 is at most four sentences and about seventy words
// (D237.4): what does not fit goes to the item's evidence rows, never lost. The link pass reconciles findings that share a
// subject. Page 2: its opening, the line above each table and the reading column in the owner's seven labels. One page
// state runs through both pages, so phrasings do not repeat. Pure and deterministic.

import type { InsightFinding } from '../finding.ts';
import type { InsightRunAll } from '../run-all.ts';
import type { PortfolioFacts } from '../facts.ts';
import { uncomparedOf } from '../tests/cio-d1.ts';
import { page1Select } from '../select.ts';
import { PAGE1_DEFAULTS } from '../defaults.ts';
import { composeObservation, figureTokens, newPage, type Observation, type ObservationSentence, type PageState } from './compose.ts';
import { linkPass, type Link } from './link.ts';
import { overallView } from './overall.ts';
import { neutralLineOf, page2Text as page2TextOf } from './page2.ts';
import { renderSentence } from './template.ts';
import { fundName } from './format.ts';
import { splitSentences } from './lint.ts';
import { ipsRowOf, SOVEREIGN } from '../exposure.ts';
import { notAnIssuer } from '../../engine/lookthrough/issuer-lines.ts';

export type PageItem = {
  text: string;
  /** The reading column's label (page 2's fund rows), when the item is one. */
  label?: string;
  /** The finding (and merged children) the text is written from. */
  findingIds: string[];
  /** W-218 (V-199 item 11): a line under "Nothing to report" written from a test's reading with no finding: the tests whose
   * reading it reports (the evidence panel's Basis line names them). */
  rules?: string[];
  /** Sentences that did not fit the item's four sentences and seventy words: they print in its evidence rows. */
  evidence: string[];
  /** Findings a link sentence of this item reconciles it with. */
  links: string[];
  /** The client names the text carries (a number inside one is no figure). */
  names: string[];
};
export type PageSection = { heading: string; items: PageItem[] };
export type PageText = { title: string; sections: PageSection[] };

/** Trimming order (D237.4): the claim always stays; the link, the implication and the class marker next; then the evidence;
 * guards and caveats and the matter to weigh go first. */
const KEEP: Readonly<Record<string, number>> = { claim: 0, link: 1, lead: 2, implication: 2.5, class: 3, evidence: 4, notes: 5, discussion: 6 };
const words = (s: string): number => s.trim().split(/\s+/).filter((w) => w !== '').length;

export function trimmed(sentences: readonly ObservationSentence[]): { kept: ObservationSentence[]; dropped: ObservationSentence[] } {
  // the first evidence sentence carries the figures that establish the claim: it is kept before the implication
  // (round 2, sentence 18: the Regular-plan premium of a merged item is evidence that stays)
  const firstEv = sentences.findIndex((s) => s.role === 'evidence');
  const kept = sentences.map((s, i) => (i === firstEv || (s.role === 'evidence' && s.tests.includes('CIO-H1')) ? { ...s, role: 'lead' } : s));
  const dropped: ObservationSentence[] = [];
  // W-205 (sentences): sentences are counted as a reader counts them (a phrasing may hold two)
  const over = (): boolean => kept.reduce((t, s) => t + splitSentences(s.text).length, 0) > PAGE1_DEFAULTS.page1Sentences || kept.reduce((t, s) => t + words(s.text), 0) > PAGE1_DEFAULTS.page1HardWords;
  while (over()) {
    let at = -1;
    for (let i = kept.length - 1; i >= 0; i--) {
      const r = KEEP[kept[i]!.role] ?? 4;
      if (r > 0 && (at < 0 || r > (KEEP[kept[at]!.role] ?? 4))) at = i;
    }
    if (at < 0) break;
    dropped.push(...kept.splice(at, 1));
  }
  const back = (s: ObservationSentence): ObservationSentence => (s.role === 'lead' ? { ...s, role: 'evidence' } : s);
  return { kept: kept.map(back), dropped: dropped.map(back) };
}

const blank = (text: string, names: string[] = []): PageItem => ({ text, findingIds: [], evidence: [], links: [], names });

/** W-205 (sentences): link and fold sentences that say "X is also ..." of the same X become one sentence ("X is also A, and
 * B."), never two stacked sentences. */
export function joinAlso(links: readonly Link[]): Link[] {
  const out: Link[] = [];
  for (const l of links) {
    const m = /^(.+?) is also (.+)\.$/.exec(l.text);
    const prev = out.length > 0 ? /^(.+?) is also (.+)\.$/.exec(out[out.length - 1]!.text) : null;
    // W-205 round 2: "X is also A." then "X also reads B, so C." joins too: "X is also A, and reads B, so C."
    const verb = /^(.+?) also (reads|trails|holds|carries) (.+)\.$/.exec(l.text);
    if (m && prev && prev[1] === m[1]) {
      const p = out.pop()!;
      out.push({ ...p, text: `${prev[1]} is also ${prev[2]!.replace(/, and /g, ', ')}, and ${m[2]}.`, names: [...new Set([...p.names, ...l.names])] });
    } else if (!m && verb && prev && prev[1] === verb[1]) {
      const p = out.pop()!;
      out.push({ ...p, text: `${prev[1]} is also ${prev[2]}, and ${verb[2]} ${verb[3]}.`, names: [...new Set([...p.names, ...l.names])] });
    } else out.push(l);
  }
  return out;
}

function itemOf(o: Observation, links: readonly Link[]): PageItem {
  const s = [...o.sentences];
  links = joinAlso(links);
  // a link follows the claim and its evidence, so a pronoun of the evidence still points at the claim's subject
  const claimEnd = s.findIndex((x) => x.role !== 'claim' && x.role !== 'evidence');
  s.splice(claimEnd < 0 ? s.length : claimEnd, 0, ...links.map((l): ObservationSentence => ({ text: l.text, tests: [o.testId], role: 'link', phrasing: 'link' })));
  const { kept, dropped } = trimmed(s);
  return {
    text: kept.map((x) => x.text).join(' '), findingIds: o.findingIds, evidence: dropped.map((x) => x.text), links: links.map((l) => l.withFinding),
    names: [...new Set([...o.names, ...links.flatMap((l) => l.names)])],
  };
}

/** The one sentence a folded item leaves in its host. */
function foldSentence(f: InsightFinding): Link | null {
  const fig = f.figures as Record<string, unknown>;
  const row = (k: string) => f.rows.funds.find((r) => r.key === k);
  let tpl: string | null = null; let view: Record<string, unknown> = {};
  if (f.testId === 'CIO-X1') { const r = row(fig.largest as string); view = { name: fundName(r?.label ?? String(fig.largest)), cr: r?.valueCr ?? null }; tpl = '{name:name} is also the largest equity fund in the portfolio.'; }
  if (f.testId === 'CIO-B5') { const top = (fig.largestNonLiquid ?? fig.largest) as { label: string; pct: number }; view = { name: fundName(top.label), pct: top.pct, limit: fig.limitPct, unit: fig.topIsFund === false ? 'holding' : 'scheme' }; tpl = '{name:name} is also {sharepct:pct} of the portfolio, above the {sharepct:limit} limit for one {text:unit}.'; }
  if (!tpl) return null;
  const names = [String(view.name)];
  const r = renderSentence(tpl, view, { items: {}, names });
  const alt = f.testId === 'CIO-B5' ? renderSentence('{name:name} is also above the {sharepct:limit} limit for one {text:unit}.', view, { items: {}, names })?.text : undefined;
  return r ? { text: r.text, withFinding: f.id, names, ...(alt ? { alt } : {}) } : null;
}

function composeAll(shown: readonly InsightFinding[], page: PageState, withLinks: boolean, folded: ReadonlyArray<{ f: InsightFinding; into: string }> = []): PageItem[] {
  const fs = [...shown, ...folded.map((x) => x.f)];
  const links = withLinks ? linkPass(fs) : new Map<number, Link[]>();
  const folds = new Map<number, number>(folded.map((x, k) => [shown.length + k, shown.findIndex((s) => s.id === x.into)] as [number, number]).filter(([, h]) => h >= 0));
  // a folded item's links and its own one sentence move to its host; at most two link sentences an item
  const hosted = new Map<number, Link[]>();
  const push = (i: number, l: Link): void => { const xs = hosted.get(i) ?? []; if (!xs.some((x) => x.text === l.text)) hosted.set(i, [...xs, l]); };
  for (const [j, h] of folds) { const own = foldSentence(fs[j]!); if (own) push(h, own); else push(h, { text: '', withFinding: fs[j]!.id, names: [] }); }
  fs.forEach((_, i) => { for (const l of links.get(i) ?? []) push(folds.get(i) ?? i, l); });
  const out: PageItem[] = [];
  fs.forEach((f, i) => {
    if (folds.has(i)) return;
    const o = composeObservation(f, page);
    if (!o) return;
    const own = new Set(o.sentences.flatMap((x) => figureTokens(x.text)));
    const ls = (hosted.get(i) ?? []).map((l) => (l.alt && figureTokens(l.text).some((t) => own.has(t)) ? { ...l, text: l.alt } : l));
    const item = itemOf(o, ls.filter((l) => l.text !== '').slice(0, 2));
    item.links = [...new Set(ls.map((l) => l.withFinding))];
    out.push(item);
  });
  return out;
}

function neutralItems(run: InsightRunAll, neutral: ReturnType<typeof page1Select>['neutral']): PageItem[] {
  const out: PageItem[] = [];
  for (const n of neutral) {
    let text = run.page2 ? neutralLineOf(n.family, run.page2) : null;
    if (!text && n.tests.every((t) => t.kind === 'not-evaluated') && run.page1) {
      const tpl = n.family === 'concentration' ? 'Company and sector concentration was not read for the {money:book}: no look-through is on file.'
        : n.family === 'quality' ? 'Fund quality was not read for the {money:book}: no category comparison or returns are on file.'
        : n.family === 'same-job' ? 'Duplication across funds was not read for the {money:book}: no company lists are on file.' : null;
      text = tpl ? renderSentence(tpl, { book: run.page1.bookCr }, { items: {}, names: [] })?.text ?? null : null;
    }
    if (text) out.push({ ...blank(text), rules: [...new Set(n.tests.map((t) => t.testId))] });
  }
  return out;
}

/** W-201 round 2: funds whose returns could not be read against a benchmark are said once, with their value (D1 and D1P
 * are not evaluated for them; "What is right" never speaks for them). */
function uncomparedItem(run: InsightRunAll, facts: PortfolioFacts | undefined): PageItem | null {
  if (!facts) return null;
  const u = uncomparedOf(facts);
  if (u.funds === 0) return null;
  const d1 = run.results.find((r) => r.testId === 'CIO-D1');
  const all = d1?.kind === 'not-evaluated';
  const tpl = all
    ? 'The returns of the {count:funds} funds, {money:cr}, could not be read against a benchmark: {text:why}, so no fund is called ahead or behind.'
    : u.funds === 1 ? 'The returns of one more fund, {money:cr}, could not be read against a benchmark and are left out of the reading.'
    : 'The returns of {count:funds} more funds, {money:cr}, could not be read against a benchmark and are left out of the reading.';
  // W-205 (review item 13): the reason is the engine's own (u.why), never one assumed for every case
  const why = u.why === null ? 'no benchmark figure is on file for them' : /not identified/i.test(u.why) ? 'no benchmark could be identified for them'
    : /date/i.test(u.why) ? 'no benchmark figure of the same date is on file' : 'no benchmark figure is on file for them';
  const r = renderSentence(tpl, { funds: u.funds, cr: u.cr, why }, { items: {}, names: [] });
  return r ? { text: r.text, findingIds: [], evidence: [], links: [], names: [], rules: ['CIO-D1'] } : null;
}

/** W-205 (review item 10): when the IPS table's single-issuer row is above its limit and the largest issuer is the government, which
 * CIO-F1 does not name (it names companies), one line says so with the table's own figures. Government paper counts toward the limit
 * like any issuer (the owner's ruling of 27 Dec 2026, KI-577; CR-0046). */
function sovereignItem(facts: PortfolioFacts | undefined): PageItem | null {
  const d = facts?.detail;
  if (!d) return null;
  const row = ipsRowOf(d, 'snIssuer');
  if (!row || !row.breach || row.actual === null || d.debt.kind === 'missing') return null;
  const top = d.debt.v.issuers.filter((i) => notAnIssuer(i.label) === null).sort((a, b) => b.pct - a.pct)[0];
  if (!top || !SOVEREIGN.test(top.label) || Math.abs(top.pct - row.actual) > 0.005) return null;
  const r = renderSentence('{name:issuer} paper is {sharepct:pct} of the debt, above the {sharepct:limit} the IPS table allows one issuer.',
    { issuer: top.label, pct: row.actual, limit: row.max }, { items: {}, names: [top.label] });
  return r ? { text: r.text, findingIds: [], evidence: [], links: [], names: [top.label], rules: ['CIO-F1'] } : null;
}

/** Page 1's text, from the run's selection. */
export function page1TextOf(run: InsightRunAll, page: PageState = newPage(), facts?: PortfolioFacts): PageText | null {
  if (!run.page1) return null;
  const p = page1Select(run.selection, run.results);
  const sections: PageSection[] = [];
  // the link pass runs over "needs attention" and "what is right" together (a laggard that reads Consistent outperformer)
  const both = composeAll([...p.attention, ...p.positives], page, true, p.folded ?? []);
  const printed = (id: string): string | null => both.find((it) => it.findingIds.includes(id))?.text ?? null;
  const ov = overallView(p.overall, p.attention.length === 0, run.scopeKey, printed);
  if (ov) sections.push({ heading: 'Overall view', items: [{ text: ov.text, findingIds: ov.restsOn, evidence: [], links: [], names: ov.names }] });
  const attIds = new Set(p.attention.map((f) => f.id));
  const attention = both.filter((it) => attIds.has(it.findingIds[0]!));
  if (attention.length > 0) sections.push({ heading: 'Needs attention', items: attention });
  const positives = both.filter((it) => !attIds.has(it.findingIds[0]!));
  if (positives.length > 0) sections.push({ heading: 'What is right', items: positives });
  const confirm = composeAll(p.toConfirm, page, false);
  // W-223: returns that could not be read are a gap in the data: the line goes under the page's heading for gaps ("To
  // confirm"), never under "Nothing to report"
  const unc = uncomparedItem(run, facts);
  if (unc) confirm.push(unc);
  if (confirm.length > 0) sections.push({ heading: 'To confirm', items: confirm });
  const neutral = neutralItems(run, p.neutral);
  const sov = sovereignItem(facts);
  if (sov) neutral.push(sov);
  if (neutral.length > 0) sections.push({ heading: 'Nothing to report', items: neutral });
  return { title: 'Portfolio observations', sections };
}

/** Page 2's text, from the run's page-2 data; null when the book holds too few equity funds for the page. */
export function page2PageOf(run: InsightRunAll, page: PageState = newPage()): PageText | null {
  if (!run.page2 || run.page2.mode !== 'page') return null;
  const t = page2TextOf(run.page2, run.scopeKey, page);
  const one = (heading: string, text: string | null): PageSection[] => (text ? [{ heading, items: [blank(text, t.names)] }] : []);
  const labels = new Map<string, string>();
  for (const c of run.page2.categories) for (const f of c.funds) labels.set(f.key, f.label);
  return {
    title: 'Mutual funds: how many funds do the same job',
    sections: [
      ...one('Opening', t.opening),
      ...one('Categories', t.lines.category),
      ...one('Closest pairs', t.lines.topPairs),
      ...one('Companies held across funds', t.lines.commonCompanies),
      ...one('Sub-scale positions', t.lines.subScale),
      ...(t.lines.duplicates.length > 0 ? [{ heading: 'The same scheme twice', items: t.lines.duplicates.map((text) => blank(text, t.names)) }] : []),
      ...one('Cost of the structure', t.lines.cost),
      ...one('Fund readings', t.lines.readings),
      ...one('Not mutual funds', t.lines.notMutualFunds ?? null),
      ...(t.readingLabels.length > 0 ? [{
        heading: 'Reading column',
        items: t.readingLabels.map((r): PageItem => ({ ...blank(labels.get(r.fund) ?? r.fund), label: [r.label, ...r.tags].join('; ') })),
      }] : []),
    ],
  };
}

/** Both pages, with one page state (page 1 first). */
export function pageTexts(run: InsightRunAll, facts?: PortfolioFacts): { page1: PageText | null; page2: PageText | null } {
  const page = newPage();
  return { page1: page1TextOf(run, page, facts), page2: page2PageOf(run, page) };
}

/** A page as plain text: the title, each heading, each item (numbered under "Needs attention"), labels after a colon. */
export function printPage(p: PageText): string {
  const out: string[] = [p.title.toUpperCase(), ''];
  for (const s of p.sections) {
    out.push(s.heading);
    s.items.forEach((it, i) => out.push(`${s.heading === 'Needs attention' ? `${i + 1}. ` : it.label !== undefined ? '' : '- '}${it.text}${it.label !== undefined ? `: ${it.label}` : ''}`));
    out.push('');
  }
  return out.join('\n').trimEnd() + '\n';
}

/** Every sentence of a page's prose items (the reading column's labels are no sentences). */
export const pageSentences = (p: PageText): string[] => p.sections.flatMap((s) => s.items.filter((i) => i.label === undefined).flatMap((i) => splitSentences(i.text)));
