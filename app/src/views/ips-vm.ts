// The IPS Profile compliance view-model (section 2; parity rows U-17, E-51; slide C-12): engine/ips.ts's actuals for one
// profile in the live page's formats (renderIPS for the screen, the "ips" slide of 08_exporters.js for the deck). The
// screen and C-12 print what this gives; nothing else formats an IPS figure.
//
// Differences from the live page, each named in the W-180 report: a missing actual is a dash with its reason (rule 2b, OD-13)
// where the live page printed "--" or a computed 0; the titles carry no en or em dash (D-029); the note says how the shares
// are measured (OD-13). CR-0024: the Single Scheme row names the line it reads and a note lists the holdings it adds.

import { MISSING_MARKER } from '../config/formats.ts';
import { IPS_PROFILES, IPS_ROWS, ipsActuals, ipsDeviation, ipsUnclassed, ipsUnsplitHybrid, type IpsActual, type IpsInput, type IpsKey, type IpsSchemeLine, type IpsUnit } from '../engine/ips.ts';
import { portfolioCost, type CostChoice, type CostPlan, type ErTable } from '../engine/cost.ts';
import type { Review } from '../model/review.ts';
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
  header: string;
  rows: IpsRowVM[];
  /** CR-0027 round 2 (D268 A): the sentence printed under the table (and first on C-12's footnote); null when no hybrid
   * without a split on file is held. */
  unsplit: string | null;
  /** CR-0027 round 3 (R2-2): the second sentence under the table (and on C-12's footnote, after the first); null when no
   * holding in no asset class the IPS rows read is held. */
  unclassed: string | null;
  notes: string[];
  slide: { title: string; subtitle: string; notes: string[] };
};

/** The live fmtActual. */
export function ipsActualText(v: number, unit: IpsUnit): string {
  if (unit === 'yrs') return `${v.toFixed(2)} yrs`;
  if (unit === 'bps') return `${(v * 10000).toFixed(0)} bps`;
  return `${(v * 100).toFixed(2)}%`;
}

/** The live getDeviation as the tab shows it: "Within", or the signed value beyond the band; null without a band. */
export function ipsStatusText(v: number, band: string, unit: IpsUnit): string | null {
  const d = ipsDeviation(v, band, unit);
  if (d === null) return null;
  if (d === 0) return WITHIN;
  const sfx = unit === 'yrs' ? ' yrs' : unit === 'bps' ? ' bps' : '%';
  return `${d >= 0 ? '+' : ''}${d.toFixed(2)}${sfx}`;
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

export function buildIpsVM(actuals: Readonly<Record<IpsKey, IpsActual>>, profile: number, plan: CostPlan, unsplit: { cr: number; share: number } | null = null,
  unclassed: { cr: number; share: number } | null = null): IpsVM {
  const p = profile >= 0 && profile < IPS_PROFILES.length ? profile : 2;
  const name = IPS_PROFILES[p]!;
  const sp = spans();
  let section = '', sub = '';
  const rows = IPS_ROWS.map((r, i): IpsRowVM => {
    if (r[0] !== null) section = r[0];
    if (r[0] !== null || r[1] !== null) sub = r[1] ?? '';
    const bandRaw = r[3][p]!;
    const a = actuals[r[4]];
    const status = a.v === null ? null : ipsStatusText(a.v, bandRaw, r[5]);
    return {
      key: r[4], section, sub, particulars: r[4] === 'snScheme' && a.v !== null ? schemeParticulars(r[2], a.line) : r[2], sectionSpan: sp[i]!.sec, subSpan: sp[i]!.sub,
      band: bandRaw === '0%' ? 'Nil' : bandRaw,
      actual: a.v === null ? MISSING_MARKER : ipsActualText(a.v, r[5]),
      status: status ?? MISSING_MARKER,
      state: status === null ? 'none' : status === WITHIN ? 'within' : 'breach',
      why: a.why,
      ...(r[4] === 'snScheme' && a.v !== null && a.line ? { scheme: { base: r[2], name: a.line.name, suffix: schemeSuffix(a.line) } } : {}),
    };
  });
  const dashes = rows.filter((r) => r.why !== null).map((r) => `${r.particulars}: not computed (${r.why}).`);
  const scheme = schemeEvidence(actuals.snScheme);
  const evidence = scheme === null ? [] : [scheme];
  const basis = `Equity and Debt are each class's market value plus the hybrid schemes' equity and debt sleeves, over the book's market value. The Portfolio Cost row is the whole book's weighted cost on the ${PLAN_WORD[plan]} plan.`;
  const unsplitText = unsplitSentence(unsplit);
  const unclassedText = unclassedSentence(unclassed);
  return {
    profile: p, profiles: IPS_PROFILES, plan,
    header: `PARTICULARS FOR IPS NORM: ${name.toUpperCase()} (MIN TO MAX ALLOCATION RANGE)`,
    rows,
    unsplit: unsplitText,
    unclassed: unclassedText,
    notes: [
      'IPS norms per Centricity IPS Profiles. Ranges show the Min to Max band for the selected profile. Portfolio Actual sourced from the uploaded base file: equity mcap / single sector / single stock from Equity Analytics; single issuer & ratings from Debt Analytics (model groups AA & below incl. BBB); closed-ended from the Liquidity chart. "Within" = inside IPS range; a signed value shows the breach beyond the band.',
      basis,
      ...evidence,
      ...dashes,
    ],
    slide: {
      title: `IPS profile compliance: ${name}`,
      subtitle: `Profile: ${name}   |   Range = Min to Max band for the selected profile. Portfolio Actual from the portfolio file; closed-ended from Liquidity; single issuer / sector / stock from Analytics. "Within" = inside IPS range.`,
      // CR-0024: after the dashes, so the slide's footnote keeps the reasons it showed; the row names the scheme
      notes: [...(unsplitText === null ? [] : [unsplitText]), ...(unclassedText === null ? [] : [unclassedText]), basis, ...dashes, ...evidence],
    },
  };
}

/** The screen's and C-12's view-model of a review: the family's look-through and the whole book's cost for the plan chosen
 * (the distributor of section 9 does not apply: the live row read the full-book cost). */
export function ipsVMOf(inp: { review: Pick<Review, 'holdings' | 'totals' | 'assets' | 'liquidity'>; lookthrough: ReviewLookthrough | null; choice: CostChoice; erTable: ErTable | null; profile: number }): IpsVM {
  const family = inp.lookthrough?.scopes.find((s) => s.basis.scope.kind === 'family') ?? null;
  const cost = portfolioCost(inp.review.holdings, { ...inp.choice, distributor: null }, inp.erTable);
  const ips: IpsInput = {
    holdings: inp.review.holdings, totals: inp.review.totals, assets: inp.review.assets, liquidity: inp.review.liquidity, family,
    lookthroughs: inp.lookthrough ? new Map(inp.lookthrough.holdings.map((x) => [x.holdingId, x])) : null, cost,
  };
  return buildIpsVM(ipsActuals(ips), inp.profile, inp.choice.plan, ipsUnsplitHybrid(ips), ipsUnclassed(ips));
}
