// W-176: section 7, Taxation: the view-model of the screen (ui/sections/s7-taxation.tsx) and of the slides C-34 to C-38
// (exports/pptx/components/C-34-taxation.ts). A port of the live renderTaxation (index.html, 11_app_ui.js) over the new
// engine's one call (engine/tax/review-tax.ts reviewTax: lots, roll-ups and harvest), from the IRR file accepted in
// section 1. Same rows, same figures, same words as the live tab, with the corrections the ledger records
// (tests/parity/tax-ledger.json): no default slab rate (PD-07) and no exemption assumed unused (Q-52), a gain not known is a
// dash or a PARTIAL marker (KI-007, never 0). Nothing here computes a tax figure: every money value is the engine's, in
// rupees, shown in the review's display unit. The figure is called indicative, as on the live page.

import type { Review } from '../model/review.ts';
import type { Holding } from '../model/holding.ts';
import type { ClassifyContext } from '../engine/tax/classify.ts';
import { domBlockText, readBlock, type BlockText } from '../data/refdata.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { ClientId } from '../model/ids.ts';
import type { DayNumber, Provenance, Value } from '../model/value.ts';
import type { TaxInputs } from '../model/tax.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from '../engine/value.ts';
import { formatDay } from '../engine/dates.ts';
import { reviewTax, type ReviewTax, type ReviewTaxStatement } from '../engine/tax/review-tax.ts';
import { emptyTaxInputs } from '../engine/tax/realised.ts';
import { financialYearOf } from '../engine/tax/rules.ts';
import { gainValue, type ClassPool, type GainTotal, type HoldingsTaxSummary, type RollupGroup } from '../engine/tax/holdings-rollup.ts';
import type { TaxPositionRecord } from '../engine/tax/lots.ts';
import type { I21Leg, I21Row } from '../engine/tax/classify.ts';
import { SLAB_MAX_PCT_HARVEST, type FamilyHarvest, type HarvestCandidate, type HarvestLocal, type HarvestPool } from '../engine/tax/harvest.ts';
import type { CgImport } from '../ingest/capital-gains.ts';
import type { SourceFileId } from '../model/ids.ts';
import { clientsOfYear, reportYearOf } from '../engine/tax/report-year.ts';
import { checkSales, shortInReport } from '../engine/tax/sales-check.ts';
import { listText } from './cg-slot.ts';
import type { Figure } from './overview-vm.ts';
import { displayMoney, unitHeader } from './format.ts';

/** The analyst's harvest assumptions by client key (the scope is the review's own, state.scopeKey). */
export type TaxChoice = {
  /** Slab rate (percent) by client key; absent: the default, TAX_DEFAULT_SLAB (D204). */
  slab: Readonly<Record<string, number>>;
  /** The Sec 198 exemption already used this tax year (rupees) by client key; absent: the default, 0 (D204). */
  used: Readonly<Record<string, number>>;
  /** D469 (CR-0066): the surcharge rate of the person for the tax year (percent) by client key, read by the tax of the rebalancing
   * plan alone (views/plan-tax-vm.ts); absent: the surcharge follows the plan's own gains. No figure of this tab reads it. */
  surcharge?: Readonly<Record<string, number>>;
  /** CR-0069: the rates typed for the tax on the gains of the capital gains report, by person and year (ratesKey). */
  report?: Readonly<Record<string, ReportRates>>;
};
/** CR-0069: one person's rates for one financial year of the capital gains report, as typed; null: not typed, and nothing
 * stands in for it (no default). The slab rate of the review's own year is the one of the harvest (`TaxChoice.slab`). A
 * person who is not one investor of the review alone is known by the report's own key and file (`clientId` null). */
export type ReportRates = {
  clientId: ClientId | null; personKey: string; personSource: SourceFileId | null; fy: number;
  slab: number | null; surcharge: number | null; regime: 'old' | 'new' | null;
};
export const NO_TAX: TaxChoice = Object.freeze({ slab: Object.freeze({}), used: Object.freeze({}) });
/** D204 (17 Dec 2026, the Moderator under the owner's delegation; he can overturn it): the harvest starts as on the live
 * page, slab rate 30% and exemption already used Rs 0, each marked "(default)" until the analyst types. The store gives
 * them to the engine; the engine's own rule (no default, PD-07) is unchanged. */
export const TAX_DEFAULT_SLAB = 30;
export const TAX_DEFAULT_USED = 0;
export const TAX_ADVISER = 'Taxation is drawn for the family or for one client, not for an adviser';
export const TAX_NO_CLIENT = 'No Taxation figure for this client';

/** The live taxClassify's reference facts: the AIF_PERF category of the matched AIF and the STOCK_RET ISIN of a matched
 * share, by the holding's matched vendor key (the matcher's, as section 5 reads them). */
/** W-190: `aifUploaded`, the AIF sheet of an uploaded PMS/AIF performance file, stands in for the embedded AIF_PERF. */
export type AifTable = Readonly<Record<string, { category?: unknown }>>;
export function taxClassifyContext(text: BlockText = domBlockText, aifUploaded: AifTable | null = null): (h: Holding) => Omit<ClassifyContext, 'refDay'> {
  const aif = aifUploaded ?? readBlock('AIF_PERF', text) as AifTable | null;
  const stock = readBlock('STOCK_RET', text) as Readonly<Record<string, { isin?: unknown }>> | null;
  return (h) => {
    const k = h.instrument?.vendorKey;
    if (k === undefined) return {};
    const a = h.instrument?.productClass === 'AIF' ? aif?.[k] : undefined;
    const st = h.instrument?.productClass === 'EQUITY' ? stock?.[k] : undefined;
    return {
      ...(a && typeof a.category === 'string' ? { aifEntry: { key: k, category: a.category } } : {}),
      ...(st && typeof st.isin === 'string' && st.isin ? { stockIsin: st.isin } : {}),
    };
  };
}

/** The key of a client of the tax roll-up ("unnamed" for the holdings without a client label, one person, PD-44). */
/** What every reader is told of lots bought before 1 Feb 2018 (the tax tab, its slides, and the plan's tax: CR-0063): one text. */
export const TAX_GRANDFATHER_NOTE = 'Lots bought before 1 Feb 2018 are measured on actual cost; the 31 Jan 2018 grandfathered cost is not applied, so long-term gains and tax on those lots may be overstated.';

export const clientKeyOf = (id: ClientId | null): string => (id === null ? 'unnamed' : `client:${id}`);

const PROV: Provenance = { sources: [], method: 'section 7, taxation (engine/tax/review-tax.ts)' };
const CR = 1e7;

/** The as-on day the tax runs to and where it came from (the live taxRefDate): the base file's latest valuation date, else
 * the review's as-on date. */
export function taxAsOnOf(review: Review, valuationDay: DayNumber | null, irrDay: DayNumber | null = null): { day: DayNumber; source: 'base' | 'portfolio' | 'irr'; portfolio: DayNumber | null; irr: DayNumber | null } | null {
  const p = review.asOn.kind === 'value' ? review.asOn.v : null;
  if (valuationDay !== null) return { day: valuationDay, source: 'base', portfolio: p, irr: irrDay };
  if (p !== null) return { day: p, source: 'portfolio', portfolio: p, irr: irrDay };
  return irrDay !== null ? { day: irrDay, source: 'irr', portfolio: null, irr: irrDay } : null;
}

/** The engine's inputs from the analyst's choices, for the as-on tax year: client-id entries only (no statement here).
 * CR-0069: `fromReport`, the exemption already used as the capital gains report gives it, stands where none is typed; where
 * the report cannot say it, none is given and the engine applies no exemption. */
export function taxInputsOf(choice: TaxChoice, review: Review, asOn: DayNumber, fromReport: ExemptionFromReport = NO_REPORT): TaxInputs {
  const fy = financialYearOf(asOn);
  const inputs = emptyTaxInputs();
  for (const c of review.clients) {
    const k = clientKeyOf(c.id);
    const slab = choice.slab[k] ?? TAX_DEFAULT_SLAB;
    if (Number.isFinite(slab)) {
      inputs.personYear.push({ clientId: c.id, fy, slabPct: slab, surchargePct: null, regime: null, assesseeMark: null, personKey: c.id, personSource: null });
    }
    const r = fromReport.get(k);
    const used = r ? r.used : choice.used[k] ?? TAX_DEFAULT_USED;
    if (used !== null && Number.isFinite(used) && used >= 0) inputs.exemptionUsed.push({ clientId: c.id, fy, amount: used === 0 ? 'unused-confirmed' : used });
  }
  return inputs;
}

// ---------------------------------------------------------------------------------------------------------------
// CR-0069: the capital gains report beside the holdings

export const FROM_REPORT = 'from the capital gains report';
/** The exemption already used by client key, for the clients with no typed entry and a sale of this tax year in the report, or
 * one that it leaves out: the rupees used, or why the report cannot say it. */
export type ExemptionFromReport = ReadonlyMap<string, { used: number | null; why: string | null }>;
const NO_REPORT: ExemptionFromReport = new Map();

/** Where a person's rates are kept: one investor of the review by the client key, any other person by the report's own key
 * and file, so that a rate never passes to another person of another file. */
export const ratesKey = (r: Pick<ReportRates, 'clientId' | 'personKey' | 'personSource' | 'fy'>): string =>
  `${r.clientId !== null ? clientKeyOf(r.clientId) : `${r.personKey}@${r.personSource ?? ''}`}|${r.fy}`;

/** The rates of a person and year as typed so far: the slab rate of one investor in the review's own year is the harvest's. */
export function ratesOf(choice: TaxChoice, who: Pick<ReportRates, 'clientId' | 'personKey' | 'personSource' | 'fy'>, own: boolean): ReportRates {
  const typed = choice.report?.[ratesKey(who)];
  return {
    clientId: who.clientId, personKey: who.personKey, personSource: who.personSource, fy: who.fy,
    slab: own && who.clientId !== null ? choice.slab[clientKeyOf(who.clientId)] ?? null : typed?.slab ?? null,
    surcharge: typed?.surcharge ?? null, regime: typed?.regime ?? null,
  };
}

/** The choice with a person's rates of a year as typed (all three): one place for the slab rate, here and in the harvest. */
export function withRates(choice: TaxChoice, r: ReportRates, own: boolean): TaxChoice {
  const { [ratesKey(r)]: _old, ...rest } = choice.report ?? {};
  const shared = own && r.clientId !== null;
  const kept: ReportRates = { ...r, slab: shared ? null : r.slab };
  const report = kept.slab === null && kept.surcharge === null && kept.regime === null ? rest : { ...rest, [ratesKey(r)]: kept };
  if (!shared) return { ...choice, report };
  const { [clientKeyOf(r.clientId)]: _slab, ...slabs } = choice.slab;
  return { ...choice, slab: r.slab === null ? slabs : { ...slabs, [clientKeyOf(r.clientId)]: r.slab }, report };
}

/** The engine's inputs for the report: only what the analyst typed, so a rate not typed stays unknown (never a default). The
 * slab rate is held to 0 to 30%, as the harvest holds it; the surcharge rate to the year's maximum by the engine. */
export function reportInputsOf(choice: TaxChoice, review: Review, asOn: DayNumber, sourceId: SourceFileId): TaxInputs {
  const own = financialYearOf(asOn);
  const inputs = emptyTaxInputs();
  const typed = new Map(Object.entries(choice.report ?? {}));
  for (const c of review.clients) {
    const k = clientKeyOf(c.id);
    const r: ReportRates = { clientId: c.id, personKey: c.id, personSource: null, fy: own, slab: null, surcharge: null, regime: null };
    const key = ratesKey(r);
    const slab = choice.slab[k] ?? null;
    if (slab !== null || typed.has(key)) typed.set(key, { ...(typed.get(key) ?? r), slab });
    const used = choice.used[k];
    if (used !== undefined && Number.isFinite(used) && used >= 0) inputs.exemptionUsed.push({ clientId: c.id, fy: own, amount: used === 0 ? 'unused-confirmed' : used });
  }
  for (const r of typed.values()) {
    if (r.personSource !== null && r.personSource !== sourceId) continue; // typed for another file
    inputs.personYear.push({
      clientId: r.clientId, fy: r.fy, slabPct: r.slab === null ? null : Math.min(SLAB_MAX_PCT_HARVEST, Math.max(0, r.slab)), surchargePct: r.surcharge === null ? null : Math.max(0, r.surcharge),
      regime: r.regime, assesseeMark: null, personKey: r.personKey, personSource: r.personSource,
    });
  }
  return inputs;
}

/** Also where the check of the year's sales finds a sale, or units of one, that the report does not hold (V-262). */
const NOT_WHOLE = 'the report does not hold the whole year: the transactions file has a sale it leaves out, or more units of one, or the gain of a row is not known';
/** On the client's slide, whatever the reason: what is not known, never what the analyst should do about it. */
const NOT_KNOWN_ON_SLIDE = 'the exemption used this year is not known from the capital gains report';
/** The engine's reasons for not knowing the exemption used (harvest.ts exemptionUsedFor, review-tax.ts statementForHarvest),
 * in the words of the screen: the first that fits. */
const EXEMPTION_WHY: ReadonlyArray<readonly [string, string]> = [
  ['more than one person', 'the report has this name under more than one PAN'],
  ['no person for this client alone', 'the report counts this name and another as one person, by their PAN'],
  ['repeated-rows', 'rows of the report are written more than once: say in section 1 how to count them'],
  ['slab rate not set', 'it depends on the slab rate: type it with the gains already realised'],
  ['realised figure of this client', NOT_WHOLE],
  ['to be confirmed', 'the exemption of the year is still to be confirmed'],
  ['not computed', 'the tax on a row of the report cannot be worked out'],
];
const exemptionWhy = (reason: string): string => EXEMPTION_WHY.find(([k]) => reason.includes(k))?.[1] ?? 'the report does not say it';

/** `losses`: what is left after set-off of the losses realised this tax year, for each person of the review: rupees by term. */
export type ReportTax = { tax: ReviewTax; statement: ReviewTaxStatement; exemption: ExemptionFromReport; losses: ReadonlyArray<{ clients: readonly ClientId[]; st: number; lt: number }> };
let reportMemo: { key: readonly unknown[]; out: ReportTax } | null = null;
/** The tax engine's result with the capital gains report: the year's gains and their tax per person, and the exemption they
 * have used (engine/tax/harvest.ts exemptionUsedFor), not said where the check of the year's sales finds one the report does
 * not hold whole (engine/tax/sales-check.ts shortInReport). It works without a transactions file. The last result is kept. */
export function taxOfReport(review: Review, report: CgImport, irr: IrrFileImport | null, asOn: DayNumber, choice: TaxChoice, text: BlockText = domBlockText, aifUploaded: AifTable | null = null): ReportTax {
  const inputs = reportInputsOf(choice, review, asOn, report.sourceId);
  const key = [review, report, irr, asOn, JSON.stringify(inputs), text, aifUploaded];
  if (reportMemo && reportMemo.key.every((k, i) => k === key[i])) return reportMemo.out;
  const tax = reviewTax({ holdings: review.holdings, asOnDay: asOn, irr, statement: report, inputs, classifyContext: taxClassifyContext(text, aifUploaded) }, { now: () => new Date(0).toISOString() });
  if (tax.statement.kind !== 'value') throw new Error('the tax engine gave no result for the capital gains report');
  const fy = financialYearOf(asOn);
  const sold = clientsOfYear(tax.statement.v, report, fy);
  const short = irr === null ? new Set<ClientId>() : shortInReport(checkSales({ report, irr, fy, asOnDay: asOn, reviewClients: new Set(review.clients.map((c) => c.id)) }));
  const exemption = new Map<string, { used: number | null; why: string | null }>();
  for (const c of tax.harvest.kind === 'value' ? tax.harvest.v.clients : []) {
    if (c.clientId === null || !(sold.has(c.clientId) || short.has(c.clientId)) || choice.used[clientKeyOf(c.clientId)] !== undefined) continue;
    const e = c.exemption;
    const used = e.source === 'statement' && e.used.kind === 'value' ? Math.round(e.used.v * 100) / 100 : null; // to the paisa, as the report states its amounts
    exemption.set(clientKeyOf(c.clientId), used !== null && !short.has(c.clientId) ? { used, why: null }
      : { used: null, why: used !== null || !sold.has(c.clientId) ? NOT_WHOLE : exemptionWhy(e.reason ?? '') });
  }
  const whole = (v: Value<number>): number => (v.kind === 'value' ? Math.round(v.v) : 0);
  const losses = (reportYearOf(tax.statement.v, report, fy)?.persons ?? []).filter((p) => p.inReview)
    .map((p) => ({ clients: p.clients, st: whole(p.py.unabsorbed.st), lt: whole(p.py.unabsorbed.lt) })).filter((l) => l.st + l.lt > 0);
  const out = { tax, statement: tax.statement.v, exemption, losses };
  reportMemo = { key, out };
  return out;
}

let memo: { key: readonly unknown[]; out: ReviewTax } | null = null;
/** reviewTax for the review, the IRR file and the inputs; the last result is kept (the screen and the deck share it).
 * CR-0069: with the capital gains report, only the exemption already used is another entry; without it nothing changes. */
export function taxOfReview(review: Review, irr: IrrFileImport, asOn: DayNumber, choice: TaxChoice, text: BlockText = domBlockText, aifUploaded: AifTable | null = null, report: CgImport | null = null): ReviewTax {
  const inputs = taxInputsOf(choice, review, asOn, report ? taxOfReport(review, report, irr, asOn, choice, text, aifUploaded).exemption : NO_REPORT);
  const key = [review, irr, asOn, JSON.stringify(inputs), text, aifUploaded];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  const out = reviewTax({ holdings: review.holdings, asOnDay: asOn, irr, statement: null, inputs, classifyContext: taxClassifyContext(text, aifUploaded) }, { now: () => new Date(0).toISOString() });
  memo = { key, out };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The view-model

export type TaxCell = { figure: Figure } | { text: string };
export type TaxRollRow = { key: string; label: string; n: number; cmv: Figure; lt: Figure; st: Figure; unclass: Figure; fund: Figure; gl: Figure };
export type TaxLotRow = { day: string; units: string; term: string; value: Figure; cost: Figure; gain: Figure };
export type TaxHoldingRow = {
  key: string; name: string; client: string; cls: string; sub: string[]; units: string; first: string; latest: string;
  /** The six split cells, or the one sentence that stands for them (not split). */
  split: { ltUnits: string; ltCmv: Figure; ltGain: Figure; stUnits: string; stCmv: Figure; stGain: Figure } | { why: string; short: string };
  lots: number; lotRows: TaxLotRow[];
};
export type TaxClassRow = {
  key: string; cls: string; n: number; ltAfter: string; ltRate: string; stRate: string;
  lt: TaxCell; st: TaxCell; gl: Figure; cmv: Figure; ltCmv: Figure; stCmv: Figure; lots: number; holdings: TaxHoldingRow[];
};
export type TaxIssueRow = { key: string; name: string; client: string; product: string; category: string; baseUnits: string; fifoUnits: string; cmv: Figure; gl: Figure; why: string };
export type TaxPoolRow = { key: string; client: string | null; cls: string; term: string; rate: string; gross: Figure; used: TaxCell; left: Figure; tax: TaxCell };
export type TaxCandidateRow = { key: string; name: string; client: string; cls: string; cmv: Figure; lt: Figure | null; st: Figure | null; total: Figure };
export type TaxAssumption = { key: string; client: string; slab: number | null; slabDefault: boolean; slabNote: string; used: number | null; usedDefault: boolean; usedNote: string; left: Figure;
  /** CR-0069: where the exemption already used comes from, when it is the capital gains report. */
  usedFrom?: string };
/** An engine reason as printed: without its internal codes ("(Q-52)"), which are never shown. */
export const noCodes = (x: string): string => x.replace(/\s*\((?:[A-Z]{1,3}-\d+[a-z]?(?:,\s*)?)+\)/g, '');
export type TaxHarvestVM = {
  multi: boolean;
  kpis: { before: Figure; after: Figure; saving: Figure };
  lead: string;
  assumptions: TaxAssumption[];
  assumptionNote: string;
  exemptionLine: string | null;
  pools: TaxPoolRow[];
  /** The slide's pools: the clients' pools added up by class and head, each after its own set-off (the live deck's). */
  deckPools: TaxPoolRow[];
  /** The slide's note under the table (the live deck's sentences). */
  deckNotes: string[];
  exemptionRow: { label: string; sub: string; rate: string; left: Figure; tax: Figure } | null;
  foot: { label: string; gross: Figure; used: Figure; left: Figure; tax: Figure };
  warnings: string[];
  sentences: string[];
  candidates: TaxCandidateRow[];
  candidateTotal: { n: number; cmv: Figure; lt: Figure | null; st: Figure | null; total: Figure } | null;
  footnotes: string[];
};
export type TaxVM =
  | { kind: 'none'; text: string }
  | {
    kind: 'tax';
    asOnText: string;
    scope: string;
    scopeLabel: string;
    scopes: Array<{ key: string; label: string }>;
    unitHead: string;
    kpis: { lt: Figure; ltCmv: Figure; st: Figure; stCmv: Figure; gl: Figure; unclass: Figure; lockedGain: Figure | null; fundLevel: { gain: Figure; cmv: Figure } | null; glMissing: number; harvestable: Figure | null };
    kpiLabels: { lt: string; st: string; gl: string };
    method: string;
    notes: string[];
    classes: TaxClassRow[];
    classTotal: { lt: Figure; st: Figure; gl: Figure; cmv: Figure; ltCmv: Figure; stCmv: Figure; lots: number; nPos: number };
    products: TaxRollRow[];
    assets: TaxRollRow[];
    fundColumn: boolean;
    grand: TaxRollRow;
    glMissingNote: string | null;
    unreconciled: { lead: string; rows: TaxIssueRow[] } | null;
    unmapped: { lead: string; rows: TaxIssueRow[] } | null;
    holdings: TaxHoldingRow[];
    harvest: TaxHarvestVM | { why: string } | null;
    /** Short sentences for the slides' footnotes (the live deck's own). */
    deck: { classFoot: string; detailFoot: string; viaNoPrice: string; unreconciledN: number; unmappedN: number; lockedCmv: Figure | null; gfN: number; preSpec: boolean; nsFoot: string };
  };

export const TAX_NO_REVIEW = 'Upload a base file to view Taxation.';
export const TAX_NO_IRR = 'Load the IRR transaction file in section 1 (Uploads and inputs) to split each holding into long- and short-term capital gains.';
export const TAX_NO_IRR_WHY = 'No transaction history is loaded. The split is derived by FIFO from the IRR sheet, so without it nothing can be classified, and the dashboard will not estimate one.';
export const TAX_NO_DATE = 'Taxation needs a date to measure holding periods to: the base file gives no Valuation Date and the review has no as-on date.';

const money = (key: string, rupees: number | null, unit: Review['displayUnit'], why = 'not known'): Figure => {
  const value: Value<number> = rupees === null ? missing(STATUS.NOT_AVAILABLE, why, PROV) : present(rupees / CR, 'cr', PROV);
  return { key, value, shown: value, display: displayMoney(value, unit), notes: [] };
};
const gainFig = (key: string, g: GainTotal, unit: Review['displayUnit']): Figure => {
  const v = gainValue(g, PROV);
  const value: Value<number> = v.kind === 'missing' ? v : { ...v, v: v.v / CR, unit: 'cr' };
  return { key, value, shown: value, display: displayMoney(value, unit), notes: [] };
};
const vFig = (key: string, v: Value<number>, unit: Review['displayUnit']): Figure => {
  const value: Value<number> = v.kind === 'missing' ? v : { ...v, v: v.v / CR, unit: 'cr' };
  return { key, value, shown: value, display: displayMoney(value, unit), notes: [] };
};

/** The live taxRate: a rate in percent, else the rule's word. */
export function rateText(o: I21Leg | null | undefined): string {
  if (!o) return '—';
  if (o.rate === null) return o.label || '—';
  const p = o.rate * 100;
  return `${p.toFixed(p % 1 ? 2 : 0)}%`;
}
/** The live taxLtAfter: "Long term after" for a rule row (the ELSS row adds its lock-in). */
export function ltAfterText(r: I21Row | null): string {
  if (!r) return '—';
  if (r.fundLevel) return 'Fund level';
  if (r.passThrough) return 'At AIF level, per asset';
  if (r.alwaysShort) return 'Always short term';
  if (r.anyPeriod) return 'Any period';
  const lock = r.lockMonths ? `; ${r.lockMonths % 12 ? `${r.lockMonths}-month` : `${r.lockMonths / 12}-year`} lock-in per instalment` : '';
  return `${r.perSecurity ? 'Per security, more' : 'More'} than ${r.months} months${r.listedEtfMonths ? ` (${r.listedEtfMonths} if listed ETF)` : ''}${lock}`;
}
const NS_LABEL = (k: string): string => (k === 'fund-level' ? 'Fund level' : 'Not split');
const NS_LONG: Readonly<Record<string, string>> = {
  'fund-level': 'Fund level: taxed inside the fund, nothing at investor level',
  'pass-through': 'Not split: passed through per underlying asset (the AIF’s annual statement)',
  'per-security': 'Not split: taxed per security, as if held directly',
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The live taxD: "5-Jan-2024", a dash when none. */
export function lotDay(d: DayNumber | null): string {
  if (d === null) return '—';
  const [day, m, y] = formatDay(d).split(' ') as [string, string, string];
  return `${day}-${m}-${y}`;
}
/** The live taxU: units with Indian grouping, up to three decimals; a dash when not known. */
export function unitsText(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('en-IN', { maximumFractionDigits: 3 });
}
const rs = (v: number): string => `₹${Number(v || 0).toLocaleString('en-IN')}`;
const ratePct = (r: number): string => `${(r * 100).toFixed((r * 100) % 1 ? 2 : 0)}%`;

type Scoped = { summary: HoldingsTaxSummary; positions: TaxPositionRecord[]; unreconciled: TaxPositionRecord[]; unmapped: TaxPositionRecord[]; harvest: HarvestLocal | FamilyHarvest | null; clientId: ClientId | null | undefined };

/** The tab's view-model. `valuationDay`: the base file's latest Valuation Date (the live taxRefDate's first choice). */
/** `scopeKey`: the review's scope (state.scopeKey, I-45: 'family', 'client:<id>', 'advisor:<id>'); `text`: the page's blocks. */
export function buildTaxVM(review: Review | null, irr: IrrFileImport | null, valuationDay: DayNumber | null, choice: TaxChoice, scopeKey = 'family', text: BlockText = domBlockText, aifUploaded: AifTable | null = null, report: CgImport | null = null): TaxVM {
  if (!review) return { kind: 'none', text: TAX_NO_REVIEW };
  if (!irr) return { kind: 'none', text: TAX_NO_IRR };
  if (scopeKey.startsWith('advisor:')) return { kind: 'none', text: TAX_ADVISER };
  const asOn = taxAsOnOf(review, valuationDay, irr.asOn.kind === 'value' ? irr.asOn.v : null);
  if (!asOn) return { kind: 'none', text: TAX_NO_DATE };
  const tax = taxOfReview(review, irr, asOn.day, choice, text, aifUploaded, report);
  return taxVMOf(review, tax, asOn, choice, scopeKey, report ? taxOfReport(review, report, irr, asOn.day, choice, text, aifUploaded) : null);
}

export function taxVMOf(review: Review, tax: ReviewTax, asOn: NonNullable<ReturnType<typeof taxAsOnOf>>, choice: TaxChoice, scopeKey = 'family', fromReport: Pick<ReportTax, 'exemption' | 'losses'> | null = null): TaxVM {
  const unit = review.displayUnit;
  const roll = tax.holdings.rollup;
  const lots = tax.holdings.lots;
  const H = tax.harvest.kind === 'value' ? tax.harvest.v : null;
  const labelOf = (id: ClientId | null): string => (id === null ? '(unnamed)' : review.labels.clients[id] ?? roll.clients.find((c) => c.clientId === id)?.clientLabel ?? 'Client');
  const scopes = [{ key: 'family', label: 'Family Level' }, ...(roll.clients.length > 1 ? roll.clients.map((c) => ({ key: clientKeyOf(c.clientId), label: labelOf(c.clientId) })) : [])];
  const ci = roll.clients.findIndex((c) => clientKeyOf(c.clientId) === scopeKey);
  if (scopeKey !== 'family' && ci < 0) return { kind: 'none', text: TAX_NO_CLIENT };
  const scope = scopeKey;
  const client = scope === 'family' ? null : roll.clients[ci]!;
  const S: Scoped = client
    ? { summary: client, positions: client.positions, unreconciled: client.unreconciled, unmapped: client.unmapped, harvest: H ? H.clients[ci] ?? null : null, clientId: client.clientId }
    : { summary: roll.family, positions: lots.positions, unreconciled: lots.unreconciled, unmapped: lots.unmapped, harvest: H ? H.family : null, clientId: undefined };
  const t = S.summary.totals;
  const m = (k: string, v: number | null, why?: string): Figure => money(k, v, unit, why);
  const g = (k: string, v: GainTotal): Figure => gainFig(k, v, unit);
  const asOnText = formatDay(asOn.day);
  const facts = roll.facts;
  const hold = new Map(review.holdings.map((h) => [h.id as string, h]));
  const nameOf = (r: TaxPositionRecord): string => r.instrumentName;
  const clientOf = (r: TaxPositionRecord): string => labelOf(r.clientId);

  // ---- holdings, as the live per-holding rows (taxSplitCells) with their lots
  const holdingRow = (r: TaxPositionRecord, i: number): TaxHoldingRow => {
    const key = `${r.holdingId}${r.splitPart ? `:${r.splitPart}` : ''}`;
    const amt = r.ledger === 'rupees';
    const sum = (b: string): number => r.lotDetail.filter((l) => l.bucket === b).reduce((a, l) => a + l.units, 0);
    const sub: string[] = [];
    const h = hold.get(r.holdingId);
    if (r.notSplit === 'per-security') sub.push('Gain/Loss on capital contributed: not a capital-gains figure');
    if (r.usual) sub.push('usual bucket per the tax reckoner; confirm with the fund house');
    else if (r.catAssumed) sub.push('Category I, II or III not stated in the file: treated as Category I or II');
    else if (r.catRuled) sub.push('called a Listed AIF: treated as Category III');
    return {
      key, name: nameOf(r), client: clientOf(r), cls: r.taxRule ?? '', sub: [h?.categoryLabel ?? h?.product ?? '', ...sub].filter((x) => x !== ''),
      units: amt ? '—' : unitsText(r.baseUnits), first: lotDay(r.oldest), latest: lotDay(r.newest),
      split: r.notSplit
        ? { why: NS_LONG[r.notSplit] ?? NS_LABEL(r.notSplit), short: NS_LABEL(r.notSplit) }
        : {
          ltUnits: amt ? '—' : unitsText(sum('long')), ltCmv: m(`h${i}.ltCmv`, r.lt.cmv), ltGain: m(`h${i}.ltGain`, r.lt.gain, 'no invested value'),
          stUnits: amt ? '—' : unitsText(sum('short')), stCmv: m(`h${i}.stCmv`, r.st.cmv), stGain: m(`h${i}.stGain`, r.st.gain, 'no invested value'),
        },
      lots: r.lots,
      lotRows: r.lotDetail.map((l, j) => ({
        day: lotDay(l.day), units: amt ? '—' : unitsText(l.units),
        term: l.bucket === 'long' ? 'Long term' : l.bucket === 'short' ? 'Short term' : l.bucket === 'locked' ? 'In lock-in' : 'Not classified',
        value: m(`h${i}.lot${j}.value`, l.value), cost: m(`h${i}.lot${j}.cost`, l.cost, 'no invested value'),
        gain: m(`h${i}.lot${j}.gain`, l.cost === null ? null : l.value - l.cost, 'no invested value'),
      })),
    };
  };
  // the live lists holdings in the base file's order (a split holding's two parts together, as the engine gives them)
  const fileOrder = new Map(review.holdings.map((h, i) => [h.id as string, i]));
  const holdings = [...S.positions].sort((a, b) => (fileOrder.get(a.holdingId) ?? 0) - (fileOrder.get(b.holdingId) ?? 0)).map(holdingRow);

  // ---- by tax class (each row expands to its holdings)
  const classes: TaxClassRow[] = S.summary.byClass.map((c: ClassPool, i) => {
    const kids = holdings.filter((h) => h.cls === c.cls);
    return {
      key: `c${i}`, cls: c.cls, n: c.n, ltAfter: ltAfterText(c.rule), ltRate: rateText(c.rule?.lt), stRate: rateText(c.rule?.st),
      lt: c.notSplit ? { text: NS_LABEL(c.notSplit) } : { figure: g(`c${i}.lt`, c.ltGain) },
      st: c.notSplit ? { text: NS_LABEL(c.notSplit) } : { figure: g(`c${i}.st`, c.stGain) },
      gl: g(`c${i}.gl`, c.gain), cmv: m(`c${i}.cmv`, c.cmv), ltCmv: m(`c${i}.ltCmv`, c.ltCmv), stCmv: m(`c${i}.stCmv`, c.stCmv),
      lots: kids.reduce((a, h) => a + h.lots, 0), holdings: kids,
    };
  });
  const clsGl = S.summary.byClass.reduce((a, c) => ({ known: a.known + c.gain.known, holdings: a.holdings + c.gain.holdings, unknown: a.unknown + c.gain.unknown }), { known: 0, holdings: 0, unknown: 0 });
  const classTotal = {
    lt: g('t.lt', t.lt.gain), st: g('t.st', t.st.gain), gl: g('t.clsGl', clsGl), cmv: m('t.clsCmv', S.summary.byClass.reduce((a, c) => a + c.cmv, 0)),
    ltCmv: m('t.ltCmv', t.lt.cmv), stCmv: m('t.stCmv', t.st.cmv), lots: holdings.reduce((a, h) => a + h.lots, 0), nPos: t.nPos,
  };

  // ---- roll-ups
  const fundColumn = t.fundLevel.n > 0;
  const rollRow = (p: string) => (r: RollupGroup, i: number): TaxRollRow => ({
    key: `${p}${i}`, label: r.label || r.key, n: r.n, cmv: m(`${p}${i}.cmv`, r.cmv), lt: g(`${p}${i}.lt`, r.ltGain), st: g(`${p}${i}.st`, r.stGain),
    unclass: g(`${p}${i}.unc`, r.unclassGain), fund: g(`${p}${i}.fund`, r.fundGain), gl: g(`${p}${i}.gl`, r.gain),
  });
  const grand: TaxRollRow = {
    key: 'grand', label: `${t.nHold} holdings`, n: t.nHold, cmv: m('g.cmv', t.cmv), lt: g('g.lt', t.lt.gain), st: g('g.st', t.st.gain),
    unclass: g('g.unc', t.unclassified.gain), fund: g('g.fund', t.fundLevel.gain), gl: g('g.gl', t.gain),
  };

  // ---- the issues: unreconciled and unmapped holdings, with the live's sentences
  const issue = (p: string) => (r: TaxPositionRecord, i: number): TaxIssueRow => {
    const f = facts.get(r.holdingId); const h = hold.get(r.holdingId);
    return {
      key: `${p}${i}`, name: nameOf(r), client: clientOf(r), product: h?.productLabel ?? f?.product ?? '', category: h?.categoryLabel ?? '',
      baseUnits: unitsText(r.baseUnits), fifoUnits: unitsText(r.fifoUnits), cmv: m(`${p}${i}.cmv`, r.cmv), gl: m(`${p}${i}.gl`, r.gain, 'no invested value'),
      // the screen cannot take the merger answer yet: the reason does not ask for it (V-180 follow-up)
      why: (r.reason ?? '').replace('; no split is shown until the analyst confirms whether it was a merger or an ordinary switch.', '; no split is shown, as whether it was a merger or an ordinary switch is not known.'),
    };
  };
  let unreconciled: { lead: string; rows: TaxIssueRow[] } | null = null;
  if (S.unreconciled.length) {
    const k: Record<string, number> = {};
    for (const r of S.unreconciled) { const x = r.unreconciledKind ?? 'other'; k[x] = (k[x] ?? 0) + 1; }
    const us: string[] = [];
    const n = (c: number, one: string, many: string): string => `${c} ${c === 1 ? one : many}`;
    if (k['unitsGap']) us.push(`${n(k['unitsGap'], 'holding merges folios of which at least one has no units in the base file, so its units', 'holdings merge folios of which at least one has no units in the base file, so their units')} cannot be checked against the transaction history.`);
    if (k['noLots']) us.push(`${n(k['noLots'], 'holding has', 'holdings have')} no purchase in the IRR sheet that is still held, so there are no lots to split.`);
    if (k['short']) us.push(`For ${n(k['short'], 'holding', 'holdings')} the transaction history gives fewer units than the base file, so it is missing an event: a bonus or split, or a purchase made elsewhere.`);
    if (k['excess']) us.push(`For ${n(k['excess'], 'holding', 'holdings')} the transaction history gives more units than the base file, so it is missing an event: a sale, a transfer out or a consolidation of units.`);
    if (k['noPxSell']) us.push(`For ${n(k['noPxSell'], 'holding', 'holdings')} the transaction history gives more units than the base file, and a sale, switch out or transfer out in it carries no price, so the units it sold could not be counted.`);
    if (k['value']) us.push(`For ${n(k['value'], 'holding', 'holdings')} matched on invested value, the transaction history does not add up to the base file’s invested value.`);
    const known = ['unitsGap', 'noLots', 'short', 'excess', 'noPxSell', 'value'];
    const other = Object.entries(k).filter(([x]) => !known.includes(x)).reduce((a, [, c]) => a + c, 0);
    if (other) us.push(`For ${n(other, 'holding', 'holdings')} the transaction history does not reconcile to the base file.`);
    const N = S.unreconciled.length;
    unreconciled = {
      lead: `${N} holding${N === 1 ? '' : 's'} could not be reconciled to the base file and ${N === 1 ? 'is' : 'are'} left unclassified. ${us.join(' ')} No split is shown rather than one computed on lots that cannot be checked; the reason for each holding is in the table.`,
      rows: S.unreconciled.map(issue('u')),
    };
  }
  const unmapped = S.unmapped.length ? {
    lead: `${S.unmapped.length} holding${S.unmapped.length === 1 ? ' is' : 's are'} not placed in a tax class. The reason is given for each. ${S.unmapped.length === 1 ? 'Its' : 'Their'} CMV and Gain/Loss stay in the totals as not classified and are left out of tax harvesting.`,
    rows: S.unmapped.map(issue('m')),
  } : null;

  // ---- the notes (the live tab's, in its order)
  const notes: string[] = [];
  const viaSwitch = S.positions.filter((r) => r.viaSwitchIn && !r.splitPart).length;
  const viaNo = S.positions.filter((r) => r.pxGap && !r.splitPart).length;
  let viaNoPrice = '';
  if (viaNo) {
    notes.push(viaSwitch
      ? `A switch-in carries no price in the IRR sheet, so units cannot be derived from it. ${viaSwitch} holding${viaSwitch === 1 ? '' : 's'} acquired by switching in ${viaSwitch === 1 ? 'is' : 'are'} therefore matched on invested value rather than units, and show — in the unit columns. The switch-in is read as the purchase: its date starts the holding period, exactly as a purchase would.`
      : `${viaNo} holding${viaNo === 1 ? '' : 's'} had a purchase with no price in the IRR sheet, so ${viaNo === 1 ? 'it is' : 'they are'} matched on invested value rather than units.`);
    viaNoPrice = `${viaSwitch ? `A switch-in carries no price in the IRR sheet, so ${viaSwitch} holding${viaSwitch === 1 ? '' : 's'} acquired that way ${viaSwitch === 1 ? 'is' : 'are'}` : `A purchase with no price means ${viaNo} holding${viaNo === 1 ? '' : 's'} ${viaNo === 1 ? 'is' : 'are'}`} matched on invested value instead of units; the switch date is the purchase date and sets the holding period.`;
  }
  const locked = S.positions.filter((r) => (r.locked?.cmv ?? 0) > 1e-9);
  if (t.locked.cmv > 1e-9) {
    const lm = locked.map((r) => S.summary.byClass.find((c) => c.cls === r.taxRule)?.rule?.lockMonths).find((x) => x !== undefined) ?? 36;
    notes.push(`ELSS units are locked in for ${lm % 12 ? `${lm} months` : `${lm / 12} years`} from each instalment’s own purchase date and cannot be sold before then. ${m('n.lock', t.locked.cmv).display.text} of CMV in ${locked.length} holding${locked.length === 1 ? '' : 's'} (Gain/Loss ${g('n.lockG', t.locked.gain).display.text}) is still inside its lock-in. It is left out of the long- and short-term columns, the amounts available for rebalancing and tax harvesting, and is counted as not classified. A lot is treated as locked up to and including the anniversary of its purchase.`);
  }
  const ub = S.summary.byClass.filter((c) => /^Equity ETF FoF|^SIF \(/.test(c.cls)).map((c) => c.cls);
  if (ub.length) notes.push(`${ub.join(', ')}: the class is the tax reckoner’s usual bucket for the scheme. An equity ETF fund of funds is equity-oriented only if 90% or more of it sits in one ETF that holds 90% or more listed Indian equity; a SIF is classed by its strategy. The status is tested again every year, so confirm it with the AMC’s year-end tax classification.`);
  const ubH = S.positions.filter((r) => r.usual && !r.splitPart);
  const ubN = [...new Set(ubH.map(nameOf))];
  if (ubH.length) notes.push(`${ubH.length} holding${ubH.length === 1 ? ' is an aggressive hybrid, arbitrage or equity savings fund' : 's are aggressive hybrid, arbitrage or equity savings funds'} (${ubN.slice(0, 5).join('; ')}${ubN.length > 5 ? ` and ${ubN.length - 5} more` : ''}), classed as equity-oriented: usual bucket per the tax reckoner; confirm with the fund house. Such a fund is equity-oriented only while 65% or more of it is in listed Indian equity on average over the tax year, hedged arbitrage positions included, so the AMC’s year-end tax classification is the check.`);
  const dn: string[] = [];
  if (asOn.source === 'base' && asOn.portfolio !== null && asOn.portfolio !== asOn.day) dn.push(`The portfolio date of this review is ${formatDay(asOn.portfolio)}; holding periods use the base file’s own valuation date, ${asOnText}, the date of its market values and gains.`);
  if (asOn.source === 'irr') dn.push('No valuation date was found: the base file has no Valuation Date column and the portfolio date could not be read, so holding periods run to the IRR sheet’s latest date.');
  if (asOn.source !== 'irr' && asOn.irr !== null && asOn.irr < asOn.day) {
    dn.push(`The IRR sheet runs only to ${formatDay(asOn.irr)}, so a purchase or sale after that date is not in the lots.${asOn.source === 'portfolio' ? ` If the base file is valued on ${formatDay(asOn.irr)}, set the portfolio date (As on) to that date.` : ''}`);
  }
  if (lots.counts.later) {
    const ln = lots.counts.laterInstruments;
    dn.push(`${lots.counts.later} IRR transaction${lots.counts.later === 1 ? '' : 's'} dated after ${asOnText} ${lots.counts.later === 1 ? 'is' : 'are'} left out of the lots (${ln.slice(0, 3).join('; ')}${ln.length > 3 ? ` and ${ln.length - 3} more` : ''}), so each holding is measured as it stood on that date.`);
  }
  if (dn.length) notes.push(dn.join(' '));
  const preSpec = S.summary.byClass.some((c) => c.rule && (c.rule.specifiedFrom || c.rule.boughtBefore));
  if (preSpec) notes.push('Debt fund units (including target maturity funds, debt ETFs and debt funds of funds) and conservative hybrid fund units bought on or after 1 Apr 2023 are Specified (Sec. 76): always short term, at the slab rate. Units bought before 1 Apr 2023 follow the general rule: long term after 24 months (12 for a listed ETF), at 12.5%, with no exemption. They are shown in their own class, so a holding bought on both sides of that date appears in two classes and is counted once.');
  const gf = S.positions.filter((r) => r.gfLots > 0);
  const GF = TAX_GRANDFATHER_NOTE;
  if (gf.length) notes.push(`${gf.length} holding${gf.length === 1 ? ' has' : 's have'} lots of shares, equity-oriented fund units or REIT and InvIT units bought before 1 Feb 2018 (${gf.slice(0, 5).map(nameOf).join('; ')}${gf.length > 5 ? ` and ${gf.length - 5} more` : ''}). ${GF}`);
  const ns = t.notSplit;
  const nsp: string[] = [];
  const pl = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  const fl = ns['fund-level']; const pt = ns['pass-through']; const pm = ns['per-security'];
  if (fl.n) {
    nsp.push(`${pl(fl.n, 'Category III AIF is', 'Category III AIFs are')} taxed inside the fund: the investor receives a post-tax amount that is not taxed again, so there is no investor-level long- or short-term gain (Tax Reckoner TY 2026-27, #25). CMV ${m('n.fl', fl.cmv).display.text} and Gain/Loss ${g('n.flg', fl.gain).display.text} are shown as fund level, apart from the not classified amounts, and do not enter the investor’s set-off.`
      + (fl.ruledN ? ` ${fl.ruledN === fl.n ? (fl.n === 1 ? 'It is' : 'They are') : `${fl.ruledN} of them ${fl.ruledN === 1 ? 'is' : 'are'}`} treated as Category III because ${fl.ruledN === 1 ? 'it is called a Listed AIF' : 'they are called Listed AIFs'} in the file or the performance data. Confirm the category against the AIF’s statement.` : ''));
  }
  if (pt.n) {
    nsp.push((pt.assumedN
      ? `${pl(pt.n, 'AIF is', 'AIFs are')} treated as Category I or II (pass-through)${pt.assumedN === pt.n ? ' because the file does not state Category I, II or III' : `, ${pt.assumedN} of them because the file does not state Category I, II or III`}. Pass-through means that income`
      : `${pl(pt.n, 'Category I or II AIF is', 'Category I or II AIFs are')} pass-through: income`)
      + ` keeps its character and is taxed in the investor’s hands, with the holding period counted at the AIF’s level for each underlying asset, as its annual statement (Form 64C) reports (Tax Reckoner TY 2026-27, #24). That statement is not loaded, so the Gain/Loss (${g('n.pt', pt.gain).display.text}) is not split, is counted as not classified and is left out of tax harvesting.`
      + (pt.assumedN ? ' Confirm the category against the AIF’s statement: a Category III AIF is taxed inside the fund instead.' : ''));
  }
  if (pm.n) nsp.push(`${pl(pm.n, 'PMS holds', 'PMS hold')} securities in the investor’s own demat account, each taxed as if held directly, from its own purchase date (Tax Reckoner TY 2026-27, #23). The IRR sheet holds only the capital put in and taken out, so a PMS is not split into long and short term. Its Gain/Loss (${g('n.pm', pm.gain).display.text}) is on capital contributed, not a capital-gains figure: it includes gains already realised and taxed inside the PMS and retained income, and is net of fees, which the conservative view does not deduct. It is counted as not classified and left out of tax harvesting.`);
  if (nsp.length) notes.push(nsp.join(' '));
  const src = S.summary.byClass.filter((c) => c.rule?.source);
  if (src.length) notes.push(src.map((c) => `${c.cls}: ${c.rule!.source}`).join(' '));

  const txn = lots.counts.trades;
  const method = `Holding periods measured to ${asOnText} (${asOn.source === 'base' ? 'the base file’s valuation date' : asOn.source === 'irr' ? 'the IRR sheet’s latest date' : 'the portfolio date of this review'}) from each lot’s own purchase date, using FIFO over ${txn} transactions in the IRR sheet. `
    + 'A lot is long term when held for more than its class’s period, that is from the day after the anniversary of its purchase date (a lot bought on 29 Feb reaches its anniversary on 28 Feb). '
    + 'Each buy in the IRR sheet opens a lot of |amount| ÷ price units on its own date; each sell consumes the oldest open lots first (FIFO), and the lots left over are the current holding: “Open lots” counts them. '
    + 'A lot’s gain is its value at the base file’s NAV minus its own purchase cost, with costs scaled to the base file’s invested value, so for each holding split into long and short term, its LTCG and STCG Gain/Loss (and that of any ELSS units still in lock-in, which is not classified) add back to its total Gain/Loss exactly. '
    + 'Rates shown as words (Slab rate, Fund-level, Pass-through) are stated that way in the tax-rules file and depend on the assessee or the fund’s own filing.'
    + (nsp.length ? ' PMS and AIF holdings are not split by these lots; the notes below say why.' : '');

  const glLabel = `not classified ${g('k.unc', t.unclassified.gain).display.text}${t.locked.cmv > 1e-12 ? ` (of which ELSS in lock-in ${g('k.lock', t.locked.gain).display.text})` : ''}${fundColumn ? ` · Category III AIFs at fund level ${g('k.fl', t.fundLevel.gain).display.text} on ${m('k.flc', t.fundLevel.cmv).display.text}` : ''}${t.gainMissing ? ` · ${t.gainMissing} without invested value` : ''}`;
  const harvestable = S.harvest ? harvestableOf(S.harvest, unit) : null;

  // ---- the deck's own short footnote sentences (08_exporters.js)
  const nsb: string[] = [];
  if (pm.n) nsb.push('PMS (per security)');
  if (pt.n) nsb.push(`${pt.assumedN === pt.n ? 'AIFs treated as Cat I/II' : 'Cat I/II AIFs'} (per underlying asset)`);
  const aifs = (n: number): string => (n === 1 ? '1 AIF is' : `${n} AIFs are`);
  const nsFoot = (nsb.length ? ` Not split: ${nsb.join(', ')}.` : '') + (fl.n > fl.ruledN ? ' Cat III AIFs: fund level.' : '')
    + (pt.assumedN ? ` ${aifs(pt.assumedN)} treated as Cat I/II because the file states no Category I, II or III: confirm it against the AIF’s statement.` : '')
    + (fl.ruledN ? ` ${aifs(fl.ruledN)} treated as Cat III (fund level) because ${fl.ruledN === 1 ? 'it is called a Listed AIF' : 'they are called Listed AIFs'}: confirm against the AIF’s statement.` : '')
    + (S.positions.some((r) => r.usual) ? ' Aggressive hybrid, arbitrage, equity savings: usual bucket per the tax reckoner; confirm with the fund house.' : '')
    + src.map((c) => ` ${c.cls}: no tax reckoner row; ${rateText(c.rule!.st)} kept, the law being unchanged.`).join('');
  const dt: string[] = [];
  if (asOn.source === 'irr') dt.push('the IRR sheet’s latest date, as no valuation date was given');
  else if (asOn.irr !== null && asOn.irr < asOn.day) dt.push(`IRR sheet to ${formatDay(asOn.irr)}`);
  if (lots.counts.later) dt.push(`${lots.counts.later} later IRR transaction${lots.counts.later === 1 ? '' : 's'} left out`);
  const classFoot = `*Holding periods measured to ${asOnText}${dt.length ? ` (${dt.join('; ')})` : ''} from each lot’s own purchase date, FIFO over ${txn} transactions. LTCG + STCG (and ELSS in lock-in) add back to each split holding’s Gain/Loss. Rates stated as words depend on the assessee or the fund’s own filing.`
    + (preSpec ? ' Units bought before 1 Apr 2023 have their own class (general rule).' : '')
    + (gf.length ? ' Lots bought before 1 Feb 2018 are at actual cost (no 31 Jan 2018 step-up).' : '')
    + (S.unreconciled.length ? ` ${S.unreconciled.length}${S.unreconciled.length === 1 ? ' holding could not be reconciled to the base file and is unclassified.' : ' holdings could not be reconciled to the base file and are unclassified.'}` : '')
    + (S.unmapped.length ? ` ${S.unmapped.length}${S.unmapped.length === 1 ? ' holding has no tax class and is unclassified.' : ' holdings have no tax class and are unclassified.'}` : '')
    + (t.locked.cmv > 1e-12 ? ` ELSS units still in lock-in (${m('d.lock', t.locked.cmv).display.text}) are unclassified and not harvested.` : '') + nsFoot;
  const detailFoot = '*“Amt. available for Rebalancing” is the holding’s CMV apportioned across the lots open at each treatment; “Lots” is how many separate purchases remain unsold. Holdings matched on invested value show no units; PMS and AIF rows read Not split or Fund level. '
    + (viaNoPrice ? `${viaNoPrice} ` : '') + 'Class and grand totals cover the money and lot columns only: units of different schemes are not additive, and a class total covers the whole class even where its holdings continue on another page.'
    + (S.unreconciled.length ? ` ${S.unreconciled.length}${S.unreconciled.length === 1 ? ' unreconciled holding is unclassified and not listed here.' : ' unreconciled holdings are unclassified and not listed here.'}` : '')
    + (t.locked.cmv > 1e-12 ? ' ELSS units in lock-in are in neither “Amt. avail.” column.' : '');

  return {
    kind: 'tax', asOnText, scope, scopeLabel: client ? labelOf(client.clientId) : 'Family', scopes,
    unitHead: unitHeader(unit),
    kpis: {
      lt: g('k.lt', t.lt.gain), ltCmv: m('k.ltCmv', t.lt.cmv), st: g('k.st', t.st.gain), stCmv: m('k.stCmv', t.st.cmv), gl: g('k.gl', t.gain),
      unclass: g('k.unc', t.unclassified.gain), lockedGain: t.locked.cmv > 1e-12 ? g('k.lock', t.locked.gain) : null,
      fundLevel: fundColumn ? { gain: g('k.fl', t.fundLevel.gain), cmv: m('k.flc', t.fundLevel.cmv) } : null, glMissing: t.gainMissing, harvestable,
    },
    kpiLabels: {
      lt: `LTCG Gain/Loss ${unitHeader(unit)} · on ${m('k.ltCmv', t.lt.cmv).display.text} held long-term`,
      st: `STCG Gain/Loss ${unitHeader(unit)} · on ${m('k.stCmv', t.st.cmv).display.text} held short-term`,
      gl: `Total Gain/Loss ${unitHeader(unit)} · ${glLabel}`,
    },
    method, notes, classes, classTotal,
    products: S.summary.byProduct.map(rollRow('p')), assets: S.summary.byAsset.map(rollRow('a')), fundColumn, grand,
    glMissingNote: t.gainMissing ? `Gain/Loss columns leave out ${t.gainMissing} holding${t.gainMissing > 1 ? 's' : ''} without an invested value; ${t.gainMissing > 1 ? 'their' : 'its'} CMV and holding count are included.` : null,
    unreconciled, unmapped, holdings,
    harvest: tax.harvest.kind !== 'value' ? { why: noCodes(tax.harvest.reason) } : harvestVM(S.harvest, S, unit, review, labelOf, gf.length > 0, choice, asOnText, fromReport),
    deck: { classFoot, detailFoot, viaNoPrice, unreconciledN: S.unreconciled.length, unmappedN: S.unmapped.length, lockedCmv: t.locked.cmv > 1e-12 ? m('d.lock', t.locked.cmv) : null, gfN: gf.length, preSpec, nsFoot },
  };
}

function harvestableOf(h: HarvestLocal | FamilyHarvest, unit: Review['displayUnit']): Figure {
  const cands = 'candidateDetail' in h ? h.candidateDetail : h.candidates;
  return money('k.harvestable', cands.reduce((a, c) => a + c.ltLoss + c.stLoss, 0), unit);
}

const FAMILY_SUM = (h: HarvestLocal | FamilyHarvest): HarvestLocal[] => ('byClient' in h ? h.byClient : [h]);

/** Whether losses of these amounts, set off first, would lower the tax shown: a taxed gain they may be set against is left once
 * the gains at the slab rate, which have no tax figure, have taken their part. */
function lossWouldLower(x: HarvestLocal, st: number, lt: number): boolean {
  const reach = (long: boolean): HarvestPool[] => x.pools.filter((p) => !p.noSetOff && (!long || p.term === 'LT'));
  const left = (loss: number, long: boolean): boolean => loss - reach(long).reduce((a, p) => a + (p.rate === null ? p.gross : 0), 0) > 0.5
    && ((x.figures.s198Gains ?? 0) - (x.figures.exBefore ?? 0) > 0.5 || reach(long).some((p) => !p.s198 && p.rate !== null && p.gross > 0.5));
  return left(lt, true) || left(st, false);
}

/** V-262: the losses realised this year and left after set-off are in no figure of the harvest: one sentence for the investors
 * shown, beside the harvest's table and on its slide; null without one. */
function lossesLeftOut(losses: ReportTax['losses'], hl: readonly HarvestLocal[], labelOf: (id: ClientId | null) => string): string | null {
  const here = losses.flatMap((l) => { const of = hl.filter((x) => x.clientId !== null && l.clients.includes(x.clientId)); return of.length ? [{ ...l, of }] : []; });
  if (here.length === 0) return null;
  const each = here.map((l) => `${listText(l.of.map((x) => labelOf(x.clientId)))}, ${listText([...(l.lt > 0 ? [`${rs(l.lt)} long term`] : []), ...(l.st > 0 ? [`${rs(l.st)} short term`] : [])])}`);
  const lower = here.some((l) => l.of.some((x) => lossWouldLower(x, l.st, l.lt)));
  return `Losses already realised this year and left after set-off, ${FROM_REPORT}: ${each.join('; ')}. These figures do not count them${lower ? ': set off first, they would lower the tax shown and can lower the saving' : ''}.`;
}

function harvestVM(h: HarvestLocal | FamilyHarvest | null, S: Scoped, unit: Review['displayUnit'], review: Review, labelOf: (id: ClientId | null) => string,
  gf: boolean, choice: TaxChoice, asOnText: string, fromReport: Pick<ReportTax, 'exemption' | 'losses'> | null): TaxHarvestVM | { why: string } | null {
  if (!h) return null;
  const F = h.figures;
  const has = (F.ltGains ?? 0) + (F.stGains ?? 0) > 1e-9 || (F.ltLosses ?? 0) > 1e-9 || (F.stLosses ?? 0) > 1e-9 || (F.noSetOffLoss ?? 0) > 1e-9;
  if (!has) return null;
  const m = (k: string, v: number | null, why?: string): Figure => money(k, v, unit, why);
  const hl = FAMILY_SUM(h);
  const multi = hl.length > 1;
  const dash = hl.map((x) => x.afterSetOffDash).find((x) => x) ?? 'not known';
  const lead = `If the book were sold on ${asOnText}. Set-off and the ₹1.25 lakh exemption belong to each person’s own return, so each client’s harvest is worked out on that client’s holdings alone${multi ? '; the family figures add up the clients’ results, and one client’s loss is never set against another client’s gain' : ''}. A short-term loss may be set against short- and long-term gains; a long-term loss only against long-term gains. Losses go first to the gains taxed at the highest rate, with slab-rate gains ranked at the slab rate assumed below. Sec 198 long-term gains inside the exemption are taxed at 0%, so losses reach them last; the exemption then applies to what is left.`;
  // CR-0069: the exemption as the capital gains report gives it, and the reason where it cannot
  const fromOf = (x: HarvestLocal): { used: number | null; why: string | null } | undefined => fromReport?.exemption.get(clientKeyOf(x.clientId));
  const exWhyOf = (x: HarvestLocal): string | null => fromOf(x)?.why ?? x.exemption.reason;
  /** The exemption already used in a sentence: the report's in whole rupees, an entry as typed. */
  const usedRs = (x: HarvestLocal): string => { const v = x.exemption.used.kind === 'value' ? x.exemption.used.v : 0; return rs(fromOf(x) ? Math.round(v) : v); };
  const assumptions: TaxAssumption[] = hl.map((x) => {
    const k = clientKeyOf(x.clientId);
    const lim = x.exemption.limit.kind === 'value' ? x.exemption.limit.v : null;
    const used = x.exemption.used.kind === 'value' ? x.exemption.used.v : null;
    return {
      key: k, client: labelOf(x.clientId),
      slab: x.slab.pct, slabDefault: choice.slab[k] === undefined && x.slab.pct !== null, slabNote: x.slab.limited ? `limited to ${x.slab.pct}%` : x.slab.pct === null ? 'not set' : '',
      used, usedDefault: choice.used[k] === undefined && used !== null && !fromOf(x), usedNote: noCodes(exWhyOf(x) ?? ''),
      left: m(`as.${k}.left`, lim !== null && used !== null ? Math.max(0, lim - used) : null, noCodes(exWhyOf(x) ?? 'not known')),
      ...(fromOf(x) && used !== null ? { usedFrom: FROM_REPORT } : {}),
    };
  });
  const assumptionNote = `Assumptions for this harvest, set by the analyst for each client; ${fromReport === null ? 'they change only the harvest' : 'a slab rate typed here also serves the gains already realised, and the exemption changes only the harvest'}.`
    + ' The slab rate, 0 to 30% before surcharge and cess, only orders the set-off: slab-rate gains get no tax figure. The Sec 198 exemption is ₹1.25 lakh per person per tax year, shared across listed shares, equity-oriented funds and REIT and InvIT units; '
    + (fromReport === null ? 'enter the part already used this tax year, by gains realised earlier in the year or held elsewhere. Until changed, a client is taken at the default slab rate with the whole exemption unused.'
      : 'the part already used this tax year is read from the capital gains report. Type over it where gains that are not in the report used more of it. Until changed, a client is taken at the default slab rate, and a client without a sale this year in either file with the whole exemption unused.');
  // V-180 (2): an exemption not known (not applied for a client) never reads as "covers 0.00": the sentence is left out
  const exemptionLine = F.s198Gains !== null && F.s198Gains > 1e-9 && F.exBefore !== null && hl.every((x) => x.exemptionApplied === 'applied')
    ? `The exemption covers ${m('h.exB', F.exBefore).display.text} of long-term gains before set-off and ${m('h.exA', F.exAfter, dash).display.text} after${multi ? ', each client within their own' : ''}.` : null;
  const pools: TaxPoolRow[] = [];
  hl.forEach((x, xi) => {
    [...x.pools].sort((a, b) => b.gross - a.gross).forEach((p: HarvestPool, pi) => {
      const k = `p${xi}.${pi}`;
      const used = p.left === null ? null : p.gross - p.left;
      pools.push({
        key: k, client: multi ? labelOf(x.clientId) : null, cls: p.cls, term: p.term === 'LT' ? 'Long term' : 'Short term',
        rate: p.rate !== null ? `${ratePct(p.rate)}${p.s198 ? '*' : ''}` : (p.label || '—'),
        gross: m(`${k}.gross`, p.gross),
        used: used === null ? { figure: m(`${k}.used`, null, x.afterSetOffDash ?? p.rateMissing ?? 'not known') } : used > 1e-9 ? { figure: m(`${k}.used`, -used) } : { text: '—' },
        left: m(`${k}.left`, p.left, x.afterSetOffDash ?? p.rateMissing ?? 'not known'),
        tax: p.rate !== null ? { figure: m(`${k}.tax`, p.left === null ? null : p.left * p.rate, x.afterSetOffDash ?? 'not known') } : { text: p.label || '—' },
      });
    });
  });
  const merged = new Map<string, { p: HarvestPool; gross: number; left: number | null; dash: string | null }>();
  for (const x of hl) for (const p of x.pools) {
    const k = `${p.term}|${p.cls}`;
    const q = merged.get(k) ?? { p, gross: 0, left: 0, dash: null };
    q.gross += p.gross;
    q.left = q.left === null || p.left === null ? null : q.left + p.left;
    q.dash = q.dash ?? (p.left === null ? x.afterSetOffDash ?? p.rateMissing ?? 'not known' : null);
    merged.set(k, q);
  }
  const deckPools: TaxPoolRow[] = [...merged.values()].sort((a, b) => b.gross - a.gross).map((q, i) => {
    const k = `dp${i}`; const p = q.p; const used = q.left === null ? null : q.gross - q.left; const why = q.dash ?? 'not known';
    return {
      key: k, client: null, cls: p.cls, term: p.term === 'LT' ? 'Long term' : 'Short term', rate: p.rate !== null ? `${ratePct(p.rate)}${p.s198 ? '*' : ''}` : (p.label || '\u2014'),
      gross: m(`${k}.gross`, q.gross), used: used === null ? { figure: m(`${k}.used`, null, why) } : used > 1e-9 ? { figure: m(`${k}.used`, -used) } : { text: '\u2014' },
      left: m(`${k}.left`, q.left, why), tax: p.rate !== null ? { figure: m(`${k}.tax`, q.left === null ? null : q.left * p.rate, why) } : { text: p.label || '\u2014' },
    };
  });
  const exemptionRow = F.s198Gains !== null && F.s198Gains > 1e-9 && hl.length === 1 ? {
    label: 'Less: Sec 198 exemption',
    sub: exWhyOf(hl[0]!) ? exWhyOf(hl[0]!)! : `${rs(hl[0]!.exemption.limit.kind === 'value' ? hl[0]!.exemption.limit.v : 0)} a year less ${usedRs(hl[0]!)} already used${fromOf(hl[0]!) ? `, ${FROM_REPORT}` : ''}`,
    rate: `${ratePct(h.exRate ?? 0)}*`, left: m('h.exRow', F.exAfter === null ? null : -F.exAfter, dash), tax: m('h.exRowTax', F.exAfterTax === null ? null : -F.exAfterTax, dash),
  } : (F.s198Gains !== null && F.s198Gains > 1e-9 ? {
    label: 'Less: Sec 198 exemption', sub: 'each client’s own', rate: `${ratePct(h.exRate ?? 0)}*`,
    left: m('h.exRow', F.exAfter === null ? null : -F.exAfter, dash), tax: m('h.exRowTax', F.exAfterTax === null ? null : -F.exAfterTax, dash),
  } : null);
  const usedT = F.ltUsed === null || F.stUsed === null ? null : F.ltUsed + F.stUsed;
  const gross = (F.ltGains ?? 0) + (F.stGains ?? 0);
  const foot = {
    label: `Losses available: ${m('h.ltL', F.ltLosses).display.text} long term, ${m('h.stL', F.stLosses).display.text} short term`,
    gross: m('h.gross', gross), used: m('h.used', usedT === null ? null : -usedT, dash),
    left: m('h.left', usedT === null || F.exAfter === null ? null : gross - usedT - F.exAfter, dash), tax: m('h.taxAfterF', F.taxAfter, dash),
  };
  const lossLine = lossesLeftOut(fromReport?.losses ?? [], hl, labelOf);
  const warnings: string[] = lossLine === null ? [] : [lossLine];
  const un = hl.filter((x) => (x.figures.ltUnused ?? 0) + (x.figures.stUnused ?? 0) > 1e-9);
  if (un.length) {
    const lu = F.ltUnused ?? 0; const tu = lu + (F.stUnused ?? 0);
    warnings.push(`${m('h.un', tu).display.text} of losses cannot be set off this year${multi ? `: ${un.map((x) => `${labelOf(x.clientId)} ${m('h.unc', (x.figures.ltUnused ?? 0) + (x.figures.stUnused ?? 0)).display.text}${(x.figures.ltUnused ?? 0) > 1e-9 ? ` (${m('h.unlc', x.figures.ltUnused).display.text} long term)` : ''}`).join('; ')}` : (lu > 1e-9 ? ` (${m('h.unl', lu).display.text} long term)` : '')}. ${multi ? 'Each can be carried forward in that person’s own return' : 'It can be carried forward'} for up to eight tax years, provided the return is filed by the due date. A short-term loss can then be set off against any capital gain; a long-term loss only against long-term gains.`);
  }
  if (F.unquantifiedPools) {
    const n = F.unquantifiedPools;
    warnings.push(`${n} gain pool${n === 1 ? '' : 's'} totalling ${m('h.uq', F.unquantifiedGain).display.text} ${n === 1 ? 'is' : 'are'} taxed at the slab rate, so no tax figure is computed for ${n === 1 ? 'it' : 'them'}${F.slabSheltered !== null && F.slabSheltered > 1e-9 ? `; losses set off against ${n === 1 ? 'it' : 'them'} (${m('h.ss', F.slabSheltered).display.text}) save tax at the client’s slab rate, which is not in the saving above` : ''}. The tax and saving above are therefore a floor, not the whole book.`);
  }
  if ((F.noSetOffGain ?? 0) > 1e-9 || (F.noSetOffLoss ?? 0) > 1e-9) {
    warnings.push(`Crypto gains and losses are kept out of set-off, as the reckoner is silent on them (confirm with the tax adviser): no loss is set against a crypto gain${(F.noSetOffGain ?? 0) > 1e-9 ? ` (${m('h.nsg', F.noSetOffGain).display.text}, taxed in full before and after)` : ''}, and a crypto loss${(F.noSetOffLoss ?? 0) > 1e-9 ? ` (${m('h.nsl', F.noSetOffLoss).display.text})` : ''} reduces no other gain, is not carried forward and is not listed as a holding to sell.`);
  }
  // the new build's labels where the live assumed a default (PD-07, Q-52): which clients and why
  const clientWarn: string[] = [];
  /** The same for the slide: a client reads it, so it never tells the analyst what to do. */
  const deckWarn: string[] = [];
  for (const x of hl) {
    const say = (screen: string, slide = screen): void => { const who = multi ? `${labelOf(x.clientId)}: ` : ''; clientWarn.push(`${who}${screen}`); deckWarn.push(`${who}${slide}`); };
    if (x.afterSetOffDash) say(`the figures after set-off are a dash: ${noCodes(x.afterSetOffDash)}.`);
    if (x.exemptionApplied !== 'applied' && (x.figures.s198Gains ?? 0) > 1e-9) {
      const not = `exemption not applied: ${noCodes(exWhyOf(x) ?? 'the amount already used this tax year is not known')}.`;
      say(not, fromOf(x)?.why ? `exemption not applied: ${NOT_KNOWN_ON_SLIDE}.` : not);
    }
  }
  warnings.push(...clientWarn);
  const sentences: string[] = [];
  const t = S.summary.totals.notSplit;
  const lo: string[] = [];
  if (t['per-security'].n) lo.push(`${t['per-security'].n} PMS (${m('h.lo1', t['per-security'].cmv).display.text})`);
  const lop = (n: number, one: string, many: string, cmv: number, k: string): void => { if (n > 0) lo.push(`${n} ${n === 1 ? one : many} (${m(k, cmv).display.text})`); };
  const pt = t['pass-through']; const fl = t['fund-level'];
  lop(pt.n - pt.assumedN, 'Category I or II AIF', 'Category I or II AIFs', pt.cmv - pt.assumedCmv, 'h.lo2');
  lop(pt.assumedN, 'AIF treated as Category I or II', 'AIFs treated as Category I or II', pt.assumedCmv, 'h.lo3');
  lop(fl.n - fl.ruledN, 'Category III AIF', 'Category III AIFs', fl.cmv - fl.ruledCmv, 'h.lo4');
  lop(fl.ruledN, 'AIF treated as Category III', 'AIFs treated as Category III', fl.ruledCmv, 'h.lo5');
  if (lo.length) sentences.push(`Left out of the harvest, as they have no investor-level long- or short-term split (see the notes above): ${lo.join(', ')}.`);
  const unnamed = S.clientId === undefined ? review.holdings.filter((x) => x.clientId === null).length : S.clientId === null ? S.positions.length + S.unreconciled.length + S.unmapped.length : 0;
  if (unnamed) sentences.push(`${unnamed} holding${unnamed === 1 ? ' has' : 's have'} no client name; they are treated as one person for the set-off and the exemption.`);
  const cands: HarvestCandidate[] = 'byClient' in h ? h.candidates : h.candidateDetail;
  const candidates: TaxCandidateRow[] = cands.map((c, i) => ({
    key: `x${i}`, name: c.name, client: labelOf(c.clientId), cls: c.cls, cmv: m(`x${i}.cmv`, c.cmv),
    lt: c.ltLoss > 0 ? m(`x${i}.lt`, c.ltLoss) : null, st: c.stLoss > 0 ? m(`x${i}.st`, c.stLoss) : null, total: m(`x${i}.total`, c.ltLoss + c.stLoss),
  }));
  const ct = cands.reduce((a, c) => ({ cmv: a.cmv + c.cmv, lt: a.lt + c.ltLoss, st: a.st + c.stLoss }), { cmv: 0, lt: 0, st: 0 });
  const asOf = (x: HarvestLocal): string => {
    const k = clientKeyOf(x.clientId);
    return `slab rate ${x.slab.pct === null ? 'not set' : `${x.slab.pct}%`}${choice.slab[k] === undefined && x.slab.pct !== null ? ' (assumed)' : ''}, Sec 198 exemption already used this tax year ${x.exemption.used.kind === 'value' ? usedRs(x) : 'not known'}${choice.used[k] === undefined && x.exemption.used.kind === 'value' ? (fromOf(x) ? ` (${FROM_REPORT})` : ' (assumed)') : ''}`;
  };
  const same = hl.every((x) => asOf(x) === asOf(hl[0]!));
  const deckNotes = [
    `Assumptions for this harvest${multi && same ? ' for each client' : ''}: ${same ? asOf(hl[0]!) : hl.map((x) => `${labelOf(x.clientId)}, ${asOf(x)}`).join('; ')}. The slab rate only orders the set-off; slab-rate gains get no tax figure.`,
    ...(lossLine === null ? [] : [lossLine]),
    `Losses available: ${m('h.ltL', F.ltLosses).display.text} long term, ${m('h.stL', F.stLosses).display.text} short term.${multi ? ' Set-off is worked out for each client on their own and added up; one client\u2019s loss is never set against another client\u2019s gain.' : ''} A short-term loss may be set against both heads; a long-term loss only against long-term gains. Losses go first to the gains taxed at the highest rate; Sec 198 gains inside the exemption are reached last.`,
    ...(exemptionLine ? [exemptionLine] : []),
    // the live deck's own sentences (08_exporters.js), which never point to the screen ("above", "enter")
    ...(un.length ? [`${m('d.un', (F.ltUnused ?? 0) + (F.stUnused ?? 0)).display.text} cannot be set off this year${multi ? ` (${un.map((x) => `${labelOf(x.clientId)} ${m('d.unc', (x.figures.ltUnused ?? 0) + (x.figures.stUnused ?? 0)).display.text}`).join('; ')})` : ''}. It can be carried forward for up to eight tax years${multi ? ' in that person\u2019s own return' : ''}, provided the return is filed by the due date; a short-term loss can then be set off against any capital gain, a long-term loss only against long-term gains.`] : []),
    ...(F.unquantifiedPools ? [`${F.unquantifiedPools} pool(s) totalling ${m('d.uq', F.unquantifiedGain).display.text} are at the slab rate, so the tax shown is a floor${F.slabSheltered !== null && F.slabSheltered > 1e-9 ? `; losses set against them (${m('d.ss', F.slabSheltered).display.text}) save tax at the slab rate, not counted in the saving` : ''}.`] : []),
    ...((F.noSetOffGain ?? 0) > 1e-9 || (F.noSetOffLoss ?? 0) > 1e-9 ? [`Crypto gains and losses are kept out of set-off, as the tax reckoner is silent on them (confirm with the tax adviser): no loss is set against a crypto gain${(F.noSetOffGain ?? 0) > 1e-9 ? ` (${m('d.nsg', F.noSetOffGain).display.text}, taxed in full)` : ''}, and a crypto loss${(F.noSetOffLoss ?? 0) > 1e-9 ? ` (${m('d.nsl', F.noSetOffLoss).display.text})` : ''} reduces no other gain and is not carried forward.`] : []),
    ...deckWarn,
    ...(lo.length ? [`Left out, as not split into long and short term: ${lo.join(', ')}.`] : []),
    ...(unnamed ? [`${unnamed}${unnamed === 1 ? ' holding with no client name is treated as one person.' : ' holdings with no client name are treated as one person.'}`] : []),
  ];
  return {
    multi, deckPools, deckNotes,
    kpis: { before: vFig('h.before', h.taxBefore, unit), after: vFig('h.after', h.taxAfter, unit), saving: vFig('h.saving', h.saving, unit) },
    lead, assumptions, assumptionNote, exemptionLine, pools, exemptionRow, foot, warnings, sentences, candidates,
    candidateTotal: cands.length ? { n: cands.length, cmv: m('xt.cmv', ct.cmv), lt: ct.lt > 0 ? m('xt.lt', ct.lt) : null, st: ct.st > 0 ? m('xt.st', ct.st) : null, total: m('xt.total', ct.lt + ct.st) } : null,
    footnotes: [
      '* Long-term gains under Sec 198 (listed equity shares, equity-oriented funds, REIT and InvIT units, where Securities Transaction Tax is paid) are taxed at 12.5% only above ₹1.25 lakh a year: one limit per person, applied after losses are set off. Other long-term gains are taxed at 12.5% on the whole gain.',
      '** Tax implication excludes cess & surcharge',
      ...(gf ? [`*** ${TAX_GRANDFATHER_NOTE}`] : []),
    ],
  };
}
