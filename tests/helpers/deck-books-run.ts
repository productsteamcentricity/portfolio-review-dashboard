// The deck of a book of tests/fixtures/deck-books.ts, through the real store and the Node wiring, as an analyst who uploads the
// base file, accepts it and downloads: nothing ticked or unticked (the page as it opens). The page's embedded blocks are the
// committed reference data, so the month's Market Update, the MF Analysis and the cost ratios are there as in the browser.
// The Office file is read as zip/XML; PowerPoint is never started.

import { createStore, deckInputsOf, type DeckDownload, type Store } from '../../app/src/ui/store.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { loadSheetJS } from './sheetjs.ts';
import { loadPptxGenJS } from './pptxgenjs.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { FILE_BLOCK_TEXT, fixtureById, NODE_BUILD, nodeWiring, type NodeWiring } from './node-wiring.ts';
import { pageLogos } from './two-families.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import { addRowInput, newAdditionInput, withDestinationAdded, worksheetVM } from '../../app/src/views/worksheet-vm.ts';
import { planned } from './rebalancing-plan.ts';
import { tickEverySlide } from './every-slide.ts';
import { slideInventory, type SlideInventory } from './slide-inventory.ts';
import { deckPlanOf, type DeckPlan } from '../../app/src/views/deck-picker-vm.ts';

/** The page's blocks, as the browser finds them (data/refdata.ts reads the document). */
export function withPageBlocks(): void {
  (globalThis as unknown as { document: unknown }).document = {
    getElementById: (id: string) => { const t = FILE_BLOCK_TEXT(id); return t === null ? null : { textContent: t }; },
  };
}

/** `blocks: false`: the page's blocks (the cost ratios among them) are not there; for the first book of a process only, since the store
 * reads them once. */
export function storeOf(b: DeckBook, w: NodeWiring, opts: { screener?: ScreenerPort; blocks?: boolean } = {}): Store {
  if (opts.blocks !== false) withPageBlocks();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, ...(opts.screener ? { screener: opts.screener } : {}) });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `deck-${b.id}.xlsx`, bytes: bookBytes(loadSheetJS(), b.book) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  if (store.get().upload.stage !== 'review') throw new Error(`${b.id}: the base file was not accepted`);
  acknowledgeAllCatalogue(store, { earlierCards: false });
  return store;
}

/** `ofSlide`: the plan id of every slide of the file, in file order. */
export type BookDeck = { book: DeckBook; bytes: Uint8Array; inv: SlideInventory; slideIds: string[]; ofSlide: string[]; plan: DeckPlan; store: Store; wiring: NodeWiring };

const wiringOf = (channel: 'preview' | 'release'): NodeWiring => nodeWiring({ ...NODE_BUILD, channel } as typeof NODE_BUILD);

type DeckOpts = { channel?: 'preview' | 'release'; download?: DeckDownload; toggles?: boolean; /** The name typed for the cover (CR-0037); none by default. */ name?: string; /** The risk profile chosen; none by default. */ profile?: number; /** As storeOf. */ screener?: ScreenerPort; blocks?: boolean; /** The adviser's plan, made in the store: the deck is the With Rebalancing one. */ rebalance?: (store: Store) => void; /** The scope picked (a client's or an adviser's key); the family by default. */ scope?: string; /** What the analyst does last before the download. */ after?: (store: Store) => void };
async function deckOfStore(book: DeckBook, store: Store, w: NodeWiring, opts: DeckOpts): Promise<BookDeck> {
  if (opts.name) store.dispatch({ type: 'deck-name-typed', name: opts.name });
  if (opts.profile !== undefined) store.dispatch({ type: 'ips-profile', profile: opts.profile });
  if (opts.scope) store.dispatch({ type: 'scope-picked', key: opts.scope });
  if (opts.toggles) tickEverySlide(store);
  opts.after?.(store);
  const out = await store.exportFrameDeck(opts.download ?? { kind: 'full' });
  if (out.kind !== 'deck') throw new Error(`${book.id}: no deck (${JSON.stringify(out)})`);
  const bytes = w.last.pptx!.bytes;
  const ofSlide = w.last.pptx!.numbering!.flatMap((n) => Array<string>(n.pages).fill(n.id));
  return { book, bytes, inv: await slideInventory(bytes, loadPptxGenJS().JSZip as never), slideIds: out.slideIds, ofSlide, plan: deckPlanOf(deckInputsOf(store.get(), 'compute')!), store, wiring: w };
}

/** The default client deck of a book, on the preview channel or (`channel: 'release'`) the release channel; `toggles`: every
 * slide the analyst can tick is ticked. */
export async function deckOfBook(b: DeckBook, opts: DeckOpts = {}): Promise<BookDeck> {
  const w = wiringOf(opts.channel ?? 'preview');
  const store = storeOf(b, w, opts);
  if (opts.screener) await store.screenerRefresh();
  if (opts.rebalance) { opts.rebalance(store); store.dispatch({ type: 'review-mode', mode: 'RB' }); }
  return deckOfStore(b, store, w, opts);
}

/** The With Rebalancing deck of the rebalancing tests' synthetic family and plan (tests/helpers/rebalancing-plan.ts). */
export function rebalancingDeck(opts: DeckOpts = {}): Promise<BookDeck> {
  const w = wiringOf(opts.channel ?? 'preview');
  // making the family's base file takes the page's document away: made first, so that the first deck of a process has the blocks too
  fixtureById('family-a');
  if (opts.blocks !== false) withPageBlocks();
  const store = planned(w);
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  return deckOfStore({ id: 'rebalancing', title: 'a family with a rebalancing plan', holdings: store.get().review!.holdings.length, members: 2, distributors: 2, book: [] }, store, w, opts);
}

/** A plan of one row: `name` is topped up with new money, Crore. */
export const topUp = (name: string, crore: number) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  const e = vm.kind === 'review' ? vm.entries.find((x) => x.name === name) : undefined;
  if (!e) throw new Error(`${name} is not held`);
  store.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Top-Up', { basis: 'amount', paise: crore * 1e9 })! });
};
/** CR-0052: a consolidation: of the funds a book holds every `step`-th is sold whole, for each of its clients, into the client's largest
 * fund of the same kind that stays (or his largest fund). */
export const consolidate = (step: number) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  const funds = vm.entries.filter((e) => /Mutual Fund/i.test(e.group) && !e.own && !e.belowZero);
  const sold = funds.filter((_e, i) => i % step === step - 1), stay = funds.filter((e) => !sold.includes(e));
  for (const e of sold) for (const c of e.clients) {
    const own = stay.filter((x) => x.clients.some((y) => y.client === c.client));
    const to = own.find((x) => x.group === e.group) ?? own[0] ?? stay[0]!;
    store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
    const row = store.get().scenario.plan.rows.at(-1)!;
    const next = withDestinationAdded(row, { kind: 'held', holdingIds: to.holdingIds });
    if (!next || !('destinations' in next)) throw new Error(`${e.name}: no destination`);
    const { id: _id, ...rest } = { ...next, destinations: next.destinations.map((d) => ({ ...d, share: { basis: 'pct' as const, bp: 10000 } })) };
    store.dispatch({ type: 'plan-row-change', id: row.id as string, row: rest as never });
  }
};
/** New money into the first fund of one of the app's lists that is not held. */
export const buyListed = (list: 'PMS_PERF' | 'AIF_PERF' | 'MF_PERF', crore: number, name = /./) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  const held = new Set(vm.entries.map((x) => x.name)), f = (store.fundList() ?? []).find((x) => x.choice.kind === 'listed' && x.choice.list === list && !held.has(x.choice.name) && name.test(x.choice.name));
  if (!f) throw new Error(`no fund of ${list}`);
  store.dispatch({ type: 'plan-row-add', row: { ...newAdditionInput(f.choice, vm.clients[0]!.value), add: { basis: 'amount', paise: crore * 1e9 } } as never });
};
/** CR-0059 (D451): plan rows for one held fund: `part` of it (hundredths of a percent; 10000: the whole) goes into the funds of `into`, held or of
 * the app's lists, by the share given with each. */
export const move = (from: string, part: number, into: ReadonlyArray<readonly [string, number]>, member?: number) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  const e = vm.entries.find((x) => x.name === from);
  if (!e) throw new Error(`${from} is not held`);
  for (const [i, c] of e.clients.entries()) {
    if (member !== undefined && i !== member) continue; // one of the members who hold it
    store.dispatch({ type: 'plan-row-add', row: part === 10000 ? addRowInput(e, c.client as string, 'Exit', null)! : addRowInput(e, c.client as string, 'Partial Rebalance', { basis: 'pct', bp: part })! });
    const added = store.get().scenario.plan.rows.at(-1)!;
    let row = added;
    for (const [name] of into) {
      const to = vm.entries.find((x) => x.name === name), listed = (store.fundList() ?? []).find((x) => x.choice.kind === 'listed' && x.choice.name === name)?.choice, choice = to ? { kind: 'held' as const, holdingIds: to.holdingIds } : listed;
      const next = choice ? withDestinationAdded(row, choice) : null;
      if (!next) throw new Error(`${name}: no destination`);
      row = { ...next, id: added.id } as typeof row;
    }
    if (!('destinations' in row)) throw new Error(`${from}: no destination`);
    const { id: _id, ...rest } = { ...row, destinations: row.destinations.map((d, i) => ({ ...d, share: { basis: 'pct' as const, bp: into[i]![1] } })) };
    store.dispatch({ type: 'plan-row-change', id: added.id as string, row: rest as never });
    const kept = store.get().scenario.plan.rows.at(-1)!;
    if (!('destinations' in kept) || kept.destinations.length !== into.length) throw new Error(`${from}: the plan did not take the destinations`);
  }
};
/** A holding sold whole at every client that has it, the money kept as cash. */
export const exitWhole = (name: string) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  const e = vm.kind === 'review' ? vm.entries.find((x) => x.name === name) : undefined;
  if (!e) throw new Error(`${name} is not held`);
  for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
  store.dispatch({ type: 'plan-cash', on: true });
};
/** CR-0064 (D475): every holding sold whole for each client and the money kept as cash, or all of them but `stays`. */
export const sellAll = (stays: string | null = null) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  if (stays !== null && !vm.entries.some((e) => e.name === stays)) throw new Error(`${stays} is not held`);
  for (const e of vm.entries) if (e.name !== stays) for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
  store.dispatch({ type: 'plan-cash', on: true });
};
/** CR-0058 (D425): one held fund sold whole, for each client, into another held one, or (D436) into a fund of the app's lists, or (D442,
 * `typed`) into a fund the analyst typed. */
export const exchange = (from: string, into: string, typed = false) => (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  const [e, to] = [from, into].map((n) => (vm.kind === 'review' ? vm.entries.find((x) => x.name === n) : undefined));
  const listed = to ? null : (store.fundList() ?? []).find((x) => x.choice.kind === 'listed' && x.choice.name === into)?.choice;
  const choice = to ? { kind: 'held' as const, holdingIds: to.holdingIds } : typed ? { kind: 'typed' as const, name: into } : listed;
  if (!e || !choice) throw new Error(`${from} is not held, or ${into} is neither held nor listed`);
  for (const c of e.clients) {
    store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
    const row = store.get().scenario.plan.rows.at(-1)!, next = withDestinationAdded(row, choice);
    if (!next || !('destinations' in next)) throw new Error(`${from}: no destination`);
    const { id: _id, ...rest } = { ...next, destinations: next.destinations.map((d) => ({ ...d, share: { basis: 'pct' as const, bp: 10000 } })) };
    store.dispatch({ type: 'plan-row-change', id: row.id as string, row: rest as never });
  }
};
/** The least plan: the largest fund stays as it is. With it a deck of any book can be the With Rebalancing one, the AI Analyst's draft in it. */
export function keepOne(store: Store): void {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  const e = vm.entries[0]!;
  store.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Retain', null)! });
}
