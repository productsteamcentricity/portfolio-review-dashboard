// A31 (plan M9a, workflow W-7): the deck the screen's picker downloads. One build path for the page (ui/wiring.ts) and
// the Node tests: the slide plan of views/deck-picker-vm.ts, the content renderers of every slide the plan can offer
// (C-08, C-21, C-22, C-24; A33: C-11, C-15, C-16, C-17; A35: C-13, C-14, C-07), and frame-build.ts's buildSelectedDeck (never buildDeckFromIds: review follow-up 4), in
// mode 'preview' with the one marker DECK_PREVIEW_MARKER on a preview build, and in mode 'final' with no marker on a release
// build (W-189). Every deck carries the approved disclaimer (config/disclaimer.json). Every view-model is made from the input's review at the time of the call, so a deck
// holds nothing of an earlier review (architecture §15 "Export isolation").
//
// After the build the file is scanned: on a preview build every slide must show the marker's own text (review follow-up:
// the scan looks for the constant's text, not only the marker shape's name); on a release build no part of the file (a
// slide, its notes, or any other part) may hold it (scanNoMarker, W-189).

import { contributorsVMOf } from '../../views/returns.ts';
import type { OverviewVM } from '../../views/overview-vm.ts';
import { deckOverviewNotes, NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from '../../views/notes.ts';
import type { Review } from '../../model/review.ts';
import type { ReviewReturns } from '../../engine/returns/review-returns.ts';
import type { PptxLib } from './deck.ts';
import type { Logo } from './chrome.ts';
import { cambria } from './measure.ts';
import { xmlSafe } from './postprocess.ts';
import { buildSelectedDeck, type ContentRenderer, type SelectedDeck, type SlideNumbering } from './frame-build.ts';
import { resolveSelection, type Selection, type SelectionRequest } from './deck-picker.ts';
import { RENDERED_COMPONENTS } from './manifest.ts';
import { DECK_ONLY, DRAWN_HERE, IN_NO_DECK } from './client-plan.ts';
import { renderC08 } from './components/C-08-allocation-slide.ts';
import { renderC09, renderC10 } from './components/C-09-client-allocation.ts';
import { c21Renderer } from './components/C-21-holdings-sheet.ts';
import { c22Renderer } from './components/C-22-performance-sheet.ts';
import { c20Renderer } from './components/C-20-portfolio-quants.ts';
import { c24Renderer } from './components/C-24-fund-irr.ts';
import { c26Renderer } from './components/C-26-current-vs-sample.ts'; // W-179
import { c11Renderer } from './components/C-11-amc-allocation.ts';
import { c15Renderer } from './components/C-15-analytics-equity.ts';
import { c16Renderer } from './components/C-16-analytics-debt.ts';
import { c17Capacity, c17Renderer, c17Shown } from './components/C-17-overlap-matrix.ts';
import { c13LeftOutKeys, c13Renderer, deckTextOf } from './components/C-13-observations-narrative.ts';
import { c14SwotRenderer } from './components/C-14-swot.ts';
import { deckGlanceOf, deckSwotOf } from '../../views/deck-picker-vm.ts';
import { glanceIncluded, renderGlance } from './components/C-13-glance.ts';
import { c04Renderer } from './components/C-04-market-update.ts';
import { taxRenderers } from './components/C-34-taxation.ts'; // W-176
import { c25Renderer } from './components/C-25-cost-analysis.ts'; // W-175
import { portfolioCost } from '../../engine/cost.ts';
import { buildCostVM } from '../../views/cost-vm.ts';
import { c12Renderer } from './components/C-12-ips-compliance.ts'; // W-180
import { ipsVMOf } from '../../views/ips-vm.ts';
import { deckNameOf, NO_DECK_NAMES } from '../../views/deck-names.ts'; // CR-0037
import { isProfile, profileNameOf } from '../../views/profile-choice.ts'; // CR-0037
import { DEFAULT_FAMILY_LABEL } from '../../views/labels.ts';
import { c18Renderer } from './components/C-18-mf-overview.ts'; // W-181
import { c19Renderer } from './components/C-19-mf-analysis.ts';
import { deckMfaVM } from '../../views/deck-picker-vm.ts';
import { C07_ID, renderSnapshot } from './components/C-07-snapshot.ts'; // CR-0050
import { deckWords, withoutRepeats } from '../../commentary/observations.ts';
import { deckMoney, deckPct, slideUnit } from './deck-format.ts';
import { uploadSentence } from './deck-notes.ts';
import { equityDate } from './components/C-15-analytics-equity.ts';
import type { ObservationsVM } from '../../views/observations-vm.ts';
import type { Composition } from '../../observations/compose.ts';
import { negativeMfSentence } from './deck-reasons.ts';
import type { Holding } from '../../model/holding.ts';
import { displayText } from './components/C-21-holdings-sheet.ts';
import { plainText, unitName, type CellDisplay } from '../../views/format.ts';
import { Said } from '../../commentary/say.ts';
import type { AmcVM, OverlapVM } from '../../views/overlap-vm.ts';
import type { Measure } from './measure.ts';
import { RULES } from '../../observations/rules/index.ts';
import { debtVM, equityVM, type LookthroughViewOptions } from '../../views/lookthrough.ts';
import { buildOverlapVM } from '../../views/overlap.ts';
import { buildAmcVM } from '../../views/amc.ts';
import { selectOverlap, tickedFunds } from '../../engine/overlap.ts';
import { sharesOf } from '../../engine/lookthrough/block.ts'; // CR-0076
import type { HoldingLookthrough, ScopeLookthrough } from '../../model/lookthrough.ts';
import { buildHoldingsVM, CLIENT_NEGATIVE_TOTAL_NOTE } from '../../views/holdings.ts';
import { DECK_PREVIEW_MARKER, deckLookthroughOf, deckObservationsOf, type DeckObservations, deckPerformanceVM, deckQuantsVM, deckPlanOf, type DeckInputs, type DeckPlan } from '../../views/deck-picker-vm.ts';
import disclaimerConfig from '../../config/disclaimer.json' with { type: 'json' };
import { frameDeckFileName } from '../../views/labels.ts';
import { overlapUploadItems, readsLookthrough, scopeUploadItems, type ObservationUpload, type UploadItem } from '../upload-marks.ts';
// W-177: the With Rebalancing slides (the plan applied) and the post variants of C-15, C-16 and C-17
import { c23Renderer, type C23VM } from './components/C-22-performance-sheet.ts';
import { C27_TITLE, C28_TITLE, C29_TITLE, c27KeepsTax, c27Renderer, c28Renderer, c29Renderer, soldWhole } from './components/C-27-rebalancing.ts';
import { c39Renderer, c39StagesOf } from './components/C-39-plan-tax.ts'; // CR-0063; CR-0067: the two ways beside its text
import { noPlanTax, PLAN_TAX, planTaxActionsNote, planTaxPlace, planTaxSaid, type PlanTaxPlace } from '../../views/plan-tax-vm.ts';
import { c32Renderer } from './components/C-32-plan-stages.ts'; // CR-0067
import { c40Renderer } from './components/C-40-ai-analyst.ts'; // W-178
import type { PostVariant } from './components/C-15-analytics-equity.ts';
import { rbDeckVMs, type RbDeckVMs } from '../../views/rebalancing-after-screen.ts';
import { RB, type AfterPlan, type ProposedPerfVM } from '../../views/rebalancing-after.ts';
import { CARRIED_PAISE } from '../../engine/scenario.ts'; import { smallSum } from '../../views/worksheet-vm.ts'; // CR-0070 (D487, D510)
import { highestPair, overlapInsight } from '../../views/insights.ts';
import { deckAmcInsight, deckAssetInsight, deckEquityInsight } from '../../commentary/insight-lines.ts'; // W-187 item 3; CR-0041
// CR-0020 (W-202): the two CIO pages
import { observationBullets } from '../../commentary/slide.ts'; // CR-0041
import { deckRun, openingOf, regularGaps, saidOf } from '../../commentary/page1.ts';
import { fundsHeld, shareAfter } from '../../commentary/plan-outcome.ts';
import { ADVISER_PLAN, adviserPlan, analystPlan, cardsBesidePlans, everyPlan, glanceOnHouses, LEFT_ALONE, NOT_ADDED_TO, ONE_STAYS, partsOf, shiftOf, type PlanOnDeck, type Shift, type Target, type CompanyAfter } from '../../commentary/plan.ts'; // CR-0047
import { leftOutNotes } from '../../commentary/net-equity.ts';
import { PART_KNOWN, snapshotDesign, type Side, type SnapshotDesign } from '../../commentary/snapshot-design.ts'; // CR-0050
import { alphaOf, returnOf, weightedMeasures } from '../../views/snapshot-measures.ts';
import { fundName } from '../../insights/language/format.ts';
import { inDeckUnit } from '../../commentary/fund-quality.ts';
import { costSlideOf, type CostSlideVM } from '../../commentary/cost-efficiency.ts'; // CR-0055
import { c47Renderer } from './components/C-47-cost-efficiency.ts';
import { c44Renderer } from './components/C-44-portfolio-observations.ts';
import { c45MatrixLine, c45Renderer, c45TwoDecimals } from './components/C-45-funds-same-job.ts';
import { cioPage1VM, cioPage2VM, companiesAfter, equityNet, type CioRun } from '../../views/cio-pages-vm.ts';
import { oneNamePage2 } from '../../views/one-name.ts'; // CR-0088
import { lintText } from './text-lint.ts';
import { C54_POST_ID, C54_PRE_ID, c54Renderer, type C54Input } from './components/C-54-weighted-analytics.ts'; // CR-0052
import { c55Renderer } from './components/C-55-rebalance-why.ts';
import { C56_ID } from './components/C-56-logo-page.ts'; // CR-0062
import { changeParagraphs, currentParagraphs, type Paragraph } from '../../commentary/rebalancing-analytics.ts';
import { equityKnownOf, fundBookKnown, fundBookKnownOf } from '../../commentary/net-equity.ts';
import { switchesOf, switchMarks, type SchemeSwitch } from '../../commentary/scheme-switch.ts';
import { equityLooked, rebalancingAnalytics } from '../../views/rebalancing-analytics-vm.ts';
import { weightedBeforeAfter, type AnalyticsSide } from '../../views/weighted-analytics.ts';
import { c46Renderer, C46_PAGE_OF } from './components/C-46-cio-reading.ts'; // W-211
import { cioStage2PageVM, s2DeckPage } from '../../views/cio-stage2-vm.ts';
import { c50Renderer, C50_PAGE_OF } from './components/C-50-cio-stage3.ts'; // W-232
import { cioStage3PageVM, s3DeckPage } from '../../views/cio-stage3-vm.ts';

/** CR-0043: the current slide's line, said of the portfolio after the plan (it opens with a sector's name). */
const afterThePlan = (t: string | null): string | null => (t === null ? null : `After the plan, ${t}`);
/** CR-0047: the plans the slides of a deck show: the adviser's (C-27, C-28, C-29) and the AI Analyst's draft (C-40). */
export function deckPlans(inp: Pick<DeckInputs, 'scenario' | 'review' | 'lookthrough'> & Partial<Pick<DeckInputs, 'cio'>>, ids: readonly string[]): PlanOnDeck[] {
  const after = inp.scenario?.after, P = inp.scenario?.aiAnalyst;
  const held = new Set<string>(inp.review.holdings.map((h) => h.id));
  const sectors = (x: ScopeLookthrough | null | undefined): Map<string, number> => new Map(((x ? sharesOf(x) : null)?.sectors.lines ?? []).flatMap((l) => (l.pct.kind === 'value' ? [[l.label.trim().toLowerCase(), l.pct.v] as const] : [])));
  const cur = after?.curScope ?? (inp.lookthrough ? deckLookthroughOf(inp, 'family') : null), now = sectors(cur), then = sectors(after?.postScope);
  /* CR-0076: the shares of an arbitrage fund counted by its two parts are cash: a plan that adds to one leans to no sector, and the sectors
     are compared on the shares alone (D527) */
  const asCash = new Set<string>([cur, after?.postScope].flatMap((x) => x?.arbitrage?.funds ?? []).map((f) => f.holdingId));
  /** Whether one of the holdings a plan adds to has more of the sector, inside its equity, than the equity of the portfolio. */
  const heavier = (records: readonly HoldingLookthrough[], added: ReadonlySet<string>): Shift['leansTo'] => (sector) => {
    const key = sector.trim().toLowerCase(), own = now.get(key);
    return own !== undefined && records.some((r) => added.has(r.holdingId) && !asCash.has(r.holdingId) && (r.equity?.weightPct ?? 0) > 0 && (r.equity!.sectors.find((w) => w.label.trim().toLowerCase() === key)?.pct ?? 0) > own);
  };
  const shift = (): Shift => {
    const cmv = (h: Holding | undefined): number => (h && h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0);
    const was = new Map(inp.review.holdings.map((h) => [h.id as string, h])), is = new Map(after!.outcome.after.map((h) => [h.id as string, h]));
    const adds = heavier(after!.postHoldings ?? [], new Set(after!.outcome.changes.filter((c) => c.after > c.before).map((c) => c.holdingId as string)));
    const unknown = !equityKnownOf(inp.review.holdings, inp.lookthrough?.holdings) || !equityKnownOf(after!.outcome.after, after!.postHoldings);
    return { unknown, ...shiftOf([...new Set([...was.keys(), ...is.keys()])].map((id) => ({ cls: (is.get(id) ?? was.get(id))!.assetClass, before: cmv(was.get(id)), after: cmv(is.get(id)) })),
      (sector) => { const key = sector.trim().toLowerCase(), [a, b] = [now.get(key), then.get(key)]; return adds(sector) || (a !== undefined && b !== undefined && Number(b.toFixed(2)) > Number(a.toFixed(2))); }) };
  };
  const switches = after ? switchesOf(inp.review.holdings, after.outcome) : new Map<string, SchemeSwitch>(); // CR-0064: one scheme is one scheme
  /** The funds the plan adds to the portfolio, by the key and the name of their house. */
  const bought = new Map((after?.postScope?.amc.houses ?? []).flatMap((h) => {
    const funds = after!.outcome.after.filter((x) => h.holdingIds.includes(x.id) && !held.has(x.id) && !switches.has(x.id)).map((x) => plainText(x.instrumentName));
    return funds.length === 0 ? [] : [[h.key, funds] as const, [h.name, funds] as const];
  }));
  /** What the plan does to the known lines of a house, the new ones included, paise. */
  const intoHouse = (t: Target): number => {
    // CR-0064 (D451): a fund it sells whose house is not known may be of this one
    if (after!.outcome.changes.some((c) => c.after < c.before && inp.review.holdings.some((h) => h.id === c.holdingId && !fundBookKnown(h).house))) return 0;
    const ids = new Set<string>([...t.ids, ...(after!.postScope?.amc.houses ?? []).filter((h) => t.houses!.includes(h.key) || t.houses!.includes(h.name)).flatMap((h) => h.holdingIds)]);
    return after!.outcome.changes.reduce((n, c) => n + (ids.has(c.holdingId) ? c.after - c.before : 0), 0);
  };
  const run = inp.cio?.run && !('why' in inp.cio.run) ? inp.cio.run : null;
  let reads: CompanyAfter | null = null; // made when a sentence first asks
  const company: CompanyAfter = (key) => (reads ??= run && run.facts.scopeKey === 'family' && inp.cio!.refs ? companiesAfter(run.facts, inp.cio!.refs, after!) : () => null)(key);
  return [
    ...(after && ['C-27', 'C-28', 'C-29'].some((id) => ids.includes(id))
      ? [{ ...adviserPlan(after.plan.rows, [...held], bought, soldWhole(after.outcome), shift()), switches, company, ...(fundBookKnownOf(after.outcome.after).houses ? {} : { housesUnknown: intoHouse }) }] : []),
    ...(P && ids.includes('C-40') ? [analystPlan(P.recs, { classes: new Map(), leansTo: heavier(inp.lookthrough?.holdings ?? [], new Set(P.recs.flatMap((r) => r.destinations.flatMap((d) => d.holdingIds as readonly string[])))) })] : []),
  ];
}
const fundsOf = fundsHeld;
/** W-177: the post variant of an analytics slide (the live `postan` titles and sub-line, with the live rbMissNote). */
const postOf = (title: string, lead: string, miss: string): PostVariant => ({ title, lead: [miss ? `${lead} ${miss}` : lead] });
/** W-177: C-23's tables with the money proposed in each fund and the funds with no table (live renderProposedPerf), as the live
 * slide's last column (D212); the funds with no table as a note of the section (the last page's footnote, else the slide notes). */
export function c23VM(p: ProposedPerfVM): C23VM {
  const vm = p.vm!;
  const amountOf = (name: string): CellDisplay => ({ text: p.amounts.get(name)?.text ?? '', marker: null, footnoteStatus: null, negative: false });
  const existing = [...p.amounts].filter(([, a]) => a.existing).map(([name]) => name);
  const words = (onFile: boolean): string[] => p.noData.filter((u) => !!u.onFile === onFile).map((u) => `${u.name} ${u.text}${u.from ? `, proposed against ${u.from}` : ''}`);
  const noData = words(false), noTable = words(true);
  return {
    ...vm,
    noData: p.noData.map((u) => u.name),
    onFile: p.noData.filter((u) => u.onFile).map((u) => u.name),
    buckets: vm.buckets.map((b) => ({ ...b, tailHeads: [...b.tailHeads, 'Proposed'], rows: b.rows.map((r) => (r.kind === 'fund' ? { ...r, tail: [...r.tail, amountOf(r.name)] } : r)) })),
    notes: [
      ...vm.notes, ...(existing.length ? [`Already held in this portfolio: ${existing.join('; ')}.`] : []),
      ...(noData.length ? [`No performance data (${RB.proposedNoData.replace(/^These funds carry/, () => 'they carry')}): ${noData.join('; ')}.`] : []),
      ...(noTable.length ? [`${RB.noTable} (${RB.proposedNoTable.replace(/^These funds have/, () => 'they have').replace(/\.$/, () => '')}): ${noTable.join('; ')}.`] : []),
    ],
  };
}

/** W-56b C4: the words of a deck not saved because its review was removed or replaced while it was built. */
export const DECK_STALE = 'The deck was not saved: the review changed while it was being prepared.';

/** What a screen deck is built from: the plan's inputs and section 5's IRR returns (the holdings' IRR hook). */
export type ScreenDeckInput = DeckInputs & { irrReturns: ReviewReturns | null };

export type ScreenDeck =
  | { kind: 'deck'; bytes: Uint8Array; fileName: string; slideIds: string[]; slides: number; /** Where each plan slide sits in the file. */ numbering: SlideNumbering[]; selection: Selection; /** CR-0055: what the adviser is told of this file, never on a slide; absent when there is nothing to tell. */ notices?: string[] }
  | { kind: 'nothing-selected'; reason: string; selection: Selection };

/**
 * A33: the view options of section 4 (s4-analytics.tsx): the display unit, the holding names as the review gives them (the
 * same fallback as holdingNamesOf) and the MF Monitor's date.
 */
export function screenLookthroughOptions(inp: ScreenDeckInput): LookthroughViewOptions {
  const names = new Map<string, string>(inp.review.holdings.map((h) => [h.id, h.instrumentName]));
  // W-115b: `deck` (the look-through notes in their client-deck forms, views/lookthrough.ts LT_DECK); set here only, so the
  // screen (s4-analytics.tsx) and the workbook (exports/xlsx) never see it
  return { unit: inp.review.displayUnit, holdingLabel: (id) => names.get(id) ?? 'Holding without a name', ...(inp.mfAsOn ? { mfAsOn: inp.mfAsOn } : {}), deck: true };
}

/**
 * W-119b (the Moderator's decision D33 confirmed in Set 11, "the pointer is fixed", under the owner's delegation of 10 Dec
 * 2026; he can overturn it): what the Review Snapshot (C-07) and the SWOT slide (C-14) of ONE deck may point to on the
 * Observations slide. `leftOut`: the keys of the cards C-13 leaves out (c13LeftOutKeys, the code C-13 itself runs before it
 * pages), empty when the deck has no C-13 (C-07 then says "not in this deck" for every card anyway); `narrativeIds`: the
 * observation ids C-13 prints (W-66b B4: narrative cards with a text), without the left-out ones. Computed once a deck.
 */
export function observationPointers(vm: ObservationsVM, c13InDeck: boolean, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: ObservationUpload, composition?: Pick<Composition, 'shown' | 'qualifiers'>, c13ExtraNotes?: readonly string[]): { leftOut: ReadonlySet<string>; narrativeIds: ReadonlySet<string> } {
  // W-115a1: with the composition, so C-13's plan measures the deck's data-quality lines it prints (deck-reasons.ts)
  // W-115d1a: with C-13's extra protected notes of THIS deck, so the plan measures the notes the slide prints
  const leftOut = c13InDeck ? c13LeftOutKeys(vm, scopeLabel, asOnText, measure, upload, composition, c13ExtraNotes) : new Set<string>();
  const narrativeIds = new Set(vm.groups.flatMap((g) => g.items).filter((c) => !('leftOut' in deckTextOf(c)) && !leftOut.has(c.key)).map((c) => c.id));
  return { leftOut, narrativeIds };
}

/** CR-0050: what the Review Snapshot says of a scope in a deck of these slides: each figure from the view-model of its own slide, and
 * after the plan from the proposed slides', when the deck shows an adviser's plan that moves money. */
export function snapshotOf(inp: ScreenDeckInput, scope: DeckPlan['scope'], ids: readonly string[]): { design: SnapshotDesign; now: Side; after: Side | null; read: boolean; /** The scope's own total market value; null: not known. */ total: number | null } {
  /** The funds the current Overlap Matrix slide shows. */
  const pairsNow = (x: ScopeLookthrough | null): OverlapVM | null => {
    const sel = x && x.overlap.unavailable === null ? tickedFunds(x.overlap, inp.overlap.selected) : [];
    return x && sel.length >= 2
      ? c17Shown(buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: sel, thresholdPct: inp.overlap.thresholdPct }), holdings: inp.review.holdings, unit: inp.review.displayUnit }), c17Capacity(cambria)).vm
      : null;
  };
  const amcOf = (x: ScopeLookthrough | null, holdings: readonly Holding[]): AmcVM | null =>
    (x && (x.amc.houses.length > 0 || x.amc.notGiven !== null) ? buildAmcVM({ amc: x.amc, holdings, unit: inp.review.displayUnit }) : null);
  const x = deckLookthroughOf(inp, scope.key), opts = screenLookthroughOptions(inp), held = inp.review.holdings;
  const client = scope.kind === 'client'
    ? buildHoldingsVM(inp.review, { returns: inp.irrReturns, deck: true }).clients.find((c) => scope.clientIds.includes(c.key)) ?? null : null;
  const now: Side = { equity: x ? equityVM(x, opts) : null, debt: x ? debtVM(x, opts) : null, amc: amcOf(x, held), overlap: pairsNow(x), funds: fundsOf(x, held) };
  const own = inp.scenario?.after && ['C-27', 'C-28', 'C-29'].some((id) => ids.includes(id)) && scope.kind === 'family' && inp.scenario.after.outcome.changes.some((c) => c.before !== c.after) ? { a: inp.scenario.after, v: rbDeckVMs(inp, inp.scenario.after) } : null;
  // D442: no share of a fund house, and no number of funds, after a plan that leaves them not known
  const book = own && fundBookKnownOf(own.a.outcome.after);
  const after: Side | null = own && {
    equity: own.v.post.equity, debt: own.v.post.debt, amc: book!.houses ? amcOf(own.a.postScope, own.a.outcome.after) : null,
    overlap: own.v.overlap ? c17Shown(own.v.overlap, c17Capacity(cambria)).vm : null, funds: book!.funds ? fundsOf(own.a.postScope, own.a.outcome.after) : null,
  };
  const run = inp.cio?.run && !('why' in inp.cio.run) ? inp.cio.run : null, inScope = new Set<string>(run?.facts.holdings.map((h) => h.id) ?? []);
  const plans = deckPlans(inp, ids);
  const adviser = own ? plans.find((p) => p.name === ADVISER_PLAN) ?? null : null;
  /** The mutual funds the plan takes nothing from. */
  const kept = (): NonNullable<NonNullable<Parameters<typeof snapshotDesign>[0]['adviser']>['kept']> | null => {
    const less = new Set(own!.a.outcome.changes.filter((c) => c.after < c.before).map((c) => c.holdingId as string));
    const funds = new Set([...(x?.amc.houses ?? []).flatMap((h) => h.holdingIds), ...(x?.amc.notGiven?.holdingIds ?? [])] as string[]);
    const stay = held.filter((h) => funds.has(h.id) && !less.has(h.id)), cr = stay.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0), all = own!.a.outcome.totals.portfolio / 1e9;
    return cr <= 0 || all <= 0 ? null : { pct: (cr / all) * 100, return3y: returnOf(inp, new Set(stay.map((h) => h.id as string))) };
  };
  const { overview } = inp, cmv = overview.kpis.find((k) => k.id === 'cmv')?.figure.value;
  const design = snapshotDesign({
    scope: scope.kind, unit: slideUnit([...(cmv?.kind === 'value' ? [cmv.v] : []), ...(own ? [own.a.outcome.totals.portfolioAfter / 1e9] : [])]), overview, client, now,
    returns: contributorsVMOf(inp.returns, inp.review, inp.performance).scopes.find((s) => s.key === scope.key) ?? null,
    run, lead: run ? openingOf(run, inp.cio!.state, plans) : null, regularGap: run ? regularGaps(inp.performance, run.facts) : () => null, plans,
    adviser: own && adviser && after ? { plan: adviser, after, totals: own.a.outcome.totals, kept: kept(), company: adviser.company ?? (() => null), equity: equityLooked(inp, own.a), share: shareAfter(held, own.a.outcome.after) } : null,
    measures: weightedMeasures(inp, scope.kind === 'family' ? null : inScope, own ? own.a : null),
    alpha: (holdingIds) => alphaOf(inp, new Set(holdingIds)), // CR-0061
  });
  const valued = scope.kind === 'family' ? cmv : run?.facts.totalValueCr;
  return { design, now, after, read: run !== null, total: valued?.kind === 'value' ? valued.v : null };
}
/** The renderers of the content components, for this review and scope; each view-model is made when its slide is drawn. */
/**
 * CR-0063 (D460): where a deck of these slides prints the estimated tax of the plan, never without its basis (views/plan-tax-vm.ts
 * planTaxPlace): on Cost and Tax Impact; without that slide under Portfolio Actions, only while its footnote has room for the figure
 * with its basis; else nowhere.
 */
export function deckTaxPlace(inp: Pick<ScreenDeckInput, 'scenario' | 'overview'>, ids: readonly string[]): PlanTaxPlace {
  const a = inp.scenario?.after;
  return planTaxPlace(inp.scenario?.planTax, { slide: ids.includes('C-39'), actions: !!a && ids.includes('C-27') }, (sentences) => !!a && c27KeepsTax(a.worksheet, inp.overview.meta.asOnText, soldWhole(a.outcome), sentences, cambria));
}
/**
 * CR-0066: the slide plan with one line under Cost and Tax Impact where, with that slide left out, a deck would print no figure of the
 * plan's tax at all: the adviser reads it in the picker BEFORE the download, not in the message after it. The check is the deck's own
 * (deckTaxPlace); the line stands only while both slides can be picked. It is added here and not in views/deck-picker-vm.ts, which the
 * current dashboard's bundle carries and which therefore takes no new import.
 */
export function withTaxNote(plan: DeckPlan, inp: Pick<ScreenDeckInput, 'scenario' | 'overview'>): DeckPlan {
  const open = (id: string): boolean => plan.picker.groups.some((g) => g.entries.some((e) => e.id === id && e.state === 'selectable'));
  return open('C-39') && open('C-27') && deckTaxPlace(inp, ['C-27']) === 'hidden' ? { ...plan, notes: { ...plan.notes, 'C-39': PLAN_TAX.hiddenBefore } } : plan;
}

export function screenRenderers(inp: ScreenDeckInput, plan: DeckPlan, deckIds?: readonly string[], tell?: (notice: string) => void): Record<string, ContentRenderer> {
  // W-66c N2: the slides of THIS deck (the picks, a section, or the full deck), so a pointer names only a slide it holds.
  const ids = deckIds ?? resolveSelection(plan.manifest, { scope: 'full' }).ids;
  const asOnText = inp.overview.meta.asOnText;
  // W-163 (D189 U7): the overview as the slides print it (its notes in their deck form); the screen keeps inp.overview
  const overview: OverviewVM = { ...inp.overview, notes: deckOverviewNotes(inp.overview.notes, inp.review) };
  // W-62b C-B2: the scope's words (a client's or an adviser's name from the base file) made XML-safe once, for every slide.
  const scopeLabel = xmlSafe(plan.scope.label);
  // CR-0041: a footnote names a client or an adviser, never "Family."
  const footLabel = plan.scope.kind === 'family' ? '' : plan.scope.label;
  // A33: the look-through of the deck's scope only: a figure of another scope never reaches these slides.
  const lt = (id: string): ScopeLookthrough => {
    const x = deckLookthroughOf(inp, plan.scope.key);
    if (!x) throw new Error(`${id}: the look-through has no scope ${plan.scope.key}`);
    return x;
  };
  // A35: the observations of the deck's scope, run once for the deck as section 3 runs them (with the analyst's edits).
  let obs: DeckObservations | null = null;
  const observations = (id: string): Extract<DeckObservations, { vm: unknown }> => {
    obs ??= deckObservationsOf(inp, plan.scope.key);
    if ('why' in obs) throw new Error(`${id}: ${obs.why}`);
    return obs;
  };
  // W-74b: the scope's holdings read from an uploaded statement, for C-13 and C-14 (a line only when a printed observation comes
  // from a rule whose declared inputs read the look-through: upload-marks.ts readsLookthrough)
  const obsUpload = (): ObservationUpload | undefined => {
    const x = deckLookthroughOf(inp, plan.scope.key);
    const label = screenLookthroughOptions(inp).holdingLabel!;
    const items = x ? scopeUploadItems(x, (id) => xmlSafe(label(id as never))) : [];
    return items.length === 0 ? undefined : { items, readsLookthrough: (id) => RULES.some((r) => r.id === id && readsLookthrough(r)) };
  };
  // W-205 round 3 (W-74c): the scope's holdings read from an uploaded statement, for C-44 and C-45
  const cioUpload = (): UploadItem[] => {
    const x = deckLookthroughOf(inp, plan.scope.key);
    const label = screenLookthroughOptions(inp).holdingLabel!;
    return x ? scopeUploadItems(x, (id) => xmlSafe(label(id as never))) : [];
  };
  // W-115d1a (the Moderator's decision D151 (1) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket check 27
  // amendment 1): the sentence naming the scope's mutual-fund holdings of negative market value, read from the engine's own list
  // of funds left out of the fund-house figures (the scope's `amc.excluded`); names and figures from the AMC view-model's
  // `excluded` rows (the C-07 one when it exists, else one made for this sentence only, never passed on as `amc`). On the Review
  // Snapshot's notes; in a deck without it, on the Observations slide's; nowhere else.
  const negativeMfOf = (amcVM: AmcVM | null): string | null => {
    const x = deckLookthroughOf(inp, plan.scope.key);
    if (!x || x.amc.excluded.length === 0) return null;
    const vm = amcVM ?? buildAmcVM({ amc: x.amc, holdings: inp.review.holdings, unit: inp.review.displayUnit });
    return negativeMfSentence(vm.excluded.map((e) => ({ label: xmlSafe(e.label), figure: displayText(e.cmv.display) })), unitName(vm.meta.unit), plan.scope.kind);
  };
  const c13Extra = (): string[] => { if (ids.includes('C-07')) return []; const s = negativeMfOf(null); return s ? [s] : []; };
  // CR-0020: the CIO pages' run for the deck's scope (the store's, made with the deck's inputs)
  const cioRun = (id: string): Extract<CioRun, { run: unknown }> => {
    const r = inp.cio?.run ?? null;
    if (!r) throw new Error(`${id}: the CIO pages are not computed for this deck`);
    if ('why' in r) throw new Error(`${id}: ${r.why}`);
    return r;
  };
  const s2Own = (id: string) => {
    const s2 = inp.cio?.stage2;
    if (!s2) throw new Error(`${id}: the supporting CIO pages are not computed for this deck`);
    if ('why' in s2) throw new Error(`${id}: ${s2.why}`);
    const whole = cioStage2PageVM(s2, C46_PAGE_OF[id]!, inp.cio!.state);
    const own = s2DeckPage(whole, (t) => lintText([{ text: t, context: 'text' }]).length === 0);
    if (!own) throw new Error(`${id}: the page has nothing to say`);
    return { whole, own };
  };
  const s2Page = (id: string) => {
    const { whole, own } = s2Own(id);
    return inDeckUnit(own, whole.fullTables, inp.review.displayUnit);
  };
  const s2Renderer: ContentRenderer = (pptx, slide, ctx) => c46Renderer(deckWords(s2Page(slide.id)), footLabel, asOnText, cambria, cioUpload())(pptx, slide, ctx);
  // CR-0055: Cost Efficiency, its one page
  const costSlide = (): CostSlideVM => {
    const { whole, own } = s2Own('C-47');
    const { facts } = cioRun('C-47');
    const vm = costSlideOf({ facts: (inp.cio!.stage2 as { facts: typeof facts }).facts, full: whole.fullTables, page: own, regularGap: regularGaps(inp.performance, facts), plans });
    if (!vm) throw new Error('C-47: no holding of the scope has a fee');
    return vm;
  };
  // W-232: the four stage-3 pages, each with its section
  const s3Page = (id: string) => {
    const s3 = inp.cio?.stage3;
    if (!s3) throw new Error(`${id}: the stage-3 CIO pages are not computed for this deck`);
    if ('why' in s3) throw new Error(`${id}: ${s3.why}`);
    const page = s3DeckPage(cioStage3PageVM(s3, C50_PAGE_OF[id]!, inp.cio!.state), (t) => lintText([{ text: t, context: 'text' }]).length === 0);
    if (!page) throw new Error(`${id}: no part of the page is ticked for the deck`);
    return page;
  };
  const s3Renderer: ContentRenderer = (pptx, slide, ctx) => c50Renderer(deckWords(s3Page(slide.id)), footLabel, asOnText, cambria, cioUpload())(pptx, slide, ctx);
  // W-177: the plan applied, and the view-models of its slides (once a deck)
  const rb = (id: string): { a: AfterPlan; v: RbDeckVMs } => {
    const a = inp.scenario?.after;
    if (!a) throw new Error(`${id}: the plan is not in this deck`);
    return { a, v: rbDeckVMs(inp, a) };
  };
  // CR-0052: the weighted analytics before and after the plan, in the unit of the review's money
  const analytics = () => weightedBeforeAfter(inp, inp.scenario?.after ?? null);
  /** Money the plan releases and puts in no fund is no holding: the figures after the plan leave it out, and say so past Rs 100. */
  const outsideCash = (): string | null => { const t = inp.scenario?.after?.outcome.totals; return t && t.unallocated > CARRIED_PAISE ? `${smallSum(t.unallocated, inp.review.displayUnit) ?? deckMoney(t.unallocated / 1e9, inp.review.displayUnit)} not placed in a fund is outside the figures after the plan.` : null; };
  // CR-0063 (D460): where this deck prints the estimated tax of the plan (deckTaxPlace), asked once a deck
  let taxPlaced: PlanTaxPlace | undefined;
  const taxPlace = (): PlanTaxPlace => (taxPlaced !== undefined ? taxPlaced : (taxPlaced = deckTaxPlace(inp, ids)));
  // D459: where the deck prints the figure, Rebalance and Why says where, never "not assessed"
  const whyTax = () => { const p = taxPlace(), said = planTaxSaid(inp.scenario?.planTax), where = p === 'slide' || p === 'actions' ? p : ids.includes('C-32') && inp.scenario?.planStages?.kind === 'stages' ? 'stages' as const : null; return said && where ? { where, part: said.part } : null; }; // CR-0067: 'stages'
  /** CR-0071: the sentence on what the plan breaks, the last of Rebalance and Why and of the page after the plan; none where it breaks nothing. */
  const breaksSaid = (): Paragraph[] => { const said = inp.scenario?.planBreaks?.said; return said ? [said] : []; };
  const planAnalytics = () => rebalancingAnalytics(inp, inp.scenario?.after ?? null, inp.review.displayUnit, whyTax());
  // CR-0043: this deck shows the adviser's plan, so the slides beside it speak of it
  const showsPlan = !!inp.scenario?.after && ['C-27', 'C-28', 'C-29'].some((id) => ids.includes(id));
  // CR-0047: no sentence of the deck advises against a plan it shows
  const plans = deckPlans(inp, ids);
  /** The scope's fund houses and its holdings, as targets of a sentence. */
  const housesOf = (x: Pick<ScopeLookthrough, 'amc'> | null): Target[] => (x?.amc.houses ?? []).map((h) => ({ label: h.name, ids: h.holdingIds, houses: [h.key, h.name], parts: partsOf(inp.review.holdings.filter((q) => h.holdingIds.includes(q.id)).map((q) => ({ id: q.id, name: plainText(q.instrumentName) }))) }));
  const linesOf = (): Target[] => [...new Set(inp.review.holdings.map((h) => h.instrumentName))].map((n) => ({ label: plainText(n), ids: inp.review.holdings.filter((h) => h.instrumentName === n).map((h) => h.id) }));
  /** Whether each plan of the deck keeps one of the closest pair and exits the other, as the matrix's line then advises. */
  const pairOne = (o: ScopeLookthrough['overlap'], vm: Parameters<typeof overlapInsight>[0]): boolean => {
    const top = highestPair(vm);
    return top === null || everyPlan(plans, ONE_STAYS, [top.a, top.b].map((label) => ({ label, ids: o.funds.find((f) => f.label === label)?.holdingIds ?? [] })));
  };
  return {
    // W-176: section 7's Taxation slides, at the deck's scope (store.ts taxOfDeck)
    ...taxRenderers(inp.tax ?? { kind: 'none', text: 'No Taxation figures: section 7 has none for this review' }, cambria, scopeLabel),
    // CR-0052: the weighted analytics now, or before and after the plan, and what changes; one computation for the four slides
    'C-54': (pptx, slide, ctx) => {
      const x = analytics(), after = slide.id === C54_POST_ID;
      const side = after ? x.after : x.before;
      if (!side) throw new Error(`${slide.id}: there is no plan`);
      const of = (id: string, own: AnalyticsSide, post: boolean): C54Input => ({
        id, side: own, before: post ? x.before : null, unit: inp.review.displayUnit, asOnText, extra: [post ? outsideCash() : null, uploadSentence(cioUpload(), ['holding', 'holdings'])],
        paragraphs: post ? [...changeParagraphs(x.before, own, inp.review.displayUnit, equityNet(inp.cio?.run, inp.cio?.refs, inp.scenario?.after), inp.scenario?.after ? switchMarks(inp.review.holdings, inp.scenario.after.outcome) : null), ...breaksSaid()] : currentParagraphs(own, inp.review.displayUnit),
      });
      // the two slides of a plan have one arrangement: each is drawn knowing the other
      const pair = after ? of(C54_PRE_ID, x.before, false) : slide.id === C54_PRE_ID && x.after ? of(C54_POST_ID, x.after, true) : null;
      return c54Renderer({ ...of(slide.id, side, after), pair }, cambria)(pptx, slide, ctx);
    },
    'C-55': (pptx, slide, ctx) => {
      const x = planAnalytics();
      if (!x) throw new Error('C-55: there is no plan that moves money');
      return c55Renderer({ rows: x.composition, paragraphs: [...x.why, ...breaksSaid()], unit: inp.review.displayUnit, asOnText, extra: [outsideCash(), uploadSentence(cioUpload(), ['holding', 'holdings'])] }, cambria)(pptx, slide, ctx);
    },
    'C-27': (pptx, slide, ctx) => {
      const place = taxPlace();
      if (place === 'hidden') tell?.(PLAN_TAX.hiddenNotice);
      const note = planTaxActionsNote(inp.scenario?.planTax, place);
      return c27Renderer(rb('C-27').a.worksheet, asOnText, cambria, soldWhole(rb('C-27').a.outcome), planAnalytics()?.reasons, note)(pptx, slide, ctx);
    },
    // CR-0063: the tax of the plan's sales (store.ts scenarioOfFile)
    // CR-0067: "All now" beside "In stages" stands here where a sale has a later date and the deck holds What to Sell, and When too
    'C-39': (pptx, slide, ctx) => c39Renderer(inp.scenario?.planTax ?? noPlanTax('file'), cambria, c39StagesOf(inp.scenario?.planStages, ids.includes('C-32')))(pptx, slide, ctx),
    // CR-0067: the same sales in stages, each with the plan's own reason; the basis of the tax stands here only without Cost and Tax Impact
    'C-32': (pptx, slide, ctx) => {
      const reasons = planAnalytics()?.reasons;
      return c32Renderer(inp.scenario?.planStages ?? { kind: 'none', reason: noPlanTax('file').reason }, cambria, { reasonOf: (id) => reasons?.get(id) ?? inp.scenario?.plan.rows.find((r) => r.id === id)?.action ?? null, basis: !ids.includes('C-39') })(pptx, slide, ctx);
    },
    'C-28': (pptx, slide, ctx) => c28Renderer(rb('C-28').v.sheet, cambria)(pptx, slide, ctx),
    'C-29': (pptx, slide, ctx) => c29Renderer(rb('C-29').v.impact, cambria)(pptx, slide, ctx),
    'C-23': (pptx, slide, ctx) => c23Renderer(c23VM(rb('C-23').v.proposed), cambria)(pptx, slide, ctx),
    // W-178: the AI Analyst's draft (With Rebalancing only; deckPlanOf says why when absent)
    'C-40': (pptx, slide, ctx) => {
      const P = inp.scenario?.aiAnalyst;
      if (!P) throw new Error('C-40: the AI Analyst has no draft');
      return c40Renderer(P, inp.review.displayUnit, cambria, showsPlan)(pptx, slide, ctx);
    },
    'C-04': (pptx, slide, ctx) => {
      // W-171: section 8's Market Update slides, kept in and edited there (the same at every scope)
      if (!inp.market || 'why' in inp.market) throw new Error(`C-04: ${inp.market && 'why' in inp.market ? inp.market.why : 'no Market Update slides'}`);
      return c04Renderer(inp.market, cambria)(pptx, slide, ctx);
    },
    'C-08': (pptx, _slide, ctx) => {
      // W-187: the live insight line, with the market-cap mix of the scope's equity looked through when there is one
      const x = deckLookthroughOf(inp, plan.scope.key);
      const insight = deckAssetInsight(overview, x ? equityVM(x, screenLookthroughOptions(inp)) : null, profileNameOf(inp.ipsProfile));
      const r = renderC08(pptx, overview, { logo: ctx.logo, measure: cambria, previewMarker: ctx.previewMarker, insight });
      return { pages: r.pages, charts: r.charts };
    },
    'C-09': (pptx, _slide, ctx) => {
      // W-117a: the family's Client Allocation (the plan offers it at family scope only, D21), as section 2 shows it.
      const r = renderC09(pptx, overview, { withoutClient: inp.review.totals.counts.withoutClient, logo: ctx.logo, measure: cambria, previewMarker: ctx.previewMarker });
      return { pages: r.pages, charts: r.charts };
    },
    'C-10': (pptx, _slide, ctx) => {
      // W-117b: the family's Distributor Allocation (family scope only, D21), as section 2 shows it.
      const r = renderC10(pptx, overview, { withoutDistributor: inp.review.totals.counts.withoutDistributor, logo: ctx.logo, measure: cambria, previewMarker: ctx.previewMarker });
      return { pages: r.pages, charts: r.charts };
    },
    'C-21': (pptx, slide, ctx) => {
      // The client of the scope only, with section 5's IRR hook (its subtotals from the IRR file), as section 5 shows it.
      // W-187 (D214): at the family scope every client's sheet, one after the other in section 5's order (as the live deck),
      // each paged on its own with its client's label (views/holdings.ts: the analyst's label, else the file's) as the
      // title.
      // CR-0037: the whole review of one client has the name chosen for it in the title, or none; with several clients, and at a
      // client's or a distributor's scope (AC-02), each table its client's.
      const all = buildHoldingsVM(inp.review, { returns: inp.irrReturns, deck: true });
      const vm = plan.scope.kind === 'family' ? all : { ...all, clients: all.clients.filter((c) => plan.scope.clientIds.includes(c.key)) };
      if (vm.clients.length === 0) throw new Error('C-21: the scope names no client of this review');
      return c21Renderer(vm, cambria, { asOnText, subtotals: 'where-group-starts', ...(plan.scope.kind === 'family' && all.clients.length === 1 ? { name: deckNameOf(inp.deckNames ?? NO_DECK_NAMES) } : {}) })(pptx, slide, ctx);
    },
    'C-22': (pptx, slide, ctx) => c22Renderer(deckPerformanceVM(inp.performance).vm, cambria, showsPlan ? soldWhole(rb('C-22').a.outcome) : undefined)(pptx, slide, ctx),
    // C-20b: section 5's Portfolio quants block for the deck's scope (the same view-model)
    'C-20': (pptx, slide, ctx) => c20Renderer(deckQuantsVM(inp, plan.scope), cambria)(pptx, slide, ctx),
    // W-179: section 6's Current vs Sample block (the store's view-model; With Rebalancing only)
    'C-26': (pptx, slide, ctx) => {
      if (!inp.cvs) throw new Error('C-26: no Current vs Sample view-model');
      return c26Renderer(inp.cvs, cambria)(pptx, slide, ctx);
    },
    'C-24': (pptx, slide, ctx) => {
      // W-186 (D213 (5)): without a transactions file, the base file's XIRRs (contributorsVMOf), as live
      return c24Renderer(contributorsVMOf(inp.returns, inp.review, inp.performance), plan.scope.key, cambria, { sourceSentence: true, asOnText })(pptx, slide, ctx);
    },
    'C-15': (pptx, slide, ctx) => {
      if (slide.id === 'C-15:post') { const { a, v } = rb('C-15'); return c15Renderer(v.post.equity!, scopeLabel, cambria, postOf(`${RB.postTitle} — Equity`, RB.postSub, v.miss), afterThePlan(deckEquityInsight(v.post.equity!, a.postScope?.equity.sectorTop3.keys[0] ?? null)), ids.includes('C-12'))(pptx, slide, ctx); }
      const x = lt('C-15');
      const vm = equityVM(x, screenLookthroughOptions(inp));
      return c15Renderer(vm, scopeLabel, cambria, undefined, deckEquityInsight(vm, x.equity.sectorTop3.keys[0] ?? null), ids.includes('C-12'))(pptx, slide, ctx);
    },
    'C-16': (pptx, slide, ctx) => {
      if (slide.id === 'C-16:post') { const { v } = rb('C-16'); return c16Renderer(v.post.debt!, scopeLabel, cambria, postOf(`${RB.postTitle} — Debt`, RB.postSub, v.miss))(pptx, slide, ctx); }
      return c16Renderer(debtVM(lt('C-16'), screenLookthroughOptions(inp)), scopeLabel, cambria)(pptx, slide, ctx);
    },
    'C-17': (pptx, slide, ctx) => {
      if (slide.id === 'C-17:post') { const { a, v } = rb('C-17'); return c17Renderer(v.overlap!, scopeLabel, cambria, overlapUploadItems(a.postScope!.overlap), postOf(RB.overlapTitle, RB.overlapSub, ''))(pptx, slide, ctx); }
      // The funds ticked and the threshold set in section 4 (overlapViewOf in s4-analytics.tsx builds the screen's the same way).
      const x = lt('C-17');
      const selection = selectOverlap(x.overlap, { selected: tickedFunds(x.overlap, inp.overlap.selected), thresholdPct: inp.overlap.thresholdPct });
      const vm = buildOverlapVM({ result: x.overlap, selection, holdings: inp.review.holdings, unit: inp.review.displayUnit });
      return c17Renderer(vm, scopeLabel, cambria, overlapUploadItems(x.overlap), undefined, overlapInsight(vm, pairOne(x.overlap, vm) ? inp.mode : 'RO'))(pptx, slide, ctx);
    },
    'C-13': (pptx, slide, ctx) => {
      const o = observations('C-13');
      // W-185 addition: "Portfolio at a glance" first, without the sentences a card of this run states
      const g0 = deckGlanceOf(inp, plan.scope.key, new Set(o.composition.shown.map((c) => c.observation.ruleId)));
      const x = deckLookthroughOf(inp, plan.scope.key), cap = x?.amc.capPct ?? null;
      // CR-0047: beside a plan, what the plan does with the houses above the cap where it is not what the sentence says
      const on44 = ids.includes('C-44') ? (cioPage1VM(deckRun(cioRun('C-44'), plans) as ReturnType<typeof cioRun>, inp.cio!.state)?.sections ?? []).flatMap((q) => q.items).filter((i) => i.inDeck).map((i) => i.text) : [];
      const g = g0 && cap !== null ? { ...g0, shown: { ...g0.shown, sections: { ...g0.shown.sections, amc: g0.shown.sections.amc.map((t) => glanceOnHouses(t, housesOf(x), `${cap}%`, plans, new Said(inp.review.displayUnit), on44)) } } } : g0;
      const first = g && glanceIncluded(g) ? renderGlance(pptx, g, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure: cambria, scopeLabel: footLabel, asOnText, ...(obsUpload() ? { upload: obsUpload()! } : {}) }).pages : 0;
      const r = c13Renderer(withoutRepeats(cardsBesidePlans(deckWords(o.vm), plans, [...housesOf(x), ...linesOf()])), footLabel, asOnText, cambria, obsUpload(), o.composition, c13Extra())(pptx, slide, ctx);
      return { ...r, pages: r.pages + first };
    },
    'C-14': (pptx, slide, ctx) => {
      // W-185 (D211 (e)): the SWOT of the live page for the deck's scope and mode, the sentences of section 3's four boxes
      const vm = deckSwotOf(inp, plan.scope.key);
      if (!vm) throw new Error('C-14: the scope has no total market value to share out');
      return c14SwotRenderer(vm, footLabel, asOnText, cambria, obsUpload())(pptx, slide, ctx);
    },
    // CR-0050: the owner's design, in every deck
    'C-07': (pptx, slide, ctx) => {
      if (slide.id !== C07_ID) throw new Error(`the C-07 renderer cannot draw ${slide.id}`);
      const { design, now, after, read, total } = snapshotOf(inp, plan.scope, ids);
      const partial = design.ofEquity && [now.equity, after?.equity ?? null].some((e) => e !== null && e.topTen.figure.display.marker !== null);
      const riskDay = inp.mfa?.riskDate;
      // CR-0057: a total of the deck's scope that is zero (engine/aggregate/sum.ts, W-153) or below has no weighted figure
      const none = total === null || total > 0 ? null : total === 0 ? ZERO_TOTAL_NOTE : plan.scope.kind === 'client' ? CLIENT_NEGATIVE_TOTAL_NOTE : NEGATIVE_TOTAL_NOTE;
      return renderSnapshot(pptx, design, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure: cambria, read, footnote: [
        footLabel ? `${footLabel}.` : null, asOnText ? `Portfolio as on ${asOnText}.` : null, ...design.uncounted,
        design.covered === null ? null : `Weighted figures: averages of the equity mutual funds by value${riskDay ? `, risk data as on ${riskDay}` : ''}, covering at least ${deckPct(design.covered)} of the portfolio.`,
        none && `Weighted figures are not shown: ${none.charAt(0).toLowerCase()}${none.slice(1)}`,
        none ? null : design.leftOut, // one reason, not two
        design.ofEquity && now.equity ? equityDate(now.equity.asOn) : null, partial ? PART_KNOWN : null, negativeMfOf(now.amc), after ? rb(C07_ID).v.miss || null : null,
        uploadSentence(cioUpload(), ['holding', 'holdings']),
      ] });
    },
    // CR-0020 (D239): Portfolio Observations, the ticked parts as the analyst left them (views/cio-pages-vm.ts)
    'C-44': (pptx, slide, ctx) => {
      const r = deckRun(cioRun('C-44'), plans) as ReturnType<typeof cioRun>; // CR-0047: in the words of this deck
      const vm = cioPage1VM(r, inp.cio!.state);
      if (!vm) throw new Error('C-44: the engine wrote no page 1 for this portfolio');
      const page = observationBullets(vm, (t) => lintText([{ text: t, context: 'text' }]).length === 0, saidOf(r)); // CR-0041, CR-0061
      // the coverage of the equity its sentences read (the sectors, the companies): the Snapshot's note
      const x44 = deckLookthroughOf(inp, plan.scope.key);
      const eq44 = x44 ? equityVM(x44, screenLookthroughOptions(inp)) : null;
      const part = eq44 !== null && eq44.topTen.figure.display.marker !== null && page.bullets.some((b) => (eq44.shares ? /\b(?:equity|shares held)\b/ : /\bequity\b/).test(b.text)) ? PART_KNOWN : null; // CR-0076 (D530)
      const says = (re: RegExp): boolean => page.bullets.some((b) => re.test(b.text));
      const uncounted = 'why' in r ? [] : leftOutNotes(r.facts, { net: says(/Including the shares held by/), ranges: says(/Counting what the hybrid funds hold|look-through shows debt|% (?:before hedges, )?against a range of/) });
      return c44Renderer(page, asOnText, cambria, cioUpload(), footLabel, [...uncounted, ...(part ? [part] : [])])(pptx, slide, ctx); // W-205 round 3: W-74c's line
    },
    // CR-0020 (D239): how many funds do the same job, and the heat map of the funds compared (C-17's table; CR-0036: the one
    // basis of a pair, engine/overlap.ts comparedFunds, as the page's own sentences)
    'C-45': (pptx, slide, ctx) => {
      const r = cioRun('C-45');
      const vm = c45TwoDecimals(oneNamePage2(r.facts, cioPage2VM(r)), r.run.page2);
      if (!vm) throw new Error('C-45: the engine has no page 2 for this portfolio');
      const x = deckLookthroughOf(inp, plan.scope.key);
      // the Overlap Matrix slide of this deck holds every fund compared (CR-0036): a line says what it shows of them (CR-0039)
      const compared = x ? tickedFunds(x.overlap, null) : [];
      const onMatrix = x ? tickedFunds(x.overlap, inp.overlap.selected) : [];
      const onC17 = !!x && ids.includes('C-17:current') && x.overlap.unavailable === null && compared.every((i) => onMatrix.includes(i));
      const all = x && x.overlap.unavailable === null && x.overlap.funds.length >= 2
        ? buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: onC17 ? onMatrix : compared, thresholdPct: 0 }), holdings: inp.review.holdings, unit: inp.review.displayUnit })
        : null;
      const product = new Map(r.facts.funds.map((f) => [f.key, f.product.kind === 'value' ? f.product.v : null]));
      const line = onC17 && all && x ? c45MatrixLine(all, vm, cambria, x.overlap.funds.map((f) => ({ key: f.sourceKey, label: f.label, hybrid: f.hybrid, product: product.get(f.sourceKey) ?? null }))) : null;
      return c45Renderer(vm, plan.scope.label, asOnText, cambria, line)(pptx, slide, ctx);
    },
    // W-211 (D257): the four supporting CIO pages, each with its section
    'C-47': (pptx, slide, ctx) => c47Renderer(deckWords(costSlide()), footLabel, asOnText, cambria, cioUpload(), tell)(pptx, slide, ctx), 'C-48': s2Renderer, 'C-49': s2Renderer,
    // W-232: the four stage-3 CIO pages, each with its section
    'C-50': s3Renderer, 'C-51': s3Renderer, 'C-52': s3Renderer, 'C-53': s3Renderer,
    // W-175: section 9's Portfolio Cost, for the plan, distributor and ratios set there (the family's whole book: no scope)
    'C-25': (pptx, slide, ctx) => {
      const cost = inp.cost ?? { choice: { plan: 'regular' as const, distributor: null, overrides: {} }, erTable: null };
      return c25Renderer(buildCostVM(portfolioCost(inp.review.holdings, cost.choice, cost.erTable), inp.review.displayUnit), cambria)(pptx, slide, ctx);
    },
    // W-180: section 2's IPS compliance, for the profile chosen there and the plan of the one Regular/Direct switch (family only)
    'C-12': (pptx, slide, ctx) => {
      const cost = inp.cost ?? { choice: { plan: 'regular' as const, distributor: null, overrides: {} }, erTable: null };
      if (!isProfile(inp.ipsProfile)) throw new Error('C-12 needs the risk profile the analyst chose'); // the plan leaves it out without one
      return c12Renderer(ipsVMOf({ review: inp.review, lookthrough: inp.lookthrough, choice: cost.choice, erTable: cost.erTable, profile: inp.ipsProfile, ...(inp.ipsOverrides ? { overrides: inp.ipsOverrides } : {}) }), cambria)(pptx, slide, ctx);
    },
    // W-181: section 5's MF Analysis (the family's book; the plan leaves both out at another scope)
    'C-18': (pptx, slide, ctx) => { const v = deckMfaVM(inp); return c18Renderer(v.present ? v.slides.c18 : null, cambria)(pptx, slide, ctx); },
    'C-19': (pptx, slide, ctx) => { const v = deckMfaVM(inp); return c19Renderer(v.present ? v.slides.c19 : [], v.present ? v.age : null, cambria)(pptx, slide, ctx); },
    'C-11': (pptx, slide, ctx) => {
      const amc = lt('C-11').amc;
      const vm = buildAmcVM({ amc, holdings: inp.review.holdings, unit: inp.review.displayUnit });
      // the line on new money for other houses stands only beside a plan that leaves the houses above the cap as they are
      const above = housesOf({ amc: { ...amc, houses: amc.houses.filter((h) => vm.rows.some((r) => r.key === `amc.house.${h.key}` && r.capStatus === 'above')) } });
      return c11Renderer(vm, scopeLabel, asOnText, cambria, deckAmcInsight(amc, vm, everyPlan(plans, LEFT_ALONE, above) ? inp.mode : 'RO', everyPlan(plans, NOT_ADDED_TO, above)))(pptx, slide, ctx);
    },
  };
}

/** Throws unless every slide of the file shows the marker's text. Exported for its refusal test (W-56b C1). CR-0062: but the logo
 * page, named by its slide number (`logoPages`), which must hold no text at all. */
export async function scanMarker(bytes: Uint8Array, lib: PptxLib, logoPages: ReadonlySet<number> = new Set()): Promise<void> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const unmarked: string[] = [];
  let slides = 0;
  for (const [name, entry] of Object.entries(zip.files)) {
    const at = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
    if (!at) continue;
    slides++;
    const xml = await entry.async('string');
    if (logoPages.has(Number(at[1]))) { if (/<a:t>/.test(xml)) unmarked.push(name); continue; }
    if (!xml.includes(DECK_PREVIEW_MARKER)) unmarked.push(name);
  }
  if (slides === 0 || unmarked.length) throw new Error(`A preview deck is refused: ${unmarked.length} slide(s) do not show "${DECK_PREVIEW_MARKER}"`);
}

/** W-189: throws if any part of the file (a slide, its notes, a layout, a property) holds the marker's text. */
export async function scanNoMarker(bytes: Uint8Array, lib: PptxLib): Promise<void> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const marked: string[] = [];
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir || !/\.(?:xml|rels)$/.test(name)) continue;
    if ((await entry.async('string')).includes(DECK_PREVIEW_MARKER)) marked.push(name);
  }
  if (marked.length) throw new Error(`A release deck is refused: ${marked.length} part(s) still hold "${DECK_PREVIEW_MARKER}" (${marked.join(', ')})`);
}

/** The approved disclaimer, the one text of the deck's slide C-05 and the screen: its paragraphs apart, a line break between. */
export const APPROVED_DISCLAIMER = { text: disclaimerConfig.paragraphs.join('\n'), source: null } as const;

/** The deck of a download, or "nothing selected" with its reason (no file). */
export async function buildScreenDeck(
  inp: ScreenDeckInput, req: SelectionRequest,
  opts: { logo: Logo | null; now: () => string; /** Tests only: renderers standing in for the screen's (W-56b C1). */ renderers?: Readonly<Record<string, ContentRenderer>> },
  lib: PptxLib,
): Promise<ScreenDeck> {
  // W-189: the one mode of the deck follows the build: a preview build's carries the marker, a release build's none.
  const release = inp.overview.meta.previewMarker === null;
  // CR-0062: the plan of a deck built without a logo has no logo page, whatever the input says
  const plan = deckPlanOf(opts.logo === null ? { ...inp, hasLogo: false } : inp);
  // W-118a: the scope's position as the file name gives it ("Client_1" -> "Client 1"); null at family scope.
  const scopeWord = plan.scope.kind === 'family' || plan.scope.filePart === null ? null : plan.scope.filePart.replace(/_/g, () => ' ');
  const label = inp.overview.meta.familyLabel;
  const titleName = deckNameOf(inp.deckNames ?? NO_DECK_NAMES) ?? (label === DEFAULT_FAMILY_LABEL ? null : label);
  const notices = new Set<string>();
  const content = { ...screenRenderers(inp, plan, resolveSelection(plan.manifest, req).ids, (n) => notices.add(n)), ...(opts.renderers ?? {}) };
  // CR-0052: and one for each slide of client-plan.ts that is drawn beside that list; none for a slide in no deck
  for (const c of [...RENDERED_COMPONENTS.filter((x) => !IN_NO_DECK.includes(x)), ...DECK_ONLY.flatMap((x) => (x.drawn && x.role === 'content' ? [x.id.split(':')[0]!] : [])), ...Object.keys(DRAWN_HERE)]) if (!content[c]) throw new Error(`no screen renderer for ${c}`);
  const out: SelectedDeck = await buildSelectedDeck(plan.manifest, req, {
    // W-118a (D54, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): at a client or
    // adviser scope the file's title property adds the POSITION the file name carries (", Client 1" / ", Adviser 2"), never
    // a name; a family deck's property is unchanged. Set here only (pptx.title), never in postprocessDeck.
    // CR-0037: the name chosen for the cover, else a family label the analyst typed; never the default "Family".
    title: `${titleName === null ? '' : `${titleName} `}Portfolio review${scopeWord === null ? '' : `, ${scopeWord}`}`,
    logo: opts.logo, cover: { name: deckNameOf(inp.deckNames ?? NO_DECK_NAMES), asOnDay: inp.overview.meta.asOnDay }, closingText: null,
    reviewMode: inp.mode, // W-109b (D7): the review mode as a file property of the deck, no slide text
    ...(release ? { mode: 'final' as const, previewMarker: null } : { mode: 'preview' as const, previewMarker: DECK_PREVIEW_MARKER }),
    disclaimer: APPROVED_DISCLAIMER,
    content, now: opts.now,
  }, lib);
  if (out.kind === 'nothing-selected') return out;
  if (release) await scanNoMarker(out.deck.bytes, lib);
  else await scanMarker(out.deck.bytes, lib, new Set(out.deck.numbering.filter((n) => n.id === C56_ID).map((n) => n.first)));
  const what = req.scope === 'full' ? { kind: 'full' as const }
    : req.scope === 'section' ? { kind: 'section' as const, title: plan.manifest.sections.find((s) => s.id === req.sectionId)?.title ?? req.sectionId }
      : { kind: 'picked' as const };
  return { kind: 'deck', bytes: out.deck.bytes, fileName: frameDeckFileName(inp.overview, what, plan.scope.filePart), slideIds: out.deck.built, slides: out.deck.slides, numbering: out.deck.numbering, selection: out.selection, ...(notices.size > 0 ? { notices: [...notices] } : {}) };
}
