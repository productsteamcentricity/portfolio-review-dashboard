// CR-0041: a spread of synthetic books for the commentary, wider than the named decks: 4 to 40 holdings drawn from the pool of the
// synthetic books already committed (invented amounts; public scheme names of the reference data), with the sizes, the risk profile
// and the MF Screener pack varied. One number gives one book, always the same.

import type { BookRow } from '../fixtures/make-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { largeBook, familyBook } from '../fixtures/deck-books.ts';
import * as insight from '../fixtures/insight-books.ts';
import { cioShownStateOf, cioWordedRunOfState, type Store } from '../../app/src/ui/store.ts';
import { cioPage1VM, type CioItemVM } from '../../app/src/views/cio-pages-vm.ts';
import { saidOf } from '../../app/src/commentary/page1.ts';
import { tidy } from '../../app/src/commentary/observations.ts';
import { leadOf, refusal } from '../../app/src/commentary/say.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import { claimFaults, commentaryOf, ctxOf, deckFigureFaults, limitFaults, namesOf, planFaults, repeatFaults, standingFaults } from './commentary-checks.ts';
import { snapshotSlideFaults } from './snapshot-checks.ts';
import { deckOfBook, storeOf, type BookDeck } from './deck-books-run.ts';
import { liveRanksPack, packPort } from './ai-analyst.ts';
import { nodeWiring } from './node-wiring.ts';

/** A repeatable stream of numbers from 0 to 1. */
function stream(seed: number): () => number {
  let x = (seed * 2654435761 + 12345) >>> 0;
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
}
const POOL: readonly BookRow[] = (() => {
  const seen = new Set<string>(), out: BookRow[] = [];
  const all = [largeBook().book, familyBook().book, ...[insight.case1, insight.case3, insight.case4, insight.case5, insight.case6, insight.case7, insight.case8].map((mk) => mk().book)].flat();
  for (const r of all) if (!seen.has(r.name)) { seen.add(r.name); out.push(r); }
  return out;
})();

export type Varied = { book: DeckBook; /** The risk profile chosen, or none. */ profile: number | undefined; pack: boolean };
const SIZES = [4, 8, 8, 14, 24, 40];
export function variedBook(n: number): Varied {
  const next = stream(n);
  const size = SIZES[n % SIZES.length]!;
  // a book leans to one asset class, so that income, mixed and growth portfolios all come up
  const lean = (['Equity', 'Debt', 'Hybrid', null] as const)[Math.floor(next() * 4)]!;
  const pool = POOL.map((r) => ({ r, w: next() * (lean !== null && r.asset === lean ? 0.35 : 1) })).sort((a, b) => a.w - b.w).map((x) => x.r);
  const book = pool.slice(0, size).map((r, i): BookRow => {
    // most lines alike, some far larger, some small
    const lakh = 10 + next() * 60 * (next() < 0.15 ? 6 : 1) * (next() < 0.2 ? 0.1 : 1);
    const mv = Math.round(lakh * 1e5), xirr = Math.round((2 + next() * 16) * 10) / 10;
    return { ...r, client: size > 10 && i % 3 === 0 ? 'Sample Member Two' : 'Sample Member One', dist: 'Centricity', folio: `V${n}-${i + 1}`, mv, invested: Math.round(mv * (0.7 + next() * 0.4)), xirr, bmxirr: Math.round((xirr + next() * 6 - 3) * 10) / 10 };
  });
  return { book: { id: `varied-${n}` as never, title: `book ${n} of the spread`, holdings: book.length, members: size > 10 ? 2 : 1, distributors: 1, book }, profile: n % 3 === 0 ? undefined : n % 5, pack: n % 2 === 1 };
}

/** A spread-out book WITH bonds held directly: every fund of the pool in much the same amount and each bond a small line, so that no line,
 * company or issuer is large. The strengths on the size of the holdings and of the companies are for such a book (CR-0043). */
export function spreadWithBonds(): Varied {
  const lines = [...POOL.filter((r) => / Fund-Reg\(G\)$/.test(r.name)).slice(0, 40).map((r, i) => ({ r, lakh: 100 + i })), ...POOL.filter((r) => r.product === 'NCD').map((r, i) => ({ r, lakh: 5 + i }))];
  const book = lines.map(({ r, lakh }, i): BookRow => ({ ...r, client: 'Sample Member One', dist: 'Centricity', folio: `B-${i + 1}`, mv: lakh * 1e5, invested: lakh * 8e4, xirr: 11, bmxirr: 10 }));
  return { book: { id: 'spread-with-bonds' as never, title: 'a spread-out book with bonds', holdings: book.length, members: 1, distributors: 1, book }, profile: 2, pack: true };
}

/** What the slide would print of page 1, and what is wrong with it: a sentence of the engine's own, or one the commentary's rules refuse.
 * `unworded`: the items kept on the page in the engine's words, not put on the slide by default. */
export function page1Faults(store: Store): { page: CioItemVM[]; items: CioItemVM[]; unworded: CioItemVM[]; bad: string[] } {
  const s = store.get(), run = cioWordedRunOfState(s);
  if (!run || 'why' in run) return { page: [], items: [], unworded: [], bad: [] };
  const said = saidOf(run), all = (cioPage1VM(run, cioShownStateOf(s, run))?.sections ?? []).flatMap((x) => x.items);
  const items = all.filter((i) => i.inDeck);
  const bad = items.flatMap((i) => {
    const facts = said.get(i.text);
    if (!facts) return [`the engine's own sentence (${i.testIds.join()}): ${i.text}`];
    const why = refusal(i.text, facts);
    return [...(why === null ? [] : [`${why}: ${i.text}`]), ...(tidy(i.text, 'lakh') === i.text ? [] : [`not in the deck's words: ${i.text}`])];
  });
  return { page: all, items, unworded: all.filter((i) => (i.kind === 'overall' || i.kind === 'attention' || i.kind === 'right') && !said.has(i.generated)), bad };
}

const portOf = (v: Varied): { screener?: ScreenerPort } => (v.pack ? { screener: packPort(liveRanksPack()) } : {});
/** The store of a book, its profile chosen and its pack loaded. */
export async function variedStore(v: Varied, blocks = true): Promise<Store> {
  const store = storeOf(v.book, nodeWiring(), { ...portOf(v), blocks });
  if (v.pack) await store.screenerRefresh();
  if (v.profile !== undefined) store.dispatch({ type: 'ips-profile', profile: v.profile });
  return store;
}
export const variedDeck = (v: Varied, blocks = true): Promise<BookDeck> => deckOfBook(v.book, { channel: 'release', blocks, ...portOf(v), ...(v.profile === undefined ? {} : { profile: v.profile }) });

/** The faults of a deck's Portfolio Observations: the engine's own words, a refused sentence, a limit that is not the profile's, a claim the
 * slides contradict, opposite advice anywhere in the deck, and a figure or a finding said twice. A figure Fund Quality and Risk or Debt
 * Details repeats in the engine's own findings is not the commentary's to change: those are counted apart (`engine`). */
export function observationFaults(d: BookDeck): { bullets: number; bad: string[]; engine: string[] } {
  const p = page1Faults(d.store), c = ctxOf(d), all = commentaryOf(d), names = namesOf(c);
  const own = all.filter((t) => t.at === 'C-44'), leads = own.map((t) => leadOf(t.text).lead);
  // a whole portfolio in equity is 100.00% of one thing and of another
  // the Review Snapshot is the page of the whole review: it gives the findings' figures again on purpose (CR-0050)
  const twice = repeatFaults(all.filter((t) => t.at !== 'C-07'), names.all).filter((t) => /\bC-44\b/.test(t) && !t.startsWith('100.0'));
  return {
    bullets: own.length,
    bad: [
      ...p.bad, ...deckFigureFaults(d, c).bad, ...snapshotSlideFaults(d, undefined, c), ...own.flatMap((t) => limitFaults(t.text, c)), ...claimFaults(own, c), ...standingFaults(all, c), ...planFaults(d),
      ...leads.filter((l, i) => l === '' || leads.indexOf(l) !== i).map((l) => `opens twice, or with no finding: "${l}"`),
      ...twice.filter((t) => !/\bC-4[68]\b/.test(t)),
    ],
    engine: twice.filter((t) => /\bC-4[68]\b/.test(t)),
  };
}
