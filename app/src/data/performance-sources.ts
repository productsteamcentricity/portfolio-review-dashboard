// The performance tables' sources (engine/returns/performance.ts) from the page's refdata blocks and the uploaded
// monitors (M3b, NB-02). An uploaded MF Monitor, Direct monitor or SIF Monitor stands in for its block; its date is
// returnDataDay's: the month end on or before the date the file states and within 7 days of it, else the stated date
// (PD-57; W-149, the Moderator's decisions D136 (1), D137 (3) and D142 under the owner's delegation of 10 Dec 2026, which
// he can overturn), printed and compared alike (KI-083: the
// tables are captioned with the date of the data they show); every other block keeps its VINTAGE as-on date. The text source is the page's (domBlockText) in the browser and the committed files
// in the Node tests, so both read the same way.

import type { DayNumber, Value } from '../model/value.ts';
import type { MonitorBlocks } from '../ingest/load-monitor.ts';
import type { PerformanceSources } from '../engine/returns/performance.ts';
import type { FundReturnSource, FundReturnTable } from '../engine/returns/portfolio-returns.ts';
import { LABEL_WINDOW_DAYS, monthEndOf, TENOR_KEY, UPLOADED_PRICE_DAY_REASON } from '../engine/returns/portfolio-returns.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from '../engine/value.ts';
import { dayToYmd, parseDayText } from '../engine/dates.ts';
import { parseProductClassRules } from '../engine/match/product-class.ts';
import { asOnOf, readBlock, tableDateOf, type BlockText, domBlockText } from './refdata.ts';
import { priceDayOf } from './price-days.ts';
import { isDirectKey } from '../engine/match/rekey.ts';
import type { AcceptedPack } from '../ingest/screener-pack/types.ts';
import type { ScreenerStore } from '../services/screener-store.ts';
import type { Holding } from '../model/holding.ts';
import type { ReturnsSource } from '../model/returns.ts';
import { FUNDS_FILE, packFundSource, type PackFundSourceResult } from '../engine/returns/pack-sources.ts';
import { benchKey, categoryKey, computePerformance, WEIGHTED_TENORS, type PerformanceResult, type WeightedTenor } from '../engine/returns/performance.ts';

/**
 * W-67 item 1: the vendor Regular name -> AMFI scheme code map the pack join uses (engine/returns/pack-sources.ts joins
 * by this exact code, never by a similar name), from the embedded FUND_RANKS_CODES. Only clean entries are kept: a name
 * that names a Direct plan (its code is a Direct plan's code), a code that is not one number, and a code given for more
 * than one name are left out, each with its reason (on the October 2026 data: 13 Direct-only scheme names of 1,262).
 */
export type PackCodeMap = { codesByName: Record<string, string>; total: number; leftOut: Array<{ name: string; reason: string }> };

export function packCodesByName(text: BlockText = domBlockText): PackCodeMap {
  const block = (readBlock('FUND_RANKS_CODES', text) ?? {}) as Record<string, unknown>;
  const entries = Object.entries(block);
  const codeOf = (v: unknown): string | null => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : null);
  const uses = new Map<string, number>();
  for (const [, v] of entries) { const c = codeOf(v); if (c !== null) uses.set(c, (uses.get(c) ?? 0) + 1); }
  const codesByName: Record<string, string> = {};
  const leftOut: PackCodeMap['leftOut'] = [];
  for (const [name, v] of entries) {
    const c = codeOf(v);
    // Direct plans are not joined to the pack (default awaiting the owner; the engine builds no Direct table)
    if (isDirectKey(name)) leftOut.push({ name, reason: 'the name is a Direct plan' });
    else if (c === null || !/^\d+$/.test(c)) leftOut.push({ name, reason: 'its scheme code is not one number' });
    else if ((uses.get(c) ?? 0) > 1) leftOut.push({ name, reason: 'its scheme code is also given for another name' });
    else codesByName[name] = c;
  }
  return { codesByName, total: entries.length, leftOut };
}

/** The uploaded monitors' blocks and the data date each file states, as written. */
export type MonitorUploads = { blocks: MonitorBlocks; dates: Partial<Record<keyof MonitorBlocks, string>> };

/** W-190: what the uploaded PMS/AIF performance file is called in a date's reason. */
const PA_FILE = 'PMS/AIF performance file';

/** The text of an "As on ..." date without its lead words. */
const dateOnly = (text: string): string => text.replace(/^\s*(as\s+on|as\s+of|as\s+at)\s*:?\s*/i, '').trim();

/** The uploaded file's data date. A date text that is present but not readable says so with the text (S5 of the
 * financial review of 27 Nov 2026), never "not given"; no text is NOT AVAILABLE. */
export function uploadedDay(text: string | undefined, what: string): Value<DayNumber> {
  const t = text === undefined ? '' : text.trim();
  if (t === '') return missing(STATUS.NOT_AVAILABLE, `the uploaded ${what} states no data date`);
  const d = parseDayText(dateOnly(t));
  return d === null
    ? missing(STATUS.INVALID_SOURCE, `the file's date could not be read: ${t}`)
    : present(d, 'date', { sources: [`uploaded ${what}`], method: 'the data date the file states', asOf: t });
}

/**
 * W-149: the ONE date of an uploaded file's return data, wherever it is printed (section 5's titles and benchmarks line,
 * the C-22 slide, the Performance sheet, the weighted-return notes, section 4, C-16 and the Debt Analytics sheet) and
 * wherever two return tables are compared. The month end ON OR BEFORE the date the file states when it lies within
 * 7 days of it (a stated month end is itself; the 1st to the 7th take the previous month's end: Mon 2 Nov 2026 gives
 * 31 Oct 2026, PD-57, PD-58); otherwise the stated date itself (27 Oct 2026 stays 27 Oct 2026; 15 Oct stays 15 Oct),
 * never "date not available" when the file states one (D137 (3)). A label is never later than the stated day (D142).
 * No date, or one that cannot be read: uploadedDay's reasons word for word. Applying the label to every upload is the
 * Moderator's routine decision of 28 Nov 2026, D137 (2) and D142, not the owner's words (his answers are about the
 * October files). The Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them.
 */
export function returnDataDay(text: string | undefined, what: string): Value<DayNumber> {
  const d = uploadedDay(text, what);
  if (d.kind === 'missing') return d;
  const before = monthEndOf(d.v) === d.v ? d.v : ((d.v - dayToYmd(d.v).d) as DayNumber); // the month end on or before
  const label = d.v - before <= LABEL_WINDOW_DAYS ? before : null;
  return label === null
    ? d
    : present(label, 'date', { sources: [`uploaded ${what}`], method: 'month-end label of the date the file states', asOf: (text ?? '').trim() });
}

/**
 * E-147's fund-return sources in their order (NB-04's portfolio-returns.ts): the uploaded MF Monitors (Regular and/or
 * Direct), each table dated by returnDataDay (W-149: the same date the tables print; its price day is not known, PD-58), then
 * the embedded MF_PERF and MF_PERF_DIRECT with their VINTAGE dates, then (W-67, M10u) the accepted MF Screener data
 * pack, LAST: its Regular-plan table (engine/returns/pack-sources.ts) only fills a fund that no earlier table of the same
 * date lists, as the engine's rules allow. A pack the engine refuses adds no source.
 */
export function fundReturnSourcesFrom(uploads: MonitorUploads = { blocks: {}, dates: {} }, text: BlockText = domBlockText, pack: AcceptedPack | PackReturns | null = null): FundReturnSource[] {
  const up = uploads.blocks;
  type Funds = FundReturnTable['funds'];
  const out: FundReturnSource[] = [];
  const uploaded: { regular?: FundReturnTable; direct?: FundReturnTable } = {};
  const noPriceDay = () => missing(STATUS.NOT_AVAILABLE, UPLOADED_PRICE_DAY_REASON);
  if (up.MF_PERF) uploaded.regular = { asOn: returnDataDay(uploads.dates.MF_PERF, 'MF Monitor'), priceDay: noPriceDay(), funds: up.MF_PERF as unknown as Funds };
  if (up.MF_PERF_DIRECT) uploaded.direct = { asOn: returnDataDay(uploads.dates.MF_PERF_DIRECT, 'Direct monitor'), priceDay: noPriceDay(), funds: up.MF_PERF_DIRECT as unknown as Funds };
  if (uploaded.regular || uploaded.direct) out.push({ source: 'uploaded-mf-monitor', plans: uploaded });
  const embedded: { regular?: FundReturnTable; direct?: FundReturnTable } = {};
  const reg = readBlock('MF_PERF', text);
  const dir = readBlock('MF_PERF_DIRECT', text);
  if (reg) embedded.regular = { asOn: asOnOf('MF_PERF', text), funds: reg as unknown as Funds };
  if (dir) embedded.direct = { asOn: asOnOf('MF_PERF_DIRECT', text), funds: dir as unknown as Funds };
  if (embedded.regular || embedded.direct) out.push({ source: 'embedded-mf-monitor', plans: embedded });
  if (pack) {
    const r = 'summary' in pack ? packReturnsFrom(pack, text) : pack;
    if (r.source) out.push(r.source);
  }
  return out;
}

/** The accepted pack as read for fund returns: the engine's result, the code map it was joined with, the pack's cycle. */
export type PackReturns = PackFundSourceResult & { codes: PackCodeMap; cycle: string };

/** Read once per pack and block source (W-67b, code F2): a pure function of the pack's bytes and the blocks, so a
 * recompute (a label edit, an as-on change) reuses the first read; a new pack (each store read) is read anew. */
const PACK_READS = new WeakMap<AcceptedPack, Map<BlockText, PackReturns>>();

export function packReturnsFrom(pack: AcceptedPack, text: BlockText = domBlockText): PackReturns {
  const byText = PACK_READS.get(pack) ?? new Map<BlockText, PackReturns>();
  PACK_READS.set(pack, byText);
  const done = byText.get(text);
  if (done) return done;
  const codes = packCodesByName(text);
  const r: PackReturns = { ...packFundSource(pack, codes.codesByName), codes, cycle: pack.summary.cycle };
  byText.set(text, r);
  return r;
}

/**
 * What section 5 prints about the pack (views/performance.ts): the engine's own result and reasons, the Regular table
 * the pack must share its date with, and the funds whose weighted-return figure takes its return from the pack.
 */
export type PackReturnsNote = {
  cycle: string;
  refused: string | null;
  /** The pack table's as-on date as the engine gives it, and where it came from. */
  asOn: Value<DayNumber> | null;
  asOnBasis: PackFundSourceResult['asOnBasis'];
  /** The first Regular table before the pack (the chain's head): a table of another date never fills it. */
  head: { source: ReturnsSource; asOn: Value<DayNumber> } | null;
  /** Vendor names of the review's funds whose return at the tenor comes from the pack (the family row's items). */
  filled: Record<WeightedTenor, string[]>;
  /** W-67b F1: vendor names of the review's Regular-plan funds the pack has a return for at the tenor that is NOT used,
   * because an earlier table of the same date lists the fund without that return (the engine's rule; default awaiting
   * the owner). Each is among the family figure's "without a <tenor> return" items. */
  setAside: Record<WeightedTenor, string[]>;
  /** Names with a Regular code (joined), and how many of them are in the pack. */
  joined: number;
  inPack: number;
  unmapped: Array<{ name: string; reason: string }>;
  noReturn: Array<{ name: string; reasons: Partial<Record<'1y' | '3y' | '5y', string>> }>;
  codesLeftOut: PackCodeMap['leftOut'];
};

/** A PerformanceResult with the pack's note when a pack is accepted (absent otherwise, so no pack = today's result). */
export type PerformanceWithPack = PerformanceResult & { pack?: PackReturnsNote; deck?: DeckPerformance };

/** CR-0043: what the deck's performance sheet shows beyond section 5's tables (the screen and the workbook stay as they are): the 2Y
 * returns on file of the debt funds and of their benchmarks, and the equity funds that stand under a heading of their own. */
export type DeckPerformance = {
  /** By reference key, and by benchmark name. */
  debt2Y: { funds: Readonly<Record<string, Value<number>>>; benchmarks: Readonly<Record<string, Value<number>>> };
  /** By the first holding's id of a fund's row. */
  ownHeading: Readonly<Record<string, OwnHeading>>;
};
export type OwnHeading = 'Value Funds' | 'ELSS Funds';
/** The categories of config/performance.json's Diversified group that the deck lists apart. */
const headingOf = (category: string | null): OwnHeading | null => {
  const c = categoryKey(category);
  return / (elss|equity linked savings) |^ tax saver( funds?)? $/.test(c) ? 'ELSS Funds' : /^ value( funds?)? $|^ value (or |and )?contra( funds?)? $/.test(c) ? 'Value Funds' : null;
};

function deckPerformanceOf(res: PerformanceResult, holdings: readonly Holding[], s: PerformanceSources): DeckPerformance {
  const y2 = (x: number | null | undefined, source: string): Value<number> =>
    (typeof x === 'number' && Number.isFinite(x) ? present(x, 'pct', { sources: [source], method: 'vendor figure' }) : missing(STATUS.NOT_AVAILABLE, `no 2Y return in ${source}`));
  const debt = res.regular.find((b) => b.key === 'Debt MF');
  const funds = debt ? debt.groups.flatMap((g) => g.funds.flatMap((f) => (f.key === null ? [] : [[f.key, y2((f.plan === 'direct' ? s.MF_DIRECT : s.MF)?.[f.key]?.r?.['2Y'], f.plan === 'direct' ? 'MF_PERF_DIRECT' : 'MF_PERF')] as const]))) : [];
  const benchmarks = debt ? debt.groups.flatMap((g) => g.benchmarks.map((b) => [b.name, y2(s.BENCH?.[benchKey(b.name)]?.r?.['2Y'], 'BENCH_RET')] as const)) : [];
  const category = new Map(holdings.map((h) => [h.id as string, h.categoryLabel]));
  const own = (res.regular.find((b) => b.key === 'Equity MF')?.groups ?? []).filter((g) => g.label === 'Diversified Funds')
    .flatMap((g) => g.funds.flatMap((f) => { const id = f.holdingIds[0] as string; const h = headingOf(category.get(id) ?? null); return h ? [[id, h] as const] : []; }));
  return { debt2Y: { funds: Object.fromEntries(funds), benchmarks: Object.fromEntries(benchmarks) }, ownHeading: Object.fromEntries(own) };
}

/**
 * The performance line of the page (ui/wiring.ts): computePerformance with the fund-return sources, the accepted pack
 * last; with a pack, its note. Without a pack it is exactly the call of before W-67.
 */
export function performanceWithPack(holdings: readonly Holding[], uploads: MonitorUploads, pack: AcceptedPack | null, text: BlockText = domBlockText): PerformanceWithPack {
  const r = pack ? packReturnsFrom(pack, text) : null;
  const fundSources = fundReturnSourcesFrom(uploads, text, r);
  const sources = performanceSourcesFrom(uploads, text);
  const tables = computePerformance(holdings, sources, { fundSources });
  const res: PerformanceWithPack = { ...tables, deck: deckPerformanceOf(tables, holdings, sources) };
  if (r === null) return res;
  const headTable = fundSources.find((s) => s.source !== 'screener-pack' && s.plans.regular);
  const family = res.weighted?.[0];
  const vendorOf = new Map(holdings.map((h) => [h.id as string, h.instrument?.vendorKey ?? h.instrumentName]));
  const filled = Object.fromEntries(WEIGHTED_TENORS.map((t) => [t, family
    ? [...new Set(family.byTenor[t].items.filter((it) => it.source === 'screener-pack').map((it) => vendorOf.get(it.holdingId as string) ?? ''))]
    : []])) as Record<WeightedTenor, string[]>;
  // the pack's table is read for a fund only when it is in the chain: no earlier Regular table, or the same date as its head
  const packTable = r.source?.plans.regular;
  const headDay = headTable?.plans.regular?.asOn;
  const inChain = packTable !== undefined && (headDay === undefined || (headDay.kind === 'value' && packTable.asOn.kind === 'value' && headDay.v === packTable.asOn.v));
  const regularKey = new Map(holdings.flatMap((h) => {
    const key = h.instrument?.vendorKey ?? null;
    // a Direct-plan holding of a Regular key is read from a Direct table (engine weightedRows): never the pack's
    return key === null || (isDirectKey(h.instrumentName) && !isDirectKey(key)) ? [] : [[h.id as string, key] as const];
  }));
  const setAside = Object.fromEntries(WEIGHTED_TENORS.map((t) => {
    if (!family || !inChain) return [t, []];
    const xs = family.byTenor[t].items.flatMap((it) => {
      const key = it.excluded === 'no-return' ? regularKey.get(it.holdingId as string) : undefined;
      const x = key === undefined ? undefined : packTable!.funds[key]?.r[TENOR_KEY[t]];
      return typeof x === 'number' && Number.isFinite(x) ? [key!] : [];
    });
    return [t, [...new Set(xs)]];
  })) as Record<WeightedTenor, string[]>;
  const joined = Object.keys(r.codes.codesByName).length;
  const note: PackReturnsNote = {
    cycle: r.cycle,
    refused: r.refused,
    asOn: r.source?.plans.regular?.asOn ?? null,
    asOnBasis: r.asOnBasis,
    head: headTable ? { source: headTable.source, asOn: headTable.plans.regular!.asOn } : null,
    filled,
    setAside,
    joined,
    inPack: joined - r.unmapped.length,
    unmapped: r.unmapped,
    noReturn: Object.entries(r.noReturn).map(([name, reasons]) => ({ name, reasons })),
    codesLeftOut: r.codes.leftOut,
  };
  return { ...res, pack: note };
}

export function performanceSourcesFrom(uploads: MonitorUploads = { blocks: {}, dates: {} }, text: BlockText = domBlockText): PerformanceSources {
  const up = uploads.blocks;
  const rules = readBlock('PRODUCT_CLASS_RULES', text);
  return {
    MF: (up.MF_PERF ?? readBlock('MF_PERF', text)) as PerformanceSources['MF'],
    MF_DIRECT: (up.MF_PERF_DIRECT ?? readBlock('MF_PERF_DIRECT', text)) as PerformanceSources['MF_DIRECT'],
    /* W-190 (D221): an uploaded PMS/AIF performance file stands in for the PMS and/or AIF table (a sheet absent: embedded) */
    PMS: (up.PMS_PERF ?? readBlock('PMS_PERF', text)) as PerformanceSources['PMS'],
    AIF: (up.AIF_PERF ?? readBlock('AIF_PERF', text)) as PerformanceSources['AIF'],
    SIF: (up.SIF_PERF ?? readBlock('SIF_PERF', text)) as PerformanceSources['SIF'],
    /* CR-0016: with an uploaded SIF Monitor the built-in Direct plans are not used (they may be of another date) */
    SIF_DIRECT: up.SIF_PERF ? null : readBlock('SIF_PERF_DIRECT', text) as PerformanceSources['SIF'],
    STOCK: readBlock('STOCK_RET', text) as PerformanceSources['STOCK'],
    BENCH: (up.BENCH_RET ?? readBlock('BENCH_RET', text)) as PerformanceSources['BENCH'],
    /* CR-0018: the PMS and AIF tables' own benchmark rows, at their date; an uploaded MF Monitor does not change them */
    BENCH_PA: readBlock('PA_BENCH', text) as PerformanceSources['BENCH'],
    asOn: {
      MF: up.MF_PERF ? returnDataDay(uploads.dates.MF_PERF, 'MF Monitor') : asOnOf('MF_PERF', text),
      MF_DIRECT: up.MF_PERF_DIRECT ? returnDataDay(uploads.dates.MF_PERF_DIRECT, 'Direct monitor') : asOnOf('MF_PERF_DIRECT', text),
      /* W-190: the file states no date (CR-0018): never the embedded date on uploaded rows */
      PMS: up.PMS_PERF ? returnDataDay(uploads.dates.PMS_PERF, PA_FILE) : tableDateOf('PMS_PERF', text),
      AIF: up.AIF_PERF ? returnDataDay(uploads.dates.AIF_PERF, PA_FILE) : tableDateOf('AIF_PERF', text),
      SIF: up.SIF_PERF ? returnDataDay(uploads.dates.SIF_PERF, 'SIF Monitor') : asOnOf('SIF_PERF', text),
      ...(up.SIF_PERF ? {} : { SIF_DIRECT: asOnOf('SIF_PERF_DIRECT', text) }),
      STOCK: asOnOf('STOCK_RET', text),
      BENCH: up.BENCH_RET ? returnDataDay(uploads.dates.BENCH_RET, 'MF Monitor') : asOnOf('BENCH_RET', text),
      BENCH_PA: asOnOf('PA_BENCH', text),
    },
    /* KI-302: the day each block's figures are priced to. An embedded block: the day recorded for its month
       (data/price-days.ts); none recorded is missing, never the label. An uploaded monitor: not known. The date its
       file states may be the month's label and not the price day (the October 2026 Direct file states 31 Oct and is
       priced to 30 Oct; the financial review of 28 Nov 2026, R2-1), so it is never counted to (the Moderator's ruling
       D-A as corrected on 28 Nov 2026). */
    priceDay: {
      MF: up.MF_PERF ? 'uploaded' : priceDayOf('MF_PERF', asOnOf('MF_PERF', text)),
      MF_DIRECT: up.MF_PERF_DIRECT ? 'uploaded' : priceDayOf('MF_PERF_DIRECT', asOnOf('MF_PERF_DIRECT', text)),
      SIF: up.SIF_PERF ? 'uploaded' : priceDayOf('SIF_PERF', asOnOf('SIF_PERF', text)),
    },
    rules: rules === null ? [] : parseProductClassRules(rules),
  };
}

/**
 * W-67: the store's current pack as an accepted pack for the performance line: its summary from the stored record and
 * its funds.json only (the one file the fund-return source reads). Null without a current pack. A current pack that
 * kept no funds.json gives a pack without it (the engine then says so); a funds.json that cannot be read (the store
 * removes a damaged pack) gives null.
 */
export async function currentPackOf(store: Pick<ScreenerStore, 'state' | 'readFile'>): Promise<AcceptedPack | null> {
  const m = (await store.state()).current;
  if (!m) return null;
  const files: AcceptedPack['files'] = [];
  const entry = m.files.find((f) => f.name === FUNDS_FILE);
  if (entry) {
    const read = await store.readFile(m.sha256, FUNDS_FILE);
    if (!read.ok) return null;
    files.push({ name: FUNDS_FILE, bytes: read.bytes, sha256: entry.sha256, records: m.counts[FUNDS_FILE] ?? null });
  }
  return {
    summary: {
      sha256: m.sha256, fileName: m.fileName, kind: m.kind, contractVersion: m.contractVersion, cycle: m.cycle, exporterVersion: m.exporterVersion,
      counts: { ...m.counts }, provisional: m.provisional, holdingsMonthEnds: [...m.holdingsMonthEnds], backfillCycles: [...m.backfillCycles],
      asOn: { ...m.asOn }, warnings: [...m.warnings],
    },
    files,
    validationReport: null,
  };
}
