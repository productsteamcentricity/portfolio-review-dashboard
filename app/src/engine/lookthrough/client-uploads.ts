// The analyst's client look-through uploads merged into the look-through sources (plan M2.3, piece A14; parity rows E-09,
// E-10, E-39; uploads U-11, U-12; KI-367; Q-80 a). Pure: the caller passes the embedded sources and what the readers
// returned (ingest/soa-lookthrough.ts, ingest/bonds.ts); a NEW set of sources comes back and the input is left untouched.
// Not wired to any screen (the slots, the store and the screens are piece A15).
//
// The PMS/AIF statement (SOA): each scheme the reader returned goes into EQUITY_ANALYTICS beside the embedded records,
// marked `uploaded: true` with its class (`pcls`), so the provider (provider.ts recordIn) offers it first, and only to a
// holding of its own class (CLAUDE.md rule 4). The rules:
//   - an uploaded scheme never replaces an embedded record: when its name is already an embedded key, it is kept under the
//     same name followed by UPLOAD_KEY_MARK, punctuation the matchers drop (engine/match/normalize.ts, pms.ts), so it is
//     matched exactly as its own name; `added` says which key each scheme got;
//   - two uploaded schemes whose names are one name once normalised (nameKey): neither is used, both are named "uploaded
//     twice", never merged (Q-80 a: names are joined only through the product-bank pins). A holding that would have matched
//     gets what the provider gives without them (the embedded record of its class, else no record);
//   - a record without a readable class (PMS or AIF) is not added;
//   - the statement states no as-on date. W-81, the owner's ruling of 7 Dec 2026 ("Analyst types the date"): the day the
//     analyst typed for the statement goes on each added record as `asOnDay`, which the provider reads as the holding's date
//     (provider.ts readRecord), and `asOn` is that day. W-95, the owner's rulings of 8 and 10 Dec 2026 ("If the analyst has
//     not filled any date, the portal should automatically choose the date from the base file template which will be the
//     valuation date"; "Latest Valuation Date (Recommended)"): with none typed the caller passes the latest Valuation Date of
//     the base file, else the review's as-on date, with where it came from (UploadDate); the record carries it as `asOnDay`
//     and its source as `asOnFrom`, and `asOn` names the source in its method (uploadDateFromOf reads it back; never the
//     mark's text). With none of the three `asOn` is missing ("date not stated in the client statement") and the provider
//     gives such a holding its own missing date; no embedded block's date is ever lent to it. A date later than the review's
//     as-on date is used and printed with no comment: the owner's ruling of 7 Dec 2026, "Accept silently";
//   - the reader's list of schemes read as fractions (report.readAsFractions) is carried through untouched, for the screen.
// The direct-bonds upload (W-188, D215: the live page merged the file into DEBT_ANALYTICS, 11_app_ui.js): each instrument the
// reader returned goes into its own block, BONDS_UPLOAD, marked `uploaded: true`, never into DEBT_ANALYTICS: there it would be
// offered to the mutual-fund debt holdings of the same name. The provider (provider.ts bondRecordOf) offers it only to a
// directly held bond, NCD or debenture (the bond classes of PRODUCT_CLASS_RULES) whose name, once normalised (nameKey, the
// statement's rule above), is the instrument's: no loose match. Two instruments of one normalised name: neither is used, both
// named (BONDS_TWICE_TEXT). The file states no date: a record carries the base file's latest Valuation Date, else the review's
// as-on date (`bondsOn`, W-95's fall-back; the date typed for the statement is the statement's only), else none.
// W-190 (D221 item 5): that is the SIMPLE layout. A file in the vendor Debt Analytics layout holds funds' portfolios, not bonds:
// each of its schemes replaces the embedded DEBT_ANALYTICS record of the mutual fund of the SAME normalised name (nameKey), at
// that record's key, so every reader of the debt look-through takes it and the fund is found as before; a scheme of no embedded
// name is added under its own name (as the live page merged the file); one name of two embedded funds, or of two schemes of the
// file, is not used and is listed. Each such record carries `uploadedFile: true` (the provider marks it as an upload; it stays
// in the embedded pool, so the matching is unchanged); the file states no date, and none is lent to it.

import type { DayNumber, Value } from '../../model/value.ts';
import type { HoldingLookthrough } from '../../model/lookthrough.ts';
import type { SoaRecord, SoaReport } from '../../ingest/soa-lookthrough.ts';
import type { BondRecord, BondsReport } from '../../ingest/bonds.ts';
import { STATUS } from '../../model/status.ts';
import { missing } from '../value.ts';
import { nameKey } from '../match/normalize.ts';
import { bondKey } from './bond-name.ts';
import type { Block, LookthroughSources } from './provider.ts';

/** What the statement reader returned (LoadedSoa or a successful SoaRead carry both). */
export type SoaUpload = { records: Readonly<Record<string, SoaRecord>>; report: Pick<SoaReport, 'readAsFractions'> };
/** What the bonds reader returned. */
export type BondsUpload = { records: Readonly<Record<string, BondRecord>>; report?: BondsReport };

export type AddedUpload = {
  /** The scheme's name as the statement gives it. */
  scheme: string;
  block: 'EQUITY_ANALYTICS';
  /** Its key in the block: the scheme's name, or the name and UPLOAD_KEY_MARK when an embedded record has that name. */
  key: string;
  pcls: 'PMS' | 'AIF';
};
export type NotAddedUpload = { scheme: string; from: 'statement' | 'bonds'; reason: string };

export type ClientUploadsMerge = {
  sources: LookthroughSources;
  /** In the statement's order. */
  added: AddedUpload[];
  /** In the statement's order, then the bonds file's. */
  notAdded: NotAddedUpload[];
  /** W-188: the bonds file's instruments put in BONDS_UPLOAD, by their names (also their keys), in the file's order. */
  bondsAdded: string[];
  /** W-190: a vendor Debt Analytics file's schemes that replace an embedded fund's record (its key), in the file's order. */
  debtReplaced: Array<{ scheme: string; key: string }>;
  /** W-190: a vendor Debt Analytics file's schemes of no embedded name, added under their own names. */
  debtAdded: string[];
  /** D226 F4: funds the file gives in more than one row (its plans): the rows, and whether their figures differ. */
  debtChoices: Array<{ fund: string; rows: string[]; differ: boolean }>;
  /** The statement reader's report.readAsFractions, untouched. */
  readAsFractions: string[];
  /** The as-on date of the uploaded records: W-81, the day the analyst typed for the statement; W-95, else the base file's
   * latest Valuation Date, else the review's as-on date (its method says which); missing when there is none of them (the
   * statements state none). */
  asOn: Value<DayNumber>;
};

/** W-95: where the date of the uploaded statement comes from: typed by the analyst; else the latest Valuation Date of the base
 * file; else the review's as-on date (the owner's rulings of 7, 8 and 10 Dec 2026). */
export type UploadDateFrom = 'typed' | 'valuation' | 'as-on';
export type UploadDate = { day: DayNumber; from: UploadDateFrom };

/** The date when there is none: none typed, no Valuation Date in the base file and no as-on date of the review (W-95). */
export const UPLOAD_DATE_MISSING_TEXT = 'date not stated in the client statement';
/** W-81: the method of the typed date (the owner's ruling of 7 Dec 2026, "Analyst types the date"). */
export const UPLOAD_DATE_TYPED_METHOD = 'the date the analyst typed for the uploaded statement';
/** W-95: the method of the base file's latest Valuation Date, taken when the analyst typed none. */
export const UPLOAD_DATE_VALUATION_METHOD = 'the latest Valuation Date in the base file, as the analyst typed no date for the uploaded statement';
/** W-95: the method of the review's as-on date, taken when the analyst typed none and the base file gives no Valuation Date. */
export const UPLOAD_DATE_AS_ON_METHOD = 'the review\'s as-on date, as the analyst typed no date for the uploaded statement and the base file gives no Valuation Date';
const METHOD_OF: Readonly<Record<UploadDateFrom, string>> = { typed: UPLOAD_DATE_TYPED_METHOD, valuation: UPLOAD_DATE_VALUATION_METHOD, 'as-on': UPLOAD_DATE_AS_ON_METHOD };
/** W-95: the provider's method of a holding's date read from an uploaded record, by the record's `asOnFrom` (a typed date keeps
 * the provider's words of W-81). */
export const UPLOADED_RECORD_METHOD: Readonly<Record<UploadDateFrom, string>> = { typed: 'the date of the uploaded statement', valuation: UPLOAD_DATE_VALUATION_METHOD, 'as-on': UPLOAD_DATE_AS_ON_METHOD };
/** W-95: where a dated uploaded record's date came from, read from its method (never from a mark's text); null without a date. */
export function uploadDateFromOf(asOn: Value<DayNumber>): UploadDateFrom | null {
  if (asOn.kind !== 'value') return null;
  const m = asOn.prov.method;
  return m === UPLOAD_DATE_VALUATION_METHOD ? 'valuation' : m === UPLOAD_DATE_AS_ON_METHOD ? 'as-on' : 'typed';
}
/** W-95: the date the caller passes with the uploads (ui/wiring.ts ClientUploads: the day in use and its source; a day without
 * a source is the typed one, as W-81 passed it). */
export function uploadDateOf(u: { soaDate?: number | null; soaDateFrom?: UploadDateFrom }): UploadDate | null {
  return u.soaDate === undefined || u.soaDate === null ? null : { day: u.soaDate, from: u.soaDateFrom ?? 'typed' };
}
export const UPLOADED_TWICE_TEXT = 'uploaded twice: another scheme of the upload has the same name once normalised, so neither is used (names are joined only through the product-bank pins)';
export const NO_CLASS_TEXT = 'no readable class (PMS or AIF), so it is not used';
/** W-188: two instruments of the bonds file whose names are one name once normalised: neither is used. */
export const BONDS_TWICE_TEXT = 'named twice: another instrument of the file has the same name once normalised, so neither is used';
/** W-190: one fund name of two embedded records of the same plan: the vendor file's scheme is not used. */
export const DEBT_AMBIGUOUS_TEXT = 'not used: more than one fund of the embedded debt look-through has this name once normalised, so the file cannot say which it stands in for';
/** D226 F4: a row of the file for a fund another row of the same fund already serves. */
export const DEBT_SHADOWED_TEXT = 'not used: another row of the file for the same fund, with other figures, is used (the row of the same plan first, else the first row)';
export const DEBT_SAME_TEXT = 'not used: another row of the file for the same fund, with the same figures, is used';
/** D226 F3: a fund the embedded data knows as hybrid. */
export const DEBT_HYBRID_TEXT = 'not used: a hybrid fund; its look-through comes from the hybrid data';

/** D226 F4: a fund's key for the vendor Debt Analytics file: the normalised name with the plan words (Regular, Direct, Reg,
 * Dir) left out, so one scheme serves the Regular and the Direct holdings as the embedded record does. */
export function debtFundKey(s: string): string {
  const k = (nameKey(s) || s.trim().toLowerCase()).split(' ').filter((w) => !/^(reg|regular|dir|direct)$/.test(w)).join(' ');
  return k || s.trim().toLowerCase();
}
const planOf = (s: string): 'direct' | 'regular' => (/\b(dir|direct)\b/i.test(s.replace(/[^A-Za-z0-9]+/g, ' ')) ? 'direct' : 'regular');

/** Punctuation only: normalize() and pmsTok() turn it into spaces, so the key matches as the scheme's own name. */
export const UPLOAD_KEY_MARK = ' (*)';

const isClass = (x: unknown): x is 'PMS' | 'AIF' => x === 'PMS' || x === 'AIF';
const normal = (s: string): string => nameKey(s) || s.trim().toLowerCase();

/** A day the merge takes: an integer day number (engine/review.ts validDay's rule); anything else is no date. */
const dayOrNull = (d: unknown): DayNumber | null => (typeof d === 'number' && Number.isInteger(d) ? d : null);

/** The look-through sources with the client uploads beside the embedded records; the input is not changed. W-81: `asOnDay`,
 * the day the analyst typed for the statement, or null (omitted: exactly as before). W-95: or the day with its source
 * (UploadDate: the base file's latest Valuation Date or the review's as-on date when none was typed). W-188: `bondsOn`, the date of
 * the bonds file's records (never a typed one); null: none. */
export function withClientUploads(sources: LookthroughSources, soa: SoaUpload | null, bonds: BondsUpload | null, asOnDay: DayNumber | UploadDate | null = null, bondsOn: UploadDate | null = null): ClientUploadsMerge {
  const from: UploadDateFrom = asOnDay !== null && typeof asOnDay === 'object' ? asOnDay.from : 'typed';
  const day = dayOrNull(asOnDay !== null && typeof asOnDay === 'object' ? asOnDay.day : asOnDay);
  const added: AddedUpload[] = [];
  const notAdded: NotAddedUpload[] = [];
  const schemes = Object.keys(soa?.records ?? {});
  const count = new Map<string, number>();
  for (const s of schemes) count.set(normal(s), (count.get(normal(s)) ?? 0) + 1);
  const embedded: Block = sources.EQUITY_ANALYTICS ?? {};
  const merged: Record<string, unknown> = { ...embedded };
  for (const scheme of schemes) {
    const rec = soa!.records[scheme]!;
    if ((count.get(normal(scheme)) ?? 0) > 1) { notAdded.push({ scheme, from: 'statement', reason: UPLOADED_TWICE_TEXT }); continue; }
    if (!isClass(rec.pcls)) { notAdded.push({ scheme, from: 'statement', reason: NO_CLASS_TEXT }); continue; }
    let key = scheme;
    while (Object.hasOwn(merged, key)) key += UPLOAD_KEY_MARK;
    merged[key] = { ...rec, uploaded: true, pcls: rec.pcls, ...(day !== null ? { asOnDay: day, ...(from !== 'typed' ? { asOnFrom: from } : {}) } : {}) };
    added.push({ scheme, block: 'EQUITY_ANALYTICS', key, pcls: rec.pcls });
  }
  // W-190 (D221 item 5): a vendor Debt Analytics file replaces the embedded records of the funds of the same name
  const vendor = bonds?.report?.layout === 'vendor';
  const debtReplaced: ClientUploadsMerge['debtReplaced'] = [];
  const debtAdded: string[] = [];
  const debtChoices: ClientUploadsMerge['debtChoices'] = [];
  let debt: Record<string, unknown> | null = null;
  if (vendor) {
    const embeddedDebt: Block = sources.DEBT_ANALYTICS ?? {};
    // D226 F3: the funds the embedded data knows as hybrid (the hybrid analytics, the monitor's hybrid sheets)
    const hybrid = new Set<string>();
    for (const k of Object.keys(sources.HYBRID_ANALYTICS ?? {})) hybrid.add(debtFundKey(k));
    for (const [k, v] of Object.entries(sources.MF_PERF ?? {})) if ((v as { type?: unknown } | null)?.type === 'hybrid') hybrid.add(debtFundKey(k));
    // D226 F4: by fund, the plan words left out; within a fund, one record per plan, else the fund is ambiguous
    const byFund = new Map<string, string[]>();
    for (const [k, v] of Object.entries(embeddedDebt)) {
      if (isClass((v as { pcls?: unknown } | null)?.pcls)) continue; // a mutual fund's record only
      const n = debtFundKey(k);
      const list = byFund.get(n);
      if (list) list.push(k); else byFund.set(n, [k]);
    }
    const fileByFund = new Map<string, string[]>();
    for (const x of Object.keys(bonds!.records)) {
      const n = debtFundKey(x);
      if (hybrid.has(n)) { notAdded.push({ scheme: x, from: 'bonds', reason: DEBT_HYBRID_TEXT }); continue; }
      const list = fileByFund.get(n);
      if (list) list.push(x); else fileByFund.set(n, [x]);
    }
    debt = { ...embeddedDebt };
    const figures = (x: string): string => { const r = bonds!.records[x]!; return JSON.stringify([r.sector, r.rating, r.issuer]); };
    const recordOf = (x: string): Record<string, unknown> => { const { uploaded: _u, ...rec } = bonds!.records[x]!; return { ...rec, uploadedFile: true }; };
    for (const [n, file] of fileByFund) {
      const keys = byFund.get(n) ?? [];
      if (keys.length === 0) {
        for (const x of file) {
          let key = x;
          while (Object.hasOwn(debt, key)) key += UPLOAD_KEY_MARK;
          debt[key] = recordOf(x);
          debtAdded.push(key);
        }
        continue;
      }
      const plans = keys.map(planOf);
      if (new Set(plans).size < plans.length) { for (const x of file) notAdded.push({ scheme: x, from: 'bonds', reason: DEBT_AMBIGUOUS_TEXT }); continue; }
      const used = new Set<string>();
      for (const key of keys) {
        const chosen = file.find((x) => planOf(x) === planOf(key)) ?? file[0]!;
        debt[key] = recordOf(chosen);
        debtReplaced.push({ scheme: chosen, key });
        used.add(chosen);
      }
      const differ = new Set(file.map(figures)).size > 1;
      if (file.length > 1) debtChoices.push({ fund: file[0]!, rows: [...file], differ });
      for (const x of file) if (!used.has(x)) notAdded.push({ scheme: x, from: 'bonds', reason: differ ? DEBT_SHADOWED_TEXT : DEBT_SAME_TEXT });
    }
  }
  // W-188: the bonds file's instruments (the simple layout), in their own block; one normalised name twice: neither
  const instruments = vendor ? [] : Object.keys(bonds?.records ?? {});
  const bondCount = new Map<string, number>();
  const bond = (s: string): string => bondKey(s) || s.trim().toLowerCase();
  for (const s of instruments) bondCount.set(bond(s), (bondCount.get(bond(s)) ?? 0) + 1);
  const bondsDay = bondsOn !== null ? dayOrNull(bondsOn.day) : null;
  const bondsBlock: Record<string, unknown> = Object.create(null);
  const bondsAdded: string[] = [];
  for (const name of instruments) {
    if ((bondCount.get(bond(name)) ?? 0) > 1) { notAdded.push({ scheme: name, from: 'bonds', reason: BONDS_TWICE_TEXT }); continue; }
    bondsBlock[name] = { ...bonds!.records[name]!, uploaded: true, ...(bondsDay !== null ? { asOnDay: bondsDay, ...(bondsOn!.from !== 'typed' ? { asOnFrom: bondsOn!.from } : {}) } : {}) };
    bondsAdded.push(name);
  }
  return {
    sources: { ...sources, EQUITY_ANALYTICS: added.length > 0 ? merged : sources.EQUITY_ANALYTICS, ...(bondsAdded.length > 0 ? { BONDS_UPLOAD: bondsBlock } : {}),
      ...(debt !== null && debtReplaced.length + debtAdded.length > 0 ? { DEBT_ANALYTICS: debt } : {}) },
    added, notAdded, bondsAdded, debtReplaced, debtAdded, debtChoices,
    readAsFractions: [...(soa?.report.readAsFractions ?? [])],
    asOn: day !== null ? { kind: 'value', v: day, unit: 'date', prov: { sources: [], method: METHOD_OF[from] } } : missing(STATUS.NOT_AVAILABLE, UPLOAD_DATE_MISSING_TEXT),
  };
}

/** The uploaded schemes no holding of the review used, by their names in the statement, in its order. */
export function unusedUploads(merge: Pick<ClientUploadsMerge, 'added'>, lookthroughs: readonly HoldingLookthrough[]): string[] {
  const used = new Set(lookthroughs.filter((x) => x.provider === 'soa-upload').map((x) => x.sourceKey));
  return merge.added.filter((a) => !used.has(a.key)).map((a) => a.scheme);
}
