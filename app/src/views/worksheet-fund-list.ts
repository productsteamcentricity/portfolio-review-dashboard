// The funds an analyst can add to the manual rebalancing plan (U-35 correction of KI-013 and KI-096; U-36 already-held
// detection), with what each fund's source says of it. Pure: the sources and the holdings are arguments.
//
// The owner's ruling 29 (11 Dec 2026) orders a MANUAL worksheet: this file builds no rule, no suggestion, no automatic
// choice of what to sell or buy, and no tax or exit-load figure. It only lists funds and says which a client holds.
//
// The choices below are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them),
// not the owner's rulings:
// - D73: the sources are the app's own: the performance tables (MF_PERF, MF_PERF_DIRECT, SIF_PERF, PMS_PERF, AIF_PERF,
//   an uploaded monitor standing in for its block through performanceSourcesFrom) and the look-through names
//   (EQUITY_ANALYTICS, HYBRID_ANALYTICS, DEBT_ANALYTICS), plus a typed name carried as entered with no data. The live
//   page's expense table and its hand-kept list are not sources (DEPARTURE from the live page, listed for the owner).
//   A look-through-only name is never called a mutual fund by guess (ticket check TC-15 B2).
// - D75 and D82 (3): a fund any member already holds keeps ONE classification, the existing holding's: an entry marks
//   the holdings of it, per client, and heldChoice() hands the engine those holdings.
// Corrections of the live page (rbUniverse, rbGuessAP, rbHeldMatch of index.html), none copied: no cache of its own
// (KI-013: a list read after an upload holds the uploaded names); benchmark rows (`bm: true`) never offered (KI-096);
// no Equity or "Mutual Funds" guess for an unknown fund ("Not classified" with its reason); held by the matcher's own
// key, never by a name similarity of its own; a Direct plan and its Regular twin are two entries (TC-15 B3).

import type { Holding } from '../model/holding.ts';
import type { AssetClass } from '../model/holding.ts';
import type { ClientId, HoldingId, ProductClass } from '../model/ids.ts';
import type { Destination, FundChoice, FundListName, ScenarioPlan, ScenarioRow } from '../model/scenario.ts';
import type { PerformanceSources, PerfRecord } from '../engine/returns/performance.ts';
import type { LookthroughSources } from '../engine/lookthrough/provider.ts';
import { readAssetLabel } from '../engine/classify/asset.ts';
import { nonMfRule } from '../engine/match/product-class.ts';
import { directTwin, directTwinIndex, isDirectKey } from '../engine/match/rekey.ts';
import { DEFAULT_PRODUCT } from '../ingest/base-file.ts';
import { universeOfList } from '../engine/scenario.ts';

export type ListedChoice = Extract<FundChoice, { kind: 'listed' }>;
export type TypedChoice = Extract<FundChoice, { kind: 'typed' }>;

/** One client's holdings of a listed fund (review order). clientId null: holdings with no client in the file. */
export type HeldBy = { clientId: ClientId | null; holdingIds: HoldingId[] };

export type FundListEntry = {
  choice: ListedChoice;
  /** An included holding of the family is this fund (this plan of it). */
  held: boolean;
  /** Those holdings, in review order. */
  heldHoldingIds: HoldingId[];
  /** The same holdings per client, clients in the order of their first holding. */
  heldBy: HeldBy[];
  /** Null when the source says the asset class; else the reason in words. The screen prints NOT_CLASSIFIED_LABEL and it. */
  notClassified: string | null;
};

/** The words the screen prints before the reason (the ticket's W-131-1; WORDING FOR THE MODERATOR). */
export const NOT_CLASSIFIED_LABEL = 'Not classified';

/** The reasons (the ticket's words; WORDING FOR THE MODERATOR where marked). */
export const NOT_CLASSIFIED_REASON = {
  mfType: (type: string): string => `the fund list gives the type '${type}'`,
  /** Not in the ticket (no embedded record lacks a type; an upload might): WORDING FOR THE MODERATOR. */
  mfNoType: 'the fund list gives no type',
  sif: 'the SIF table gives a category, not an asset class',
  pms: 'the PMS table gives a category, not an asset class',
  /** A PMS record with no category (V-135 F2; D92 (3)). */
  pmsNoCategory: 'the PMS table gives no asset class',
  /** A monitor sheet that holds more than one asset class (V-135 F1; D92 (1), the Moderator's words). */
  mixedSheet: 'the monitor sheet it is listed on holds funds of more than one asset class',
  /** The ticket writes "the AIF table ..."; completed as the PMS line: WORDING FOR THE MODERATOR. */
  aif: 'the AIF table gives a category, not an asset class',
  lookthroughOnly: 'listed only in a look-through table, which gives no asset class or product',
  /** A look-through-only name that a product-class rule names (TC-15 B2): WORDING FOR THE MODERATOR. */
  lookthroughRule: 'listed only in a look-through table, which gives no asset class',
  typed: 'typed by the analyst; no data',
} as const;

/** The product word of each table (the ticket's; "SIF" is open point 4 of the ticket). */
const PRODUCT_OF: Readonly<Partial<Record<FundListName, string>>> = {
  MF_PERF: DEFAULT_PRODUCT, MF_PERF_DIRECT: DEFAULT_PRODUCT, SIF_PERF: 'SIF', PMS_PERF: 'PMS', AIF_PERF: 'AIF',
};

/** The universe a table's keys belong to: the matcher's product class of a holding resolved to one of them. One source
 * with the engine's held test (engine/scenario.ts universeOfList, W-136). */
const UNIVERSE_OF = (list: FundListName): ProductClass => universeOfList(list)!;

type Book = Readonly<Record<string, unknown>> | null | undefined;

const isBenchmark = (rec: unknown): boolean =>
  rec !== null && typeof rec === 'object' && (rec as { bm?: unknown }).bm === true; // KI-096 (PerfRecord has no `bm`: read untyped)

/**
 * D92 (1) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it; V-135 F1): an MF
 * record's `type` is the app's sheet bucket (ingest/vendor/mf-monitor.ts kindOf), not an asset class. The class is read
 * only where the record's sheet is one this list names as holding ONE asset class and the sheet's bucket is the type:
 * the sheets of EQUITY_SHEETS, DEBT_SHEETS and HYBRID_SHEETS, each checked by name on the October 2026 data (W-131
 * report, "Fix after V-135"), except "Debt Oriented" (mixed: equity funds of funds and retirement plans, KI-165,
 * KI-179) and "Equity Oriented" (no record on the data: it cannot be told, so it counts as mixed). Any other sheet,
 * or none, with a type that reads a class: mixed.
 */
const SINGLE_CLASS_SHEETS: ReadonlyMap<string, string> = new Map([
  ...['Large Cap Fund', 'Large & Mid Cap', 'Flexi Cap Fund', 'Multi Cap Fund', 'Focused Fund', 'Mid Cap Fund', 'Small cap Fund', 'Value Fund',
    'Thematic Fund', 'Contra', 'Dividend Yield', 'Sector', 'Equity Linked Savings Scheme', 'Index', 'Global'].map((x) => [x, 'equity'] as const),
  ...['Overnight Fund', 'Liquid', 'Ultra Short Duration', 'Low Duration', 'Money Market', 'Short Duration', 'Banking and PSU Fund', 'Corporate Bond',
    'Dynamic Bond', 'Floating Rate', 'Short & Mid Term', 'Medium Duration', 'Medium to Long Duration', 'Long Duration', 'Credit Risk Fund',
    'Gilt Fund with 10 year constan', 'Debt'].map((x) => [x, 'debt'] as const),
  ...['Arbitrage Fund', 'Equity Savings', 'Conservative Hybrid Fund', 'Balanced Advantage', 'Dynamic Asset Allocation', 'Multi Asset Allocation',
    'Aggressive Hybrid Fund', 'Hybrid'].map((x) => [x, 'hybrid'] as const),
]);

/** V-135 F7: a record that is not an object is no fund (null, a number, a list). */
const isRecord = (rec: unknown): boolean => rec !== null && typeof rec === 'object' && !Array.isArray(rec);

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

function entryOf(list: FundListName, key: string, rec: unknown, perf: PerformanceSources): { choice: ListedChoice; notClassified: string | null } {
  const r = (rec !== null && typeof rec === 'object' ? rec : {}) as PerfRecord;
  const base = { kind: 'listed' as const, list, key, name: key };
  if (list === 'MF_PERF' || list === 'MF_PERF_DIRECT') {
    const type = text(r.type);
    const sheet = text(r.sheet);
    const read: AssetClass | null = readAssetLabel(type).assetClass;
    const single = read !== null && sheet !== null && SINGLE_CLASS_SHEETS.get(sheet) === String(type).trim().toLowerCase();
    const assetClass: AssetClass | null = single ? read : null;
    return {
      choice: { ...base, productClass: 'MF', assetClass, product: PRODUCT_OF[list]!, category: sheet },
      notClassified: assetClass !== null ? null : read !== null ? NOT_CLASSIFIED_REASON.mixedSheet
        : type === null ? NOT_CLASSIFIED_REASON.mfNoType : NOT_CLASSIFIED_REASON.mfType(type),
    };
  }
  if (list === 'SIF_PERF' || list === 'PMS_PERF' || list === 'AIF_PERF') {
    const productClass: ProductClass = list === 'SIF_PERF' ? 'SIF' : list === 'PMS_PERF' ? 'PMS' : 'AIF';
    const category = text(r.category);
    const reason = list === 'SIF_PERF' ? NOT_CLASSIFIED_REASON.sif : list === 'AIF_PERF' ? NOT_CLASSIFIED_REASON.aif
      : category === null ? NOT_CLASSIFIED_REASON.pmsNoCategory : NOT_CLASSIFIED_REASON.pms;
    return { choice: { ...base, productClass, assetClass: null, product: PRODUCT_OF[list]!, category }, notClassified: reason };
  }
  // A look-through-only name (TC-15 B2; D73): the app's product-class rules read on the name; no rule, no class.
  // The type needs a product class: with no rule it is 'OTHER' (none of the fund classes a source names), and the
  // product is null, which the engine carries as "Not classified" (engine/scenario.ts NOT_CLASSIFIED; TC-15 B4).
  const rule = nonMfRule(key, perf.rules ?? [], key);
  if (rule) {
    return { choice: { ...base, productClass: rule.productClass, assetClass: null, product: rule.label, category: null }, notClassified: NOT_CLASSIFIED_REASON.lookthroughRule };
  }
  return { choice: { ...base, productClass: 'OTHER', assetClass: null, product: null, category: null }, notClassified: NOT_CLASSIFIED_REASON.lookthroughOnly };
}

/** Byte order of the lower-cased names, then of the names: the same on every machine (no locale). */
function byName(a: FundListEntry, b: FundListEntry): number {
  const x = a.choice.name.toLowerCase();
  const y = b.choice.name.toLowerCase();
  if (x !== y) return x < y ? -1 : 1;
  const p = a.choice.name;
  const q = b.choice.name;
  return p === q ? 0 : p < q ? -1 : 1;
}

/**
 * The list: one entry per exact key (whitespace as given; the first source wins, never a similar-name merge), in the
 * order MF_PERF, MF_PERF_DIRECT, SIF_PERF, PMS_PERF, AIF_PERF, then the analytics keys not met before; benchmark rows
 * left out; sorted by name, case ignored. `codesByKey` (optional): a vendor key's AMFI code, for the held test by
 * code (data/performance-sources.ts packCodesByName gives the Regular names' codes).
 */
export function worksheetFundList(
  perf: PerformanceSources,
  lt: LookthroughSources | null,
  holdings: readonly Holding[],
  codesByKey: Readonly<Record<string, string>> = {},
): FundListEntry[] {
  const sources: [FundListName, Book][] = [
    ['MF_PERF', perf.MF], ['MF_PERF_DIRECT', perf.MF_DIRECT], ['SIF_PERF', perf.SIF], ['PMS_PERF', perf.PMS], ['AIF_PERF', perf.AIF],
    ['EQUITY_ANALYTICS', lt?.EQUITY_ANALYTICS], ['HYBRID_ANALYTICS', lt?.HYBRID_ANALYTICS], ['DEBT_ANALYTICS', lt?.DEBT_ANALYTICS],
  ];
  const byKey = new Map<string, FundListEntry>();
  for (const [list, book] of sources) {
    if (!book) continue;
    for (const [key, rec] of Object.entries(book)) {
      if (byKey.has(key) || !isRecord(rec) || key.trim() === '' || isBenchmark(rec)) continue; // F7: no fund without a record and a name
      // Analytics records carry no `bm`; a benchmark key of a performance table is never offered from them either.
      if (UNIVERSE_OF(list) === 'MF' && (isBenchmark(perf.MF?.[key]) || isBenchmark(perf.MF_DIRECT?.[key]))) continue;
      const { choice, notClassified } = entryOf(list, key, rec, perf);
      byKey.set(key, { choice, held: false, heldHoldingIds: [], heldBy: [], notClassified });
    }
  }
  markHeld(byKey, perf, holdings, codesByKey);
  return [...byKey.values()].sort(byName);
}

/** The universe of an entry: the table its key came from. */
const universeOf = (e: FundListEntry): ProductClass => UNIVERSE_OF(e.choice.list);

/**
 * U-36: an entry is held when an INCLUDED holding resolved by the matcher (engine/match/crosswalk.ts resolveInstrument)
 * to its key, in its universe, or to its AMFI code. A holding of a Direct plan that the matcher resolved to the
 * Regular key (performance.ts weightedRows) marks the Direct twin (rekey.ts directTwin, the same scheme only), never
 * the Regular entry; with no twin it marks no entry (TC-15 B3).
 */
function markHeld(byKey: Map<string, FundListEntry>, perf: PerformanceSources, holdings: readonly Holding[], codesByKey: Readonly<Record<string, string>>): void {
  const directKeys = perf.MF_DIRECT ? Object.keys(perf.MF_DIRECT).filter((k) => !isBenchmark(perf.MF_DIRECT![k])) : [];
  const twins = directTwinIndex(directKeys);
  const keysByCode = new Map<string, string[]>();
  for (const [k, c] of Object.entries(codesByKey)) {
    const list = keysByCode.get(c);
    if (list) list.push(k);
    else keysByCode.set(c, [k]);
  }
  const mark = (e: FundListEntry, h: Holding): void => {
    if (e.heldHoldingIds.includes(h.id)) return;
    e.held = true;
    e.heldHoldingIds.push(h.id);
    const c = e.heldBy.find((x) => x.clientId === h.clientId);
    if (c) c.holdingIds.push(h.id);
    else e.heldBy.push({ clientId: h.clientId, holdingIds: [h.id] });
  };
  for (const h of holdings) {
    if (h.inclusion.status !== 'included' || !h.instrument) continue;
    const ins = h.instrument;
    const directPlanOnRegularKey = ins.productClass === 'MF' && ins.vendorKey !== undefined
      && isDirectKey(h.instrumentName) && !isDirectKey(ins.vendorKey);
    if (directPlanOnRegularKey) {
      const twin = directTwin(ins.vendorKey!, twins);
      const e = twin === null ? undefined : byKey.get(twin);
      if (e && universeOf(e) === 'MF') mark(e, h);
      continue;
    }
    if (ins.vendorKey !== undefined) {
      const e = byKey.get(ins.vendorKey);
      if (e && universeOf(e) === ins.productClass) mark(e, h);
    }
    if (ins.amfiCode !== undefined) {
      for (const k of keysByCode.get(ins.amfiCode) ?? []) {
        const e = byKey.get(k);
        if (e && universeOf(e) === ins.productClass) mark(e, h);
      }
    }
  }
}

/**
 * What the engine is handed for an entry (D75, D82 (3)): a held fund as its holdings, so the engine takes the existing
 * holding's classification and sends a client that already holds it to Top-Up; any other entry as listed.
 */
export function heldChoice(entry: FundListEntry): FundChoice {
  return entry.held ? { kind: 'held', holdingIds: [...entry.heldHoldingIds] } : entry.choice;
}

/** Whether `client` holds the entry's fund (this plan of it). */
export function heldByClient(entry: FundListEntry, client: ClientId | null): boolean {
  return entry.heldBy.some((x) => x.clientId === client);
}

export type TypedResult =
  | { kind: 'listed'; entry: FundListEntry }
  | { kind: 'typed'; choice: TypedChoice; notClassified: string };

/**
 * A typed name: spaces trimmed and collapsed; empty gives null (the engine's "name the fund"); a text EQUAL to a
 * listed key (exact, case included) is that entry; anything else is carried as entered, "Not classified" with no data,
 * never matched to a fund by a similar name.
 */
export function typedChoice(input: string, entries: readonly FundListEntry[]): TypedResult | null {
  const name = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (name === '') return null;
  const hit = entries.find((e) => e.choice.key === name);
  if (hit) return { kind: 'listed', entry: hit };
  return { kind: 'typed', choice: { kind: 'typed', name }, notClassified: NOT_CLASSIFIED_REASON.typed };
}

/**
 * W-136 item 9 (D96 K and D101, the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn
 * them; the ticket check TC-18 A9, C1): the plan as the engine reads it against the fund list in use now. A listed choice
 * whose key is in the list takes the list's current entry (its classification as the list gives it now); a listed choice
 * whose key is no longer in the list is read as a typed name (no data, never shown as classified). The stored plan is
 * never changed. `list` null (no fund list in this wiring): the plan as stored. The same plan object when nothing changes,
 * so a memo keyed on it holds. Every reader of the plan's outcome reads it through this one function.
 */
export function planAgainstList(plan: ScenarioPlan, list: readonly FundListEntry[] | null): ScenarioPlan {
  if (list === null) return plan;
  const byKey = new Map<string, ListedChoice>();
  for (const e of list) byKey.set(e.choice.key, e.choice);
  const fundOf = (f: FundChoice): FundChoice => {
    if (f === null || typeof f !== 'object' || f.kind !== 'listed') return f;
    const now = typeof f.key === 'string' ? byKey.get(f.key) : undefined;
    if (!now) return { kind: 'typed', name: String(f.name ?? '') };
    const same = (Object.keys(now) as (keyof ListedChoice)[]).every((k) => f[k] === now[k]) && Object.keys(f).length === Object.keys(now).length;
    return same ? f : now;
  };
  let changed = false;
  const rows = plan.rows.map((row): ScenarioRow => {
    if (row === null || typeof row !== 'object') return row;
    if (row.action === 'New Addition') {
      const fund = fundOf(row.fund);
      if (fund === row.fund) return row;
      changed = true;
      return { ...row, fund };
    }
    if ((row.action === 'Exit' || row.action === 'Partial Rebalance') && Array.isArray(row.destinations)) {
      let moved = false;
      const destinations = row.destinations.map((d): Destination => {
        if (d === null || typeof d !== 'object') return d;
        const fund = fundOf(d.fund);
        if (fund === d.fund) return d;
        moved = true;
        return { ...d, fund };
      });
      if (!moved) return row;
      changed = true;
      return { ...row, destinations };
    }
    return row;
  });
  return changed ? { ...plan, rows } : plan;
}
