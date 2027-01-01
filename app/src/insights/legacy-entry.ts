// The current dashboard's entry to the shared insight engine (W-206, CR-0020 part B). scripts/build-insights-legacy.mjs
// bundles this file, the legacy adapter, the engine and the CIO pages' view-models into one IIFE that index.html's engine
// block carries as ENGINE.insights (tools/patches/2026-12-21-cr0020-cio-engine.js). The page's screen and deck reach the
// engine only through these functions, so both dashboards print the pages from ONE logic: the same tests, selection,
// language and view-models; only the adapter differs. Pure: nothing here reads a browser global.

import { INSIGHTS_VERSION, runInsights, printPage, type InsightRun } from './index.ts';
import { legacyDateIso, legacyFactsOf, type LegacyFactsInput } from './legacy-adapter.ts';
import type { PortfolioFacts } from './facts.ts';
import { buildStockIndex } from '../engine/lookthrough/company.ts';
import {
  CIO_DECK_DEFAULT, CIO_NO_EQUITY_FUND, CIO_PAGE1_TITLE, CIO_PAGE2_TITLE, CIO_STALE, cioDeckPage1, cioEditOf, cioPage1Shown, cioPage1VM, cioPage2VM, fundsInParts,
  type CioItemVM, type CioPage1VM, type CioPage2VM, type CioState,
} from '../views/cio-pages-vm.ts';
import { deck2Plan } from './legacy-deck.ts';
import { onSharesHeld } from '../commentary/net-equity.ts'; // CR-0076
import { pageOnShares, sheetOnShares } from '../views/shares-held.ts';
import { STATUS } from '../model/status.ts';
import type { MissingValue } from '../model/value.ts';
import type { ArbitrageParts, ScopeLookthrough } from '../model/lookthrough.ts';
import { lintText } from '../exports/pptx/text-lint.ts';
import { evidenceTextLint } from './evidence-labels.ts';
import { cioPage1Sheet, cioPage2Sheet } from '../exports/xlsx/sheets/cio-pages.ts';
import type { CellSpec, SheetSpec } from '../exports/xlsx/spec.ts';

export const LEGACY_INSIGHTS_VERSION = `${INSIGHTS_VERSION}+legacy@1`;

export type LegacyRun = { run: InsightRun; facts: PortfolioFacts };

/** CR-0076, W-325: what the page's engine says of a scope's arbitrage funds (computeReview equityAnalytics): `arbitrage.funds`, each fund
 * in its two parts, by its record and its name; `shares`, the equity block on the shares alone, with `why` where none is left. */
type LegacyArbitrage = {
  arbitrage?: { funds: ReadonlyArray<{ key: string; name: string } & Omit<ArbitrageParts['funds'][number], 'holdingId'>> };
  shares?: { hasData: boolean; why?: string };
};
/** The adapter's facts with what an arbitrage fund changes, by the new dashboard's own functions (views/cio-pages-vm.ts factsOfScope): a size,
 * a sector and a company are shares of the shares held, and each such fund counts by its two parts. It is here and not in the page's
 * glue: the adapter reads a fund whose record lists no share as one nobody looked through, and only the facts can say otherwise. */
function factsOf(input: LegacyFactsInput): PortfolioFacts {
  const { arbitrage, shares }: LegacyArbitrage = input.model?.equityAnalytics ?? {};
  if (!arbitrage?.funds.length || !shares) return legacyFactsOf(input);
  const facts = legacyFactsOf({ ...input, model: { ...input.model, equityAnalytics: shares } });
  const funds = facts.holdings.flatMap((h) => arbitrage.funds.filter((f) => f.key === h.fundKey && f.name === h.name).slice(0, 1).map((f) => ({ ...f, holdingId: h.id })));
  const none: MissingValue | null = shares.hasData ? null : { kind: 'missing', status: STATUS.NOT_APPLICABLE, reason: shares.why ?? '' };
  const scope = { arbitrage: { funds, sharesAlone: { exposure: none ?? { kind: 'value' } } } } as unknown as ScopeLookthrough;
  return fundsInParts(none ? { ...facts, equityPositions: none, detail: { ...facts.detail!, equity: none } } : facts, scope, true);
}

/** The engine on one scope of the current page. */
export function run(input: LegacyFactsInput): LegacyRun {
  const facts = factsOf(input), made = runInsights(facts);
  return { run: onSharesHeld(facts) ? { ...made, text: pageOnShares(facts, made.text) } : made, facts };
}

/** Page 1's view-model with the analyst's edits and ticks (the same view-model the new dashboard's section 3 draws). */
export const page1 = (r: LegacyRun, st: CioState): CioPage1VM | null => (onSharesHeld(r.facts) ? cioPage1Shown(r, st) : cioPage1VM(r, st)); // CR-0076
/** Page 2's view-model (section 4 of the new dashboard). */
export const page2 = (r: LegacyRun) => cioPage2VM(r);
/** The deck's content of page 1: the ticked items as the analyst left them; an edit that is stale or fails the deck's own
 * text check is set aside and the engine's text prints (C-44's rule). */
export const deckPage1 = (vm: CioPage1VM) => cioDeckPage1(vm, (t) => lintText([{ text: t, context: 'text' }]).length === 0);
/** The page-2 slides of the current dashboard's deck, measured (W-221; legacy-deck.ts): every category and fund, the first
 * six pairs and companies with a line saying how many of how many. */
export const deckPage2 = (vm: CioPage2VM) => deck2Plan(vm);
/** The record of an analyst's edit (the page keeps it with the finding's ids and fingerprint). */
export const editOf = (item: Pick<CioItemVM, 'key' | 'testIds' | 'fingerprint' | 'generated'>, scopeKey: string, text: string) => cioEditOf(item, scopeKey, text);
/** The company identity's stock index over STOCK_RET (built once by the page). */
export const stockIndex = (stockRet: unknown) => buildStockIndex(stockRet as never);
/** Plain text of both pages of a run (the regression tests compare it). */
export const pagesText = (r: LegacyRun): string => [r.run.text.page1, r.run.text.page2].map((p) => (p ? printPage(p) : '')).join('\n----\n');

export const words = { page1Title: CIO_PAGE1_TITLE, page2Title: CIO_PAGE2_TITLE, stale: CIO_STALE, noEquityFund: CIO_NO_EQUITY_FUND, deckDefault: CIO_DECK_DEFAULT };
export const version = LEGACY_INSIGHTS_VERSION;
/** The shared lint of evidence text (W-205 round 5): null, or what id-like text it found. */
export const lintEvidence = (text: string): string | null => evidenceTextLint(text);
/** The page's as-on text ("30 Sep 2026") as an ISO day, or null. */
export const isoDate = (s: unknown): string | null => legacyDateIso(s);

/** A sheet for the current page's workbook (SheetJS array of arrays): the header row, the rows' values, each column's width
 *  and hidden flag, and per cell its number format key (pct, money, int) where it has one. */
export type LegacySheet = { name: string; header: string[]; rows: Array<Array<string | number | null>>; fmts: Array<Array<string | null>>; widths: number[]; hidden: boolean[] };
function flat(spec: SheetSpec): LegacySheet {
  const val = (c: CellSpec): string | number | null => (c === null ? null : c.kind === 'fx' ? c.cached : c.v);
  const fmt = (c: CellSpec): string | null => (c === null || c.kind === 'str' ? null : c.style?.fmt ?? null);
  return {
    name: spec.name, header: spec.columns.map((c) => c.header), rows: spec.rows.map((r) => r.map(val)), fmts: spec.rows.map((r) => r.map(fmt)),
    widths: spec.columns.map((c) => c.width ?? 14), hidden: spec.columns.map((c) => !!(c as { hidden?: boolean }).hidden),
  };
}
/** The new dashboard's two CIO sheets (exports/xlsx/sheets/cio-pages.ts) from the same run and the analyst's edits and ticks. */
export const sheets = (r: LegacyRun | { why: string } | null, st: CioState, scopeLabel: string): LegacySheet[] => {
  const x = { scopeLabel, run: r as never, state: st };
  const say = (t: SheetSpec): SheetSpec => (r && 'facts' in r ? sheetOnShares(r.facts, t) : t); // CR-0076
  return [flat(say(cioPage1Sheet(x))), flat(say(cioPage2Sheet(x)))];
};
