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
import { deckOverviewNotes } from '../../views/notes.ts';
import type { Review } from '../../model/review.ts';
import type { ReviewReturns } from '../../engine/returns/review-returns.ts';
import type { PptxLib } from './deck.ts';
import type { Logo } from './chrome.ts';
import { cambria } from './measure.ts';
import { xmlSafe } from './postprocess.ts';
import { buildSelectedDeck, type ContentRenderer, type SelectedDeck, type SlideNumbering } from './frame-build.ts';
import { resolveSelection, type Selection, type SelectionRequest } from './deck-picker.ts';
import { RENDERED_COMPONENTS } from './manifest.ts';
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
import { c17Renderer } from './components/C-17-overlap-matrix.ts';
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
import { C07_ID, C07_WORDS, c07Facts, c07OverlapHigh, renderC07 } from './components/C-07-review-snapshot.ts';
import type { ObservationsVM } from '../../views/observations-vm.ts';
import type { Composition } from '../../observations/compose.ts';
import { deckPlainReason, type DirectDateGap, negativeMfSentence, NO_C13_DECK, NO_FINDING_DECK, noneFiredDeckReason } from './deck-reasons.ts';
import type { Holding } from '../../model/holding.ts';
import type { DayNumber } from '../../model/value.ts';
import type { PerformanceResult } from '../../engine/returns/performance.ts';
import { BENCH_DATES_DIFFER, portfolioQuants } from '../../engine/returns/quants.ts';
import { scopeHoldingsOf } from '../../views/observations-vm.ts';
import { displayText } from './components/C-21-holdings-sheet.ts';
import { unitName, type CellDisplay } from '../../views/format.ts';
import type { AmcVM } from '../../views/overlap-vm.ts';
import type { Measure } from './measure.ts';
import { RULES } from '../../observations/rules/index.ts';
import { debtVM, equityVM, type LookthroughViewOptions } from '../../views/lookthrough.ts';
import { buildOverlapVM } from '../../views/overlap.ts';
import { buildAmcVM } from '../../views/amc.ts';
import { selectOverlap, tickedFunds } from '../../engine/overlap.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import { buildHoldingsVM } from '../../views/holdings.ts';
import { DECK_PREVIEW_MARKER, deckLookthroughOf, deckObservationsOf, type DeckObservations, deckPerformanceVM, deckQuantsVM, deckPlanOf, type DeckInputs, type DeckPlan } from '../../views/deck-picker-vm.ts';
import disclaimerConfig from '../../config/disclaimer.json' with { type: 'json' };
import { frameDeckFileName } from '../../views/labels.ts';
import { overlapUploadItems, readsLookthrough, scopeUploadItems, type ObservationUpload, type UploadItem } from '../upload-marks.ts';
// W-177: the With Rebalancing slides (the plan applied) and the post variants of C-15, C-16 and C-17
import { c23Renderer, type C23VM } from './components/C-22-performance-sheet.ts';
import { c27Renderer, c28Renderer, c29Renderer } from './components/C-27-rebalancing.ts';
import { c40Renderer } from './components/C-40-ai-analyst.ts'; // W-178
import type { PostVariant } from './components/C-15-analytics-equity.ts';
import { rbDeckVMs, type RbDeckVMs } from '../../views/rebalancing-after-screen.ts';
import { RB, type AfterPlan, type ProposedPerfVM } from '../../views/rebalancing-after.ts';
import { amcInsight, assetInsight, equityInsight, overlapInsight } from '../../views/insights.ts'; // W-187 item 3
// CR-0020 (W-202): the two CIO pages
import { c44Renderer } from './components/C-44-portfolio-observations.ts';
import { c45MatrixLine, c45Renderer, c45TwoDecimals } from './components/C-45-funds-same-job.ts';
import { cioDeckPage1, cioPage1VM, cioPage2VM, type CioRun } from '../../views/cio-pages-vm.ts';
import { lintText } from './text-lint.ts';
import { c46Renderer, C46_PAGE_OF } from './components/C-46-cio-reading.ts'; // W-211
import { cioStage2PageVM, s2DeckPage } from '../../views/cio-stage2-vm.ts';
import { c50Renderer, C50_PAGE_OF } from './components/C-50-cio-stage3.ts'; // W-232
import { cioStage3PageVM, s3DeckPage } from '../../views/cio-stage3-vm.ts';

/** W-177: the post variant of an analytics slide (the live `postan` titles and sub-line, with the live rbMissNote). */
const postOf = (title: string, lead: string, miss: string): PostVariant => ({ title, lead: [miss ? `${lead} ${miss}` : lead] });
/** W-177: C-23's tables with the money proposed in each fund and the funds with no table (live renderProposedPerf), as the live
 * slide's last column (D212); the funds with no table as a note of the section (the last page's footnote, else the slide notes). */
export function c23VM(p: ProposedPerfVM): C23VM {
  const vm = p.vm!;
  const amountOf = (name: string): CellDisplay => ({ text: p.amounts.get(name)?.text ?? '', marker: null, footnoteStatus: null, negative: false });
  const existing = [...p.amounts].filter(([, a]) => a.existing).map(([name]) => name);
  const noData = p.noData.map((u) => `${u.name} ${u.text}${u.from ? `, proposed against ${u.from}` : ''}`);
  return {
    ...vm,
    noData: p.noData.map((u) => u.name),
    buckets: vm.buckets.map((b) => ({ ...b, tailHeads: [...b.tailHeads, 'Proposed'], rows: b.rows.map((r) => (r.kind === 'fund' ? { ...r, tail: [...r.tail, amountOf(r.name)] } : r)) })),
    notes: [
      ...vm.notes, ...(existing.length ? [`Already held in this portfolio: ${existing.join('; ')}.`] : []),
      ...(noData.length ? [`No performance data (${RB.proposedNoData.replace(/^These funds carry/, () => 'they carry')}): ${noData.join('; ')}.`] : []),
    ],
  };
}

/** W-56b C4: the words of a deck not saved because its review was removed or replaced while it was built. */
export const DECK_STALE = 'The deck was not saved: the review changed while it was being prepared.';

/** What a screen deck is built from: the plan's inputs and section 5's IRR returns (the holdings' IRR hook). */
export type ScreenDeckInput = DeckInputs & { irrReturns: ReviewReturns | null };

export type ScreenDeck =
  | { kind: 'deck'; bytes: Uint8Array; fileName: string; slideIds: string[]; slides: number; /** Where each plan slide sits in the file. */ numbering: SlideNumbering[]; selection: Selection }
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

/**
 * W-156 (the Moderator's decisions D163 (4)(b), D179 (1) and D181 (2) under the owner's delegation of 10 Dec 2026; he can
 * overturn them; ticket check 29 amendment 3): the date gap that explains every fund of the scope not compared, or null. The
 * scope's funds are those the rule saw (the call observations-vm.ts returnsOfScope makes). Every fund of the scope must be a
 * Direct-plan fund whose benchmark was refused with quants.ts's BENCH_DATES_DIFFER (compared exactly; the "not known" reason
 * never qualifies) and that has a 1Y, 3Y or 5Y figure (the compared tenors, D181 (2)); its Direct table's as-on and its
 * benchmarks' as-on (the Direct bucket that holds its row) are values, one of each across the funds, and differ. A compared
 * fund leaves no fund unexplained only if there is none: any fund compared, or any other fund, gives null. Data only.
 */
export function directDateGapOf(scope: ScopeLookthrough | null, holdings: readonly Holding[], perf: PerformanceResult | null): DirectDateGap | null {
  if (!scope || !perf) return null;
  const q = portfolioQuants(scopeHoldingsOf(scope, holdings), perf, { scope: scope.basis.key, risk: null, perfCoversMore: true });
  if (q.funds.length === 0) return null;
  const direct = new Set<number>();
  const bench = new Set<number>();
  for (const f of q.funds) {
    if (f.plan !== 'direct' || f.benchmark.name !== null || f.benchmark.why !== BENCH_DATES_DIFFER) return null;
    if (!(['1Y', '3Y', '5Y'] as const).some((t) => f.r[t].kind === 'value')) return null;
    const b = (perf.direct ?? []).find((bk) => bk.groups.some((g) => g.funds.some((row) => row.plan === 'direct' && row.key === f.key && f.holdingIds.some((id) => row.holdingIds.includes(id)))));
    if (!b || b.asOn.kind !== 'value' || !b.benchAsOn || b.benchAsOn.kind !== 'value') return null;
    direct.add(b.asOn.v);
    bench.add(b.benchAsOn.v);
  }
  if (direct.size !== 1 || bench.size !== 1) return null;
  const [d] = [...direct];
  const [bm] = [...bench];
  if (d === bm) return null;
  return { directAsOn: d as DayNumber, benchAsOn: bm as DayNumber, funds: q.funds.length };
}

/** The renderers of the content components, for this review and scope; each view-model is made when its slide is drawn. */
export function screenRenderers(inp: ScreenDeckInput, plan: DeckPlan, deckIds?: readonly string[]): Record<string, ContentRenderer> {
  // W-66c N2: the slides of THIS deck (the picks, a section, or the full deck), so a pointer names only a slide it holds.
  const ids = deckIds ?? resolveSelection(plan.manifest, { scope: 'full' }).ids;
  const c13InDeck = ids.includes('C-13');
  const asOnText = inp.overview.meta.asOnText;
  // W-163 (D189 U7): the overview as the slides print it (its notes in their deck form); the screen keeps inp.overview
  const overview: OverviewVM = { ...inp.overview, notes: deckOverviewNotes(inp.overview.notes, inp.review) };
  // W-62b C-B2: the scope's words (a client's or an adviser's name from the base file) made XML-safe once, for every slide.
  const scopeLabel = xmlSafe(plan.scope.label);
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
  // W-119b: the pointers of C-07 and C-14, once for the deck (observationPointers)
  let pointers: ReturnType<typeof observationPointers> | null = null;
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
  const pointersOf = (o: { vm: ObservationsVM; composition: Composition }) => (pointers ??= observationPointers(o.vm, c13InDeck, plan.scope.label, asOnText, cambria, obsUpload(), o.composition, c13Extra()));
  // W-115a2 fix (D140 (1), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the
  // observation ids the Review Snapshot of THIS deck printed (C-07 is drawn before C-14 in every deck order), so the SWOT box
  // says a finding is on that slide only when it is; empty when the deck has no Review Snapshot; null = not drawn yet.
  let snapshotIds: ReadonlySet<string> | null = ids.includes('C-07') ? null : new Set<string>();
  // CR-0020: the CIO pages' run for the deck's scope (the store's, made with the deck's inputs)
  const cioRun = (id: string): Extract<CioRun, { run: unknown }> => {
    const r = inp.cio?.run ?? null;
    if (!r) throw new Error(`${id}: the CIO pages are not computed for this deck`);
    if ('why' in r) throw new Error(`${id}: ${r.why}`);
    return r;
  };
  const s2Page = (id: string) => {
    const s2 = inp.cio?.stage2;
    if (!s2) throw new Error(`${id}: the supporting CIO pages are not computed for this deck`);
    if ('why' in s2) throw new Error(`${id}: ${s2.why}`);
    const page = s2DeckPage(cioStage2PageVM(s2, C46_PAGE_OF[id]!, inp.cio!.state), (t) => lintText([{ text: t, context: 'text' }]).length === 0);
    if (!page) throw new Error(`${id}: the page has nothing to say`);
    return page;
  };
  const s2Renderer: ContentRenderer = (pptx, slide, ctx) => c46Renderer(s2Page(slide.id), plan.scope.label, asOnText, cambria, cioUpload())(pptx, slide, ctx);
  // W-232: the four stage-3 pages, each with its section
  const s3Page = (id: string) => {
    const s3 = inp.cio?.stage3;
    if (!s3) throw new Error(`${id}: the stage-3 CIO pages are not computed for this deck`);
    if ('why' in s3) throw new Error(`${id}: ${s3.why}`);
    const page = s3DeckPage(cioStage3PageVM(s3, C50_PAGE_OF[id]!, inp.cio!.state), (t) => lintText([{ text: t, context: 'text' }]).length === 0);
    if (!page) throw new Error(`${id}: no part of the page is ticked for the deck`);
    return page;
  };
  const s3Renderer: ContentRenderer = (pptx, slide, ctx) => c50Renderer(s3Page(slide.id), plan.scope.label, asOnText, cambria, cioUpload())(pptx, slide, ctx);
  // W-177: the plan applied, and the view-models of its slides (once a deck)
  const rb = (id: string): { a: AfterPlan; v: RbDeckVMs } => {
    const a = inp.scenario?.after;
    if (!a) throw new Error(`${id}: the plan is not in this deck`);
    return { a, v: rbDeckVMs(inp, a) };
  };
  return {
    // W-176: section 7's Taxation slides, at the deck's scope (store.ts taxOfDeck)
    ...taxRenderers(inp.tax ?? { kind: 'none', text: 'No Taxation figures: section 7 has none for this review' }, cambria, scopeLabel),
    'C-27': (pptx, slide, ctx) => c27Renderer(rb('C-27').a.worksheet, asOnText, cambria)(pptx, slide, ctx),
    'C-28': (pptx, slide, ctx) => c28Renderer(rb('C-28').v.sheet, cambria)(pptx, slide, ctx),
    'C-29': (pptx, slide, ctx) => c29Renderer(rb('C-29').v.impact, cambria)(pptx, slide, ctx),
    'C-23': (pptx, slide, ctx) => c23Renderer(c23VM(rb('C-23').v.proposed), cambria)(pptx, slide, ctx),
    // W-178: the AI Analyst's draft (With Rebalancing only; deckPlanOf says why when absent)
    'C-40': (pptx, slide, ctx) => {
      const P = inp.scenario?.aiAnalyst;
      if (!P) throw new Error('C-40: the AI Analyst has no draft');
      return c40Renderer(P, inp.review.displayUnit, cambria)(pptx, slide, ctx);
    },
    'C-04': (pptx, slide, ctx) => {
      // W-171: section 8's Market Update slides, kept in and edited there (the same at every scope)
      if (!inp.market || 'why' in inp.market) throw new Error(`C-04: ${inp.market && 'why' in inp.market ? inp.market.why : 'no Market Update slides'}`);
      return c04Renderer(inp.market, cambria)(pptx, slide, ctx);
    },
    'C-08': (pptx, _slide, ctx) => {
      // W-187: the live insight line, with the market-cap mix of the scope's equity looked through when there is one
      const x = deckLookthroughOf(inp, plan.scope.key);
      const insight = assetInsight(overview, x ? equityVM(x, screenLookthroughOptions(inp)) : null, profileNameOf(inp.ipsProfile));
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
    'C-22': (pptx, slide, ctx) => c22Renderer(deckPerformanceVM(inp.performance).vm, cambria)(pptx, slide, ctx),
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
      if (slide.id === 'C-15:post') { const { v } = rb('C-15'); return c15Renderer(v.post.equity!, scopeLabel, cambria, postOf(`${RB.postTitle} — Equity`, RB.postSub, v.miss))(pptx, slide, ctx); }
      const x = lt('C-15');
      const vm = equityVM(x, screenLookthroughOptions(inp));
      return c15Renderer(vm, scopeLabel, cambria, undefined, equityInsight(vm, x.equity.sectorTop3.keys[0] ?? null))(pptx, slide, ctx);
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
      return c17Renderer(vm, scopeLabel, cambria, overlapUploadItems(x.overlap), undefined, overlapInsight(vm, inp.mode))(pptx, slide, ctx);
    },
    'C-13': (pptx, slide, ctx) => {
      const o = observations('C-13');
      // W-185 addition: "Portfolio at a glance" first, without the sentences a card of this run states
      const g = deckGlanceOf(inp, plan.scope.key, new Set(o.composition.shown.map((c) => c.observation.ruleId)));
      const first = g && glanceIncluded(g) ? renderGlance(pptx, g, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure: cambria, scopeLabel: plan.scope.label, asOnText, ...(obsUpload() ? { upload: obsUpload()! } : {}) }).pages : 0;
      const r = c13Renderer(o.vm, plan.scope.label, asOnText, cambria, obsUpload(), o.composition, c13Extra())(pptx, slide, ctx);
      return { ...r, pages: r.pages + first };
    },
    'C-14': (pptx, slide, ctx) => {
      // W-185 (D211 (e)): the SWOT of the live page for the deck's scope and mode, the sentences of section 3's four boxes
      const vm = deckSwotOf(inp, plan.scope.key);
      if (!vm) throw new Error('C-14: the scope has no total market value to share out');
      return c14SwotRenderer(vm, plan.scope.label, asOnText, cambria, obsUpload())(pptx, slide, ctx);
    },
    'C-07': (pptx, slide, ctx) => {
      // W-66b B1: the facts strip from the view-models the deck has for THIS scope, each built as the screen builds it: the
      // overview (the family), the client's holdings sheet (section 5), the equity look-through and fund houses (section 4),
      // and the overlap of the funds ticked in section 4 (as C-17).
      const o = observations('C-07');
      const x = deckLookthroughOf(inp, plan.scope.key);
      const client = plan.scope.kind === 'client'
        ? buildHoldingsVM(inp.review, { returns: inp.irrReturns, deck: true }).clients.find((c) => plan.scope.clientIds.includes(c.key)) ?? null : null;
      const sel = x && x.overlap.unavailable === null ? tickedFunds(x.overlap, inp.overlap.selected) : [];
      // W-66c N3: the true reason of an F10 dash: the scope's overlap itself, or fewer than two funds ticked in section 4.
      // W-163 (D189 U3, U8): "portfolio" for "scope"; the engine's reason through the deck's exact list (deckPlainReason)
      const overlapWhy = !x ? 'this page carries no look-through for this portfolio'
        : x.overlap.unavailable !== null ? `${C07_WORDS.noOverlap}: ${xmlSafe(deckPlainReason(x.overlap.unavailable.reason))}`
          : x.overlap.funds.length < 2 ? 'fewer than two funds of this portfolio have a company list'
            // W-115d1a (D148 (6), D151; ticket item A3): no pointer to the screen's section
            : sel.length < 2 ? 'fewer than two funds are in the overlap' : null;
      const overlap = x && sel.length >= 2
        ? buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: sel, thresholdPct: inp.overlap.thresholdPct }), holdings: inp.review.holdings, unit: inp.review.displayUnit })
        : null;
      const amc = x && (x.amc.houses.length > 0 || x.amc.notGiven !== null) ? buildAmcVM({ amc: x.amc, holdings: inp.review.holdings, unit: inp.review.displayUnit }) : null;
      // W-107a: the F10 note's share of the pairs compared at or above the high-overlap threshold (CR-0036: engine/overlap.ts comparedFunds)
      const overlapHigh = x && overlap ? c07OverlapHigh(x.overlap) : null;
      const eqVM = x ? equityVM(x, screenLookthroughOptions(inp)) : null;
      // W-115d1b (ticket check 27 amendment 4; the Moderator's decision D145 (2) under the owner's delegation of 10 Dec 2026, he
      // can overturn it): the number of sectors the engine ranks for the scope, for the "Not counted among ..." line
      const facts = c07Facts({ overview, scope: plan.scope.kind, client, equity: eqVM, amc, overlap, overlapWhy, overlapHigh, negativeMf: negativeMfOf(amc), ...(x ? { overlapUploaded: overlapUploadItems(x.overlap), sectorsRanked: x.equity.sectorTop3.n } : {}) });
      // W-66b F2: a deck with no Observations slide says so on C-07.
      const c13 = plan.manifest.slides.find((sl) => sl.id === 'C-13');
      // W-115a1 (E8; the Moderator's decisions D103, D106, D109 under the owner's delegation of 10 Dec 2026, he can overturn them;
      // ticket check 19 amendment 4): when no observation is shown, the deck form of the picker's reason (deck-reasons.ts
      // noneFiredDeckReason; no "rules", no "not evaluated", no section pointer); the picker keeps its own line
      // W-115d1b (ticket check 27 amendment 1; the Moderator's decisions D148 (6) and D151 (3) under the owner's delegation of 10
      // Dec 2026, he can overturn them), by branch, never by words: no finding shown -> the deck reason, or NO_FINDING_DECK when it
      // is null; every other deck without an Observations slide (C-13 not picked; findings shown but none printable) ->
      // NO_C13_DECK alone. The picker's own words (R_OBS_NONE, R_OBS_NO_TEXT) never print on a slide; the picker keeps them.
      const noObservations = c13 && !c13.dataPresent && o.composition.shown.length === 0
        ? (noneFiredDeckReason(o.composition, new Set(o.vm.notTested.map((r) => r.ruleId))) ?? NO_FINDING_DECK)
        : (c13 && !c13.dataPresent) || !c13InDeck ? NO_C13_DECK : null;
      const c13LeftOut = pointersOf(o).leftOut;
      // W-115a1: the F5/F6 test (c07Facts: equity looked through when its exposure is a positive value), for the concentration row
      const equityLookedThrough = !!eqVM && eqVM.exposure.value.kind === 'value' && eqVM.exposure.value.v > 0;
      // as c07Renderer does, keeping the result: the card keys printed under "What is working" and "What needs attention"
      if (slide.id !== C07_ID) throw new Error(`the C-07 renderer cannot draw ${slide.id}`);
      // W-156 (D163 (4)(b)): the date gap, from the scope's own funds (data only)
      const directDateGap = directDateGapOf(x, inp.review.holdings, inp.performance);
      const r = renderC07(pptx, { vm: o.vm, composition: o.composition, facts, rules: RULES, noObservations, observationsInDeck: c13InDeck, ...(c13LeftOut.size > 0 ? { c13LeftOut } : {}), equityLookedThrough, headlines: [assetInsight(overview, eqVM, profileNameOf(inp.ipsProfile)), assetInsight(overview, null, profileNameOf(inp.ipsProfile))], ...(directDateGap ? { directDateGap } : {}) }, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure: cambria, scopeLabel: plan.scope.label, asOnText });
      const printed = new Set([...r.working, ...r.attention]);
      snapshotIds = new Set([...o.vm.groups.flatMap((g) => g.items), ...o.vm.qualifiers].filter((c) => printed.has(c.key)).map((c) => c.id));
      return { pages: r.pages, charts: r.charts };
    },
    // CR-0020 (D239): Portfolio Observations, the ticked parts as the analyst left them (views/cio-pages-vm.ts)
    'C-44': (pptx, slide, ctx) => {
      const r = cioRun('C-44');
      const vm = cioPage1VM(r, inp.cio!.state);
      if (!vm) throw new Error('C-44: the engine wrote no page 1 for this portfolio');
      const page = cioDeckPage1(vm, (t) => lintText([{ text: t, context: 'text' }]).length === 0);
      return c44Renderer(page, plan.scope.label, asOnText, cambria, cioUpload())(pptx, slide, ctx); // W-205 round 3: W-74c's line
    },
    // CR-0020 (D239): how many funds do the same job, and the heat map of the funds compared (C-17's table; CR-0036: the one
    // basis of a pair, engine/overlap.ts comparedFunds, as the page's own sentences)
    'C-45': (pptx, slide, ctx) => {
      const r = cioRun('C-45');
      const vm = c45TwoDecimals(cioPage2VM(r), r.run.page2);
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
    'C-46': s2Renderer, 'C-47': s2Renderer, 'C-48': s2Renderer, 'C-49': s2Renderer,
    // W-232: the four stage-3 CIO pages, each with its section
    'C-50': s3Renderer, 'C-51': s3Renderer, 'C-52': s3Renderer, 'C-53': s3Renderer,
    // W-175: section 9's Portfolio Cost, for the plan, distributor and ratios set there (the family's whole book: no scope)
    'C-25': (pptx, slide, ctx) => {
      const cost = inp.cost ?? { choice: { plan: 'regular' as const, distributor: null, overrides: {} }, erTable: null };
      return c25Renderer(buildCostVM(portfolioCost(inp.review.holdings, cost.choice, cost.erTable)), cambria)(pptx, slide, ctx);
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
      return c11Renderer(vm, scopeLabel, asOnText, cambria, amcInsight(amc, vm, inp.mode))(pptx, slide, ctx);
    },
  };
}

/** Throws unless every slide of the file shows the marker's text. Exported for its refusal test (W-56b C1). */
export async function scanMarker(bytes: Uint8Array, lib: PptxLib): Promise<void> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const unmarked: string[] = [];
  let slides = 0;
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue;
    slides++;
    if (!(await entry.async('string')).includes(DECK_PREVIEW_MARKER)) unmarked.push(name);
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
  const plan = deckPlanOf(inp);
  // W-118a: the scope's position as the file name gives it ("Client_1" -> "Client 1"); null at family scope.
  const scopeWord = plan.scope.kind === 'family' || plan.scope.filePart === null ? null : plan.scope.filePart.replace(/_/g, () => ' ');
  const label = inp.overview.meta.familyLabel;
  const titleName = deckNameOf(inp.deckNames ?? NO_DECK_NAMES) ?? (label === DEFAULT_FAMILY_LABEL ? null : label);
  const content = { ...screenRenderers(inp, plan, resolveSelection(plan.manifest, req).ids), ...(opts.renderers ?? {}) };
  for (const c of RENDERED_COMPONENTS) if (!content[c]) throw new Error(`no screen renderer for ${c}`);
  const out: SelectedDeck = await buildSelectedDeck(plan.manifest, req, {
    // W-118a (D54, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): at a client or
    // adviser scope the file's title property adds the POSITION the file name carries (", Client 1" / ", Adviser 2"), never
    // a name; a family deck's property is unchanged. Set here only (pptx.title), never in postprocessDeck.
    // CR-0037: the name chosen for the cover, else a family label the analyst typed; never the default "Family".
    title: `${titleName === null ? '' : `${titleName} `}Portfolio review${scopeWord === null ? '' : `, ${scopeWord}`}`,
    logo: opts.logo, cover: { name: deckNameOf(inp.deckNames ?? NO_DECK_NAMES), asOnDay: inp.overview.meta.asOnDay }, closingText: null,
    // C-02 (W-120, D35): the family label as the review bar prints it and the analyst-set as-on date. W-118a (D55, D58):
    // at a client or adviser scope the scope's label (the words the other slides print), and its position word.
    titleSlide: {
      familyLabel: inp.overview.meta.familyLabel, asOnText: inp.overview.meta.asOnText,
      scopeLabel: plan.scope.kind === 'family' ? null : plan.scope.label, scopeWord,
    },
    reviewMode: inp.mode, // W-109b (D7): the review mode as a file property of the deck, no slide text
    ...(release ? { mode: 'final' as const, previewMarker: null } : { mode: 'preview' as const, previewMarker: DECK_PREVIEW_MARKER }),
    disclaimer: APPROVED_DISCLAIMER,
    content, now: opts.now,
  }, lib);
  if (out.kind === 'nothing-selected') return out;
  if (release) await scanNoMarker(out.deck.bytes, lib);
  else await scanMarker(out.deck.bytes, lib);
  const what = req.scope === 'full' ? { kind: 'full' as const }
    : req.scope === 'section' ? { kind: 'section' as const, title: plan.manifest.sections.find((s) => s.id === req.sectionId)?.title ?? req.sectionId }
      : { kind: 'picked' as const };
  return { kind: 'deck', bytes: out.deck.bytes, fileName: frameDeckFileName(inp.overview, what, plan.scope.filePart), slideIds: out.deck.built, slides: out.deck.slides, numbering: out.deck.numbering, selection: out.selection };
}
