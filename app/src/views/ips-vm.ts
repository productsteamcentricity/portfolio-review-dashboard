// The IPS Profile compliance view-model (section 2; parity rows U-17, E-51; slide C-12): engine/ips.ts's actuals for one
// profile in the live page's formats (renderIPS for the screen, the "ips" slide of 08_exporters.js for the deck). The
// screen and C-12 print what this gives; nothing else formats an IPS figure.
//
// Differences from the live page, each named in the W-180 report: a missing actual is a dash with its reason (rule 2b, OD-13)
// where the live page printed "--" or a computed 0; the titles carry no en or em dash (D-029); the note says how the shares
// are measured (OD-13). CR-0024: the Single Scheme row names the line it reads and a note lists the holdings it adds.
//
// CR-0025: the bands come from the one resolved profile (engine/ips-profiles.ts resolveIps: the profile of
// data/owner/model-portfolios.json with the analyst's overrides on top). A band the analyst overwrote is marked as the
// analyst's own with the profile's band beside it; the header and the slide's title then say
// "<profile> profile, adjusted by the analyst"; the screen's note lists each change, the slide's footnote each changed band.
// Beside the table, the category allocation against the profile's model: shown only when a target is set (the profile's model
// loaded, or the analyst's own targets); else one line.

import { MISSING_MARKER } from '../config/formats.ts';
import { IPS_KEYS as IPS_KEYS_ORDER } from '../engine/ips-rows.ts';
import { IPS_PROFILES, IPS_ROWS, isArbitrageFund, ipsArbitrage, ipsDeviation, ipsUnclassed, ipsUnsplitHybrid, parseIpsRange, roundBp4, roundShare4, type IpsActual, type IpsInput, type IpsKey, type IpsSchemeLine, type IpsUnit } from '../engine/ips.ts';
import { IPS_SHARES_ROWS, ipsActualsOf } from '../engine/ips-arbitrage.ts'; // CR-0076
import { assetKeyOf } from '../engine/aggregate/allocation.ts';
import { isIncluded } from '../engine/aggregate/totals.ts';
import { bookCost, type CostChoice, type CostPlan, type ErTable } from '../engine/cost.ts';
import {
  CATEGORY_NOT_MEASURED, CATEGORY_ROWS, categoryActuals, categoryText, IPS_PARTICULARS, NO_IPS_OVERRIDES, resolveIps,
  type CategoryActuals, type CategoryId, type IpsOverrides, type ResolvedIps,
} from '../engine/ips-profiles.ts';
import { fromCrore } from '../engine/units.ts';
import { roundTo } from '../insights/language/format.ts';
import { unitHeader } from './format.ts';
import type { DisplayUnit, Review } from '../model/review.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import { PLAN_WORD } from './cost-vm.ts';

export const IPS_TITLE = 'IPS Profile Compliance';
export const IPS_COLS = ['Asset Class', 'Asset Type', 'Particulars', 'IPS Range', 'Portfolio Actual', 'Status'] as const;
export const IPS_EMPTY = 'Upload a base file to view IPS Profile compliance.';
export const WITHIN = 'Within';

export type IpsState = 'within' | 'breach' | 'none';
export type IpsRowVM = {
  key: IpsKey;
  /** The section and sub-type this row sits under (repeated on every row, as the slide prints them). */
  section: string;
  sub: string;
  particulars: string;
  /** Rows the screen's merged cells start: the section's and the sub-type's span from this row, 0 inside a span. */
  sectionSpan: number;
  subSpan: number;
  band: string;
  /** CR-0025: the profile's own band (as `band` shows it); differs from `band` only when `own`. */
  profileBand: string;
  /** The analyst overwrote this row's band for the family. */
  own: boolean;
  actual: string;
  status: string;
  state: IpsState;
  /** Why the actual is a dash; null when it is computed. */
  why: string | null;
  /** CR-0024: the Single Scheme row's Particulars in parts, so a slide can shorten the name to one line (fitParticulars). */
  scheme?: { base: string; name: string; suffix: string };
};

export type IpsVM = {
  profile: number;
  profiles: readonly string[];
  plan: CostPlan;
  /** CR-0025: the one resolved profile every figure here read (profile + the analyst's overrides). */
  resolved: ResolvedIps;
  /** "Balanced", or "Balanced profile, adjusted by the analyst". */
  label: string;
  header: string;
  rows: IpsRowVM[];
  /** CR-0027 round 2 (D268 A): the sentence printed under the table (and first on C-12's footnote); null when no hybrid
   * without a split on file is held. */
  unsplit: string | null;
  /** CR-0027 round 3 (R2-2): the second sentence under the table (and on C-12's footnote, after the first); null when no
   * holding in no asset class the IPS rows read is held. */
  unclassed: string | null;
  /** CR-0027 round 4 (the owner's rulings of 22 Dec 2026): the third sentence under the table (and on C-12's footnote, after
   * the other two), the arbitrage funds' value counted on the Debt row; null when no arbitrage fund is held. */
  arbitrage: string | null;
  /** CR-0076: arbitragePartsSentence, where the rows on the make-up of the equity leave out the cash of an arbitrage fund; absent when none is held. */
  arbitrageParts?: string;
  /** CR-0043: a hybrid fund counts here by its equity and debt parts (C-12 says so, for its shares then differ from the asset allocation's); absent when none does. */
  hybridSplit?: true;
  /** CR-0068 (D474): governmentNote, where the Single Issuer row is above its limit by government paper. */
  governmentNote?: string;
  /** CR-0068: REIT_NOTE, where the debt look-through lists a REIT or an InvIT among its issuers. */
  reitNote?: string;
  /** CR-0068: RATING_NOTE, where bonds held directly are in the issuer shares and not in the ratings. */
  ratingNote?: string;
  notes: string[];
  slide: { title: string; subtitle: string; notes: string[] };
  /** CR-0025: the category allocation against the model; null when the caller passed no holdings (the parity runs). */
  allocation: AllocationVM | null;
};

export const ALLOCATION_TITLE = 'Category allocation against the model';
export type AllocationRowVM = {
  id: CategoryId; label: string; actual: string; target: string; range: string; diffBps: string; diffMoney: string;
  state: IpsState; own: boolean; profileTarget: string; why: string | null;
};
export type AllocationVM = {
  /** False: no target is set; `line` says so and no table is shown. */
  shown: boolean;
  line: string | null;
  cols: readonly string[];
  rows: AllocationRowVM[];
  notes: string[];
};

/** The "adjusted" sentence of the screen's notes: what the analyst changed, row by row. */
export function adjustedSentence(r: ResolvedIps): string | null {
  return r.adjusted ? `${r.label}. Changed by the analyst: ${r.changes.join('; ')}.` : null;
}
/** W-220: the mark slide C-12 puts beside a band the analyst changed (superscript, as the deck's other marks), and the
 * footnote's sentence that explains it, with each such band. CR-0068: the slide's title already says "adjusted by the analyst", and
 * a changed category target is on no row of the slide, so neither is here (the screen's note and the Audit Log list every change; targetSlideSentence
 * speaks where a target is all that was changed). */
export const IPS_OWN_MARKER = 'a';
export function adjustedSlideSentence(r: ResolvedIps): string | null {
  const bands = IPS_KEYS_ORDER.map((k) => r.limits[k]).filter((x) => x.own).map((x) => `${IPS_PARTICULARS[x.key]} ${x.profileBand} to ${x.band}`);
  return bands.length > 0 ? `A band marked ${IPS_OWN_MARKER} is the analyst's own: ${bands.join('; ')}.` : null;
}
/** The longest sentence of targetSlideSentence that leaves the footnote's two lines room for the three amounts on no row and the government's line, which are never left out: a longer one is said shorter (W-320). */
const TARGET_SENTENCE_MAX = 147;
/** Slide C-12 where the analyst changed category targets and no band (review V-278): the title says "adjusted by the analyst" and no row shows what. One
 * target by its name and new value, more by their number and classes; null where a band is changed, which the mark explains, or nothing is. */
export function targetSlideSentence(r: ResolvedIps): string | null {
  const own = r.categories.filter((c) => c.own), group = (c: (typeof own)[number]): string => CATEGORY_ROWS.find((x) => x.id === c.id)!.group;
  if (own.length === 0 || IPS_KEYS_ORDER.some((k) => r.limits[k].own)) return null;
  const bareOf = (label: string): string => label.replace(/ \(.*\)$/, () => '');
  // CR-0068, review V-279: "category target" and "funds", so that no one takes it for the slide's own row "Large Cap"
  const name = (label: string): string => {
    const bare = bareOf(label), m = /^(Equity|Debt): (.*)$/.exec(bare);
    if (!m) return bare;
    return /funds|held directly/.test(m[2]!) ? m[2]! : `${m[2]} funds`;
  };
  const classes = [...new Set(own.map((c) => (group(c) === 'Other' ? 'other classes' : group(c).toLowerCase())))];
  const said = (what: string): string => `Changed by the analyst: ${what}.`;
  if (own.length > 1) return said(`${own.length} category targets (${classes.join(', ')})`);
  const { label, value } = own[0]!, full = said(`the category target for ${name(label)}, now ${categoryText(value)}`);
  // a name this long is no row of the slide, so the two words that tell them apart can go
  return full.length <= TARGET_SENTENCE_MAX ? full : said(`the target for ${bareOf(label).replace(/^(Equity|Debt): /, () => '')}, now ${categoryText(value)}`);
}

const NOT_LOADED = (name: string): string => `Model allocation not loaded for the ${name} profile: the owner's model portfolio has not been entered yet.`;

/** CR-0025 step 4: actual percent by category against the target and range, the difference in basis points and in money. */
export function buildAllocationVM(r: ResolvedIps, a: CategoryActuals, unit: DisplayUnit): AllocationVM {
  const cols = ['Category', 'Actual', 'Target', 'Range', 'Difference (bps)', `Difference ${unitHeader(unit)}`, 'Status'] as const;
  if (!r.anyTarget) return { shown: false, line: NOT_LOADED(r.name), cols, rows: [], notes: [] };
  const total = a.totalCr;
  const money = (cr: number): string => { const v = fromCrore(cr, unit); const t = Math.abs(v).toFixed(2); return v < 0 && t !== '0.00' ? `-${t}` : t; };
  const rows = r.categories.map((c): AllocationRowVM => {
    const why = CATEGORY_NOT_MEASURED[c.id] ?? (total > 0 ? null : 'the book has no market value');
    const actualPct = why === null ? (a.byRow[c.id] / total) * 100 : null;
    const v = c.value;
    const diff = actualPct !== null && v ? actualPct - v.target : null;
    const range = v && (v.min !== null || v.max !== null) ? `${v.min !== null ? `${v.min}%` : MISSING_MARKER} to ${v.max !== null ? `${v.max}%` : MISSING_MARKER}` : MISSING_MARKER;
    const hasRange = !!v && (v.min !== null || v.max !== null);
    // the IPS share rows' rule (KI-550, CR-0033): the actual at four decimals against the range, printed on the verdict's side
    const edges = { min: v?.min ?? -Infinity, max: v?.max ?? Infinity };
    const at = actualPct === null ? null : roundShare4(actualPct);
    const state: IpsState = at === null || !hasRange ? 'none' : at >= edges.min && at <= edges.max ? 'within' : 'breach';
    return {
      id: c.id, label: c.label,
      actual: actualPct === null ? MISSING_MARKER : `${shareTexts(actualPct, edges).actual}%`,
      target: v ? `${v.target}%` : MISSING_MARKER, range,
      diffBps: diff === null ? MISSING_MARKER : `${diff >= 0 ? '+' : ''}${(diff * 100).toFixed(0)}`,
      diffMoney: diff === null ? MISSING_MARKER : money((diff / 100) * total),
      state, own: c.own, profileTarget: categoryText(c.profileValue), why,
    };
  });
  const notes: string[] = [];
  if (!r.profileAllocationLoaded) notes.push(`${NOT_LOADED(r.name)} The targets shown are the analyst's own.`);
  const sum = r.categories.reduce((s, c) => s + (c.value?.target ?? 0), 0);
  if (Math.abs(sum - 100) > 0.005) notes.push(`The targets add to ${Number(sum.toFixed(2))}%, not 100%.`);
  for (const u of a.unplaced) notes.push(`In no category row: ${u.count} ${u.count === 1 ? 'holding' : 'holdings'} (${money(u.cr)} ${unitHeader(unit).replace(/[()]/g, '')}), ${u.why}.`);
  notes.push('Actual is each category\'s market value over the book\'s; the difference is actual less target, in basis points and in money. Status: Within when the actual is inside the range; a row with no range has no status.');
  return { shown: true, line: null, cols, rows, notes };
}

/** The status word of an allocation row. */
export const allocationStatus = (r: AllocationRowVM): string => (r.state === 'within' ? WITHIN : r.state === 'breach' ? 'Outside range' : MISSING_MARKER);

/** The live fmtActual. W-251 (KI-546, with KI-539's rule): the cost row beside its band prints on the side its verdict takes
 * (ipsDeviation: the cost at four decimals of a basis point against the ceiling, D273): whole basis points, or, when the whole
 * figure would sit on the ceiling while the cost is above it, the first of one to four decimals that prints it above (75.2
 * against Max 75 bps: "75.2 bps"; at four decimals it is above by the verdict's own rule). Without a band, whole basis points. */
export function ipsActualText(v: number, unit: IpsUnit, band?: string): string {
  if (unit === 'yrs') return `${v.toFixed(2)} yrs`;
  if (unit === 'bps') return `${costBeside(v * 10000, band === undefined ? null : parseIpsRange(band))} bps`;
  const r = band === undefined ? null : parseIpsRange(band);
  return `${r === null ? (v * 100).toFixed(2) : shareTexts(v * 100, r).actual}%`;
}
/** KI-550 (CR-0033): a share row's figure and its distance beyond the band, in percent, printed by one rule: two decimals; for a
 * share outside its band (ipsDeviation) whose distance would then print as nil, or whose figure would not print beyond the edge
 * (60.004 against 0-60%), both at four, from the four-decimal figure the verdict takes ("60.0040%", "+0.0040%"). The current
 * page's getIPSData ipsShareTexts is the same. */
function shareTexts(x: number, r: { min: number; max: number }): { actual: string; distance: string } {
  const at = roundShare4(x), side = at > r.max ? 1 : at < r.min ? -1 : 0;
  const edge = side < 0 ? r.min : r.max;
  const actual = x.toFixed(2), distance = (x - edge).toFixed(2);
  // inside a band whose edge has three or four decimals (an analyst's own), a figure two decimals would print beyond it prints at four
  if (side === 0) return { actual: Number(actual) > r.max || Number(actual) < r.min ? at.toFixed(4) : actual, distance };
  if (Number(distance) !== 0 && (Number(actual) - edge) * side > 0) return { actual, distance };
  return { actual: at.toFixed(4), distance: roundTo(at - edge, 4).toFixed(4) };
}
function costBeside(x: number, r: { min: number; max: number } | null): string {
  const whole = x.toFixed(0);
  if (r === null || !(roundBp4(x, r.max) > r.max) || Number(whole) > r.max) return whole;
  for (let dp = 1; dp <= 3; dp++) if (roundTo(x, dp) > r.max) return roundTo(x, dp).toFixed(dp);
  return roundBp4(x, r.max).toFixed(4);
}
/** W-251 (KI-539's rule): a distance beyond the band never prints as nil: two decimals, or the first of three or four that is
 * not nil (75.0001 against Max 75 bps: "+0.0001 bps"). The distance is from the cost at four decimals (ipsDeviation), so it is
 * at least 0.0001 and four decimals always show it. */
function distanceText(d: number): string {
  const two = d.toFixed(2);
  if (Number(two) !== 0) return two;
  if (roundTo(d, 3) !== 0) return roundTo(d, 3).toFixed(3);
  return roundTo(d, 4).toFixed(4);
}

/** The live getDeviation as the tab shows it: "Within", or the signed value beyond the band; null without a band. */
export function ipsStatusText(v: number, band: string, unit: IpsUnit): string | null {
  const d = ipsDeviation(v, band, unit);
  if (d === null) return null;
  if (d === 0) return WITHIN;
  const sfx = unit === 'yrs' ? ' yrs' : unit === 'bps' ? ' bps' : '%';
  return `${d >= 0 ? '+' : ''}${unit === 'bps' ? distanceText(d) : unit === 'pct' ? shareTexts(v * 100, parseIpsRange(band)!).distance : d.toFixed(2)}${sfx}`;
}

function spans(): Array<{ sec: number; sub: number }> {
  const out = IPS_ROWS.map(() => ({ sec: 0, sub: 0 }));
  let sec = -1, sub = -1;
  IPS_ROWS.forEach((r, i) => {
    if (r[0] !== null) sec = i;
    if (r[0] !== null || r[1] !== null) sub = i;
    out[sec]!.sec++;
    out[sub]!.sub++;
  });
  return out;
}

const share = (v: number): string => `${(v * 100).toFixed(2)}%`;

/** CR-0024: the Single Scheme row's particulars name the line it reads, and how many holdings it adds. */
export function schemeParticulars(base: string, l: IpsSchemeLine | undefined): string {
  if (!l) return base;
  return `${base}: ${l.name}${schemeSuffix(l)}`;
}
const schemeSuffix = (l: IpsSchemeLine): string => (l.holdings.length > 1 ? ` (${l.holdings.length} holdings)` : '');

/** CR-0024 round 2: the Particulars on one line of a slide: the whole text when it fits, else the scheme's name cut after its
 * last whole word that fits, with "..." (the count of holdings kept); the screen and the notes keep the whole name. The live
 * page's slide applies the same rule with its own measure. */
export function fitParticulars(p: { base: string; name: string; suffix: string }, fits: (text: string) => boolean): string {
  const whole = `${p.base}: ${p.name}${p.suffix}`;
  if (fits(whole)) return whole;
  const words = p.name.split(' ');
  for (let n = words.length - 1; n >= 1; n--) {
    const t = `${p.base}: ${words.slice(0, n).join(' ')}...${p.suffix}`;
    if (fits(t)) return t;
  }
  for (let n = p.name.length - 1; n >= 1; n--) {
    const t = `${p.base}: ${p.name.slice(0, n)}...${p.suffix}`;
    if (fits(t)) return t;
  }
  return `${p.base}${p.suffix}`;
}

/** CR-0024: the evidence of the Single Scheme row: the line, its share and the holdings added; null without a line. */
export function schemeEvidence(a: IpsActual): string | null {
  if (a.v === null || !a.line) return null;
  const l = a.line;
  const who = (h: IpsSchemeLine['holdings'][number]): string => `${h.name}${h.client ? ` (${h.client})` : ''} ${share(h.cmv / l.cmv * a.v)}`;
  const parts = l.holdings.length > 1 ? `, ${l.holdings.length} holdings added together: ${l.holdings.map(who).join('; ')}` : ', one holding';
  return `Single Scheme exposure: ${l.name}, ${share(a.v)} of the book${parts}. ${SCHEME_RULE}`;
}
export const SCHEME_RULE = 'A scheme is one line whatever its plan, option, folio or holder; a PMS strategy or an AIF is one line by its record; a fund not identified joins the line its name gives; a share, a bond, a deposit, a REIT or InvIT is no scheme and is not on this row.';

/** CR-0027 round 2 (D268 A): the sentence under the table and on C-12 when a hybrid with no split on file is on no row; the
 * live page's getIPSData prints the same words. */
export function unsplitSentence(u: { cr: number; share: number } | null): string | null {
  return u && u.cr > 0 ? `Hybrid funds with no equity and debt split on file: Rs ${u.cr.toFixed(2)} Cr (${(u.share * 100).toFixed(2)}% of the portfolio), on no row.` : null;
}
/** CR-0027 round 3 (R2-2): the second sentence, when holdings in no asset class the IPS rows read are held; the live page's
 * getIPSData prints the same words. */
export function unclassedSentence(u: { cr: number; share: number } | null): string | null {
  return u && u.cr !== 0 ? `Holdings with no asset class for the IPS rows: Rs ${u.cr.toFixed(2)} Cr (${(u.share * 100).toFixed(2)}% of the portfolio), on no row.` : null;
}

/** CR-0027 round 4 (the owner's rulings of 22 Dec 2026): the third sentence, when arbitrage funds are held: their value the
 * Debt row counts (the whole of each fund but the unhedged equity its portfolio data states); the live page's getIPSData
 * prints the same words. */
export function arbitrageSentence(u: { cr: number; share: number } | null): string | null {
  return u && u.cr !== 0 ? `Arbitrage funds counted as debt for these rows: Rs ${u.cr.toFixed(2)} Cr (${(u.share * 100).toFixed(2)}% of the portfolio).` : null;
}
/** CR-0076 (D528): the five rows on a size, a sector or a stock are measured on the shares held (engine/ips-arbitrage.ts); Equity Analytics prints its
 * shares with the cash of such a fund as a line inside the hundred, so the two differ, and the table says why: after the sentence above. */
export const IPS_ARBITRAGE_PARTS = 'Market caps, sectors and stocks are measured here on the shares alone, without the cash of arbitrage funds.';
/** The same, with the reason of those rows where nothing but that cash is left, so that they have no figure. */
export function arbitragePartsSentence(rows: ReadonlyArray<Pick<IpsRowVM, 'key' | 'why'>>): string {
  const why = rows.filter((r) => IPS_SHARES_ROWS.includes(r.key)).map((r) => r.why);
  return why[0] && why.every((x) => x === why[0]) ? `${IPS_ARBITRAGE_PARTS} ${why[0][0]!.toUpperCase()}${why[0].slice(1)}.` : IPS_ARBITRAGE_PARTS;
}

/** W-243 (release/batch-4): CR-0027's two sentences (unsplit, unclassed) and CR-0025's analyst's values and category allocation.
 * CR-0027 round 4: the arbitrage sentence, last. */
export function buildIpsVM(actuals: Readonly<Record<IpsKey, IpsActual>>, profile: number, plan: CostPlan, unsplit: { cr: number; share: number } | null = null,
  unclassed: { cr: number; share: number } | null = null, overrides: IpsOverrides = NO_IPS_OVERRIDES, allocation: AllocationVM | null = null,
  arbitrage: { cr: number; share: number } | null = null): IpsVM {
  const resolved = resolveIps(profile, overrides);
  const p = resolved.index;
  const name = IPS_PROFILES[p]!;
  const label = resolved.label;
  const nil = (b: string): string => (b === '0%' ? 'Nil' : b);
  const sp = spans();
  let section = '', sub = '';
  const rows = IPS_ROWS.map((r, i): IpsRowVM => {
    if (r[0] !== null) section = r[0];
    if (r[0] !== null || r[1] !== null) sub = r[1] ?? '';
    const lim = resolved.limits[r[4]];
    const bandRaw = lim.band;
    const a = actuals[r[4]];
    const status = a.v === null ? null : ipsStatusText(a.v, bandRaw, r[5]);
    return {
      key: r[4], section, sub, particulars: r[4] === 'snScheme' && a.v !== null ? schemeParticulars(r[2], a.line) : r[2], sectionSpan: sp[i]!.sec, subSpan: sp[i]!.sub,
      band: nil(bandRaw), profileBand: nil(lim.profileBand), own: lim.own,
      actual: a.v === null ? MISSING_MARKER : ipsActualText(a.v, r[5], bandRaw),
      status: status ?? MISSING_MARKER,
      state: status === null ? 'none' : status === WITHIN ? 'within' : 'breach',
      why: a.why,
      ...(r[4] === 'snScheme' && a.v !== null && a.line ? { scheme: { base: r[2], name: a.line.name, suffix: schemeSuffix(a.line) } } : {}),
    };
  });
  const dashes = rows.filter((r) => r.why !== null).map((r) => `${r.particulars}: not computed (${r.why}).`);
  const adj = adjustedSentence(resolved);
  const adjSlide = adjustedSlideSentence(resolved);
  const scheme = schemeEvidence(actuals.snScheme);
  const evidence = scheme === null ? [] : [scheme];
  const basis = `Equity and Debt are each class's market value plus the hybrid schemes' equity and debt sleeves, over the book's market value. The Portfolio Cost row is the whole book's weighted cost (each fund at the plan it is held in). Modified duration counts the debt funds and the debt part of hybrid funds.`;
  const unsplitText = unsplitSentence(unsplit);
  const unclassedText = unclassedSentence(unclassed);
  const arbitrageText = arbitrageSentence(arbitrage);
  const stated = [unsplitText, unclassedText, arbitrageText].filter((x): x is string => x !== null);
  return {
    profile: p, profiles: IPS_PROFILES, plan, resolved, label, allocation,
    header: `PARTICULARS FOR IPS NORM: ${label.toUpperCase()} (MIN TO MAX ALLOCATION RANGE)`,
    rows,
    unsplit: unsplitText,
    unclassed: unclassedText,
    arbitrage: arbitrageText,
    notes: [
      ...(adj ? [adj] : []),
      'IPS norms per Centricity IPS Profiles. Ranges show the Min to Max band for the selected profile. Portfolio Actual sourced from the uploaded base file: equity mcap / single sector / single stock from Equity Analytics; single issuer & ratings from Debt Analytics (model groups AA & below incl. BBB); closed-ended from the Liquidity chart. "Within" = inside IPS range; a signed value shows the breach beyond the band.',
      basis,
      ...evidence,
      ...dashes,
    ],
    slide: {
      title: `IPS profile compliance: ${label}`,
      subtitle: `Profile: ${label}   |   Range = Min to Max band for the selected profile. Portfolio Actual from the portfolio file; closed-ended from Liquidity; single issuer / sector / stock from Analytics. "Within" = inside IPS range.`,
      // CR-0024: after the dashes, so the slide's footnote keeps the reasons it showed; the row names the scheme
      // W-243: CR-0027's two sentences first (D268 A: ahead of the other notes), then CR-0025's adjusted-profile sentence
      // CR-0027 round 4: the arbitrage sentence after the other two
      notes: [...stated, ...(adjSlide ? [adjSlide] : []), basis, ...dashes, ...evidence],
    },
  };
}

/** CR-0043: the sentence of a slide whose equity and debt shares count hybrid funds by their parts, beside an asset allocation slide that has them as Hybrid. */
export const HYBRID_SPLIT_NOTE = 'Hybrid funds are split here into their equity and debt parts, so the shares differ from the asset allocation slide.';
/** CR-0068: the REITs/InvITs row is the holdings of that class (D268 A). What a debt fund holds in one, units or bonds, is in the debt, so the
 * table can say 0.00% where Debt Analytics lists a REIT: both are right, on two bases. */
export const REIT_NOTE = 'A REIT or an InvIT held by a fund counts with the fund.';
/** A REIT or an InvIT by its name, as the vendor writes its issuers ("... REIT", "... InvIT Fund", "... Infra Trust"); a securitisation trust is none. */
const REIT_NAME = /\breits?\b|\binvits?\b|\b(?:realty|highways|infra(?:structure)?(?:\s+investment)?)\s+trust\b/i;
export const namesReit = (issuer: string): boolean => REIT_NAME.test(issuer);
/** CR-0068: the rating rows and the Single Issuer row are on two bases where a bond is held directly (CR-0040, item 4). */
export const RATING_NOTE = 'The credit ratings leave out the bonds held directly that have no rating on file.';
/** CR-0068 (D474): government paper counts toward the limit for one issuer (the owner's ruling of 27 Dec 2026, KI-577), so it can be the breach of the
 * Single Issuer row; the words stand where the breach does. Only where the row's own figure is the government's: beside a company's they would excuse it.
 * D496: the source gives the state loans a fund holds under "Government of India", so the line names the paper, not one issuer; a state loan held
 * directly is an issuer of its own, not in that share (KI-592); Treasury Bills are a line of their own (KI-577). No word of a rule: the deck prints
 * none (tests/helpers/deck-engine-text-scan.ts). */
const GOVERNMENT_PAPER: Readonly<Record<string, string>> = { 'Government of India': "government paper, funds' state loans included", 'Treasury Bills': 'government paper' };
export const governmentNote = (issuer: string): string | null => (Object.hasOwn(GOVERNMENT_PAPER, issuer)
  ? `The Single Issuer is ${GOVERNMENT_PAPER[issuer]}: a limit to note, not the credit risk of a company.` : null);
/** Whether a hybrid fund is counted by its parts: its portfolio is on file, and it is no arbitrage fund (which counts as debt). */
const splitsHybrid = (inp: IpsInput): boolean => inp.holdings.filter(isIncluded).some((h) => {
  const lt = inp.lookthroughs?.get(h.id);
  return assetKeyOf(h) === 'Hybrid' && !isArbitrageFund(h.categoryLabel, h.instrumentName) && !!lt && (!!lt.equity || !!lt.debt);
});

/** The screen's and C-12's view-model of a review: the family's look-through and the whole book's cost for the plan chosen
 * (the distributor of section 9 does not apply: the live row read the full-book cost). */
export function ipsVMOf(inp: { review: Pick<Review, 'holdings' | 'totals' | 'assets' | 'liquidity'> & { displayUnit?: DisplayUnit }; lookthrough: ReviewLookthrough | null; choice: CostChoice; erTable: ErTable | null; profile: number; overrides?: IpsOverrides }): IpsVM {
  const family = inp.lookthrough?.scopes.find((s) => s.basis.scope.kind === 'family') ?? null;
  const cost = bookCost(inp.review.holdings, inp.choice, inp.erTable);
  const ips: IpsInput = {
    holdings: inp.review.holdings, totals: inp.review.totals, assets: inp.review.assets, liquidity: inp.review.liquidity, family,
    lookthroughs: inp.lookthrough ? new Map(inp.lookthrough.holdings.map((x) => [x.holdingId, x])) : null, cost,
  };
  const overrides = inp.overrides ?? NO_IPS_OVERRIDES;
  const allocation = buildAllocationVM(resolveIps(inp.profile, overrides), categoryActuals(inp.review.holdings, inp.review.totals), inp.review.displayUnit ?? 'crore');
  const actuals = ipsActualsOf(ips), one = actuals.snIssuer.v;
  const vm = buildIpsVM(actuals, inp.profile, inp.choice.plan, ipsUnsplitHybrid(ips), ipsUnclassed(ips), overrides, allocation, ipsArbitrage(ips));
  if (family?.arbitrage?.asHeld) vm.arbitrageParts = arbitragePartsSentence(vm.rows); // CR-0076
  const out: IpsVM = splitsHybrid(ips) ? { ...vm, hybridSplit: true } : vm;
  const issuers = (family?.debt.issuers.lines ?? []).filter((l) => l.kind === 'component');
  const above = one !== null && one * 100 > out.resolved.limits.snIssuer.max && out.rows.some((r) => r.key === 'snIssuer' && r.state === 'breach');
  const largest = above ? issuers.find((l) => l.pct.kind === 'value' && l.pct.v / 100 === one) : undefined; // the line the row reads: the first with its share
  const government = largest ? governmentNote(largest.label) : null;
  if (government !== null) out.governmentNote = government;
  if (family && family.debt.issuerBase.directBonds.holdingIds.length > 0) out.ratingNote = RATING_NOTE;
  if (issuers.some((l) => namesReit(l.label))) out.reitNote = REIT_NOTE;
  out.notes = [...out.notes, ...[out.governmentNote, out.ratingNote, out.reitNote].filter((x): x is string => x !== undefined)];
  return out;
}
