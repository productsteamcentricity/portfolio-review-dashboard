// The MF Screener data pack as a source of fund returns (E-147, third after the uploaded and the embedded MF Monitor)
// and of stock prices (E-148, first, before the analyst's price file): plan M10u, ticket A09. Engine only: nothing calls
// this yet; the store passes the two sources into weightedFundReturn / directEquityCagr in a later page ticket.
//
//   - Funds (packFundSource): Regular plan only. The pack keys funds by AMFI `scheme_code`; the engines key them by the
//     vendor scheme name of MF_PERF, so the caller passes `codesByName` (vendor Regular name -> code, from the
//     embedded FUND_RANKS_CODES) and a name is joined to a pack fund by that exact code, never by a similar name. A
//     Direct table is NOT built: no Direct name-to-code map exists (default awaiting the owner).
//   - A fund's 1Y, 3Y and 5Y are `returns.return_1y_pct / return_3y_pct / return_5y_pct`, percent numbers as the pack
//     holds them (no rounding here: the engines round). Null, absent or not a finite number = no return, never 0; a
//     negative return is a return. The pack's per-field `status` reason for a missing return is carried in
//     `noReturn`, for a screen to print. No Screener score, rank or cycle status is read (D-026).
//   - The table's as-on date: the `returns_as_on_date` the mapped funds all give when it is one and the same date;
//     else, when funds differ or any lacks one, the manifest's `as_on.returns`; else missing (a table with a missing
//     date never fills another and is never filled, the existing rule). The raw date is used, not a month-end label.
//   - Prices (packPriceSource): `stock_prices_month_end.json`, series by ISIN, from `adj_close_inr` ONLY; a point
//     without a usable adjusted close is left out, never `close_inr` in its place (default awaiting the owner). Points
//     are sorted by date; an unparseable or repeated date refuses that series, and so does a repeated ISIN key in the
//     file (never merged). Every refusal is named with a reason a screen can print. As-on: the manifest's
//     `as_on.stocks_price` when present, else the latest point date in the file.
// Pure: no globals. The pack is class N (D-026): its bytes are read here and never stored.

import type { FundReturnSource, FundReturnTable, FundReturnRecord } from './portfolio-returns.ts';
import type { PricePoint, PriceSource } from './stock-cagr.ts';
import type { AcceptedPack } from '../../ingest/screener-pack/types.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { ymdToDay } from '../dates.ts';

export const FUNDS_FILE = 'funds.json';
export const PRICES_FILE = 'stock_prices_month_end.json';

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A date as the pack writes it (YYYY-MM-DD), or null. */
export function isoDay(text: unknown): DayNumber | null {
  if (typeof text !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return m ? ymdToDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

function fileText(pack: AcceptedPack, name: string): string | null {
  const f = pack.files.find((x) => x.name === name);
  return f ? new TextDecoder('utf-8').decode(f.bytes) : null;
}

const dateValue = (day: DayNumber, pack: AcceptedPack, method: string): Value<DayNumber> =>
  present(day, 'date', { sources: [pack.summary.sha256], method });

const manifestDate = (pack: AcceptedPack, key: string): DayNumber | null => {
  const x = pack.summary.asOn[key];
  return typeof x === 'string' ? isoDay(x) : null;
};

// ---- funds

export type PackFundSourceResult = {
  /** The Regular-plan source, or null when none can be built (the reason is in `refused`). */
  source: FundReturnSource | null;
  /** Why no source was built (a screen can print it), else null. */
  refused: string | null;
  /** Where the table's as-on date came from. */
  asOnBasis: 'returns_as_on_date' | 'manifest' | 'missing';
  /** Vendor names left out of the table: no code, or a code the pack does not have (not "without a return"). */
  unmapped: Array<{ name: string; reason: string }>;
  /** The pack's reason for a tenor with no return, by vendor name (e.g. INSUFFICIENT_HISTORY). */
  noReturn: Record<string, Partial<Record<'1y' | '3y' | '5y', string>>>;
};

const FUND_TENORS = [['1y', '1Y', 'return_1y_pct'], ['3y', '3Y', 'return_3y_pct'], ['5y', '5Y', 'return_5y_pct']] as const;

/**
 * The pack as a 'screener-pack' fund source (Regular plan only). `codesByName`: vendor Regular scheme name -> AMFI
 * scheme code. Two names with one code are both kept (one scheme, two spellings).
 */
export function packFundSource(pack: AcceptedPack, codesByName: Readonly<Record<string, string | number | null | undefined>>): PackFundSourceResult {
  const none = (refused: string): PackFundSourceResult => ({ source: null, refused, asOnBasis: 'missing', unmapped: [], noReturn: {} });
  const text = fileText(pack, FUNDS_FILE);
  if (text === null) return none(`the pack has no ${FUNDS_FILE} at its top level`);
  let records: unknown;
  try {
    const doc: unknown = JSON.parse(text);
    records = isObj(doc) ? doc.records : null;
  } catch {
    return none(`${FUNDS_FILE} is not readable JSON`);
  }
  if (!Array.isArray(records)) return none(`${FUNDS_FILE} has no list of records`);
  const byCode = new Map<string, Json>();
  const dupCodes = new Set<string>();
  for (const r of records) {
    if (!isObj(r) || (typeof r.scheme_code !== 'number' && typeof r.scheme_code !== 'string')) continue;
    const code = String(r.scheme_code);
    if (byCode.has(code)) dupCodes.add(code);
    else byCode.set(code, r);
  }

  const funds: Record<string, FundReturnRecord> = {};
  const unmapped: PackFundSourceResult['unmapped'] = [];
  const noReturn: PackFundSourceResult['noReturn'] = {};
  const dates: Array<string | null> = [];
  for (const name of Object.keys(codesByName)) {
    const raw = codesByName[name];
    if (raw === null || raw === undefined || String(raw) === '') { unmapped.push({ name, reason: 'no scheme code for this name' }); continue; }
    const code = String(raw);
    if (dupCodes.has(code)) { unmapped.push({ name, reason: `scheme code ${code} appears twice in the pack` }); continue; }
    const rec = byCode.get(code);
    if (!rec) { unmapped.push({ name, reason: `scheme code ${code} is not in the pack` }); continue; }
    const ret = isObj(rec.returns) ? rec.returns : {};
    const status = isObj(rec.status) ? rec.status : {};
    const r: Record<string, number | null> = {};
    for (const [tenor, key, field] of FUND_TENORS) {
      const x = ret[field];
      if (typeof x === 'number' && Number.isFinite(x)) { r[key] = x; continue; }
      r[key] = null;
      const why = typeof status[field] === 'string' ? (status[field] as string) : x === null || x === undefined ? 'no value in the pack' : 'not a number in the pack';
      (noReturn[name] ??= {})[tenor] = why;
    }
    funds[name] = { r };
    dates.push(typeof ret.returns_as_on_date === 'string' ? ret.returns_as_on_date : null);
  }
  if (Object.keys(funds).length === 0) {
    return { source: null, refused: 'no vendor name maps to a fund in the pack', asOnBasis: 'missing', unmapped, noReturn };
  }

  const first = dates[0] ?? null;
  const allSame = first !== null && dates.every((d) => d === first);
  let asOnDay: DayNumber | null = null;
  let basis: PackFundSourceResult['asOnBasis'] = 'missing';
  if (allSame && isoDay(first) !== null) { asOnDay = isoDay(first); basis = 'returns_as_on_date'; }
  else {
    const m = manifestDate(pack, 'returns');
    if (m !== null) { asOnDay = m; basis = 'manifest'; }
  }
  const asOn: Value<DayNumber> = asOnDay === null
    ? missing(STATUS.NOT_AVAILABLE, 'the pack gives no single returns date: the funds differ or lack one, and the manifest has none')
    : dateValue(asOnDay, pack, basis === 'manifest' ? 'MF Screener data pack: manifest as_on.returns' : 'MF Screener data pack: returns_as_on_date');
  const table: FundReturnTable = { asOn, funds };
  return { source: { source: 'screener-pack', plans: { regular: table }, sourceIds: [pack.summary.sha256] }, refused: null, asOnBasis: basis, unmapped, noReturn };
}

// ---- prices

export type PackPriceSourceResult = {
  /** Always a source (an empty one when the file is missing or unreadable, with the reason in `fileRefusal`). */
  source: PriceSource;
  fileRefusal: string | null;
  /** Series refused, by ISIN, each with a reason a screen can print. */
  refused: Array<{ isin: string; reason: string }>;
  /** Points left out for want of a usable adjusted close, by ISIN (never replaced by `close_inr`). */
  leftOut: Record<string, number>;
};

/** The keys of the `records` object of a JSON text, in file order, repeats kept (JSON.parse would merge them). */
export function recordKeysOf(text: string): string[] {
  const keys: string[] = [];
  const lastKey: string[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
    else if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < text.length && text[j] !== '"') { if (text[j] === '\\') { s += text[j]! + (text[j + 1] ?? ''); j += 2; } else s += text[j++]; }
      let k = j + 1;
      while (k < text.length && /\s/.test(text[k]!)) k++;
      if (text[k] === ':') {
        let key = s;
        try { key = JSON.parse(`"${s}"`) as string; } catch { /* keep raw */ }
        lastKey[depth] = key;
        if (depth === 2 && lastKey[1] === 'records') keys.push(key);
      }
      i = j;
    }
  }
  return keys;
}

export function packPriceSource(pack: AcceptedPack): PackPriceSourceResult {
  const series: Record<string, PricePoint[]> = {};
  const refused: PackPriceSourceResult['refused'] = [];
  const leftOut: Record<string, number> = {};
  const finish = (fileRefusal: string | null, asOn: Value<DayNumber>): PackPriceSourceResult => ({
    source: { source: 'screener-pack', asOn, series, sourceIds: [pack.summary.sha256], frequency: 'month-end' },
    fileRefusal, refused, leftOut,
  });
  const noDate = (why: string): Value<DayNumber> => missing(STATUS.NOT_AVAILABLE, why);

  const text = fileText(pack, PRICES_FILE);
  if (text === null) return finish(`the pack has no ${PRICES_FILE} at its top level`, noDate(`the pack has no ${PRICES_FILE}`));
  let records: unknown;
  try {
    const doc: unknown = JSON.parse(text);
    records = isObj(doc) ? doc.records : null;
  } catch {
    return finish(`${PRICES_FILE} is not readable JSON`, noDate(`${PRICES_FILE} is not readable JSON`));
  }
  if (!isObj(records)) return finish(`${PRICES_FILE} has no records by ISIN`, noDate(`${PRICES_FILE} has no records`));

  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const k of recordKeysOf(text)) { if (seen.has(k)) dup.add(k); seen.add(k); }
  let latest: DayNumber | null = null;

  for (const isin of Object.keys(records)) {
    if (dup.has(isin)) { refused.push({ isin, reason: `the ISIN appears more than once in ${PRICES_FILE}; its series is not used` }); continue; }
    const rec = records[isin];
    const points = isObj(rec) ? rec.points : null;
    if (!Array.isArray(points)) { refused.push({ isin, reason: 'the series has no list of points' }); continue; }
    const out: PricePoint[] = [];
    const days = new Set<DayNumber>();
    let bad: string | null = null;
    let skipped = 0;
    for (const p of points) {
      const d = isObj(p) ? isoDay(p.date) : null;
      if (d === null) { bad = `a point has a date that is not a date (${isObj(p) ? JSON.stringify(p.date ?? null) : 'not a point'})`; break; }
      if (days.has(d)) { bad = `two points have the same date (${String(isObj(p) ? p.date : '')})`; break; }
      days.add(d);
      if (latest === null || d > latest) latest = d;
      const adj = isObj(p) ? p.adj_close_inr : undefined;
      if (typeof adj === 'number' && Number.isFinite(adj) && adj > 0) out.push({ day: d, price: adj });
      else skipped++;
    }
    if (bad !== null) { refused.push({ isin, reason: `${bad}; its series is not used` }); continue; }
    if (skipped > 0) leftOut[isin] = skipped;
    if (out.length === 0) continue;
    out.sort((a, b) => a.day - b.day);
    series[isin] = out;
  }

  const m = manifestDate(pack, 'stocks_price');
  if (m !== null) return finish(null, dateValue(m, pack, 'MF Screener data pack: manifest as_on.stocks_price'));
  if (latest !== null) return finish(null, dateValue(latest, pack, 'MF Screener data pack: latest price date in the file'));
  return finish(null, noDate('the pack gives no price date'));
}
