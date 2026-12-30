// CR-0057: the checks between the slides of one deck: "Our view" of the Review Snapshot (C-07) says what the Portfolio Observations (C-44)
// open with; a weighted figure has one name and one value on C-07 and on the analytics slides (C-54); and no sentence of the Snapshot, the
// Observations, the CIO pages, the analytics or Rebalance and Why advises what the plan of the deck, or its figures, do not bear out.
// Each reads what is printed, so that a test can show it failing on a changed text.

import type { BookDeck } from './deck-books-run.ts';
import { activeFunds, advisingOf, analyticsTexts, claimFaults, ctxOf, factsOfLine, isPart, planFaults, shapeText, slidesOf, standingFaults, type Said1 } from './commentary-checks.ts';
import { designOf, readSnapshot } from './snapshot-checks.ts';
import { cioPage1VM } from '../../app/src/views/cio-pages-vm.ts';
import { deckRun } from '../../app/src/commentary/page1.ts';
import { unconnected } from '../../app/src/commentary/argument.ts';
import { tagOf } from '../../app/src/commentary/say.ts';
import { deckPlans } from '../../app/src/exports/pptx/screen-deck.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';

/** The first paragraph of the Observations as printed, and the kind of finding it is; null: the deck has none. */
export function openingLine(d: BookDeck): { text: string; id: string } | null {
  const text = slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n')).find((t) => t.trim() !== '' && !isPart(t));
  if (text === undefined) return null;
  const inp = deckInputsOf(d.store.get(), 'compute')!, flat = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase(), own = flat(unconnected(text));
  const items = cioPage1VM(deckRun(inp.cio!.run!, deckPlans(inp, d.ofSlide)) as never, inp.cio!.state)!.sections.flatMap((x) => x.items);
  const i = items.find((x) => own.startsWith(flat(x.text)));
  return { text, id: !i ? '' : i.kind === 'overall' ? (tagOf(factsOfLine(d, text) ?? undefined) === 'no-cushion' ? 'no-cushion' : 'shape') : i.testIds[0] ?? '' };
}
/** What our view has to say of a finding that has no row of its own on the Snapshot, or is said better together; written out here. */
const SAYS: Readonly<Record<string, string>> = {
  'OBS-FEES': 'active fees have added little or nothing to its return', 'OBS-SLEEVE': 'weak funds of one category repeat each other', 'no-cushion': 'little or no debt is held directly to absorb a decline in its equity',
};
const REPEATED = 'many of its funds hold the same shares';
/** The findings that open the Observations as a breach of a limit, the crowding or the equity exposure: each has a row of its own, so our
 * view never falls back to another finding. Written out here. */
const HAS_ROW = ['CIO-E2', 'CIO-B4', 'CIO-B5', 'CIO-B1', 'CIO-B3', 'CIO-F1', 'CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4', 'CIO-E1'];
/** Our view against the first paragraph of the Observations. `other`: another opening, for the test of the check itself. `by`: how it was read. */
export function leadFaults(d: BookDeck, verdict: string = readSnapshot(d).view.verdict, first = openingLine(d)): { id: string; by: 'words' | 'row' | 'none'; bad: string[] } {
  if (!first) return { id: '', by: 'none', bad: [] };
  // CR-0061: the weak funds of one category open the Observations, and the first row leads with ANOTHER category (the one that holds the
  // most money): our view is then of that row, by its own words
  const sleeve = first.id === 'OBS-SLEEVE' ? /Duplication within (.+?) funds comes with weak results\./.exec(first.text)?.[1] : undefined;
  const elsewhere = sleeve !== undefined && designOf(d).rows.filter((r) => r.kind !== 'overall')[0]?.kind === 'CIO-A3' && designOf(d).rows.filter((r) => r.kind !== 'overall')[0]!.caption !== `${sleeve} funds`;
  const rows = designOf(d).rows.filter((r) => r.kind !== 'overall'), own = rows.find((r) => r.kind === (elsewhere ? 'CIO-A3' : first.id));
  // CR-0061, the review's delta: one company is one row. Where the Observations open with a company whose debt is above the limit for one
  // issuer, the row on the company gives way to the row of that issuer, and our view is of the issuer's row
  const row = own ?? (first.id === 'CIO-B1' ? rows.find((r) => r.kind === 'CIO-F1' && first.text.includes(r.sentences[0]!.split(' is ')[0]!)) : undefined);
  // D484: the active fees are a row of the Snapshot and are said in its words, which follow the return; where the return is too far ahead
  // for that row, our view is of the first row, and of none of the words above
  const words = elsewhere || first.id === 'OBS-FEES' ? undefined : SAYS[first.id] ?? (first.id === 'CIO-A1' && ctxOf(d).findings.some((f) => f.testId === 'CIO-A2' && f.severity !== 'positive') ? REPEATED : undefined);
  const want = words ?? row?.issue;
  // the active fees open the Observations on the pooled return of the active funds' own cash flows (combined.ts activeResult), and on
  // nothing else: where the review has no such return, the page has another opening, whatever our view says
  const c = ctxOf(d), unread = first.id === 'OBS-FEES' && c.pool(activeFunds(c).map((f) => f.key)) === null;
  const bad = first.id === '' ? [`the opening paragraph is no item of the page: ${first.text}`]
    : unread ? [`the Observations are said to open with ${first.id}, and the active funds have no return on their own cash flows`]
    : words === undefined && !row && HAS_ROW.includes(first.id) ? [`the Observations open with ${first.id}, which has no row, and our view is "${verdict}"`]
    : want !== undefined ? (verdict.includes(want) ? [] : [`the Observations open with ${first.id} and our view is "${verdict}"`])
      // a neutral overall view, or a combined insight this slide has no row for: our view takes its first row, and none of the words above
      : [...Object.values(SAYS), REPEATED].some((w) => verdict.includes(w)) ? [`our view opens with a finding the Observations do not: "${verdict}"`] : rows.length > 0 && !verdict.includes(rows[0]!.issue) ? [`our view is not of the first row: "${verdict}"`] : [];
  return { id: first.id, by: words !== undefined ? 'words' : row ? 'row' : 'none', bad };
}

/** The Sharpe ratio, which both slides print under one name: the figures of the strip against the tiles of the analytics slides. */
export const SHARPE = '3Y Sharpe ratio (weighted)';
export function sameFigureFaults(d: BookDeck, strip = readSnapshot(d).strip.measures): { read: number; bad: string[] } {
  const m = strip.find((x) => x.label === SHARPE), bad = strip.filter((x) => /Sharpe/.test(x.label) && x.label !== SHARPE).map((x) => `"${x.label}" is not the name on the other slides`);
  const tile = (id: string): string | null => slidesOf(d, id).flatMap((s) => s.shapes).map((x) => x.text).find((t) => t.includes(SHARPE)) ?? null;
  let read = 0;
  for (const [id, v] of [['C-54', m?.before], ['C-54:pre', m?.before], ['C-54:post', m?.after]] as const) {
    const t = tile(id);
    if (t === null || v === undefined || v === null) continue;
    read++;
    if (!Array.from(t.matchAll(/-?\d+\.\d\d(?!%)/g), (x) => x[0]).includes(v)) bad.push(`C-07 prints ${v} and ${id} "${t.replace(/\n/g, ' ')}"`);
  }
  return { read, bad };
}

/** Every sentence of the deck that advises or claims, the analytics slides' among them, against its plan and its figures. */
export function acrossFaults(d: BookDeck, more: readonly Said1[] = []): string[] {
  const own = [...analyticsTexts(d), ...more], all = [...advisingOf(d), ...own], c = ctxOf(d);
  return [...planFaults(d, own), ...claimFaults(all, c), ...standingFaults(all, c)];
}
