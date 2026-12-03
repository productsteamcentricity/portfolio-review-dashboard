// The fund houses of section 2 (plan M4b, piece V6; parity rows U-21, E-23; OD-1, OD-33, OD-34): the share of the mutual-fund
// book per fund house, the 20% cap and the houses above it, the line "AMC not given", the mutual-fund rows of negative value left
// out, and what lies outside the book. Every figure and sentence is the view-model's (views/amc.ts buildAmcVM on the engine's
// AmcConcentration of the scope): no arithmetic here.
//
// The cap is tested on the family only: the owner's ruling of 3 Dec 2026 ("Family only": for a client or an advisor show the
// shares, raise no breach). A client's or an adviser's scope shows its shares with no cap test, and the screen says so. Whether
// the cap is tested on the exact share or on the share as printed is not ruled: the engine tests the exact share, and the
// screen marks that as a default not yet confirmed by the owner. The scope is the page's one scope (the store's scopeKey, the
// same as section 4's picker), so the fund houses and the analytics never show two different scopes.

import type { AppState, Store } from '../store.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import type { DisplayUnit, Review } from '../../model/review.ts';
import type { AmcRowVM, AmcVM } from '../../views/overlap-vm.ts';
import { buildAmcVM, amcBookSentence } from '../../views/amc.ts';
import { scopeOptions } from '../../views/scope-options.ts';
import { unitHeader, unitName } from '../../views/format.ts';
import { Group } from './group.tsx';
import { FigureCell, FigureText } from './figure-text.tsx';

/** The owner's ruling, said on every scope. */
export const AMC_RULING = 'The fund-house cap is tested on the family only (the owner\'s ruling, "Family only"): a client\'s or an adviser\'s own book shows its shares with no cap test and no breach.';
/** The engine's rule on the exact share, marked as a default (W-37 ticket, Part 2). W-39 (review V-33 F2): true for a share of
 * exactly the cap too, which prints at two decimals and is within it (views/amc.ts capDecimals; the engine's tolerance 1e-9). */
export const amcExactRule = (capText: string): string => `The cap is tested on the exact share, not on the share as printed: a share that reads ${capText} at two decimals is printed with more, on the side of the cap its test puts it (20.004% is above it), unless it is exactly ${capText}: a share of exactly ${capText} prints ${capText} and is within the cap. Testing the exact share is a default, not yet confirmed by the owner.`;
/** The page carries no look-through data, or the engine failed. */
export const AMC_NONE = 'The fund-house shares are not available: this page carries no look-through data.';
export const AMC_FAILED = 'The fund-house shares could not be computed:';

/** The view-model of a scope, built once per scope result and display unit (a render or an acknowledgement tick rebuilds nothing). */
const cache = new WeakMap<ScopeLookthrough, { unit: DisplayUnit; holdings: number; vm: AmcVM }>();
export function amcViewOf(scope: ScopeLookthrough, review: Review): AmcVM {
  const hit = cache.get(scope);
  if (hit && hit.unit === review.displayUnit && hit.holdings === review.holdings.length) return hit.vm;
  const vm = buildAmcVM({ amc: scope.amc, holdings: review.holdings, unit: review.displayUnit });
  cache.set(scope, { unit: review.displayUnit, holdings: review.holdings.length, vm });
  return vm;
}

function Row({ row, tested }: { row: AmcRowVM; tested: boolean }) {
  return (
    <tr data-key={row.key} class={row.kind === 'total' ? 'row-total' : row.kind === 'not-given' ? 'amc-not-given' : undefined}>
      {row.kind === 'total' ? <th scope="row">{row.name}</th> : <td>{row.name}</td>}
      <td class="num">{row.holdingCount}</td>
      <FigureCell figure={row.cr} />
      <FigureCell figure={row.pct} />
      {tested ? <td class={row.capStatus === 'above' ? 'amc-above' : undefined}>{row.capText ?? ''}</td> : null}
    </tr>
  );
}

/** The table and its sentences for one scope's view-model. */
export function AmcTable({ vm, scopeLabel }: { vm: AmcVM; scopeLabel: string }) {
  const tested = vm.cap.tested && vm.cap.text !== null;
  const unit = vm.meta.unit;
  return (
    <>
      <p class="lt-coverage" id="amc-cap">{vm.capSentence}</p>
      <p class="muted" id="amc-ruling">{AMC_RULING}</p>
      {tested ? <p class="muted" id="amc-exact">{amcExactRule(vm.cap.text!)}</p> : null}
      {vm.rows.length > 0
        ? (
          <div class="table-scroll">
            <table class="data" id="amc-table">
              <caption id="amc-caption">Share of the mutual-fund book per fund house, {scopeLabel}</caption>
              <thead>
                <tr>
                  <th scope="col">Fund house</th>
                  <th scope="col" class="num">Holdings</th>
                  <th scope="col" class="num">Value {unitHeader(unit)}</th>
                  <th scope="col" class="num">Share of the book</th>
                  {tested ? <th scope="col">Against the {vm.cap.text} cap</th> : null}
                </tr>
              </thead>
              <tbody>
                {vm.rows.map((r) => <Row key={r.key} row={r} tested={tested} />)}
              </tbody>
              {vm.total ? <tfoot><Row row={vm.total} tested={tested} /></tfoot> : null}
            </table>
          </div>
        )
        : <p class="muted" id="amc-empty">This scope holds no mutual fund, so there is no fund-house share.</p>}
      <p class="muted" id="amc-book">{amcBookSentence(vm)}: <FigureText figure={vm.book} /> {unitName(unit)}.</p>
      <p class="muted" id="amc-outside">
        {vm.outsideBook.holdingCount === 0
          ? 'No holding of this scope is outside the mutual-fund book.'
          : <>Outside the mutual-fund book, in no share and outside the cap: {vm.outsideBook.holdingCount === 1 ? '1 holding' : `${vm.outsideBook.holdingCount} holdings`}, <FigureText figure={vm.outsideBook.cmv} /> {unitName(unit)}.</>}
      </p>
      {vm.excluded.length > 0
        ? (
          <>
            <h4 id="amc-excluded-title">Mutual-fund rows of negative value, left out of the book and of every share</h4>
            <ul class="plain-list" id="amc-excluded" aria-labelledby="amc-excluded-title">
              {vm.excluded.map((x) => (
                <li key={x.key} data-key={x.key}><span class="amc-excluded-label">{x.label}</span>: <span class={x.cmv.display.negative ? 'neg' : undefined}><FigureText figure={x.cmv} /></span> {unitName(unit)}. {x.reason}.</li>
              ))}
            </ul>
          </>
        )
        : null}
      {vm.notes.length > 0
        ? (
          <ol class="note-list" id="amc-notes">
            {vm.notes.map((n) => <li key={n.id} id={`amc-note-${n.id}`}>{n.text}</li>)}
          </ol>
        )
        : null}
    </>
  );
}

/** The fund-house group of section 2: the page's scope (a picker shared with section 4), then the table of that scope. Nothing
 * without an accepted base file (KI-001: a new base file, Remove and a failed review leave no house of the previous family). */
export function AmcSection({ store, state }: { store: Store | null; state: AppState }) {
  const review = state.review;
  if (!review) return null;
  const lt = state.lookthrough.result;
  const scope = lt?.scopes.find((s) => s.basis.key === state.scopeKey) ?? lt?.scopes[0] ?? null;
  const options = scopeOptions(lt, state.irr.vm, review.clients);
  const picked = options.find((o) => o.key === scope?.basis.key) ?? null;
  if (!scope || !picked) {
    return (
      <Group id="group-amc" title="Fund houses">
        <p class="muted" id="amc-none">{state.lookthrough.error ? `${AMC_FAILED} ${state.lookthrough.error}` : AMC_NONE}</p>
      </Group>
    );
  }
  return (
    <Group id="group-amc" title="Fund houses" note={<span id="amc-scope">{picked.label}</span>}>
      {options.length > 1
        ? (
          <p>
            <label class="field-label" for="amc-scope-picker">Show the fund houses of</label>{' '}
            <select id="amc-scope-picker" value={picked.key} onChange={(e) => store?.dispatch({ type: 'scope-picked', key: (e.currentTarget as HTMLSelectElement).value })}>
              {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>{' '}
            <span class="muted">(the same scope as the analytics of section 4)</span>
          </p>
        )
        : null}
      <AmcTable vm={amcViewOf(scope, review)} scopeLabel={picked.label} />
    </Group>
  );
}
