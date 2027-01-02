// CR-0073 (W-301): the rebalancing plan as a small file on the analyst's own computer. Client data lives in the page's memory only, so
// a reload, or a newer version of the page, loses the plan with the base file; this file brings the plan back. Pure: the text of the
// file, a file joined to the review that is loaded, and what section 6 says of both. The store hands the text to the download
// (Store.savePlan) and applies what is loaded with the plan's own actions, so a loaded row is judged as a typed one is.
//
// - The file holds what was TYPED (model/scenario.ts Quantity): an amount in rupees or a percentage, whichever counts. Nothing worked
//   from it is written (the money and the units of a sale): they are worked again on the review the plan is loaded onto.
// - A holding is named by the four labels that make it one holding in the base file (ingest/base-file.ts: client, fund, product and
//   distributor), a listed fund by its key in the app's lists, one typed by hand by its name, as the picker reads it, a client by its name
//   in the base file: a row finds its holdings by the app's own keys, never by its place in the file. The ids of a review are never stored outside it (engine/ids.ts), so none is
//   written; no folio is, and a PAN inside a text is taken out (scrubText).
// - What cannot be joined is left out and named, a line each, never guessed: a client or a holding that is not in the review, a fund no
//   longer in the lists, a risk profile the page no longer has; also a row whose fund has another holding by now, of which the row says nothing. A figure that no longer fits
//   is loaded as typed; the worksheet says so beside its row, as for any typed figure.
// - The tax entries typed for a client (section 7: slab rate, exemption already used, surcharge rate) go with the plan, as its tax is worked from
//   them (W-319); the tax regime and the rates of another year or person, typed for a capital gains report, do not: saving says so.
// - JSON with a person's words for its names: exact to the paisa, readable in any text editor, and no spreadsheet program changes a
//   figure of it on the way. The Portfolio Rebalancing sheet of the workbook cannot be loaded: it prints the money a row comes to, not
//   whether an amount or a percentage was typed, and it names no distributor and no list.

import type { Holding } from '../model/holding.ts';
import type { ClientId, HoldingId } from '../model/ids.ts';
import type { Client } from '../model/ownership.ts';
import type { Review } from '../model/review.ts';
import type { Destination, FundChoice, Quantity, ScenarioAction, ScenarioPlan, ScenarioRow } from '../model/scenario.ts';
import type { ScenarioRowInput } from '../ui/store.ts';
import { typedChoice, type FundListEntry } from './worksheet-fund-list.ts';
import { dayToIso, formatDay, ymdToDay } from '../engine/dates.ts';
import { normaliseLabel } from '../engine/ids.ts';
import { scrubText } from '../ingest/capital-gains.ts';
import { plainText } from './format.ts';
import { listText } from './cg-slot.ts';
import { profileNamed } from './profile-choice.ts';
import { clientKeyOf, type TaxChoice } from './tax-vm.ts';
import { ACTIONS, fundEntries, holdingsFor, WHEN_LABEL, WHEN_OPTIONS, type FundEntry } from './worksheet-vm.ts';

export const PLAN_FILE_KIND = 'Rebalancing plan of the Centricity portfolio review';
export const PLAN_FILE_FORMAT = 1;
/** Far above a plan of a thousand rows: a larger file is no plan. */
export const PLAN_FILE_MAX_BYTES = 4 * 1024 * 1024;

/** The names inside the file: they say what they hold. */
const K = {
  kind: 'file', format: 'format', app: 'version of the page', saved: 'saved', asOn: 'portfolio as on', note: 'how to read it',
  profile: 'risk profile', cash: 'unallocated balance kept as cash', rows: 'rows',
  row: 'row', action: 'action', all: 'all clients', holdings: 'holdings', part: 'only these of its holdings', client: 'client', fund: 'fund', product: 'product', distributor: 'distributor',
  amount: 'amount in rupees', pct: 'percent', dests: 'proposed funds', held: 'held already as', key: 'key in the fund lists', typed: 'name typed by hand',
  when: 'when to sell', rationale: 'rationale',
  /** CR-0088: true beside a client who was numbered apart from others of his name; absent otherwise. */
  numbered: 'client was numbered',
  tax: 'tax entries', slab: 'slab rate in percent', used: 'exemption already used in rupees', surcharge: 'surcharge rate in percent',
} as const;
const HOW = 'Each figure is as it was typed: an amount in rupees, or a percentage of the holding (a partial sale, a top-up), of the money released (a proposed fund) or of the portfolio of the client (a new addition). Money and units are worked again when the plan is loaded.';

/** The words of section 6 (the ticket's; the owner can change each). */
export const PF = {
  group: 'Save or load the plan',
  save: 'Save plan',
  load: 'Load plan',
  help: 'This page forgets the plan when it is closed or reloaded: save it to a file on this computer and load it again later. The file names clients, so keep it with their files.',
  replace: 'Replace the plan',
  keep: 'Keep the plan on the screen',
  noPlan: 'This is not a saved plan: choose the file that "Save plan" wrote.',
  otherVersion: 'This plan was saved by another version of the page, and this one cannot read it.',
  unread: 'The file could not be read: choose it again.',
  empty: 'This saved plan has no rows.',
  notSaved: 'Not in the file: the tax regime, and the rates of other years or people, typed for the capital gains report.',
  none: 'No row of the saved plan fits this review: nothing was loaded.',
} as const;

/** The file's name. It names no client; where the browser asks for a name, the analyst can type another. */
export const planFileName = (asOn: number | null): string => `Rebalancing-Plan${asOn === null ? '' : `_${dayToIso(asOn)}`}.json`;

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const textOf = (x: unknown): string => (typeof x === 'string' ? x : '');
const clean = (s: string | null | undefined): string => scrubText(String(s ?? '')).text;
/** The entries of a client in section 7 that the tax of the plan is worked from. */
const TAX_FIELDS = ['slab', 'used', 'surcharge'] as const;
const rowsText = (n: number): string => `${n} row${n === 1 ? '' : 's'}`;

// ---------- the text of a plan ----------

/** The holdings of the same fund, of the same choice of clients (one, or all), that `ids` does not name. */
function othersOf(ids: readonly HoldingId[], client: ClientId | 'combined', entries: readonly FundEntry[]): HoldingId[] {
  const e = entries.find((x) => x.holdingIds.includes(ids[0]!));
  return e ? holdingsFor(e, client).holdingIds.filter((id) => !ids.includes(id)) : [];
}

const quantityOut = (q: Quantity): Json => (q.basis === 'amount' ? { [K.amount]: q.paise / 100 } : { [K.pct]: q.bp / 100 });
const holdingOut = (h: Holding): Json => ({ [K.client]: clean(h.clientLabel), [K.fund]: clean(h.instrumentName), [K.product]: clean(h.product), [K.distributor]: clean(h.distributorLabel) });
const numberedOf = (clients: readonly Client[]): ReadonlySet<ClientId> => new Set(clients.filter((c) => c.numbered).map((c) => c.id));
const mark = (yes: boolean): Json => (yes ? { [K.numbered]: true } : {});
/** Whether anything of the file was saved for a client who was then numbered. */
const savedNumbered = (x: unknown): boolean => (Array.isArray(x) ? x.some(savedNumbered) : isObj(x) && (x[K.numbered] === true || Object.values(x).some(savedNumbered)));

/** The review a plan is written from, or joined to. */
export type PlanReview = { holdings: readonly Holding[]; clients: readonly Client[]; asOn: number | null };
export const planReviewOf = (r: Pick<Review, 'holdings' | 'clients' | 'asOn'>): PlanReview => ({ holdings: r.holdings, clients: r.clients, asOn: r.asOn.kind === 'value' ? r.asOn.v : null });

export function planFileText(plan: ScenarioPlan, review: PlanReview, meta: { app: string; saved: string; profile: string | null; tax?: TaxChoice }): string {
  const byId = new Map(review.holdings.map((h) => [h.id, h] as const)), entries = fundEntries(review.holdings, review.clients);
  /** A holding the review no longer has is written without a name, so that its row is never read as whole. */
  const numbered = numberedOf(review.clients), isIt = (c: ClientId | null): boolean => c !== null && numbered.has(c);
  const holdings = (ids: readonly HoldingId[]): Json[] => ids.map((id) => { const h = byId.get(id); return h ? { ...holdingOut(h), ...mark(isIt(h.clientId)) } : {}; });
  /** Said only where the row, or the proposed fund, does not cover every holding of its fund: so none of the rest is added when it is loaded. */
  const part = (ids: readonly HoldingId[], client: ClientId | 'combined'): Json => (othersOf(ids, client, entries).length > 0 ? { [K.part]: true } : {});
  const fundOut = (f: FundChoice): Json => {
    if (f.kind === 'held') return { [K.fund]: clean(byId.get(f.holdingIds[0]!)?.instrumentName), [K.held]: holdings(f.holdingIds), ...part(f.holdingIds, 'combined') };
    return f.kind === 'listed' ? { [K.fund]: clean(f.name), [K.key]: f.key } : { [K.fund]: clean(f.name), [K.typed]: true };
  };
  const rowOut = (row: ScenarioRow, i: number): Json => {
    const head = { [K.row]: i + 1, [K.action]: row.action }, why = { [K.rationale]: clean(row.rationale) };
    if (row.action === 'New Addition') {
      return { ...head, [K.client]: clean(review.clients.find((c) => c.id === row.client)?.label), ...mark(isIt(row.client)), ...fundOut(row.fund), ...quantityOut(row.add), ...why };
    }
    const what = { ...head, [K.all]: row.client === 'combined', [K.holdings]: holdings(row.holdingIds), ...part(row.holdingIds, row.client) };
    if (row.action === 'Retain') return { ...what, ...why };
    if (row.action === 'Top-Up') return { ...what, ...quantityOut(row.add), ...why };
    return {
      ...what, ...(row.action === 'Partial Rebalance' ? quantityOut(row.redeem) : {}),
      [K.dests]: row.destinations.map((d) => ({ ...fundOut(d.fund), ...quantityOut(d.share) })),
      [K.when]: WHEN_OPTIONS.find((o) => o.value === (row.when ?? ''))!.label, ...why,
    };
  };
  const tax = [...review.clients.map((c) => ({ key: clientKeyOf(c.id), name: clean(c.label), was: isIt(c.id) })), { key: clientKeyOf(null), name: '', was: false }].flatMap(({ key, name, was }) => {
    const typed = TAX_FIELDS.flatMap((f) => { const v = meta.tax?.[f]?.[key]; return v === undefined ? [] : [[K[f], v] as const]; });
    return typed.length > 0 ? [{ [K.client]: name, ...mark(was), ...Object.fromEntries(typed) }] : [];
  });
  const file: Json = {
    [K.kind]: PLAN_FILE_KIND, [K.format]: PLAN_FILE_FORMAT, [K.app]: meta.app, [K.saved]: meta.saved,
    [K.asOn]: review.asOn === null ? null : dayToIso(review.asOn), [K.note]: HOW,
    [K.profile]: meta.profile, [K.cash]: plan.keepUnallocatedAsCash, ...(tax.length > 0 ? { [K.tax]: tax } : {}), [K.rows]: plan.rows.map(rowOut),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

// ---------- a file read, then joined to the review that is loaded ----------

export type PlanFile = { asOn: number | null; profile: string | null; cash: boolean; tax: readonly unknown[]; rows: readonly unknown[] };

/** The file as read, or why it is no plan. Its rows are joined, and judged, one by one (joinPlan). */
export function readPlanFile(text: string): PlanFile | { refused: string } {
  let x: unknown;
  try { x = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return { refused: PF.noPlan }; }
  const rows = isObj(x) ? x[K.rows] : null;
  if (!isObj(x) || x[K.kind] !== PLAN_FILE_KIND || !Array.isArray(rows)) return { refused: PF.noPlan };
  if (x[K.format] !== PLAN_FILE_FORMAT) return { refused: PF.otherVersion };
  if (rows.length === 0) return { refused: PF.empty };
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(textOf(x[K.asOn]));
  return {
    asOn: day ? ymdToDay(Number(day[1]), Number(day[2]), Number(day[3])) : null,
    profile: textOf(x[K.profile]) || null, cash: x[K.cash] === true, tax: Array.isArray(x[K.tax]) ? x[K.tax] as unknown[] : [], rows,
  };
}

/** The tax entries of a client as saved: only those that were typed. */
export type SavedTax = { key: string; name: string } & { [f in (typeof TAX_FIELDS)[number]]?: number };
/** A plan file on a review: the rows the plan takes, in the file's order; the tax entries; what was left out and what else to say, a sentence
 * each. `noProfile`: the file names no risk profile, so the one on the screen stays. */
export type PlanLoad = { rows: ScenarioRowInput[]; cash: boolean; profile: string | null; noProfile: boolean; tax: SavedTax[]; total: number; left: string[]; notes: string[] };
/** The tax entries on the screen with the saved ones over them; an entry the file does not have stays. */
export function withSavedTax(choice: TaxChoice, saved: readonly SavedTax[]): TaxChoice {
  return saved.reduce((c, s) => TAX_FIELDS.reduce((x, f) => (s[f] === undefined ? x : { ...x, [f]: { ...x[f], [s.key]: s[f] } }), c), choice);
}

/** A figure of the file as typed: an amount to the paisa or a percentage to two decimals, one of the two, never below zero (no box takes a sign); else null. */
function quantityIn(x: Json): Quantity | null {
  const hundredths = (v: unknown): number | null => {
    const n = typeof v === 'number' ? Math.round(v * 100) : NaN;
    return Number.isSafeInteger(n) && n >= 0 && n / 100 === v ? n : null;
  };
  const paise = hundredths(x[K.amount]), bp = hundredths(x[K.pct]);
  if (paise !== null && x[K.pct] === undefined) return { basis: 'amount', paise };
  return bp !== null && x[K.amount] === undefined ? { basis: 'pct', bp } : null;
}

const NUMBERS_NOTE = 'Clients who share a name are numbered by their file, and the numbers can change with another file: check that each row is the right person\u2019s.';

export function joinPlan(file: PlanFile, review: PlanReview, list: readonly FundListEntry[] | null): PlanLoad {
  const label = (s: unknown): string => plainText(textOf(s)) || 'not named';
  const labels = (o: Json): string[] => [K.client, K.fund, K.product, K.distributor].map((k) => textOf(o[k]));
  /** Those of `all` that are called this: letter case and spaces do not matter, unless two differ in nothing else. */
  const called = <T,>(all: readonly { x: T; names: readonly string[] }[], names: readonly string[]): T[] => {
    const near = all.filter((e) => e.names.every((s, i) => normaliseLabel(s) === normaliseLabel(names[i])));
    const same = near.filter((e) => e.names.every((s, i) => s === names[i]));
    return (same.length > 0 ? same : near).map((e) => e.x);
  };
  // a holding left out of the review is in no plan (D116)
  const held = review.holdings.filter((h) => h.inclusion.status === 'included').map((h) => ({ x: h, names: labels(holdingOut(h)) }));
  const clients = review.clients.map((c) => ({ x: c.id, names: [clean(c.label)] })), entries = fundEntries(review.holdings, review.clients);
  /** The one holding of these names, or why there is none. */
  const holdingIn = (x: unknown): Holding | string => {
    const names = isObj(x) ? labels(x) : [''];
    if (names.every((s) => s === '')) return 'the review it was saved from no longer had one of its holdings';
    const found = called(held, names);
    return found.length === 1 ? found[0]! : found.length > 1 ? 'more than one holding of this review has these names' : `${label(names[0])} does not hold it in this review`;
  };
  /** A fund money goes into, or why it is not joined. A held one with whoever holds it by now, so that a client's money reaches his own holding;
   * `gone` is told of each saved holding of it that this review does not have. */
  const fundIn = (x: Json, gone: (why: string) => void = () => undefined): FundChoice | string => {
    const name = label(x[K.fund]);
    if (Array.isArray(x[K.held])) {
      const found = (x[K.held] as unknown[]).map(holdingIn), ids = found.flatMap((f) => (typeof f === 'string' ? [] : [f.id]));
      if (ids.length === 0) return `${name} is no longer held in this review`;
      for (const why of new Set(found)) if (typeof why === 'string') gone(`the proposed fund ${name} is loaded without one of its holdings: ${why}`);
      return { kind: 'held', holdingIds: x[K.part] === true ? ids : [...ids, ...othersOf(ids, 'combined', entries)] };
    }
    if (typeof x[K.key] === 'string') return list?.find((e) => e.choice.key === x[K.key])?.choice ?? (list ? `${name} is not in the fund lists of this page` : `the fund lists of this page cannot be read, so ${name} is not found`);
    // read as when it is typed: a name that the lists hold by now is that fund, not a second one beside it
    const typed = x[K.typed] === true ? typedChoice(textOf(x[K.fund]), list ?? []) : null;
    return typed === null ? 'the fund cannot be read' : typed.kind === 'listed' ? typed.entry.choice : typed.choice;
  };
  const rows: ScenarioRowInput[] = [], left: string[] = [];
  file.rows.forEach((x, i) => {
    const at = (name: unknown, why: string): void => { left.push(`Row ${i + 1}, ${isObj(x) ? label(x[K.action]) : 'not named'}, ${label(name)}: ${why}.`); };
    if (!isObj(x) || !(ACTIONS as readonly unknown[]).includes(x[K.action])) return at(null, 'the row cannot be read');
    const action = x[K.action] as ScenarioAction, rationale = textOf(x[K.rationale]);
    if (action === 'New Addition') {
      // a row whose client was still to be chosen comes back as it was
      const who = textOf(x[K.client]), ids = who === '' ? ['' as ClientId] : called(clients, [who]), client = ids[0];
      if (client === undefined || ids.length > 1) return at(x[K.fund], ids.length > 1 ? 'more than one client of this review has this name' : `${label(who)} is not a client of this review`);
      const fund = fundIn(x, (why) => at(x[K.fund], why)), add = quantityIn(x);
      if (typeof fund === 'string') return at(x[K.fund], fund);
      if (add === null) return at(x[K.fund], 'its amount or percentage cannot be read');
      rows.push({ action, fund, client, add, rationale });
      return;
    }
    const named = Array.isArray(x[K.holdings]) ? x[K.holdings] as unknown[] : [];
    const name = named.map((h) => (isObj(h) ? textOf(h[K.fund]) : '')).find((s) => s !== '');
    const found = named.map(holdingIn), gone = found.find((h) => typeof h === 'string');
    if (named.length === 0) return at(name, 'the row names no holding');
    if (gone !== undefined) return at(name, gone as string);
    const holdings = found as Holding[], one = holdings[0]!.clientId, client = x[K.all] === true || one === null ? 'combined' as const : one;
    const fundOfRow = entries.find((e) => e.holdingIds.includes(holdings[0]!.id));
    if (holdings.some((h) => !fundOfRow?.holdingIds.includes(h.id))) return at(name, 'the row names more than one fund');
    const base = { holdingIds: holdings.map((h) => h.id), client, rationale };
    const more = x[K.part] === true ? undefined : othersOf(base.holdingIds, client, entries)[0];
    if (more !== undefined) return at(name, `${label(review.holdings.find((h) => h.id === more)!.clientLabel)} has a holding of it in this review that the saved row does not name`);
    if (action === 'Retain') { rows.push({ ...base, action }); return; }
    const q = action === 'Exit' ? null : quantityIn(x);
    if (action !== 'Exit' && q === null) return at(name, 'its amount or percentage cannot be read');
    if (action === 'Top-Up') { rows.push({ ...base, action, add: q! }); return; }
    const destinations: Destination[] = [];
    for (const d of Array.isArray(x[K.dests]) ? x[K.dests] as unknown[] : []) {
      const fund = isObj(d) ? fundIn(d, (why) => at(name, why)) : 'the fund cannot be read', share = isObj(d) ? quantityIn(d) : null;
      if (typeof fund === 'string') at(name, `the row is loaded without a proposed fund: ${fund}`);
      else if (share === null) at(name, `the row is loaded without a proposed fund: the share of ${label((d as Json)[K.fund])} cannot be read`);
      else destinations.push({ fund, share });
    }
    const when = WHEN_OPTIONS.find((o) => o.label === x[K.when])?.value;
    if (when === undefined) at(name, `the row is loaded without its "${WHEN_LABEL}": ${label(x[K.when])} is no choice of this page`);
    const sale = { ...base, destinations, ...(when ? { when } : {}) };
    rows.push(action === 'Exit' ? { ...sale, action } : { ...sale, action, redeem: q! });
  });
  const tax: SavedTax[] = [];
  for (const x of file.tax) {
    const who = isObj(x) ? textOf(x[K.client]) : '', ids = who === '' ? [null] : called(clients, [who]), name = who === '' ? 'the holdings without a client' : label(who);
    const no = (why: string): void => { left.push(`Tax entries of ${name}: ${why}.`); };
    if (!isObj(x)) { left.push('Tax entries: a line cannot be read.'); continue; }
    if (ids.length !== 1) { no(ids.length > 1 ? 'more than one client of this review has this name' : 'not a client of this review'); continue; }
    const entry: SavedTax = { key: clientKeyOf(ids[0]!), name };
    for (const f of TAX_FIELDS) {
      const v = x[K[f]];
      if (v === undefined) continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && (f === 'used' || v <= 100)) entry[f] = v;
      else no(`the ${K[f]} cannot be read`);
    }
    if (TAX_FIELDS.some((f) => entry[f] !== undefined)) tax.push(entry);
  }
  const known = profileNamed(file.profile) !== null;
  if (file.profile !== null && !known) left.push(`The risk profile ${label(file.profile)} is not one of this page.`);
  const notes = file.asOn !== null && review.asOn !== null && file.asOn !== review.asOn
    ? [`The plan was saved with the portfolio as on ${formatDay(file.asOn)}; this review is as on ${formatDay(review.asOn)}. Its figures are taken as typed.`] : [];
  // CR-0078: a number tells apart clients who share a name, and another base file may give it to another of them.
  // CR-0088: also where the file was saved for a numbered client and a client of this review now has that very name.
  const renumbered = numberedOf(review.clients), clientOfHolding = new Map(review.holdings.map((h) => [h.id, h.clientId]));
  const ofRow = (r: ScenarioRowInput): (ClientId | null | undefined)[] => (r.action === 'New Addition' ? [r.client] : r.holdingIds.map((id) => clientOfHolding.get(id)));
  if (rows.some((r) => ofRow(r).some((id) => id && renumbered.has(id))) || tax.some((t) => [...renumbered].some((id) => clientKeyOf(id) === t.key))
    || ((rows.length > 0 || tax.length > 0) && savedNumbered([file.rows, file.tax]))) {
    notes.push(NUMBERS_NOTE);
  }
  return { rows, cash: file.cash, profile: known ? file.profile : null, noProfile: file.profile === null, tax, total: file.rows.length, left, notes };
}

// ---------- what section 6 says ----------

/** What the section keeps: the file asked about (null: none), and what it says of the last file. */
export type PlanFileUi = { file: PlanFile | null; said: string | null; bad: boolean; lines: readonly string[] };
export const NO_PLAN_FILE: PlanFileUi = { file: null, said: null, bad: false, lines: [] };

/** What is on the screen: the rows of its plan, the profile chosen and the tax entries typed. */
export type PlanOnScreen = { rows: number; profile: string | null; tax?: TaxChoice };
const profileMoves = (load: PlanLoad, now: PlanOnScreen): boolean => now.profile !== null && load.profile !== null && load.profile !== now.profile;
/** The clients with a tax entry on the screen that the saved one changes. */
const taxMoves = (load: PlanLoad, now: PlanOnScreen): string[] =>
  load.tax.filter((s) => TAX_FIELDS.some((f) => s[f] !== undefined && now.tax?.[f]?.[s.key] !== undefined && now.tax[f]![s.key] !== s[f])).map((s) => s.name);
const profileStays = (load: PlanLoad, now: PlanOnScreen): string[] => (load.noProfile && now.profile !== null ? [`The saved plan names no risk profile: ${now.profile} stays.`] : []);
/** A tax entry on the screen that the saved plan does not replace stays (it has none there, or one that cannot be read, which the line of what was left out names), and the plan's
 * tax is worked with it where that investor sells: said, so that a tax other than the saved one is no surprise. */
const taxStays = (load: PlanLoad, now: PlanOnScreen): string[] =>
  (TAX_FIELDS.some((f) => Object.keys(now.tax?.[f] ?? {}).some((k) => load.tax.find((s) => s.key === k)?.[f] === undefined)) ? ["Tax entries on the screen that the saved plan does not replace stay, and count in the plan's tax where that investor sells."] : []);
/** Whether loading would take something off the screen, so that the analyst is asked first: a plan, the profile he chose (its own limits go with it, D261), or a tax entry. */
export const planFileAsks = (load: PlanLoad, now: PlanOnScreen): boolean => now.rows > 0 || profileMoves(load, now) || taxMoves(load, now).length > 0;

export function planFileQuestion(load: PlanLoad, now: PlanOnScreen): string {
  const fits = load.rows.length === load.total ? rowsText(load.total) : `${load.rows.length} of its ${rowsText(load.total)}`;
  return [
    ...load.notes, now.rows === 0 ? `Load the saved plan (${fits})?` : `Replace the plan on the screen (${rowsText(now.rows)}) with the saved one (${fits})?`,
    ...(profileMoves(load, now) ? [`The risk profile changes from ${now.profile} to ${load.profile}.`] : []),
    ...profileStays(load, now),
    ...(taxMoves(load, now).length > 0 ? [`The tax entries of ${listText(taxMoves(load, now))} change to the saved ones.`] : []),
    ...taxStays(load, now),
    ...(load.left.length > 0 ? [LEFT_OUT] : []),
  ].join(' ');
}
const LEFT_OUT = 'Left out:';

/** After a plan was loaded: how many of its rows, its tax entries, and a line for each thing left out. `now`: what stood on the screen before. */
export const planLoadedSaid = (load: PlanLoad, now: PlanOnScreen = { rows: 0, profile: null }): PlanFileUi => ({
  file: null, bad: false, lines: load.left,
  said: [`The saved plan is loaded: ${load.rows.length === load.total ? '' : `${load.rows.length} of `}${rowsText(load.total)}.`,
    ...(load.tax.length > 0 ? [`So are the tax entries saved with it, for ${listText(load.tax.map((s) => s.name))}.`] : []), ...taxStays(load, now), ...profileStays(load, now), ...load.notes, ...(load.left.length > 0 ? [LEFT_OUT] : [])].join(' '),
});
/** After a file that gave nothing: why, and a line for each row. */
export const planNotLoaded = (why: string, lines: readonly string[] = []): PlanFileUi => ({ file: null, said: why, bad: true, lines });
/** After the plan was handed to the browser. */
export const planSavedSaid = (fileName: string, rows: number, tax?: TaxChoice): PlanFileUi => ({
  ...NO_PLAN_FILE, said: `The plan (${rowsText(rows)}) went to this browser's downloads as ${fileName}.${Object.keys(tax?.report ?? {}).length > 0 ? ` ${PF.notSaved}` : ''}`,
});
