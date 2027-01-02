// Section 4, Analytics and overlap (parity rows U-24, U-25, U-28, U-58, U-69, R-AN-5). M4b V3 (W-29): the section opens with
// the base file alone. One scope picker at the top (family, each client, each adviser of the base file); the equity
// look-through of the picked scope (views/lookthrough.ts equityVM); then the returns of the same scope (M3a, NB-03), which keep
// their own "nothing yet" sentence until a transactions (IRR) file is accepted, and say why an adviser has none when the IRR
// file has no DISTRIBUTOR column. M4b V4 (W-32): the debt look-through of the same scope follows the equity look-through
// (views/lookthrough.ts debtVM); its yield and duration carry the MF Monitor's own date (the uploaded file's, else the
// embedded block's), never another block's. M4b V5 (W-33): the fund overlap of the same scope follows (views/overlap.ts
// buildOverlapVM on the engine's selectOverlap); its choices (funds ticked, threshold, chips) are the store's and are cleared
// with the scope.

import type { AppState, Store } from '../store.ts';
import { baseAccepted } from '../store.ts';
import { refusedUploadLine } from '../../views/client-upload-report.ts';
import type { HoldingId } from '../../model/ids.ts';
import { ContributorsGroup, ReturnsView } from '../components/returns-view.tsx';
import { ScopePicker } from '../components/scope-picker.tsx';
import { scopeOptions } from '../../views/scope-options.ts';
import { EquityLookthrough } from '../components/lookthrough-equity.tsx';
import { DebtLookthrough } from '../components/lookthrough-debt.tsx';
import { asOnOf } from '../../data/refdata.ts';
import { returnDataDay } from '../../data/performance-sources.ts';
import type { Value, DayNumber } from '../../model/value.ts';
import { BASE_XIRR_TEXT, contributorsVMOf, RETURNS_EMPTY } from '../../views/returns.ts';
import { allocationVM, debtVM, equityVM, type LookthroughViewOptions } from '../../views/lookthrough.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import type { AllocationVM, DebtVM, EquityVM } from '../../views/lookthrough-vm.ts';
import type { OverlapChoice } from '../store.ts';
import type { OverlapVM } from '../../views/overlap-vm.ts';
import type { DisplayUnit, Review } from '../../model/review.ts';
import { buildOverlapVM } from '../../views/overlap.ts';
import { selectOverlap, tickedFunds } from '../../engine/overlap.ts';
import { OverlapScreen } from '../components/overlap-matrix.tsx';
import { InsightLine } from '../components/insight-line.tsx'; // W-187: the live insight lines (C-15, C-17)
import { equityInsight, overlapInsight } from '../../views/insights.ts';
// W-192: the overlap as a PNG picture, behind the export gate of the other downloads
import { exportGateOf } from '../store.ts';
import { OverlapDownload } from '../components/overlap-download.tsx';
import { overlapImageFileName } from '../../views/labels.ts';
import { deckScopeOf } from '../../views/deck-picker-vm.ts';
// CR-0020 (D239.1, .4): page 2 of the CIO pages under the fund overlap, where an analyst reads duplication
import { cioRunOfState } from '../store.ts';
import { cioPage2VM } from '../../views/cio-pages-vm.ts';
import { oneNamePage2 } from '../../views/one-name.ts';
import { CioPage2 } from '../components/cio-page2.tsx';
import { CioReadingFor } from '../components/cio-reading.tsx'; // W-211
import { CioStage3For } from '../components/cio-stage3.tsx'; // W-232

/** Section 4 before a base file is accepted. */
export const ANALYTICS_EMPTY = 'Nothing to show yet: upload and accept a base file in section 1.';
/** The page carries no look-through data, or the engine failed (the reason follows). */
export const LOOKTHROUGH_NONE = 'The equity look-through is not available: this page carries no look-through data.';
export const LOOKTHROUGH_FAILED = 'The equity look-through could not be computed:';

/** W-32: the MF Monitor's own date: the uploaded file's when one stands in for the embedded block, else the block's (VINTAGE). */
export function mfMonitorAsOn(monitors: AppState['monitors']): Value<DayNumber> {
  const up = Object.values(monitors).find((m) => m?.loaded?.blocks.MF_PERF);
  return up?.loaded ? returnDataDay(up.loaded.date, 'MF Monitor') : asOnOf('MF_PERF');
}

/** W-29b (review F7), W-32: the three view-models of a scope, built once per scope result, display unit, MF Monitor date and
 * holding names (the store reuses the look-through result while its inputs are unchanged, so a render or an acknowledgement
 * tick rebuilds nothing). W-42 (review V-35): the holding names (`holdingLabel`) are in the key, by their content (`labelsKey`,
 * holdingNamesOf), so a view-model never keeps names the review no longer gives. */
type ScopeVMs = { unit: string; mfAsOn: unknown; labelsKey: string; vm: EquityVM; allocation: AllocationVM; debt: DebtVM };
const vmCache = new WeakMap<ScopeLookthrough, ScopeVMs>();
export function viewModelsOf(scope: ScopeLookthrough, opts: LookthroughViewOptions, labelsKey: string): ScopeVMs {
  const hit = vmCache.get(scope);
  if (hit && hit.unit === opts.unit && hit.labelsKey === labelsKey && JSON.stringify(hit.mfAsOn) === JSON.stringify(opts.mfAsOn)) return hit;
  const out = { unit: opts.unit, mfAsOn: opts.mfAsOn, labelsKey, vm: equityVM(scope, opts), allocation: allocationVM(scope, opts), debt: debtVM(scope, opts) };
  vmCache.set(scope, out);
  return out;
}

/** W-42: the holding names of a review, as the view options' `holdingLabel` and as the key of its content, once per list of
 * holdings (a render of the same review computes nothing again). */
type HoldingNames = { label: (id: HoldingId) => string; key: string };
const namesCache = new WeakMap<Review['holdings'], HoldingNames>();
export function holdingNamesOf(holdings: Review['holdings']): HoldingNames {
  let out = namesCache.get(holdings);
  if (!out) {
    const names = new Map<HoldingId, string>(holdings.map((h) => [h.id, h.instrumentName]));
    out = { label: (id: HoldingId) => names.get(id) ?? 'Holding without a name', key: JSON.stringify([...names]) };
    namesCache.set(holdings, out);
  }
  return out;
}

/** W-33: the overlap view-model of a scope for the store's choice, built once per scope result, choice and unit (a large book
 * has thousands of pairs: an acknowledgement tick or another section's render rebuilds nothing). */
const overlapCache = new WeakMap<ScopeLookthrough, { key: string; vm: OverlapVM }>();
export function overlapViewOf(scope: ScopeLookthrough, choice: OverlapChoice, review: Review, unit: DisplayUnit): OverlapVM {
  const key = JSON.stringify([choice.selected, choice.thresholdPct, unit, review.holdings.length]);
  const hit = overlapCache.get(scope);
  if (hit && hit.key === key) return hit.vm;
  const selection = selectOverlap(scope.overlap, { selected: tickedFunds(scope.overlap, choice.selected), thresholdPct: choice.thresholdPct });
  const vm = buildOverlapVM({ result: scope.overlap, selection, holdings: review.holdings, unit });
  overlapCache.set(scope, { key, vm });
  return vm;
}

export function S4Analytics({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  if (!review) {
    return (
      <div class="empty-state">
        <p class="empty-lead" id="analytics-empty">{ANALYTICS_EMPTY}</p>
      </div>
    );
  }
  const lt = state.lookthrough.result;
  const returns = state.irr.vm;
  const options = scopeOptions(lt, returns, review.clients);
  const key = state.scopeKey;
  const picked = options.find((o) => o.key === key) ?? options[0] ?? null;
  const scope = lt?.scopes.find((s) => s.basis.key === key) ?? null;
  const names = holdingNamesOf(review.holdings);
  const opts = { unit: review.displayUnit, holdingLabel: names.label, mfAsOn: mfMonitorAsOn(state.monitors) };
  const vms = scope ? viewModelsOf(scope, opts, names.key) : null;
  const vm = vms?.vm ?? null;
  const allocation = vms?.allocation ?? null;
  const debt = vms?.debt ?? null;
  const returnsScope = returns?.scopes.find((s) => s.key === key) ?? null;
  const baseScope = returns ? null : contributorsVMOf(null, review, state.performance).scopes.find((s) => s.key === key && s.lists.some((l) => l.rows.length > 0)) ?? null;
  // W-78: one line while the statement slot of section 1 reports a refusal (only while that slot is usable, as the slot itself)
  const refused = baseAccepted(state) ? refusedUploadLine(state.clientUploads.soa) : null;
  return (
    <>
      {options.length > 0
        ? <ScopePicker options={options} value={picked?.key ?? 'family'} note={returns?.advisorText ?? null} onPick={(k) => store.dispatch({ type: 'scope-picked', key: k })} />
        : null}
      {refused !== null ? <p class="muted" id="lt-upload-refused">{refused}</p> : null}
      {vm && allocation && picked
        ? (
          <>
            <EquityLookthrough vm={vm} allocation={allocation} scopeLabel={picked.label} />
            {scope ? <InsightLine id="equity-insight" text={equityInsight(vm, scope.equity.sectorTop3.keys[0] ?? null)} /> : null}
            <CioStage3For store={store} state={state} page="lookthrough" />{/* W-232: Economic look-through, with the equity look-through */}
            {debt ? <CioReadingFor store={store} state={state} page="debt" /> : null}{/* W-211 (D257): Debt portfolio, at the top of the debt look-through */}
            {debt ? <DebtLookthrough vm={debt} scopeLabel={picked.label} shownNotes={[...vm.notes, ...allocation.notes].map((n) => n.id)} /> : null}
            {scope
              ? (
                <>
                  <OverlapScreen
                    vm={overlapViewOf(scope, state.overlap, review, review.displayUnit)} choice={state.overlap} scopeLabel={picked.label}
                    dispatch={(a) => store.dispatch(a)} shownNotes={[...vm.notes, ...allocation.notes, ...(debt?.notes ?? [])].map((n) => n.id)}
                    download={(
                      <OverlapDownload
                        gate={exportGateOf(state)} vm={overlapViewOf(scope, state.overlap, review, review.displayUnit)} scopeLabel={picked.label}
                        fileName={state.vm ? overlapImageFileName(state.vm, deckScopeOf({ review, returns: returns, lookthrough: lt, scopeKey: key }).filePart) : null}
                        marker={state.vm?.meta.previewMarker ?? null}
                      />
                    )}
                  />
                  <InsightLine id="overlap-insight" text={overlapInsight(overlapViewOf(scope, state.overlap, review, review.displayUnit), state.observations.mode)} />
                  <CioPage2Block state={state} scope={scope} label={picked.label} />
                </>
              )
              : null}
          </>
        )
        : (
          <div class="empty-state">
            <p class="empty-lead" id="lookthrough-none">
              {state.lookthrough.error ? `${LOOKTHROUGH_FAILED} ${state.lookthrough.error}` : LOOKTHROUGH_NONE}
            </p>
          </div>
        )}
      {returns && returnsScope
        ? <ReturnsView vm={returns} scope={returnsScope} />
        : (
          <>
            <div class="empty-state">
              <p class="empty-lead" id="returns-empty">{returns ? (returns.advisorText ?? RETURNS_EMPTY) : RETURNS_EMPTY}</p>
            </div>
            {/* W-186 (D213 (5)): without a transactions file, the contributors from the base file's XIRRs, as live */}
            {!returns && baseScope ? <ContributorsGroup scope={baseScope} lead={BASE_XIRR_TEXT} /> : null}
          </>
        )}
    </>
  );
}

/** CR-0020: the heat map of page 2: the funds compared (CR-0036: engine/overlap.ts comparedFunds, as the page's sentences), once per
 * scope result and unit, apart from section 4's own choice. */
const allFundsCache = new WeakMap<ScopeLookthrough, { key: string; vm: OverlapVM }>();
function allFundsOverlap(scope: ScopeLookthrough, review: Review): OverlapVM {
  const key = JSON.stringify([review.displayUnit, review.holdings.length]);
  const hit = allFundsCache.get(scope);
  if (hit && hit.key === key) return hit.vm;
  const selection = selectOverlap(scope.overlap, { selected: tickedFunds(scope.overlap, null), thresholdPct: 0 });
  const vm = buildOverlapVM({ result: scope.overlap, selection, holdings: review.holdings, unit: review.displayUnit });
  allFundsCache.set(scope, { key, vm });
  return vm;
}

/** CR-0020: page 2 of the CIO pages for the scope on screen. */
function CioPage2Block({ state, scope, label }: { state: AppState; scope: ScopeLookthrough; label: string }) {
  const run = cioRunOfState(state);
  if (!run || 'why' in run || !state.review) return null;
  const vm = oneNamePage2(run.facts, cioPage2VM(run));
  if (!vm) return null;
  const matrix = vm.mode === 'page' && vm.heatFunds.length >= 2 && scope.overlap.unavailable === null ? allFundsOverlap(scope, state.review) : null;
  return <CioPage2 vm={vm} matrix={matrix} scopeLabel={label} />;
}
