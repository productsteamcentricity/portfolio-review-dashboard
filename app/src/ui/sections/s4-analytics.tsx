// Section 4, Analytics and overlap (parity rows U-24, U-25, U-28, U-58, U-69, R-AN-5). M4b V3 (W-29): the section opens with
// the base file alone. One scope picker at the top (family, each client, each adviser of the base file); the equity
// look-through of the picked scope (views/lookthrough.ts equityVM); then the returns of the same scope (M3a, NB-03), which keep
// their own "nothing yet" sentence until a transactions (IRR) file is accepted, and say why an adviser has none when the IRR
// file has no DISTRIBUTOR column. M4b V4 (W-32): the debt look-through of the same scope follows the equity look-through
// (views/lookthrough.ts debtVM); its yield and duration carry the MF Monitor's own date (the uploaded file's, else the
// embedded block's), never another block's.

import type { AppState, Store } from '../store.ts';
import type { HoldingId } from '../../model/ids.ts';
import { ReturnsView } from '../components/returns-view.tsx';
import { ScopePicker } from '../components/scope-picker.tsx';
import { scopeOptions } from '../../views/scope-options.ts';
import { EquityLookthrough } from '../components/lookthrough-equity.tsx';
import { DebtLookthrough } from '../components/lookthrough-debt.tsx';
import { asOnOf } from '../../data/refdata.ts';
import { uploadedDay } from '../../data/performance-sources.ts';
import type { Value, DayNumber } from '../../model/value.ts';
import { RETURNS_EMPTY } from '../../views/returns.ts';
import { allocationVM, debtVM, equityVM, type LookthroughViewOptions } from '../../views/lookthrough.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import type { AllocationVM, DebtVM, EquityVM } from '../../views/lookthrough-vm.ts';

/** Section 4 before a base file is accepted. */
export const ANALYTICS_EMPTY = 'Nothing to show yet: upload and accept a base file in section 1.';
/** The page carries no look-through data, or the engine failed (the reason follows). */
export const LOOKTHROUGH_NONE = 'The equity look-through is not available: this page carries no look-through data.';
export const LOOKTHROUGH_FAILED = 'The equity look-through could not be computed:';
/** The overlap follows in the next piece (V5). */
export const LOOKTHROUGH_NEXT = 'The fund overlap follows in a later build.';

/** W-32: the MF Monitor's own date: the uploaded file's when one stands in for the embedded block, else the block's (VINTAGE). */
export function mfMonitorAsOn(monitors: AppState['monitors']): Value<DayNumber> {
  const up = Object.values(monitors).find((m) => m?.loaded?.blocks.MF_PERF);
  return up?.loaded ? uploadedDay(up.loaded.date, 'MF Monitor') : asOnOf('MF_PERF');
}

/** W-29b (review F7), W-32: the three view-models of a scope, built once per scope result and display unit (the store reuses the
 * look-through result while its inputs are unchanged, so a render or an acknowledgement tick rebuilds nothing). */
type ScopeVMs = { unit: string; mfAsOn: unknown; vm: EquityVM; allocation: AllocationVM; debt: DebtVM };
const vmCache = new WeakMap<ScopeLookthrough, ScopeVMs>();
function viewModelsOf(scope: ScopeLookthrough, opts: LookthroughViewOptions): ScopeVMs {
  const hit = vmCache.get(scope);
  if (hit && hit.unit === opts.unit && JSON.stringify(hit.mfAsOn) === JSON.stringify(opts.mfAsOn)) return hit;
  const out = { unit: opts.unit, mfAsOn: opts.mfAsOn, vm: equityVM(scope, opts), allocation: allocationVM(scope, opts), debt: debtVM(scope, opts) };
  vmCache.set(scope, out);
  return out;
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
  const names = new Map<HoldingId, string>(review.holdings.map((h) => [h.id, h.instrumentName]));
  const opts = { unit: review.displayUnit, holdingLabel: (id: HoldingId) => names.get(id) ?? 'Holding without a name', mfAsOn: mfMonitorAsOn(state.monitors) };
  const vms = scope ? viewModelsOf(scope, opts) : null;
  const vm = vms?.vm ?? null;
  const allocation = vms?.allocation ?? null;
  const debt = vms?.debt ?? null;
  const returnsScope = returns?.scopes.find((s) => s.key === key) ?? null;
  return (
    <>
      {options.length > 0
        ? <ScopePicker options={options} value={picked?.key ?? 'family'} note={returns?.advisorText ?? null} onPick={(k) => store.dispatch({ type: 'scope-picked', key: k })} />
        : null}
      {vm && allocation && picked
        ? (
          <>
            <EquityLookthrough vm={vm} allocation={allocation} scopeLabel={picked.label} />
            {debt ? <DebtLookthrough vm={debt} scopeLabel={picked.label} shownNotes={[...vm.notes, ...allocation.notes].map((n) => n.id)} /> : null}
          </>
        )
        : (
          <div class="empty-state">
            <p class="empty-lead" id="lookthrough-none">
              {state.lookthrough.error ? `${LOOKTHROUGH_FAILED} ${state.lookthrough.error}` : LOOKTHROUGH_NONE}
            </p>
          </div>
        )}
      <p class="muted" id="lookthrough-next">{LOOKTHROUGH_NEXT}</p>
      {returns && returnsScope
        ? <ReturnsView vm={returns} scope={returnsScope} />
        : (
          <div class="empty-state">
            <p class="empty-lead" id="returns-empty">{returns ? (returns.advisorText ?? RETURNS_EMPTY) : RETURNS_EMPTY}</p>
          </div>
        )}
    </>
  );
}
