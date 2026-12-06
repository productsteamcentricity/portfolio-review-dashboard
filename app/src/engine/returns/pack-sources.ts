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
//   - ONE DATE PER TABLE, AND NO FUND FROM ANOTHER DATE (W-57b; default awaiting the owner). The table's as-on D is the
//     `returns_as_on_date` that every mapped fund giving a date gives, when it is one and the same date; when they differ,
//     the manifest's `as_on.returns`; else missing (a table with a missing date never fills another and is never
//     filled, the existing rule). A fund keeps its returns only when its own date equals D, or when it gives no date and
//     the manifest's date equals D; every other fund has NO return on every tenor, with the reason in `noReturn`. Never a
//     mixed-date table. The raw date is used, not a month-end label (default awaiting the owner; the contract for a
//     table's date is the month-end label, so a pack dated 30 Oct never fills a 31 Oct monitor: safe).
//   - Prices (packPriceSource): `stock_prices_month_end.json`, series by ISIN, from `adj_close_inr` ONLY; a point
//     without a usable adjusted close is left out, never `close_inr` in its place (default awaiting the owner), and
//     `leftOut` names its date and why. Points are sorted by date; an unparseable or repeated date refuses that series,
//     and so does a repeated ISIN key in the file (never merged), and so do two kept points in one calendar month (one
//     price per month; default awaiting the owner; a point's day is otherwise not tested). Every refusal is named with a reason a screen can print. As-on: the manifest's
//     `as_on.stocks_price` when present, else the latest point date in the file.
// Pure: no globals. The pack is class N (D-026): its bytes are read here and never stored.

import type { FundReturnSource, FundReturnTable, FundReturnRecord } from './portfolio-returns.ts';
import type { PricePoint, PriceSource } from './stock-cagr.ts';
import type { AcceptedPack } from '../../ingest/screener-pack/types.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { MONTHS, dayToIso, dayToYmd, ymdToDay } from '../dates.ts';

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

/** Vendor text inside a reason: control characters stripped, cut to 60 characters (W-57b F4). */
export function cleanText(x: unknown): string {
  const t = Array.from(String(x ?? ''), (c) => { const k = c.charCodeAt(0); return k < 32 || (k >= 127 && k < 160) ? ' ' : c; }).join('');
  return t.length > 60 ? `${t.slice(0, 60)}...` : t;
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

  const unmapped: PackFundSourceResult['unmapped'] = [];
  const noReturn: PackFundSourceResult['noReturn'] = {};
  type Mapped = { name: string; r: Record<string, number | null>; own: string | null };
  const mapped: Mapped[] = [];
  for (const name of Object.keys(codesByName)) {
    const raw = codesByName[name];
    if (raw === null || raw === undefined || String(raw) === '') { unmapped.push({ name, reason: 'no scheme code for this name' }); continue; }
    const code = String(raw);
    // default awaiting the owner: a code that appears twice in the pack leaves the name out (never a guess between two records)
    if (dupCodes.has(code)) { unmapped.push({ name, reason: `scheme code ${cleanText(code)} appears twice in the pack` }); continue; }
    const rec = byCode.get(code);
    if (!rec) { unmapped.push({ name, reason: `scheme code ${cleanText(code)} is not in the pack` }); continue; }
    const ret = isObj(rec.returns) ? rec.returns : {};
    const status = isObj(rec.status) ? rec.status : {};
    const r: Record<string, number | null> = {};
    for (const [tenor, key, field] of FUND_TENORS) {
      const x = ret[field];
      if (typeof x === 'number' && Number.isFinite(x)) { r[key] = x; continue; }
      r[key] = null;
      const why = typeof status[field] === 'string' ? cleanText(status[field]) : x === null || x === undefined ? 'no value in the pack' : 'not a number in the pack';
      (noReturn[name] ??= {})[tenor] = why;
    }
    mapped.push({ name, r, own: typeof ret.returns_as_on_date === 'string' && ret.returns_as_on_date !== '' ? ret.returns_as_on_date : null });
  }
  if (mapped.length === 0) {
    return { source: null, refused: 'no vendor name maps to a fund in the pack', asOnBasis: 'missing', unmapped, noReturn };
  }

  // One date per table (default awaiting the owner): D is the common date of the funds that give one, when they agree
  // and all parse; else the manifest's returns date; else missing.
  const given = [...new Set(mapped.flatMap((m) => (m.own === null ? [] : [m.own])))];
  const manifest = manifestDate(pack, 'returns');
  let asOnDay: DayNumber | null = null;
  let basis: PackFundSourceResult['asOnBasis'] = 'missing';
  if (given.length === 1 && isoDay(given[0]) !== null) { asOnDay = isoDay(given[0]); basis = 'returns_as_on_date'; }
  else if (manifest !== null) { asOnDay = manifest; basis = 'manifest'; }
  const asOn: Value<DayNumber> = asOnDay === null
    ? missing(STATUS.NOT_AVAILABLE, 'the pack gives no single returns date: the funds differ or lack one, and the manifest has none')
    : dateValue(asOnDay, pack, basis === 'manifest' ? 'MF Screener data pack: manifest as_on.returns' : 'MF Screener data pack: returns_as_on_date');

  // No fund from another date (default awaiting the owner): a fund keeps its returns only when its own date is D, or it
  // gives none and the manifest's date is D; every other fund has no return on any tenor, with the reason printed.
  const funds: Record<string, FundReturnRecord> = {};
  for (const m of mapped) {
    const ownDay = m.own === null ? null : isoDay(m.own);
    const keeps = asOnDay !== null && (m.own === null ? manifest === asOnDay : ownDay === asOnDay);
    if (keeps) { funds[m.name] = { r: m.r }; continue; }
    const why = asOnDay === null
      ? (m.own === null ? "the pack gives no date for this fund's returns" : `the pack dates this fund's returns ${cleanText(m.own)} and gives no single date for the table`)
      : m.own === null ? "the pack gives no date for this fund's returns" : `the pack dates this fund's returns ${cleanText(m.own)}, not ${dayToIso(asOnDay)}`;
    funds[m.name] = { r: { '1Y': null, '3Y': null, '5Y': null } };
    noReturn[m.name] = { '1y': why, '3y': why, '5y': why };
  }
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
  /**
   * Points left out, by ISIN: the date of each and why (never replaced by `close_inr`), so a screen can say a month is
   * missing instead of quietly using the month before.
   */
  leftOut: Record<string, Array<{ date: string; why: string }>>;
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
  const leftOut: PackPriceSourceResult['leftOut'] = {};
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
    const skipped: Array<{ date: string; why: string }> = [];
    for (const p of points) {
      const d = isObj(p) ? isoDay(p.date) : null;
      if (d === null) { bad = `a point has a date that is not a date (${isObj(p) ? cleanText(JSON.stringify(p.date ?? null)) : 'not a point'})`; break; }
      if (days.has(d)) { bad = `two points have the same date (${cleanText(isObj(p) ? p.date : '')})`; break; }
      days.add(d);
      if (latest === null || d > latest) latest = d;
      const adj = isObj(p) ? p.adj_close_inr : undefined;
      // default awaiting the owner: a point without a positive finite adjusted close is left out, never replaced by close_inr
      if (typeof adj === 'number' && Number.isFinite(adj) && adj > 0) out.push({ day: d, price: adj });
      else skipped.push({ date: dayToIso(d), why: adj === null || adj === undefined ? 'no adjusted close' : 'the adjusted close is not a positive finite number' });
    }
    if (bad !== null) { refused.push({ isin, reason: `${bad}; its series is not used` }); continue; }
    // default awaiting the owner: one price per calendar month; two kept points in a month refuse the series (never first or last picked)
    const months = new Set<string>();
    let twice: string | null = null;
    for (const q of out) {
      const { y, m } = dayToYmd(q.day);
      const key = `${y}-${m}`;
      if (months.has(key)) { twice = `${MONTHS[m - 1]!} ${y}`; break; }
      months.add(key);
    }
    if (twice !== null) { refused.push({ isin, reason: `two prices in ${twice}; its series is not used` }); continue; }
    if (skipped.length > 0) leftOut[isin] = skipped;
    // default awaiting the owner: a series with no usable point is omitted (the engine then treats the stock as having none)
    if (out.length === 0) continue;
    out.sort((a, b) => a.day - b.day);
    series[isin] = out;
  }

  const m = manifestDate(pack, 'stocks_price');
  if (m !== null) return finish(null, dateValue(m, pack, 'MF Screener data pack: manifest as_on.stocks_price'));
  // default awaiting the owner: without a manifest stocks_price date, the as-on is the latest point date in the file
  if (latest !== null) return finish(null, dateValue(latest, pack, 'MF Screener data pack: latest price date in the file'));
  return finish(null, noDate('the pack gives no price date'));
}
